// theme-init.js
// Applies the saved theme before anything is drawn, so there's no white flash
// at night. A plain script, because a module would come too late.
(() => {
  try {
    const theme = JSON.parse(localStorage.getItem('borderline:theme'));
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch (err) { /* storage is blocked: follow the device */ }
})();
