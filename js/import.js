'use strict';
/* Okno „Importuj kalendarz”: wybór plików → okres → podgląd z odznaczaniem → dodanie zadań. */
const CalendarImport = (() => {
  const esc = U.esc;
  const MAX_TASKS = 3000; // pamięć przeglądarki jest ograniczona
  const $file = document.getElementById('importCalendar');
  const tasksLabel = n => `${n} ${U.plural(n, 'zadanie', 'zadania', 'zadań')}`;

  let files, events, from, to, off, on, rows;

  const monthsAhead = n => {
    const target = U.addMonths(U.today(), n), last = U.addDays(U.addMonths(target, 1), -1);
    const same = `${target.slice(0, 8)}${U.today().slice(8)}`;
    return same < last ? same : last; // 31 stycznia + 1 miesiąc = 28 lutego
  };
  const PRESETS = [[1, 'Miesiąc'], [3, '3 miesiące'], [6, 'Pół roku'], [12, 'Rok']];

  function open() {
    files = []; events = []; off = new Set(); on = new Set();
    from = U.today(); to = monthsAhead(3);
    startSheet();
  }

  function startSheet() {
    App.sheet({
      title: 'Importuj kalendarz',
      html: `
        <p class="sheet-note">Wybierz plik kalendarza (<b>.ics</b>) albo <b>ZIP</b> z Google. Możesz zaznaczyć kilka naraz. Pliki są czytane tylko na tym urządzeniu.</p>
        <h3 class="mini-title">Google</h3>
        <p class="muted small sheet-note">Na komputerze: calendar.google.com → Ustawienia → Import i eksport → Eksportuj.</p>
        <h3 class="mini-title">Apple</h3>
        <p class="muted small sheet-note">Na Macu: Kalendarz → Plik → Eksportuj → Eksportuj… (nie „Archiwum”).</p>
        <h3 class="mini-title">Outlook i inne</h3>
        <p class="muted small sheet-note">Zapisz lub wyeksportuj kalendarz jako plik iCalendar (.ics).</p>
        <div class="sheet-actions"><span class="spacer"></span>
          <button type="button" class="btn ghost" data-sheet="close">Anuluj</button>
          <button type="button" class="btn primary" data-sheet="pick">Wybierz plik</button></div>`,
      onAction(action) { if (action === 'pick') $file.click(); },
    });
  }

  $file.addEventListener('change', async () => {
    const picked = [...$file.files];
    $file.value = '';
    const errors = [];
    for (const f of picked) {
      try {
        const found = (await Ics.read(f)).flatMap(Ics.parse);
        events.push(...found);
        files.push(`${f.name} (${found.length})`);
      } catch (e) {
        errors.push(`${f.name}: ${e.message}`);
      }
    }
    if (errors.length) alert(`Nie udało się wczytać:\n${errors.join('\n')}`);
    if (files.length) previewSheet();
  });

  /** Terminy z okresu, pogrupowane po wydarzeniu, z porównaniem do zadań już zapisanych w Planerze. */
  function collect() {
    const found = Ics.occurrences(events, from, to);
    const tasks = Store.allTasks();
    const bySrc = new Map(tasks.filter(t => t.src).map(t => [t.src, t]));
    const same = t => `${t.date}|${t.time}|${t.endTime}|${t.title.toLowerCase()}`;
    const seen = new Set(tasks.map(same));
    const groups = new Map();
    let have = 0;
    for (const o of found) {
      const old = bySrc.get(o.src);
      if (seen.has(same(o))) { have += 1; continue; } // to samo już jest (także z innego kalendarza)
      seen.add(same(o));
      const id = `${old ? 'zmiana' : 'nowe'}|${o.uid}`;
      if (!groups.has(id)) groups.set(id, { id, changed: !!old, items: [] });
      groups.get(id).items.push(old ? { ...o, id: old.id } : o);
    }
    return { groups: [...groups.values()], have };
  }

  // Nowe są domyślnie zaznaczone; zmienione — nie, bo zadanie mogło być poprawione ręcznie w Planerze.
  const checked = g => (g.changed ? on.has(g.id) : !off.has(g.id));
  const chosen = () => rows.groups.filter(checked).flatMap(g => g.items);

  function describe(g) {
    const [first] = g.items, last = g.items.at(-1);
    const time = first.time ? ` · ${U.timeLabel(first)}` : '';
    const year = first.date.slice(0, 4) === U.today().slice(0, 4) ? '' : ` ${first.date.slice(0, 4)}`;
    if (g.items.length === 1) return `${U.weekdayShort(first.date)}, ${U.dayMonth(first.date)}${year}${time}`;
    return `${g.items.length} ${U.plural(g.items.length, 'termin', 'terminy', 'terminów')}: ${U.dayMonth(first.date)} – ${U.dayMonth(last.date)}${time}`;
  }

  function preview() {
    if (!U.isISO(from) || !U.isISO(to)) { rows = { groups: [], have: 0 }; return '<p class="note">Podaj obie daty.</p>'; }
    if (from > to) { rows = { groups: [], have: 0 }; return '<p class="note">Data „Od” jest późniejsza niż „Do”.</p>'; }
    rows = collect();
    const odd = events.filter(e => e.unsupported).length;
    return `
      ${from < U.today() ? '<p class="muted small sheet-note">Wydarzenia sprzed dziś dodam jako zrobione, żeby nie trafiły do zaległych.</p>' : ''}
      ${odd ? `<p class="note">${odd} ${U.plural(odd, 'wydarzenie ma', 'wydarzenia mają', 'wydarzeń ma')} nietypowe powtarzanie — widać tylko pierwszy termin.</p>` : ''}
      ${rows.have ? `<p class="muted small sheet-note">Pominięte powtórki (już są w Planerze lub w innym pliku): ${rows.have}.</p>` : ''}
      ${rows.groups.length ? `
        <div class="block-head"><span class="sheet-label">Wydarzenia (${rows.groups.length})</span>
          <span><button type="button" class="link" data-sheet="all">Zaznacz wszystko</button> <button type="button" class="link" data-sheet="none">Odznacz</button></span></div>
        <ul class="import-list">${rows.groups.map((g, i) => `
          <li><label><input type="checkbox" data-group="${i}"${checked(g) ? ' checked' : ''}>
            <span class="row-text"><span class="row-title">${esc(g.items[0].title)}</span><small>${g.changed ? '<b>Zmienione</b> · ' : ''}${describe(g)}</small></span></label></li>`).join('')}
        </ul>` : '<p class="muted center sheet-note">W tym okresie nie ma nic nowego do dodania.</p>'}`;
  }

  function previewSheet() {
    App.sheet({
      title: 'Co dodać do Planera?',
      html: `
        <p class="muted small sheet-note">${files.map(esc).join(', ')} · <button type="button" class="link" data-sheet="more">+ Dodaj kolejny plik</button></p>
        <div class="field-row">
          <label class="field"><span>Od</span><input type="date" name="from" value="${from}"></label>
          <label class="field"><span>Do</span><input type="date" name="to" value="${to}"></label>
        </div>
        <div class="import-presets" role="group" aria-label="Okres od dziś">
          ${PRESETS.map(([n, label]) => `<button type="button" class="chip" data-sheet="preset" data-months="${n}">${label}</button>`).join('')}
        </div>
        <div id="importPreview">${preview()}</div>
        <div class="sheet-actions sticky"><span class="spacer"></span>
          <button type="button" class="btn ghost" data-sheet="close">Anuluj</button>
          <button class="btn primary" id="importAdd"></button></div>`,
      onAction(action, btn) {
        if (action === 'more') $file.click();
        if (action === 'preset') {
          from = U.today(); to = monthsAhead(Number(btn.dataset.months));
          form.elements.from.value = from; form.elements.to.value = to;
          refresh();
        }
        if (action === 'all' || action === 'none') {
          for (const g of rows.groups) mark(g, action === 'all');
          refresh();
        }
      },
      onSubmit() {
        const items = chosen();
        if (!items.length || items.length > MAX_TASKS) return false;
        const snap = Store.snapshot();
        Store.importTasks(items);
        App.toast(`Zaimportowano ${tasksLabel(items.length)}`, { undo: snap });
      },
    });
    const form = document.querySelector('#sheet form');
    form.addEventListener('change', e => {
      const { name, value, checked: isOn, dataset } = e.target;
      if (name === 'from') from = value;
      if (name === 'to') to = value;
      if (dataset.group !== undefined) { mark(rows.groups[dataset.group], isOn); button(); } else refresh();
    });
    button();
  }

  function mark(g, isOn) {
    if (g.changed) { if (isOn) on.add(g.id); else on.delete(g.id); } else if (isOn) off.delete(g.id); else off.add(g.id);
  }

  function refresh() {
    document.getElementById('importPreview').innerHTML = preview();
    button();
  }

  function button() {
    const n = chosen().length;
    const $add = document.getElementById('importAdd');
    $add.disabled = !n || n > MAX_TASKS;
    $add.textContent = n > MAX_TASKS ? `Za dużo (${n}) — skróć okres` : n ? `Dodaj ${tasksLabel(n)}` : 'Dodaj';
  }

  return { open };
})();
