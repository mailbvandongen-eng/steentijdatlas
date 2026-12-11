// Versie, wijzigingen en update-bolletje (zoals in de andere apps van deze server).
// - Versienummer bovenaan de pagina Over; erop tikken opent de wijzigingen.
// - Na een update verschijnen de wijzigingen één keer vanzelf, met "Niet meer tonen".
// - Kijkt bij openen, bij terugkomen en elk halfuur of er een nieuwere versie online staat.
//   Dan een oranje bolletje op "Over" (tabbalk en bovenbalk) en bovenaan elke pagina "Nieuwe versie · bijwerken".
// - Herlaadt nooit vanzelf. Bijwerken wist niets: filters en kaartkeuze staan in localStorage.
// - Registreert sw.js (offline openen); de versie in dat adres komt uit release-notes.js.
(function () {
  'use strict';
  const RELEASES = window.STEENTIJDATLAS_RELEASES || [];
  const huidig = RELEASES[0]?.version;
  if (!huidig) return;
  window.steentijdatlasVersie = huidig;
  const GEZIEN = 'steentijdatlas.versie.gezien', STIL = 'steentijdatlas.versie.nietTonen';
  const lees = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const zet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* geen opslag */ } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const url = new URL(location.href);
  if (url.searchParams.has('bijgewerkt')) {
    url.searchParams.delete('bijgewerkt');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }

  // ---------- wijzigingen-venster ----------
  const venster = document.createElement('dialog');
  venster.className = 'versievenster';
  venster.setAttribute('aria-labelledby', 'versie-kop');
  document.body.appendChild(venster);
  function toonWijzigingen(naUpdate = false) {
    venster.innerHTML = `
      <h2 id="versie-kop">${naUpdate ? 'Nieuw in versie ' + esc(huidig) : 'Wijzigingen'}</h2>
      <div class="versielijst">${RELEASES.map(r => `
        <section><h3>${esc(r.version)} <small>${esc(new Date(r.date).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }))}</small></h3>
        <p><b>${esc(r.title)}</b></p><ul>${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></section>`).join('')}</div>
      <div class="versieknoppen">
        ${naUpdate ? '<button type="button" class="knop klein" data-stil>Niet meer tonen</button>' : ''}
        <button type="button" class="knop" data-sluit>Sluiten</button>
      </div>`;
    venster.querySelector('[data-sluit]').onclick = () => venster.close();
    venster.querySelector('[data-stil]')?.addEventListener('click', () => { zet(STIL, '1'); venster.close(); });
    if (!venster.open) venster.showModal();
  }
  venster.addEventListener('click', e => { if (e.target === venster) venster.close(); });
  window.toonWijzigingen = () => toonWijzigingen(false);
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-versie]');
    if (a) { e.preventDefault(); toonWijzigingen(false); }
  });

  // één keer automatisch na een update (niet bij het allereerste bezoek)
  const vorige = lees(GEZIEN);
  zet(GEZIEN, huidig);
  if (vorige && vorige !== huidig && !lees(STIL)) setTimeout(() => toonWijzigingen(true), 600);

  // ---------- nieuwe versie online? ----------
  const nieuwer = (a, b) => {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  const onlineVersie = t => { const i = t.indexOf('RELEASES = ['); const m = i >= 0 && /version\s*:\s*['"](\d+\.\d+\.\d+)['"]/.exec(t.slice(i)); return m ? m[1] : null; };
  let getoond = false;
  function toonUpdate(v) {
    if (getoond) return; getoond = true;
    document.querySelectorAll('[data-tab="over"]').forEach(a => a.classList.add('heeft-update'));
    const knop = document.createElement('button');
    knop.type = 'button'; knop.className = 'update-knop';
    knop.textContent = 'Nieuwe versie · bijwerken';
    knop.setAttribute('aria-label', `Nieuwe versie ${v} laden`);
    knop.onclick = () => { const n = new URL(location.href); n.searchParams.set('bijgewerkt', String(Date.now())); location.replace(n.href); };
    const paneel = document.getElementById('paneel');
    paneel?.insertBefore(knop, document.getElementById('paneel-inhoud'));
  }
  function kijk() {
    if (getoond || document.visibilityState !== 'visible' || !navigator.onLine) return;
    fetch(`js/release-notes.js?t=${Date.now()}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.text() : ''))
      .then(t => { const v = onlineVersie(t); if (v && nieuwer(v, huidig)) toonUpdate(v); })
      .catch(() => {});
  }
  kijk();
  document.addEventListener('visibilitychange', kijk);
  // offline openen en sneller tweede bezoek (sw.js). Geen herladen bij een nieuwe service worker.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    addEventListener('load', () => navigator.serviceWorker.register(`sw.js?v=${huidig}`, { scope: './' }).catch(() => {}));
  }
  setInterval(kijk, 30 * 60 * 1000);
})();
