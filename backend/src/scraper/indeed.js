const { firefox } = require('playwright');
const cheerio = require('cheerio');
const { retry } = require('./utils');

const INDEED_BASE = 'https://www.indeed.com';
// No proxy by default (matches README). Set PROXY_SERVER (e.g. a WARP
// SOCKS5 endpoint) to route Indeed scraping through a proxy.
const PROXY = process.env.PROXY_SERVER || '';

// Country code to Indeed domain mapping
const INDEED_DOMAINS = {
  us: 'https://www.indeed.com',
  uk: 'https://www.indeed.co.uk',
  canada: 'https://www.indeed.ca',
  australia: 'https://www.indeed.com.au',
  india: 'https://www.indeed.co.in',
  germany: 'https://www.indeed.de',
  france: 'https://www.indeed.fr',
  netherlands: 'https://www.indeed.nl',
  brazil: 'https://www.indeed.com.br',
  japan: 'https://jp.indeed.com',
  singapore: 'https://www.indeed.sg',
};

function getIndeedBase(country) {
  if (!country || country === 'worldwide') return INDEED_BASE;
  return INDEED_DOMAINS[country] || INDEED_BASE;
}

function parseSalaryToNumber(salaryStr) {
  if (!salaryStr) return 0;
  const str = salaryStr.replace(/,/g, '');
  const match = str.match(/(\d+)/);
  if (!match) return 0;
  let num = parseInt(match[1], 10);
  if (/[kK]/.test(str)) num *= 1000;
  if (/hour|hr/i.test(str) && num < 1000) num *= 2080;
  return num;
}

let browserInstance = null;

async function getBrowser() {
  if (browserInstance) return browserInstance;
  const launchOpts = { headless: true };
  if (PROXY) launchOpts.proxy = { server: PROXY };
  browserInstance = await firefox.launch(launchOpts);
  console.log('[Indeed] Firefox browser launched' + (PROXY ? ` via ${PROXY}` : ''));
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
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0',
    viewport: { width: 1920, height: 1080 },
    locale: 'en-US',
  });
  return context.newPage();
}

function buildSearchUrl(params) {
  const { keyword = '', location = '', jobType = '', datePosted = '', page = 0, country = '' } = params;
  const base = getIndeedBase(country);
  const parts = [];
  if (keyword) parts.push(`q=${encodeURIComponent(keyword)}`);
  if (location) parts.push(`l=${encodeURIComponent(location)}`);
  if (jobType) {
    const typeMap = { 'full-time': 'fulltime', 'part-time': 'parttime', 'contract': 'contract', 'internship': 'internship' };
    if (typeMap[jobType]) parts.push(`jt=${typeMap[jobType]}`);
  }
  if (datePosted) parts.push(`fromage=${datePosted}`);
  if (page > 0) parts.push(`start=${page * 10}`);
  parts.push('sort=date');
  return `${base}/jobs?${parts.join('&')}`;
}

