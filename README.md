# Planer – dzień i listy

Prosta aplikacja do planowania dnia i prowadzenia list (zakupy, rzeczy do spakowania…).
Działa w przeglądarce na komputerze i telefonie. Nie wymaga instalowania niczego ani budowania.

**Aplikacja online: https://zar0wek.github.io/planer/** — działa też bez internetu.

**Na iPhonie:** otwórz adres w Safari → **Udostępnij** → **Do ekranu początkowego**.
**Na Androidzie:** otwórz adres w Chrome → menu **⋮** → **Zainstaluj aplikację**.

Dane (zadania, listy, plan tygodnia) są zapisywane tylko na danym urządzeniu, w przeglądarce.
Przeniesienie na inne urządzenie lub adres: **⋯ → Zapisz kopię zapasową**, a tam **⋯ → Wczytaj kopię zapasową**.

## Praca nad aplikacją

**Uruchomienie na komputerze:** otwórz `index.html` w przeglądarce albo uruchom serwer w tym folderze:

```sh
python3 -m http.server 8000
# komputer: http://localhost:8000  (tu działa też tryb offline)
# telefon w tej samej sieci Wi‑Fi: http://<IP-komputera>:8000
#   (bez trybu offline — przeglądarki pozwalają na niego tylko przez https albo localhost)
```

**Publikacja:** wysyłasz zmiany na gałąź `main` (`git push`), a GitHub Pages aktualizuje stronę w ok. minutę.
**Przy każdej publikacji podbij numer `CACHE` w `sw.js`** (np. `planer-v3` → `planer-v4`) — zmiana tego pliku to sygnał
dla zainstalowanych aplikacji, że jest nowa wersja: przy otwarciu lub powrocie do aplikacji pobierają ją i same się przeładowują
(w trakcie pisania — dopiero po wyjściu z aplikacji). Pliki są pobierane z pominięciem 10-minutowej pamięci przeglądarki,
którą ustawia GitHub Pages. Po dodaniu lub usunięciu pliku zaktualizuj też listę `ASSETS` w `sw.js`.

## Funkcje

**Dzień**
- pasek tygodnia z kropkami w kolorach kategorii (szara = wszystko zrobione); przełączanie dni strzałkami,
  przesunięciem palca lub klawiszami ←/→
- karta **Najbliższe** (tylko dziś): kolejne zadania z godziną i oś czasu od teraz
- **kategorie z kolorami** (na start Praca, Dom, Zakupy, Zdrowie, Inne): kolorowe kafelki i filtry nad zadaniami;
  nazwy i kolory zmienia się przyciskiem ✎ albo w ⋯ → Kategorie zadań. Zadanie bez kategorii jest szare
- dodawanie: na telefonie okrągły **+**, na komputerze pole nad zadaniami
- szybkie dodawanie: `14:30 dentysta`, `spotkanie o 9:00 z Kasią`, `8 bieganie` (sama liczba = pełna godzina) — godzina ustawi się sama
- zakresy godzin: `8-16 praca`, `praca 08:00 - 16:00`, `od 8 do 16 praca` → zadanie „08:00–16:00”; w edycji pola **Od** i **Do**
  (sama liczba bez minut liczy się jako godzina tylko na początku, ze słowem „o/od/godz.” albo jako zakres na końcu — „kup 2-3 jabłka” zostaje bez godziny)
- harmonogram (zadania z godziną) i zadania bez godziny, oznaczenia „Teraz” (zadanie w toku) i „Następne”, pasek postępu
- zaległe zadania z poprzednich dni → „Przenieś na dziś”, „Przenieś niezrobione na jutro”
- edycja: nazwa, dzień, godzina, notatka; usuwanie z opcją **Cofnij**
- **import kalendarza** (⋯ → Importuj kalendarz): pliki `.ics` z Google, Apple, Outlooka albo ZIP z Google; wybór okresu od–do,
  podgląd z odznaczaniem. Wydarzenia cykliczne i kilkudniowe stają się osobnymi zadaniami, miejsce i opis trafiają do notatki,
  przeszłe są od razu zrobione, a ponowny import pomija to, co już jest (przesunięte pokazuje jako „Zmienione”)

**Kalendarz**
- cały miesiąc i zadania wybranego dnia; na telefonie kropki, na szerokim ekranie nazwy zadań w kratkach

