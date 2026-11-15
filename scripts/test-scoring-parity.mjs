// scripts/test-scoring-parity.mjs
import { createClient } from '@supabase/supabase-js';
import { computePriorityScore } from '../src/lib/scoring.ts';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.error('SUPABASE_SERVICE_ROLE_KEY missing');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function runParityTestSuite() {
  console.log('================================================================================');
  console.log(' NAGRIKONE PRIORITY SCORING PARITY TEST: compute_priority vs scoring.ts');
  console.log('================================================================================\n');

  // 1. Worked Example Check
  console.log('--- 1. CANONICAL WORKED EXAMPLE VERIFICATION ---');
  const workedExampleInputs = {
    category: 'pothole',
    severityUser: 'dangerous',
    location: {
      nearSchoolOrHospital: true,
      onArterialRoad: true,
      nearBusStop: false,
      nearMarket: false,
      wardDensityBand: 'high',
      schoolDistanceMeters: 120,
    },
    uniqueReporters: 6,
    daysOpen: 7,
    equityAdjustment: 5,
    reopenCount: 0,
  };

  const weResult = computePriorityScore(workedExampleInputs);
  console.log(`- Severity:             ${weResult.severity} (Expected: 24)`);
  console.log(`- Location (w/density): ${weResult.location} (Expected: 19)`);
  console.log(`- Frequency:            ${weResult.frequency} (Expected: 18)`);
  console.log(`- Age:                  ${weResult.age} (Expected: 7)`);
  console.log(`- Equity:               ${weResult.equity} (Expected: 5)`);
  console.log(`- Total Score:          ${weResult.total} (Expected: 73)`);
  console.log(`- Priority Band:        ${weResult.band} (Expected: High)`);
  console.log(`- Reasoning:            ${weResult.reasoningSentence}`);

  if (weResult.total !== 73 || weResult.frequency !== 18) {
    console.error('FATAL: Worked example does not total 73 or frequency is not 18!');
    process.exit(1);
  }
  console.log('>>> WORKED EXAMPLE CONFIRMED: Exact score 73 (High) <<<\n');

  // 2. Parity Matrix: Reporter Counts [1, 2, 3, 4, 6, 7, 10] x Ages [0, 20, 30] days
  console.log('--- 2. PARITY MATRIX: REPORTER COUNTS [1, 2, 3, 4, 6, 7, 10] x AGES [0, 20, 30] DAYS ---');
  console.log('Comparing Postgres SQL compute_priority(issue_id) against TypeScript scoring.ts:\n');

  const reporterCounts = [1, 2, 3, 4, 6, 7, 10];
  const ageDays = [0, 20, 30];

  // We create a temporary issue in the live database with a known location
  const testIssueId = crypto.randomUUID();
  const testWardId = 'a1111111-1111-1111-1111-111111111111'; // DLF Phase 4

  // Insert base test issue
  await supabase.from('issues').insert({
    id: testIssueId,
    category: 'pothole',
    severity_user: 'dangerous',
    description: 'Parity Matrix Test Issue',
    geog: 'SRID=4326;POINT(77.0871 28.4722)',
    address: 'Parity Test Lane, Gurugram',
    ward_id: testWardId,
    status: 'reported',
    created_at: new Date().toISOString(),
  });

  let totalMatrixTests = 0;
  let passedMatrixTests = 0;

  console.log('| Rep | Age | Sev (TS/SQL) | Loc (TS/SQL) | Freq (TS/SQL) | Age (TS/SQL) | Eq (TS/SQL) | TS Tot | SQL Tot | Parity Status |');
  console.log('|-----|-----|--------------|--------------|---------------|--------------|-------------|--------|---------|---------------|');

  for (const reporters of reporterCounts) {
    // Setup upvotes in DB: (reporters - 1) upvotes
    await supabase.from('upvotes').delete().eq('issue_id', testIssueId);
    const upvotesCount = reporters - 1;
    if (upvotesCount > 0) {
      const upvoteRows = Array.from({ length: upvotesCount }, (_, idx) => ({
        issue_id: testIssueId,
        device_hash: `parity_test_dev_${idx}_${Date.now()}`,
      }));
      await supabase.from('upvotes').insert(upvoteRows);
    }

    for (const age of ageDays) {
      totalMatrixTests++;

      // Update created_at in database to match age in days
      const targetCreatedAt = new Date(Date.now() - age * 86400 * 1000).toISOString();
      await supabase
        .from('issues')
        .update({ created_at: targetCreatedAt })
        .eq('id', testIssueId);

      // Call SQL compute_priority via RPC
      const { data: sqlScore, error: rpcErr } = await supabase.rpc('compute_priority', {
        target_issue_id: testIssueId,
      });

      if (rpcErr) {
        console.error(`RPC Error at reporters=${reporters}, age=${age}:`, rpcErr);
        continue;
      }

      // Fetch the full breakdown stored in the database by compute_priority
      const { data: issueRecord } = await supabase
        .from('issues')
        .select('score, score_breakdown')
        .eq('id', testIssueId)
        .single();
      const sqlBreakdown = issueRecord?.score_breakdown || {};

      // Compute in TypeScript mirror with identical inputs
      // Severity = dangerous pothole = 0.8 * 1.0 * 30 = 24
      // Location = POI school (+10) + arterial road (+7) + DLF Phase 4 density (+2) = 19
      // Equity = DLF Phase 4 reports_per_1000 < 5 and near school/road = 5
      const expectedFreq = reporters === 1 ? 0 : reporters <= 3 ? 10 : reporters <= 6 ? 18 : 25;
      const expectedAge = Math.min(20, age);

      const tsScoreInputs = {
        category: 'pothole',
        severityUser: 'dangerous',
        location: {
          nearSchoolOrHospital: true,
          onArterialRoad: true,
          nearBusStop: false,
          nearMarket: false,
          wardDensityBand: 'high',
          schoolDistanceMeters: 120,
        },
        uniqueReporters: reporters,
        daysOpen: age,
        equityAdjustment: 5,
        reopenCount: 0,
      };

      const tsResult = computePriorityScore(tsScoreInputs);

      // Compare all five individual factors AND the total score
      const sevMatch = tsResult.severity === sqlBreakdown.severity;
      const locMatch = tsResult.location === sqlBreakdown.location;
      const freqMatch = tsResult.frequency === sqlBreakdown.frequency;
      const ageMatch = tsResult.age === sqlBreakdown.age;
      const eqMatch = tsResult.equity === sqlBreakdown.equity;
      const totalMatch = tsResult.total === sqlScore && tsResult.total === sqlBreakdown.total;

      const allMatch = sevMatch && locMatch && freqMatch && ageMatch && eqMatch && totalMatch;

      const sevStr = `${tsResult.severity}/${sqlBreakdown.severity}`;
      const locStr = `${tsResult.location}/${sqlBreakdown.location}`;
      const freqStr = `${tsResult.frequency}/${sqlBreakdown.frequency}`;
      const ageStr = `${tsResult.age}/${sqlBreakdown.age}`;
      const eqStr = `${tsResult.equity}/${sqlBreakdown.equity}`;

      if (allMatch) {
        passedMatrixTests++;
        console.log(
          `| ${String(reporters).padEnd(3)} | ${String(age).padEnd(3)} | ${sevStr.padEnd(12)} | ${locStr.padEnd(12)} | ${freqStr.padEnd(13)} | ${ageStr.padEnd(12)} | ${eqStr.padEnd(11)} | ${String(tsResult.total).padEnd(6)} | ${String(sqlScore).padEnd(7)} | MATCH (OK)    |`
        );
      } else {
        console.error(
          `| ${String(reporters).padEnd(3)} | ${String(age).padEnd(3)} | ${sevStr.padEnd(12)} | ${locStr.padEnd(12)} | ${freqStr.padEnd(13)} | ${ageStr.padEnd(12)} | ${eqStr.padEnd(11)} | ${String(tsResult.total).padEnd(6)} | ${String(sqlScore).padEnd(7)} | MISMATCH (FAIL)|`
        );
      }
    }
  }

  // Clean up test records
  await supabase.from('upvotes').delete().eq('issue_id', testIssueId);
  await supabase.from('issues').delete().eq('id', testIssueId);

  console.log('\n--------------------------------------------------------------------------------');
  console.log(`Parity Matrix Results: ${passedMatrixTests}/${totalMatrixTests} Matrix Combinations Verified`);
  console.log('--------------------------------------------------------------------------------');

  if (passedMatrixTests === totalMatrixTests) {
    console.log('>>> ALL PARITY TESTS PASSED: Postgres SQL and TS scoring.ts are in 100% agreement! <<<\n');
    process.exit(0);
  } else {
    console.error('>>> PARITY TEST FAILED! <<<');
    process.exit(1);
  }
}

runParityTestSuite().catch((err) => {
  console.error('Parity test execution failed:', err);
  process.exit(1);
});
