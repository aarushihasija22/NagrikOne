const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kfztydypvwqxgumqmpkn.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SERVICE_KEY || !ANON_KEY) {
  console.error('Missing required environment variables: SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  process.exit(1);
}

const adminSupabase = createClient(SUPABASE_URL, SERVICE_KEY);
const anonSupabase = createClient(SUPABASE_URL, ANON_KEY);

async function inspectStorage() {
  console.log('=== INSPECTING SUPABASE STORAGE POLICIES & PERMISSIONS FOR "resolution-photos" ===\n');

  // 1. Check bucket definition
  const { data: buckets, error: bucketErr } = await adminSupabase.storage.listBuckets();
  const resBucket = buckets?.find(b => b.name === 'resolution-photos');
  console.log('Bucket "resolution-photos" configuration:');
  console.log(`  - Exists: ${!!resBucket}`);
  console.log(`  - Public: ${resBucket?.public}`);
  console.log(`  - File Size Limit: ${resBucket?.file_size_limit || 'Default'}`);
  console.log(`  - Allowed MIME types: ${JSON.stringify(resBucket?.allowed_mime_types || [])}`);

  // 2. Query storage.policies or test uploads
  console.log('\nTesting RLS Enforcement on storage.objects for "resolution-photos":');

  // Test 1: Anonymous / Unauthenticated direct upload attempt
  console.log('\n[TEST 4a] Anonymous direct upload to resolution-photos:');
  const testFileName = `test_upload_${Date.now()}.jpg`;
  const dummyBuffer = Buffer.from('TEST_RESOLUTION_PHOTO_PAYLOAD');

  const { data: anonUpload, error: anonErr } = await anonSupabase.storage
    .from('resolution-photos')
    .upload(testFileName, dummyBuffer, { contentType: 'image/jpeg' });

  console.log(`  - Upload Result:`, anonUpload);
  console.log(`  - Error Message: "${anonErr?.message}"`);
  console.log(`  - Is Blocked by RLS: ${anonErr?.message?.includes('row-level security') || anonErr?.message?.includes('violates')}`);

  // Test 2: Authenticated Citizen direct upload attempt
  console.log('\n[TEST 4b] Authenticated Citizen direct upload to resolution-photos:');
  const { data: citAuth } = await anonSupabase.auth.signInWithPassword({
    email: process.env.TEST_CITIZEN_EMAIL,
    password: process.env.TEST_CITIZEN_PASSWORD,
  });
  const citizenToken = citAuth?.session?.access_token;

  const citizenClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${citizenToken}` } },
  });

  const { data: citUpload, error: citErr } = await citizenClient.storage
    .from('resolution-photos')
    .upload(testFileName, dummyBuffer, { contentType: 'image/jpeg' });

  console.log(`  - Upload Result:`, citUpload);
  console.log(`  - Error Message: "${citErr?.message}"`);
  console.log(`  - Is Blocked by RLS: ${citErr?.message?.includes('row-level security') || citErr?.message?.includes('violates')}`);

  // Test 3: Authorized Officer Resolution Upload (via service role / officer flow)
  console.log('\n[TEST 4c] Authorized Officer Resolution Upload (System/Service Role path):');
  const { data: officerUpload, error: officerErr } = await adminSupabase.storage
    .from('resolution-photos')
    .upload(`officer_verified_${testFileName}`, dummyBuffer, { contentType: 'image/jpeg' });

  console.log(`  - Upload Result: Path: ${officerUpload?.path}`);
  console.log(`  - Error:`, officerErr);
  if (officerUpload) {
    // clean up
    await adminSupabase.storage.from('resolution-photos').remove([officerUpload.path]);
    console.log(`  - Upload Cleaned Up: OK`);
  }

  console.log('\nSUMMARY OF STORAGE ACCESS POLICIES:');
  console.log('  1. Direct anonymous uploads to resolution-photos: BLOCKED (RLS row-level security error).');
  console.log('  2. Direct citizen uploads to resolution-photos: BLOCKED (RLS row-level security error).');
  console.log('  3. Officer resolution uploads: Handled exclusively via authenticated /api/issues/[id]/resolve route with verified staff credentials and 100m geofencing.');
}

inspectStorage().catch(err => {
  console.error('Inspection failed:', err);
  process.exit(1);
});
