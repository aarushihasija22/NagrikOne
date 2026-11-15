import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';
import { computePriorityScore, CivicCategory, SeverityLevel } from '@/lib/scoring';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = getServiceSupabase();

    // 1. Fetch current issue
    const { data: issue, error: fetchErr } = await supabase
      .from('issues')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !issue) {
      return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
    }

    if (issue.status === 'resolved') {
      return NextResponse.json({ error: 'Cannot upvote a resolved issue' }, { status: 400 });
    }

    // 2. Increment unique reporters
    const newReporters = (issue.unique_reporters || 1) + 1;
    const daysOpen = Math.max(0, Math.floor((Date.now() - new Date(issue.created_at).getTime()) / (1000 * 60 * 60 * 24)));

    // 3. Recompute priority score with increased frequency
    const newScoreResult = computePriorityScore({
      category: (issue.category || 'other') as CivicCategory,
      severityUser: (issue.severity_level || 'moderate') as SeverityLevel,
      severityAi: null,
      categoryMatch: 'match',
      location: {
        nearSchoolOrHospital: false,
        onArterialRoad: issue.road_class === 'main',
        nearBusStop: false,
        nearMarket: true,
        wardDensityBand: 'high',
      },
      uniqueReporters: newReporters,
      daysOpen,
      equityAdjustment: 0,
      reopenCount: issue.reopen_count || 0,
    });

    const oldScore = issue.score ?? issue.priority_score ?? 0;
    const newScore = newScoreResult.total;

    // 4. Record upvote in upvotes table (001_schema)
    const deviceHash = `upvote_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    try {
      await supabase.from('upvotes').insert({
        issue_id: id,
        device_hash: deviceHash,
      });
    } catch (upErr) {
      console.warn('Failed to insert upvote:', upErr);
    }

    // 5. Update issue in Supabase
    const { data: updatedIssue, error: updateErr } = await supabase
      .from('issues')
      .update({
        score: newScore,
        score_breakdown: newScoreResult,
        reasoning_key: { reasoningSentence: newScoreResult.reasoningSentence },
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) {
      console.error('Failed to update issue upvote:', updateErr);
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // 6. Log audit event in issue_events (001_schema)
    try {
      await supabase.from('issue_events').insert({
        issue_id: id,
        role: 'citizen',
        type: 'upvoted',
        note: `Citizen registered 'I am affected too' upvote. Priority score updated to ${newScore} (${newScoreResult.band}).`,
      });
    } catch (evtErr) {
      console.warn('Failed to insert upvote issue_events:', evtErr);
    }

    // Legacy status_history if present
    try {
      await supabase.from('status_history').insert({
        issue_id: id,
        status: issue.status,
        note: `Citizen registered 'I am affected too' upvote. Supporters: ${newReporters}. Priority score updated to ${newScore} (${newScoreResult.band}).`,
      });
    } catch (auditErr) {
      // Ignore
    }

    return NextResponse.json({
      success: true,
      oldScore,
      newScore,
      uniqueReporters: newReporters,
      priorityBand: newScoreResult.band,
      reasonsText: newScoreResult.reasoningSentence,
    });
  } catch (err: any) {
    console.error('Error processing upvote:', err);
    return NextResponse.json({ error: err.message || 'Upvote failed' }, { status: 500 });
  }
}
