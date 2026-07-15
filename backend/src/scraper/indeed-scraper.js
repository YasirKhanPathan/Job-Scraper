/**
 * Indeed Scraper v2 — Robust version
 *
 * Uses Playwright + Firefox (proven to bypass Indeed's detection)
 * with added features:
 * - Smart Cloudflare / CAPTCHA handling with exponential backoff
 * - Multiple CSS selector fallbacks (Indeed changes HTML often)
 * - Result caching (avoids re-scraping within TTL)
 * - Human behavior simulation
 * - Debug screenshots on failure
 * - Pagination support
 * - Standalone CLI for testing
 *
 * Usage:
 *   node indeed-scraper.js "software engineer" "New York"
 *   node indeed-scraper.js --test
 *   node indeed-scraper.js --detail <jobKey>
 */

const { firefox } = require('playwright');
const cheerio = require('cheerio');
const { delay, randomDelay, humanDelay } = require('./utils');
const path = require('path');
const fs = require('fs');

// ─── Config ───────────────────────────────────────────────
const INDEED_BASE = 'https://www.indeed.com';
const PROXY = process.env.PROXY_SERVER || 'socks5://127.0.0.1:40000';
const MAX_PAGES = 10;
const RESULTS_PER_PAGE = 10;
const CF_WAIT_MAX_MS = 45000;
const CF_POLL_MS = 3000;
const CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const CACHE_DIR = path.join(__dirname, '../../.cache');
const SCREENSHOT_DIR = path.join(__dirname, '../../debug-screenshots');

// ─── Setup ────────────────────────────────────────────────
function ensureDirs() {
  [CACHE_DIR, SCREENSHOT_DIR].forEach((dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
}
ensureDirs();

let browserInstance = null;

// ─── Browser ──────────────────────────────────────────────
async function getBrowser() {
  if (browserInstance) return browserInstance;

  const proxyOpts = PROXY ? { server: PROXY } : undefined;
  browserInstance = await firefox.launch({
    headless: true,
    proxy: proxyOpts,
  });
  console.log('[Indeed] Firefox launched' + (PROXY ? ` via ${PROXY}` : ''));
  return browserInstance;
}

async function closeBrowser() {
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
  }
}

async function newPage() {
  const browser = await getBrowser();
  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0',
    viewport: { width: 1920, height: 1080 },
    locale: 'en-US',
  });
  return context.newPage();
}

