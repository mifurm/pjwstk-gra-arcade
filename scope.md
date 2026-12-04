# Nokia Arcade — 14 telefonów i 11 gier

Lista 11 gier na wszystkich 14 telefonach: **Wąż**, **Tetris**, **Wilk i Zając**, **Space Impact**, **Breakout**, **Pong**,
**Wyścigi**, **Pary**, **Saper**, **Sokoban**, **Bantumi**. To wybór gier dobrze pasujących do małego LCD i klawiatury numerycznej,
nie lista gier fabrycznych ani historyczny ranking.

Pierwsze trzy gry zachowują zasady wersji 2, która powstała po audycie wersji 1 (patrz `docs/REVIEW.md`). Wersja 1 opisywała gry zbyt ogólnie i w dwóch miejscach
niezgodnie z oryginałem (ściany w Wężu, układ planszy w „Wilku i Zającu”). Poniżej każda gra ma trzy części:
**oryginał** (fakty ze źródeł), **zasady implementacji** (konkretne liczby, na które powołują się testy) oraz
**założenia i odstępstwa** (to, czego źródła nie podają albo co świadomie zmieniono).

## 0. Założenia wspólne

- **Ekran:** monochromatyczny LCD 84 × 48 px (jak w Nokia 3310). Wszystko rysowane pikselami z własnych czcionek
  bitmapowych 5×7 i 3×5 (z polskimi znakami). Żadnego antyaliasingu, żadnego `fillText`.
- **Telefon:** gry działają *wewnątrz* telefonu wzorowanego na Nokia 3310: klawisz Navi, klawisz C, klawisz przewijania ∧∨
  i klawiatura 1–9, *, 0, #. Menu „Gry” jest rysowane na ekranie LCD, tak jak w telefonie.
  Przełącznik „Wygląd telefonu” udostępnia **14 modeli z lat 1996–2002**: 3310, 6310, 5110, 6110, 3210, 7110, 8210, 8850,
  6210, 8250, 8310, 6510, 8110 i 6310i. Oryginalna grafika 3310 i 6310 pozostaje bez zmian; dodatkowe modele mają własne obrysy,
  detale i geometrię klawiszy, opisane w `src/skins.js` w układzie o szerokości 300 jednostek. 6310i współdzieli geometrię
  6310, ale ma odrębny identyfikator, złoto-grafitową kolorystykę Mistral Beige i niebieskie podświetlenie.
  Na 3310/5110/3210 są Navi i C; w pozostałych modelach lewy klawisz funkcyjny zastępuje Navi, prawy – C.
  Górna i dolna połowa rolki 7110 przewijają jak ∧∨. Słuchawki i przyciski zasilania są ozdobą, osłony 7110/8850/8110
  pozostają otwarte. Każdy model korzysta z tych samych **16 przycisków HTML**.
  Zmiana wyglądu nie resetuje gry, wyniku, opcji, pauzy ani dźwięku. Wybór jest zapamiętywany; `?phone=<model>` wybiera wygląd
  na jedną wizytę, nie nadpisując preferencji. Nieznane wartości są ignorowane (bez prawidłowej preferencji wraca 3310).
  Wszystkie modele pokazują ten sam LCD **84 × 48**, niezależnie od oryginalnej rozdzielczości. Palety: zielona (3310, 6310,
  5110, 6110, 3210, 7110, 6210, 8110), szara (8210, 8850, 8310), niebieska (8250), lodowoniebieska (6510, 6310i).
  To wizualne adaptacje, nie emulatory oprogramowania, podświetlenia ani fizycznej wielkości telefonów.
  Nowe modele zachowują szerokość min. **260 px**, jeśli pozwala na to szerokość okna; na krótkich ekranach strona przewija
  się zamiast pomniejszać klawisze i LCD. W krótkim oknie poziomym wszystkie telefony mają szerokość **280 px**.
  „Telefon z Matrixa” to **8110 z 1996**, nie 7110: rekwizyt filmowy miał przerobioną, samoczynnie wysuwaną osłonę.
  Wersja sklepowa 8110 miała ręczny slider; animacja mechanizmu i zasoby z filmu są poza zakresem.
