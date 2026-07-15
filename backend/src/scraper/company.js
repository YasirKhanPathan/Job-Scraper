const cheerio = require('cheerio');
const { newPage, simulateHumanBehavior, debugScreenshot, isCaptchaPage } = require('./browser');
const { randomDelay, pageLoadDelay, retry } = require('./utils');

const INDEED_BASE = 'https://www.indeed.com';

async function scrapeCompanyInfo(companyName) {
  return retry(async () => {
    const searchUrl = `${INDEED_BASE}/cmp/${encodeURIComponent(companyName)}`;
    console.log(`Scraping company: ${searchUrl}`);

    const page = await newPage();

    try {
      // Visit homepage first
      await page.goto(INDEED_BASE, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });
      await pageLoadDelay();
      await simulateHumanBehavior(page);

      // Navigate to company page
      await page.goto(searchUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });
      await pageLoadDelay();
      await simulateHumanBehavior(page);

      // Check for CAPTCHA
      const captcha = await isCaptchaPage(page);
      if (captcha) {
        await debugScreenshot(page, 'captcha-company');
        throw new Error(`CAPTCHA on company page (${captcha})`);
      }

      const html = await page.content();
      await debugScreenshot(page, 'company-page');

      const $ = cheerio.load(html);

      const name =
        $('h1.css-0').text().trim() ||
        $('h1').first().text().trim() ||
        companyName;

      const ratingText =
        $('div[data-testid="rating-number"]').text().trim() ||
        $('span.css-1cxc3zk').text().trim() ||
        '';
      const rating = parseFloat(ratingText) || null;

      const reviewCountText =
        $('a[data-testid="reviews-count"]').text().trim() || '';
      const reviewCount =
        parseInt(reviewCountText.replace(/[^0-9]/g, ''), 10) || 0;

      const headquarters =
        $('div[data-testid="header-company-location"]').text().trim() || '';

      const employees =
        $('div[data-testid="companyInfo-employees"]').text().trim() || '';

      const founded =
        $('div[data-testid="companyInfo-founded"]').text().trim() || '';

      const industry =
        $('div[data-testid="companyInfo-industry"]').text().trim() || '';

      const ratings = {};
      $('div[data-testid="rating-category"]').each((_, el) => {
        const $cat = $(el);
        const label = $cat.find('span').first().text().trim();
        const value =
          parseFloat(
            $cat.find('div[data-testid="rating-number"]').text().trim()
          ) || null;
        if (label && value) ratings[label] = value;
      });

      const pros = [];
      const cons = [];
      $('div[data-testid="review-pros"] p').each((_, el) => {
        const text = $(el).text().trim();
        if (text) pros.push(text);
      });
      $('div[data-testid="review-cons"] p').each((_, el) => {
        const text = $(el).text().trim();
        if (text) cons.push(text);
      });

      const reviews = [];
      $('div[data-testid="review-card"]').each((_, el) => {
        const $review = $(el);
        const title = $review
          .find('h3, span[data-testid="review-title"]')
          .text()
          .trim();
        const body = $review
          .find('p[data-testid="review-text"]')
          .text()
          .trim();
        const date = $review
          .find('span[data-testid="review-date"]')
          .text()
          .trim();
        const prosText = $review
          .find('div[data-testid="review-pros"]')
          .text()
          .trim();
        const consText = $review
          .find('div[data-testid="review-cons"]')
          .text()
          .trim();
        const overallRating =
          parseFloat(
            $review.find('div[data-testid="rating-number"]').text().trim()
          ) || null;

        if (title || body) {
          reviews.push({
            title,
            body,
            date,
            pros: prosText,
            cons: consText,
            overallRating,
          });
        }
      });

      const openPositions = [];
      $('li[data-testid="job-card"]').each((_, el) => {
        const $job = $(el);
        const title = $job.find('a, h2').first().text().trim();
        const location = $job
          .find('span[data-testid="company-location"]')
          .text()
          .trim();
        const url = $job.find('a').first().attr('href') || '';
        if (title) openPositions.push({ title, location, url });
      });

      return {
        name,
        rating,
        reviewCount,
        headquarters,
        employees,
        founded,
        industry,
        ratings,
        reviews: reviews.slice(0, 5),
        topPros: pros.slice(0, 5),
        topCons: cons.slice(0, 5),
        openPositions: openPositions.slice(0, 10),
      };
    } finally {
      await page.close();
    }
  }, 2);
}

module.exports = { scrapeCompanyInfo };
