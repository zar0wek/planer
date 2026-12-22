'use strict';
/* "Inteligentne" wpisywanie: godzina w treści zadania, ilość w produkcie, dział sklepu. */
const Parse = (() => {
  // Kolejność = kolejność działów na liście zakupów (mniej więcej trasa po sklepie).
  const CATEGORIES = [
    { id: 'warzywa', name: 'Warzywa i owoce', icon: '🥕', stems: ['jabł', 'banan', 'pomidor', 'ogór', 'ziemniak', 'cebul', 'czosn', 'marchew', 'marchw', 'sałat', 'papryk', 'cytryn', 'limonk', 'pietruszk', 'kapust', 'brokuł', 'kalafior', 'truskaw', 'malin', 'borówk', 'winogr', 'pomarańcz', 'mandaryn', 'gruszk', 'awokado', 'szpinak', 'rukol', 'pieczark', 'grzyb', 'cukini', 'bakłażan', 'koperek', 'szczypior', 'rzodkiew', 'burak', 'seler', 'por$', 'pory$', 'porów$', 'porzeczk', 'fasolka', 'kiwi', 'ananas', 'arbuz', 'melon', 'śliwk', 'brzoskwin', 'owoc', 'warzyw', 'imbir'] },
    { id: 'pieczywo', name: 'Pieczywo', icon: '🥖', stems: ['chleb', 'bułk', 'bułecz', 'bagiet', 'rogal', 'croissant', 'tortill', 'pieczyw', 'grahamk', 'kajzer', 'chałk', 'pita', 'wrap'] },
    { id: 'nabial', name: 'Nabiał i jajka', icon: '🧀', stems: ['mlek', 'ser', 'serek', 'jogurt', 'masł', 'śmietan', 'kefir', 'twaróg', 'twarog', 'jaj', 'maślank', 'mozzarell', 'parmezan', 'feta', 'skyr', 'margaryn'] },
    { id: 'mieso', name: 'Mięso i ryby', icon: '🍗', stems: ['kurczak', 'kurczę', 'pierś', 'mięs', 'szynk', 'kiełbas', 'boczek', 'boczk', 'wołow', 'wieprz', 'indyk', 'ryb', 'łosoś', 'łososi', 'tuńczyk', 'dorsz', 'krewet', 'parówk', 'mielon', 'schab', 'karkówk', 'salami', 'pasztet', 'polędwic'] },
    { id: 'mrozonki', name: 'Mrożonki', icon: '🧊', stems: ['mrożon', 'lody', 'lodów', 'frytk'] },
    { id: 'spizarnia', name: 'Spiżarnia', icon: '🥫', stems: ['makaron', 'spaghetti', 'ryż', 'mąk', 'cukier', 'cukr', 'sól', 'pieprz', 'olej', 'oliw', 'kasz', 'płatk', 'musli', 'kawa', 'kawy', 'herbat', 'przypraw', 'sos', 'ketchup', 'majonez', 'musztard', 'konserw', 'miód', 'dżem', 'ocet', 'drożdż', 'fasol', 'groch', 'ciecierzyc', 'soczewic', 'kakao', 'bulion', 'koncentrat', 'pesto', 'passat', 'pasta pomidor'] },
    { id: 'slodycze', name: 'Słodycze i przekąski', icon: '🍫', stems: ['czekolad', 'ciast', 'chips', 'baton', 'cukierk', 'żelk', 'orzech', 'paluszk', 'krakers', 'wafl', 'herbatnik', 'słodycz', 'popcorn', 'lizak', 'pralin'] },
    { id: 'napoje', name: 'Napoje', icon: '🧃', stems: ['woda', 'wody', 'wodę', 'sok', 'piwo', 'piw', 'wino', 'win', 'cola', 'coca', 'pepsi', 'napój', 'napoj', 'lemoniad', 'energetyk', 'oranżad', 'tonic', 'kompot'] },
    { id: 'chemia', name: 'Chemia i higiena', icon: '🧴', stems: ['papier', 'płyn', 'proszek', 'proszk', 'mydł', 'szampon', 'żel', 'pasta do', 'szczoteczk', 'gąbk', 'work', 'ręcznik', 'dezodorant', 'chusteczk', 'serwet', 'tabletk', 'kapsułk', 'odżywk', 'krem', 'pieluch', 'podpask', 'tampon', 'foli', 'zmywak', 'wacik', 'patyczk', 'żarówk', 'bateri'] },
    { id: 'inne', name: 'Inne', icon: '📦', stems: [] },
  ];

  // Kategorie listy do pakowania (kolejność = kolejność na liście).
  const PACKING = [
    { id: 'dokumenty', name: 'Dokumenty i pieniądze', icon: '🛂', stems: ['dowód', 'dowod', 'paszport', 'bilet', 'kart', 'gotówk', 'portfel', 'pieniąd', 'prawo jazdy', 'dokument', 'rezerwacj', 'ubezpiecz', 'polis', 'ekuz', 'wiza$', 'wizy$', 'klucz', 'walut'] },
    { id: 'ubrania', name: 'Ubrania i buty', icon: '👕', stems: ['ubra', 'majt', 'bieliz', 'bokserk', 'slip', 'biustonosz', 'stanik', 'skarpet', 'rajstop', 'spodni', 'spodenk', 'szort', 'jeans', 'dżins', 'legins', 'dres', 'koszul', 't shirt', 'bluz', 'swet', 'kurtk', 'płaszcz', 'marynark', 'garnitur', 'krawat', 'sukien', 'spódnic', 'piżam', 'strój', 'stroj', 'kąpielówk', 'but$', 'buty$', 'butów$', 'trampk', 'adidas', 'klapk', 'japonk', 'sandał', 'kapc', 'czapk', 'kapelusz', 'szalik', 'rękawic', 'pasek', 'okular'] },
    { id: 'kosmetyki', name: 'Kosmetyki i higiena', icon: '🧴', stems: ['kosmety', 'szczot', 'pasta do', 'nić dent', 'szampon', 'odżywk', 'żel', 'mydł', 'dezodorant', 'antyperspirant', 'krem', 'balsam', 'perfum', 'makijaż', 'tusz', 'pomadk', 'lakier', 'pilnik', 'grzebie', 'maszynk', 'golar', 'golen', 'ręcznik', 'chusteczk', 'papier toalet', 'wacik', 'patyczk', 'podpask', 'tampon', 'soczewk', 'płyn', 'suszark', 'prostownic', 'pęset'] },
    { id: 'zdrowie', name: 'Leki i apteczka', icon: '💊', stems: ['leki$', 'lek$', 'leków$', 'tabletk', 'plaster', 'plastr', 'apteczk', 'termometr', 'witamin', 'probioty', 'syrop', 'maść', 'maści', 'bandaż', 'na komary', 'na kleszcze'] },
    { id: 'elektronika', name: 'Elektronika', icon: '🔌', stems: ['ładowar', 'telefon', 'laptop', 'komputer', 'powerbank', 'power bank', 'słuchawk', 'kabel', 'kabl', 'aparat', 'adapter', 'przejściówk', 'przedłużacz', 'tablet$', 'czytnik', 'kindle', 'zegarek', 'bateri', 'pendrive', 'karta pamięci', 'mysz', 'konsol', 'kamer', 'gopro', 'głośnik'] },
    { id: 'inne', name: 'Inne', icon: '🎒', stems: ['karty do'] },
  ];

  /** Zestaw kategorii dla rodzaju listy; zwykła lista nie ma kategorii (null). */
  const categoriesFor = kind => ({ shopping: CATEGORIES, packing: PACKING })[kind] || null;

  /**
   * Zgaduje dział po początkach słów. Rdzeń "por$" musi pasować do całego słowa, a "pasta do" to fraza.
   * Wygrywa fraza, potem dopasowanie we wcześniejszym słowie (zwykle to rzeczownik: "Sos pomidorowy" → spiżarnia,
   * "Jogurt truskawkowy" → nabiał), a w tym samym słowie — najdłuższy rdzeń ("serwetki" → chemia, nie nabiał).
   */
  function category(name, categories = CATEGORIES) {
    const words = name.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    const text = ` ${words.join(' ')}`;
    // Gdzie pasuje rdzeń: fraza → -1 (przed każdym słowem), słowo → jego numer, brak → null.
    const matchPos = stem => {
      if (stem.includes(' ')) return text.includes(` ${stem}`) ? -1 : null;
      const i = stem.endsWith('$') ? words.indexOf(stem.slice(0, -1)) : words.findIndex(w => w.startsWith(stem));
      return i < 0 ? null : i;
    };
    let best = 'inne', bestPos = Infinity, bestLen = 0;
    for (const c of categories) {
      for (const stem of c.stems) {
        const pos = matchPos(stem);
        if (pos === null) continue;
        if (pos < bestPos || (pos === bestPos && stem.length > bestLen)) { best = c.id; bestPos = pos; bestLen = stem.length; }
      }
    }
    return best;
  }

  /*
   * Godziny w treści zadania. Godzina to "8", "08", "8:30" (sama liczba = pełna godzina, 8 → 08:00).
   * Kropka nie jest separatorem minut, bo "12.05" to zwykle data.
   * Żeby nie brać za godzinę każdej liczby ("kup 2-3 jabłka", "wyślij 3 maile"), liczba bez minut liczy się tylko:
   *   - ze słowem przed nią: "o 8", "od 8 do 16", "godz. 8", "w godz. 8-16",
   *   - na początku tekstu: "8 praca", "8-16 praca",
   *   - zakres na końcu tekstu: "praca 8-16".
   * Godzina z minutami ("14:30", "08:00 - 16:00") działa w każdym miejscu.
   */
  const HOUR = '([01]?\\d|2[0-3])(?::([0-5]\\d))?';
  const MARK = '(od|o|godz\\.?|godzina|w\\s+godz\\.?)\\s*';
  const RANGE = new RegExp(`(?:^|\\s)(?:${MARK})?${HOUR}\\s*(?:-|–|—|do)\\s*${HOUR}(?=$|[\\s,;!?])`, 'gi');
  const SINGLE = new RegExp(`(?:^|\\s)(?:${MARK})?${HOUR}(?=$|[\\s,;!?])`, 'gi');
  const hm = (h, m) => `${h.padStart(2, '0')}:${m || '00'}`;

  /**
   * "14:30 dentysta" → { title: 'Dentysta', time: '14:30', endTime: '' }
   * "8-16 praca" / "praca 08:00 - 16:00" / "od 8 do 16 praca" → { title: 'Praca', time: '08:00', endTime: '16:00' }
   */
  function task(text) {
    const src = String(text).trim().replace(/\s+/g, ' ');
    const atEdge = m => m.index === 0 || m.index + m[0].length === src.length;
    let found = null;
    for (const m of src.matchAll(RANGE)) {
      const [, mark, h1, m1, h2, m2] = m;
      if (mark || m1 || m2 || atEdge(m)) { found = { m, time: hm(h1, m1), endTime: hm(h2, m2) }; break; }
    }
    if (!found) {
      for (const m of src.matchAll(SINGLE)) {
        const [, mark, h, min] = m;
        if (mark || min || m.index === 0) { found = { m, time: hm(h, min), endTime: '' }; break; }
      }
    }
    if (!found) return { title: src ? U.cap(src) : '', time: '', endTime: '' };
    const { m, time, endTime } = found;
    const title = (src.slice(0, m.index) + ' ' + src.slice(m.index + m[0].length))
      .replace(/\s+/g, ' ')
      .replace(/^[\s,:;–—-]+|[\s,:;–—-]+$/g, '');
    return { title: title ? U.cap(title) : '', time, endTime: endTime === time ? '' : endTime };
  }

  /** "mleko 2", "2x mleko", "mąka 1kg", "jajka 10 szt" → { name, qty } */
  const NUM = '\\d+(?:[.,]\\d+)?';
  const UNIT = '(?:x|szt\\.?|kg|dag|g|l|ml|op\\.?|opak\\.?)';
  const PREFIX = new RegExp(`^(${NUM})\\s*(${UNIT})?\\s+(.+)$`, 'i');
  const SUFFIX = new RegExp(`^(.+?)\\s+(x\\s*)?(${NUM})\\s*(${UNIT})?$`, 'i');
  const MODEL = /\p{Ll}\p{Lu}/u; // "iPhone", "PlayStation" — wielka litera w środku słowa
  const unit = u => (u && u.toLowerCase() !== 'x' ? ' ' + u.toLowerCase() : '');

  function item(text) {
    let name = String(text).trim().replace(/\s+/g, ' ');
    let qty = '';
    let m;
    if ((m = name.match(PREFIX))) { qty = m[1] + unit(m[2]); name = m[3]; }
    // "iPhone 15", "PlayStation 5": sama liczba po nazwie modelu to część nazwy, nie ilość ("iPhone x2" już tak).
    else if ((m = name.match(SUFFIX)) && (m[2] || m[4] || !MODEL.test(m[1]))) {
      qty = m[3] + unit(m[4]); name = m[1];
    }
    return { name: name ? U.cap(name) : '', qty };
  }

  /** Kategoria o danym id, a gdy nie ma takiej w zestawie — „Inne” (zawsze ostatnia). */
  const categoryById = (id, categories = CATEGORIES) => categories.find(c => c.id === id) || categories.at(-1);

  return { categoriesFor, categoryById, category, task, item };
})();
