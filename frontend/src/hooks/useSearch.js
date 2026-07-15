import { useState } from 'react';
import { searchJobs } from '../api/client';

export default function useSearch() {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(0);

  const search = async (params, page = 0) => {
    setLoading(true);
    setError(null);
    try {
      const data = await searchJobs({ ...params, page });
      setResults(data.jobs || []);
      setTotalCount(data.totalCount || 0);
      setCurrentPage(page);
      return data;
    } catch (err) {
      setError(err.message);
      setResults([]);
      return null;
    } finally {
      setLoading(false);
    }
  };

  return { results, loading, error, totalCount, currentPage, search };
}
