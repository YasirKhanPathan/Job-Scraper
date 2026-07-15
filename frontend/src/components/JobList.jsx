import { memo } from 'react';
import JobCard from './JobCard';

export default memo(function JobList({ jobs, onSelectJob, selectedJobKey }) {
  if (!jobs || jobs.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        No jobs found. Try adjusting your search.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {jobs.map((job, i) => (
        <JobCard
          key={job.jobKey || i}
          job={job}
          onSelect={onSelectJob}
          isSelected={job.jobKey === selectedJobKey}
        />
      ))}
    </div>
  );
});
