(() => {
  const root = document.documentElement;
  const key = 'dhaaga-appearance';
  const fallback = root.dataset.appearance;
  function applyPreference(value) {
    const theme = value === 'light' || value === 'dark' ? value : fallback;
    if (theme) root.dataset.appearance = theme;
    else delete root.dataset.appearance;
  }
  applyPreference(localStorage.getItem(key));
  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.createElement('button');
    toggle.id = 'appearance';
    toggle.type = 'button';
    const parent =
      document.querySelector('#themeSlot') ||
      document.querySelector('.topbar-inner') ||
      document.querySelector('header');
    parent.append(toggle);
    function dark() {
      return getComputedStyle(document.body).colorScheme === 'dark';
    }
    function paint() {
      const label = dark() ? 'Switch to light mode' : 'Switch to dark mode';
      toggle.title = label;
      toggle.setAttribute('aria-label', label);
      toggle.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        (dark()
          ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'
          : '<path d="M20.5 14a9 9 0 0 1-10.6-11A9.1 9.1 0 1 0 20.5 14Z"/>') +
        '</svg>';
    }
    toggle.onclick = () => {
      root.dataset.appearance = dark() ? 'light' : 'dark';
      localStorage.setItem(key, root.dataset.appearance);
      paint();
    };
    new MutationObserver(paint).observe(document.body, {
      attributes: true,
      attributeFilter: ['class', 'data-phase'],
    });
    addEventListener('storage', (event) => {
      if (event.key === key || event.key === null) {
        applyPreference(event.newValue);
        paint();
      }
    });
    paint();
  });
})();
