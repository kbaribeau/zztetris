// Shared by every static app page. Keep mode-specific controls outside this menu.
(() => {
  const nav = document.querySelector('nav[aria-label="Main navigation"]');
  if (!nav) return;
  // Keep Space/button activation and focused-link keys out of gameplay handlers.
  // Keyup still bubbles so releasing a previously held movement clears it.
  nav.addEventListener('keydown', (event) => event.stopPropagation());
  const brand = document.createElement('span');
  brand.className = 'app-brand';
  brand.textContent = 'Mino Lab';
  nav.append(brand);
  const page = location.pathname.split('/').pop();
  const inSettings = page === 'controls.html';
  const entries = [
    ['ST Lab', 'st-lab.html'],
    ['6–3 Lab', 'six-three.html'],
    ['TST Tower Lab', 'tst-tower-lab.html'],
    ['LST Lab', 'lst-lab.html'],
    ['Game Settings', null],
    ['About', 'https://github.com/kbaribeau/mino-lab#readme'],
  ];
  for (const [label, href] of entries) {
    const entry = document.createElement(href ? 'a' : 'button');
    entry.className = 'button';
    entry.textContent = label;
    if (href) {
      entry.href = href;
      if (href.startsWith('https:')) {
        entry.target = '_blank';
        entry.rel = 'noopener';
      } else if (href === page) entry.setAttribute('aria-current', 'page');
    } else {
      entry.type = 'button';
      if (inSettings) entry.setAttribute('aria-current', 'page');
      entry.addEventListener('click', () => {
        if (inSettings) document.getElementById('das').focus();
        else window.ctrlsPopup();
      });
    }
    nav.append(entry);
  }
})();
