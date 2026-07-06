/*
 * Login page code.
 * It sends username and password to the backend and stores the JWT token.
 */

if (isAdmin()) {
  window.location.href = '/admin.html';
}

const loginForm = document.getElementById('login-form');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const errorBox = document.getElementById('login-error');
const loginButton = document.getElementById('login-btn');

loginForm.addEventListener('submit', async function (event) {
  event.preventDefault();

  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  if (!username || !password) {
    showLoginError('Please enter username and password.');
    return;
  }

  setLoading(true);

  try {
    const data = await fetchAPI('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });

    localStorage.setItem('busTrackerToken', data.token);
    localStorage.setItem('busTrackerUser', data.username);
    window.location.href = '/admin.html';
  } catch (error) {
    showLoginError(error.message || 'Invalid login details.');
    setLoading(false);
  }
});

function showLoginError(message) {
  errorBox.textContent = message;
  errorBox.classList.add('visible');
}

function setLoading(isLoading) {
  loginButton.disabled = isLoading;
  loginButton.textContent = isLoading ? 'Signing in...' : 'Sign In';
}
