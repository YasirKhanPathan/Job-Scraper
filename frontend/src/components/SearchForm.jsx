import { useState } from 'react';

const DATE_OPTIONS = [
  { value: '', label: 'Any time' },
  { value: '1', label: 'Last 24 hours' },
  { value: '3', label: 'Last 3 days' },
  { value: '7', label: 'Last 7 days' },
  { value: '14', label: 'Last 14 days' },
  { value: '30', label: 'Last 30 days' },
];

const SALARY_OPTIONS = [
  { value: '', label: 'Any salary' },
  { value: '30000', label: '$30,000+' },
  { value: '40000', label: '$40,000+' },
  { value: '60000', label: '$60,000+' },
  { value: '80000', label: '$80,000+' },
  { value: '100000', label: '$100,000+' },
  { value: '120000', label: '$120,000+' },
  { value: '150000', label: '$150,000+' },
];

const JOB_TYPE_OPTIONS = [
  { value: '', label: 'All types' },
  { value: 'full-time', label: 'Full-time' },
  { value: 'part-time', label: 'Part-time' },
  { value: 'contract', label: 'Contract' },
  { value: 'freelance', label: 'Freelance' },
  { value: 'internship', label: 'Internship' },
];

const COUNTRY_OPTIONS = [
  { value: '', label: 'Remote / Worldwide' },
  { value: 'us', label: 'United States' },
  { value: 'uk', label: 'United Kingdom' },
  { value: 'canada', label: 'Canada' },
  { value: 'australia', label: 'Australia' },
  { value: 'india', label: 'India' },
  { value: 'germany', label: 'Germany' },
  { value: 'france', label: 'France' },
  { value: 'netherlands', label: 'Netherlands' },
  { value: 'brazil', label: 'Brazil' },
  { value: 'japan', label: 'Japan' },
  { value: 'singapore', label: 'Singapore' },
  { value: 'south-korea', label: 'South Korea' },
  { value: 'mexico', label: 'Mexico' },
  { value: 'uae', label: 'United Arab Emirates' },
  { value: 'spain', label: 'Spain' },
  { value: 'italy', label: 'Italy' },
  { value: 'sweden', label: 'Sweden' },
  { value: 'switzerland', label: 'Switzerland' },
  { value: 'ireland', label: 'Ireland' },
  { value: 'new-zealand', label: 'New Zealand' },
  { value: 'poland', label: 'Poland' },
  { value: 'portugal', label: 'Portugal' },
  { value: 'norway', label: 'Norway' },
  { value: 'denmark', label: 'Denmark' },
  { value: 'finland', label: 'Finland' },
  { value: 'argentina', label: 'Argentina' },
  { value: 'colombia', label: 'Colombia' },
  { value: 'chile', label: 'Chile' },
  { value: 'south-africa', label: 'South Africa' },
  { value: 'nigeria', label: 'Nigeria' },
  { value: 'egypt', label: 'Egypt' },
  { value: 'saudi-arabia', label: 'Saudi Arabia' },
  { value: 'turkey', label: 'Turkey' },
  { value: 'russia', label: 'Russia' },
  { value: 'china', label: 'China' },
  { value: 'hong-kong', label: 'Hong Kong' },
  { value: 'taiwan', label: 'Taiwan' },
  { value: 'thailand', label: 'Thailand' },
  { value: 'vietnam', label: 'Vietnam' },
  { value: 'indonesia', label: 'Indonesia' },
  { value: 'malaysia', label: 'Malaysia' },
  { value: 'philippines', label: 'Philippines' },
  { value: 'bangladesh', label: 'Bangladesh' },
  { value: 'pakistan', label: 'Pakistan' },
  { value: 'sri-lanka', label: 'Sri Lanka' },
  { value: 'kenya', label: 'Kenya' },
  { value: 'ghana', label: 'Ghana' },
  { value: 'morocco', label: 'Morocco' },
  { value: 'ukraine', label: 'Ukraine' },
  { value: 'romania', label: 'Romania' },
  { value: 'czech-republic', label: 'Czech Republic' },
  { value: 'hungary', label: 'Hungary' },
  { value: 'austria', label: 'Austria' },
  { value: 'belgium', label: 'Belgium' },
  { value: 'croatia', label: 'Croatia' },
  { value: 'bulgaria', label: 'Bulgaria' },
  { value: 'serbia', label: 'Serbia' },
  { value: 'peru', label: 'Peru' },
  { value: 'ecuador', label: 'Ecuador' },
  { value: 'uruguay', label: 'Uruguay' },
  { value: 'costa-rica', label: 'Costa Rica' },
  { value: 'panama', label: 'Panama' },
  { value: 'jamaica', label: 'Jamaica' },
  { value: 'trinidad', label: 'Trinidad and Tobago' },
  { value: 'puerto-rico', label: 'Puerto Rico' },
  { value: 'dominican-republic', label: 'Dominican Republic' },
  { value: 'guatemala', label: 'Guatemala' },
  { value: 'honduras', label: 'Honduras' },
  { value: 'el-salvador', label: 'El Salvador' },
  { value: 'nicaragua', label: 'Nicaragua' },
  { value: 'bolivia', label: 'Bolivia' },
  { value: 'paraguay', label: 'Paraguay' },
  { value: 'cuba', label: 'Cuba' },
  { value: 'jordan', label: 'Jordan' },
  { value: 'lebanon', label: 'Lebanon' },
  { value: 'iraq', label: 'Iraq' },
  { value: 'qatar', label: 'Qatar' },
  { value: 'kuwait', label: 'Kuwait' },
  { value: 'bahrain', label: 'Bahrain' },
  { value: 'oman', label: 'Oman' },
  { value: 'cyprus', label: 'Cyprus' },
  { value: 'malta', label: 'Malta' },
  { value: 'luxembourg', label: 'Luxembourg' },
  { value: 'monaco', label: 'Monaco' },
  { value: 'liechtenstein', label: 'Liechtenstein' },
  { value: 'iceland', label: 'Iceland' },
  { value: 'estonia', label: 'Estonia' },
  { value: 'latvia', label: 'Latvia' },
  { value: 'lithuania', label: 'Lithuania' },
  { value: 'slovakia', label: 'Slovakia' },
  { value: 'slovenia', label: 'Slovenia' },
  { value: 'georgia', label: 'Georgia' },
  { value: 'armenia', label: 'Armenia' },
  { value: 'uzbekistan', label: 'Uzbekistan' },
  { value: 'kazakhstan', label: 'Kazakhstan' },
  { value: 'myanmar', label: 'Myanmar' },
  { value: 'cambodia', label: 'Cambodia' },
  { value: 'laos', label: 'Laos' },
  { value: 'brunei', label: 'Brunei' },
  { value: 'nepal', label: 'Nepal' },
  { value: 'bhutan', label: 'Bhutan' },
  { value: 'maldives', label: 'Maldives' },
  { value: 'mauritius', label: 'Mauritius' },
  { value: 'madagascar', label: 'Madagascar' },
  { value: 'mozambique', label: 'Mozambique' },
  { value: 'tanzania', label: 'Tanzania' },
  { value: 'uganda', label: 'Uganda' },
  { value: 'ethiopia', label: 'Ethiopia' },
  { value: 'senegal', label: 'Senegal' },
  { value: 'ivory-coast', label: 'Ivory Coast' },
  { value: 'cameroon', label: 'Cameroon' },
  { value: 'congo', label: 'Congo' },
  { value: 'zimbabwe', label: 'Zimbabwe' },
  { value: 'zambia', label: 'Zambia' },
  { value: 'botswana', label: 'Botswana' },
  { value: 'namibia', label: 'Namibia' },
  { value: 'rwanda', label: 'Rwanda' },
  { value: 'tunisia', label: 'Tunisia' },
  { value: 'algeria', label: 'Algeria' },
  { value: 'libya', label: 'Libya' },
  { value: 'sudan', label: 'Sudan' },
  { value: 'somalia', label: 'Somalia' },
  { value: 'angola', label: 'Angola' },
  { value: 'guinea', label: 'Guinea' },
  { value: 'mali', label: 'Mali' },
  { value: 'burkina-faso', label: 'Burkina Faso' },
  { value: 'niger', label: 'Niger' },
  { value: 'chad', label: 'Chad' },
  { value: 'benin', label: 'Benin' },
  { value: 'togo', label: 'Togo' },
  { value: 'sierra-leone', label: 'Sierra Leone' },
  { value: 'liberia', label: 'Liberia' },
  { value: 'guinea-bissau', label: 'Guinea-Bissau' },
  { value: 'gambia', label: 'Gambia' },
  { value: 'cape-verde', label: 'Cape Verde' },
  { value: 'sao-tome', label: 'Sao Tome and Principe' },
  { value: 'equatorial-guinea', label: 'Equatorial Guinea' },
  { value: 'gabon', label: 'Gabon' },
  { value: 'republic-of-the-congo', label: 'Republic of the Congo' },
  { value: 'central-african-republic', label: 'Central African Republic' },
  { value: 'south-sudan', label: 'South Sudan' },
  { value: 'eritrea', label: 'Eritrea' },
  { value: 'djibouti', label: 'Djibouti' },
  { value: 'comoros', label: 'Comoros' },
  { value: 'seychelles', label: 'Seychelles' },
  { value: 'reunion', label: 'Reunion' },
  { value: 'mayotte', label: 'Mayotte' },
  { value: 'swaziland', label: 'Eswatini' },
  { value: 'lesotho', label: 'Lesotho' },
];