- **Przepływ:** Menu „Gry” → ekran startowy gry (Nowa gra, opcje, rekord) → gra → pauza / koniec gry (wynik i rekord).
- **Klawisze** (nazwy klawiszy telefonu; klawiatura komputera jest do nich mapowana):

  | Klawisz telefonu | Menu / ekran startowy                 | W grze                                |
  |------------------|---------------------------------------|---------------------------------------|
  | Navi (Enter)     | wybierz                               | pauza / wznów                         |
  | C (Esc, Backspace)| wstecz                               | pauza; w pauzie: wyjście do ekranu startowego |
  | ∧ ∨ (↑ ↓)        | przewijanie                           | jak 2 / 8                             |
  | strzałki, WASD   | góra/dół: przewijanie; lewo/prawo: opcje | kierunki (2, 8, 4, 6)                |
  | 0–9              | menu: skróty 1–9, 0 = gra 10; start: 2/8 przewijanie, 4/6 opcje | zależnie od gry (Wilk: rogi 1/3/7/9) |
  | 5 (spacja)       | menu: gra 5                           | akcja (zrzut, strzał, start, odkrycie)|
  | *                | —                                     | Saper: flaga; Sokoban: cofnij ruch    |

- **Rekordy** są zapamiętywane w `localStorage` (osobno dla gry, a w Wilku i Zającu — osobno dla trybu A i B).
- **Dźwięk:** krótkie sygnały „piezo” (Web Audio, fala prostokątna), z przełącznikiem wł./wył. (domyślnie włączony,
  odtwarzany dopiero po pierwszym geście użytkownika).
- **Język:** polski (domyślny) i angielski, wybierane przez „Język / Language”. Tłumaczenie obejmuje stronę, opisy modeli,
  nazwy/opcje/pomoc gier, menu i napisy LCD, ustawienia dźwięku oraz etykiety i komunikaty dla czytników ekranu.
  Preferencja jest zapisywana osobno jako `arcade3310:language`; `?lang=en` / `?lang=pl` wybiera język na jedną wizytę bez
  nadpisywania preferencji. Nieobsługiwane wartości są ignorowane. Zmiana języka nie resetuje gry, czasu, ziarna, wyniku,
  opcji, pauzy ani dźwięku. Identyfikatory gier i rekordy są wspólne dla obu języków.
- **Determinizm:** cała losowość pochodzi z generatora z ziarnem (`?seed=123` w adresie), co umożliwia powtarzalne testy.
- **Czego NIE ma:** żadnych zasobów oryginalnych (ROM-ów, grafik, melodii); nazwa „Nokia” i kształt obudowy służą wyłącznie
  jako nieoficjalny hołd fanowski, bez logo „Connecting People”.

---

## 1. Wąż (Snake II)

### Oryginał (fakty)
- **Snake II** to gra fabryczna Nokia 3310. Sterowanie klawiszami 2/4/6/8.
- **9 poziomów** prędkości; *im wyższy poziom, tym więcej punktów za zjadane obiekty*.
- **Pięć labiryntów oraz tryb „bez labiryntu”.** Bez labiryntu **nie ma ścian: wąż wychodzi jednym brzegiem planszy i
  wraca drugim**. Labirynt 1 to ściana dookoła planszy; kolejne są coraz bardziej skomplikowane.
- **Bonus:** po zjedzeniu **pięciu** obiektów na krótko pojawia się bonus; im szybciej go zjesz, tym więcej punktów.

### Zasady implementacji
- Plansza **28 × 12 pól**, pole = 3 × 3 px, obszar gry y = 12…47 (pasek stanu u góry: wynik, poziom, pasek czasu bonusu).
- Wąż rysowany jako ciągła, 2-pikselowa „kreska” (segmenty 2×2 px połączone mostkami 1 px).
- Start: długość 4, głowa w polu (12, 6), kierunek: w prawo, **wąż rusza od razu** (jak w oryginale).
- Sterowanie: `2` góra, `8` dół, `4` lewo, `6` prawo. Zawracanie o 180° jest ignorowane (liczone względem ostatniego
  zakolejkowanego kierunku). Bufor: maks. 2 zakolejkowane skręty, aby szybkie skręty nie ginęły między krokami.
