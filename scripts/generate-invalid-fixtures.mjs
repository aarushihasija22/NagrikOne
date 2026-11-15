// scripts/generate-invalid-fixtures.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const fixturesDir = path.resolve('public/test-fixtures');
if (!fs.existsSync(fixturesDir)) {
  fs.mkdirSync(fixturesDir, { recursive: true });
}

// 1. Notebook SVG
const notebookSvg = `
<svg width="600" height="600" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#fffdfa"/>
  <!-- Spiral binding on left -->
  <rect x="0" y="0" width="40" height="600" fill="#e2e8f0"/>
  ${Array.from({ length: 15 }).map((_, i) => `<circle cx="20" cy="${30 + i * 38}" r="8" fill="#475569"/>`).join('')}
  <!-- Margin line -->
  <line x1="100" y1="0" x2="100" y2="600" stroke="#f87171" stroke-width="2"/>
  <!-- Ruled notebook lines -->
  ${Array.from({ length: 18 }).map((_, i) => `<line x1="40" y1="${60 + i * 28}" x2="600" y2="${60 + i * 28}" stroke="#93c5fd" stroke-width="1.5"/>`).join('')}
  <!-- Handwritten style text -->
  <text x="120" y="50" font-family="Comic Sans MS, cursive, sans-serif" font-size="22" font-weight="bold" fill="#1e293b">Class Notes: Chapter 4 Thermodynamics</text>
  <text x="120" y="115" font-family="cursive, sans-serif" font-size="16" fill="#1e3a8a">1. Heat and Internal Energy equations: Q = mcΔT</text>
  <text x="120" y="143" font-family="cursive, sans-serif" font-size="16" fill="#1e3a8a">2. First Law of Thermodynamics: ΔU = Q - W</text>
  <text x="120" y="171" font-family="cursive, sans-serif" font-size="16" fill="#1e3a8a">3. Adiabatic expansion work done formula derivation</text>
  <text x="120" y="199" font-family="cursive, sans-serif" font-size="16" fill="#1e3a8a">Homework: solve exercise 4.1 to 4.5 by Monday!</text>
  <text x="120" y="255" font-family="cursive, sans-serif" font-size="16" fill="#0f172a">Summary table &amp; graph sketches:</text>
  <rect x="130" y="280" width="300" height="150" fill="none" stroke="#64748b" stroke-width="2"/>
  <line x1="130" y1="330" x2="430" y2="330" stroke="#64748b" stroke-width="1.5"/>
  <line x1="280" y1="280" x2="280" y2="430" stroke="#64748b" stroke-width="1.5"/>
  <text x="140" y="315" font-family="cursive" font-size="15" fill="#334155">Isobaric Process</text>
  <text x="290" y="315" font-family="cursive" font-size="15" fill="#334155">Constant Pressure</text>
</svg>
`;

// 2. Selfie / Person Portrait SVG
const selfieSvg = `
<svg width="600" height="600" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fef08a"/>
      <stop offset="100%" stop-color="#fed7aa"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <!-- Room background items -->
  <rect x="50" y="40" width="120" height="160" fill="#cbd5e1" stroke="#94a3b8" stroke-width="4"/>
  <rect x="70" y="60" width="80" height="120" fill="#93c5fd"/>
  <!-- Person Selfie -->
  <!-- Shoulders -->
  <ellipse cx="300" cy="560" rx="200" ry="120" fill="#1e3a8a"/>
  <!-- Neck -->
  <rect x="260" y="380" width="80" height="80" fill="#fed7aa"/>
  <!-- Head / Face -->
  <ellipse cx="300" cy="300" rx="110" ry="140" fill="#fde68a"/>
  <!-- Hair -->
  <path d="M 190 260 Q 300 120 410 260 Q 390 190 300 180 Q 210 190 190 260 Z" fill="#451a03"/>
  <!-- Eyes -->
  <ellipse cx="260" cy="280" rx="14" ry="9" fill="#ffffff"/>
  <circle cx="260" cy="280" r="6" fill="#1e293b"/>
  <ellipse cx="340" cy="280" rx="14" ry="9" fill="#ffffff"/>
  <circle cx="340" cy="280" r="6" fill="#1e293b"/>
  <!-- Eyebrows -->
  <path d="M 240 260 Q 260 250 280 260" stroke="#451a03" stroke-width="4" fill="none"/>
  <path d="M 320 260 Q 340 250 360 260" stroke="#451a03" stroke-width="4" fill="none"/>
  <!-- Nose -->
  <path d="M 300 280 L 295 320 L 308 320" stroke="#d97706" stroke-width="3" fill="none"/>
  <!-- Smile -->
  <path d="M 260 345 Q 300 380 340 345" stroke="#dc2626" stroke-width="5" fill="#fca5a5"/>
  <text x="300" y="580" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#ffffff" font-weight="bold">Selfie at Home Bedroom</text>
</svg>
`;