**Komputer** (okno od 900 px): z lewej menu i mały kalendarz; od 1240 px na widoku Dzień także prawa kolumna
z wybraną listą (można odhaczać i dopisywać) i zadaniami na najbliższe 30 dni

**Listy**
- cztery rodzaje list: *Zakupy* (z działami sklepu), *Pakowanie* (z kategoriami i szablonem), *Plan wyjazdu* (podzielony na dni) i *Zwykła lista*
- szybkie dodawanie z ilością: `mleko 2`, `2x mleko`, `mąka 1kg`, `jajka 10 szt`
- szybkie usuwanie: **✕** po prawej stronie pozycji (z opcją **Cofnij**); dotknięcie nazwy otwiera edycję
- automatyczny dział (Nabiał, Pieczywo, Chemia…), a ręczna zmiana działu jest zapamiętywana dla produktu
- podpowiedzi często kupowanych produktów, sekcja „W koszyku”, „Wyczyść”, „Odznacz wszystko”
- wysyłanie listy jako tekst (np. SMS-em do osoby, która idzie na zakupy)
- lista zakupów ma dwa widoki: **Cała lista** (po działach sklepu) i **Plan tygodnia** — przy każdym dniu
  pole na obiad, a pod nim składniki; składniki to zwykłe pozycje listy, więc widać je też na całej liście
  (z oznaczeniem dnia, np. „Pon”). Dzień pozycji można zmienić w jej edycji; „Wyczyść plan tygodnia” w menu listy
- **zapamiętane dania:** składniki dodane pod obiadem (np. „Spaghetti”) zapamiętują się dla tego dania; gdy następnym razem
  wpiszesz to danie w dniu bez składników, dodadzą się same (z opcją Cofnij). Nazwy dań podpowiadają się przy wpisywaniu.
  Pamięć tylko dopisuje składniki; przegląd i usuwanie: menu listy → „Zapamiętane dania”
- **pakowanie:** nowa lista od razu wypełnia się rzeczami z szablonu (z opcją Cofnij); kategorie (dokumenty, ubrania, kosmetyki,
  leki, elektronika) rozpoznają się same. Szablon jest jeden, wspólny; w menu listy: „Dodaj brakujące rzeczy z szablonu”,
  „Zapisz tę listę jako szablon”, „Edytuj szablon”. „Odznacz wszystko” przydaje się przy pakowaniu w drogę powrotną
- **plan wyjazdu:** karty dni z tytułem (np. miejsce) i punktami planu; `10:00 muzeum` ustawia godzinę, a punkty układają się według godzin.
  Dni można dodawać i usuwać (punkty usuniętego dnia trafiają do „Pomysłów”), data pierwszego dnia jest opcjonalna.
  Punkt ma też notatkę; w edycji przenosi się go do innego dnia

**Ogólne:** wygląd do wyboru w **⋯ → Wygląd**: 6 kolorów (domyślnie pastelowy róż) i tryb jasny / ciemny / jak telefon, zapamiętywane na urządzeniu; kopia zapasowa JSON (eksport/import), działanie offline (PWA), skrót `N` – nowa pozycja.

## Architektura

```
index.html            szkielet: górny pasek i zakładki (na komputerze lewa kolumna), <main id="view">, prawa kolumna, „+”, okno (dialog), toast
style.css             wygląd (zmienne CSS = motyw jasny/ciemny), najpierw telefon, potem komputer
manifest.webmanifest  dane do instalacji jako aplikacja (nazwa, ikony, kolory)
sw.js                 service worker: pamięć podręczna plików → działa bez internetu
icons/                ikony aplikacji (SVG + PNG dla iPhone/Android)
js/
  theme.js            wybór koloru i trybu jasny/ciemny (wczytywany pierwszy; nowy kolor = wpis tutaj + zmienne w style.css)
  utils.js            daty (zawsze lokalne RRRR-MM-DD), escapowanie HTML, liczba mnoga
  parse.js            „inteligentne” wpisywanie: godzina w zadaniu, ilość w produkcie, dział sklepu
  store.js            STAN + ZAPIS: jedyne miejsce, które zmienia dane (localStorage)
  views/tasks.js      wspólne dla zadań: kafelek, kropki, siatka miesiąca, pole dodawania, okno zadania i kategorii
  views/day.js        widok Dzień
  views/calendar.js   widok Kalendarz
  views/side.js       boczne kolumny na komputerze: mały kalendarz, lista, nadchodzące dni
  views/trip.js       treść planu wyjazdu (dni, punkty, pomysły); używa jej views/lists.js
  views/lists.js      widok Listy (przegląd + szczegóły listy)
  ics.js              czytanie plików .ics i ZIP: strefy czasowe, powtarzanie, wyjątki
  import.js           okno importu kalendarza (okres, podgląd, wybór)
  app.js              router (#/dzien/2026-12-24, #/kalendarz/2026-12-24, #/listy/<id>, #/listy/<id>/tydzien), zdarzenia, okna, toasty, PWA
```