- **Poziom L (1–9)** — czas kroku w ms: `[240, 210, 185, 160, 140, 120, 105, 90, 75]`.
- **Labirynt M (0–5):** `0` = brak ścian, **zawijanie krawędzi**; `1` = ściana dookoła; `2–5` = własne układy o rosnącej
  trudności. Uderzenie w ścianę lub we własne ciało kończy grę. W labiryntach wszystkie wolne pola muszą być połączone, a
  odcinek startowy (wiersz 6, kolumny 9–20) musi być wolny.
- **Jedzenie:** zawsze jedno na planszy, na losowym wolnym polu. Wartość: **`7 × L`** punktów; wąż rośnie o 1 pole.
- **Bonus:** po każdym 5. zjedzonym jedzeniu pojawia się bonus (2 × 2 pola, na wolnym miejscu) na **28 kroków** z paskiem
  czasu w pasku stanu. Wartość: **`L × (10 + 3 × pozostałe_kroki)`**. Bonus **nie** wydłuża węża. Po upływie czasu znika.
- Koniec gry: kolizja albo wypełnienie wszystkich wolnych pól (wygrana).
- Zdarzenia dla dźwięku: `eat`, `bonus-spawn`, `bonus-eat`, `bonus-expire`, `crash`, `win`.

### Założenia i odstępstwa
- Dokładne wartości punktów, czas bonusu i kształty labiryntów 2–5 nie są publicznie udokumentowane — to nasze projekty
  (zasada „wyższy poziom = więcej punktów” i „szybszy bonus = więcej punktów” jest zachowana).
- Bonus nie wydłuża węża — założenie projektowe.

---

## 2. Tetris

### Oryginał (fakty)
- Tetris **nie był grą fabryczną Nokia 3310** (telefon miał m.in. Snake II, Space Impact i Pairs II). Zgodnie z zamówieniem
  jest to dodatkowa gra w tej samej oprawie; zasady są klasyczne (wytyczne Tetris Guideline).

### Zasady implementacji
- Plansza **10 × 20**, pole = 2 × 2 px, pole gry w lewej części ekranu, panel boczny po prawej (wynik, linie, poziom,
  podgląd następnego klocka), cały tekst czcionką 3×5.
- 7 tetromino (I, O, T, S, Z, J, L), losowanie **„7-bag”**; obrót wg **SRS** (z tabelami „wall kick” dla J/L/S/T/Z oraz I; O
  się nie obraca). Klocek pojawia się u góry, wyśrodkowany.
- Klawisze: `4` / `6` w lewo / w prawo (przytrzymanie = autopowtarzanie), `2` lub `3` obrót w prawo, `1` obrót w lewo,
  `8` szybkie opadanie (przytrzymanie = autopowtarzanie), `5` **twardy zrzut**.
- **Poziom początkowy 0–9** (opcja). Poziom rośnie co 10 usuniętych linii: `level = max(start, floor(linie / 10))`.
- Czas opadania o jeden wiersz w ms (poziomy 0…9, 10–12, 13+): `[800, 720, 640, 560, 480, 400, 320, 240, 160, 100]`, `80`, `60`.
- **Blokada klocka (lock delay): 500 ms** po dotknięciu podłoża; udany ruch lub obrót zeruje licznik (maks. 15 razy na klocek).
- **Punktacja:** 1/2/3/4 linie = `40 / 100 / 300 / 1200 × (poziom + 1)`; szybkie opadanie `+1` za wiersz; twardy zrzut `+2` za wiersz.
- **Usuwanie linii** z animacją migania (4 × 80 ms); w tym czasie wejście jest ignorowane, a grawitacja wstrzymana.
- Koniec gry: nowy klocek nie mieści się na planszy.
- Zdarzenia dla dźwięku: `move`, `rotate`, `lock`, `drop`, `clear` (z liczbą linii), `level`, `over`.

### Założenia i odstępstwa
- Brak funkcji „hold” i „ghost” (nie ma ich w klasycznych wersjach na małe ekrany). Brak combo i back-to-back.
- Tabela prędkości jest zbliżona do wersji NES, nie jest z niej kopiowana.

---

## 3. Wilk i Zając (Elektronika IM-02 „Nu, pogodi!”)

