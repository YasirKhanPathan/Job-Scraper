const { firefox } = require('playwright');
const cheerio = require('cheerio');
const { retry } = require('./utils');
const { applyFilters } = require('./jobs');

const DICE_BASE = 'https://www.dice.com';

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
  browserInstance = await firefox.launch({ headless: true });
  console.log('[Dice] Firefox browser launched');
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

// Country code mapping for Dice (Dice uses ISO country codes)
const DICE_COUNTRY_CODES = {
  us: 'US',
  uk: 'GB',
  canada: 'CA',
  australia: 'AU',
  india: 'IN',
  germany: 'DE',
  france: 'FR',
  netherlands: 'NL',
  brazil: 'BR',
  japan: 'JP',
  singapore: 'SG',
};

function buildSearchUrl(params) {
  const { keyword = '', location = '', jobType = '', page = 1, country = '' } = params;
  const countryCode = DICE_COUNTRY_CODES[country] || 'US';
  const parts = [];
  if (keyword) parts.push(`q=${encodeURIComponent(keyword)}`);
  parts.push(`countryCode=${countryCode}`);
  parts.push('radius=30');
  parts.push('radiusUnit=mi');
  parts.push(`page=${page}`);
  parts.push('pageSize=20');
  parts.push('language=en');
  if (location && location.toLowerCase() === 'remote') {
    parts.push('filters.isRemote=true');
  }
  parts.push('orderBy=recent');
  return `${DICE_BASE}/jobs?${parts.join('&')}`;
}

