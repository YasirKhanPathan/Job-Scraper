import { useState } from 'react';
import { exportResults } from '../api/client';

export default function ExportButton({ results }) {
  const [exporting, setExporting] = useState(false);

  const handleExport = async (format) => {
    if (!results || results.length === 0) return;
    setExporting(true);
    try {
      await exportResults(format, results);
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  if (!results || results.length === 0) return null;

  return (
    <div className="flex gap-2">
      <button
        onClick={() => handleExport('csv')}
        disabled={exporting}
        className="px-4 py-2 text-sm bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition"
      >
        Export CSV
      </button>
      <button
        onClick={() => handleExport('json')}
        disabled={exporting}
        className="px-4 py-2 text-sm bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition"
      >
        Export JSON
      </button>
    </div>
  );
}
