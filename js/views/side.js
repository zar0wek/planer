'use strict';
/*
 * Boczne kolumny na komputerze: mały kalendarz pod menu (lewa) oraz wybrana lista i nadchodzące dni (prawa).
 * Rysuje je App tylko wtedy, gdy okno jest dość szerokie. Kontrakt jak w widokach: action, submit, change.
 */
const SideView = (() => {
  const esc = U.esc;
  const KEY = 'planer.lista-obok'; // którą listę pokazywać — ustawienie tego urządzenia
  const MAX_ITEMS = 12, MAX_TASKS = 12, DAYS_AHEAD = 30;

  /** Mały kalendarz; `date` = dzień otwarty w widoku. */
  const month = date => `
    <div class="mini">
      <div class="mini-head"><strong>${U.monthTitle(date)}</strong>
        <button class="icon-btn" data-action="mini-month" data-date="${TaskUI.monthTarget(date, -1)}" aria-label="Poprzedni miesiąc">‹</button>
        <button class="icon-btn" data-action="mini-month" data-date="${TaskUI.monthTarget(date, 1)}" aria-label="Następny miesiąc">›</button></div>
      ${TaskUI.monthGrid(date, d => `<span class="md-num">${U.dayNum(d)}</span>${TaskUI.dots(d)}`)}
    </div>`;

  // Plan wyjazdu ma własny układ dni, więc nie pasuje do krótkiej listy.
  const choices = () => Store.lists().filter(l => l.kind !== 'trip');
  const current = () => { const all = choices(); return all.find(l => l.id === localStorage.getItem(KEY)) || all[0]; };

  function listCard() {
    const l = current();
    if (!l) return '';
    const open = l.items.filter(i => !i.done);
    const all = choices();
    return `<section class="side-card">
      <div class="side-head">
        ${all.length > 1 ? `<select class="side-select" id="sideList" data-change="list" aria-label="Lista obok">${all.map(x => `<option value="${x.id}"${x.id === l.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : `<h2>${esc(l.name)}</h2>`}
        <a class="link" href="#/listy/${encodeURIComponent(l.id)}">Otwórz ›</a>
      </div>
      <ul class="side-list">${open.slice(0, MAX_ITEMS).map(i => `<li data-id="${i.id}">
        <button class="check square" data-action="toggle-item" aria-label="Odhacz: ${esc(i.name)}"></button>
        <span class="row-title">${esc(i.name)}</span>${i.qty ? `<span class="qty">${esc(i.qty)}</span>` : ''}</li>`).join('')}</ul>
      ${open.length ? '' : '<p class="muted small">Nic nie czeka na tej liście.</p>'}
      ${open.length > MAX_ITEMS ? `<p class="muted small">i jeszcze ${open.length - MAX_ITEMS}</p>` : ''}
      <form class="meal-add" data-form="add-item" autocomplete="off">
        <input id="sideItem" name="name" data-draft maxlength="120" placeholder="Dodaj do listy…" aria-label="Dodaj do listy ${esc(l.name)}"></form>
    </section>`;
  }

  function upcoming() {
    let left = MAX_TASKS;
    const days = [];
    for (let i = 1; i <= DAYS_AHEAD && left > 0; i++) {
      const d = U.addDays(U.today(), i);
      const tasks = Store.tasksFor(d).filter(t => !t.done).slice(0, left);
      if (!tasks.length) continue;
      left -= tasks.length;
      days.push(`<div class="side-day">
        <a class="side-date" href="#/dzien/${d}">${i === 1 ? 'Jutro' : U.cap(U.weekday(d))}, ${U.dayMonth(d)}</a>
        <ul class="rows">${tasks.map(t => TaskUI.row(t)).join('')}</ul></div>`);
    }
    return `<section class="side-card"><div class="side-head"><h2>Nadchodzące dni</h2></div>
      ${days.join('') || `<p class="muted small">Najbliższe ${DAYS_AHEAD} dni są wolne.</p>`}</section>`;
  }

  function action(name, el) {
    const id = el.closest('[data-id]')?.dataset.id;
    const base = App.route() === 'kalendarz' ? '#/kalendarz' : '#/dzien';
    switch (name) {
      case 'pick': case 'mini-month': App.navigate(el.dataset.date === U.today() ? base : `${base}/${el.dataset.date}`); break;
      case 'toggle-item': Store.toggleItem(current().id, id); break;
      case 'toggle': Store.toggleTask(id); break;
      case 'edit': TaskUI.sheet(id); break;
    }
  }

  return {
    month, action,
    aside: () => listCard() + upcoming(),
    submit(name, form) {
      if (name !== 'add-item') return;
      const text = form.elements.namedItem('name').value;
      form.reset();
      Store.addItem(current().id, text);
    },
    change(name, el) { if (name === 'list') { localStorage.setItem(KEY, el.value); App.refresh(); } },
  };
})();
