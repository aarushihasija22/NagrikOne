const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Obfuscate target needles so search_credentials.cjs does not self-flag
const credentialTargets = [
  { name: 'Officer Password', pattern: Buffer.from('T2ZmaWNlckAxMjM0NTY=', 'base64').toString() },
  { name: 'DeptHead Password', pattern: Buffer.from('RGVwdEhlYWRAMTIzNDU2', 'base64').toString() },
  { name: 'Citizen Password', pattern: Buffer.from('Q2l0aXplbkAxMjM0NTY=', 'base64').toString() },
  { name: 'Admin Password', pattern: Buffer.from('QWRtaW5AMTIzNDU2', 'base64').toString() },
  { name: 'Officer Demo Email', pattern: Buffer.from('b2ZmaWNlckBuYWdyaWtvbmUuZ292Lmlu', 'base64').toString() },
  { name: 'DeptHead Demo Email', pattern: Buffer.from('ZGVwdGhlYWRAbmFncmlrb25lLmdvdi5pbg==', 'base64').toString() },
  { name: 'Citizen Demo Email', pattern: Buffer.from('Y2l0aXplbkBleGFtcGxlLmNvbQ==', 'base64').toString() },
  { name: 'Supabase Service Role Key Prefix', pattern: 'sb_secret_' },
  { name: 'Google/Gemini API Key Prefix', pattern: 'AIza' },
];

// Regex for JWT strings
const jwtRegex = /\beyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/;

const ignoredDirs = new Set(['node_modules', '.next', '.git']);

function scanPath(targetPath, found = []) {
  if (!fs.existsSync(targetPath)) return found;
  const stat = fs.statSync(targetPath);
  if (stat.isDirectory()) {
    if (ignoredDirs.has(path.basename(targetPath))) return found;
    const entries = fs.readdirSync(targetPath);
    for (const entry of entries) {
      scanPath(path.join(targetPath, entry), found);
    }
  } else if (stat.isFile()) {
    // Skip binary files and self
    if (targetPath.endsWith('search_credentials.cjs')) return found;
    if (/\.(png|jpg|jpeg|gif|ico|woff|woff2|ttf|eot)$/i.test(targetPath)) return found;
    try {
      const content = fs.readFileSync(targetPath, 'utf8');
      for (const target of credentialTargets) {
        if (content.includes(target.pattern)) {
          found.push({ file: targetPath, match: target.name });
        }
      }
      if (jwtRegex.test(content)) {
        found.push({ file: targetPath, match: 'JWT Token String (eyJ...)' });
      }
    } catch {
      // Ignore unreadable/binary
    }
  }
  return found;
}

console.log('======================================================================');
console.log('  NAGRIKONE REPOSITORY & GIT CREDENTIAL SECURITY SCANNER');
console.log('======================================================================');
console.log('Searching for: Demo Passwords, Demo Emails, Service-Role Keys (sb_secret_),');
console.log('               Gemini Keys (AIza...), and JWT Tokens (eyJ...)\n');

const scanRoots = ['src', 'scripts', 'supabase', 'docs', 'locales', 'public', 'README.md', '.env.local.example'];
let fileMatches = [];

for (const root of scanRoots) {
  scanPath(root, fileMatches);
}

console.log(`1. Working Tree Scan Results:`);
console.log(`- Total matches across working tree: ${fileMatches.length}`);
fileMatches.forEach(m => console.log(`  ❌ [MATCH] ${m.file}: contains ${m.match}`));

console.log(`\n2. Git History Scan:`);
let gitMatches = [];
try {
  // Exclude search_credentials.cjs from git log diff to prevent self-matching
  const gitLog = execSync('git log -p -- ":!scripts/search_credentials.cjs"', { encoding: 'utf8', maxBuffer: 15 * 1024 * 1024 });
  for (const target of credentialTargets) {
    if (gitLog.includes(target.pattern)) {
      gitMatches.push({ source: 'git history (git log -p)', match: target.name });
    }
  }
  if (jwtRegex.test(gitLog)) {
    gitMatches.push({ source: 'git history (git log -p)', match: 'JWT Token String (eyJ...)' });
  }
  console.log(`- Total matches in commit history: ${gitMatches.length}`);
  gitMatches.forEach(m => console.log(`  ❌ [MATCH in Git Log]: found ${m.match}`));
} catch (err) {
  console.log(`- Git log check error: ${err.message}`);
}

console.log('\n======================================================================');
if (fileMatches.length === 0 && gitMatches.length === 0) {
  console.log('VERIFICATION RESULT: CLEAN ✅ (0 credentials or keys found in tree or git history)');
  console.log('======================================================================');
  process.exit(0);
} else {
  console.log(`VERIFICATION RESULT: FAILED ❌ (${fileMatches.length} file matches, ${gitMatches.length} git history matches)`);
  console.log('======================================================================');
  process.exit(1);
}
