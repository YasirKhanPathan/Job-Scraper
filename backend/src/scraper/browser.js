const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const path = require('path');
const fs = require('fs');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

puppeteer.use(StealthPlugin());

const USER_DATA_DIR = path.join(__dirname, '../../.browser-data');
const SCREENSHOT_DIR = path.join(__dirname, '../../debug-screenshots');

let browserInstance = null;
let isLaunching = false;

// Current Chrome 130 user agents (matches Puppeteer 22.x bundled Chromium)
const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
];

const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1366, height: 768 },
  { width: 1536, height: 864 },
  { width: 1440, height: 900 },
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function ensureDirectories() {
  [USER_DATA_DIR, SCREENSHOT_DIR].forEach((dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
}

ensureDirectories();

function getBrowserOptions() {
  const args = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-accelerated-2d-canvas',
    '--disable-gpu',
    '--window-size=1920,1080',
    '--disable-blink-features=AutomationControlled',
    '--disable-infobars',
    '--lang=en-US,en',
    '--disable-extensions',
    '--disable-sync',
    '--no-first-run',
  ];

  // Proxy support via environment variable
  const proxy = process.env.PROXY_SERVER;
  if (proxy) {
    args.push(`--proxy-server=${proxy}`);
    console.log(`Using proxy: ${proxy}`);
  }

  return {
    headless: 'new',
    userDataDir: USER_DATA_DIR,
    args,
  };
}

async function getBrowser() {
  if (browserInstance && browserInstance.connected) {
    return browserInstance;
  }

  if (isLaunching) {
    await new Promise((resolve) => {
      const check = setInterval(() => {
        if (!isLaunching && browserInstance && browserInstance.connected) {
          clearInterval(check);
          resolve();
        }
      }, 500);
    });
    return browserInstance;
  }

  isLaunching = true;
  try {
    const options = getBrowserOptions();
    browserInstance = await puppeteer.launch(options);
    console.log('Browser launched with stealth + persistent session');

    browserInstance.on('disconnected', () => {
      browserInstance = null;
      console.log('Browser disconnected');
    });

    return browserInstance;
  } catch (err) {
    console.error('Failed to launch browser:', err.message);
    throw err;
  } finally {
    isLaunching = false;
  }
}

async function closeBrowser() {
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
    console.log('Browser closed');
  }
}

async function newPage() {
  const browser = await getBrowser();
  const page = await browser.newPage();

  const viewport = pickRandom(VIEWPORTS);
  await page.setViewport(viewport);

  const ua = pickRandom(USER_AGENTS);
  await page.setUserAgent(ua);

  // Let stealth plugin handle all fingerprinting
  // Only set minimal, non-conflicting headers
  await page.setExtraHTTPHeaders({
    'Accept-Language': 'en-US,en;q=0.9',
  });

  // Minimal overrides that don't conflict with stealth
  await page.evaluateOnNewDocument(() => {
    // Only override webdriver if stealth hasn't already
    if (navigator.webdriver) {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    }
  });

  await page.setCacheEnabled(true);

  // Handle proxy authentication if needed
  const proxyUser = process.env.PROXY_USERNAME;
  const proxyPass = process.env.PROXY_PASSWORD;
  if (proxyUser && proxyPass) {
    await page.authenticate({ username: proxyUser, password: proxyPass });
  }

  return page;
}

async function humanScroll(page, times = null) {
  const scrollCount = times || Math.floor(Math.random() * 3) + 1;
  for (let i = 0; i < scrollCount; i++) {
    const distance = Math.floor(Math.random() * 400) + 200;
    await page.evaluate((d) => window.scrollBy(0, d), distance);
    await delay(Math.floor(Math.random() * 1500) + 500);
  }
}

async function humanMouseMove(page) {
  const viewport = page.viewport();
  const x = Math.floor(Math.random() * (viewport.width - 100)) + 50;
  const y = Math.floor(Math.random() * (viewport.height - 100)) + 50;
  await page.mouse.move(x, y, { steps: Math.floor(Math.random() * 10) + 5 });
  await delay(Math.floor(Math.random() * 500) + 200);
}

async function simulateHumanBehavior(page) {
  await humanMouseMove(page);
  await delay(Math.floor(Math.random() * 1000) + 500);
  await humanScroll(page, Math.floor(Math.random() * 2) + 1);
  await humanMouseMove(page);
}

async function debugScreenshot(page, name) {
  try {
    const filename = `${name}-${Date.now()}.png`;
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, filename), fullPage: true });
    console.log(`Debug screenshot: ${filename}`);
  } catch (e) {
    console.error('Screenshot failed:', e.message);
  }
}

async function isCaptchaPage(page) {
  try {
    const result = await page.evaluate(() => {
      const body = document.body ? document.body.innerText : '';
      const html = document.documentElement.innerHTML;

      const captchaIndicators = [
        'captcha',
        'CAPTCHA',
        'unusual traffic',
        'robot',
        'verify you are human',
        'are you a human',
        'automated queries',
        'blocked',
        'security check',
        'Additional Verification Required',
        'Incompatible browser extension',
        'Just a moment',
      ];

      for (const indicator of captchaIndicators) {
        if (body.includes(indicator) || html.includes(indicator)) {
          return indicator;
        }
      }

      const iframes = document.querySelectorAll('iframe');
      for (const iframe of iframes) {
        const src = iframe.src || '';
        if (src.includes('recaptcha') || src.includes('captcha')) {
          return 'recaptcha iframe found';
        }
      }

      return null;
    });

    return result;
  } catch {
    return null;
  }
}

module.exports = {
  getBrowser,
  closeBrowser,
  newPage,
  humanScroll,
  humanMouseMove,
  simulateHumanBehavior,
  debugScreenshot,
  isCaptchaPage,
  pickRandom,
};
