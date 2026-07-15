const { retry } = require('./utils');

// ====== DESCRIPTION CACHE (for detail endpoint) ======
const descriptionCache = new Map();
const CACHE_MAX = 2000;

function cacheDescription(jobKey, data) {
  if (descriptionCache.size >= CACHE_MAX) {
    const firstKey = descriptionCache.keys().next().value;
    descriptionCache.delete(firstKey);
  }
  descriptionCache.set(jobKey, data);
}


// ====== CONCURRENCY UTILITY ======

async function parallelMap(items, fn, concurrency = 3) {
  const results = [];
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const i = index++;
      try {
        results[i] = await fn(items[i], i);
      } catch (err) {
        results[i] = null;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

// ====== UNIFIED CLIENT-SIDE FILTERING ======

const SYNONYMS = {
  developer: ['engineer', 'programmer'],
  engineer: ['developer', 'programmer'],
  designer: ['design'],
  manager: ['lead', 'director'],
  marketing: ['growth', 'seo'],
  analyst: ['analytics'],
  devops: ['sre', 'infrastructure'],
  frontend: ['front end', 'ui developer'],
  backend: ['back end', 'api developer'],
  fullstack: ['full stack', 'full-stack'],
};

function matchesKeyword(job, keyword) {
  if (!keyword) return true;
  const words = keyword.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const fields = [
    job.title,
    job.company,
    job.snippet,
    job.location,
    ...(job.tags || []),
    job.category || '',
  ].filter(Boolean).map((s) => s.toLowerCase());
  const text = fields.join(' ');
  // Match if ALL words OR their synonyms are found
  return words.every((w) => {
    if (text.includes(w)) return true;
    const syns = SYNONYMS[w] || [];
    return syns.some((s) => text.includes(s));
  });
}

function matchesJobType(job, jobType) {
  if (!jobType) return true;
  const type = jobType.toLowerCase().replace('-', ' ');
  const jobTypes = [
    job.jobType,
    ...(Array.isArray(job.rawJobTypes) ? job.rawJobTypes : []),
  ].filter(Boolean).map((t) => t.toLowerCase().replace(/[_-]/g, ' '));
  return jobTypes.some((t) => t.includes(type));
}

function parseSalaryToNumber(salaryStr) {
  if (!salaryStr) return 0;
  const str = salaryStr.replace(/,/g, '');
  // Match patterns like "$50k", "$50,000", "$50,000 - $70,000", "$50 - $100 an hour"
  const match = str.match(/(\d+)/);
  if (!match) return 0;
  let num = parseInt(match[1], 10);
  // Handle "k" suffix: "$80k" or "$80K"
  if (/[kK]/.test(str)) num *= 1000;
  // Handle "an hour" / "per hour" — annualize for comparison
  if (/hour|hr/i.test(str) && num < 1000) num *= 2080;
  return num;
}

function matchesSalary(job, salaryMin) {
  if (!salaryMin) return true;
  const min = parseInt(salaryMin, 10);
  if (!min) return true;

  // Use numeric salaryMin if the source provided it
  if (job.salaryMin && job.salaryMin > 0) return job.salaryMin >= min;

  // Parse from salary string
  const sal = parseSalaryToNumber(job.salary);
  if (sal === 0) return false; // No salary data — exclude when filter is active
  return sal >= min;
}

function matchesDatePosted(job, datePosted) {
  if (!datePosted) return true;
  if (!job.postedDate) return false;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - parseInt(datePosted, 10));
  return new Date(job.postedDate) >= cutoff;
}

// Country code to keywords for matching in location fields
const COUNTRY_KEYWORDS = {
  us: ['united states', 'usa', 'u.s.'],
  uk: ['united kingdom', 'uk', 'u.k.', 'england', 'scotland', 'wales', 'london', 'manchester', 'birmingham', 'bristol', 'edinburgh', 'leeds'],
  canada: ['canada', 'toronto', 'vancouver', 'montreal', 'calgary', 'ottawa', 'edmonton'],
  australia: ['australia', 'sydney', 'melbourne', 'brisbane', 'perth', 'adelaide'],
  india: ['india', 'bangalore', 'bengaluru', 'mumbai', 'delhi', 'hyderabad', 'chennai', 'pune'],
  germany: ['germany', 'deutschland', 'berlin', 'munich', 'münchen', 'hamburg', 'frankfurt', 'cologne', 'köln'],
  france: ['france', 'paris', 'lyon', 'marseille', 'toulouse', 'nice'],
  netherlands: ['netherlands', 'nederland', 'holland', 'amsterdam', 'rotterdam', 'the hague', 'den haag', 'utrecht'],
  brazil: ['brazil', 'brasil', 'são paulo', 'sao paulo', 'rio de janeiro', 'curitiba', 'belo horizonte'],
  japan: ['japan', 'tokyo', 'osaka', 'yokohama', 'nagoya', 'kyoto'],
  singapore: ['singapore'],
  'south-korea': ['south korea', 'korea', 'seoul', 'busan', 'incheon', 'daegu'],
  mexico: ['mexico', 'ciudad de mexico', 'mexico city', 'guadalajara', 'monterrey'],
  uae: ['united arab emirates', 'uae', 'dubai', 'abu dhabi', 'sharjah'],
  spain: ['spain', 'madrid', 'barcelona', 'valencia', 'seville', 'bilbao'],
  italy: ['italy', 'italia', 'rome', 'milan', 'milano', 'naples', 'napoli', 'turin'],
  sweden: ['sweden', 'swedish', 'stockholm', 'gothenburg', 'malmö', 'malmo'],
  switzerland: ['switzerland', 'swiss', 'zurich', 'geneva', 'basel', 'bern'],
  ireland: ['ireland', 'dublin', 'cork', 'galway', 'limerick'],
  'new-zealand': ['new zealand', 'nz', 'auckland', 'wellington', 'christchurch'],
  poland: ['poland', 'polish', 'warsaw', 'kraków', 'krakow', 'wroclaw', 'gdansk'],
  portugal: ['portugal', 'lisbon', 'lisboa', 'porto', 'braga'],
  norway: ['norway', 'norwegian', 'oslo', 'bergen', 'trondheim', 'stavanger'],
  denmark: ['denmark', 'danish', 'copenhagen', 'københavn', 'arhus', 'odense'],
  finland: ['finland', 'finnish', 'helsinki', 'espoo', 'tampere', 'turku'],
  argentina: ['argentina', 'buenos aires', 'córdoba', 'cordoba', 'rosario'],
  colombia: ['colombia', 'bogotá', 'bogota', 'medellín', 'medellin', 'cali', 'barranquilla'],
  chile: ['chile', 'santiago', 'valparaíso', 'valparaiso', 'concepción'],
  'south-africa': ['south africa', 'cape town', 'johannesburg', 'durban', 'pretoria'],
  nigeria: ['nigeria', 'lagos', 'abuja', 'port harcourt', 'ibadan'],
  egypt: ['egypt', 'cairo', 'alexandria', 'giza'],
  'saudi-arabia': ['saudi arabia', 'riyadh', 'jeddah', 'mecca', 'medina'],
  turkey: ['turkey', 'türkiye', 'istanbul', 'ankara', 'izmir', 'bursa'],
  russia: ['russia', 'russian', 'moscow', 'москва', 'saint petersburg', 'petersburg'],
  china: ['china', 'chinese', 'beijing', 'shanghai', 'shenzhen', 'guangzhou', 'hangzhou'],
  'hong-kong': ['hong kong', 'hk'],
  taiwan: ['taiwan', 'taipei', 'kaohsiung', 'taichung'],
  thailand: ['thailand', 'thai', 'bangkok', 'chiang mai', 'pattaya'],
  vietnam: ['vietnam', 'vietnamese', 'ho chi minh', 'hanoi', 'da nang'],
  indonesia: ['indonesia', 'indonesian', 'jakarta', 'surabaya', 'bandung', 'bali'],
  malaysia: ['malaysia', 'kuala lumpur', 'kl', 'penang', 'johor'],
  philippines: ['philippines', 'philippine', 'manila', 'makati', 'cebu', 'davao'],
  bangladesh: ['bangladesh', 'dhaka', 'chittagong', 'sylhet'],
  pakistan: ['pakistan', 'pakistani', 'karachi', 'lahore', 'islamabad', 'rawalpindi'],
  'sri-lanka': ['sri lanka', 'colombo', 'kandy'],
  kenya: ['kenya', 'nairobi', 'mombasa', 'kisumu'],
  ghana: ['ghana', 'accra', 'kumasi', 'tamale'],
  morocco: ['morocco', 'casablanca', 'rabat', 'marrakech', 'marrakesh', 'tangier'],
  ukraine: ['ukraine', 'kyiv', 'kiev', 'kharkiv', 'odesa', 'odessa'],
  romania: ['romania', 'bucharest', 'cluj-napoca', 'timișoara', 'iasi'],
  'czech-republic': ['czech republic', 'czechia', 'prague', 'brno'],
  hungary: ['hungary', 'budapest', 'debrecen', 'szeged'],
  austria: ['austria', 'vienna', 'wien', 'graz', 'salzburg'],
  belgium: ['belgium', 'belgian', 'brussels', 'bruxelles', 'antwerp', 'ghent'],
  croatia: ['croatia', 'zagreb', 'split', 'dubrovnik'],
  bulgaria: ['bulgaria', 'sofia', 'plovdiv', 'varna'],
  serbia: ['serbia', 'belgrade', 'novi sad', 'niš'],
  peru: ['peru', 'lima', 'arequipa', 'cusco', 'trujillo'],
  ecuador: ['ecuador', 'quito', 'guayaquil', 'cuenca'],
  uruguay: ['uruguay', 'montevideo', 'punta del este'],
  'costa-rica': ['costa rica', 'san josé', 'san jose'],
  panama: ['panama', 'panama city'],
  jamaica: ['jamaica', 'kingston', 'montego bay'],
  trinidad: ['trinidad', 'tobago', 'port of spain'],
  'puerto-rico': ['puerto rico', 'san juan'],
  'dominican-republic': ['dominican republic', 'santo domingo', 'santiago'],
  guatemala: ['guatemala', 'guatemala city'],
  honduras: ['honduras', 'tegucigalpa', 'san pedro sula'],
  'el-salvador': ['el salvador', 'san salvador'],
  nicaragua: ['nicaragua', 'managua'],
  bolivia: ['bolivia', 'la paz', 'santa cruz', 'sucre'],
  paraguay: ['paraguay', 'asunción', 'asuncion'],
  cuba: ['cuba', 'havana', 'la habana'],
  jordan: ['jordan', 'amman', 'aqaba'],
  lebanon: ['lebanon', 'beirut', 'tripoli'],
  iraq: ['iraq', 'baghdad', 'basra', 'erbil'],
  qatar: ['qatar', 'doha', 'al wakrah'],
  kuwait: ['kuwait', 'kuwait city'],
  bahrain: ['bahrain', 'manama'],
  oman: ['oman', 'muscat', 'salalah'],
  cyprus: ['cyprus', 'nicosia', 'limassol', 'paphos'],
  malta: ['malta', 'valletta', 'sliema'],
  luxembourg: ['luxembourg', 'luxembourg city'],
  monaco: ['monaco'],
  liechtenstein: ['liechtenstein', 'vaduz'],
  iceland: ['iceland', 'reykjavik', 'reykjavík'],
  estonia: ['estonia', 'tallinn', 'tartu'],
  latvia: ['latvia', 'riga', 'daugavpils'],
  lithuania: ['lithuania', 'vilnius', 'kaunas', 'klaipėda'],
  slovakia: ['slovakia', 'bratislava', 'košice', 'kosice'],
  slovenia: ['slovenia', 'ljubljana', 'maribor'],
  georgia: ['georgia', 'tbilisi', 'batumi'],
  armenia: ['armenia', 'yerevan'],
  uzbekistan: ['uzbekistan', 'tashkent'],
  kazakhstan: ['kazakhstan', 'almaty', 'astana', 'nur-sultan'],
  myanmar: ['myanmar', 'burma', 'yangon', 'mandalay'],
  cambodia: ['cambodia', 'phnom penh', 'siem reap'],
  laos: ['laos', 'vientiane', 'luang prabang'],
  brunei: ['brunei', 'bandar seri begawan'],
  nepal: ['nepal', 'kathmandu', 'pokhara'],
  bhutan: ['bhutan', 'thimphu'],
  maldives: ['maldives', 'malé', 'male'],
  mauritius: ['mauritius', 'port louis'],
  madagascar: ['madagascar', 'antananarivo'],
  mozambique: ['mozambique', 'maputo'],
  tanzania: ['tanzania', 'dar es salaam', 'dodoma', 'zanzibar'],
  uganda: ['uganda', 'kampala'],
  ethiopia: ['ethiopia', 'addis ababa', 'dire dawa'],
  senegal: ['senegal', 'dakar'],
  'ivory-coast': ['ivory coast', 'côte d\'ivoire', 'abidjan', 'yamoussoukro'],
  cameroon: ['cameroon', 'yaoundé', 'douala'],
  congo: ['congo', 'kinshasa', 'lubumbashi'],
  zimbabwe: ['zimbabwe', 'harare', 'bulawayo'],
  zambia: ['zambia', 'lusaka', 'kitwe'],
  botswana: ['botswana', 'gaborone', 'francistown'],
  namibia: ['namibia', 'windhoek', 'swakopmund'],
  rwanda: ['rwanda', 'kigali'],
  tunisia: ['tunisia', 'tunis', 'sfax', 'sousse'],
  algeria: ['algeria', 'algiers', 'oran', 'constantine'],
  libya: ['libya', 'tripoli', 'benghazi'],
  sudan: ['sudan', 'khartoum', 'omdurman'],
  somalia: ['somalia', 'mogadishu', 'hargeisa'],
  angola: ['angola', 'luanda', 'huambo'],
  guinea: ['guinea', 'conakry'],
  mali: ['mali', 'bamako'],
  'burkina-faso': ['burkina faso', 'ouagadougou'],
  niger: ['niger', 'niamey'],
  chad: ['chad', 'ndjamena', 'n\'djamena'],
  benin: ['benin', 'porto-novo', 'cotonou'],
  togo: ['togo', 'lomé', 'lome'],
  'sierra-leone': ['sierra leone', 'freetown'],
  liberia: ['liberia', 'monrovia'],
  'guinea-bissau': ['guinea-bissau', 'bissau'],
  gambia: ['gambia', 'banjul'],
  'cape-verde': ['cape verde', 'praia'],
  'sao-tome': ['sao tome', 'sao tome and principe'],
  'equatorial-guinea': ['equatorial guinea', 'malabo'],
  gabon: ['gabon', 'libreville'],
  'republic-of-the-congo': ['republic of congo', 'brazzaville'],
  'central-african-republic': ['central african republic', 'bangui'],
  'south-sudan': ['south sudan', 'juba'],
  eritrea: ['eritrea', 'asmara'],
  djibouti: ['djibouti'],
  comoros: ['comoros', 'moroni'],
  seychelles: ['seychelles', 'victoria'],
  reunion: ['reunion', 'réunion'],
  mayotte: ['mayotte', 'mamoudzou'],
  swaziland: ['eswatini', 'swaziland', 'mbabane', 'manzini'],
  lesotho: ['lesotho', 'maseru'],
  worldwide: [], // Match everything
};

function matchesCountry(job, country) {
  if (!country || country === 'worldwide') return true;
  const jobLoc = (job.location || '').toLowerCase();
  const jobText = [job.title, job.company, job.snippet, job.location].filter(Boolean).join(' ').toLowerCase();
  const keywords = COUNTRY_KEYWORDS[country] || [];
  // If no keywords defined for this country, reject (fail closed)
  if (keywords.length === 0) return false;
  // Remote jobs with no location hint should not bypass the country filter —
  // only allow if the job text itself mentions the target country.
  return keywords.some((kw) => jobText.includes(kw));
}

function applyFilters(jobs, params) {
  const { keyword = '', jobType = '', salaryMin = '', datePosted = '', country = '' } = params;
  return jobs.filter(
    (j) =>
      matchesKeyword(j, keyword) &&
      matchesJobType(j, jobType) &&
      matchesCountry(j, country) &&
      matchesSalary(j, salaryMin) &&
      matchesDatePosted(j, datePosted)
  );
}

// ====== REMOTEOK API ======

async function fetchRemoteOK(params) {
  console.log('[RemoteOK] Fetching: https://remoteok.com/api');
  const res = await fetch('https://remoteok.com/api', {
    headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) throw new Error(`RemoteOK API ${res.status}`);
  const data = await res.json();

  // First item is metadata, skip it
  const rawJobs = Array.isArray(data) ? data.slice(1) : [];

  const jobs = rawJobs.map((j) => {
    const jobKey = `remoteok-${j.id || j.slug}`;
    if (j.description) {
      cacheDescription(jobKey, {
        jobKey,
        title: j.position || '',
        company: j.company || '',
        location: j.location || '',
        salary: j.salary_min || j.salary_max ? `$${j.salary_min || 0} - $${j.salary_max || 0}` : '',
        jobType: '',
        posted: j.date ? `Posted ${new Date(j.date).toLocaleDateString()}` : '',
        description: j.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
        descriptionHtml: j.description || '',
        applyUrl: j.url || j.apply_url || '',
      });
    }
    return {
      jobKey,
      title: j.position || '',
      company: j.company || '',
      location: j.location || '',
      salary: j.salary_min || j.salary_max ? `$${j.salary_min || 0} - $${j.salary_max || 0}` : '',
      salaryMin: j.salary_min || 0,
      salaryMax: j.salary_max || 0,
      snippet: j.description
        ? j.description.replace(/<[^>]*>/g, ' ').slice(0, 5000).trim()
        : '',
      metadata: j.date ? `Posted ${new Date(j.date).toLocaleDateString()}` : '',
      postedDate: j.date || '',
      url: j.url || j.apply_url || '',
      source: 'remoteok',
      tags: j.tags || [],
      remote: true,
    };
  });

  return applyFilters(jobs, params);
}

// ====== REMOTIVE API ======

async function fetchRemotive(params) {
  console.log('[Remotive] Fetching: https://remotive.com/api/remote-jobs?limit=500');
  const res = await fetch('https://remotive.com/api/remote-jobs?limit=500', {
    headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) throw new Error(`Remotive API ${res.status}`);
  const data = await res.json();

  // Remotive's search/category params are broken — always returns all jobs.
  // Fetch all and filter client-side.
  const jobs = (data.jobs || []).map((j) => {
    const salaryStr = j.salary ? `${j.salary}` : '';
    const jobKey = `remotive-${j.id}`;
    if (j.description) {
      cacheDescription(jobKey, {
        jobKey,
        title: j.title || '',
        company: j.company_name || '',
        location: j.candidate_required_location || 'Remote',
        salary: salaryStr,
        jobType: j.job_type || '',
        posted: j.publication_date ? `Posted ${new Date(j.publication_date).toLocaleDateString()}` : '',
        description: j.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
        descriptionHtml: j.description || '',
        applyUrl: j.url || '',
      });
    }
    return {
      jobKey,
      title: j.title || '',
      company: j.company_name || '',
      location: j.candidate_required_location || 'Remote',
      salary: salaryStr,
      salaryMin: parseSalaryToNumber(salaryStr),
      snippet: j.description
        ? j.description.replace(/<[^>]*>/g, ' ').slice(0, 5000).trim()
        : '',
      metadata: j.publication_date
        ? `Posted ${new Date(j.publication_date).toLocaleDateString()}`
        : '',
      postedDate: j.publication_date || '',
      url: j.url || '',
      source: 'remotive',
      jobType: j.job_type || '',
      tags: j.tags || [],
      category: j.category || '',
      remote: true,
    };
  });

  return applyFilters(jobs, params);
}

// ====== ARBEITNOW API ======

async function fetchArbeitnow(params) {
  const pageNumbers = Array.from({ length: 15 }, (_, i) => i + 1);
  const pageResults = await parallelMap(pageNumbers, async (page) => {
    try {
      const url = `https://www.arbeitnow.com/api/job-board-api?page=${page}`;
      console.log(`[Arbeitnow] Fetching page ${page}`);
      const res = await fetch(url, {
        headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0' },
      });
      if (!res.ok) return null;
      const data = await res.json();
      const pageJobs = data.data || [];
      return pageJobs.length > 0 ? pageJobs : null;
    } catch {
      return null;
    }
  }, 4); // 4 concurrent pages

  const allJobs = pageResults.filter(Boolean).flat();
  console.log(`[Arbeitnow] Total fetched: ${allJobs.length}`);

  const jobs = allJobs.map((j) => {
    const salaryStr = j.salary || '';
    const jobKey = `arbeitnow-${j.id || j.slug}`;
    if (j.description) {
      cacheDescription(jobKey, {
        jobKey,
        title: j.title || '',
        company: j.company_name || '',
        location: j.location || '',
        salary: salaryStr,
        jobType: '',
        posted: j.created_at ? `Posted ${new Date(j.created_at * 1000).toLocaleDateString()}` : '',
        description: j.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
        descriptionHtml: j.description || '',
        applyUrl: j.url || j.apply_url || '',
      });
    }
    return {
      jobKey,
      title: j.title || '',
      company: j.company_name || '',
      location: j.location || '',
      salary: salaryStr,
      salaryMin: parseSalaryToNumber(salaryStr),
      snippet: j.description
        ? j.description.replace(/<[^>]*>/g, ' ').slice(0, 5000).trim()
        : '',
      metadata: j.created_at
        ? `Posted ${new Date(j.created_at * 1000).toLocaleDateString()}`
        : '',
      postedDate: j.created_at ? new Date(j.created_at * 1000).toISOString() : '',
      url: j.url || j.apply_url || '',
      source: 'arbeitnow',
      tags: j.tags || [],
      rawJobTypes: j.job_types || [],
      remote: j.remote || false,
    };
  });

  return applyFilters(jobs, params);
}

// ====== JOBYCY API ======

async function fetchJobicy(params) {
  const { keyword = '' } = params;

  const searchTags = [];
  if (keyword) {
    searchTags.push(keyword);
    const parts = keyword.toLowerCase().split(/\s+/);
    parts.forEach((p) => {
      if (p.length > 2) searchTags.push(p);
    });
  }
  if (searchTags.length === 0) {
    searchTags.push('software', 'developer', 'remote');
  }

  const tagsToFetch = searchTags.slice(0, 8);
  const tagResults = await parallelMap(tagsToFetch, async (tag) => {
    try {
      const url = `https://jobicy.com/api/v2/remote-jobs?count=100&tag=${encodeURIComponent(tag)}`;
      console.log(`[Jobicy] Fetching tag: ${tag}`);
      const res = await fetch(url, {
        headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0' },
      });
      if (!res.ok) return [];
      const data = await res.json();
      return data.jobs || [];
    } catch {
      return [];
    }
  }, 3); // 3 concurrent tags

  const allJobs = [];
  const seenIds = new Set();
  for (const jobs of tagResults) {
    for (const j of jobs) {
      if (!seenIds.has(j.id)) {
        seenIds.add(j.id);
        allJobs.push(j);
      }
    }
  }

  console.log(`[Jobicy] Total fetched: ${allJobs.length}`);

  const jobs = allJobs.map((j) => {
    const jobKey = `jobicy-${j.id}`;
    if (j.jobDescription) {
      cacheDescription(jobKey, {
        jobKey,
        title: j.jobTitle || '',
        company: j.companyName || '',
        location: j.jobGeo || '',
        salary: j.salaryMin && j.salaryMax ? `$${j.salaryMin} - $${j.salaryMax}` : '',
        jobType: Array.isArray(j.jobType) ? j.jobType[0] : j.jobType || '',
        posted: j.pubDate ? `Posted ${new Date(j.pubDate).toLocaleDateString()}` : '',
        description: j.jobDescription.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
        descriptionHtml: j.jobDescription || '',
        applyUrl: j.url || '',
      });
    }
    return {
      jobKey,
      title: j.jobTitle || '',
      company: j.companyName || '',
      location: j.jobGeo || '',
      salary:
        j.salaryMin && j.salaryMax
          ? `$${j.salaryMin} - $${j.salaryMax}`
          : '',
      salaryMin: j.salaryMin || 0,
      salaryMax: j.salaryMax || 0,
      snippet: j.jobDescription
        ? j.jobDescription.replace(/<[^>]*>/g, ' ').slice(0, 5000).trim()
        : '',
      metadata: j.pubDate
        ? `Posted ${new Date(j.pubDate).toLocaleDateString()}`
        : '',
      postedDate: j.pubDate || '',
      url: j.url || '',
      source: 'jobicy',
      jobType: Array.isArray(j.jobType) ? j.jobType[0] : j.jobType || '',
      rawJobTypes: Array.isArray(j.jobType) ? j.jobType : [j.jobType],
      tags: [],
      remote: true,
    };
  });

  return applyFilters(jobs, params);
}

// ====== FINDWORK (skipped — needs API key) ======

async function fetchFindwork() {
  return [];
}

// ====== AGGREGATOR ======

async function scrapeJobSearch(params) {
  return retry(async () => {
    const { keyword = '', jobType = '', salaryMin = '', datePosted = '', country = '' } = params;
    console.log(`Aggregating: keyword="${keyword}" country="${country}" jobType="${jobType}" salary="${salaryMin}" date="${datePosted}"`);

    // Import Indeed scraper (lazy to avoid circular deps)
    const { scrapeIndeedSearch } = require('./indeed');
    const { scrapeDiceSearch } = require('./dice');

    const results = await Promise.allSettled([
      scrapeIndeedSearch(params).then(r => applyFilters(r.jobs || [], params)),
      scrapeDiceSearch(params).then(r => r.jobs || []),
      fetchRemoteOK(params),
      fetchRemotive(params),
      fetchArbeitnow(params),
      fetchJobicy(params),
      fetchFindwork(),
    ]);

    let allJobs = [];
    const sources = [];

    for (const r of results) {
      if (r.status === 'fulfilled' && r.value.length > 0) {
        allJobs = allJobs.concat(r.value);
        const sourceName = r.value[0]?.source || 'unknown';
        sources.push(`${sourceName}(${r.value.length})`);
      } else if (r.status === 'rejected') {
        console.error(`Source failed: ${r.reason?.message}`);
      }
    }

    // Sort by most recent
    allJobs.sort((a, b) => {
      const dateA = a.postedDate ? new Date(a.postedDate) : new Date(0);
      const dateB = b.postedDate ? new Date(b.postedDate) : new Date(0);
      return dateB - dateA;
    });

    // Deduplicate by title+company
    const seen = new Set();
    allJobs = allJobs.filter((j) => {
      const key = `${j.title}|${j.company}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    console.log(`Final: ${allJobs.length} jobs from ${sources.join(', ') || 'none'}`);

    return {
      jobs: allJobs,
      totalCount: allJobs.length,
      page: params.page || 0,
      sources,
    };
  }, 2);
}

// ====== JOB DETAIL ======

async function scrapeJobDetail(jobKey) {
  // Indeed job keys are pure numeric jk values (no dashes, no source prefix)
  if (jobKey && /^\d+$/.test(jobKey)) {
    const { scrapeIndeedDetail } = require('./indeed');
    return scrapeIndeedDetail(jobKey);
  }

  // Dice job keys start with "dice-"
  if (jobKey && jobKey.startsWith('dice-')) {
    const { scrapeDiceDetail } = require('./dice');
    return scrapeDiceDetail(jobKey);
  }

  // For non-Indeed/Dice sources, check description cache
  const cached = descriptionCache.get(jobKey);
  if (cached) return cached;
  
  // Fallback stub
  const source = jobKey.split('-')[0] || 'unknown';
  return {
    jobKey,
    title: '',
    company: '',
    location: '',
    salary: '',
    jobType: '',
    posted: '',
    description: `This listing was sourced from ${source}. Visit the original site to see the full job description and apply.`,
    descriptionHtml: '',
    applyUrl: '',
  };
}

module.exports = { scrapeJobSearch, scrapeJobDetail, applyFilters, matchesCountry, COUNTRY_KEYWORDS };