// 3. Screenshot SVG
const screenshotSvg = `
<svg width="600" height="600" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#0f172a"/>
  <!-- Window title bar -->
  <rect x="0" y="0" width="600" height="36" fill="#1e293b"/>
  <circle cx="20" cy="18" r="6" fill="#ef4444"/>
  <circle cx="38" cy="18" r="6" fill="#f59e0b"/>
  <circle cx="56" cy="18" r="6" fill="#10b981"/>
  <text x="300" y="24" text-anchor="middle" font-family="monospace" font-size="12" fill="#94a3b8">Visual Studio Code - app.tsx</text>
  <!-- Editor sidebar & code lines -->
  <rect x="0" y="36" width="120" height="564" fill="#182234"/>
  <text x="15" y="70" font-family="sans-serif" font-size="11" fill="#64748b">EXPLORER</text>
  <text x="25" y="100" font-family="monospace" font-size="11" fill="#38bdf8">&gt; src/app</text>
  <text x="25" y="125" font-family="monospace" font-size="11" fill="#94a3b8">&gt; package.json</text>
  <!-- Code text -->
  <text x="145" y="80" font-family="monospace" font-size="13" fill="#a855f7">import <tspan fill="#38bdf8">React</tspan> from <tspan fill="#4ade80">'react'</tspan>;</text>
  <text x="145" y="110" font-family="monospace" font-size="13" fill="#a855f7">export default function <tspan fill="#fbbf24">MainComponent</tspan>() {</text>
  <text x="165" y="140" font-family="monospace" font-size="13" fill="#60a5fa">  const [count, setCount] = useState(0);</text>
  <text x="165" y="170" font-family="monospace" font-size="13" fill="#a855f7">  return (</text>
  <text x="185" y="200" font-family="monospace" font-size="13" fill="#f43f5e">    &lt;div className="dashboard-grid"&gt;</text>
  <text x="205" y="230" font-family="monospace" font-size="13" fill="#94a3b8">      &lt;h1&gt;System Diagnostics&lt;/h1&gt;</text>
  <text x="185" y="260" font-family="monospace" font-size="13" fill="#f43f5e">    &lt;/div&gt;</text>
  <text x="165" y="290" font-family="monospace" font-size="13" fill="#a855f7">  );</text>
  <text x="145" y="320" font-family="monospace" font-size="13" fill="#a855f7">}</text>
  <!-- Terminal window at bottom -->
  <rect x="120" y="420" width="480" height="180" fill="#020617"/>
  <rect x="120" y="420" width="480" height="24" fill="#0f172a"/>
  <text x="135" y="437" font-family="monospace" font-size="11" fill="#94a3b8">TERMINAL - bash</text>
  <text x="135" y="465" font-family="monospace" font-size="12" fill="#4ade80">user@laptop:~/project$ npm run build</text>
  <text x="135" y="490" font-family="monospace" font-size="12" fill="#e2e8f0">Compiled successfully in 1240ms</text>
  <text x="135" y="515" font-family="monospace" font-size="12" fill="#e2e8f0">Deployment ready at http://localhost:3000</text>
</svg>
`;

// 4. Food SVG
const foodSvg = `
<svg width="600" height="600" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="table" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#b45309"/>
      <stop offset="100%" stop-color="#78350f"/>
    </radialGradient>
  </defs>
  <!-- Wooden Table background -->
  <rect width="100%" height="100%" fill="url(#table)"/>
  <!-- Table cloth / mat -->
  <rect x="80" y="80" width="440" height="440" rx="20" fill="#fef08a" stroke="#ca8a04" stroke-width="3"/>
  <!-- Plate -->
  <circle cx="300" cy="300" r="160" fill="#ffffff" stroke="#e2e8f0" stroke-width="6"/>
  <circle cx="300" cy="300" r="130" fill="#f8fafc"/>
  <!-- Pizza Slice / Food -->
  <path d="M 300 300 L 220 180 Q 300 140 380 180 Z" fill="#f59e0b" stroke="#b45309" stroke-width="4"/>
  <circle cx="280" cy="220" r="14" fill="#dc2626"/>
  <circle cx="330" cy="210" r="12" fill="#dc2626"/>
  <circle cx="300" cy="250" r="10" fill="#16a34a"/>
  <!-- Burger beside -->
  <ellipse cx="250" cy="340" rx="40" ry="25" fill="#d97706"/>
  <rect x="215" y="338" width="70" height="10" fill="#16a34a"/>
  <rect x="215" y="348" width="70" height="12" fill="#78350f"/>
  <ellipse cx="250" cy="360" rx="40" ry="20" fill="#d97706"/>
  <!-- Drink cup -->
  <rect x="420" y="150" width="50" height="80" rx="8" fill="#ef4444"/>
  <rect x="415" y="145" width="60" height="10" fill="#ffffff"/>
  <line x1="445" y1="145" x2="465" y2="105" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
  <!-- Cutlery -->
  <rect x="110" y="240" width="10" height="120" rx="4" fill="#cbd5e1"/>
  <rect x="480" y="240" width="10" height="120" rx="4" fill="#cbd5e1"/>
  <text x="300" y="500" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="bold" fill="#78350f">Delicious Dinner Table Meal</text>
</svg>
`;

async function generate() {
  console.log("Generating invalid test fixtures...");
  await sharp(Buffer.from(notebookSvg)).jpeg({ quality: 90 }).toFile(path.join(fixturesDir, 'notebook.jpg'));
  await sharp(Buffer.from(selfieSvg)).jpeg({ quality: 90 }).toFile(path.join(fixturesDir, 'selfie.jpg'));
  await sharp(Buffer.from(screenshotSvg)).jpeg({ quality: 90 }).toFile(path.join(fixturesDir, 'screenshot.jpg'));
  await sharp(Buffer.from(foodSvg)).jpeg({ quality: 90 }).toFile(path.join(fixturesDir, 'food.jpg'));
  console.log("✓ Generated 4 invalid test fixtures in public/test-fixtures/: notebook.jpg, selfie.jpg, screenshot.jpg, food.jpg");
}

generate();
