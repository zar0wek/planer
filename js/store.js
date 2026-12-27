'use strict';
/*
 * Jedno źródło prawdy dla danych aplikacji.
 * Widoki tylko czytają (tasksFor, list…) i wołają akcje (addTask, toggleItem…);
 * każda akcja zapisuje stan i powiadamia subskrybentów, a ci przerysowują ekran.
 *
 * Dziś zapis idzie do localStorage. Żeby później dodać synchronizację (np. Supabase),
 * wystarczy podmienić load()/persist() — reszta aplikacji się nie zmienia.
 */
const Store = (() => {
  const KEY = 'planer.v1';
  const subs = new Set();

  // Plan tygodnia listy zakupów: 7 pól tekstowych (poniedziałek … niedziela), np. obiad na dany dzień.
  const emptyMeals = () => Array(7).fill('');
  const isDay = d => Number.isInteger(d) && d >= 0 && d < 7;

  // Rodzaje list: zakupy (działy, plan tygodnia), pakowanie (kategorie, szablon), plan wyjazdu (dni), zwykła lista.
  const KINDS = ['shopping', 'packing', 'trip', 'checklist'];
  const listKind = k => (KINDS.includes(k) ? k : 'shopping');

  const MAX_TRIP_DAYS = 60;
  /** Pola tylko dla planu wyjazdu: data pierwszego dnia ('' = bez dat) i tytuły dni (długość = liczba dni). */
  const tripFields = (start, days) => ({ start: U.isISO(start) ? start : '', days });
  const emptyDays = n => Array(Math.min(Math.max(Math.round(+n) || 1, 1), MAX_TRIP_DAYS)).fill('');

  const PACKING_CATS = Parse.categoriesFor('packing');
  // Szablon na start — użytkownik zmienia go w aplikacji (menu listy → „Edytuj szablon”).
  const defaultPacking = () => [
    'Dowód osobisty', 'Karta płatnicza', 'Gotówka', 'Bilety', 'Klucze',
    'Bielizna', 'Skarpetki', 'Koszulki', 'Spodnie', 'Bluza', 'Kurtka', 'Piżama', 'Buty',
    'Szczoteczka do zębów', 'Pasta do zębów', 'Dezodorant', 'Szampon', 'Żel pod prysznic', 'Ręcznik',
    'Leki', 'Plastry',
    'Telefon', 'Ładowarka do telefonu', 'Powerbank', 'Słuchawki',
    'Butelka na wodę',
  ].map(name => ({ name, qty: '', category: Parse.category(name, PACKING_CATS) }));

  /* Kategorie zadań. Kolory mają stałe nazwy (klasy cat-… w style.css), a kategorie zmienia użytkownik. */
  const CATEGORY_COLORS = [
    { id: 'niebieski', name: 'Niebieski' }, { id: 'koral', name: 'Koralowy' }, { id: 'zielony', name: 'Zielony' }, { id: 'rozowy', name: 'Różowy' },
    { id: 'pomarancz', name: 'Pomarańczowy' }, { id: 'fiolet', name: 'Fioletowy' }, { id: 'turkus', name: 'Turkusowy' }, { id: 'zolty', name: 'Żółty' },
  ];
  const defaultCategories = () => [
    { id: 'praca', name: 'Praca', color: 'niebieski' }, { id: 'dom', name: 'Dom', color: 'koral' }, { id: 'zakupy', name: 'Zakupy', color: 'zielony' },
    { id: 'zdrowie', name: 'Zdrowie', color: 'rozowy' }, { id: 'inne', name: 'Inne', color: 'pomarancz' },
  ];
  const cleanCategories = list => list
    .filter(c => c && typeof c.name === 'string' && c.name.trim())
    .map(c => ({
      id: /^[\w-]+$/.test(c.id) ? c.id : U.uid(), name: c.name.trim().slice(0, 30),
      color: CATEGORY_COLORS.some(x => x.id === c.color) ? c.color : CATEGORY_COLORS[0].id,
    }));

  const newList = (name, kind, { start, days } = {}) => ({
    id: U.uid(), name, kind: listKind(kind), items: [], meals: emptyMeals(), createdAt: Date.now(),
    ...(kind === 'trip' ? tripFields(start, emptyDays(days)) : {}),
  });
  const emptyState = () => ({ version: 1, tasks: [], lists: [newList('Zakupy', 'shopping')], memory: {}, recipes: {}, packing: defaultPacking(), categories: defaultCategories() });

  /** Klucz zapamiętanego dania: „ Spaghetti  Bolognese” i „spaghetti bolognese” to to samo danie. */
  const recipeKey = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();

  /** Sprawdza i porządkuje dane (z localStorage albo z importowanego pliku). */
  function normalize(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tasks) || !Array.isArray(raw.lists)) {
      throw new Error('To nie wygląda na kopię danych Planera.');
    }
    const str = v => (typeof v === 'string' ? v : '');
    const HM = /^\d{2}:\d{2}$/;
    return {
      version: 1,
      tasks: raw.tasks
        .filter(t => t && t.id && typeof t.title === 'string' && U.isISO(t.date))
        .map(t => ({
          id: String(t.id), title: t.title, date: t.date,
          time: HM.test(t.time) ? t.time : '',
          endTime: HM.test(t.time) && HM.test(t.endTime) && t.endTime !== t.time ? t.endTime : '',
          note: str(t.note), category: str(t.category), done: !!t.done,
          ...(t.src ? { src: String(t.src) } : {}), // identyfikator wydarzenia z importu kalendarza
          createdAt: +t.createdAt || Date.now(), doneAt: t.doneAt || null,
        })),
      lists: raw.lists
        .filter(l => l && l.id && typeof l.name === 'string')
        .map(l => ({ ...l, kind: listKind(l.kind) }))
        .map(l => ({ l, days: l.kind !== 'trip' ? [] : Array.isArray(l.days) && l.days.length ? l.days.slice(0, MAX_TRIP_DAYS).map(t => str(t).slice(0, 120)) : emptyDays(1) }))
        .map(({ l, days }) => ({
          id: String(l.id), name: l.name, kind: l.kind,
          createdAt: +l.createdAt || Date.now(),
          ...(l.kind === 'trip' ? tripFields(l.start, days) : {}),
          meals: emptyMeals().map((_, d) => str(Array.isArray(l.meals) ? l.meals[d] : '').slice(0, 120)),
          items: (Array.isArray(l.items) ? l.items : [])
            .filter(i => i && i.id && typeof i.name === 'string')
            .map(i => ({
              id: String(i.id), name: i.name, qty: str(i.qty),
              category: Parse.categoriesFor(l.kind) ? Parse.categoryById(i.category, Parse.categoriesFor(l.kind)).id : null,
              day: (l.kind === 'shopping' && isDay(i.day)) || (Number.isInteger(i.day) && i.day >= 0 && i.day < days.length) ? i.day : null,
              ...(l.kind === 'trip' ? {
                time: HM.test(i.time) ? i.time : '',
                endTime: HM.test(i.time) && HM.test(i.endTime) ? i.endTime : '',
                note: str(i.note),
              } : {}),
              done: !!i.done, addedAt: +i.addedAt || Date.now(), doneAt: i.doneAt || null,
            })),
        })),
      memory: raw.memory && typeof raw.memory === 'object' && !Array.isArray(raw.memory) ? raw.memory : {},
      // Zapamiętane dania: { 'spaghetti': { name: 'Spaghetti', items: [{ name: 'Makaron', qty: '' }], count, last } }
      recipes: Object.fromEntries(Object.entries(raw.recipes && typeof raw.recipes === 'object' && !Array.isArray(raw.recipes) ? raw.recipes : {})
        .filter(([, r]) => r && typeof r.name === 'string' && r.name.trim())
        .map(([, r]) => [recipeKey(r.name), {
          name: r.name.trim(),
          items: (Array.isArray(r.items) ? r.items : [])
            .filter(x => x && typeof x.name === 'string' && x.name.trim())
            .map(x => ({ name: x.name, qty: str(x.qty) })),
          count: +r.count || 0, last: +r.last || 0,
        }])),
      categories: Array.isArray(raw.categories) ? cleanCategories(raw.categories) : defaultCategories(),
      // Szablon pakowania. Brak pola = dane sprzed tej funkcji → szablon na start; pusta tablica = celowo opróżniony.
      packing: Array.isArray(raw.packing)
        ? raw.packing
          .filter(x => x && typeof x.name === 'string' && x.name.trim())
          .map(x => ({ name: x.name, qty: str(x.qty), category: Parse.categoryById(x.category, PACKING_CATS).id }))
        : defaultPacking(),
    };
  }

  function load() {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    try {
      return normalize(JSON.parse(raw));
    } catch (e) {
      // Nie kasujemy po cichu uszkodzonych danych — odkładamy je obok.
      console.warn('Nie udało się wczytać danych, zapisuję kopię uszkodzonych:', e);
      localStorage.setItem(`${KEY}.uszkodzone.${Date.now()}`, raw);
      return emptyState();
    }
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.error(e);
      alert('Nie udało się zapisać danych na tym urządzeniu.');
    }
  }

  function commit() {
    persist();
    subs.forEach(fn => fn());
  }

  let state = load();

  // Zmiana w innej karcie przeglądarki → odśwież tutaj.
  window.addEventListener('storage', e => {
    if (e.key === KEY) { state = load(); subs.forEach(fn => fn()); }
  });

  const findTask = id => state.tasks.find(t => t.id === id);
  const findList = id => state.lists.find(l => l.id === id);
  const findItem = (listId, itemId) => findList(listId)?.items.find(i => i.id === itemId);
  const byTime = (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99')
    || (a.endTime || '').localeCompare(b.endTime || '') || a.createdAt - b.createdAt;

  /** Zapamiętuje produkt: podpowiedzi przy wpisywaniu i ostatnio wybrany dział. */
  function remember(name, category, bump = true) {
    const key = name.toLowerCase();
    const m = state.memory[key] || (state.memory[key] = { name, category, count: 0, last: 0 });
    m.name = name;
    m.category = category;
    if (bump) { m.count += 1; m.last = Date.now(); }
  }

  const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
  const inTemplate = name => state.packing.find(x => sameName(x.name, name));

  /** Kategoria nowej pozycji: najpierw to, co użytkownik już wybrał, potem zgadywanie po nazwie. */
  function guessCategory(kind, name) {
    if (kind === 'shopping') return state.memory[name.toLowerCase()]?.category || Parse.category(name);
    if (kind === 'packing') return inTemplate(name)?.category || Parse.category(name, PACKING_CATS);
    return null;
  }

  /**
   * Dodaje pozycję (albo przywraca / aktualizuje istniejącą o tej samej nazwie w tym samym dniu).
   * Bez zapisu — zapisuje wywołujący.
   */
  function putItem(l, name, qty, day) {
    const shopping = l.kind === 'shopping';
    day = shopping && isDay(day) ? day : null;
    const key = name.toLowerCase();
    let item = l.items.find(i => i.name.toLowerCase() === key && i.day === day);
    const existed = !!item && !item.done;
    if (item) {
      if (item.done) { item.done = false; item.doneAt = null; }
      if (qty) item.qty = qty;
    } else {
      item = {
        id: U.uid(), name, qty,
        category: guessCategory(l.kind, name),
        day, done: false, addedAt: Date.now(), doneAt: null,
      };
      l.items.push(item);
    }
    // Licznik podpowiedzi rośnie tylko przy faktycznym dodaniu, nie przy powtórnym wpisaniu czekającej pozycji.
    if (shopping) remember(item.name, item.category, !existed);
    return { item, existed };
  }

  /**
   * Zapamiętuje składniki dania wpisanego w dniu `day`: dopisuje brakujące i aktualizuje ilości.
   * Nigdy nie usuwa — to, że w tym tygodniu czegoś nie kupujesz, nie znaczy, że danie tego nie potrzebuje.
   * Bez zapisu — zapisuje wywołujący.
   */
  function learnRecipe(l, day) {
    const meal = (l.meals?.[day] || '').trim();
    const items = l.items.filter(i => i.day === day);
    if (!meal || !items.length) return;
    const key = recipeKey(meal);
    const r = state.recipes[key] || (state.recipes[key] = { name: meal, items: [], count: 1, last: 0 });
    r.last = Date.now();
    for (const i of items) {
      const known = r.items.find(x => x.name.toLowerCase() === i.name.toLowerCase());
      if (known) { if (i.qty) known.qty = i.qty; } else r.items.push({ name: i.name, qty: i.qty });
    }
  }

  return {
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },

    /* ---------- cofanie (snapshot całego stanu) ---------- */
    snapshot: () => JSON.stringify(state),
    restore(snap) { state = normalize(JSON.parse(snap)); commit(); },

    /* ---------- zadania ---------- */
    task: findTask,
    tasksFor: date => state.tasks.filter(t => t.date === date).sort(byTime),
    overdue: today => state.tasks
      .filter(t => !t.done && t.date < today)
      .sort((a, b) => a.date.localeCompare(b.date) || byTime(a, b)),
    dayStats(date) {
      let total = 0, done = 0;
      for (const t of state.tasks) if (t.date === date) { total++; if (t.done) done++; }
      return { total, done };
    },
    /** endTime (koniec zakresu, np. 08:00–16:00) ma sens tylko razem z time. */
    addTask({ title, date, time = '', endTime = '', note = '', category = '' }) {
      title = title.trim();
      if (!title || !U.isISO(date)) return null;
      if (!time || endTime === time) endTime = '';
      const t = { id: U.uid(), title, date, time, endTime, note, category, done: false, createdAt: Date.now(), doneAt: null };
      state.tasks.push(t);
      commit();
      return t;
    },
    allTasks: () => state.tasks,
    /**
     * Zadania z importu kalendarza, w jednym zapisie. Pozycja z `id` aktualizuje termin i nazwę istniejącego zadania.
     * Przeszłe są od razu zrobione, żeby nie zasypały zaległych.
     */
    importTasks(items) {
      const today = U.today(), now = Date.now();
      for (const { id, title, date, time, endTime, note, src } of items) {
        const old = id && findTask(id);
        if (old) { Object.assign(old, { title, date, time, endTime }); continue; }
        const done = date < today;
        state.tasks.push({ id: U.uid(), title, date, time, endTime, note, category: '', done, src, createdAt: now, doneAt: done ? now : null });
      }
      commit();
    },
    updateTask(id, patch) {
      const t = findTask(id);
      if (!t) return;
      Object.assign(t, patch);
      commit();
    },
    toggleTask(id) {
      const t = findTask(id);
      if (!t) return;
      t.done = !t.done;
      t.doneAt = t.done ? Date.now() : null;
      commit();
    },
    deleteTask(id) {
      state.tasks = state.tasks.filter(t => t.id !== id);
      commit();
    },
    moveTasks(ids, date) {
      const set = new Set(ids);
      state.tasks.forEach(t => { if (set.has(t.id)) t.date = date; });
      commit();
    },

    /* ---------- kategorie zadań ---------- */
    CATEGORY_COLORS,
    categories: () => state.categories,
    category: id => (id ? state.categories.find(c => c.id === id) : undefined),
    /** Zapisuje całą listę; zadania z usuniętej kategorii zostają bez kategorii. */
    saveCategories(list) {
      state.categories = cleanCategories(list);
      const ids = new Set(state.categories.map(c => c.id));
      state.tasks.forEach(t => { if (!ids.has(t.category)) t.category = ''; });
      commit();
    },

    /* ---------- listy ---------- */
    lists: () => state.lists,
    list: findList,
    /** opts (plan wyjazdu): { start: 'RRRR-MM-DD' | '', days: liczba dni } */
    addList(name, kind, opts) {
      const l = newList(name.trim() || 'Nowa lista', kind, opts);
      state.lists.push(l);
      commit();
      return l;
    },
    renameList(id, name) {
      const l = findList(id);
      if (!l || !name.trim()) return;
      l.name = name.trim();
      commit();
    },
    deleteList(id) {
      state.lists = state.lists.filter(l => l.id !== id);
      commit();
    },

    /**
     * Dodaje pozycję z "luźnego" tekstu, opcjonalnie przypisaną do dnia planu tygodnia (0 = poniedziałek).
     * Jeśli ta sama pozycja (nazwa + dzień) już jest na liście — przywraca ją / aktualizuje ilość.
     */
    addItem(listId, text, day = null) {
      const l = findList(listId);
      if (!l) return null;
      const { name, qty } = Parse.item(text);
      if (!name) return null;
      const r = putItem(l, name, qty, day);
      if (r.item.day !== null) learnRecipe(l, r.item.day);
      commit();
      return r;
    },
    updateItem(listId, itemId, patch) {
      const l = findList(listId), i = findItem(listId, itemId);
      if (!i) return;
      Object.assign(i, patch);
      if (l.kind === 'shopping') remember(i.name, i.category, false);
      if (l.kind === 'shopping' && i.day !== null) learnRecipe(l, i.day);
      commit();
    },
    toggleItem(listId, itemId) {
      const i = findItem(listId, itemId);
      if (!i) return;
      i.done = !i.done;
      i.doneAt = i.done ? Date.now() : null;
      commit();
    },
    deleteItem(listId, itemId) {
      const l = findList(listId);
      if (!l) return;
      l.items = l.items.filter(i => i.id !== itemId);
      commit();
    },
    clearDone(listId) {
      const l = findList(listId);
      if (!l) return;
      l.items = l.items.filter(i => !i.done);
      commit();
    },
    uncheckAll(listId) {
      const l = findList(listId);
      if (!l) return;
      l.items.forEach(i => { i.done = false; i.doneAt = null; });
      commit();
    },
    /**
     * Tekst planu na dany dzień. Zapis bez przerysowania ekranu: pole już pokazuje wpisany tekst,
     * a przerysowanie przy każdej literze przesuwałoby kursor i gubiło kliknięcia.
     */
    setMeal(listId, day, text) {
      const l = findList(listId);
      if (!l || !isDay(day)) return;
      l.meals[day] = String(text).slice(0, 120);
      persist();
    },
    /**
     * Wywoływane, gdy skończysz wpisywać obiad (Enter / wyjście z pola).
     * Dzień bez składników + danie znane z wcześniej → dodaje zapamiętane składniki; zwraca ich liczbę.
     * Dzień ze składnikami → zapamiętuje je dla tego dania (bez przerysowania ekranu); zwraca 0.
     */
    commitMeal(listId, day) {
      const l = findList(listId);
      const meal = (l?.meals?.[day] || '').trim();
      if (!l || l.kind !== 'shopping' || !meal) return 0;
      if (l.items.some(i => i.day === day)) { learnRecipe(l, day); persist(); return 0; }
      const r = state.recipes[recipeKey(meal)];
      if (!r?.items.length) return 0;
      r.items.forEach(x => putItem(l, x.name, x.qty, day));
      r.count += 1;
      r.last = Date.now();
      commit();
      return r.items.length;
    },
    /** Zapamiętane dania: alfabetycznie (do zarządzania) albo od najczęstszych (podpowiedzi). */
    recipes: () => Object.entries(state.recipes).map(([key, r]) => ({ key, ...r }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pl')),
    mealSuggestions: () => Object.values(state.recipes)
      .sort((a, b) => b.count - a.count || b.last - a.last).slice(0, 40).map(r => r.name),
    forgetRecipeItem(key, name) {
      const r = state.recipes[key];
      if (!r) return;
      r.items = r.items.filter(x => x.name !== name);
      if (!r.items.length) delete state.recipes[key];
      commit();
    },
    deleteRecipe(key) {
      delete state.recipes[key];
      commit();
    },

    /* ---------- plan wyjazdu ---------- */
    /** Bez łączenia powtórek: „Spacer” rano i wieczorem to dwa różne punkty. day: null = pomysł bez dnia. */
    addTripItem(listId, { name, time = '', endTime = '', day = null }) {
      const l = findList(listId);
      if (!l || l.kind !== 'trip' || !name.trim()) return;
      l.items.push({ id: U.uid(), name: name.trim(), qty: '', category: null, day, time, endTime, note: '', done: false, addedAt: Date.now(), doneAt: null });
      commit();
    },
    /** Tytuł dnia; zapis bez przerysowania ekranu (jak setMeal). */
    setTripDay(listId, day, title) {
      const l = findList(listId);
      if (!l?.days || !(day in l.days)) return;
      l.days[day] = String(title).slice(0, 120);
      persist();
    },
    setTripStart(listId, start) {
      const l = findList(listId);
      if (!l?.days) return;
      l.start = U.isISO(start) ? start : '';
      commit();
    },
    /** Dodaje dzień na końcu; false = osiągnięto limit. */
    addTripDay(listId) {
      const l = findList(listId);
      if (!l?.days || l.days.length >= MAX_TRIP_DAYS) return false;
      l.days.push('');
      commit();
      return true;
    },
    /** Usuwa dzień, a jego punkty przenosi do pomysłów (zwraca ich liczbę); późniejsze dni przesuwają się o jeden wcześniej. */
    removeTripDay(listId, day) {
      const l = findList(listId);
      if (!l?.days || l.days.length < 2 || !(day in l.days)) return 0;
      l.days.splice(day, 1);
      let moved = 0;
      for (const i of l.items) {
        if (i.day === day) { i.day = null; moved += 1; } else if (i.day > day) i.day -= 1;
      }
      commit();
      return moved;
    },

    /* ---------- szablon pakowania ---------- */
    packingTemplate: () => state.packing,
    /** Dokłada z szablonu rzeczy, których jeszcze nie ma na liście (spakowanych nie rusza); zwraca ich liczbę. */
    fillFromTemplate(listId) {
      const l = findList(listId);
      if (!l || l.kind !== 'packing') return 0;
      const missing = state.packing.filter(x => !l.items.some(i => sameName(i.name, x.name)));
      if (!missing.length) return 0;
      missing.forEach(x => putItem(l, x.name, x.qty, null));
      commit();
      return missing.length;
    },
    /** Zastępuje szablon zawartością listy (także spakowanymi rzeczami). */
    saveAsTemplate(listId) {
      const l = findList(listId);
      if (!l || l.kind !== 'packing' || !l.items.length) return;
      state.packing = l.items.map(({ name, qty, category }) => ({ name, qty, category }));
      commit();
    },
    addToTemplate(text) {
      const { name, qty } = Parse.item(text);
      if (!name) return;
      const known = inTemplate(name);
      if (known) { if (qty) known.qty = qty; } else state.packing.push({ name, qty, category: Parse.category(name, PACKING_CATS) });
      commit();
    },
    removeFromTemplate(name) {
      state.packing = state.packing.filter(x => x.name !== name);
      commit();
    },

    /** Czyści plan tygodnia: wpisy dni znikają, a składniki zostają na liście (już bez dnia). */
    clearWeek(listId) {
      const l = findList(listId);
      if (!l) return;
      l.meals = emptyMeals();
      l.items.forEach(i => { i.day = null; });
      commit();
    },

    /** Podpowiedzi produktów: najczęściej kupowane, bez tych, które już czekają na liście. */
    suggestions(listId) {
      const open = new Set((findList(listId)?.items || []).filter(i => !i.done).map(i => i.name.toLowerCase()));
      return Object.entries(state.memory)
        .filter(([key]) => !open.has(key))
        .sort(([, a], [, b]) => b.count - a.count || b.last - a.last)
        .slice(0, 60)
        .map(([, m]) => m.name);
    },

    /* ---------- kopia zapasowa ---------- */
    exportJSON: () => JSON.stringify({ app: 'planer', exportedAt: new Date().toISOString(), ...state }, null, 2),
    importJSON(text) { state = normalize(JSON.parse(text)); commit(); },
    reset() { state = emptyState(); commit(); },
  };
})();