### Oryginał (fakty)
- Elektronika IM-02 „Ну, погоди!” (1984) to nieoficjalny klon Nintendo Game & Watch **EG-26 Egg**; ekran segmentowy o stałym układzie.
- **Cztery kury** na **czterech** grzędach znoszą jajka, które **staczają się czterema lotkami** (po dwa z lewej i z prawej
  strony, górny i dolny). **Wilk** z koszykiem ma **cztery pozycje**, po jednej naprzeciw każdego lotka.
- Złapane jajko: **+1 punkt**. Tempo rośnie z wynikiem, a **po każdej pełnej setce nieco zwalnia**.
- Upadek jajka = **punkt karny** (obrazek kurczaka). Jeśli **Zając wygląda z okienka domku w lewym górnym rogu**, kara wynosi
  **pół punktu** (kurczak miga). **Przy 200 i 500 punktach kary są zerowane.** Trzy punkty karne (3–6 jajek) kończą grę.
- Po **999** punktach gra zaczyna od 0 (kary nie są zerowane), z mniejszym zwolnieniem niż na starcie, ale szybciej niż
  w pierwszym przebiegu; 3 krótkie sygnały. Rekord pozostaje 999.
- **Gra A:** jajka toczą się jednocześnie tylko po **trzech** lotkach; nieużywany lotek zależy od kar: 0 → dolny lewy;
  0,5–1 → dolny prawy; 1,5–2 → górny lewy; 2,5 → górny prawy. **Gra B:** wszystkie cztery lotki. Po zerowaniu kar nieużywanym
  lotkiem znów jest dolny lewy (zmiana następuje, gdy skończą się jajka na tym lotku).
- Urządzenie jest też zegarkiem z budzikiem (poza zakresem).

### Zasady implementacji
- Lotki (i pozycje wilka) numerowane: `0` górny lewy, `1` dolny lewy, `2` górny prawy, `3` dolny prawy.
- Sterowanie: `1` = górny lewy, `7` = dolny lewy, `3` = górny prawy, `9` = dolny prawy (rogi klawiatury telefonu);
  `4` / `6` = strona lewa / prawa (wysokość bez zmian), `2` / `8` = góra / dół (strona bez zmian).
- Jajko ma **5 pozycji** na lotku (0…4); co krok przesuwa się o jedną. Na kroku wyjścia poza pozycję 4: jeśli wilk stoi
  przy tym lotku → **złapane**, w przeciwnym razie → **rozbite** (kara).
- **Kara:** `+1,0` albo `+0,5`, jeśli w tym kroku widoczny jest Zając. Zerowanie kar w chwili osiągnięcia **200** i **500** pkt.
  Koniec gry przy karze **≥ 3,0**.
- **Zając:** pojawia się w okienku domku w losowych odstępach (co 20–40 kroków, widoczny przez 12 kroków).
- **Lotki w trybie A:** nieużywany lotek wyliczany z kar jak wyżej (dotyczy *nowo losowanych* jajek).
- **Losowanie jajek:** co `spawnEvery` kroków (zmniejsza się z wynikiem), na losowym aktywnym lotku, którego dwie pierwsze
  pozycje są wolne; jednocześnie najwyżej 4 jajka (tryb A: 3).
- **Tempo (ms na krok):** tryb A start `700`, tryb B start `560`; malejące wraz z wynikiem wewnątrz każdej setki, z
  **podskokiem ≥ 5 %** przy każdej pełnej setce; minimum `160` (A) / `130` (B). Po 999 pkt. nowy przebieg („lap”) jest szybszy
  niż pierwszy. (Dolny limit tempa zjada podskok setek dopiero od 3. przebiegu, czyli po ok. 2 000 punktach.)
- **Wygląd (84 × 48):** dom z okienkiem (Zając) w lewym górnym rogu (x 0–19, y 0–11); wynik 3-cyfrowy czcionką 5×7 w prawym
  górnym rogu; ikony kurczaków (kar) pośrodku u góry (pełne / połówkowe migające); **cztery kury po obu stronach** (górna i dolna
  po lewej i prawej, x 1–10 oraz x 73–82); cztery **pochyłe lotki** schodzące ku środkowi (punkty chwytu ok. x = 30 oraz x = 53);
  **Wilk w środku** (x ≈ 36–48) zwrócony w stronę wybranego lotka, z koszykiem w górnej albo dolnej pozycji; linia ziemi na dole,
  na której pojawia się **rozbite jajko** (ok. 0,8 s) przy lotku, z którego spadło.
