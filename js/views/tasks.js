'use strict';
/*
 * Wspólne elementy zadań dla widoków „Dziś”, „Kalendarz” i bocznej kolumny:
 * kafelek / wiersz zadania, kolorowe kropki, pole dodawania, okno zadania i okno kategorii.
 * Kolor kategorii to klasa CSS cat-<kolor> (wartości w style.css); zadanie bez kategorii jest szare.
 */
const TaskUI = (() => {
  const esc = U.esc;
  const catClass = id => { const c = Store.category(id); return c ? ` cat-${c.color}` : ''; };
  const tasksWord = n => U.plural(n, 'zadanie', 'zadania', 'zadań');

  /** Zadanie w toku: zaczęło się i jeszcze trwa (zakres przez północ trwa do końca dnia). */
  const inProgress = (t, now) => !!t.endTime && t.time <= now && (t.endTime > t.time ? now < t.endTime : true);

  /** Tylko dziś: „Teraz” = zadania w toku, „Następne” = najbliższe, które się jeszcze nie zaczęło. */
  function marks(date, tasks) {
    const now = U.nowHM();
    const active = date === U.today() ? tasks.filter(t => t.time && !t.done) : [];
    const nowIds = new Set(active.filter(t => inProgress(t, now)).map(t => t.id));
    return { nowIds, nextId: active.find(t => t.time >= now && !nowIds.has(t.id))?.id };
  }

  /** Zadanie na liście; tile = pełny kafelek w kolorze kategorii, inaczej wiersz z kolorowym kółkiem. */
  function row(t, { nextId, nowIds } = {}, tile = false) {
    const isNow = nowIds?.has(t.id), isNext = t.id === nextId;
    return `<li class="task${tile ? ' tile' : ''}${t.done ? ' is-done' : ''}${catClass(t.category)}" data-id="${t.id}">
      <button class="check" data-action="toggle" aria-pressed="${t.done}" aria-label="${t.done ? 'Odznacz' : 'Zrobione'}: ${esc(t.title)}"></button>
      <button class="row-body" data-action="edit">
        <span class="row-text">
          <span class="row-title">${esc(t.title)}</span>
          ${t.time || t.note ? `<span class="row-meta">
            ${t.time ? `<span class="task-time">${U.timeLabel(t)}</span>` : ''}
            ${t.note ? `<span class="row-note">${esc(t.note)}</span>` : ''}</span>` : ''}
        </span>
        ${isNow ? '<span class="badge">Teraz</span>' : isNext ? '<span class="badge">Następne</span>' : ''}
      </button>
    </li>`;
  }

  /** Kropki pod dniem: po jednej na zadanie, w kolorach kategorii (najwyżej 4); szara = wszystko zrobione. */
  function dots(date) {
    const tasks = Store.tasksFor(date);
    const open = tasks.filter(t => !t.done);
    const inner = open.length ? open.slice(0, 4).map(t => `<i class="${catClass(t.category).trim()}"></i>`).join('')
      : tasks.length ? '<i class="done"></i>' : '';
    return `<span class="dots">${inner}</span>`;
  }

  /** Przycisk dnia (pasek tygodnia, kalendarz): klasy stanu i opis dla czytników ekranu. */
  function dayButton(d, sel, base, inner, extra = '') {
    const s = Store.dayStats(d);
    const cls = [base, extra,
      d === sel && 'is-selected', d === U.today() && 'is-today',
      s.total && 'has-tasks', s.total && s.done === s.total && 'all-done',
    ].filter(Boolean).join(' ');
    const label = `${U.weekday(d)}, ${U.dayMonth(d)}${s.total ? ` – ${s.total} ${tasksWord(s.total)}${s.done === s.total ? ', wszystkie zrobione' : ''}` : ''}`;
    return `<button class="${cls}" data-action="pick" data-date="${d}" aria-label="${label}"${d === sel ? ' aria-current="date"' : ''}>${inner}</button>`;
  }

  const WEEKDAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
  /** Siatka miesiąca: pełne tygodnie od poniedziałku; inner(d) = zawartość kafelka dnia. */
  function monthGrid(sel, inner) {
    const first = U.monthStart(sel), next = U.addMonths(first, 1);
    let cells = WEEKDAYS.map(w => `<span class="mw" aria-hidden="true">${w}</span>`).join('');
    for (let d = U.weekStart(first); d < next || U.weekStart(d) !== d; d = U.addDays(d, 1)) {
      cells += dayButton(d, sel, 'md', inner(d), (d < first || d >= next) && 'is-out');
    }
    return `<div class="month-grid">${cells}</div>`;
  }
  /** Dzień do wybrania po przejściu o n miesięcy: dziś, jeśli to bieżący miesiąc, inaczej pierwszy. */
  function monthTarget(date, n) {
    const first = U.addMonths(date, n);
    return U.monthStart(U.today()) === first ? U.today() : first;
  }

  /* ---------------- dodawanie ---------------- */

  /** Pole szybkiego dodawania (komputer); na telefonie zastępuje je przycisk „+”. */
  const composer = (category = '') => `
    <form class="composer task-composer" data-form="add-task" autocomplete="off">
      <input id="taskInput" name="title" data-draft placeholder="Co chcesz zrobić? Np. 14:30 dentysta" maxlength="200" enterkeyhint="done" aria-label="Nowe zadanie">
      <select id="taskCat" name="category" class="cat-select" aria-label="Kategoria">
        <option value="">Bez kategorii</option>
        ${Store.categories().map(c => `<option value="${c.id}"${c.id === category ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
      <input id="taskTime" name="time" type="time" data-draft class="time-input" aria-label="Godzina (opcjonalnie)">
      <button class="btn primary" type="submit">Dodaj</button>
    </form>`;

  /** Dodaje zadanie z pola; zwraca je albo null, gdy nie ma nazwy. */
  function submitComposer(form, date) {
    const fd = new FormData(form);
    let { title, time, endTime } = Parse.task(fd.get('title'));
    // Godzina wybrana w polu obok ma pierwszeństwo; koniec zakresu z tekstu zostaje, jeśli nadal jest po niej.
    const picked = fd.get('time');
    if (picked) { time = picked; if (endTime <= time) endTime = ''; }
    form.reset();
    return title ? Store.addTask({ title, date, time, endTime, category: fd.get('category') }) : null;
  }

  const catChips = selected => `
    <fieldset class="cat-chips"><legend>Kategoria</legend>
      <label><input type="radio" name="category" value=""${selected ? '' : ' checked'}><span>Bez</span></label>
      ${Store.categories().map(c => `<label class="cat-${c.color}"><input type="radio" name="category" value="${c.id}"${c.id === selected ? ' checked' : ''}><span>${esc(c.name)}</span></label>`).join('')}
    </fieldset>`;

  /** Okno zadania. Bez id = nowe zadanie: godziny z nazwy („14:30 dentysta”) rozpoznają się same. */
  function sheet(id, { date = U.today(), category = '', onSaved } = {}) {
    const t = id ? Store.task(id) : { title: '', date, time: '', endTime: '', note: '', category };
    if (!t) return;
    App.sheet({
      title: id ? 'Edytuj zadanie' : 'Nowe zadanie',
      focus: !id,
      html: `
        <label class="field title-field"><span>Nazwa</span>
          <input name="title" value="${esc(t.title)}" maxlength="200" required autocomplete="off" enterkeyhint="done" placeholder="np. 14:30 dentysta"></label>
        ${catChips(Store.category(t.category) ? t.category : '')}
        <label class="field"><span>Dzień</span><input type="date" name="date" value="${t.date}" required></label>
        <div class="field-row">
          <label class="field"><span>Od</span><input type="time" name="time" value="${t.time}"></label>
          <label class="field"><span>Do <small class="muted">(opcjonalnie)</small></span><input type="time" name="endTime" value="${t.endTime}"></label>
        </div>
        <label class="field"><span>Notatka</span>
          <textarea name="note" rows="3" maxlength="1000" placeholder="Szczegóły, adres, numer telefonu…">${esc(t.note)}</textarea></label>
        <div class="sheet-actions">
          ${id ? '<button type="button" class="btn danger-ghost" data-sheet="delete">Usuń</button>' : ''}
          <span class="spacer"></span>
          <button type="button" class="btn ghost" data-sheet="close">Anuluj</button>
          <button class="btn primary">${id ? 'Zapisz' : 'Dodaj'}</button>
        </div>`,
      onSubmit(fd, form) {
        let title = fd.get('title').trim(), time = fd.get('time'), endTime = fd.get('endTime');
        const newDate = fd.get('date');
        if (!id) { // godziny z pól mają pierwszeństwo przed wpisanymi w nazwie
          const p = Parse.task(title);
          title = p.title;
          time ||= p.time;
          if (!endTime && (time === p.time || p.endTime > time)) endTime = p.endTime;
        }
        if (endTime && !time) {
          form.elements.time.setCustomValidity('Podaj też godzinę rozpoczęcia.');
          form.addEventListener('input', () => form.elements.time.setCustomValidity(''), { once: true });
          form.reportValidity();
          return false;
        }
        if (!title || !U.isISO(newDate)) return false;
        if (endTime === time) endTime = '';
        const data = { title, date: newDate, time, endTime, note: fd.get('note').trim(), category: fd.get('category') };
        const saved = id ? Store.updateTask(id, data) : Store.addTask(data);
        onSaved?.(id ? Store.task(id) : saved);
        if (newDate !== t.date || (!id && newDate !== date)) App.toast(`${id ? 'Przeniesiono' : 'Dodano'} na ${U.dayMonth(newDate)}`);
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

  /* ---------------- kategorie ---------------- */

  let rowNo = 0; // osobna grupa kolorów dla każdego wiersza
  function categoryRow(c) {
    const group = `color-${rowNo++}`;
    return `<div class="cat-row" data-id="${esc(c.id)}">
      <div class="field-row">
        <input class="meal-input" value="${esc(c.name)}" maxlength="30" placeholder="Nazwa kategorii" aria-label="Nazwa kategorii">
        <button type="button" class="row-del" data-sheet="remove" aria-label="Usuń kategorię ${esc(c.name)}">✕</button>
      </div>
      <div class="cat-colors" role="radiogroup" aria-label="Kolor">
        ${Store.CATEGORY_COLORS.map(x => `<label class="cat-${x.id}" title="${x.name}"><input type="radio" name="${group}" value="${x.id}"${x.id === c.color ? ' checked' : ''} aria-label="${x.name}"><span></span></label>`).join('')}
      </div>
    </div>`;
  }

  function categoriesSheet() {
    App.sheet({
      title: 'Kategorie',
      html: `
        <div id="catRows">${Store.categories().map(categoryRow).join('')}</div>
        <button type="button" class="btn ghost wide" data-sheet="add">+ Dodaj kategorię</button>
        <p class="muted small">Po usunięciu kategorii jej zadania zostają, tylko bez koloru.</p>
        <div class="sheet-actions sticky"><span class="spacer"></span>
          <button type="button" class="btn ghost" data-sheet="close">Anuluj</button>
          <button class="btn primary">Zapisz</button></div>`,
      onAction(action, btn) {
        const box = document.getElementById('catRows');
        if (action === 'remove') btn.closest('.cat-row').remove();
        if (action === 'add') {
          const used = [...box.querySelectorAll('.cat-colors input:checked')].map(i => i.value);
          const color = (Store.CATEGORY_COLORS.find(c => !used.includes(c.id)) || Store.CATEGORY_COLORS[0]).id;
          box.insertAdjacentHTML('beforeend', categoryRow({ id: '', name: '', color }));
          box.lastElementChild.querySelector('input').focus();
        }
      },
      onSubmit() {
        const list = [...document.querySelectorAll('#catRows .cat-row')].map(r => ({
          id: r.dataset.id, name: r.querySelector('input').value.trim(), color: r.querySelector('.cat-colors input:checked').value,
        })).filter(c => c.name);
        const snap = Store.snapshot();
        Store.saveCategories(list);
        App.toast('Zapisano kategorie', { undo: snap });
      },
    });
  }

  return { tasksWord, catClass, inProgress, marks, row, dots, dayButton, monthGrid, monthTarget, composer, submitComposer, sheet, categoriesSheet };
})();
