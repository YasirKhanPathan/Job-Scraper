import { useState, useEffect } from 'react';
import { getJobDetail } from '../api/client';

function sanitizeHtml(html) {
  if (!html) return '';
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/on\w+="[^"]*"/gi, '')
    .replace(/on\w+='[^']*'/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/data:/gi, '');
}

export default function JobDetail({ jobKey, onClose, onViewCompany }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!jobKey) return;
    setLoading(true);
    setError(null);
    setDetail(null);
    getJobDetail(jobKey)
      .then(setDetail)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [jobKey]);

  if (!jobKey) return null;

  const hasRealData = detail && detail.title;

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50">
        <h2 className="text-lg font-bold text-gray-900 truncate pr-4">
          {loading ? 'Loading...' : hasRealData ? detail.title : 'Job Details'}
        </h2>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-xl font-bold flex-shrink-0"
        >
          &times;
        </button>
      </div>

      <div className="p-6 overflow-y-auto max-h-[calc(100vh-200px)]">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indeed-blue"></div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 text-red-700 p-4 rounded-lg text-sm">
            {error}
          </div>
        )}

        {detail && !loading && (
          <div>
            {hasRealData && (
              <>
                <div className="mb-4">
                  {detail.company && (
                    <button
                      onClick={() => onViewCompany(detail.company)}
                      className="text-indeed-blue hover:underline font-semibold"
                    >
                      {detail.company}
                    </button>
                  )}
                  {detail.location && (
                    <span className="text-gray-500 ml-2">| {detail.location}</span>
                  )}
                </div>

                {detail.salary && (
                  <p className="text-indeed-green font-semibold mb-2">{detail.salary}</p>
                )}

                <div className="flex flex-wrap gap-3 mb-4 text-sm text-gray-500">
                  {detail.jobType && (
                    <span className="bg-gray-100 px-2 py-1 rounded">{detail.jobType}</span>
                  )}
                  {detail.posted && (
                    <span className="bg-gray-100 px-2 py-1 rounded">{detail.posted}</span>
                  )}
                </div>
              </>
            )}

            <div className="prose prose-sm prose-gray max-w-none">
              <h3 className="text-base font-semibold text-gray-800 mb-2">
                Job Description
              </h3>
              {detail.descriptionHtml ? (
                <div
                  className="text-gray-700 leading-relaxed text-sm job-description"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(detail.descriptionHtml) }}
                />
              ) : (
                <div className="text-gray-700 leading-relaxed whitespace-pre-wrap text-sm">
                  {detail.description || 'No description available.'}
                </div>
              )}
            </div>

            {detail.applyUrl && (
              <div className="mt-6">
                <a
                  href={detail.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block px-6 py-2 bg-indeed-blue text-white font-semibold rounded-lg hover:bg-indeed-darkBlue transition"
                >
                  Apply Now
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
