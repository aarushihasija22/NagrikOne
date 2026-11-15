// scripts/test-scoring.mjs
import { computePriorityScore } from '../src/lib/scoring.ts';

console.log("==================================================");
console.log(" Running NagrikOne Priority Scoring Parity Test");
console.log("==================================================");

// Worked Example from Specification:
// Dangerous Pothole (0.8 * 1.0 * 30 = 24)
// On arterial road (+7), 120m from school (+10), High density ward (+2) => Location = 19
// 6 reports => Frequency = 18
// Open 7 days => Age = 7
// Equity adjustment => +5
// Expected Total = 24 + 19 + 18 + 7 + 5 = 73 (High)

const workedExampleInputs = {
  category: 'pothole',
  severityUser: 'dangerous',
  location: {
    nearSchoolOrHospital: true,
    onArterialRoad: true,
    nearBusStop: false,
    nearMarket: false,
    wardDensityBand: 'high',
    schoolDistanceMeters: 120
  },
  uniqueReporters: 6,
  daysOpen: 7,
  equityAdjustment: 5,
  reopenCount: 0
};

const result = computePriorityScore(workedExampleInputs);

console.log("Worked Example Result:");
console.log(`- Severity:            ${result.severity} (Expected: 24)`);
console.log(`- Location (w/density):${result.location} (Expected: 19)`);
console.log(`- Frequency:           ${result.frequency} (Expected: 18)`);
console.log(`- Age:                 ${result.age} (Expected: 7)`);
console.log(`- Equity:              ${result.equity} (Expected: 5)`);
console.log(`- Total Score:         ${result.total} (Expected: 73)`);
console.log(`- Priority Band:       ${result.band} (Expected: High)`);
console.log(`- Reasoning:           ${result.reasoningSentence}`);

if (
  result.severity === 24 &&
  result.location === 19 &&
  result.frequency === 18 &&
  result.age === 7 &&
  result.equity === 5 &&
  result.total === 73 &&
  result.band === 'High'
) {
  console.log("\n>>> SUCCESS: Worked example test PASSED with exact score 73! <<<");
  process.exit(0);
} else {
  console.error("\n>>> FAILURE: Worked example did not match specification expectations. <<<");
  process.exit(1);
}
