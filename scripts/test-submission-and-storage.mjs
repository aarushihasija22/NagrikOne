import { createClient } from '@supabase/supabase-js';

// Test against the sanitized live Supabase configuration
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!serviceKey) {
  console.error('SUPABASE_SERVICE_ROLE_KEY missing');
  process.exit(1);
}
const supabase = createClient(url, serviceKey);

async function runTest() {
  console.log('=== TESTING SUPABASE STORAGE AND REPORT SUBMISSION ===\n');

  // 1. Test Storage Upload
  console.log('1. Testing Storage Upload to bucket "report-photos"...');
  const dummyIssueId = crypto.randomUUID();
  const testImageBuffer = Buffer.from('data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'utf-8');
  const filePath = `reports/${dummyIssueId}.jpg`;

  const { data: uploadData, error: uploadErr } = await supabase.storage
    .from('report-photos')
    .upload(filePath, testImageBuffer, {
      contentType: 'image/jpeg',
      upsert: true,
    });

  if (uploadErr) {
    throw new Error('Storage upload failed: ' + uploadErr.message);
  }
  console.log('  Upload SUCCESS:', uploadData.path);

  // 2. Test Public URL generation
  const { data: urlData } = supabase.storage
    .from('report-photos')
    .getPublicUrl(filePath);

  console.log('  Public URL generated:', urlData.publicUrl);
  if (!urlData.publicUrl.includes('report-photos') || !urlData.publicUrl.startsWith('https://')) {
    throw new Error('Invalid public URL: ' + urlData.publicUrl);
  }

  // 3. Test Full Report Submission Insertion (001_schema Compliant)
  console.log('\n2. Testing Report Submission to "issues" & "issue_media"...');
  const pointWkt = 'SRID=4326;POINT(77.0871 28.4722)';
  const issuePayload = {
    id: dummyIssueId,
    category: 'pothole',
    severity_user: 'dangerous',
    severity_ai: 'dangerous',
    category_ai: 'pothole',
    category_match: 'match',
    photo_verdict: 'pass',
    description: 'Automated test pothole report',
    geog: pointWkt,
    address: 'DLF Phase 4, Gurugram',
    ward_id: 'a1111111-1111-1111-1111-111111111111',
    assigned_dept: '11111111-1111-1111-1111-111111111111',
    status: 'reported',
    score: 68,
    score_breakdown: { total: 68, band: 'High', severity: 24, location: 19 },
    reasoning_key: { reasoningSentence: 'High priority dangerous pothole near school.' },
    location_source: 'exif',
    location_verified: true,
    needs_review: false,
    reopen_count: 0,
  };

  const { data: insertedIssue, error: issueErr } = await supabase
    .from('issues')
    .insert(issuePayload)
    .select()
    .single();

  if (issueErr) {
    throw new Error('Issue insertion failed: ' + issueErr.message);
  }
  console.log('  Issue inserted SUCCESS! ID:', insertedIssue.id, 'Status:', insertedIssue.status, 'Score:', insertedIssue.score);

  // 4. Attach Media
  const { data: insertedMedia, error: mediaErr } = await supabase
    .from('issue_media')
    .insert({
      issue_id: dummyIssueId,
      kind: 'before',
      url: urlData.publicUrl,
      lat: 28.4722,
      lng: 77.0871,
    })
    .select()
    .single();

  if (mediaErr) {
    throw new Error('Media insertion failed: ' + mediaErr.message);
  }
  console.log('  Media attached SUCCESS! Media ID:', insertedMedia.id, 'Kind:', insertedMedia.kind);

  // 5. Attach Audit Event
  const { data: insertedEvent, error: eventErr } = await supabase
    .from('issue_events')
    .insert({
      issue_id: dummyIssueId,
      role: 'citizen',
      type: 'reported',
      note: 'Citizen submitted report with AI verdict: pass.',
    })
    .select()
    .single();

  if (eventErr) {
    throw new Error('Event insertion failed: ' + eventErr.message);
  }
  console.log('  Event logged SUCCESS! Event Type:', insertedEvent.type);

  // 6. Test Fetching Issue (as done in /api/issues)
  console.log('\n3. Testing Querying Submitted Issues...');
  const { data: fetchedIssues, error: fetchErr } = await supabase
    .from('issues')
    .select('*, issue_media(url, kind), wards(name)')
    .eq('id', dummyIssueId)
    .single();

  if (fetchErr) {
    throw new Error('Fetch failed: ' + fetchErr.message);
  }
  console.log('  Fetched issue successfully:');
  console.log('   - Category:', fetchedIssues.category);
  console.log('   - Score:', fetchedIssues.score);
  console.log('   - Ward:', fetchedIssues.wards?.name);
  console.log('   - Photo URL:', fetchedIssues.issue_media?.[0]?.url);

  // 7. Cleanup
  console.log('\n4. Cleaning up test artifacts...');
  await supabase.from('issue_media').delete().eq('issue_id', dummyIssueId);
  await supabase.from('issue_events').delete().eq('issue_id', dummyIssueId);
  await supabase.from('issues').delete().eq('id', dummyIssueId);
  await supabase.storage.from('report-photos').remove([filePath]);
  console.log('  Cleaned up storage photo and database records.');

  console.log('\n=== ALL TESTS PASSED SUCCESSFULLY! ===');
}

runTest().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