- Zdarzenia dla dźwięku: `tick`, `catch`, `miss` (z flagą `half`), `hare-in`, `hare-out`, `penalty-reset`, `lap`, `over`.

### Założenia i odstępstwa
- Dokładne tempo, rozkład losowania jajek i kształt grafiki są nasze (oryginał jest zamkniętym układem; grafika kopiowana nie jest).
- Zegar i budzik (przycisk „Время”) pominięte.
- Wersja przeglądarkowa ma 84 × 48 px pikselowy LCD zamiast stałych segmentów — to świadoma adaptacja do stylu 3310.

---

## 4. Space Impact

Własna adaptacja poziomej strzelanki w stylu gier telefonicznych, nie odtworzenie oryginalnych poziomów czy zasobów.

- Statek **7 × 5 px** porusza się klawiszami `2/4/6/8` po **2 px**; jego pozycja jest ograniczona do x = 1…75, y = 10…42.
- `5` strzela pociskiem **2 × 2 px**; przerwa między strzałami **200 ms**, najwyżej **5 pocisków** na ekranie.
  Przytrzymanie klawisza jest obsługiwane przez telefon.
- Krok symulacji **40 ms**: pocisk przesuwa się o 3 px w prawo, wróg **6 × 5 px** o 1 px w lewo.
- Pierwszy wróg po **15 krokach**; potem co `max(9, 30 - 5 × (trudność - 1) - 2 × (poziom - 1))` kroków.
  Poziom rośnie co **10 zestrzeleń**. Trudność startowa: **1–3**.
- **3 życia**. Zderzenie lub przepuszczenie wroga zabiera życie; po trafieniu ochrona przez **1 000 ms**.
- Zestrzelenie: **10 punktów**, wybuch widoczny przez **320 ms**. Utrata wszystkich żyć kończy grę.

## 5. Breakout

Własna adaptacja klasycznego zbijania cegieł.

- **3 plansze**, każda ma **24 cegły** (8 kolumn × 3 wiersze). Można wybrać planszę początkową **1–3**.
- Paletka **16 × 3 px** u dołu; `4/6` przesuwają ją o **3 px**. `5` lub `2` wypuszcza piłkę.
- Piłka **2 × 2 px** przesuwa się o 1 px w obu osiach co **40 / 30 / 20 ms** na kolejnych planszach.
  Odbija się od boków, sufitu, cegieł i paletki; miejsce trafienia w paletkę wybiera stronę odbicia.
- Cegła: **10 × numer planszy** punktów. Usunięcie wszystkich cegieł otwiera następną planszę z piłką gotową do startu.
- **3 życia**. Piłka wypadająca dołem wraca na paletkę; cegły i wynik pozostają.
  Gra kończy się po utracie żyć albo wyczyszczeniu planszy 3.

## 6. Pong

Własna adaptacja tenisa z paletkami przeciwko komputerowi.

- Mecz do **5 punktów**. `2/8` przesuwają lewą paletkę o **3 px**, w zakresie y = 9…37.
  Obie paletki mają **2 × 10 px**, piłka **2 × 2 px**.
- Trudność **1–3**: krok piłki **40 / 30 / 20 ms**; komputer przesuwa się o 1 px co **4 / 3 / 2 kroki**,
  tylko gdy piłka leci w jego stronę.
- Po wyjściu piłki poza boczną krawędź przeciwnik zdobywa punkt. Po punkcie serwis po **15 krokach**;
  `5` pomija oczekiwanie. Pierwszy serwis jest skierowany do gracza.
- Rekord: **100 punktów za zdobyty punkt meczu + 1 za własne odbicie**. Mecz kończy się wygraną lub przegraną.

## 7. Wyścigi

Własny zręcznościowy wyścig z ruchem ulicznym.

- **3 pasy**, `4/6` zmieniają pas o jeden; nie można wyjechać poza drogę. Samochody mają **7 × 9 px**.
- Jedno zderzenie kończy grę. Startowy pas gracza: środkowy.
- Pierwsze auto po **12 krokach**, kolejne co **18 kroków**, na losowym pasie; auta przesuwają się o 1 px na krok.
- Trudność **1–3**: krok początkowo **80 / 60 / 40 ms**, krótszy o **5 ms** co **300 px** dystansu, minimum **25 ms**.
- **1 punkt za px dystansu + 25 za minięte auto**. Auta opuszczające dolną krawędź są rysowane częściowo, bez wyjścia poza LCD.

