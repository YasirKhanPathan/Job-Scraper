const express = require('express');

const router = express.Router();

router.post('/', (req, res) => {
  try {
    const { format, results } = req.body;

    if (!results || !Array.isArray(results) || results.length === 0) {
      return res.status(400).json({ error: 'No results to export' });
    }

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename=indeed-results.json');
      return res.send(JSON.stringify(results, null, 2));
    }

    if (format === 'csv') {
      const headers = ['Title', 'Company', 'Location', 'Salary', 'Snippet', 'Date', 'URL'];
      const rows = results.map((job) => [
        `"${(job.title || '').replace(/"/g, '""')}"`,
        `"${(job.company || '').replace(/"/g, '""')}"`,
        `"${(job.location || '').replace(/"/g, '""')}"`,
        `"${(job.salary || '').replace(/"/g, '""')}"`,
        `"${(job.snippet || '').replace(/"/g, '""')}"`,
        `"${(job.metadata || '').replace(/"/g, '""')}"`,
        `"${(job.url || '').replace(/"/g, '""')}"`,
      ].join(','));

      const csv = [headers.join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=indeed-results.csv');
      return res.send(csv);
    }

    res.status(400).json({ error: 'Format must be "csv" or "json"' });
  } catch (err) {
    console.error('Export error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
