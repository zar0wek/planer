'use strict';
/*
 * Plan wyjazdu — treść listy rodzaju „trip” (nagłówek, menu i przegląd list rysuje ListsView).
 * Każdy dzień to karta: opcjonalny tytuł (np. miejsce) i punkty planu ułożone według godzin.
 * Punkt bez dnia (day === null) leży w „Pomysłach”; do dnia przenosi się go w edycji.
 */
const TripView = (() => {
  const esc = U.esc;
  const dayDate = (l, d) => (l.start ? U.addDays(l.start, d) : '');
  const dateLabel = iso => `${U.weekdayShort(iso)}, ${U.dayMonth(iso)}`;
  const daysLabel = n => `${n} ${U.plural(n, 'dzień', 'dni', 'dni')}`;

  /** Punkty dnia (albo pomysły, gdy d === null): najpierw z godziną, potem w kolejności dodania. */
  const itemsOf = (l, d) => l.items.filter(i => i.day === d)
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99') || a.addedAt - b.addedAt);

  /** Krótki opis na karcie listy: „3 dni od 26 grudnia”. */
  const summary = l => daysLabel(l.days.length) + (l.start ? ` od ${U.dayMonth(l.start)}` : '');

  function row(i) {
    return `<li class="item${i.done ? ' is-done' : ''}" data-id="${i.id}">
      <button class="check square" data-action="toggle" aria-pressed="${i.done}" aria-label="${i.done ? 'Odznacz' : 'Odhacz'}: ${esc(i.name)}"></button>
      <button class="row-body" data-action="edit-item">
        ${i.time ? `<span class="task-time">${U.timeLabel(i)}</span>` : ''}
        <span class="row-text">
          <span class="row-title">${esc(i.name)}</span>
          ${i.note ? `<span class="row-note">${esc(i.note)}</span>` : ''}
        </span>
      </button>
      <button class="row-del" data-action="delete-item" aria-label="Usuń: ${esc(i.name)}">✕</button>
    </li>`;
  }

  /** Punkty + pole dodawania; d === null → pomysły. */
  function entries(l, d, placeholder, label) {
    const items = itemsOf(l, d);
    return `
      ${items.length ? `<ul class="rows">${items.map(row).join('')}</ul>` : ''}
      <form class="meal-add" data-form="add-trip-item" data-day="${d ?? ''}" autocomplete="off">
        <input id="tripItem-${d ?? 'pomysly'}" name="name" data-draft maxlength="200" enterkeyhint="done"
          placeholder="${placeholder}" aria-label="${label}">
      </form>`;
  }

  function dayCard(l, title, d) {
    const date = dayDate(l, d);
    const isToday = date === U.today();
    return `<section class="meal-day${isToday ? ' is-today' : ''}">
      <div class="meal-head trip-head">
        <label class="meal-day-name" for="tripDay-${d}">Dzień ${d + 1}${date ? `<small>${isToday ? 'Dziś' : dateLabel(date)}</small>` : ''}</label>
        <input id="tripDay-${d}" class="meal-input" data-input="trip-day" data-day="${d}" value="${esc(title)}"
          maxlength="120" autocomplete="off" enterkeyhint="done" placeholder="Miejsce lub temat">
        ${l.days.length > 1 ? `<button class="row-del" data-action="remove-day" data-day="${d}" aria-label="Usuń dzień ${d + 1}">✕</button>` : ''}
      </div>
      ${entries(l, d, 'Dodaj, np. 10:00 muzeum', `Punkt planu na dzień ${d + 1}`)}
    </section>`;
  }

  const body = l => `
    ${l.items.length ? '' : '<p class="week-hint">Wpisz, co robisz danego dnia: atrakcje, dojazd, obiad. Godzina na początku, np. „10:00 muzeum”, ustawi się sama. Rzeczy bez ustalonego dnia dodaj do pomysłów na dole.</p>'}
    <div class="day-cols">${l.days.map((title, d) => dayCard(l, title, d)).join('')}</div>
    <button class="btn ghost wide" data-action="add-day">+ Dodaj dzień</button>
    <section class="meal-day">
      <div class="meal-head"><h2 class="trip-ideas">💡 Pomysły <small>bez ustalonego dnia</small></h2></div>
      ${entries(l, null, 'Dodaj pomysł…', 'Nowy pomysł')}
    </section>`;

  /** Pola widoczne w oknie „Nowa lista” po wybraniu planu wyjazdu. */
  const newFields = () => `
    <div class="field-row trip-fields">
      <label class="field grow"><span>Pierwszy dzień <small class="muted">(opcjonalnie)</small></span><input type="date" name="start"></label>
      <label class="field qty-field"><span>Ile dni</span><input type="number" name="days" value="3" inputmode="numeric"></label>
    </div>`;

  function editSheet(l, i, onDelete) {
    App.sheet({
      title: 'Edytuj punkt planu',
      html: `
        <label class="field"><span>Nazwa</span><input name="name" value="${esc(i.name)}" maxlength="200" required></label>
        <label class="field"><span>Dzień</span><select name="day">
          <option value="">💡 Pomysły (bez dnia)</option>
          ${l.days.map((t, d) => `<option value="${d}"${i.day === d ? ' selected' : ''}>Dzień ${d + 1}${l.start ? ` (${dateLabel(dayDate(l, d))})` : ''}${t.trim() ? ` – ${esc(t)}` : ''}</option>`).join('')}
        </select></label>
        <div class="field-row">
          <label class="field"><span>Od</span><input type="time" name="time" value="${i.time}"></label>
          <label class="field"><span>Do <small class="muted">(opcjonalnie)</small></span><input type="time" name="endTime" value="${i.endTime}"></label>
        </div>
        <label class="field"><span>Notatka</span>
          <textarea name="note" rows="3" maxlength="1000" placeholder="Adres, bilety, numer rezerwacji…">${esc(i.note)}</textarea></label>
        <div class="sheet-actions">
          <button type="button" class="btn danger-ghost" data-sheet="delete">Usuń</button>
          <span class="spacer"></span>
          <button type="button" class="btn ghost" data-sheet="close">Anuluj</button>
          <button class="btn primary">Zapisz</button>
        </div>`,
      onSubmit(fd, form) {
        const name = fd.get('name').trim(), time = fd.get('time'), endTime = fd.get('endTime');
        if (!name) return false;
        if (endTime && !time) {
          form.elements.time.setCustomValidity('Podaj też godzinę rozpoczęcia.');
          form.addEventListener('input', () => form.elements.time.setCustomValidity(''), { once: true });
          form.reportValidity();
          return false;
        }
        Store.updateItem(l.id, i.id, {
          name, time, endTime: endTime === time ? '' : endTime, note: fd.get('note').trim(),
          day: fd.get('day') === '' ? null : Number(fd.get('day')),
        });
      },
      onAction(action) { if (action === 'delete') { App.closeSheet(); onDelete(); } },
    });
  }

  function asText(l) {
    const line = i => `• ${i.time ? `${U.timeLabel(i)} ` : ''}${i.name}${i.note ? ` (${i.note})` : ''}`;
    const parts = [l.name];
    l.days.forEach((title, d) => {
      const head = [`Dzień ${d + 1}`, l.start && dateLabel(dayDate(l, d)), title.trim()].filter(Boolean).join(' · ');
      parts.push('', head, ...itemsOf(l, d).map(line));
    });
    const ideas = itemsOf(l, null);
    if (ideas.length) parts.push('', '💡 Pomysły', ...ideas.map(line));
    return parts.join('\n');
  }

  function submit(l, form) {
    const field = form.elements.namedItem('name');
    const day = form.dataset.day === '' ? null : Number(form.dataset.day);
    const { title, time, endTime } = Parse.task(field.value);
    if (!title) return; // pusto albo sama godzina — zostaw tekst do dokończenia
    form.reset();
    Store.addTripItem(l.id, { name: title, time, endTime, day });
  }

  function removeDay(l, d) {
    const snap = Store.snapshot();
    const moved = Store.removeTripDay(l.id, d);
    App.toast(`Usunięto dzień ${d + 1}${moved ? ' — jego punkty są w pomysłach' : ''}`, { undo: snap });
  }

  return { summary, body, newFields, editSheet, asText, submit, removeDay };
})();
