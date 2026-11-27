// „Vlna“ při klepnutí na tlačítko nebo odkaz (převzato z PillGaze).
// Posloucháme klepnutí na celé stránce a do tlačítka vložíme kroužek, který se
// z místa klepnutí rozšíří a zmizí. Vzhled je v app.css (hledejte „Vlna“).
// Prvek s třídou "no-ripple" (nebo uvnitř něj) vlnu nedostane.

const SELECTOR = 'button, a[href], [role="button"]';

document.addEventListener('pointerdown', (event) => {
  const target = event.target.closest(SELECTOR);
  if (!target || target.disabled || target.closest('.no-ripple')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Kroužek se měří od tlačítka, takže tlačítko nesmí mít position: static.
  if (getComputedStyle(target).position === 'static') target.style.position = 'relative';

  const rect = target.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2;

  // Obal s overflow: hidden ořízne vlnu do tvaru tlačítka.
  const holder = document.createElement('span');
  holder.className = 'ripple-holder';
  const ripple = document.createElement('span');
  ripple.className = 'ripple';
  ripple.style.width = ripple.style.height = `${size}px`;
  ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
  ripple.style.top = `${event.clientY - rect.top - size / 2}px`;

  holder.appendChild(ripple);
  target.appendChild(holder);
  ripple.addEventListener('animationend', () => holder.remove());
});
