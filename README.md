# Job Scraper

> **Multi-Source Job Aggregator** — Search 6 job platforms from one place.

[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=flat&logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat&logo=react&logoColor=white)](https://reactjs.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-06B6D4?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Playwright](https://img.shields.io/badge/Playwright-Firefox-2EAD33?style=flat&logo=firefox&logoColor=white)](https://playwright.dev/)

---

## Demo

Run it locally (see [Quick Start](#quick-start) below):

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:4002

---

## Features

- **Multi-Source Search** — Aggregates jobs from Indeed, Dice, RemoteOK, Remotive, Jobicy, and Arbeitnow simultaneously
- **Smart Keyword Matching** — Synonym-aware search (e.g., "developer" matches "engineer", "programmer")
- **Country Filtering** — Filter by 180+ countries with intelligent keyword matching
- **Salary Filters** — Filter by minimum salary with intelligent parsing ($50K, $50/hr, etc.)
- **Full Job Descriptions** — View complete job details with formatted HTML (bullet points, links, bold text)
- **Company Research** — View company ratings, reviews, pros/cons, and open positions
- **Export Results** — Download filtered results as CSV or JSON
- **Responsive Design** — Works on desktop (side-by-side layout) and mobile (modal overlay)

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, Vite 5, Tailwind CSS 3, @tailwindcss/typography |
| **Backend** | Node.js, Express 4, Cheerio |
| **Scraping** | Playwright (Firefox), Puppeteer (Chromium), puppeteer-extra-plugin-stealth |
| **Deployment** | PM2, nginx, Let's Encrypt SSL, Cloudflare WARP |
| **DevOps** | npm workspaces, concurrently |

---

## Quick Start

### Prerequisites

- Node.js 18+
- npm

### Installation

```bash
# Clone the repository
git clone https://github.com/YasirKhanPathan/Job-Scraper.git
cd Job-Scraper

# Install all dependencies (frontend + backend)
npm install

# Set up environment variables
cd backend
cp .env.example .env
# Edit .env with your settings

# Start development servers (frontend + backend)
npm run dev
```

The app will be available at:
- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:4002

---

## Environment Variables

Create a `.env` file in the `backend/` directory:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `4002` | Backend server port |
| `FRONTEND_URL` | `http://localhost:5173` | Frontend URL allowed by CORS |
| `PROXY_SERVER` | — | SOCKS5 proxy for Indeed/Dice browser scraping (e.g., a WARP endpoint). Leave unset to scrape directly |
| `PROXY_USERNAME` | — | Optional basic-auth username for the proxy |
| `PROXY_PASSWORD` | — | Optional basic-auth password for the proxy |

A ready-to-edit template is provided at `backend/.env.example` (`cp .env.example .env`).

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Frontend (React)                       │
│  SearchForm → JobList → JobCard → JobDetail                 │
│  (Vite + Tailwind CSS)                                      │
└─────────────────────┬───────────────────────────────────────┘
                      │ POST /api/search
                      │ GET  /api/jobs/:jobKey
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                    Backend (Express)                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │  Indeed   │  │   Dice   │  │ RemoteOK │  │ Remotive │   │
│  │ Playwright│  │ Playwright│  │   API    │  │   API    │   │
│  │ Firefox   │  │ Firefox  │  │          │  │          │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘   │
│  ┌──────────┐  ┌──────────┐                                │
│  │  Jobicy  │  │Arbeitnow │                                │
│  │   API    │  │   API    │                                │
│  └──────────┘  └──────────┘                                │
│                                                             │
│  Cache: In-memory (5min TTL) + Description Cache (2000)    │
└─────────────────────────────────────────────────────────────┘
```

---

## Project Structure

```
job-scraper/
├── package.json                    # Root monorepo config
├── ecosystem.config.js             # PM2 production config
│
├── backend/
│   ├── package.json
│   └── src/
│       ├── index.js                # Express server entry
│       ├── routes/
│       │   ├── search.js           # POST /api/search
│       │   ├── jobs.js             # GET /api/jobs/:jobKey
│       │   ├── company.js          # GET /api/company/:name
│       │   └── export.js           # POST /api/export
│       └── scraper/
│           ├── indeed.js           # Indeed scraper (Playwright)
│           ├── dice.js             # Dice scraper (Playwright)
│           ├── jobs.js             # API sources + aggregator
│           ├── browser.js          # Puppeteer browser management
│           ├── company.js          # Company info scraper
│           └── utils.js            # Retry, delay utilities
│
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── api/client.js           # API client
        ├── hooks/useSearch.js      # Search state
        ├── pages/SearchPage.jsx    # Main page
        └── components/
            ├── SearchForm.jsx      # Search + filters
            ├── JobList.jsx         # Job list
            ├── JobCard.jsx         # Job card
            ├── JobDetail.jsx       # Job detail panel
            ├── CompanyPanel.jsx    # Company info modal
            └── ExportButton.jsx    # CSV/JSON export
```

---

## API Endpoints

### POST /api/search

Search jobs across all sources.

**Request Body:**
```json
{
  "keyword": "software engineer",
  "country": "us",
  "jobType": "full-time",
  "salaryMin": "80000",
  "datePosted": "7",
  "page": 0
}
```

**Response:**
```json
{
  "jobs": [...],
  "totalCount": 247,
  "page": 0,
  "sources": ["indeed(50)", "dice(30)", "remoteok(40)"]
}
```

### GET /api/jobs/:jobKey

Get full job description by key.

**Response:**
```json
{
  "jobKey": "remoteok-12345",
  "title": "Software Engineer",
  "company": "Acme Corp",
  "description": "Full job description...",
  "descriptionHtml": "<p>HTML description...</p>",
  "applyUrl": "https://..."
}
```

### POST /api/export

Export results as CSV or JSON.

**Request Body:**
```json
{
  "format": "csv",
  "results": [...]
}
```

---

## Deployment

### Production Setup

```bash
# Build frontend
cd frontend && npm run build

# Deploy static files
cp -r dist/* /var/www/job-scraper/

# Start backend with PM2
pm2 start ecosystem.config.js
pm2 save
```

### PM2 Commands

```bash
pm2 status              # Check process status
pm2 logs job-scraper    # View logs
pm2 restart job-scraper # Restart backend
pm2 stop job-scraper    # Stop backend
```

---

## How It Works

1. **User searches** for jobs with keywords and filters
2. **Backend fires** 6 sources in parallel (2 scrapers + 4 APIs)
3. **Results are merged**, sorted by date, deduplicated by title+company
4. **Filters are applied** (keyword with synonyms, country, salary, job type, date)
5. **Frontend displays** results in a paginated list with source badges
6. **User clicks a card** to see the full description in a side panel

---

## Key Technical Decisions

| Decision | Reason |
|----------|--------|
| Playwright Firefox (not Chrome) | Firefox bypasses Cloudflare "Just a moment" challenge |
| Cloudflare WARP proxy | Server IP is blocked by Indeed; WARP provides clean IP |
| Client-side filtering for APIs | Free APIs have broken search; must fetch all and filter locally |
| In-memory caching | Fast lookups; 5-min TTL prevents stale results |
| Description cache (2000 entries) | Avoids re-fetching full descriptions from API sources |
| Synonym expansion | "developer" matches "engineer" for better results |

---

## Future Improvements

- **AI Job Matching** — Score jobs by fit based on user skills
- **AI Job Summaries** — Condense long descriptions into key points
- **AI Cover Letter Generator** — Generate tailored cover letters
- **Job Alerts** — Email/Telegram notifications for new matching jobs
- **Job Tracker** — Track application status (Applied → Interview → Offer)
- **Dashboard** — Job market trends, salary distributions, top companies
- **Docker** — Containerize for easy deployment anywhere
- **CI/CD** — GitHub Actions for automated testing and deployment

---

## License

MIT