## 8. Pary

Własna gra pamięciowa w stylu Pairs II.

- Wybór **6 par** (4 × 3 karty) lub **8 par** (4 × 4); każdy z symboli występuje dokładnie dwa razy, talia jest tasowana z ziarnem.
- `2/4/6/8` wybierają kartę z zawijaniem na brzegach, `5` odkrywa. Nie można ponownie odkryć tej samej karty ani dopasowanej pary.
- Niedopasowane karty są widoczne przez **800 ms**; w tym czasie można przesuwać kursor, ale nie odkryć trzeciej karty.
- Dopasowana para pozostaje widoczna. Każde odkrycie drugiej karty to jedna próba.
- **100 punktów za parę**, po znalezieniu wszystkich: bonus `10 × max(0, 18 - próby)` i koniec gry.
  Rekordy są osobne dla 6 i 8 par.

## 9. Saper

Własna adaptacja klasycznego Sapera.

- Plansza **8 × 5 pól**; wybór **5 / 8 / 10 min**, osobne rekordy dla każdej liczby min.
- `2/4/6/8` przesuwają kursor z zawijaniem, `5` odkrywa pole, `*` przełącza flagę na nieodkrytym polu.
  Flaga blokuje odkrycie; nie ma limitu liczby flag (licznik pozostałych min może być ujemny).
- Miny są losowane dopiero przy pierwszym odkryciu. Wybrane pole i wszyscy jego sąsiedzi (**obszar do 3 × 3**) są bezpieczni.
- Liczba na odkrytym polu oznacza miny w ośmiu sąsiadach; puste pola automatycznie odkrywają połączony obszar i jego obrzeże,
  z pominięciem flag.
- `5` na odkrytym polu otwiera nieoznaczonych sąsiadów, gdy liczba flag odpowiada liczbie na polu (chording).
  Błędne flagi mogą wtedy spowodować wybuch.
- **5 punktów za bezpieczne pole + 100 za wygraną**. Odkrycie miny kończy grę przegraną; odkrycie wszystkich bezpiecznych pól — wygraną.

## 10. Sokoban

Pięć własnych, ręcznie zaprojektowanych łamigłówek, nie kopie poziomów z oryginalnej gry.

- Plansze **10 × 7 pól**; opcja startu na etapie **1–5**. Brak losowości.
- `2/4/6/8` przesuwają postać o pole lub pchają jedną skrzynię. Nie można ciągnąć skrzyni, pchać dwóch naraz ani wejść w ścianę.
- Licznik ruchów rośnie tylko po udanym ruchu. `*` cofa do **64 ruchów**, łącznie z pozycjami skrzyń i licznikami ruchów/pchnięć.
- Ustawienie wszystkich skrzyń na celach daje **100 + max(0, 50 - ruchy)** punktów.
  Rozwiązana plansza pozostaje przez **600 ms**; w tym czasie ruchy są blokowane, a następnie otwiera się kolejny etap.
- Historia cofania i liczniki etapu są zerowane przy zmianie planszy, wynik pozostaje. Rozwiązanie etapu 5 kończy grę wygraną.
  Zablokowaną skrzynię można cofnąć, a nową grę uruchomić przez standardową pauzę i ekran startowy telefonu.

## 11. Bantumi

Wariant Kalah dla jednego gracza przeciwko telefonowi, inspirowany rodzajem gier mancala Bantumi.

- Plansza ma **6 dołków po 4 kamienie po każdej stronie** oraz dwa magazyny. Dołki gracza są u dołu, przeciwnika
  u góry. `4/6` wybierają niepusty dołek, a `5` rozsypuje jego kamienie przeciwnie do ruchu wskazówek zegara.
- Kamienie omijają magazyn przeciwnika. Lądowanie we własnym magazynie daje dodatkowy ruch. Lądowanie ostatnim
  kamieniem w pustym własnym dołku zabiera kamień z tego dołka i wszystkie kamienie z dołka naprzeciwko.
