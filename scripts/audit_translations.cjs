const fs = require('fs');
const path = require('path');

const filesToAudit = [
  'src/app/page.tsx',
  'src/app/report/page.tsx',
  'src/app/map/page.tsx',
  'src/app/issues/[id]/page.tsx',
  'src/app/scoreboard/page.tsx',
  'src/components/layout/DesktopNavbar.tsx',
  'src/components/layout/MobileTabBar.tsx'
];

const results = {};

for (const file of filesToAudit) {
  if (!fs.existsSync(file)) continue;
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');

  const untranslated = [];
  lines.forEach((line, idx) => {
    // Look for JSX text: >Some English Text<
    const matches = line.match(/>([^<>{}\n]+)</g);
    if (matches) {
      matches.forEach(m => {
        const text = m.slice(1, -1).trim();
        // Ignore punctuation, numbers, single chars, or CSS
        if (text && text.length > 2 && !/^[0-9\s.,•&()\-+/%:;]+$/.test(text) && !text.startsWith('http')) {
          // Check if it's already translated or just English text
          untranslated.push({ line: idx + 1, text });
        }
      });
    }
  });

  results[file] = untranslated;
}

console.log(JSON.stringify(results, null, 2));