Przepływ danych jest jednokierunkowy:

```
kliknięcie / wpis → widok woła akcję Store (np. Store.addItem) → Store zapisuje i powiadamia
                  → App.render() rysuje aktywny widok od nowa (z zachowaniem fokusu i wpisywanego tekstu)
```

Każdy widok to obiekt `{ render(args) → HTML, action(name, el), submit(name, form), input?(name, el), swipe?, key?, date?(), add?() }`
(`date` = wybrany dzień dla małego kalendarza, `add` = co robi przycisk „+”).
Przy przerysowaniu wpisany tekst zachowują tylko pola z atrybutem `data-draft` (pola „dodaj…”).
Nowa sekcja (np. „Notatki”, „Tydzień”) = nowy plik w `js/views/` + jedna linijka w `VIEWS` w `app.js`.

**Model danych** (`localStorage['planer.v1']`):

```js
{
  version: 1,
  tasks:  [{ id, title, date: '2026-12-21', time: '08:00' | '', endTime: '16:00' | '', note, category: 'praca' | '', done, createdAt, doneAt,
             src? }],  // src: identyfikator wydarzenia z importu kalendarza
  categories: [{ id: 'praca', name: 'Praca', color: 'niebieski' }],  // kolory: CATEGORY_COLORS w store.js i .cat-* w style.css
  lists:  [{ id, name, kind: 'shopping' | 'packing' | 'trip' | 'checklist', createdAt,
             meals: ['Spaghetti', '', …],   // plan tygodnia: 7 tekstów, 0 = poniedziałek
             items: [{ id, name, qty, category, day: 0..6 | null, done, addedAt, doneAt }],
             // tylko kind 'trip': start: '2026-12-26' | '', days: ['Kraków', ''] (tytuły dni), a w items: time, endTime, note
          }],
  memory: { 'mleko': { name: 'Mleko', category: 'nabial', count: 7, last } },  // podpowiedzi i działy
  recipes: { 'spaghetti': { name: 'Spaghetti', items: [{ name: 'Makaron', qty: '' }], count, last } },  // zapamiętane dania
  packing: [{ name: 'Paszport', qty: '', category: 'dokumenty' }]  // szablon pakowania
}
```

Synchronizacja między urządzeniami będzie wymagała zmiany tylko w `store.js` (`load`/`persist`) — widoki zostają bez zmian.

## Plan rozwoju

| Etap | Co | Jak |
|---|---|---|
| **1. Wersja wstępna** ✅ | Dzień + Listy, dane w przeglądarce | czysty HTML/CSS/JS, bez budowania |
| **2. Na telefonie** ✅ | adres www, ikona na ekranie iPhone'a, offline | GitHub Pages: https://zar0wek.github.io/planer/ (publikacja z gałęzi `main`); w Safari „Do ekranu początkowego” |
| **3. Konto i synchronizacja** | te same dane na telefonie i komputerze, **wspólna lista zakupów** z drugą osobą na żywo | Supabase (baza + logowanie + realtime, darmowy plan); localStorage zostaje jako pamięć offline |
| **4. Przypomnienia** | powiadomienie przed zadaniem | Web Push — na iPhonie działa dla aplikacji dodanej do ekranu (iOS 16.4+); wymaga backendu z etapu 3 |
| **5. Widget na iPhone** | dzisiejsze zadania / lista zakupów na ekranie głównym | szybko: aplikacja **Scriptable** (widget w JS czyta dane z API Supabase); docelowo: opakowanie w **Capacitor** + widget w Swift (WidgetKit) → wymaga Xcode i konta Apple Developer (99 USD/rok) do App Store |
| **Pomysły** | zadania cykliczne, widok tygodnia, przeciąganie kolejności, szablony list, Siri przez Skróty, podzadania z postępem, zadania bez daty („Kiedyś”), wyszukiwarka | |
