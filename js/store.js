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

  const newList = (name, kind) => ({
    id: U.uid(), name, kind: kind === 'checklist' ? 'checklist' : 'shopping', items: [], meals: emptyMeals(), createdAt: Date.now(),
  });
  const emptyState = () => ({ version: 1, tasks: [], lists: [newList('Zakupy', 'shopping')], memory: {} });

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
          note: str(t.note), done: !!t.done,
          createdAt: +t.createdAt || Date.now(), doneAt: t.doneAt || null,
        })),
      lists: raw.lists
        .filter(l => l && l.id && typeof l.name === 'string')
        .map(l => ({
          id: String(l.id), name: l.name, kind: l.kind === 'checklist' ? 'checklist' : 'shopping',
          createdAt: +l.createdAt || Date.now(),
          meals: emptyMeals().map((_, d) => str(Array.isArray(l.meals) ? l.meals[d] : '').slice(0, 120)),
          items: (Array.isArray(l.items) ? l.items : [])
            .filter(i => i && i.id && typeof i.name === 'string')
            .map(i => ({
              id: String(i.id), name: i.name, qty: str(i.qty),
              category: l.kind === 'checklist' ? null : Parse.categoryById(i.category).id,
              day: l.kind !== 'checklist' && isDay(i.day) ? i.day : null,
              done: !!i.done, addedAt: +i.addedAt || Date.now(), doneAt: i.doneAt || null,
            })),
        })),
      memory: raw.memory && typeof raw.memory === 'object' && !Array.isArray(raw.memory) ? raw.memory : {},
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
    addTask({ title, date, time = '', endTime = '', note = '' }) {
      title = title.trim();
      if (!title || !U.isISO(date)) return null;
      if (!time || endTime === time) endTime = '';
      const t = { id: U.uid(), title, date, time, endTime, note, done: false, createdAt: Date.now(), doneAt: null };
      state.tasks.push(t);
      commit();
      return t;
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

    /* ---------- listy ---------- */
    lists: () => state.lists,
    list: findList,
    addList(name, kind) {
      const l = newList(name.trim() || 'Nowa lista', kind);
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
          category: shopping ? (state.memory[key]?.category || Parse.category(name)) : null,
          day, done: false, addedAt: Date.now(), doneAt: null,
        };
        l.items.push(item);
      }
      // Licznik podpowiedzi rośnie tylko przy faktycznym dodaniu, nie przy powtórnym wpisaniu czekającej pozycji.
      if (shopping) remember(item.name, item.category, !existed);
      commit();
      return { item, existed };
    },
    updateItem(listId, itemId, patch) {
      const l = findList(listId), i = findItem(listId, itemId);
      if (!i) return;
      Object.assign(i, patch);
      if (l.kind === 'shopping') remember(i.name, i.category, false);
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
