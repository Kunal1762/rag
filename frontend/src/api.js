const BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

let memorySession; // fallback if localStorage is blocked

function getSessionId() {
  try {
    let id = localStorage.getItem('docqa-session');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('docqa-session', id);
    }
    return id;
  } catch {
    memorySession = memorySession || crypto.randomUUID();
    return memorySession;
  }
}

async function request(path, options = {}) {
  const isForm = options.body instanceof FormData;
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      headers: {
        ...(isForm ? {} : { 'Content-Type': 'application/json' }), // the browser sets the multipart boundary itself
        'X-Session-Id': getSessionId(),
      },
    });
  } catch {
    throw new Error('Cannot reach the server. Is the backend running?');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.details?.map(d => `${d.field}: ${d.message}`).join(', ');
    throw new Error(detail || data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const uploadPdf = (file, title) => {
  const form = new FormData();
  form.append('file', file);
  if (title) form.append('title', title);
  return request('/documents/upload', { method: 'POST', body: form });
};

export const listDocuments = () => request('/documents');

export const createDocument = (title, text) =>
  request('/documents', { method: 'POST', body: JSON.stringify({ title, text }) });

export const deleteDocument = id => request(`/documents/${id}`, { method: 'DELETE' });

export const askQuestion = (question, documentId) =>
  request('/query', {
    method: 'POST',
    body: JSON.stringify({ question, ...(documentId && { documentId }) }),
  });

export const getConfig = () => request('/config');
export const pingHealth = () => request('/health');