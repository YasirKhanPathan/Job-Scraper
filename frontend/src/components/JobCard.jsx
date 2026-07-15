import { memo } from 'react';

const SOURCE_COLORS = {
  indeed: 'bg-blue-100 text-blue-700',
  remotive: 'bg-indigo-100 text-indigo-700',
  jobicy: 'bg-purple-100 text-purple-700',
  arbeitnow: 'bg-green-100 text-green-700',
  remoteok: 'bg-orange-100 text-orange-700',
};

const JOB_TYPE_COLORS = {
  'full_time': 'bg-emerald-100 text-emerald-700',
  'full-time': 'bg-emerald-100 text-emerald-700',
  'Full-Time': 'bg-emerald-100 text-emerald-700',
  'part_time': 'bg-amber-100 text-amber-700',
  'part-time': 'bg-amber-100 text-amber-700',
  'Part-Time': 'bg-amber-100 text-amber-700',
  'contract': 'bg-orange-100 text-orange-700',
  'Contractor': 'bg-orange-100 text-orange-700',
  'freelance': 'bg-cyan-100 text-cyan-700',
  'Freelance': 'bg-cyan-100 text-cyan-700',
  'internship': 'bg-pink-100 text-pink-700',
  'Intern': 'bg-pink-100 text-pink-700',
};

function formatJobType(type) {
  if (!type) return '';
  const t = Array.isArray(type) ? type[0] : type;
  return t.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatSalary(salary) {
  if (!salary) return '';
  if (/\$[\d,]+[kK]?\s*[-–]/.test(salary)) return salary;
  const nums = salary.replace(/,/g, '').match(/\d+/g);
  if (!nums || nums.length === 0) return salary;
  const n = parseInt(nums[0], 10);
  if (isNaN(n)) return salary;
  if (/hour|hr/i.test(salary) && n < 500) return salary;
  return salary;
}

function cleanSnippet(text) {
  if (!text) return '';
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export default memo(function JobCard({ job, onSelect, isSelected }) {
  const sourceClass = SOURCE_COLORS[job.source] || 'bg-gray-100 text-gray-600';
  const rawType = Array.isArray(job.jobType) ? job.jobType[0] : job.jobType;
  const typeClass = JOB_TYPE_COLORS[rawType] || 'bg-gray-100 text-gray-600';
  const cleanedSnippet = cleanSnippet(job.snippet);

  return (
    <div
      onClick={() => onSelect(job)}
      className={`bg-white rounded-lg border p-4 cursor-pointer transition hover:shadow-md ${
        isSelected ? 'border-indeed-blue ring-2 ring-indeed-blue/20' : 'border-gray-200'
      }`}
    >
      <div className="flex justify-between items-start gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold text-indeed-blue truncate">
            {job.title}
          </h3>
          <p className="text-gray-700 font-medium">{job.company}</p>
          <div className="flex items-center gap-2 mt-0.5">
            {job.location && (
              <p className="text-sm text-gray-500">{job.location}</p>
            )}
          </div>
          <p className="text-sm font-medium text-indeed-green mt-1">
            {job.salary ? formatSalary(job.salary) : <span className="text-gray-400 font-normal">Salary not specified</span>}
          </p>
          {cleanedSnippet && (
            <p className="text-sm text-gray-600 mt-2 line-clamp-6">{cleanedSnippet}</p>
          )}
        </div>
        <div className="text-right flex-shrink-0 flex flex-col items-end gap-1">
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${sourceClass}`}>
            {job.source}
          </span>
          {rawType && (
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${typeClass}`}>
              {formatJobType(rawType)}
            </span>
          )}
          {job.metadata && (
            <span className="text-xs text-gray-400">{job.metadata}</span>
          )}
          {job.url && (
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-xs text-indeed-blue hover:underline mt-1"
            >
              Apply →
            </a>
          )}
        </div>
      </div>
    </div>
  );
});
