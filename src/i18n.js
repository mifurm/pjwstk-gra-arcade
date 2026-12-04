export const LANGUAGES = ['pl', 'en'];

const COPY = {
  pl: {
    page: {
      title: 'Nokia 3310 i klasyki · 14 telefonów · 11 gier retro',
      description: '11 gier retro i 14 klasycznych telefonów Nokia z lat 1996–2002, w tym 8110 znana z filmu Matrix, 3310, 6310 i 6310i. Nieoficjalny projekt fanowski.',
      subtitle: '14 telefonów · 11 gier retro',
      language: 'Język / Language',
      appearance: 'Wygląd telefonu',
      model: 'Model telefonu',
      controls: 'Sterowanie',
      settings: 'Ustawienia',
      help: 'Pomoc i ustawienia',
      catalogue: 'Lista 11 gier',
      games: 'Gry dostępne na wszystkich modelach',
      rocker: 'Klawisz przewijania',
      keypad: 'Klawiatura telefonu',
      keyboard: 'Po naciśnięciu Tab klawisze telefonu zachowują się jak zwykłe przyciski: Enter lub Spacja naciska klawisz, który ma fokus.',
      legal: 'Nieoficjalny projekt edukacyjny i fanowski. Nokia i nazwy modeli są znakami towarowymi ich właścicieli; gry napisano od zera, bez zasobów oryginalnych. Zasady gier opisano w ',
      soundOn: 'Dźwięk: wł.',
      soundOff: 'Dźwięk: wył.',
      phone: (model) => `Telefon w stylu Nokia ${model}`,
    },
    keys: {
      navi: 'Klawisz Navi: wybierz, pauza',
      clear: 'Klawisz C: wstecz, pauza',
      leftSoft: 'Lewy klawisz funkcyjny: wybierz, pauza',
      rightSoft: 'Prawy klawisz funkcyjny: wstecz, pauza',
      up: 'Przewiń w górę',
      down: 'Przewiń w dół',
      rollerUp: 'Rolka Navi: przewiń w górę',
      rollerDown: 'Rolka Navi: przewiń w dół',
      digits: {
        1: '1: Wąż, lub lewy górny róg w grze Wilk i Zając',
        2: '2: Tetris, lub w górę',
        3: '3: Wilk i Zając, lub prawy górny róg',
        4: '4: Space Impact w menu, w lewo w grze',
        5: '5: Breakout w menu, akcja w grze (Tetris: twardy zrzut)',
        6: '6: Pong w menu, w prawo w grze',
        7: '7: Wyścigi w menu, lewy dolny róg w grze Wilk i Zając',
        8: '8: Pary w menu, w dół w grze',
        9: '9: Saper w menu, prawy dolny róg w grze Wilk i Zając',
        '*': 'Gwiazdka',
        0: '0: Sokoban w menu; Bantumi otwierasz przewijaniem',
        '#': 'Kratka',
      },
    },
    shell: {
      games: 'GRY', select: 'WYBIERZ', newGame: 'NOWA GRA', best: 'REKORD', paused: 'PAUZA', score: 'WYNIK',
      resumeHint: 'NAVI  DALEJ', quitHint: 'C  WYJDŹ', gameOver: 'KONIEC GRY', newBest: 'NOWY REKORD!', replayHint: 'NAVI  JESZCZE RAZ',
      menuAnnouncement: (title, index, total) => `Menu gier. ${title}, pozycja ${index} z ${total}.`,
      startAnnouncement: (title) => `${title}. Nowa gra.`,
      playAnnouncement: (title) => `${title}. Start.`,
      pausedAnnouncement: 'Pauza.',
      resumedAnnouncement: 'Wznowiono.',
      overAnnouncement: (score, record) => `Koniec gry. Wynik ${score}.${record ? ' Nowy rekord!' : ''}`,
      newGameAnnouncement: 'Nowa gra.',
      menuLabel: (title) => `Ekran telefonu: menu gier, wybrana gra ${title}.`,
      startLabel: (title) => `Ekran telefonu: ${title}, ekran startowy.`,
      playLabel: (title, description) => `Ekran telefonu: ${title}. ${description}`,
      pauseLabel: (title, description) => `Ekran telefonu: ${title}, pauza. ${description}`,
      overLabel: (title, score) => `Ekran telefonu: ${title}, koniec gry. Wynik ${score}.`,
      chooseHelp: '↑ ↓  wybór gry',
      openHelp: 'Enter  otwórz',
      shortcutHelp: 'skrót',
      tenthHelp: '0  dziesiąta gra',
      startHelp: ['↑ ↓  wiersz', '← →  zmiana opcji', 'Enter  start / zmień', 'Esc  wstecz'],
      pauseHelp: 'Enter  pauza',
      pausedHelp: ['Enter  wznów', 'Esc  wyjdź do ekranu startowego'],
      overHelp: ['Enter  jeszcze raz', 'Esc  wyjdź do ekranu startowego'],
    },
  },
  en: {
    page: {
      title: 'Nokia 3310 and classics · 14 phones · 11 retro games',
      description: '11 retro games and 14 classic Nokia phones from 1996–2002, including the Matrix 8110, 3310, 6310 and 6310i. An unofficial fan project.',
      subtitle: '14 phones · 11 retro games',
      language: 'Language / Język',
      appearance: 'Phone appearance',
      model: 'Phone model',
      controls: 'Controls',
      settings: 'Settings',
      help: 'Help and settings',
      catalogue: 'All 11 games',
      games: 'Games available on every phone',
      rocker: 'Scroll keys',
      keypad: 'Phone keypad',
      keyboard: 'After pressing Tab, the phone keys behave like ordinary buttons: Enter or Space presses the focused key.',
      legal: 'An unofficial educational fan project. Nokia and the model names are trademarks of their respective owners; the games were written from scratch without original assets. Game rules are documented in ',
      soundOn: 'Sound: on',
      soundOff: 'Sound: off',
      phone: (model) => `Nokia ${model}-style phone`,
    },
    keys: {
      navi: 'Navi key: select, pause',
      clear: 'C key: back, pause',
      leftSoft: 'Left soft key: select, pause',
      rightSoft: 'Right soft key: back, pause',
      up: 'Scroll up',
      down: 'Scroll down',
      rollerUp: 'Navi roller: scroll up',
      rollerDown: 'Navi roller: scroll down',
      digits: {
        1: '1: Snake, or the upper-left corner in Wolf & Hare',
        2: '2: Tetris, or up',
        3: '3: Wolf & Hare, or the upper-right corner',
        4: '4: Space Impact in the menu, left in a game',
        5: '5: Breakout in the menu, action in a game (Tetris: hard drop)',
        6: '6: Pong in the menu, right in a game',
        7: '7: Racing in the menu, lower-left corner in Wolf & Hare',
        8: '8: Pairs in the menu, down in a game',
        9: '9: Minesweeper in the menu, lower-right corner in Wolf & Hare',
        '*': 'Star',
        0: '0: Sokoban in the menu; scroll to Bantumi',
        '#': 'Hash',
      },
    },
    shell: {
      games: 'GAMES', select: 'SELECT', newGame: 'NEW GAME', best: 'BEST', paused: 'PAUSED', score: 'SCORE',
      resumeHint: 'NAVI  RESUME', quitHint: 'C  QUIT', gameOver: 'GAME OVER', newBest: 'NEW BEST!', replayHint: 'NAVI  PLAY AGAIN',
      menuAnnouncement: (title, index, total) => `Games menu. ${title}, item ${index} of ${total}.`,
      startAnnouncement: (title) => `${title}. New game.`,
      playAnnouncement: (title) => `${title}. Start.`,
      pausedAnnouncement: 'Paused.',
      resumedAnnouncement: 'Resumed.',
      overAnnouncement: (score, record) => `Game over. Score ${score}.${record ? ' New best!' : ''}`,
      newGameAnnouncement: 'New game.',
      menuLabel: (title) => `Phone display: games menu, selected game ${title}.`,
      startLabel: (title) => `Phone display: ${title}, start screen.`,
      playLabel: (title, description) => `Phone display: ${title}. ${description}`,
      pauseLabel: (title, description) => `Phone display: ${title}, paused. ${description}`,
      overLabel: (title, score) => `Phone display: ${title}, game over. Score ${score}.`,
      chooseHelp: '↑ ↓  choose a game',
      openHelp: 'Enter  open',
      shortcutHelp: 'shortcut',
      tenthHelp: '0  tenth game',
      startHelp: ['↑ ↓  choose a row', '← →  change option', 'Enter  start / change', 'Esc  back'],
      pauseHelp: 'Enter  pause',
      pausedHelp: ['Enter  resume', 'Esc  return to start screen'],
      overHelp: ['Enter  play again', 'Esc  return to start screen'],
    },
  },
};

