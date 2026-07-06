/*
 * Simple API helper.
 * fetchAPI is for public routes, fetchWithAuth is for admin routes.
 */

const API_BASE = '';

async function readJsonResponse(response) {
  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  return data;
}

async function fetchAPI(url, options = {}) {
  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  });

  return readJsonResponse(response);
}

async function fetchWithAuth(url, options = {}) {
  const token = localStorage.getItem('busTrackerToken');

  if (!token) {
    window.location.href = '/login.html';
    throw new Error('Please login first.');
  }

  try {
    const response = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...options.headers
      }
    });

    return await readJsonResponse(response);
  } catch (error) {
    if (error.status === 401) {
      logout();
    }

    throw error;
  }
}

function isAdmin() {
  return Boolean(localStorage.getItem('busTrackerToken'));
}

function logout() {
  localStorage.removeItem('busTrackerToken');
  localStorage.removeItem('busTrackerUser');
  window.location.href = '/index.html';
}