async function scrapeDiceSearch(params) {
  return retry(async () => {
    const url = buildSearchUrl(params);
    console.log(`[Dice] Scraping: ${url}`);
    const page = await newPage();

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });

      // Wait for job cards to load with shorter timeout
      await page.waitForSelector('[data-testid="job-card"]', { timeout: 12000 }).catch(() => {});

      const html = await page.content();
      const $ = cheerio.load(html);

      const jobs = [];

      $('[data-testid="job-card"]').each((_, el) => {
        const $card = $(el);

        // Extract job GUID from data attribute
        const jobGuid = $card.attr('data-job-guid') || '';

        // Extract job link
        const $jobLink = $card.find('[data-testid="job-search-job-detail-link"]');
        const jobUrl = $card.find('a[data-testid="job-search-job-card-link"]').attr('href') || '';
        const title = $jobLink.attr('aria-label') || $jobLink.text().trim() || '';

        // Extract company name
        const company = $card.find('.header p').first().text().trim() || '';

        // Get the full card text for parsing
        const cardText = $card.text();

        // Parse: "Company NameApply NowTitleLocation•Date Snippet..."
        // The card text is one continuous line, so we parse by known markers
        const applyIdx = cardText.indexOf('Apply Now');
        const afterApply = applyIdx >= 0 ? cardText.substring(applyIdx + 9) : cardText;

        // Location and date are between title and the bullet
        // Pattern: TitleLocation•Date...
        const bulletIdx = afterApply.indexOf('•');
        const beforeBullet = bulletIdx >= 0 ? afterApply.substring(0, bulletIdx) : afterApply;

        // Title is at the start of afterApply (the aria-label already has it)
        // Location is after title, before bullet
        // Dice location format: "City, State" or "Remote" or "City, State•..."
        let location = '';
        let postedText = '';

        if (bulletIdx >= 0) {
          // Extract text between start and bullet, then find location
          const titleEndIdx = beforeBullet.indexOf(title) + title.length;
          location = beforeBullet.substring(titleEndIdx).trim();

          // Extract date after bullet
          const afterBullet = afterApply.substring(bulletIdx + 1);
          const dateMatch = afterBullet.match(/^\s*(Today|Just now|\d+[dhm]\s*ago|\d+\s*minutes?\s*ago|\d+\s*hours?\s*ago|\d+\s*days?\s*ago)/i);
          postedText = dateMatch ? dateMatch[1].trim() : '';
        }

        // Salary (e.g., "USD 90,000.00 - 120,000.00 per year" or "$50k - $70k")
        const salaryMatch = cardText.match(/(USD\s*[\d,]+(?:\.\d+)?(?:\s*-\s*[\d,]+(?:\.\d+)?)?(?:\s*per\s*(?:year|hour|month))?|\$[\d,]+(?:k|K)?(?:\s*-\s*\$?[\d,]+(?:k|K)?)?(?:\s*per\s*(?:year|hour|month))?)/i);
        const salary = salaryMatch ? salaryMatch[1].trim() : '';

        // Job type (e.g., "Full-time", "Contract")
        const jobTypeMatch = cardText.match(/(Full-time|Part-time|Contract|Third Party|Internship)/i);
        const jobType = jobTypeMatch ? jobTypeMatch[1] : '';

        // Description snippet: text after date, before salary or job type
        let snippet = '';
        if (postedText) {
          const dateIdx = cardText.indexOf(postedText);
          if (dateIdx >= 0) {
            const afterDate = cardText.substring(dateIdx + postedText.length);
            // Remove salary and job type markers to get clean snippet
            let raw = afterDate.replace(/USD\s*[\d,]+(?:\.\d+)?(?:\s*-\s*[\d,]+(?:\.\d+)?)?(?:\s*per\s*(?:year|hour|month))?/gi, '')
              .replace(/\$[\d,]+(?:k|K)?(?:\s*-\s*\$?[\d,]+(?:k|K)?)?(?:\s*per\s*(?:year|hour|month))?/gi, '')
              .replace(/(Full-time|Part-time|Contract|Third Party|Internship)/gi, '')
              .replace(/Sponsored/gi, '')
              .trim();
            snippet = raw.substring(0, 800);
          }
        }

        // Parse posted date into ISO format
        let postedDate = '';
        if (postedText) {
          if (postedText.toLowerCase().includes('today') || postedText.toLowerCase().includes('just now')) {
            postedDate = new Date().toISOString();
          } else {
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
          }
        }

        if (title && jobGuid) {
          jobs.push({
            jobKey: `dice-${jobGuid}`,
            title,
            company,
            location,
            salary,
            salaryMin: parseSalaryToNumber(salary),
            snippet,
            metadata: postedText,
            postedDate,
            url: jobUrl.startsWith('http') ? jobUrl : `${DICE_BASE}${jobUrl}`,
            source: 'dice',
            jobType,
            remote: location.toLowerCase().includes('remote'),
          });
        }
      });

      // Get total count from page
      const totalText = $('h1').text().trim();
      const totalMatch = totalText.replace(/,/g, '').match(/(\d+)/);
      const totalCount = totalMatch ? parseInt(totalMatch[1], 10) : jobs.length;

      console.log(`[Dice] Found ${jobs.length} jobs (total: ${totalCount})`);

      const filtered = applyFilters(jobs, params);
      return { jobs: filtered, totalCount, sources: [`dice(${filtered.length})`] };
    } finally {
      await page.close();
    }
  }, 2);
}

async function scrapeDiceDetail(jobKey) {
  return retry(async () => {
    // jobKey format: "dice-<guid>"
    const jobGuid = jobKey.replace('dice-', '');
    const url = `${DICE_BASE}/job-detail/${jobGuid}`;
    console.log(`[Dice] Scraping detail: ${url}`);
    const page = await newPage();

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });

      // Wait for content to load with shorter timeout
      await page.waitForSelector('h1, [data-testid="job-title"]', { timeout: 10000 }).catch(() => {});

      const html = await page.content();
      const $ = cheerio.load(html);

      const title = $('h1').first().text().trim() || '';
      
      // Extract company from page
      const company = $('a[href*="/company-profile/"]').first().text().trim() || '';
      
      // Extract location
      const location = $('[data-testid="location"], .location').first().text().trim() || '';
      
      // Extract salary
      const salary = $('[data-testid="salary"], .salary').first().text().trim() || '';
      
      // Extract description
      const descriptionHtml = $('[data-testid="job-description"], .job-description, article').html() || '';
      const description = descriptionHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

      const applyUrl = $('a[href*="apply"], a[data-testid="apply-button"]')?.attr('href') || url;

      return {
        jobKey,
        title,
        company,
        location,
        salary,
        jobType: '',
        posted: '',
        description,
        descriptionHtml,
        applyUrl,
      };
    } finally {
      await page.close();
    }
  }, 2);
}

module.exports = { scrapeDiceSearch, scrapeDiceDetail, closeBrowser };