export default function SearchForm({ onSearch, loading }) {
  const [keyword, setKeyword] = useState('');
  const [datePosted, setDatePosted] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [jobType, setJobType] = useState('');
  const [country, setCountry] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!keyword.trim()) return;
    onSearch({ keyword, datePosted, salaryMin, jobType, country });
  };

  const activeFilterCount = [datePosted, salaryMin, jobType, country].filter(Boolean).length;

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-md p-6">
      <div className="flex gap-4 items-end mb-3">
        <div className="flex-1">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Search Keywords *
          </label>
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder='e.g. "Software Engineer", "React Developer", "DevOps"'
            required
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indeed-blue focus:border-indeed-blue outline-none transition text-base"
          />
        </div>
        <div className="w-48">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Country
          </label>
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indeed-blue focus:border-indeed-blue outline-none transition text-sm"
          >
            {COUNTRY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={loading || !keyword.trim()}
          className="px-8 py-2.5 bg-indeed-blue text-white font-semibold rounded-lg hover:bg-indeed-darkBlue disabled:opacity-50 disabled:cursor-not-allowed transition whitespace-nowrap"
        >
          {loading ? 'Searching...' : 'Search Jobs'}
        </button>
      </div>

      <button
        type="button"
        onClick={() => setShowFilters(!showFilters)}
        className="text-sm text-indeed-blue hover:underline flex items-center gap-1"
      >
        {showFilters ? 'Hide' : 'Show'} Filters
        {activeFilterCount > 0 && (
          <span className="bg-indeed-blue text-white text-xs rounded-full px-1.5 py-0.5 ml-1">
            {activeFilterCount}
          </span>
        )}
      </button>

      {showFilters && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4 pt-4 border-t border-gray-100">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date Posted
            </label>
            <select
              value={datePosted}
              onChange={(e) => setDatePosted(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indeed-blue focus:border-indeed-blue outline-none transition text-sm"
            >
              {DATE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Salary Range
            </label>
            <select
              value={salaryMin}
              onChange={(e) => setSalaryMin(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indeed-blue focus:border-indeed-blue outline-none transition text-sm"
            >
              {SALARY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Job Type
            </label>
            <select
              value={jobType}
              onChange={(e) => setJobType(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indeed-blue focus:border-indeed-blue outline-none transition text-sm"
            >
              {JOB_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      <p className="text-xs text-gray-400 mt-2">
        Sources: Indeed, Dice, RemoteOK, Remotive, Jobicy, Arbeitnow — Country filter included
      </p>
    </form>
  );
}
