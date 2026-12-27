'use strict';
/*
 * Widok „Dziś” (i każdy inny dzień): pasek tygodnia, karta „Najbliższe” z osią czasu,
 * filtry kategorii oraz kafelki zadań z godziną (harmonogram) i bez godziny.
 */
const DayView = (() => {
  const esc = U.esc;
  let date = U.today();
  let filter = ''; // id kategorii; '' = wszystkie

  const go = d => App.navigate(d === U.today() ? '#/dzien' : `#/dzien/${d}`, { replace: true });

  function weekStrip() {
    const start = U.weekStart(date);
    return `<div class="week">${Array.from({ length: 7 }, (_, i) => {
      const d = U.addDays(start, i);
      return TaskUI.dayButton(d, date, 'wd', `<span class="wd-num">${U.dayNum(d)}</span><span class="wd-name">${U.weekdayShort(d)}</span>${TaskUI.dots(d)}`);
    }).join('')}</div>`;
  }

  const minutes = hm => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));

  /** Karta „Najbliższe”: do trzech kolejnych zadań z godziną i oś czasu od teraz. */
  function hero(tasks) {
    const nowHM = U.nowHM(), now = minutes(nowHM);
    const next = tasks.filter(t => t.time && !t.done && (t.time >= nowHM || TaskUI.inProgress(t, nowHM)));
    if (!next.length) return '';
    const spans = next.map(t => {
      const a = minutes(t.time);
      let b = t.endTime ? minutes(t.endTime) : a + 30;
      if (b <= a) b += 1440; // przez północ
      return { t, a: Math.max(a, now), b };
    });
    // Oś obejmuje pierwsze zadania: od 3 do 12 godzin.
    const len = Math.min(Math.max(...spans.slice(0, 4).map(s => s.b - now), 180), 720);
    const pos = m => Math.min(100, ((m - now) / len) * 100);
    const step = Math.ceil(len / 60 / 3) * 60;
    const ticks = [];
    for (let m = Math.ceil((now + step * 0.6) / 60) * 60; m <= now + len * 0.92; m += step) ticks.push(m);
    return `
      <section class="block">
        <h2 class="block-title">Najbliższe <span class="count">${next.length}</span></h2>
        <div class="hero">
          <div class="hero-list">
            ${next.slice(0, 3).map(t => `<button class="hero-item${TaskUI.catClass(t.category)}" data-action="edit" data-id="${t.id}">
              <span class="hero-name">${esc(t.title)}</span><span class="hero-time">${U.timeLabel(t)}</span></button>`).join('')}
            ${next.length > 3 ? `<span class="hero-more">+ ${next.length - 3} ${U.plural(next.length - 3, 'kolejne', 'kolejne', 'kolejnych')}</span>` : ''}
          </div>
          <div class="hero-axis" aria-hidden="true">
            <span class="hero-now">Teraz</span>
            ${ticks.map(m => `<span class="hero-tick" style="left:${pos(m).toFixed(1)}%"><b>${Math.floor(m / 60) % 24}:00</b></span>`).join('')}
            ${spans.slice(0, 4).filter(s => s.a < now + len).map((s, i) => `<span class="hero-bar${TaskUI.catClass(s.t.category)}"
              style="left:${pos(s.a).toFixed(1)}%;width:${Math.max(3, pos(s.b) - pos(s.a)).toFixed(1)}%;top:${34 + i * 16}px"></span>`).join('')}
          </div>
        </div>
      </section>`;
  }

  const filters = () => `
    <div class="filters" role="group" aria-label="Kategorie">
      <button class="filter" data-action="filter" data-cat="" aria-pressed="${!filter}">Wszystkie</button>
      ${Store.categories().map(c => `<button class="filter cat-${c.color}" data-action="filter" data-cat="${c.id}" aria-pressed="${filter === c.id}">${esc(c.name)}</button>`).join('')}
      <button class="filter" data-action="categories" aria-label="Edytuj kategorie">✎</button>
    </div>`;

  const block = (title, tasks, marks) => (tasks.length ? `
    <section class="block">
      <h2 class="block-title">${title} <span class="count">${tasks.length}</span></h2>
      <ul class="tiles">${tasks.map(t => TaskUI.row(t, marks, true)).join('')}</ul>
    </section>` : '');

  function render(args) {
    const today = U.today();
    date = U.isISO(args[0]) ? args[0] : today;
    if (filter && !Store.category(filter)) filter = '';

    const tasks = Store.tasksFor(date);
    const shown = filter ? tasks.filter(t => t.category === filter) : tasks;
    const timed = shown.filter(t => t.time), untimed = shown.filter(t => !t.time);
    const doneCount = tasks.filter(t => t.done).length;
    const open = tasks.length - doneCount;
    const marks = TaskUI.marks(date, tasks);
    const overdue = date === today ? Store.overdue(today) : [];
    const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

    return `
      <header class="view-head">
        <div class="view-titles">
          <h1 class="view-title day-rel">${U.cap(U.relDay(date))}</h1>
          <p class="view-sub">${U.dayMonth(date)} • ${U.weekday(date)}</p>
        </div>
        ${date !== today ? '<button class="chip" data-action="today">↺ Wróć do dziś</button>' : ''}
        <button class="icon-btn round" data-action="shift" data-days="-1" aria-label="Poprzedni dzień">‹</button>
        <button class="icon-btn round" data-action="shift" data-days="1" aria-label="Następny dzień">›</button>
      </header>
      ${weekStrip()}

      ${overdue.length ? `
        <div class="banner">
          <div class="banner-text">
            <strong>${overdue.length} ${U.plural(overdue.length, 'zaległe zadanie', 'zaległe zadania', 'zaległych zadań')}</strong>
            <span>${overdue.slice(0, 3).map(t => esc(t.title)).join(', ')}${overdue.length > 3 ? '…' : ''}</span>
          </div>
          <button class="btn small" data-action="pull-overdue">Przenieś na dziś</button>
        </div>` : ''}

      ${date === today ? hero(tasks) : ''}
      ${TaskUI.composer(filter)}

      ${tasks.length ? `
        ${filters()}
        <div class="progress" aria-label="Postęp dnia">
          <div class="bar"><span style="width:${pct}%"></span></div>
          <div class="progress-label">${doneCount} z ${tasks.length} zrobione</div>
        </div>
        ${shown.length ? `<div class="task-cols">
          ${block('Harmonogram', timed, marks)}
          ${block(timed.length ? 'Bez godziny' : 'Zadania', untimed, marks)}
        </div>` : '<p class="muted center filter-empty">Tego dnia nie ma zadań w tej kategorii.</p>'}` : `
        <div class="empty">
          <div class="empty-icon" aria-hidden="true">☀️</div>
          <p><strong>Nic zaplanowanego.</strong></p>
          <p class="muted">Dodaj np. „14:30 dentysta” albo „8-16 praca” — godziny ustawią się same.</p>
        </div>`}

      ${open && date <= today ? `
        <button class="btn ghost wide" data-action="carry">Przenieś niezrobione (${open}) na ${date === today ? 'jutro' : 'kolejny dzień'}</button>` : ''}
    `;
  }

  // Nowe zadanie nie może zniknąć za filtrem innej kategorii.
  const reveal = t => { if (t && filter && t.category !== filter) { filter = ''; go(date); } };

  function action(name, el) {
    const id = el.closest('[data-id]')?.dataset.id;
    switch (name) {
      case 'shift': go(U.addDays(date, Number(el.dataset.days))); break;
      case 'pick': go(el.dataset.date); break;
      case 'today': go(U.today()); break;
      case 'filter': filter = el.dataset.cat; go(date); break;
      case 'categories': TaskUI.categoriesSheet(); break;
      case 'toggle': Store.toggleTask(id); break;
      case 'edit': TaskUI.sheet(id); break;
      case 'pull-overdue': {
        const ids = Store.overdue(date).map(t => t.id);
        const snap = Store.snapshot();
        Store.moveTasks(ids, date);
        App.toast(`Przeniesiono ${ids.length} ${TaskUI.tasksWord(ids.length)} na dziś`, { undo: snap });
        break;
      }
      case 'carry': {
        const ids = Store.tasksFor(date).filter(t => !t.done).map(t => t.id);
        const target = U.addDays(date, 1);
        const snap = Store.snapshot();
        Store.moveTasks(ids, target);
        App.toast(`Przeniesiono ${ids.length} ${TaskUI.tasksWord(ids.length)} na ${U.dayMonth(target)}`, { undo: snap });
        break;
      }
    }
  }

  return {
    render, action,
    date: () => date,
    submit(name, form) { if (name === 'add-task') reveal(TaskUI.submitComposer(form, date)); },
    add: () => TaskUI.sheet(null, { date, category: filter, onSaved: reveal }),
    swipe: dir => go(U.addDays(date, dir === 'left' ? 1 : -1)),
    key(e) {
      if (e.key === 'ArrowLeft') go(U.addDays(date, -1));
      else if (e.key === 'ArrowRight') go(U.addDays(date, 1));
      else if (e.key === 't') go(U.today());
    },
  };
})();
