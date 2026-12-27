'use strict';
/*
 * Widok „Kalendarz”: miesiąc i zadania wybranego dnia. Na telefonie pod dniem są kolorowe kropki,
 * na komputerze kafelki są większe i pokazują nazwy zadań, a lista dnia stoi obok.
 */
const CalendarView = (() => {
  const esc = U.esc;
  const TITLES = 4; // tyle nazw mieści się w kafelku na komputerze
  let date = U.today();

  const go = d => App.navigate(d === U.today() ? '#/kalendarz' : `#/kalendarz/${d}`, { replace: true });

  function cell(d) {
    const tasks = Store.tasksFor(d);
    return `<span class="md-num">${U.dayNum(d)}</span>${TaskUI.dots(d)}
      <span class="md-list">${tasks.slice(0, TITLES).map(t => `<span class="md-task${TaskUI.catClass(t.category)}${t.done ? ' is-done' : ''}">${t.time ? `<b>${t.time}</b> ` : ''}${esc(t.title)}</span>`).join('')}
        ${tasks.length > TITLES ? `<span class="md-more">+ ${tasks.length - TITLES}</span>` : ''}</span>`;
  }

  function render(args) {
    date = U.isISO(args[0]) ? args[0] : U.today();
    const tasks = Store.tasksFor(date);
    return `
      <header class="view-head">
        <div class="view-titles"><h1 class="view-title month-title">${U.monthTitle(date)}</h1></div>
        ${date !== U.today() ? '<button class="chip" data-action="today">↺ Dziś</button>' : ''}
        <button class="icon-btn round" data-action="month" data-months="-1" aria-label="Poprzedni miesiąc">‹</button>
        <button class="icon-btn round" data-action="month" data-months="1" aria-label="Następny miesiąc">›</button>
      </header>
      <div class="cal">
        <div class="month">${TaskUI.monthGrid(date, cell)}</div>
        <section class="cal-day">
          <h2 class="block-title">${U.cap(U.weekday(date))}, ${U.dayMonth(date)} ${tasks.length ? `<span class="count">${tasks.length}</span>` : ''}</h2>
          ${TaskUI.composer()}
          ${tasks.length ? `<ul class="rows">${tasks.map(t => TaskUI.row(t, TaskUI.marks(date, tasks))).join('')}</ul>`
            : '<p class="muted cal-empty">Nic zaplanowanego na ten dzień.</p>'}
          <a class="link cal-open" href="#/dzien${date === U.today() ? '' : `/${date}`}">Otwórz ten dzień ›</a>
        </section>
      </div>`;
  }

  function action(name, el) {
    const id = el.closest('[data-id]')?.dataset.id;
    switch (name) {
      case 'pick': go(el.dataset.date); break;
      case 'today': go(U.today()); break;
      case 'month': go(TaskUI.monthTarget(date, Number(el.dataset.months))); break;
      case 'toggle': Store.toggleTask(id); break;
      case 'edit': TaskUI.sheet(id); break;
    }
  }

  return {
    render, action,
    date: () => date,
    submit(name, form) { if (name === 'add-task') TaskUI.submitComposer(form, date); },
    add: () => TaskUI.sheet(null, { date }),
    swipe: dir => go(TaskUI.monthTarget(date, dir === 'left' ? 1 : -1)),
    key(e) {
      if (e.key === 'ArrowLeft') go(U.addDays(date, -1));
      else if (e.key === 'ArrowRight') go(U.addDays(date, 1));
      else if (e.key === 't') go(U.today());
    },
  };
})();
