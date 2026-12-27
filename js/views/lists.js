'use strict';
/*
 * Widok „Listy”: przegląd list oraz szczegóły jednej listy.
 * Lista zakupów ma dwa tryby: „Cała lista” (pogrupowana po działach sklepu, #/listy/<id>)
 * i „Plan tygodnia” (#/listy/<id>/tydzien): dni z polem na obiad i składnikami pod spodem.
 * Składniki z planu to zwykłe pozycje tej samej listy z ustawionym dniem — widać je też na całej liście.
 * Lista do pakowania ma kategorie (dokumenty, ubrania…) i wspólny szablon, z którego wypełnia się nową listę.
 * Plan wyjazdu (dni z punktami planu) ma własną treść w views/trip.js; tu są tylko części wspólne.
 */
const ListsView = (() => {
  const esc = U.esc;
  let listId = null;
  let mode = 'all'; // 'all' | 'week'

  // Dni bez dat — ten sam plan można wypełniać co tydzień.
  const DAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
  const DAYS_SHORT = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Niedz'];
  const todayIdx = () => (new Date().getDay() + 6) % 7;

  const isShopping = l => l.kind === 'shopping';
  const isPacking = l => l.kind === 'packing';
  const isTrip = l => l.kind === 'trip';

  // Teksty i ikony zależne od rodzaju listy.
  const KINDS = {
    shopping: {
      icon: '🛒', emptyIcon: '🧺', open: 'do kupienia', done: 'W koszyku', allDone: 'Wszystko kupione',
      placeholder: 'Dodaj produkt, np. mleko 2', category: 'Dział',
      emptyText: 'Wpisz np. „mleko 2” albo „2 kg ziemniaków” — ilość i dział zostaną rozpoznane automatycznie.',
      shareHint: 'Np. do kogoś, kto idzie na zakupy', uncheckHint: 'Użyj listy ponownie (np. stałe zakupy)',
    },
    packing: {
      icon: '🧳', emptyIcon: '🧳', open: 'do spakowania', done: 'Spakowane', allDone: 'Wszystko spakowane',
      placeholder: 'Dodaj rzecz, np. skarpetki 5', category: 'Kategoria',
      emptyText: 'Wstaw rzeczy z szablonu albo wpisz własne powyżej.',
      shareHint: 'Np. do kogoś, z kim jedziesz', uncheckHint: 'Np. żeby spakować się w drogę powrotną',
    },
    trip: {
      icon: '🗺️', open: 'do zrobienia', done: 'Zaliczone', allDone: 'Wszystko zaliczone',
      shareHint: 'Np. do kogoś, z kim jedziesz', uncheckHint: 'Np. żeby użyć planu ponownie',
    },
    checklist: {
      icon: '☑️', emptyIcon: '📝', open: 'do zrobienia', done: 'Zrobione', allDone: 'Wszystko zrobione',
      placeholder: 'Dodaj pozycję…',
      emptyText: 'Dodaj pierwszą pozycję powyżej.',
      shareHint: 'Jako zwykły tekst', uncheckHint: 'Użyj listy ponownie',
    },
  };
  const textsOf = l => KINDS[l.kind];
  const things = n => `${n} ${U.plural(n, 'rzecz', 'rzeczy', 'rzeczy')}`;
  const listHash = (id, m = 'all') => `#/listy/${encodeURIComponent(id)}${m === 'week' ? '/tydzien' : ''}`;

  /* ---------------- przegląd ---------------- */

  function card(l) {
    const open = l.items.filter(i => !i.done).length;
    const done = l.items.length - open;
    const t = textsOf(l);
    let meta;
    if (!l.items.length) meta = 'Pusta lista';
    else if (!open) meta = `${t.allDone} ✓`;
    else meta = `${open} ${t.open}${done ? ` · ${done} ${t.done.toLowerCase()}` : ''}`;
    if (isTrip(l)) meta = l.items.length ? `${TripView.summary(l)} · ${meta}` : TripView.summary(l);
    const pct = l.items.length ? Math.round((done / l.items.length) * 100) : 0;
    return `<li><a class="list-card" href="#/listy/${encodeURIComponent(l.id)}">
      <span class="list-icon" aria-hidden="true">${t.icon}</span>
      <span class="list-info">
        <span class="list-name">${esc(l.name)}</span>
        <span class="list-meta">${meta}</span>
        ${l.items.length ? `<span class="bar thin"><span style="width:${pct}%"></span></span>` : ''}
        ${open ? `<span class="list-preview">${l.items.filter(i => !i.done).slice(0, 5).map(i => `<span>${esc(i.name)}</span>`).join('')}</span>` : ''}
      </span>
      <span class="chev" aria-hidden="true">›</span>
    </a></li>`;
  }

  function overview() {
    const lists = Store.lists();
    return `
      <section class="page-head">
        <h1 class="page-title">Listy</h1>
        <button class="btn primary" data-action="new-list">+ Nowa lista</button>
      </section>
      ${lists.length
        ? `<ul class="cards">${lists.map(card).join('')}</ul>`
        : `<div class="empty"><div class="empty-icon" aria-hidden="true">🛒</div>
            <p><strong>Nie masz jeszcze żadnej listy.</strong></p>
            <p class="muted">Utwórz listę zakupów, listę do pakowania, plan wyjazdu albo zwykłą listę.</p></div>`}
    `;
  }

  /* ---------------- szczegóły listy ---------------- */

  /** showDay: na całej liście pokazuje, na który dzień planu jest pozycja (np. „Pon”). */
  function itemRow(i, showDay = false) {
    return `<li class="item${i.done ? ' is-done' : ''}" data-id="${i.id}">
      <button class="check square" data-action="toggle" aria-pressed="${i.done}" aria-label="${i.done ? 'Odznacz' : 'Odhacz'}: ${esc(i.name)}"></button>
      <button class="row-body" data-action="edit-item">
        <span class="row-text"><span class="row-title">${esc(i.name)}</span></span>
        ${showDay && i.day !== null ? `<span class="day-tag" title="${DAYS[i.day]}">${DAYS_SHORT[i.day]}</span>` : ''}
        ${i.qty ? `<span class="qty">${esc(i.qty)}</span>` : ''}
      </button>
      <button class="row-del" data-action="delete-item" aria-label="Usuń: ${esc(i.name)}">✕</button>
    </li>`;
  }

  function openGroups(l) {
    const open = l.items.filter(i => !i.done);
    if (!open.length) return '';
    const categories = Parse.categoriesFor(l.kind);
    if (!categories) return `<section class="block"><ul class="rows">${open.map(i => itemRow(i)).join('')}</ul></section>`;
    return categories.map(c => {
      const items = open.filter(i => (i.category || 'inne') === c.id);
      if (!items.length) return '';
      return `<section class="block">
        <h2 class="block-title"><span aria-hidden="true">${c.icon}</span> ${c.name} <span class="count">${items.length}</span></h2>
        <ul class="rows">${items.map(i => itemRow(i, true)).join('')}</ul>
      </section>`;
    }).join('');
  }

  const modeTabs = () => `
    <div class="view-tabs">
      <button data-action="mode" data-mode="all" aria-pressed="${mode === 'all'}">Cała lista</button>
      <button data-action="mode" data-mode="week" aria-pressed="${mode === 'week'}">Plan tygodnia</button>
    </div>`;

  function detail(l) {
    const shopping = isShopping(l);
    const suggestions = shopping ? Store.suggestions(l.id) : [];
    return `
      <section class="page-head">
        <a class="icon-btn back" href="#/listy" aria-label="Wróć do list">‹</a>
        <h1 class="page-title">${esc(l.name)}</h1>
        <button class="icon-btn" data-action="list-menu" aria-label="Opcje listy">⋯</button>
      </section>
      ${shopping ? modeTabs() : ''}
      ${suggestions.length ? `<datalist id="itemSuggest">${suggestions.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : ''}
      ${isTrip(l) ? TripView.body(l) : mode === 'week' ? weekPlan(l, suggestions.length > 0) : fullList(l, suggestions.length > 0)}
    `;
  }

  /** Plan tygodnia: każdy dzień = pole na obiad + jego składniki (pozycje listy z ustawionym dniem). */
  function weekPlan(l, hasSuggestions) {
    const today = todayIdx();
    const blank = !l.meals.some(m => m.trim()) && !l.items.some(i => i.day !== null);
    const mealNames = Store.mealSuggestions();
    return `
      ${blank ? '<p class="week-hint">Wpisz, co gotujesz w danym dniu, a pod spodem — czego do tego potrzeba. Składniki trafią też na całą listę zakupów, a Planer zapamięta je dla tego dania: następnym razem dodadzą się same.</p>' : ''}
      ${mealNames.length ? `<datalist id="mealSuggest">${mealNames.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : ''}
      <div class="day-cols">${DAYS.map((name, d) => {
        const items = l.items.filter(i => i.day === d);
        return `<section class="meal-day${d === today ? ' is-today' : ''}">
          <form class="meal-head" data-form="meal" data-day="${d}" autocomplete="off">
            <label class="meal-day-name" for="meal-${d}">${name}${d === today ? '<small>Dziś</small>' : ''}</label>
            <input id="meal-${d}" class="meal-input" data-input="meal" data-change="meal" data-day="${d}" value="${esc(l.meals[d])}"
              ${mealNames.length ? 'list="mealSuggest"' : ''}
              maxlength="120" placeholder="Co na obiad?" enterkeyhint="next">
          </form>
          ${items.length ? `<ul class="rows">${items.map(i => itemRow(i)).join('')}</ul>` : ''}
          <form class="meal-add" data-form="add-day-item" data-day="${d}" autocomplete="off">
            <input id="dayItem-${d}" name="name" data-draft ${hasSuggestions ? 'list="itemSuggest"' : ''} maxlength="120"
              enterkeyhint="done" placeholder="Dodaj składnik…" aria-label="Składnik na: ${name}">
          </form>
        </section>`;
      }).join('')}</div>
    `;
  }

  function fullList(l, hasSuggestions) {
    const done = l.items.filter(i => i.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    const open = l.items.length - done.length;
    const t = textsOf(l);
    const inTemplate = Store.packingTemplate().length;
    return `
      <form class="composer" data-form="add-item" autocomplete="off">
        <input id="itemInput" name="name" data-draft ${hasSuggestions ? 'list="itemSuggest"' : ''} maxlength="120" enterkeyhint="done"
          placeholder="${t.placeholder}" aria-label="Nowa pozycja">
        <button class="btn primary" type="submit">Dodaj</button>
      </form>

      <div class="cols">${openGroups(l)}</div>

      ${!l.items.length ? `
        <div class="empty">
          <div class="empty-icon" aria-hidden="true">${t.emptyIcon}</div>
          <p><strong>Lista jest pusta.</strong></p>
          <p class="muted">${t.emptyText}</p>
          ${isPacking(l) && inTemplate ? `<button class="btn primary" data-action="fill-template">Wstaw szablon (${things(inTemplate)})</button>` : ''}
        </div>` : ''}

      ${l.items.length && !open ? `<p class="all-done-note">${t.allDone} 🎉</p>` : ''}

      ${done.length ? `
        <section class="block done-block">
          <div class="block-head">
            <h2 class="block-title">${t.done} <span class="count">${done.length}</span></h2>
            ${isPacking(l) // spakowanych rzeczy nie usuwamy — przydadzą się przy powrocie
              ? '<button class="link" data-action="uncheck-all">Odznacz wszystko</button>'
              : '<button class="link" data-action="clear-done">Wyczyść</button>'}
          </div>
          <ul class="rows">${done.map(i => itemRow(i, true)).join('')}</ul>
        </section>` : ''}
    `;
  }

  function render(args) {
    const l = args[0] ? Store.list(args[0]) : null;
    listId = l ? l.id : null;
    // Adres bez pokrycia w danych (usunięta lista, plan tygodnia zwykłej listy) → popraw adres
    // bez dodatkowego przerysowania.
    if (!l) {
      if (args[0]) history.replaceState(null, '', '#/listy');
      return overview();
    }
    mode = args[1] === 'tydzien' && isShopping(l) ? 'week' : 'all';
    if (args[1] && mode === 'all') history.replaceState(null, '', listHash(l.id));
    return detail(l);
  }

  /* ---------------- arkusze (okna) ---------------- */

  function newListSheet() {
    App.sheet({
      title: 'Nowa lista',
      html: `
        <label class="field"><span>Nazwa</span>
          <input name="name" maxlength="60" placeholder="np. Biedronka, Weekend w górach" required></label>
        <fieldset class="seg stack">
          <legend>Rodzaj</legend>
          <label><input type="radio" name="kind" value="shopping" checked><span>🛒 Zakupy<small>z działami sklepu</small></span></label>
          <label><input type="radio" name="kind" value="packing"><span>🧳 Pakowanie<small>od razu wypełniona rzeczami z szablonu</small></span></label>
          <label><input type="radio" name="kind" value="trip"><span>🗺️ Plan wyjazdu<small>atrakcje i plan podzielone na dni</small></span></label>
          <label><input type="radio" name="kind" value="checklist"><span>☑️ Zwykła lista<small>np. prezenty, sprawy do załatwienia</small></span></label>
        </fieldset>
        ${TripView.newFields()}
        <div class="sheet-actions"><span class="spacer"></span>
          <button type="button" class="btn ghost" data-sheet="close">Anuluj</button>
          <button class="btn primary">Utwórz</button></div>`,
      onSubmit(fd) {
        const name = fd.get('name').trim();
        if (!name) return false;
        const l = Store.addList(name, fd.get('kind'), { start: fd.get('start'), days: fd.get('days') });
        App.navigate(`#/listy/${encodeURIComponent(l.id)}`);
        if (isPacking(l)) fillFromTemplate(l.id);
      },
    });
  }

  function editItemSheet(itemId) {
    const l = Store.list(listId);
    const i = l?.items.find(x => x.id === itemId);
    if (!i) return;
    if (isTrip(l)) { TripView.editSheet(l, i, () => deleteItem(l.id, i.id)); return; }
    const categories = Parse.categoriesFor(l.kind);
    App.sheet({
      title: 'Edytuj pozycję',
      html: `
        <div class="field-row">
          <label class="field grow"><span>Nazwa</span><input name="name" value="${esc(i.name)}" maxlength="120" required></label>
          <label class="field qty-field"><span>Ilość</span><input name="qty" value="${esc(i.qty)}" maxlength="20" placeholder="np. 2 kg"></label>
        </div>
        ${categories ? `<label class="field"><span>${textsOf(l).category}</span><select name="category">
          ${categories.map(c => `<option value="${c.id}"${(i.category || 'inne') === c.id ? ' selected' : ''}>${c.icon} ${c.name}</option>`).join('')}
        </select></label>` : ''}
        ${isShopping(l) ? `<label class="field"><span>Dzień w planie tygodnia</span><select name="day">
          <option value="">— bez dnia —</option>
          ${DAYS.map((n, d) => `<option value="${d}"${i.day === d ? ' selected' : ''}>${n}${l.meals[d].trim() ? ` – ${esc(l.meals[d])}` : ''}</option>`).join('')}
        </select></label>` : ''}
        <div class="sheet-actions">
          <button type="button" class="btn danger-ghost" data-sheet="delete">Usuń</button>
          <span class="spacer"></span>
          <button type="button" class="btn ghost" data-sheet="close">Anuluj</button>
          <button class="btn primary">Zapisz</button>
        </div>`,
      onSubmit(fd) {
        const name = fd.get('name').trim();
        if (!name) return false;
        const patch = { name: U.cap(name), qty: fd.get('qty').trim() };
        if (categories) patch.category = fd.get('category');
        if (isShopping(l)) patch.day = fd.get('day') === '' ? null : Number(fd.get('day'));
        Store.updateItem(l.id, i.id, patch);
      },
      onAction(action) {
        if (action !== 'delete') return;
        App.closeSheet();
        deleteItem(l.id, i.id);
      },
    });
  }

  function deleteItem(id, itemId) {
    const i = Store.list(id)?.items.find(x => x.id === itemId);
    if (!i) return;
    const snap = Store.snapshot();
    Store.deleteItem(id, itemId);
    App.toast(`Usunięto „${i.name}”`, { undo: snap });
  }

  function listAsText(l) {
    if (isTrip(l)) return TripView.asText(l);
    const open = l.items.filter(i => !i.done);
    const line = i => `• ${i.name}${i.qty ? ` (${i.qty})` : ''}`;
    const categories = Parse.categoriesFor(l.kind);
    if (!categories) return [l.name, '', ...open.map(line)].join('\n');
    const parts = [l.name];
    for (const c of categories) {
      const items = open.filter(i => (i.category || 'inne') === c.id);
      if (items.length) parts.push('', `${c.icon} ${c.name}`, ...items.map(line));
    }
    return parts.join('\n');
  }

  async function shareList(l) {
    const text = listAsText(l);
    try {
      if (navigator.share) { await navigator.share({ title: l.name, text }); return; }
      await navigator.clipboard.writeText(text);
      App.toast('Skopiowano listę do schowka');
    } catch (e) {
      if (e.name !== 'AbortError') App.toast('Nie udało się udostępnić listy');
    }
  }

  function listMenuSheet() {
    const l = Store.list(listId);
    if (!l) return;
    App.sheet({
      title: 'Opcje listy',
      html: `
        <div class="field-row align-end">
          <label class="field grow"><span>Nazwa listy</span><input name="name" value="${esc(l.name)}" maxlength="60" required></label>
          <button class="btn primary">Zapisz</button>
        </div>
        ${isTrip(l) ? `<label class="field"><span>Pierwszy dzień wyjazdu</span><input type="date" name="start" value="${l.start}"></label>` : ''}
        <div class="menu-list">
          <button type="button" class="menu-item" data-sheet="share">📤 Wyślij / skopiuj listę<small>${textsOf(l).shareHint}</small></button>
          <button type="button" class="menu-item" data-sheet="uncheck">↺ Odznacz wszystko<small>${textsOf(l).uncheckHint}</small></button>
          ${isPacking(l) ? `<button type="button" class="menu-item" data-sheet="fill-template">🧳 Dodaj brakujące rzeczy z szablonu<small>To, co już jest na liście, zostaje bez zmian</small></button>
          ${l.items.length ? '<button type="button" class="menu-item" data-sheet="save-template">📌 Zapisz tę listę jako szablon<small>Następne listy zaczną się od tych rzeczy</small></button>' : ''}
          <button type="button" class="menu-item" data-sheet="edit-template">✏️ Edytuj szablon (${Store.packingTemplate().length})<small>Rzeczy, które zabierasz zawsze</small></button>` : ''}
          ${isShopping(l) ? `<button type="button" class="menu-item" data-sheet="recipes">🍝 Zapamiętane dania (${Store.recipes().length})<small>Składniki, które dodają się same po wpisaniu dania</small></button>` : ''}
          ${isShopping(l) ? '<button type="button" class="menu-item" data-sheet="clear-week">🍽 Wyczyść plan tygodnia<small>Usuwa wpisy dni; składniki zostają na liście</small></button>' : ''}
          <button type="button" class="menu-item danger" data-sheet="delete">🗑 Usuń listę</button>
        </div>`,
      onSubmit(fd) {
        Store.renameList(l.id, fd.get('name'));
        if (isTrip(l)) Store.setTripStart(l.id, fd.get('start'));
      },
      onAction(action) {
        if (action === 'share') { App.closeSheet(); shareList(l); }
        if (action === 'uncheck') { App.closeSheet(); uncheckAll(l.id); }
        if (action === 'fill-template') { App.closeSheet(); fillFromTemplate(l.id); }
        if (action === 'edit-template') templateSheet();
        if (action === 'save-template') {
          const snap = Store.snapshot();
          Store.saveAsTemplate(l.id);
          App.closeSheet();
          App.toast(`Zapisano szablon: ${things(l.items.length)}`, { undo: snap });
        }
        if (action === 'recipes') recipesSheet();
        if (action === 'clear-week') { const snap = Store.snapshot(); Store.clearWeek(l.id); App.closeSheet(); App.toast('Wyczyszczono plan tygodnia', { undo: snap }); }
        if (action === 'delete') {
          if (!confirm(`Usunąć listę „${l.name}”?`)) return;
          const snap = Store.snapshot();
          App.closeSheet();
          Store.deleteList(l.id);
          App.navigate('#/listy', { replace: true });
          App.toast('Usunięto listę', { undo: snap });
        }
      },
    });
  }

  function uncheckAll(id) {
    const snap = Store.snapshot();
    Store.uncheckAll(id);
    App.toast('Odznaczono wszystkie pozycje', { undo: snap });
  }

  /* ---------------- szablon pakowania ---------------- */

  function fillFromTemplate(id) {
    const snap = Store.snapshot();
    const n = Store.fillFromTemplate(id);
    if (n) App.toast(`Dodano z szablonu: ${things(n)}`, { undo: snap });
    else App.toast(Store.packingTemplate().length ? 'Wszystko z szablonu już jest na liście' : 'Szablon jest pusty');
  }

  /** Edycja szablonu; istniejących list nie zmienia. */
  function templateSheet() {
    const template = Store.packingTemplate();
    App.sheet({
      title: 'Szablon pakowania',
      html: `
        <p class="muted small sheet-note">Od tych rzeczy zaczyna się każda nowa lista do pakowania. Zmiany nie ruszają list, które już masz.</p>
        <div class="field-row align-end">
          <label class="field grow"><span>Dodaj do szablonu</span>
            <input name="name" maxlength="120" enterkeyhint="done" autocomplete="off" placeholder="np. okulary przeciwsłoneczne"></label>
          <button class="btn primary">Dodaj</button>
        </div>
        <div class="recipes">${Parse.categoriesFor('packing').map(c => {
          const items = template.filter(x => x.category === c.id);
          if (!items.length) return '';
          return `<section class="recipe">
            <div class="recipe-head"><strong><span aria-hidden="true">${c.icon}</span> ${c.name}</strong></div>
            <div class="recipe-items">${items.map(x => `
              <span class="recipe-item">${esc(x.name)}${x.qty ? ` <small>${esc(x.qty)}</small>` : ''}
                <button type="button" data-sheet="remove" data-name="${esc(x.name)}" aria-label="Usuń z szablonu: ${esc(x.name)}">✕</button></span>`).join('')}
            </div>
          </section>`;
        }).join('')}</div>`,
      onSubmit(fd) {
        if (fd.get('name').trim()) {
          Store.addToTemplate(fd.get('name'));
          templateSheet();
          document.querySelector('#sheet input[name=name]').focus();
        }
        return false; // okno zostaje otwarte — można dodawać dalej
      },
      onAction(action, btn) {
        if (action !== 'remove') return;
        Store.removeFromTemplate(btn.dataset.name);
        // Usuwamy tylko ten element, bez rysowania okna od nowa — lista nie przeskakuje na górę.
        const section = btn.closest('.recipe');
        btn.closest('.recipe-item').remove();
        if (!section.querySelector('.recipe-item')) section.remove();
      },
    });
  }

  /* ---------------- zdarzenia ---------------- */

  function action(name, el) {
    const id = el.closest('[data-id]')?.dataset.id;
    switch (name) {
      case 'new-list': newListSheet(); break;
      case 'list-menu': listMenuSheet(); break;
      case 'mode': App.navigate(listHash(listId, el.dataset.mode), { replace: true }); break;
      case 'toggle': Store.toggleItem(listId, id); break;
      case 'edit-item': editItemSheet(id); break;
      case 'delete-item': deleteItem(listId, id); break;
      case 'fill-template': fillFromTemplate(listId); break;
      case 'add-day': if (!Store.addTripDay(listId)) App.toast('Plan może mieć najwyżej 60 dni'); break;
      case 'remove-day': TripView.removeDay(Store.list(listId), Number(el.dataset.day)); break;
      case 'uncheck-all': uncheckAll(listId); break;
      case 'clear-done': {
        const snap = Store.snapshot();
        Store.clearDone(listId);
        App.toast('Wyczyszczono odhaczone pozycje', { undo: snap });
        break;
      }
    }
  }

  function submit(name, form) {
    if (!listId) return;
    if (name === 'add-trip-item') { TripView.submit(Store.list(listId), form); return; }
    const day = form.dataset.day === undefined ? null : Number(form.dataset.day);
    // Enter w polu obiadu → przejdź do składników tego dnia (tekst zapisuje się już podczas pisania).
    if (name === 'meal') { document.getElementById(`dayItem-${day}`)?.focus(); return; }
    if (name !== 'add-item' && name !== 'add-day-item') return;
    const text = form.elements.namedItem('name').value;
    form.reset();
    const r = Store.addItem(listId, text, name === 'add-day-item' ? day : null);
    if (r?.existed) {
      const where = r.item.day === null ? 'na liście' : `w planie (${DAYS[r.item.day].toLowerCase()})`;
      App.toast(`„${r.item.name}” już jest ${where}${r.item.qty ? ` (${r.item.qty})` : ''}`);
    }
  }

  /** Zapamiętane dania: podgląd, usuwanie składnika z dania albo całego dania. */
  function recipesSheet() {
    const recipes = Store.recipes();
    App.sheet({
      title: 'Zapamiętane dania',
      html: recipes.length ? `
        <p class="muted small sheet-note">Gdy wpiszesz danie w „Planie tygodnia”, a ten dzień nie ma jeszcze składników, dodadzą się te poniżej.
          Nowe składniki dopisują się same, gdy dodasz je pod daniem.</p>
        <div class="recipes">${recipes.map(r => `
          <section class="recipe">
            <div class="recipe-head">
              <strong>${esc(r.name)}</strong>
              <button type="button" class="link danger" data-sheet="forget-recipe" data-key="${esc(r.key)}">Usuń danie</button>
            </div>
            <div class="recipe-items">${r.items.map(x => `
              <span class="recipe-item">${esc(x.name)}${x.qty ? ` <small>${esc(x.qty)}</small>` : ''}
                <button type="button" data-sheet="forget-item" data-key="${esc(r.key)}" data-name="${esc(x.name)}"
                  aria-label="Usuń „${esc(x.name)}” z dania ${esc(r.name)}">✕</button></span>`).join('')}
            </div>
          </section>`).join('')}
        </div>`
        : `<div class="empty"><div class="empty-icon" aria-hidden="true">🍝</div>
            <p><strong>Nie ma jeszcze zapamiętanych dań.</strong></p>
            <p class="muted">W „Planie tygodnia” wpisz obiad i dodaj pod nim składniki — zapamiętają się same.</p></div>`,
      onAction(action, btn) {
        const { key, name } = btn.dataset;
        if (action === 'forget-item') { Store.forgetRecipeItem(key, name); recipesSheet(); }
        if (action === 'forget-recipe') {
          const r = recipes.find(x => x.key === key);
          if (r && confirm(`Zapomnieć danie „${r.name}” i jego składniki?`)) { Store.deleteRecipe(key); recipesSheet(); }
        }
      },
    });
  }

  /** Koniec wpisywania obiadu: znane danie w pustym dniu → dodaj jego składniki (z Cofnij). */
  function change(name, el) {
    if (name !== 'meal' || !listId) return;
    const id = listId, day = Number(el.dataset.day), meal = el.value.trim();
    // Po Enterze przeglądarka zgłasza najpierw „change”, a dopiero potem wysyła formularz (przejście do składników).
    // Dodanie składników przerysowuje ekran, więc robimy je chwilę później — inaczej formularz by zniknął.
    setTimeout(() => {
      const snap = Store.snapshot();
      const n = Store.commitMeal(id, day);
      if (n) App.toast(`Dodano ${n} ${U.plural(n, 'składnik', 'składniki', 'składników')} do „${meal}”`, { undo: snap });
    }, 0);
  }

  function input(name, el) {
    if (name === 'meal') Store.setMeal(listId, Number(el.dataset.day), el.value);
    if (name === 'trip-day') Store.setTripDay(listId, Number(el.dataset.day), el.value);
  }

  return { render, action, submit, input, change };
})();
