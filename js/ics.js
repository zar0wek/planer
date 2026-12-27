'use strict';
/*
 * Czytanie kalendarzy w formacie iCalendar (.ics) — eksport z Google, Apple, Outlooka i innych.
 *   Ics.read(File) → tekst(y) .ics (rozpakowuje też ZIP z Google)
 *   Ics.parse(tekst) → wydarzenia
 *   Ics.occurrences(wydarzenia, od, do) → terminy w tym okresie, po jednym na dzień, w czasie lokalnym
 * Daty liczymy na numerach dni (dni od 1970-01-01), a godziny na minutach — dopiero gotowy termin
 * przeliczamy ze strefy wydarzenia na strefę urządzenia (dzięki temu zmiana czasu nic nie przesuwa).
 */
const Ics = (() => {
  const DAY = 864e5;
  const dayNo = (y, m, d) => Date.UTC(y, m - 1, d) / DAY;
  const ymd = n => { const d = new Date(n * DAY); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
  const isoOf = n => new Date(n * DAY).toISOString().slice(0, 10);
  const noOf = iso => dayNo(...iso.split('-').map(Number));
  const weekday = n => (((n + 3) % 7) + 7) % 7; // 0 = poniedziałek
  const hm = min => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const WD = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 };

  /* ---------------- strefy czasowe ---------------- */

  // Outlook podaje nazwy stref z Windows zamiast „Europe/Warsaw”.
  const WINDOWS_TZ = {
    'Central European Standard Time': 'Europe/Warsaw', 'Central Europe Standard Time': 'Europe/Budapest',
    'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris', 'GMT Standard Time': 'Europe/London',
    'Greenwich Standard Time': 'Atlantic/Reykjavik', 'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev',
    'GTB Standard Time': 'Europe/Bucharest', 'Turkey Standard Time': 'Europe/Istanbul', 'Russian Standard Time': 'Europe/Moscow',
    'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver',
    'Pacific Standard Time': 'America/Los_Angeles', 'India Standard Time': 'Asia/Kolkata', 'China Standard Time': 'Asia/Shanghai',
    'Tokyo Standard Time': 'Asia/Tokyo', 'AUS Eastern Standard Time': 'Australia/Sydney',
  };
  const formats = new Map();
  /** Formater dla strefy albo null, gdy przeglądarka jej nie zna. */
  function format(tz) {
    if (!formats.has(tz)) {
      let f = null;
      try {
        f = new Intl.DateTimeFormat('en-US', {
          timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
        });
      } catch { /* nieznana strefa */ }
      formats.set(tz, f);
    }
    return formats.get(tz);
  }
  /** Nazwa strefy znana przeglądarce; null = godziny bierzemy tak, jak są zapisane. */
  function zone(id) {
    if (!id) return null;
    const name = WINDOWS_TZ[id] || id.match(/[A-Za-z]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?$/)?.[0] || id;
    return format(name) ? name : null;
  }
  function offset(tz, ts) {
    const p = Object.fromEntries(format(tz).formatToParts(ts).map(x => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ts / 6e4) * 6e4;
  }
  /** Moment (ms) dla daty i godziny zapisanej w strefie wydarzenia. */
  function instant({ day, min, tz }) {
    if (!tz) { const [y, m, d] = ymd(day); return new Date(y, m - 1, d, 0, min || 0).getTime(); }
    const wall = day * DAY + (min || 0) * 6e4;
    if (tz === 'UTC') return wall;
    return wall - offset(tz, wall - offset(tz, wall));
  }

  /* ---------------- czytanie pliku ---------------- */

  function dateTime(value, params) {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(?:\d\d)?(Z)?)?$/.exec(value.trim());
    if (!m) return null;
    const day = dayNo(+m[1], +m[2], +m[3]);
    if (m[4] === undefined) return { day, min: null, tz: null };
    return { day, min: +m[4] * 60 + +m[5], tz: m[6] ? 'UTC' : zone(params.TZID) };
  }
  const dateTimes = p => p.value.split(',').map(v => dateTime(v.split('/')[0], p.params)).filter(Boolean);

  /** "P1DT2H30M" → milisekundy */
  function duration(s) {
    const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s.trim());
    if (!m || m[1] === '-') return 0;
    return ((+m[2] || 0) * 7 + (+m[3] || 0)) * DAY + (+m[4] || 0) * 36e5 + (+m[5] || 0) * 6e4;
  }

  const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
  function text(s) {
    s = s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
    // Google zapisuje opisy jako HTML.
    if (/<(br|p|a|b|i|u|ul|ol|li|span|div|html)\b[^>]*>/i.test(s)) {
      s = s.replace(/<(br|\/p|\/li|\/div)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')
        .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, e) => ENTITIES[e]);
    }
    return s.replace(/\n{3,}/g, '\n\n').trim();
  }

  const RULE_KEYS = new Set(['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'WKST', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'BYSETPOS']);
  /** Reguła powtarzania; null = nieobsługiwana (np. co godzinę, numer tygodnia w roku). */
  function rule(value) {
    const r = Object.fromEntries(value.toUpperCase().split(';').filter(Boolean).map(x => x.split('=')));
    if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(r.FREQ) || Object.keys(r).some(k => !RULE_KEYS.has(k))) return null;
    const nums = k => (r[k] ? r[k].split(',').map(Number) : null);
    const byday = r.BYDAY ? r.BYDAY.split(',').map(x => { const m = /^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/.exec(x); return m && { n: +m[1] || 0, wd: WD[m[2]] }; }) : null;
    if (byday?.includes(null)) return null;
    return {
      freq: r.FREQ, interval: Math.max(1, +r.INTERVAL || 1), count: +r.COUNT || Infinity, until: r.UNTIL ? dateTime(r.UNTIL, {}) : null,
      wkst: WD[r.WKST] ?? 0, byday, monthdays: nums('BYMONTHDAY'), months: nums('BYMONTH'), setpos: nums('BYSETPOS'),
    };
  }

  function toEvent(props) {
    const one = k => props.find(p => p.name === k);
    const all = k => props.filter(p => p.name === k).flatMap(dateTimes);
    const s = one('DTSTART');
    const start = s && dateTime(s.value, s.params);
    if (!start || one('STATUS')?.value.toUpperCase() === 'CANCELLED' && !one('RECURRENCE-ID')) return null;
    const e = one('DTEND');
    const end = e && dateTime(e.value, e.params);
    let length = one('DURATION') ? duration(one('DURATION').value) : 0;
    if (end) length = start.min === null ? (end.day - start.day) * DAY : instant(end) - instant(start);
    const title = text(one('SUMMARY')?.value || '').replace(/\s+/g, ' ').slice(0, 200) || 'Bez nazwy';
    const rr = one('RRULE');
    const parsed = rr ? rule(rr.value) : null;
    const rid = one('RECURRENCE-ID');
    return {
      uid: one('UID')?.value.trim() || `${title}@${s.value}`,
      title,
      note: [one('LOCATION'), one('DESCRIPTION')].map(p => (p ? text(p.value) : '')).filter(Boolean).join('\n').slice(0, 1000),
      start, length: Math.max(0, length),
      rule: parsed, unsupported: !!rr && !parsed,
      rdates: all('RDATE'), exdates: all('EXDATE'),
      changeOf: rid ? dateTime(rid.value, rid.params) : null, // zmieniony pojedynczy termin z serii
      cancelled: one('STATUS')?.value.toUpperCase() === 'CANCELLED',
    };
  }

  function parse(src) {
    if (!/BEGIN:VCALENDAR/i.test(src)) throw new Error('to nie jest plik kalendarza .ics');
    const lines = src.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const events = [];
    const stack = [];
    let props = null;
    for (const line of lines) {
      const m = /^([A-Za-z0-9-]+)((?:;[^=;:]+=(?:"[^"]*"|[^";:]*)(?:,(?:"[^"]*"|[^";:]*))*)*):(.*)$/.exec(line);
      if (!m) continue;
      const name = m[1].toUpperCase();
      if (name === 'BEGIN') {
        stack.push(m[3].trim().toUpperCase());
        if (stack.at(-1) === 'VEVENT') props = [];
      } else if (name === 'END') {
        if (stack.pop() === 'VEVENT' && props) {
          const e = toEvent(props);
          if (e) events.push(e);
          props = null;
        }
      } else if (props && stack.at(-1) === 'VEVENT') { // pomija przypomnienia (VALARM) w środku
        const params = {};
        for (const x of m[2].matchAll(/;([^=;:]+)=("[^"]*"|[^;]*)/g)) params[x[1].toUpperCase()] = x[2].replace(/^"|"$/g, '');
        props.push({ name, params, value: m[3] });
      }
    }
    return events;
  }

  /* ---------------- powtarzanie ---------------- */

  /** Dni z przedziału [a, b] pasujące do BYDAY; „2TU” = drugi wtorek, „-1FR” = ostatni piątek. */
  function byWeekday(a, b, byday) {
    const out = new Set();
    for (const { n, wd } of byday) {
      const days = [];
      for (let d = a + ((wd - weekday(a) + 7) % 7); d <= b; d += 7) days.push(d);
      if (!n) days.forEach(d => out.add(d));
      else { const d = days.at(n > 0 ? n - 1 : n); if (d !== undefined && Math.abs(n) <= days.length) out.add(d); }
    }
    return [...out];
  }

  /** Dni jednego okresu reguły (i-ty dzień / tydzień / miesiąc / rok od początku). */
  function period(r, start, i) {
    const [y0, m0, d0] = ymd(start);
    const inMonths = d => !r.months || r.months.includes(ymd(d)[1]);
    const monthLen = (y, m) => dayNo(y, m + 1, 1) - dayNo(y, m, 1);
    const inMonth = (y, m) => {
      const first = dayNo(y, m, 1), len = monthLen(y, m);
      const wanted = r.monthdays?.map(d => (d < 0 ? len + d + 1 : d)).filter(d => d >= 1 && d <= len).map(d => first + d - 1);
      if (r.byday) { const w = byWeekday(first, first + len - 1, r.byday); return wanted ? w.filter(d => wanted.includes(d)) : w; }
      return wanted || (d0 <= len ? [first + d0 - 1] : []); // np. 31. dzień: krótsze miesiące są pomijane
    };
    if (r.freq === 'DAILY') {
      const d = start + i * r.interval, [y, m, dd] = ymd(d);
      const ok = inMonths(d) && (!r.byday || r.byday.some(b => b.wd === weekday(d)))
        && (!r.monthdays || r.monthdays.some(x => (x < 0 ? monthLen(y, m) + x + 1 : x) === dd));
      return ok ? [d] : [];
    }
    if (r.freq === 'WEEKLY') {
      const week = start - ((weekday(start) - r.wkst + 7) % 7) + i * r.interval * 7;
      return (r.byday || [{ wd: weekday(start) }]).map(b => week + ((b.wd - r.wkst + 7) % 7)).filter(inMonths);
    }
    if (r.freq === 'MONTHLY') {
      const k = y0 * 12 + m0 - 1 + i * r.interval, y = Math.floor(k / 12), m = (k % 12) + 1;
      return !r.months || r.months.includes(m) ? inMonth(y, m) : [];
    }
    const y = y0 + i * r.interval;
    if (r.byday && !r.months && !r.monthdays) return byWeekday(dayNo(y, 1, 1), dayNo(y, 12, 31), r.byday);
    const months = r.months || (r.monthdays ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [m0]);
    return months.flatMap(m => inMonth(y, m));
  }

  /** Dni rozpoczęcia kolejnych terminów, nie później niż `last`. */
  function startDays(e, last) {
    const { start, rule: r } = e;
    if (!r) return start.day <= last ? [start.day] : [];
    const tooLate = day => {
      if (!r.until) return false;
      if (r.until.min === null || start.min === null || Math.abs(day - r.until.day) > 1) return day > r.until.day;
      return instant({ ...start, day }) > instant(r.until.tz ? r.until : { ...r.until, tz: start.tz });
    };
    const out = [];
    let left = r.count;
    const add = d => { out.push(d); left -= 1; };
    if (start.day > last) return out;
    add(start.day); // pierwszy termin liczy się zawsze
    for (let i = 0; i < 40000 && left > 0; i++) {
      let days = [...new Set(period(r, start.day, i))].sort((a, b) => a - b);
      if (r.setpos) days = days.filter((_, k) => r.setpos.some(p => (p > 0 ? p - 1 : days.length + p) === k));
      for (const d of days) {
        if (d <= start.day) continue;
        if (d > last || tooLate(d)) return out;
        if (left <= 0) break;
        add(d);
      }
      // Okres może nie mieć żadnego dnia (np. 30 lutego), więc koniec sprawdzamy też po jego początku.
      const step = { DAILY: 1, WEEKLY: 7, MONTHLY: 28, YEARLY: 365 }[r.freq] * r.interval;
      if (!days.length && start.day + (i - 1) * step > last) return out;
    }
    return out;
  }

  /* ---------------- terminy w wybranym okresie ---------------- */

  const key = t => (t.min === null ? `d${t.day}` : `t${instant(t)}`);

  /** Jeden termin → zadania na poszczególne dni (wydarzenie kilkudniowe daje kilka). */
  function split(start, length) {
    if (start.min === null) return Array.from({ length: Math.max(1, Math.ceil(length / DAY)) }, (_, i) => ({ date: isoOf(start.day + i), time: '', endTime: '' }));
    const a = new Date(instant(start)), b = new Date(a.getTime() + length);
    const clock = d => hm(d.getHours() * 60 + d.getMinutes());
    const from = noOf(U.iso(a)), time = clock(a);
    // Krótsze niż doba (także przez północ) to jedno zadanie z godzinami od–do.
    if (length < DAY) return [{ date: isoOf(from), time, endTime: clock(b) === time ? '' : clock(b) }];
    const to = noOf(U.iso(new Date(b.getTime() - 1)));
    return Array.from({ length: to - from + 1 }, (_, i) => ({ date: isoOf(from + i), time: i ? '' : time, endTime: '' }));
  }

  /**
   * Zwraca [{ src, uid, title, note, date, time, endTime }]; src to stały identyfikator terminu —
   * po nim Planer poznaje przy kolejnym imporcie, że już go ma.
   */
  function occurrences(events, from, to) {
    const changed = new Set(events.filter(e => e.changeOf).map(e => `${e.uid}|${key(e.changeOf)}`));
    const out = new Map();
    const a = noOf(from), b = noOf(to);
    for (const e of events) {
      if (e.cancelled) continue;
      const { start } = e;
      const span = Math.ceil(e.length / DAY) + 1; // zapas na strefy i wydarzenia zaczęte przed okresem
      const skip = new Set(e.exdates.map(key));
      const starts = [...startDays(e, b + 1).map(day => ({ ...start, day })), ...e.rdates.map(d => (start.min === null ? { ...start, day: d.day } : d.min === null ? { ...start, day: d.day } : d))];
      const series = !!(e.rule || e.rdates.length);
      for (const s of starts) {
        if (s.day < a - span || s.day > b + 1) continue;
        const k = key(s);
        if (skip.has(k) || skip.has(`d${s.day}`)) continue;
        if (!e.changeOf && changed.has(`${e.uid}|${k}`)) continue;
        const id = e.uid + (e.changeOf ? `|${key(e.changeOf)}` : series ? `|${k}` : '');
        split(s, e.length).forEach((part, i) => {
          if (part.date < from || part.date > to) return;
          const src = i ? `${id}#${i}` : id;
          out.set(src, { src, uid: e.uid, title: e.title, note: e.note, ...part });
        });
      }
    }
    return [...out.values()].sort((x, y) => x.date.localeCompare(y.date) || (x.time || '').localeCompare(y.time || ''));
  }

  /* ---------------- pliki (także ZIP) ---------------- */

  /** Pliki .ics z archiwum ZIP (Google Kalendarz eksportuje właśnie ZIP). */
  async function unzip(buffer) {
    const v = new DataView(buffer);
    let end = buffer.byteLength - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end -= 1;
    if (end < 0) throw new Error('uszkodzone archiwum ZIP');
    const texts = [];
    let p = v.getUint32(end + 16, true);
    for (let n = v.getUint16(end + 10, true); n > 0; n--) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
      const nameLen = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(buffer, p + 46, nameLen));
      p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (!/\.ics$/i.test(name) || name.startsWith('__MACOSX')) continue;
      const data = new Uint8Array(buffer, at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), size);
      if (method === 0) texts.push(new TextDecoder().decode(data));
      else {
        if (typeof DecompressionStream === 'undefined') throw new Error('rozpakuj ten ZIP i wybierz pliki .ics ze środka');
        texts.push(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
      }
    }
    if (!texts.length) throw new Error('w tym archiwum nie ma plików .ics');
    return texts;
  }

  async function read(file) {
    const buffer = await file.arrayBuffer();
    const zip = buffer.byteLength > 22 && new DataView(buffer).getUint32(0, true) === 0x04034b50;
    return zip ? unzip(buffer) : [new TextDecoder().decode(buffer)];
  }

  return { read, parse, occurrences };
})();
