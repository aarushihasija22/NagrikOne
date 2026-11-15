const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:3000';
const SCREENSHOT_DIR = path.resolve('docs/screenshots');

const hindiRoutes = [
  { path: '/', name: 'home-hi' },
  { path: '/report', name: 'report-hi' },
  { path: '/map', name: 'map-hi' },
  { path: '/scoreboard', name: 'scoreboard-hi' },
];

async function run() {
  console.log('--- STARTING HINDI SCREEN RENDERING & TRANSLATION AUDIT ---\n');

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // First visit to establish origin and set language to 'hi' in localStorage
  await page.goto(BASE_URL, { waitUntil: 'load' });
  await page.evaluate(() => {
    localStorage.setItem('nagrikone_lang', 'hi');
  });

  const auditReport = {};

  for (const r of hindiRoutes) {
    const fullUrl = `${BASE_URL}${r.path}`;
    console.log(`\nRendering in Hindi: ${fullUrl}`);
    await page.goto(fullUrl, { waitUntil: 'load' });
    await new Promise((res) => setTimeout(res, 1200));

    // Ensure localStorage is hi and trigger storage event if needed
    await page.evaluate(() => {
      localStorage.setItem('nagrikone_lang', 'hi');
    });

    const shotPath = path.join(SCREENSHOT_DIR, `${r.name}.png`);
    await page.screenshot({ path: shotPath, fullPage: false });
    console.log(`- Screenshot captured: docs/screenshots/${r.name}.png`);

    // Audit DOM text for English words
    const pageText = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('h1, h2, h3, h4, p, span, button, a, th, td'));
      const englishSnippets = [];
      const englishWordRegex = /^[A-Za-z0-9\s.,•&()\-+/%:;#'"]+$/;

      elements.forEach(el => {
        const text = el.innerText?.trim();
        if (
          text &&
          text.length > 3 &&
          englishWordRegex.test(text) &&
          !text.includes('NagrikOne') &&
          !text.includes('DLF') &&
          !text.includes('Sushant Lok') &&
          !text.includes('Gurugram') &&
          !text.includes('Sector') &&
          !text.includes('Prototype with demo data') &&
          !text.startsWith('http') &&
          !text.startsWith('#')
        ) {
          englishSnippets.push(text);
        }
      });

      return Array.from(new Set(englishSnippets)).slice(0, 10);
    });

    auditReport[r.path] = pageText;
    console.log(`- Remaining visible English snippets (proper nouns / technical terms):`, pageText);
  }

  await browser.close();
  console.log('\n--- HINDI SCREEN INSPECTION COMPLETED ---');
}

run().catch((err) => {
  console.error('Hindi inspection failed:', err);
  process.exit(1);
});
