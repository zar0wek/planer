'use strict';
/* Drobne narzędzia: daty (zawsze lokalne, format RRRR-MM-DD), tekst, liczba mnoga. */
const U = (() => {
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmt = (s, opts) => new Intl.DateTimeFormat('pl-PL', opts).format(parse(s));
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);

  function plural(n, one, few, many) {
    if (n === 1) return one;
    const d = n % 10, h = n % 100;
    return d >= 2 && d <= 4 && !(h >= 12 && h <= 14) ? few : many;
  }

  return {
    uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    // Nie zmienia nazw w stylu "iPhone" / "eBay" (mała litera, a zaraz po niej wielka).
    cap: s => (/^\p{Ll}\p{Lu}/u.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1)),
    plural,
    iso, parse, today, addDays,
    isISO: s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s,
    weekStart(s) { const d = parse(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); },
    monthStart: s => `${s.slice(0, 7)}-01`,
    /** Pierwszy dzień miesiąca przesuniętego o n miesięcy. */
    addMonths(s, n) { const d = parse(s); d.setDate(1); d.setMonth(d.getMonth() + n); return iso(d); },
    /** "Grudzień 2026" */
    monthTitle(s) {
      const m = new Intl.DateTimeFormat('pl-PL', { month: 'long' }).format(parse(s)); // sam miesiąc = mianownik: "grudzień"
      return `${m.charAt(0).toUpperCase()}${m.slice(1)} ${s.slice(0, 4)}`;
    },
    weekday: s => fmt(s, { weekday: 'long' }),
    weekdayShort: s => fmt(s, { weekday: 'short' }).replace('.', ''),
    dayMonth: s => fmt(s, { day: 'numeric', month: 'long' }),
    dayNum: s => String(parse(s).getDate()),
    nowHM() { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; },
    /** Godzina zadania lub punktu planu: "08:00" albo "08:00–16:00" */
    timeLabel: t => (t.endTime ? `${t.time}–${t.endTime}` : t.time),
    /** "Dziś", "Jutro", "za 3 dni", "5 dni temu"… */
    relDay(s) {
      const n = diffDays(today(), s);
      if (n === 0) return 'Dziś';
      if (n === 1) return 'Jutro';
      if (n === -1) return 'Wczoraj';
      if (n === 2) return 'Pojutrze';
      return n > 0 ? `za ${n} ${plural(n, 'dzień', 'dni', 'dni')}` : `${-n} ${plural(-n, 'dzień', 'dni', 'dni')} temu`;
    },
  };
})();
