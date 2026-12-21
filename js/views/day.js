'use strict';
/*
 * Widok „Dzień”: pasek tygodnia albo cały miesiąc (kropka = są zadania),
 * zadania z godziną (harmonogram) i bez godziny.
 */
const DayView = (() => {
  const esc = U.esc;
  let date = U.today();

  // Tydzień czy cały miesiąc — ustawienie wyglądu, pamiętane na tym urządzeniu (nie jest częścią danych).
  const CAL_KEY = 'planer.kalendarz';
  let monthMode = localStorage.getItem(CAL_KEY) === 'miesiac';

  const go = d => App.navigate(d === U.today() ? '#/dzien' : `#/dzien/${d}`, { replace: true });
  const tasksWord = n => U.plural(n, 'zadanie', 'zadania', 'zadań');

  /** Przycisk dnia (pasek tygodnia i siatka miesiąca): klasy stanu, opis dla czytników ekranu, kropka. */
  function dayButton(d, sel, today, base, inner, extra = '') {
    const s = Store.dayStats(d);
    const cls = [base, extra,
      d === sel && 'is-selected',
      d === today && 'is-today',
      s.total && 'has-tasks',
      s.total && s.done === s.total && 'all-done',
    ].filter(Boolean).join(' ');
    const label = `${U.weekday(d)}, ${U.dayMonth(d)}${s.total ? ` – ${s.total} ${tasksWord(s.total)}${s.done === s.total ? ', wszystkie zrobione' : ''}` : ''}`;
    return `<button class="${cls}" data-action="pick" data-date="${d}" aria-label="${label}"${d === sel ? ' aria-current="date"' : ''}>${inner}</button>`;
  }

  function weekStrip(sel, today) {
    const start = U.weekStart(sel);
    let html = '';
    for (let i = 0; i < 7; i++) {
      const d = U.addDays(start, i);
      html += dayButton(d, sel, today, 'wd',
        `<span class="wd-name">${U.weekdayShort(d)}</span><span class="wd-num">${U.dayNum(d)}</span><span class="wd-dot"></span>`);
    }
    return `<div class="week">${html}</div>`;
  }

  const WEEKDAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];

  /** Cały miesiąc wybranego dnia: pełne tygodnie od poniedziałku, dni sąsiednich miesięcy wyszarzone. */
  function monthGrid(sel, today) {
    const first = U.monthStart(sel);
    const next = U.addMonths(first, 1);
    let cells = WEEKDAYS.map(w => `<span class="mw" aria-hidden="true">${w}</span>`).join('');
    for (let d = U.weekStart(first); d < next || U.weekStart(d) !== d; d = U.addDays(d, 1)) {
      cells += dayButton(d, sel, today, 'md',
        `<span class="md-num">${U.dayNum(d)}</span><span class="md-dot"></span>`, (d < first || d >= next) && 'is-out');
    }
    return `
      <div class="month">
        <div class="month-head">
          <button class="icon-btn" data-action="month" data-months="-1" aria-label="Poprzedni miesiąc">‹</button>
          <h2 class="month-title">${U.monthTitle(first)}</h2>
          <button class="icon-btn" data-action="month" data-months="1" aria-label="Następny miesiąc">›</button>
        </div>
        <div class="month-grid">${cells}</div>
      </div>`;
  }

  /** "08:00" albo "08:00–16:00" */
  const timeLabel = t => (t.endTime ? `${t.time}–${t.endTime}` : t.time);

  /** Zadanie w toku: zaczęło się i jeszcze trwa (zakres przez północ trwa do końca dnia). */
  const inProgress = (t, now) => !!t.endTime && t.time <= now && (t.endTime > t.time ? now < t.endTime : true);

  function taskRow(t, { nextId, nowIds }) {
    const isNext = t.id === nextId;
    const isNow = nowIds.has(t.id);
    return `<li class="task${t.done ? ' is-done' : ''}${isNext || isNow ? ' is-next' : ''}" data-id="${t.id}">
      <button class="check" data-action="toggle" aria-pressed="${t.done}" aria-label="${t.done ? 'Odznacz' : 'Zrobione'}: ${esc(t.title)}"></button>
      <button class="row-body" data-action="edit">
        ${t.time ? `<span class="task-time${t.endTime ? ' is-range' : ''}">${timeLabel(t)}</span>` : ''}
        <span class="row-text">
          <span class="row-title">${esc(t.title)}</span>
          ${t.note ? `<span class="row-note">${esc(t.note)}</span>` : ''}
        </span>
        ${isNow ? '<span class="badge">Teraz</span>' : isNext ? '<span class="badge">Następne</span>' : ''}
      </button>
    </li>`;
  }

  function render(args) {
    const today = U.today();
    date = U.isISO(args[0]) ? args[0] : today;

    const tasks = Store.tasksFor(date);
    const timed = tasks.filter(t => t.time);
    const untimed = tasks.filter(t => !t.time);
    const doneCount = tasks.filter(t => t.done).length;
    const open = tasks.length - doneCount;
    const now = U.nowHM();
    // Tylko dziś: „Teraz” = zadania w toku, „Następne” = najbliższe, które się jeszcze nie zaczęło.
    const active = date === today ? timed.filter(t => !t.done) : [];
    const nowIds = new Set(active.filter(t => inProgress(t, now)).map(t => t.id));
    const marks = { nowIds, nextId: active.find(t => t.time >= now && !nowIds.has(t.id))?.id };
    const overdue = date === today ? Store.overdue(today) : [];
    const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

    return `
      <section class="day-head">
        <div class="day-nav">
          <button class="icon-btn" data-action="shift" data-days="-1" aria-label="Poprzedni dzień">‹</button>
          <div class="day-title">
            <div class="day-kicker">${U.relDay(date)}</div>
            <h1 class="day-date">${U.cap(U.weekday(date))}, ${U.dayMonth(date)}</h1>
          </div>
          <button class="icon-btn" data-action="shift" data-days="1" aria-label="Następny dzień">›</button>
        </div>
        ${monthMode ? monthGrid(date, today) : weekStrip(date, today)}
        <div class="cal-actions">
          ${date !== today ? '<button class="chip" data-action="today">↺ Wróć do dziś</button>' : ''}
          <button class="chip" data-action="cal-toggle" aria-pressed="${monthMode}">${monthMode ? '▴ Zwiń do tygodnia' : '▾ Cały miesiąc'}</button>
        </div>
      </section>

      ${overdue.length ? `
        <div class="banner">
          <div class="banner-text">
            <strong>${overdue.length} ${U.plural(overdue.length, 'zaległe zadanie', 'zaległe zadania', 'zaległych zadań')}</strong>
            <span>${overdue.slice(0, 3).map(t => esc(t.title)).join(', ')}${overdue.length > 3 ? '…' : ''}</span>
          </div>
          <button class="btn small" data-action="pull-overdue">Przenieś na dziś</button>
        </div>` : ''}

      <form class="composer" data-form="add-task" autocomplete="off">
        <input id="taskInput" name="title" data-draft placeholder="Co chcesz zrobić?" maxlength="200" enterkeyhint="done" aria-label="Nowe zadanie">
        <input id="taskTime" name="time" type="time" data-draft class="time-input" aria-label="Godzina (opcjonalnie)">
        <button class="btn primary" type="submit">Dodaj</button>
      </form>

      ${tasks.length ? `
        <div class="progress" aria-label="Postęp dnia">
          <div class="progress-label"><span>${doneCount} z ${tasks.length} zrobione</span><span>${pct}%</span></div>
          <div class="bar"><span style="width:${pct}%"></span></div>
        </div>` : ''}

      ${timed.length ? `
        <section class="block">
          <h2 class="block-title">Harmonogram</h2>
          <ul class="rows">${timed.map(t => taskRow(t, marks)).join('')}</ul>
        </section>` : ''}

      ${untimed.length ? `
        <section class="block">
          <h2 class="block-title">${timed.length ? 'Bez godziny' : 'Zadania'}</h2>
          <ul class="rows">${untimed.map(t => taskRow(t, marks)).join('')}</ul>
        </section>` : ''}

      ${!tasks.length ? `
        <div class="empty">
          <div class="empty-icon" aria-hidden="true">☀️</div>
          <p><strong>Nic zaplanowanego.</strong></p>
          <p class="muted">Wpisz np. „14:30 dentysta” albo „8-16 praca” — godziny ustawią się same.</p>
        </div>` : ''}

      ${open && date <= today ? `
        <button class="btn ghost wide" data-action="carry">Przenieś niezrobione (${open}) na ${date === today ? 'jutro' : 'kolejny dzień'}</button>` : ''}
    `;
  }

  function editTask(id) {
    const t = Store.task(id);
    if (!t) return;
    App.sheet({
      title: 'Edytuj zadanie',
      html: `
        <label class="field"><span>Nazwa</span>
          <input name="title" value="${esc(t.title)}" maxlength="200" required></label>
        <label class="field"><span>Dzień</span><input type="date" name="date" value="${t.date}" required></label>
        <div class="field-row">
          <label class="field"><span>Od</span><input type="time" name="time" value="${t.time}"></label>
          <label class="field"><span>Do <small class="muted">(opcjonalnie)</small></span><input type="time" name="endTime" value="${t.endTime}"></label>
        </div>
        <label class="field"><span>Notatka</span>
          <textarea name="note" rows="3" maxlength="1000" placeholder="Szczegóły, adres, numer telefonu…">${esc(t.note)}</textarea></label>
        <div class="sheet-actions">
          <button type="button" class="btn danger-ghost" data-sheet="delete">Usuń</button>
          <span class="spacer"></span>
          <button type="button" class="btn ghost" data-sheet="close">Anuluj</button>
          <button class="btn primary">Zapisz</button>
        </div>`,
      onSubmit(fd, form) {
        const title = fd.get('title').trim();
        const newDate = fd.get('date');
        const time = fd.get('time');
        let endTime = fd.get('endTime');
        if (!title || !U.isISO(newDate)) return false;
        if (endTime && !time) {
          form.elements.time.setCustomValidity('Podaj też godzinę rozpoczęcia.');
          form.addEventListener('input', () => form.elements.time.setCustomValidity(''), { once: true });
          form.reportValidity();
          return false;
        }
        if (endTime === time) endTime = '';
        Store.updateTask(id, { title, date: newDate, time, endTime, note: fd.get('note').trim() });
        if (newDate !== date) App.toast(`Przeniesiono na ${U.dayMonth(newDate)}`);
      },
      onAction(action) {
        if (action !== 'delete') return;
        const snap = Store.snapshot();
        Store.deleteTask(id);
        App.closeSheet();
        App.toast('Usunięto zadanie', { undo: snap });
      },
    });
  }

  function action(name, el) {
    const id = el.closest('[data-id]')?.dataset.id;
    switch (name) {
      case 'shift': go(U.addDays(date, Number(el.dataset.days))); break;
      case 'pick': go(el.dataset.date); break;
      case 'today': go(U.today()); break;
      case 'cal-toggle':
        monthMode = !monthMode;
        localStorage.setItem(CAL_KEY, monthMode ? 'miesiac' : 'tydzien');
        go(date);
        break;
      case 'month': {
        // Inny miesiąc: wybierz dziś, jeśli to bieżący miesiąc, inaczej jego pierwszy dzień.
        const first = U.addMonths(date, Number(el.dataset.months));
        go(U.monthStart(U.today()) === first ? U.today() : first);
        break;
      }
      case 'toggle': Store.toggleTask(id); break;
      case 'edit': editTask(id); break;
      case 'pull-overdue': {
        const ids = Store.overdue(date).map(t => t.id);
        const snap = Store.snapshot();
        Store.moveTasks(ids, date);
        App.toast(`Przeniesiono ${ids.length} ${tasksWord(ids.length)} na dziś`, { undo: snap });
        break;
      }
      case 'carry': {
        const ids = Store.tasksFor(date).filter(t => !t.done).map(t => t.id);
        const target = U.addDays(date, 1);
        const snap = Store.snapshot();
        Store.moveTasks(ids, target);
        App.toast(`Przeniesiono ${ids.length} ${tasksWord(ids.length)} na ${U.dayMonth(target)}`, { undo: snap });
        break;
      }
    }
  }

  function submit(name, form) {
    if (name !== 'add-task') return;
    const fd = new FormData(form);
    let { title, time, endTime } = Parse.task(fd.get('title'));
    // Godzina wybrana w polu obok ma pierwszeństwo; koniec zakresu z tekstu zostaje, jeśli nadal jest po niej.
    const picked = fd.get('time');
    if (picked) { time = picked; if (endTime <= time) endTime = ''; }
    form.reset();
    if (title) Store.addTask({ title, date, time, endTime });
  }

  return {
    render, action, submit,
    swipe: dir => go(U.addDays(date, dir === 'left' ? 1 : -1)),
    key(e) {
      if (e.key === 'ArrowLeft') go(U.addDays(date, -1));
      else if (e.key === 'ArrowRight') go(U.addDays(date, 1));
      else if (e.key === 't') go(U.today());
    },
  };
})();
