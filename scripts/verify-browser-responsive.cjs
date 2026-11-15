const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:3000';
const SCREENSHOT_DIR = path.resolve('docs/screenshots');

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

const routes = [
  { path: '/', name: 'home' },
  { path: '/report', name: 'report' },
  { path: '/map', name: 'map' },
  { path: '/issues/00000000-0000-0000-0000-000000000073', name: 'issue-detail' },
  { path: '/officer', name: 'officer' },
  { path: '/scoreboard', name: 'scoreboard' },
];

async function run() {
  console.log('--- STARTING REAL BROWSER RESPONSIVE VERIFICATION ---\n');
  console.log(`Target: ${BASE_URL}`);
  console.log(`Chrome Executable: ${CHROME_PATH}`);
  console.log(`Screenshots Directory: ${SCREENSHOT_DIR}\n`);

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });

  const page = await browser.newPage();
  const results = [];

  for (const r of routes) {
    const fullUrl = `${BASE_URL}${r.path}`;
    console.log(`\n========================================`);
    console.log(`Testing Route: ${r.path} (${r.name})`);
    console.log(`========================================`);

    // 1. MOBILE VIEWPORT (375 x 667)
    await page.setViewport({ width: 375, height: 667 });
    await page.goto(fullUrl, { waitUntil: 'load', timeout: 30000 });
    await new Promise((res) => setTimeout(res, 800));

    const mobileCheck = await page.evaluate(() => {
      const topNavbar = document.querySelector('header');
      const bottomTabBar = document.querySelector('nav[aria-label="Mobile Navigation"]');

      const topNavDisplay = topNavbar ? window.getComputedStyle(topNavbar).display : 'null';
      const bottomBarDisplay = bottomTabBar ? window.getComputedStyle(bottomTabBar).display : 'null';

      const scrollW = document.documentElement.scrollWidth;
      const innerW = window.innerWidth;
      const noOverflow = scrollW <= innerW;

      return {
        topNavDisplay,
        bottomBarDisplay,
        topNavHidden: topNavDisplay === 'none',
        bottomBarVisible: bottomBarDisplay !== 'none',
        scrollW,
        innerW,
        noOverflow,
      };
    });

    const mobileScreenshot = path.join(SCREENSHOT_DIR, `${r.name}-375.png`);
    await page.screenshot({ path: mobileScreenshot, fullPage: false });

    console.log(`[375px Mobile]`);
    console.log(`- Bottom Tab Bar: ${mobileCheck.bottomBarVisible ? 'VISIBLE ✅' : 'HIDDEN ❌'} (display: ${mobileCheck.bottomBarDisplay})`);
    console.log(`- Top Desktop Navbar: ${mobileCheck.topNavHidden ? 'HIDDEN ✅' : 'VISIBLE ❌'} (display: ${mobileCheck.topNavDisplay})`);
    console.log(`- Horizontal Overflow: ${mobileCheck.noOverflow ? 'NO OVERFLOW ✅' : 'OVERFLOW DETECTED ❌'} (scrollWidth: ${mobileCheck.scrollW}px, innerWidth: ${mobileCheck.innerW}px)`);
    console.log(`- Screenshot: docs/screenshots/${r.name}-375.png`);

    // 2. DESKTOP VIEWPORT (1440 x 900)
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(fullUrl, { waitUntil: 'load', timeout: 30000 });
    await new Promise((res) => setTimeout(res, 800));

    const desktopCheck = await page.evaluate(() => {
      const topNavbar = document.querySelector('header');
      const bottomTabBar = document.querySelector('nav[aria-label="Mobile Navigation"]');

      const topNavDisplay = topNavbar ? window.getComputedStyle(topNavbar).display : 'null';
      const bottomBarDisplay = bottomTabBar ? window.getComputedStyle(bottomTabBar).display : 'null';

      const scrollW = document.documentElement.scrollWidth;
      const innerW = window.innerWidth;
      const noOverflow = scrollW <= innerW;

      return {
        topNavDisplay,
        bottomBarDisplay,
        topNavVisible: topNavDisplay !== 'none',
        bottomBarHidden: bottomBarDisplay === 'none',
        scrollW,
        innerW,
        noOverflow,
      };
    });

    const desktopScreenshot = path.join(SCREENSHOT_DIR, `${r.name}-1440.png`);
    await page.screenshot({ path: desktopScreenshot, fullPage: false });

    console.log(`[1440px Desktop]`);
    console.log(`- Top Desktop Navbar: ${desktopCheck.topNavVisible ? 'VISIBLE ✅' : 'HIDDEN ❌'} (display: ${desktopCheck.topNavDisplay})`);
    console.log(`- Bottom Tab Bar: ${desktopCheck.bottomBarHidden ? 'HIDDEN ✅' : 'VISIBLE ❌'} (display: ${desktopCheck.bottomBarDisplay})`);
    console.log(`- Horizontal Overflow: ${desktopCheck.noOverflow ? 'NO OVERFLOW ✅' : 'OVERFLOW DETECTED ❌'} (scrollWidth: ${desktopCheck.scrollW}px, innerWidth: ${desktopCheck.innerW}px)`);
    console.log(`- Screenshot: docs/screenshots/${r.name}-1440.png`);

    const passed =
      mobileCheck.bottomBarVisible &&
      mobileCheck.topNavHidden &&
      mobileCheck.noOverflow &&
      desktopCheck.topNavVisible &&
      desktopCheck.bottomBarHidden &&
      desktopCheck.noOverflow;

    results.push({
      route: r.path,
      name: r.name,
      mobile: mobileCheck,
      desktop: desktopCheck,
      passed,
    });
  }

  // 3. OFFICER ACCESS CHECK: Unauthenticated / Citizen access
  console.log(`\n========================================`);
  console.log(`Testing Officer Access Gate`);
  console.log(`========================================`);
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE_URL}/officer`, { waitUntil: 'load' });
  await new Promise((res) => setTimeout(res, 800));

  const officerGateInfo = await page.evaluate(() => {
    const text = document.body.innerText;
    const hasQueue = text.includes('Assigned Issues') || text.includes('Resolution Pipeline') || text.includes('Work Orders');
    const hasRestrictedNotice = text.includes('Municipal Officer Portal') || text.includes('Restricted workspace') || text.includes('Access Restricted');
    return { hasQueue, hasRestrictedNotice, pageSnippet: text.slice(0, 300) };
  });

  const officerBlockedScreenshot = path.join(SCREENSHOT_DIR, 'officer-access-restricted.png');
  await page.screenshot({ path: officerBlockedScreenshot, fullPage: false });

  console.log(`- Officer Queue Exposed: ${officerGateInfo.hasQueue ? 'EXPOSED ❌' : 'BLOCKED / HIDDEN ✅'}`);
  console.log(`- Restricted/Auth Notice Present: ${officerGateInfo.hasRestrictedNotice ? 'YES ✅' : 'NO ❌'}`);
  console.log(`- Screenshot: docs/screenshots/officer-access-restricted.png`);

  await browser.close();

  // Summary Table
  console.log('\n========================================================================================');
  console.log('SUMMARY OF REAL BROWSER VERIFICATION (Chrome)');
  console.log('========================================================================================');
  console.log('| Route | 375px TabBar | 375px Nav Hidden | 375px Overflow | 1440px Nav | 1440px TabBar Hidden | 1440px Overflow | Status |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const res of results) {
    console.log(
      `| ${res.route.padEnd(20)} | ` +
      `${(res.mobile.bottomBarVisible ? 'PASS' : 'FAIL').padEnd(12)} | ` +
      `${(res.mobile.topNavHidden ? 'PASS' : 'FAIL').padEnd(16)} | ` +
      `${(res.mobile.noOverflow ? 'PASS' : 'FAIL').padEnd(14)} | ` +
      `${(res.desktop.topNavVisible ? 'PASS' : 'FAIL').padEnd(10)} | ` +
      `${(res.desktop.bottomBarHidden ? 'PASS' : 'FAIL').padEnd(20)} | ` +
      `${(res.desktop.noOverflow ? 'PASS' : 'FAIL').padEnd(15)} | ` +
      `${res.passed ? 'PASS ✅' : 'FAIL ❌'} |`
    );
  }
}

run().catch((err) => {
  console.error('Browser verification failed:', err);
  process.exit(1);
});
