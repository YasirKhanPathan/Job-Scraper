import { useState, useEffect } from 'react';
import { getCompanyInfo } from '../api/client';

export default function CompanyPanel({ companyName, onClose }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!companyName) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    getCompanyInfo(companyName)
      .then(setInfo)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [companyName]);

  if (!companyName) return null;

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50">
        <h2 className="text-lg font-bold text-gray-900 truncate pr-4">
          {info?.name || companyName}
        </h2>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-xl font-bold flex-shrink-0"
        >
          &times;
        </button>
      </div>

      <div className="p-6">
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

        {info && !loading && (
          <div>
            <div className="grid grid-cols-2 gap-4 mb-6">
              {info.rating && (
                <div className="bg-yellow-50 p-3 rounded-lg">
                  <div className="text-2xl font-bold text-yellow-600">
                    {info.rating}
                  </div>
                  <div className="text-xs text-gray-500">Rating</div>
                </div>
              )}
              {info.reviewCount > 0 && (
                <div className="bg-blue-50 p-3 rounded-lg">
                  <div className="text-2xl font-bold text-indeed-blue">
                    {info.reviewCount}
                  </div>
                  <div className="text-xs text-gray-500">Reviews</div>
                </div>
              )}
            </div>

            <div className="space-y-2 text-sm mb-6">
              {info.headquarters && (
                <p><span className="font-medium text-gray-600">HQ:</span> {info.headquarters}</p>
              )}
              {info.employees && (
                <p><span className="font-medium text-gray-600">Employees:</span> {info.employees}</p>
              )}
              {info.founded && (
                <p><span className="font-medium text-gray-600">Founded:</span> {info.founded}</p>
              )}
              {info.industry && (
                <p><span className="font-medium text-gray-600">Industry:</span> {info.industry}</p>
              )}
            </div>

            {info.ratings && Object.keys(info.ratings).length > 0 && (
              <div className="mb-6">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Ratings Breakdown</h3>
                <div className="space-y-2">
                  {Object.entries(info.ratings).map(([label, value]) => (
                    <div key={label} className="flex items-center gap-2 text-sm">
                      <span className="w-40 text-gray-600">{label}</span>
                      <div className="flex-1 bg-gray-100 rounded-full h-2">
                        <div
                          className="bg-indeed-green h-2 rounded-full"
                          style={{ width: `${(value / 5) * 100}%` }}
                        />
                      </div>
                      <span className="text-gray-500 w-8 text-right">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {info.topPros?.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-green-700 mb-1">Pros</h3>
                <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
                  {info.topPros.map((pro, i) => (
                    <li key={i}>{pro}</li>
                  ))}
                </ul>
              </div>
            )}

            {info.topCons?.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-red-700 mb-1">Cons</h3>
                <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
                  {info.topCons.map((con, i) => (
                    <li key={i}>{con}</li>
                  ))}
                </ul>
              </div>
            )}

            {info.reviews?.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Recent Reviews</h3>
                <div className="space-y-3">
                  {info.reviews.map((review, i) => (
                    <div key={i} className="border border-gray-100 rounded-lg p-3">
                      {review.title && (
                        <p className="font-medium text-sm">{review.title}</p>
                      )}
                      {review.body && (
                        <p className="text-sm text-gray-600 mt-1 line-clamp-3">
                          {review.body}
                        </p>
                      )}
                      {review.date && (
                        <p className="text-xs text-gray-400 mt-1">{review.date}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {info.openPositions?.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Open Positions</h3>
                <div className="space-y-2">
                  {info.openPositions.map((pos, i) => (
                    <div key={i} className="flex justify-between items-center text-sm bg-gray-50 p-2 rounded">
                      <span className="font-medium">{pos.title}</span>
                      <span className="text-gray-400">{pos.location}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
