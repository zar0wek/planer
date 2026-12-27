'use strict';
/*
 * Rdzeń aplikacji: router (#/dzien, #/dzien/2026-12-24, #/kalendarz/2026-12-24, #/listy, #/listy/<id>),
 * delegowanie zdarzeń do aktywnego widoku, arkusze (okna), powiadomienia i PWA.
 *
 * Kontrakt widoku: { render(args) → HTML, action(name, el, e)?, submit(name, form)?, input(name, el)?, change(name, el)?, swipe(dir)?, key(e)? }
 *   Opcjonalnie: date() → otwarty dzień (mały kalendarz obok), add() → przycisk „+” na telefonie.
 *   data-action="…" → action (klik), form[data-form="…"] → submit, data-input="…" → input (każda zmiana tekstu),
 *   data-change="…" → change (koniec edycji pola: Enter albo wyjście z pola).
 *   Pola z atrybutem data-draft (np. „dodaj zadanie”) zachowują wpisany tekst przy przerysowaniu ekranu.
 */
const App = (() => {
  const VIEWS = { dzien: DayView, kalendarz: CalendarView, listy: ListsView };
  const $view = document.getElementById('view');
  const $side = document.getElementById('side');
  const $aside = document.getElementById('aside');
  // Te same progi co w style.css.
  const wide = matchMedia('(min-width: 900px)'), veryWide = matchMedia('(min-width: 1240px)');
  const $sheet = document.getElementById('sheet');
  const $toast = document.getElementById('toast');
  const $import = document.getElementById('importFile');

  let route = { name: 'dzien', args: [] };
  let lastHash = null;

  function parseRoute() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    return VIEWS[parts[0]] ? { name: parts[0], args: parts.slice(1) } : { name: 'dzien', args: [] };
  }

  /** Podmienia zawartość kolumny, zachowując fokus, przewinięcie filtrów i tekst wpisany w polach data-draft. */
  function paint($el, html) {
    const focusId = $el.contains(document.activeElement) ? document.activeElement.id : '';
    const scrolled = $el.querySelector('.filters')?.scrollLeft;
    const drafts = {};
    // Tylko pola „do dodawania” — pola z zapisaną wartością (np. obiad w planie) zawsze pokazują stan z danych.
    $el.querySelectorAll('[data-draft][id]').forEach(el => { if (el.value) drafts[el.id] = el.value; });
    $el.innerHTML = html;
    for (const [id, value] of Object.entries(drafts)) {
      const el = document.getElementById(id);
      if (el && $el.contains(el)) el.value = value;
    }
    if (scrolled) { const f = $el.querySelector('.filters'); if (f) f.scrollLeft = scrolled; }
    if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  }

  /** Przerysowuje aktywny widok i boczne kolumny (tylko te, na które jest miejsce). */
  function render() {
    route = parseRoute();
    const view = VIEWS[route.name];
    paint($view, view.render(route.args));
    document.body.dataset.view = route.name;
    paint($side, wide.matches ? SideView.month(view.date?.() || U.today()) : '');
    paint($aside, veryWide.matches && route.name === 'dzien' ? SideView.aside() : '');

    document.querySelectorAll('.tabbar a').forEach(a => {
      if (a.dataset.tab === route.name) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (location.hash !== lastHash) {
      if (lastHash !== null) window.scrollTo(0, 0);
      lastHash = location.hash;
    }
  }

  function navigate(hash, { replace = false } = {}) {
    if (replace) { history.replaceState(null, '', hash); render(); }
    else if (location.hash === hash) render();
    else location.hash = hash;
  }

  /* ---------------- arkusz (okno od dołu ekranu) ---------------- */

  /** focus: true = od razu pokaż klawiaturę (nowe zadanie). */
  function sheet({ title, html, onSubmit, onAction, focus = false }) {
    $sheet.innerHTML = `
      <form class="sheet-form" novalidate>
        <header class="sheet-head">
          <h2 id="sheetTitle">${U.esc(title)}</h2>
          <button type="button" class="icon-btn" data-sheet="close" aria-label="Zamknij">✕</button>
        </header>
        <div class="sheet-body">${html}</div>
      </form>`;
    const form = $sheet.querySelector('form');
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (onSubmit?.(new FormData(form), form) !== false) closeSheet();
    });
    $sheet.onclick = e => {
      if (e.target === $sheet) return closeSheet(); // klik w tło
      const btn = e.target.closest('[data-sheet]');
      if (!btn) return;
      if (btn.dataset.sheet === 'close') closeSheet();
      else onAction?.(btn.dataset.sheet, btn);
    };
    if (!$sheet.open) $sheet.showModal();
    // Na komputerze od razu pisz w pierwszym polu; na telefonie nie wysuwaj klawiatury bez potrzeby.
    if (focus || matchMedia('(hover: hover)').matches) form.querySelector('input:not([type=radio]), textarea')?.focus();
  }

  function closeSheet() {
    if ($sheet.open) $sheet.close();
  }

  /* ---------------- powiadomienie z opcją „Cofnij” ---------------- */

  let toastTimer;
  function toast(message, { undo } = {}) {
    $toast.innerHTML = `<span>${U.esc(message)}</span>${undo ? '<button type="button" class="toast-btn">Cofnij</button>' : ''}`;
    if (undo) {
      $toast.querySelector('button').onclick = () => { Store.restore(undo); hideToast(); };
    }
    $toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undo ? 5000 : 2500);
  }
  function hideToast() { $toast.classList.remove('show'); }

  /* ---------------- menu „Więcej” ---------------- */

  function moreSheet() {
    sheet({
      title: 'Więcej',
      html: `
        <div class="menu-list">
          <button type="button" class="menu-item" data-sheet="theme">🎨 Wygląd<small>Kolor oraz tryb jasny lub ciemny</small></button>
          <button type="button" class="menu-item" data-sheet="categories">🏷️ Kategorie zadań<small>Nazwy i kolory</small></button>
          <button type="button" class="menu-item" data-sheet="calendar">📅 Importuj kalendarz<small>Z Google, Apple, Outlooka (plik .ics)</small></button>
          <button type="button" class="menu-item" data-sheet="install">📱 Jak mieć Planer na telefonie<small>Ikona na ekranie, działa bez internetu</small></button>
          <button type="button" class="menu-item" data-sheet="export">💾 Zapisz kopię zapasową<small>Plik ze wszystkimi zadaniami i listami</small></button>
          <button type="button" class="menu-item" data-sheet="import">📂 Wczytaj kopię zapasową</button>
          <button type="button" class="menu-item danger" data-sheet="reset">🗑 Usuń wszystkie dane</button>
        </div>
        <p class="muted small">Dane są zapisywane tylko na tym urządzeniu, w tej przeglądarce.</p>`,
      onAction(action) {
        if (action === 'theme') themeSheet();
        if (action === 'categories') TaskUI.categoriesSheet();
        if (action === 'calendar') CalendarImport.open();
        if (action === 'install') installSheet();
        if (action === 'export') { exportBackup(); closeSheet(); }
        if (action === 'import') { closeSheet(); $import.click(); }
        if (action === 'reset' && confirm('Na pewno usunąć wszystkie zadania i listy? Tego nie da się cofnąć.')) {
          Store.reset(); closeSheet(); navigate('#/dzien'); toast('Usunięto wszystkie dane');
        }
      },
    });
  }

  /** Wybór działa od razu, więc nie ma tu przycisku „Zapisz”. */
  function themeSheet() {
    const now = Theme.current();
    sheet({
      title: 'Wygląd',
      html: `
        <p class="sheet-label" id="modeLabel">Tryb</p>
        <div class="view-tabs modes" role="group" aria-labelledby="modeLabel">
          ${Theme.MODES.map(m => `<button type="button" data-sheet="mode" data-id="${m.id}" aria-pressed="${m.id === now.mode}">${m.name}</button>`).join('')}
        </div>
        <p class="sheet-label" id="colorLabel">Kolor</p>
        <div class="swatches" role="group" aria-labelledby="colorLabel">
          ${Theme.COLORS.map(c => `<button type="button" class="swatch" data-sheet="color" data-id="${c.id}" aria-pressed="${c.id === now.color}">
            <span style="background:${c.dot}" aria-hidden="true"></span>${c.name}</button>`).join('')}
        </div>`,
      onAction(action, btn) {
        Theme.set({ [action]: btn.dataset.id });
        btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === btn));
      },
    });
  }

  function installSheet() {
    const local = !location.protocol.startsWith('http');
    sheet({
      title: 'Planer na telefonie',
      html: `
        ${local ? '<p class="note">Teraz aplikacja jest otwarta z pliku na komputerze. Żeby zainstalować ją na telefonie, trzeba ją najpierw opublikować pod adresem www (np. GitHub Pages — za darmo).</p>' : ''}
        <h3 class="mini-title">iPhone (Safari)</h3>
        <ol class="steps"><li>Otwórz Planer w Safari.</li><li>Stuknij <b>Udostępnij</b> (kwadrat ze strzałką).</li><li>Wybierz <b>Do ekranu początkowego</b>.</li></ol>
        <h3 class="mini-title">Android (Chrome)</h3>
        <ol class="steps"><li>Otwórz Planer w Chrome.</li><li>Menu <b>⋮</b> → <b>Zainstaluj aplikację</b>.</li></ol>
        <div class="sheet-actions"><span class="spacer"></span><button type="button" class="btn primary" data-sheet="close">OK</button></div>`,
    });
  }

  function exportBackup() {
    const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `planer-kopia-${U.today()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Zapisano kopię zapasową');
  }

  $import.addEventListener('change', async () => {
    const file = $import.files[0];
    $import.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      JSON.parse(text); // szybka walidacja przed pytaniem
      if (!confirm('Wczytać kopię? Obecne zadania i listy zostaną zastąpione.')) return;
      const snap = Store.snapshot();
      Store.importJSON(text);
      toast('Wczytano kopię zapasową', { undo: snap });
    } catch (e) {
      alert(`Nie udało się wczytać pliku. ${e.message || ''}`);
    }
  });

  /* ---------------- zdarzenia ---------------- */

  /** Zdarzenia z kolumny trafiają do obiektu, który ją narysował. */
  function bind($el, owner) {
    $el.addEventListener('click', e => {
      const el = e.target.closest('[data-action]');
      if (el && $el.contains(el)) owner().action?.(el.dataset.action, el, e);
    });
    $el.addEventListener('submit', e => {
      const form = e.target.closest('form[data-form]');
      if (!form) return;
      e.preventDefault();
      owner().submit?.(form.dataset.form, form);
    });
    for (const type of ['input', 'change']) {
      $el.addEventListener(type, e => {
        const el = e.target.closest(`[data-${type}]`);
        if (el && $el.contains(el)) owner()[type]?.(el.dataset[type], el);
      });
    }
  }
  bind($view, () => VIEWS[route.name]);
  bind($side, () => SideView);
  bind($aside, () => SideView);
  document.getElementById('fab').addEventListener('click', () => VIEWS[route.name].add?.());

  // Przesunięcie palcem w bok (np. zmiana dnia).
  let touch = null;
  $view.addEventListener('touchstart', e => {
    touch = e.target.closest('input, textarea, select, .filters') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  $view.addEventListener('touchend', e => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 45) VIEWS[route.name].swipe?.(dx < 0 ? 'left' : 'right');
  }, { passive: true });

  // Skróty klawiszowe na komputerze: N lub / – nowa pozycja, ←/→ – dni, T – dziś.
  document.addEventListener('keydown', e => {
    if ($sheet.open || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest('input, textarea, select')) return;
    if (e.key === 'n' || e.key === '/') {
      const input = $view.querySelector('.composer input, .meal-day.is-today .meal-add input');
      if (input) { e.preventDefault(); input.focus(); }
      return;
    }
    VIEWS[route.name].key?.(e);
  });

  document.getElementById('moreBtn').addEventListener('click', moreSheet);
  window.addEventListener('hashchange', render);
  // Po powrocie do aplikacji (np. następnego dnia) odśwież „Dziś” i „Następne”.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$sheet.open) render(); });
  Store.subscribe(render);
  for (const m of [wide, veryWide]) m.addEventListener('change', render);
  // Oś czasu, „Teraz” i „Następne” idą z zegarem — ale nie w trakcie pisania ani w otwartym oknie.
  setInterval(() => {
    if (route.name === 'dzien' && !document.hidden && !$sheet.open && !document.activeElement?.matches('input, textarea, select')) render();
  }, 60000);

  // Tryb offline / instalacja — działa tylko z adresu http(s), nie z pliku.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const hadController = !!navigator.serviceWorker.controller; // false przy pierwszej instalacji
    navigator.serviceWorker.register('sw.js')
      .then(reg => {
        // Aplikacja z ekranu telefonu po powrocie nie ładuje się od nowa — sprawdź wtedy, czy jest nowa wersja.
        document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      })
      .catch(err => console.warn('Service worker:', err));

    // Nowa wersja przejęła aplikację → przeładuj, żeby od razu działał nowy kod.
    // Nie w trakcie pisania ani w otwartym oknie: wtedy przy najbliższym wyjściu z aplikacji.
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      const busy = $sheet.open || [...document.querySelectorAll('[data-draft]')].some(el => el.value);
      if (!busy) location.reload();
      else document.addEventListener('visibilitychange', () => location.reload(), { once: true });
    });
  }

  render();
  return { navigate, refresh: render, route: () => route.name, sheet, closeSheet, toast };
})();
