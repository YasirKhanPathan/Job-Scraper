const API_BASE = '/api';

async function handleResponse(res) {
  const data = await res.json().catch(() => ({ error: 'Request failed' }));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    err.hint = data.hint;
    err.captcha = data.captcha;
    throw err;
  }
  return data;
}

export async function searchJobs(params) {
  const res = await fetch(`${API_BASE}/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleResponse(res);
}

export async function getJobDetail(jobKey) {
  const res = await fetch(`${API_BASE}/jobs/${encodeURIComponent(jobKey)}`);
  return handleResponse(res);
}

export async function getCompanyInfo(name) {
  const res = await fetch(`${API_BASE}/company/${encodeURIComponent(name)}`);
  return handleResponse(res);
}

export async function exportResults(format, results) {
  const res = await fetch(`${API_BASE}/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ format, results }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Export failed' }));
    throw new Error(err.error || 'Export failed');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `indeed-results.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}