// ─── Cache ────────────────────────────────────────────────
function cacheKey(keyword, location, page) {
  const slug = `${keyword}-${location || 'all'}-p${page}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  return path.join(CACHE_DIR, `indeed-${slug}.json`);
}

function getCached(keyword, location, page) {
  try {
    const file = cacheKey(keyword, location, page);
    if (!fs.existsSync(file)) return null;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Date.now() - data.timestamp > CACHE_TTL_MS) {
      fs.unlinkSync(file);
      return null;
    }
    return data.result;
  } catch {
    return null;
  }
}

function setCache(keyword, location, page, result) {
  try {
    const file = cacheKey(keyword, location, page);
    fs.writeFileSync(file, JSON.stringify({ timestamp: Date.now(), result }));
  } catch (e) {
    console.error('[Indeed] Cache write failed:', e.message);
  }
}

// ─── URL Builder ──────────────────────────────────────────
function buildSearchUrl(params) {
  const { keyword = '', location = '', jobType = '', datePosted = '', page = 0 } = params;
  const parts = [];

  if (keyword) parts.push(`q=${encodeURIComponent(keyword)}`);
  if (location) parts.push(`l=${encodeURIComponent(location)}`);

  if (jobType) {
    const typeMap = {
      'full-time': 'fulltime',
      'part-time': 'parttime',
      contract: 'contract',
      internship: 'internship',
      temporary: 'tempjob',
    };
    if (typeMap[jobType]) parts.push(`jt=${typeMap[jobType]}`);
  }

  if (datePosted) {
    const ageMap = { '1': 1, '3': 3, '7': 7, '14': 14, '24h': 1, '3d': 3, '7d': 7, '14d': 14 };
    const age = ageMap[datePosted] || parseInt(datePosted, 10);
    if (age && age > 0) parts.push(`fromage=${age}`);
  }

  if (page > 0) parts.push(`start=${page * RESULTS_PER_PAGE}`);

  parts.push('sort=date');
  return `${INDEED_BASE}/jobs?${parts.join('&')}`;
}

// ─── Salary Parser ────────────────────────────────────────
function parseSalaryToNumber(salaryStr) {
  if (!salaryStr) return 0;
  const str = salaryStr.replace(/,/g, '');
  const match = str.match(/(\d+)/);
  if (!match) return 0;
  let num = parseInt(match[1], 10);
  if (/[kK]/.test(str)) num *= 1000;
  if (/hour|hr/i.test(str) && num < 500) num *= 2080;
  if (/month|mo/i.test(str) && num < 5000) num *= 12;
  return num;
}

// ─── Cloudflare Handler ───────────────────────────────────
async function waitForCloudflare(page) {
  const startTime = Date.now();

  while (Date.now() - startTime < CF_WAIT_MAX_MS) {
    const captcha = await detectCaptcha(page);
    if (!captcha) return true;

    console.log(`[Indeed] CAPTCHA/CF: "${captcha}" — waiting...`);

    // Try clicking verify button
    try {
      const btn = await page.$('#cf-turnstile-wrapper button, #challenge-form button, [type="submit"]');
      if (btn) {
        await btn.click();
        console.log('[Indeed] Clicked verify button');
      }
    } catch {
      /* ignore */
    }

    await delay(CF_POLL_MS);
  }

  return false;
}

async function detectCaptcha(page) {
  try {
    return await page.evaluate(() => {
      const title = document.title || '';
      // Only flag if the title indicates a challenge page
      const titleBlocked = ["moment", "Security", "Checking", "Attention Required"].some((w) =>
        title.includes(w)
      );
      if (titleBlocked) return 'title-blocked: ' + title;

      // Check for visible CAPTCHA elements (not just text mentions in scripts)
      const captchaElements = document.querySelectorAll(
        '#captcha, .captcha, [data-sitekey], #challenge-form, .cf-browser-verification'
      );
      if (captchaElements.length > 0) return 'captcha-element-found';

      // Check if recaptcha iframe is visible
      const iframes = document.querySelectorAll('iframe');
      for (const f of iframes) {
        const rect = f.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          ((f.src || '').includes('recaptcha') || (f.src || '').includes('challenge'))
        ) {
          return 'visible-recaptcha-iframe';
        }
      }

      return null;
    });
  } catch {
    return null;
  }
}

// ─── Debug ────────────────────────────────────────────────
async function debugScreenshot(page, name) {
  try {
    const file = `${name}-${Date.now()}.png`;
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, file), fullPage: true });
    console.log(`[Indeed] Debug screenshot: ${file}`);
  } catch {
    /* ignore */
  }
}

// ─── Human Behavior ───────────────────────────────────────
async function humanScroll(page, times = null) {
  const count = times || Math.floor(Math.random() * 3) + 1;
  for (let i = 0; i < count; i++) {
    const dist = Math.floor(Math.random() * 400) + 200;
    await page.evaluate((d) => window.scrollBy(0, d), dist);
    await delay(Math.floor(Math.random() * 1500) + 500);
  }
}

async function humanMouseMove(page) {
  const vp = page.viewportSize();
  if (!vp) return;
  const x = Math.floor(Math.random() * (vp.width - 100)) + 50;
  const y = Math.floor(Math.random() * (vp.height - 100)) + 50;
  await page.mouse.move(x, y, { steps: Math.floor(Math.random() * 10) + 5 });
  await delay(Math.floor(Math.random() * 500) + 200);
}

async function simulateHuman(page) {
  await humanMouseMove(page);
  await delay(Math.floor(Math.random() * 1000) + 500);
  await humanScroll(page, Math.floor(Math.random() * 2) + 1);
  await humanMouseMove(page);
}

// ─── HTML Parser ──────────────────────────────────────────
function parseJobCards(html) {
  const $ = cheerio.load(html);
  const jobs = [];

  // Indeed uses multiple possible selectors
  const selectors = [
    '.job_seen_beacon',
    '.resultContent',
    '.jobsearch-ResultsList > li',
    'div[data-testid="job-card"]',
    '.mosaic-provider-jobcards .result',
  ];

  let cards = $([]);
  for (const sel of selectors) {
    cards = $(sel);
    if (cards.length > 0) break;
  }

  cards.each((_, el) => {
    const $card = $(el);

    const title =
      $card.find('.jobTitle span').first().text().trim() ||
      $card.find('h2.jobTitle span').first().text().trim() ||
      $card.find('[data-testid="jobTitle"]').text().trim() ||
      $card.find('.jobTitle a').attr('title') ||
      '';

    const $link = $card
      .find('a.jcs-JobTitle, a[data-jk], a.jobTitle a, [data-testid="jobTitle"] a')
      .first();
    const jk =
      $link.attr('data-jk') ||
      $link.attr('id')?.replace('job_', '') ||
      $card
        .find('a[href*="/viewjob?jk="]')
        .attr('href')
        ?.match(/jk=([^&]+)/)?.[1] ||
      '';

    const company =
      $card.find('.companyName').text().trim() ||
      $card.find('[data-testid="company-name"]').text().trim() ||
      $card.find('.company').text().trim() ||
      '';

    const location =
      $card.find('.companyLocation').text().trim() ||
      $card.find('[data-testid="text-location"]').text().trim() ||
      '';

    const salary =
      $card.find('.salary-snippet-container').text().trim() ||
      $card.find('[data-testid="attribute_snippet_testid"]').first().text().trim() ||
      '';

    const snippet =
      $card.find('.job-snippet').text().trim().substring(0, 300) ||
      $card.find('.jobCardShelfContainer .job-snippet').text().trim().substring(0, 300) ||
      '';

    const metadata = [];
    $card.find('.jobMetaDataClass span, .jobCardShelfItem, .metadata span').each((_, s) => {
      const t = $(s).text().trim();
      if (t) metadata.push(t);
    });

    if (title) {
      const postedText = metadata.join(' | ');
      let postedDate = '';
      const timeMatch = postedText.match(/(\d+)\s*(hour|minute|day|week|month)/i);
      if (timeMatch) {
        const num = parseInt(timeMatch[1], 10);
        const unit = timeMatch[2].toLowerCase();
        const d = new Date();
        if (unit.startsWith('hour')) d.setHours(d.getHours() - num);
        else if (unit.startsWith('minute')) d.setMinutes(d.getMinutes() - num);
        else if (unit.startsWith('day')) d.setDate(d.getDate() - num);
        else if (unit.startsWith('week')) d.setDate(d.getDate() - num * 7);
        else if (unit.startsWith('month')) d.setMonth(d.getMonth() - num);
        postedDate = d.toISOString();
      }

      const salaryStr = salary || '';
      const url = jk ? `${INDEED_BASE}/viewjob?jk=${jk}` : '';

      jobs.push({
        jobKey: jk ? `indeed-${jk}` : `indeed-${jobs.length}-${Date.now()}`,
        title,
        company,
        location,
        salary: salaryStr,
        salaryMin: parseSalaryToNumber(salaryStr),
        snippet,
        metadata: postedText,
        postedDate,
        url,
        source: 'indeed',
        remote: /remote/i.test(location),
      });
    }
  });

  // Total count
  const totalText =
    $('.jobsearch-ResultsCount').text().trim() ||
    $('.jobsearch-TopBanner-SecondaryText').text().trim() ||
    '';
  const totalMatch = totalText.replace(/,/g, '').match(/(\d+)/);
  const totalCount = totalMatch ? parseInt(totalMatch[1], 10) : jobs.length;

  return { jobs, totalCount };
}

// ─── Main Search ──────────────────────────────────────────
async function scrapeIndeedSearch(params, options = {}) {
  const {
    keyword = '',
    location = '',
    jobType = '',
    datePosted = '',
    maxPages = 1,
  } = params;

  const { useCache = true, debug = false } = options;

  // Check cache
  if (useCache && maxPages <= 1) {
    const cached = getCached(keyword, location, 0);
    if (cached) {
      console.log(`[Indeed] Cache hit for "${keyword}"`);
      return cached;
    }
  }

  const allJobs = [];
  let totalCount = 0;
  let pagesScraped = 0;

  for (let page = 0; page < Math.min(maxPages, MAX_PAGES); page++) {
    const url = buildSearchUrl({ keyword, location, jobType, datePosted, page });
    console.log(`[Indeed] Page ${page + 1}: ${url}`);

    let browserPage;
    try {
      browserPage = await newPage();

      await browserPage.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });

      // Handle Cloudflare
      const passed = await waitForCloudflare(browserPage);
      if (!passed) {
        console.error(`[Indeed] CF not resolved for page ${page + 1}`);
        if (debug) await debugScreenshot(browserPage, `cf-blocked-page${page}`);
        break;
      }

      // Simulate human
      await simulateHuman(browserPage);

      // Wait for job cards
      const cardFound = await browserPage
        .waitForSelector('.job_seen_beacon, .resultContent, .mosaic-provider-jobcards', {
          timeout: 10000,
        })
        .then(() => true)
        .catch(() => false);

      if (!cardFound) {
        const bodyText = await browserPage.evaluate(() => document.body?.innerText || '');
        if (/no results|did not match/i.test(bodyText)) {
          console.log('[Indeed] No results found');
          break;
        }
        console.log('[Indeed] Job cards not found — layout may have changed');
        if (debug) await debugScreenshot(browserPage, `no-cards-page${page}`);
        break;
      }

      const html = await browserPage.content();
      const { jobs, totalCount: pageTotal } = parseJobCards(html);

      if (page === 0) totalCount = pageTotal;
      allJobs.push(...jobs);
      pagesScraped++;

      console.log(
        `[Indeed] Page ${page + 1}: ${jobs.length} jobs (total so far: ${allJobs.length})`
      );

      if (page < maxPages - 1) await randomDelay(3000, 7000);
    } catch (err) {
      console.error(`[Indeed] Page ${page + 1} error: ${err.message}`);
      if (debug && browserPage) await debugScreenshot(browserPage, `error-page${page}`);
    } finally {
      if (browserPage) {
        try {
          await browserPage.close();
        } catch {
          /* ignore */
        }
      }
    }
  }

  const result = {
    jobs: allJobs,
    totalCount,
    sources: [`indeed(${allJobs.length})`],
    pagesScraped,
  };

  if (useCache && allJobs.length > 0) {
    setCache(keyword, location, 0, result);
  }

  console.log(`[Indeed] Done: ${allJobs.length} jobs from ${pagesScraped} pages`);
  return result;
}

// ─── Job Detail ───────────────────────────────────────────
async function scrapeIndeedDetail(jobKey, options = {}) {
  const { debug = false } = options;
  const jk = jobKey.replace('indeed-', '');
  const url = `${INDEED_BASE}/viewjob?jk=${jk}`;
  console.log(`[Indeed] Detail: ${url}`);

  const browserPage = await newPage();
  try {
    await browserPage.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });

    const passed = await waitForCloudflare(browserPage);
    if (!passed) {
      if (debug) await debugScreenshot(browserPage, `cf-blocked-detail-${jk}`);
      throw new Error('CF not resolved for detail page');
    }

    await simulateHuman(browserPage);

    await browserPage
      .waitForSelector('h1, .jobsearch-JobInfoHeader-title', { timeout: 10000 })
      .catch(() => {});

    const html = await browserPage.content();
    const $ = cheerio.load(html);

    return {
      jobKey: `indeed-${jk}`,
      title:
        $('h1.jobsearch-JobInfoHeader-title').text().trim() ||
        $('h1').first().text().trim() ||
        '',
      company:
        $('[data-testid="inlineHeader-companyName"]').text().trim() ||
        $('.jobsearch-InlineHeader-companyName').text().trim() ||
        '',
      location:
        $('[data-testid="inlineHeader-companyLocation"]').text().trim() ||
        $('.jobsearch-InlineHeader-companyLocation').text().trim() ||
        '',
      salary:
        $('.salary-snippet-container').text().trim() ||
        $('[data-testid="attribute_snippet_testid"]').first().text().trim() ||
        '',
      description:
        ($('#jobDescriptionText').html() || '')
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim() ||
        '',
      applyUrl:
        $('a[data-testid="apply-button"]')?.attr('href') ||
        $('a[href*="apply"]')?.attr('href') ||
        '',
      url,
      source: 'indeed',
    };
  } finally {
    await browserPage.close();
  }
}

// ─── CLI ──────────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--test')) {
    console.log('=== Indeed Scraper v2 Test ===\n');

    const tests = [
      { keyword: 'software engineer', location: 'New York' },
      { keyword: 'react developer', location: '' },
    ];

    for (const tc of tests) {
      console.log(`\n--- "${tc.keyword}" in "${tc.location || 'anywhere'}" ---`);
      try {
        const r = await scrapeIndeedSearch(
          { keyword: tc.keyword, location: tc.location, maxPages: 1 },
          { debug: true }
        );
        console.log(`Results: ${r.jobs.length} jobs (total: ${r.totalCount})`);
        r.jobs.slice(0, 3).forEach((j, i) => {
          console.log(`  ${i + 1}. ${j.title} @ ${j.company}`);
          console.log(`     ${j.location} | ${j.salary || 'N/A'}`);
        });
      } catch (err) {
        console.error(`Test failed: ${err.message}`);
      }
    }

    await closeBrowser();
    console.log('\n=== Done ===');
    return;
  }

  const keyword = args[0] || 'software engineer';
  const location = args[1] || '';
  const maxPages = parseInt(args[2], 10) || 1;

  console.log(`Searching: "${keyword}" in "${location || 'anywhere'}" (${maxPages} pages)`);

  const result = await scrapeIndeedSearch(
    { keyword, location, maxPages },
    { debug: true }
  );

  console.log(`\nTotal: ${result.jobs.length} jobs`);
  result.jobs.forEach((job, i) => {
    console.log(`${i + 1}. ${job.title} @ ${job.company} (${job.location})`);
    if (job.salary) console.log(`   Salary: ${job.salary}`);
    if (job.url) console.log(`   URL: ${job.url}`);
  });

  await closeBrowser();
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = { scrapeIndeedSearch, scrapeIndeedDetail, parseJobCards, buildSearchUrl };