async function scrapeIndeedSearch(params) {
  return retry(async () => {
    const url = buildSearchUrl(params);
    console.log(`[Indeed] Scraping: ${url}`);
    const page = await newPage();

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

      // Smart Cloudflare wait: poll title with decreasing intervals (faster resolution)
      const cfIntervals = [2000, 2000, 1500, 1500, 1000, 1000, 1000, 500];
      for (let i = 0; i < cfIntervals.length; i++) {
        const title = await page.title();
        if (!title.includes('moment') && !title.includes('Security') && !title.includes('Checking')) break;
        await page.waitForTimeout(cfIntervals[i]);
      }

      // Wait for job cards with shorter timeout
      await page.waitForSelector('.job_seen_beacon', { timeout: 8000 }).catch(() => {});

      const html = await page.content();
      const $ = cheerio.load(html);

      const jobs = [];
      $('.job_seen_beacon').each((_, el) => {
        const $card = $(el);
        const $link = $card.find('a.jcs-JobTitle, a[data-jk]');
        const jk = $link.attr('data-jk') || $link.attr('id')?.replace('job_', '') || '';

        const title = $card.find('.jobTitle span').first().text().trim()
          || $card.find('h2.jobTitle span').first().text().trim()
          || '';

        const company = $card.find('.companyName, [data-testid="company-name"]').text().trim() || '';
        const location = $card.find('.companyLocation, [data-testid="text-location"]').text().trim() || '';
        const salary = $card.find('.salary-snippet-container, [data-testid="attribute_snippet_testid"]').first().text().trim() || '';
        const snippet = $card.find('.job-snippet, .jobCardShelfContainer').text().trim().substring(0, 800) || '';

        const metadata = [];
        $card.find('.jobMetaDataClass span, .jobCardShelfItem').each((_, s) => {
          const t = $(s).text().trim();
          if (t && /\d+\s*(hour|day|minute|new)/i.test(t)) metadata.push(t);
        });

        if (title) {
          const salaryStr = salary || '';
          const postedText = metadata.join(' | ');
          // Parse "Posted X hours/days ago" into approximate ISO date
          let postedDate = '';
          const timeMatch = postedText.match(/(\d+)\s*(hour|minute|day|week)/i);
          if (timeMatch) {
            const num = parseInt(timeMatch[1], 10);
            const unit = timeMatch[2].toLowerCase();
            const d = new Date();
            if (unit.startsWith('hour')) d.setHours(d.getHours() - num);
            else if (unit.startsWith('minute')) d.setMinutes(d.getMinutes() - num);
            else if (unit.startsWith('day')) d.setDate(d.getDate() - num);
            else if (unit.startsWith('week')) d.setDate(d.getDate() - num * 7);
            postedDate = d.toISOString();
          }

          jobs.push({
            jobKey: jk || `indeed-${jobs.length}`,
            title,
            company,
            location,
            salary: salaryStr,
            salaryMin: parseSalaryToNumber(salaryStr),
            snippet,
            metadata: postedText,
            postedDate,
            url: jk ? `${getIndeedBase(params.country)}/viewjob?jk=${jk}` : '',
            source: 'indeed',
            remote: location.toLowerCase().includes('remote'),
          });
        }
      });

      // Get total count
      const totalText = $('.jobsearch-ResultsCount, .jobsearch-TopBanner-SecondaryText').text().trim();
      const totalMatch = totalText.replace(/,/g, '').match(/(\d+)/);
      const totalCount = totalMatch ? parseInt(totalMatch[1], 10) : jobs.length;

      console.log(`[Indeed] Found ${jobs.length} jobs (total: ${totalCount})`);

      return { jobs, totalCount, sources: [`indeed(${jobs.length})`] };
    } finally {
      await page.close();
    }
  }, 2);
}

async function scrapeIndeedDetail(jobKey) {
  return retry(async () => {
    const url = `${INDEED_BASE}/viewjob?jk=${jobKey}`;
    console.log(`[Indeed] Scraping detail: ${url}`);
    const page = await newPage();

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

      const cfIntervals = [2000, 2000, 1500, 1500, 1000, 1000, 1000, 500];
      for (let i = 0; i < cfIntervals.length; i++) {
        const title = await page.title();
        if (!title.includes('moment') && !title.includes('Security')) break;
        await page.waitForTimeout(cfIntervals[i]);
      }

      await page.waitForSelector('h1', { timeout: 8000 }).catch(() => {});
      const html = await page.content();
      const $ = cheerio.load(html);

      return {
        jobKey,
        title: $('h1.jobsearch-JobInfoHeader-title, h1').first().text().trim() || '',
        company: $('[data-testid="inlineHeader-companyName"], .jobsearch-InlineHeader-companyName').text().trim() || '',
        location: $('[data-testid="inlineHeader-companyLocation"], .jobsearch-InlineHeader-companyLocation').text().trim() || '',
        salary: $('.salary-snippet-container, [data-testid="attribute_snippet_testid"]').first().text().trim() || '',
        description: ($('#jobDescriptionText, .jobsearch-JobComponent-description').html() || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
        descriptionHtml: $('#jobDescriptionText, .jobsearch-JobComponent-description').html() || '',
        applyUrl: $('a[data-testid="apply-button"]')?.attr('href') || '',
      };
    } finally {
      await page.close();
    }
  }, 2);
}

module.exports = { scrapeIndeedSearch, scrapeIndeedDetail, closeBrowser };
