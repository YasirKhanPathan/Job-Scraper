const express = require('express');
const { scrapeJobSearch } = require('../scraper/jobs');

const router = express.Router();

// ====== RESPONSE CACHE ======
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// ====== REQUEST DEDUPLICATION ======
const inFlight = new Map();

function getCacheKey(params) {
  return JSON.stringify(params);
}

router.post('/', async (req, res) => {
  try {
    const { keyword, datePosted, salaryMin, jobType, country, page } = req.body;

    if (!keyword || !keyword.trim()) {
      return res.status(400).json({ error: 'Keyword is required' });
    }

    const searchParams = {
      keyword: keyword.trim(),
      datePosted: datePosted || '',
      salaryMin: salaryMin || '',
      jobType: jobType || '',
      country: country || '',
      page: page || 0,
    };

    const cacheKey = getCacheKey(searchParams);

    // Check response cache
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.time < CACHE_TTL) {
      console.log('Returning cached results');
      res.set('Cache-Control', 'public, max-age=300');
      res.set('X-Cache', 'HIT');
      return res.json(cached.data);
    }

    // Request deduplication: if same search is in-flight, wait for it
    if (inFlight.has(cacheKey)) {
      console.log('Deduplicating in-flight request');
      try {
        const result = await inFlight.get(cacheKey);
        res.set('Cache-Control', 'public, max-age=300');
        res.set('X-Cache', 'DEDUP');
        return res.json(result);
      } catch (dedupErr) {
        // In-flight request failed — fall through to retry
        console.log('In-flight request failed, retrying:', dedupErr.message);
        inFlight.delete(cacheKey);
      }
    }

    // Create promise and store it for deduplication
    const searchPromise = scrapeJobSearch(searchParams);
    inFlight.set(cacheKey, searchPromise);

    try {
      const results = await searchPromise;
      cache.set(cacheKey, { data: results, time: Date.now() });

      // Clean up stale cache entries
      const now = Date.now();
      for (const [key, val] of cache.entries()) {
        if (now - val.time > CACHE_TTL) cache.delete(key);
      }

      res.set('Cache-Control', 'public, max-age=300');
      res.set('X-Cache', 'MISS');
      res.json(results);
    } catch (searchErr) {
      // Make sure inFlight is cleaned up on failure
      inFlight.delete(cacheKey);
      throw searchErr;
    } finally {
      inFlight.delete(cacheKey);
    }
  } catch (err) {
    console.error('Search error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: err.message });
    }
  }
});

module.exports = router;
