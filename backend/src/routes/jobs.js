const express = require('express');
const { scrapeJobDetail } = require('../scraper/jobs');

const router = express.Router();

router.get('/:jobKey', async (req, res) => {
  try {
    const { jobKey } = req.params;
    if (!jobKey) {
      return res.status(400).json({ error: 'Job key is required' });
    }
    const detail = await scrapeJobDetail(jobKey);
    res.json(detail);
  } catch (err) {
    console.error('Job detail error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
