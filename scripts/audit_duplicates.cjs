const fs = require('fs');

const pages = [
  'src/app/page.tsx',
  'src/app/report/page.tsx',
  'src/app/map/page.tsx',
  'src/app/issues/[id]/page.tsx',
  'src/app/officer/page.tsx',
  'src/app/scoreboard/page.tsx',
  'src/app/profile/page.tsx',
  'src/app/how-scoring-works/page.tsx'
];

let duplicatesFound = 0;

for (const p of pages) {
  if (!fs.existsSync(p)) continue;
  const content = fs.readFileSync(p, 'utf8');

  // Headings
  const headings = content.match(/<h[1-4][^>]*>(.*?)<\/h[1-4]>/g) || [];
  const textHeadings = headings.map(h => h.replace(/<[^>]+>/g, '').trim()).filter(Boolean);
  const headingCounts = {};
  textHeadings.forEach(h => headingCounts[h] = (headingCounts[h] || 0) + 1);
  for (const [h, count] of Object.entries(headingCounts)) {
    if (count > 1) {
      console.log(`Duplicate heading in ${p}: "${h}" (${count} times)`);
      duplicatesFound++;
    }
  }

  // Buttons outside loops/maps
  const buttons = content.match(/<button[^>]*>(.*?)<\/button>/gs) || [];
  const textButtons = buttons.map(b => b.replace(/<[^>]+>/g, '').trim().replace(/\s+/g, ' ')).filter(Boolean);
  const btnCounts = {};
  textButtons.forEach(b => btnCounts[b] = (btnCounts[b] || 0) + 1);
  for (const [b, count] of Object.entries(btnCounts)) {
    if (count > 1 && b.length > 3 && !['cancel', 'close', 'back', 'next', 'view', 'edit'].includes(b.toLowerCase())) {
      console.log(`Repeated button in ${p}: "${b}" (${count} times)`);
    }
  }
}

if (duplicatesFound === 0) {
  console.log('No duplicate headings found across main page components.');
}