const ENGLISH_MODELS = {
  3310: { name: 'classic', detail: 'Classic navy shell with a Navi key.' },
  6310: { name: 'silver', detail: 'Silver surround, three earpiece slits and oval keys.' },
  5110: { name: 'external antenna', detail: 'External antenna, round earpiece and removable-style front cover.' },
  6110: { name: 'chameleon', detail: 'Business chameleon: blue/violet shell, external antenna and three earpiece slots.' },
  3210: { name: 'graphite', detail: 'Internal antenna, graphite front and slanted scroll rocker.' },
  7110: { name: 'roller and slider', detail: 'Large WAP-style screen, Navi roller and extended keypad cover.' },
  8210: { name: 'cobalt', detail: 'Compact cobalt shell, black upper panel and silver side trim.' },
  8850: { name: 'aluminium', detail: 'Brushed aluminium-style finish, chrome keys and extended silver slider.' },
  6210: { name: 'business', detail: 'Slender graphite body, silver screen surround and long earpiece vents.' },
  8250: { name: 'butterfly', detail: 'Silver/lavender body, butterfly-inspired keys and blue backlight.' },
  8310: { name: 'red front', detail: 'Red Xpress-on-style front, silver sides and fan-shaped keypad.' },
  6510: { name: 'champagne', detail: 'Champagne finish, chrome details and ice-blue backlight.' },
  8110: { name: 'Matrix', detail: 'The black Matrix-era banana: external antenna, green screen and extended slider.' },
  '6310i': { name: 'Mistral Beige', detail: 'Gold/graphite Mistral Beige shell, light key legends and blue backlight.' },
};

