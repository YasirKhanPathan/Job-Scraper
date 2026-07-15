const express = require('express');

const router = express.Router();

router.get('/:name', async (req, res) => {
  try {
    const { name } = req.params;
    if (!name) {
      return res.status(400).json({ error: 'Company name is required' });
    }
    // Company info is not available from free APIs
    res.json({
      name: decodeURIComponent(name),
      rating: null,
      reviewCount: 0,
      headquarters: '',
      employees: '',
      founded: '',
      industry: '',
      ratings: {},
      reviews: [],
      topPros: [],
      topCons: [],
      openPositions: [],
      note: 'Company details are only available for Indeed listings. This job was sourced from a third-party aggregator.',
    });
  } catch (err) {
    console.error('Company info error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
