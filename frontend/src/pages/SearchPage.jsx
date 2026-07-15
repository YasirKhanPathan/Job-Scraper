import { useState, useMemo, useCallback } from 'react';
import SearchForm from '../components/SearchForm';
import JobList from '../components/JobList';
import JobDetail from '../components/JobDetail';
import CompanyPanel from '../components/CompanyPanel';
import ExportButton from '../components/ExportButton';
import LoadingSpinner from '../components/LoadingSpinner';
import useSearch from '../hooks/useSearch';

const PAGE_SIZE = 20;

const SOURCE_LABELS = {
  indeed: 'Indeed',
  dice: 'Dice',
  remoteok: 'RemoteOK',
  remotive: 'Remotive',
  jobicy: 'Jobicy',
  arbeitnow: 'Arbeitnow',
};

export default function SearchPage() {
  const { results, loading, error, totalCount, currentPage, search } = useSearch();
  const [selectedJob, setSelectedJob] = useState(null);
  const [companyName, setCompanyName] = useState(null);
  const [sources, setSources] = useState([]);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [activeSources, setActiveSources] = useState(new Set());
  const [page, setPage] = useState(0);

  // Memoize source counts to avoid recalculation on every render
  const sourceCounts = useMemo(() => {
    const counts = {};
    for (const job of results) {
      const src = job.source;
      if (src) counts[src] = (counts[src] || 0) + 1;
    }
    return counts;
  }, [results]);

  // Get available sources from results
  const availableSources = useMemo(() => Object.keys(sourceCounts), [sourceCounts]);

  // Apply source filter + pagination
  const filteredJobs = useMemo(() => {
    if (activeSources.size === 0) return results;
    return results.filter((j) => activeSources.has(j.source));
  }, [results, activeSources]);

  const paginatedJobs = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filteredJobs.slice(start, start + PAGE_SIZE);
  }, [filteredJobs, page]);

  const totalPages = Math.ceil(filteredJobs.length / PAGE_SIZE);

  const handleSearch = useCallback((params) => {
    setSelectedJob(null);
    setCompanyName(null);
    setActiveSources(new Set());
    setPage(0);
    search(params, 0).then((data) => {
      if (data?.sources) setSources(data.sources);
    });
  }, [search]);

  const handleSelectJob = useCallback((job) => {
    setSelectedJob(job.jobKey);
    if (window.innerWidth < 1024) {
      setMobileDetailOpen(true);
    }
  }, []);

  const handleViewCompany = useCallback((name) => {
    setCompanyName(name);
  }, []);

  const toggleSource = useCallback((source) => {
    setActiveSources((prev) => {
      const next = new Set(prev);
      if (next.has(source)) {
        next.delete(source);
      } else {
        next.add(source);
      }
      return next;
    });
    setPage(0);
  }, []);

  return (
    <div className="min-h-screen">
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Job <span className="text-indeed-blue">Scraper</span>
            </h1>
              <p className="text-sm text-gray-500">
              Search jobs across Indeed, Dice, RemoteOK, Remotive, Jobicy, and Arbeitnow
            </p>
          </div>
          <ExportButton results={filteredJobs} />
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="mb-6">
          <SearchForm onSearch={handleSearch} loading={loading} />
        </div>

        {loading && <LoadingSpinner />}

        {error && !loading && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-6">
            {error}
          </div>
        )}

        {!loading && results.length > 0 && (
          <>
            {/* Source filter chips */}
            {availableSources.length > 1 && (
              <div className="flex flex-wrap gap-2 mb-4">
                <span className="text-sm text-gray-500 self-center mr-1">Filter by source:</span>
                {availableSources.map((source) => {
                  const isActive = activeSources.size === 0 || activeSources.has(source);
                  const count = sourceCounts[source] || 0;
                  return (
                    <button
                      key={source}
                      onClick={() => toggleSource(source)}
                      className={`text-xs px-3 py-1.5 rounded-full font-medium transition ${
                        isActive
                          ? 'bg-indeed-blue text-white'
                          : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                      }`}
                    >
                      {SOURCE_LABELS[source] || source} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex gap-6">
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm text-gray-500">
                    {filteredJobs.length} results
                    {activeSources.size > 0 && (
                      <span className="text-gray-400"> (filtered from {results.length})</span>
                    )}
                  </p>
                  {totalPages > 1 && (
                    <span className="text-sm text-gray-400">
                      Page {page + 1} of {totalPages}
                    </span>
                  )}
                </div>
                <JobList
                  jobs={paginatedJobs}
                  onSelectJob={handleSelectJob}
                  selectedJobKey={selectedJob}
                />
                {totalPages > 1 && (
                  <div className="flex justify-center gap-2 mt-6">
                    <button
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page === 0}
                      className="px-4 py-2 text-sm border border-gray-300 rounded-lg disabled:opacity-40 hover:bg-gray-50 transition"
                    >
                      Previous
                    </button>
                    <span className="px-4 py-2 text-sm text-gray-500">
                      {page + 1} / {totalPages}
                    </span>
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      disabled={page >= totalPages - 1}
                      className="px-4 py-2 text-sm border border-gray-300 rounded-lg disabled:opacity-40 hover:bg-gray-50 transition"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>

              {/* Desktop detail panel */}
              <div className="w-[560px] flex-shrink-0 hidden lg:block">
                {selectedJob ? (
                  <div className="sticky top-6">
                    <JobDetail
                      jobKey={selectedJob}
                      onClose={() => setSelectedJob(null)}
                      onViewCompany={handleViewCompany}
                    />
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 sticky top-6">
                    Select a job to view details
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {!loading && results.length === 0 && !error && (
          <div className="text-center py-20 text-gray-400">
            <p className="text-lg mb-2">Enter a keyword to start searching</p>
            <p className="text-sm">
              e.g. "Software Engineer", "React Developer", "DevOps"
            </p>
          </div>
        )}
      </main>

      {/* Mobile detail modal */}
      {mobileDetailOpen && selectedJob && (
        <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 p-0 sm:p-4 lg:hidden">
          <div className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto bg-white sm:rounded-xl rounded-t-xl">
            <JobDetail
              jobKey={selectedJob}
              onClose={() => {
                setMobileDetailOpen(false);
                setSelectedJob(null);
              }}
              onViewCompany={(name) => {
                setMobileDetailOpen(false);
                handleViewCompany(name);
              }}
            />
          </div>
        </div>
      )}

      {/* Company panel modal */}
      {companyName && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-lg max-h-[80vh] overflow-y-auto">
            <CompanyPanel
              companyName={companyName}
              onClose={() => setCompanyName(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