export function resolveLanguage(requested, saved) {
  if (LANGUAGES.includes(requested)) return requested;
  return LANGUAGES.includes(saved) ? saved : 'pl';
}

export function getText(language) {
  if (!LANGUAGES.includes(language)) throw new RangeError(`Unsupported language: ${language}`);
  return COPY[language];
}

export function localizeGameMeta(meta, language) {
  getText(language);
  if (language === 'pl') return meta;
  if (!meta.english) throw new Error(`Missing English metadata for game ${meta.id}`);
  return {
    ...meta,
    ...meta.english,
    options: meta.options.map((option) => {
      const translated = meta.english.options[option.id];
      if (!translated) throw new Error(`Missing English option ${meta.id}.${option.id}`);
      return { ...option, ...translated };
    }),
  };
}

export function getSkinText(skin, language) {
  getText(language);
  if (language === 'pl') return skin;
  if (!Object.hasOwn(ENGLISH_MODELS, skin.id)) throw new Error(`Missing English text for phone ${skin.id}`);
  const copy = ENGLISH_MODELS[skin.id];
  let hint = skin.controls === 'navi'
    ? 'Navi selects and pauses, C goes back, and the arrow keys scroll.'
    : 'The left soft key selects and pauses, the right goes back, and the centre arrows scroll. Handset icons are decorative.';
  if (skin.controls === 'roller') hint = 'The left key selects and pauses; the right goes back. The upper and lower halves of the roller scroll. The cover stays open.';
  if (skin.id === '8110') hint = 'The left key selects and pauses; the right goes back. The arrows scroll. The slider stays open to keep the keypad available.';
  if (skin.id === '8850') hint += ' The slider stays open.';
  return { ...copy, hint };
}
