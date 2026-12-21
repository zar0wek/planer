'use strict';
/* Widok „Listy”: przegląd list oraz szczegóły jednej listy (zakupy pogrupowane po działach). */
const ListsView = (() => {
  const esc = U.esc;
  let listId = null;

  const isShopping = l => l.kind === 'shopping';
  const doneLabel = l => (isShopping(l) ? 'W koszyku' : 'Zrobione');

  /* ---------------- przegląd ---------------- */

  function card(l) {
    const open = l.items.filter(i => !i.done).length;
    const done = l.items.length - open;
    let meta;
    if (!l.items.length) meta = 'Pusta lista';
    else if (!open) meta = isShopping(l) ? 'Wszystko kupione ✓' : 'Wszystko zrobione ✓';
    else meta = `${open} ${isShopping(l) ? 'do kupienia' : 'do zrobienia'}${done ? ` · ${done} ${doneLabel(l).toLowerCase()}` : ''}`;
    const pct = l.items.length ? Math.round((done / l.items.length) * 100) : 0;
    return `<li><a class="list-card" href="#/listy/${encodeURIComponent(l.id)}">
      <span class="list-icon" aria-hidden="true">${isShopping(l) ? '🛒' : '☑️'}</span>
      <span class="list-info">
        <span class="list-name">${esc(l.name)}</span>
        <span class="list-meta">${meta}</span>
        ${l.items.length ? `<span class="bar thin"><span style="width:${pct}%"></span></span>` : ''}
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
            <p class="muted">Utwórz listę zakupów albo zwykłą listę rzeczy do zrobienia.</p></div>`}
    `;
  }

  /* ---------------- szczegóły listy ---------------- */

  function itemRow(i) {
    return `<li class="item${i.done ? ' is-done' : ''}" data-id="${i.id}">
      <button class="check square" data-action="toggle" aria-pressed="${i.done}" aria-label="${i.done ? 'Odznacz' : 'Odhacz'}: ${esc(i.name)}"></button>
      <button class="row-body" data-action="edit-item">
        <span class="row-text"><span class="row-title">${esc(i.name)}</span></span>
        ${i.qty ? `<span class="qty">${esc(i.qty)}</span>` : ''}
      </button>
    </li>`;
  }

  function openGroups(l) {
    const open = l.items.filter(i => !i.done);
    if (!open.length) return '';
    if (!isShopping(l)) return `<section class="block"><ul class="rows">${open.map(itemRow).join('')}</ul></section>`;
    return Parse.CATEGORIES.map(c => {
      const items = open.filter(i => (i.category || 'inne') === c.id);
      if (!items.length) return '';
      return `<section class="block">
        <h2 class="block-title"><span aria-hidden="true">${c.icon}</span> ${c.name} <span class="count">${items.length}</span></h2>
        <ul class="rows">${items.map(itemRow).join('')}</ul>
      </section>`;
    }).join('');
  }

  function detail(l) {
    const done = l.items.filter(i => i.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    const open = l.items.length - done.length;
    const shopping = isShopping(l);
    const suggestions = shopping ? Store.suggestions(l.id) : [];
    return `
      <section class="page-head">
        <a class="icon-btn back" href="#/listy" aria-label="Wróć do list">‹</a>
        <h1 class="page-title">${esc(l.name)}</h1>
        <button class="icon-btn" data-action="list-menu" aria-label="Opcje listy">⋯</button>
      </section>

      <form class="composer" data-form="add-item" autocomplete="off">
        <input id="itemInput" name="name" ${suggestions.length ? 'list="itemSuggest"' : ''} maxlength="120" enterkeyhint="done"
          placeholder="${shopping ? 'Dodaj produkt, np. mleko 2' : 'Dodaj pozycję…'}" aria-label="Nowa pozycja">
        <button class="btn primary" type="submit">Dodaj</button>
      </form>
      ${suggestions.length ? `<datalist id="itemSuggest">${suggestions.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : ''}

      ${openGroups(l)}

      ${!l.items.length ? `
        <div class="empty">
          <div class="empty-icon" aria-hidden="true">${shopping ? '🧺' : '📝'}</div>
          <p><strong>Lista jest pusta.</strong></p>
          <p class="muted">${shopping ? 'Wpisz np. „mleko 2” albo „2 kg ziemniaków” — ilość i dział zostaną rozpoznane automatycznie.' : 'Dodaj pierwszą pozycję powyżej.'}</p>
        </div>` : ''}

      ${l.items.length && !open ? `<p class="all-done-note">${shopping ? 'Wszystko kupione 🎉' : 'Wszystko zrobione 🎉'}</p>` : ''}

      ${done.length ? `
        <section class="block done-block">
          <div class="block-head">
            <h2 class="block-title">${doneLabel(l)} <span class="count">${done.length}</span></h2>
            <button class="link" data-action="clear-done">Wyczyść</button>
          </div>
          <ul class="rows">${done.map(itemRow).join('')}</ul>
        </section>` : ''}
    `;
  }

  function render(args) {
    listId = args[0] && Store.list(args[0]) ? args[0] : null;
    // Lista nie istnieje (usunięta, stary link) → pokaż przegląd i popraw adres, bez dodatkowego przerysowania.
    if (args[0] && !listId) history.replaceState(null, '', '#/listy');
    return listId ? detail(Store.list(listId)) : overview();
  }

  /* ---------------- arkusze (okna) ---------------- */

  function newListSheet() {
    App.sheet({
      title: 'Nowa lista',
      html: `
        <label class="field"><span>Nazwa</span>
          <input name="name" maxlength="60" placeholder="np. Biedronka, Na wyjazd, Prezenty" required></label>
        <fieldset class="seg">
          <legend>Rodzaj</legend>
          <label><input type="radio" name="kind" value="shopping" checked><span>🛒 Zakupy<small>z działami sklepu</small></span></label>
          <label><input type="radio" name="kind" value="checklist"><span>☑️ Zwykła lista<small>np. do spakowania</small></span></label>
        </fieldset>
        <div class="sheet-actions"><span class="spacer"></span>
          <button type="button" class="btn ghost" data-sheet="close">Anuluj</button>
          <button class="btn primary">Utwórz</button></div>`,
      onSubmit(fd) {
        const name = fd.get('name').trim();
        if (!name) return false;
        const l = Store.addList(name, fd.get('kind'));
        App.navigate(`#/listy/${encodeURIComponent(l.id)}`);
      },
    });
  }

  function editItemSheet(itemId) {
    const l = Store.list(listId);
    const i = l?.items.find(x => x.id === itemId);
    if (!i) return;
    App.sheet({
      title: 'Edytuj pozycję',
      html: `
        <div class="field-row">
          <label class="field grow"><span>Nazwa</span><input name="name" value="${esc(i.name)}" maxlength="120" required></label>
          <label class="field qty-field"><span>Ilość</span><input name="qty" value="${esc(i.qty)}" maxlength="20" placeholder="np. 2 kg"></label>
        </div>
        ${isShopping(l) ? `<label class="field"><span>Dział</span><select name="category">
          ${Parse.CATEGORIES.map(c => `<option value="${c.id}"${(i.category || 'inne') === c.id ? ' selected' : ''}>${c.icon} ${c.name}</option>`).join('')}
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
        if (isShopping(l)) patch.category = fd.get('category');
        Store.updateItem(l.id, i.id, patch);
      },
      onAction(action) {
        if (action !== 'delete') return;
        const snap = Store.snapshot();
        Store.deleteItem(l.id, i.id);
        App.closeSheet();
        App.toast(`Usunięto „${i.name}”`, { undo: snap });
      },
    });
  }

  function listAsText(l) {
    const open = l.items.filter(i => !i.done);
    const line = i => `• ${i.name}${i.qty ? ` (${i.qty})` : ''}`;
    if (!isShopping(l)) return [l.name, '', ...open.map(line)].join('\n');
    const parts = [l.name];
    for (const c of Parse.CATEGORIES) {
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
        <div class="menu-list">
          <button type="button" class="menu-item" data-sheet="share">📤 Wyślij / skopiuj listę<small>Np. do kogoś, kto idzie na zakupy</small></button>
          <button type="button" class="menu-item" data-sheet="uncheck">↺ Odznacz wszystko<small>Użyj listy ponownie (np. stałe zakupy)</small></button>
          <button type="button" class="menu-item danger" data-sheet="delete">🗑 Usuń listę</button>
        </div>`,
      onSubmit(fd) { Store.renameList(l.id, fd.get('name')); },
      onAction(action) {
        if (action === 'share') { App.closeSheet(); shareList(l); }
        if (action === 'uncheck') { const snap = Store.snapshot(); Store.uncheckAll(l.id); App.closeSheet(); App.toast('Odznaczono wszystkie pozycje', { undo: snap }); }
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

  /* ---------------- zdarzenia ---------------- */

  function action(name, el) {
    const id = el.closest('[data-id]')?.dataset.id;
    switch (name) {
      case 'new-list': newListSheet(); break;
      case 'list-menu': listMenuSheet(); break;
      case 'toggle': Store.toggleItem(listId, id); break;
      case 'edit-item': editItemSheet(id); break;
      case 'clear-done': {
        const snap = Store.snapshot();
        Store.clearDone(listId);
        App.toast('Wyczyszczono odhaczone pozycje', { undo: snap });
        break;
      }
    }
  }

  function submit(name, form) {
    if (name !== 'add-item' || !listId) return;
    const input = form.elements.namedItem('name');
    const text = input.value;
    form.reset();
    const r = Store.addItem(listId, text);
    if (r?.existed) App.toast(`„${r.item.name}” już jest na liście${r.item.qty ? ` (${r.item.qty})` : ''}`);
  }

  return { render, action, submit };
})();