- Telefon wykonuje ruch po **500 ms**. Poziom 1 wybiera losowo, poziom 2 ocenia natychmiastowy zysk i dodatkowy ruch,
  poziom 3 przeszukuje cztery kolejne ruchy. Remisy w ocenie są rozstrzygane deterministycznym generatorem z ziarnem.
- Gdy jedna strona nie ma kamieni w dołkach, pozostałe kamienie trafiają do odpowiedniego magazynu. Wygrywa większy
  magazyn; wynik rekordu to liczba kamieni w magazynie gracza. Rekordy są osobne dla poziomów 1–3.

---

## 12. Źródła (wyłącznie do wglądu, nic nie jest kopiowane)

- StrategyWiki, „Snake II” (poziomy, labirynty, zawijanie krawędzi, bonus po 5 obiektach).
- game-im02.ru, „Игра Электроника «Ну, Погоди!» (ИМ-02)” oraz lyceum2museum.ru („Игры”) — zasady Nu, pogodi!
  (lotki, tryby A/B, kara 0,5 przy Zającu, zerowanie kar przy 200/500, pętla po 999).
- HandWiki, „Nokia 3310” oraz instrukcja Nokia 3310 (klawisz Navi, C, przewijanie; ekran 84 × 48).
- Zdjęcia poglądowe z Wikimedia Commons (CC BY-SA 4.0): *Nokia 3310 – Front.jpg*, *Nu Pogodi! Game Handheld (Front).png* —
  użyte wyłącznie jako odniesienie do układu, nie są częścią projektu.
- Zdjęcie *Nokia 3310 blue.jpg* z Wikimedia Commons (autor: Michael Brandtner, domena publiczna): z niego odrysowano wektorowo
  kontury i nadruki telefonu 3310 (korpus, pierścień, klawisze C, Navi i przewijania, klawiaturę, napis, okno ekranu); same
  zdjęcie nie jest częścią projektu.
- Zdjęcia poglądowe Nokii 6310i z Wikimedia Commons (CC BY-SA 3.0 lub domena publiczna): *Nokia 6310i.jpg*, *Nokia6310i.JPG*,
  *N6310i gross.jpg* — użyte wyłącznie jako odniesienie do proporcji i układu klawiszy; grafika telefonu jest narysowana od zera
  i żadne zdjęcie nie jest częścią projektu.
- Daty i wygląd dodatkowych modeli: [5110](https://en.wikipedia.org/wiki/Nokia_5110),
  [6110](https://en.wikipedia.org/wiki/Nokia_6110), [3210](https://en.wikipedia.org/wiki/Nokia_3210),
  [7110](https://en.wikipedia.org/wiki/Nokia_7110), [8210](https://en.wikipedia.org/wiki/Nokia_8210),
  [8850](https://en.wikipedia.org/wiki/Nokia_8850), [6210](https://en.wikipedia.org/wiki/Nokia_6210),
  [8250](https://en.wikipedia.org/wiki/Nokia_8250), [8310](https://en.wikipedia.org/wiki/Nokia_8310),
  [6510](https://en.wikipedia.org/wiki/Nokia_6510) — opisy i fotografie referencyjne na stronach Wikipedii/Wikimedia Commons.
  6110 zapowiedziano w grudniu 1997, ale trafił do sprzedaży w 1998 (rok podawany w selektorze).
  Grafiki dodatkowych telefonów są własnymi interpretacjami wektorowymi, nie odrysowanymi zdjęciami.
  Zdjęcia nie są dołączone do aplikacji; wybór kolorów obudów i palety LCD służą czytelności oraz rozróżnianiu modeli.
- [Mobile Phone Museum — Nokia 8110](https://www.mobilephonemuseum.com/phone-detail/nokia-8110): rok 1996, wygięta obudowa,
  slider oraz rozróżnienie telefonu sklepowego i zmodyfikowanego rekwizytu z filmu *Matrix*. Zdjęcia muzealne służyły wyłącznie
  jako odniesienie do kształtu, nie są częścią aplikacji.
- [Nokia 6310i](https://en.wikipedia.org/wiki/Nokia_6310i): model z 2002, niebieskie podświetlenie i obudowa blisko spokrewniona
  z 6310. Wariant Mistral Beige jest przedstawiony na zdjęciu referencyjnym *Nokia 6310i.jpg* z Wikimedia Commons.
