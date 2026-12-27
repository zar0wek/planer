'use strict';
/*
 * Wygląd: kolor (data-theme) i tryb jasny/ciemny (data-mode) na <html>; same kolory są w style.css.
 * Wczytywany w <head>, zanim pojawi się strona — dzięki temu nie mignie zły motyw.
 * To ustawienie urządzenia: nie wchodzi do kopii zapasowej, a „Usuń wszystkie dane” go nie zmienia.
 */
const Theme = (() => {
  const KEY = 'planer.motyw';
  const root = document.documentElement;
  // dot = kolor kółka w oknie „Wygląd” (taki jak --accent w jasnym motywie)
  const COLORS = [
    { id: 'roz', name: 'Różowy', dot: '#f2a2c0' },
    { id: 'lawenda', name: 'Lawendowy', dot: '#c7aff5' },
    { id: 'niebieski', name: 'Niebieski', dot: '#8ac3fd' },
    { id: 'mieta', name: 'Miętowy', dot: '#7ad2ad' },
    { id: 'brzoskwinia', name: 'Morelowy', dot: '#f0ac7d' },
    { id: 'czarny', name: 'Czarny', dot: '#1c1c1f' },
  ];
  const MODES = [
    { id: 'auto', name: 'Jak telefon' },
    { id: 'light', name: 'Jasny' },
    { id: 'dark', name: 'Ciemny' },
  ];
  const known = (list, id) => (list.some(x => x.id === id) ? id : list[0].id);
  const systemDark = matchMedia('(prefers-color-scheme: dark)');

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* uszkodzony wpis → domyślny wygląd */ }
  const current = { color: known(COLORS, saved.color), mode: known(MODES, saved.mode) };

  function apply() {
    root.dataset.theme = current.color;
    root.dataset.mode = current.mode === 'auto' ? (systemDark.matches ? 'dark' : 'light') : current.mode;
    // Pasek przeglądarki / telefonu w kolorze tła.
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
  }

  systemDark.addEventListener('change', apply);
  apply();

  return {
    COLORS, MODES,
    current: () => ({ ...current }),
    /** set({ color }) albo set({ mode }) — działa od razu i zapamiętuje wybór na tym urządzeniu. */
    set({ color = current.color, mode = current.mode }) {
      current.color = known(COLORS, color);
      current.mode = known(MODES, mode);
      try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* bez zapisu działa do zamknięcia aplikacji */ }
      apply();
    },
  };
})();
