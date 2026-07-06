/*
 * Updates navbar and admin page visibility based on login status.
 */

(function () {
  updatePageForRole();

  function updatePageForRole() {
    const adminLoggedIn = isAdmin();
    const username = localStorage.getItem('busTrackerUser') || 'Admin';

    showAdminLinks(adminLoggedIn);
    updateNavbarRight(adminLoggedIn, username);
    updateAdminGuard(adminLoggedIn);
  }

  function showAdminLinks(adminLoggedIn) {
    document.querySelectorAll('.admin-only').forEach(link => {
      link.style.display = adminLoggedIn ? '' : 'none';
    });
  }

  function updateNavbarRight(adminLoggedIn, username) {
    const navRight = document.querySelector('.nav-right');
    if (!navRight) return;

    if (adminLoggedIn) {
      navRight.innerHTML = `
        <span class="user-welcome">${escapeHtml(username)}</span>
        <button class="btn btn-primary nav-small-btn" onclick="logout()">Logout</button>
      `;
      return;
    }

    navRight.innerHTML = `
      <button class="btn btn-primary nav-small-btn" onclick="window.location.href='/login.html'">
        Admin Login
      </button>
    `;
  }

  function updateAdminGuard(adminLoggedIn) {
    const guard = document.getElementById('access-guard');
    const content = document.getElementById('admin-content');

    if (!guard || !content) return;

    guard.style.display = adminLoggedIn ? 'none' : 'flex';
    content.style.display = adminLoggedIn ? '' : 'none';
  }
})();
