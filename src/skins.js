export const LCD_COLORS = {
  green: { gap: '#8dae77', off: '#9fba86', on: '#1b2a13' },
  blue: { gap: '#789acb', off: '#90b4e5', on: '#15263e' },
  grey: { gap: '#a8b5ad', off: '#c4cec5', on: '#23312b' },
  ice: { gap: '#84a8b4', off: '#a4c7d0', on: '#18313d' },
};

const NAVI_HINT = 'Klawisz Navi wybiera i pauzuje, C cofa, a klawisze ze strzałkami przewijają.';
const SOFT_HINT = 'Lewy klawisz funkcyjny wybiera i pauzuje, prawy cofa, a środkowe strzałki przewijają. Słuchawki są ozdobą.';
const SILVER = ['#e2e5e6', '#a8aeb2', '#61696f'];
const DARK_KEYS = ['#646b70', '#33393e', '#151a1e'];
const LIGHT_KEYS = ['#f1f0e9', '#c4c6bf', '#888e8b'];

const key = (x, y, w, h, shape = 'oval', rotation = 0) => ({ x, y, w, h, shape, rotation });
const grid = (y, dy, { x = [33, 113, 193], w = 74, h = 45, shape = 'oval', tilt = 0, curve = 0 } = {}) =>
  Object.fromEntries([...('123456789*0#')].map((digit, i) => {
    const column = i % 3;
    return [digit, key(x[column], y + Math.floor(i / 3) * dy + (column === 1 ? curve : 0), w, h, shape, (1 - column) * tilt)];
  }));
const softKeys = (y, { x = 30, w = 78, h = 50, scrollY = y + 10, scrollH = 43, shape = 'wing' } = {}) => ({
  select: key(x, y, w, h, shape),
  back: key(300 - x - w, y, w, h, `${shape}-right`),
  up: key(119, scrollY, 62, scrollH, 'up'),
  down: key(119, scrollY + scrollH + 4, 62, scrollH, 'down'),
});
const brand = (y, color = '#d7dde0', size = 17) => ({ x: 150, y, color, size });
const calls = (y) => `<g fill="url(#retro-key)" stroke="#151b1c" stroke-width="1.5">
  <ellipse cx="70" cy="${y}" rx="33" ry="17"/><ellipse cx="230" cy="${y}" rx="33" ry="17"/></g>
  <path d="M56 ${y + 3}q14 -13 28 0m-28 0v-6m28 6v-6" fill="none" stroke="#55a88c" stroke-width="4" stroke-linecap="round"/>
  <path d="M216 ${y + 1}q14 -10 28 0m-28 0v5m28 -5v5" fill="none" stroke="#c85a63" stroke-width="4" stroke-linecap="round"/>`;
const antenna = (x, y, height) => `<rect x="${x}" y="${y}" width="31" height="${height}" rx="14" fill="url(#retro-rubber)" stroke="#13191c" stroke-width="2"/>
  <path d="M${x + 4} ${y + height - 19}h23m-23 5h23" stroke="#646a68" stroke-width="2"/>`;
const power = (x, y) => `<circle cx="${x}" cy="${y}" r="15" fill="#262b2c" stroke="#747c7a" stroke-width="2"/>
  <path d="M${x} ${y - 9}v10m-5 -7a8 8 0 1 0 10 0" fill="none" stroke="#bd6867" stroke-width="1.8"/>`;

// Original vector interpretations, not embedded or traced photos. Coordinates use a 300-unit-wide front view.
export const PHONE_SKINS = [
  { id: '3310', year: 2000, detail: 'Klasyczna granatowa obudowa i klawisz Navi.', controls: 'navi', hint: NAVI_HINT, lcd: 'green' },
  { id: '6310', year: 2001, detail: 'Srebrna ramka, trzy szczeliny głośnika i owalne klawisze.', controls: 'soft', hint: SOFT_HINT, lcd: 'green' },
  {
    id: '5110', year: 1998, detail: 'Wystająca antena, okrągły głośnik i wymienny przedni panel.',
    controls: 'navi', hint: NAVI_HINT, lcd: 'green',
    design: {
      height: 900, bodyColors: ['#738394', '#354c66', '#18293d'], keyColors: LIGHT_KEYS, ink: '#253139',
      body: 'M86 89Q150 70 214 89Q269 100 280 153L287 805Q287 871 266 885Q150 900 34 885Q13 871 13 805L20 153Q31 100 86 89Z',
      panel: 'M30 281Q150 246 270 281L270 439Q150 466 30 439Z', panelColors: ['#222b31', '#10191d', '#1d2831'],
      glass: [47, 300, 206, 137, 8], brand: { x: 210, y: 284, color: '#d8e0de', size: 15 },
      before: antenna(243, 4, 128),
      details: `<circle cx="148" cy="177" r="63" fill="url(#retro-rubber)" stroke="#5d7180" stroke-width="2"/>
        <g fill="#111b21"><circle cx="148" cy="144" r="2"/><circle cx="148" cy="162" r="2"/><circle cx="148" cy="180" r="2"/>
        <circle cx="112" cy="193" r="2.5"/><circle cx="130" cy="184" r="2"/><circle cx="166" cy="184" r="2"/><circle cx="184" cy="193" r="2.5"/></g>
        ${power(246, 165)}<path d="M51 854Q150 825 249 854L242 878H58Z" fill="#20354b" stroke="#172632"/>`,
      keys: {
        ...grid(589, 64, { h: 51 }),
        select: key(112, 466, 77, 67, 'trapezoid'),
        back: key(34, 466, 67, 55, 'wing'),
        up: key(211, 457, 59, 49, 'up'),
        down: key(211, 519, 59, 49, 'down'),
      },
    },
  },
  {
    id: '6110', year: 1998, detail: 'Biznesowy kameleon: niebiesko-fioletowy panel, antena i trzy szczeliny.',
    controls: 'soft', hint: SOFT_HINT, lcd: 'green',
    design: {
      height: 880, bodyColors: ['#607a9c', '#404d88', '#343254'], keyColors: DARK_KEYS, ink: '#f0e8ba',
      body: 'M83 91Q150 78 217 91Q266 105 279 166L286 798Q285 849 267 867Q150 881 33 867Q15 849 14 798L21 166Q34 105 83 91Z',
      panel: 'M33 282Q150 258 267 282L262 442Q150 466 38 442Z', panelColors: ['#1a232b', '#080e13', '#1f2831'],
      glass: [47, 303, 206, 138, 10], brand: brand(285, '#d8dde3', 18),
      before: antenna(243, 4, 124),
      details: `<path d="M134 198l3 25m13 -29v31m16 -27l-3 25" stroke="#182239" stroke-width="7" stroke-linecap="round"/>
        ${power(247, 158)}${calls(548)}
        <path d="M29 670h64m114 0h64m-242 61h64m114 0h64" stroke="#7685a7" stroke-opacity=".3" stroke-width="2"/>`,
      keys: { ...grid(602, 58, { h: 47 }), ...softKeys(464, { x: 33, w: 75, h: 47, scrollY: 476, scrollH: 42 }) },
    },
  },
  {
    id: '3210', year: 1999, detail: 'Wewnętrzna antena, grafitowy panel i ukośny klawisz przewijania.',
    controls: 'navi', hint: NAVI_HINT, lcd: 'green',
    design: {
      height: 750, bodyColors: ['#949e9d', '#566865', '#2a3c39'], keyColors: LIGHT_KEYS, ink: '#25353b',
      body: 'M55 15Q150 -4 245 15Q275 23 281 72Q303 320 283 615L277 702Q273 734 244 742Q150 752 56 742Q27 734 23 702L17 615Q-3 320 19 72Q25 23 55 15Z',
      panel: 'M52 24Q150 9 248 24Q270 53 273 164L264 341Q246 427 196 451H104Q54 427 36 341L27 164Q30 53 52 24Z',
      panelColors: ['#9ca8a7', '#687c79', '#455c59'], glass: [45, 187, 210, 149, 10], brand: brand(163, '#e5ece8', 20),
      details: `<g fill="none" stroke="#253c3c" stroke-width="5" stroke-linecap="round">
        <path d="M121 83q29 11 58 0m-58 27q29 11 58 0"/></g>
        <path d="M30 446Q150 467 270 446M33 719Q150 737 267 719" fill="none" stroke="#a4b0ab" stroke-opacity=".45" stroke-width="2"/>`,
      keys: {
        ...grid(479, 57, { h: 46, shape: 'trapezoid', tilt: 4, curve: 6 }),
        select: key(103, 364, 94, 51, 'trapezoid'),
        back: key(32, 365, 61, 58, 'wing'),
        up: key(214, 356, 54, 48, 'up', 22),
        down: key(201, 409, 54, 48, 'down', 22),
      },
    },
  },
  {
    id: '7110', year: 1999, detail: 'Duży ekran WAP, rolka Navi i otwarta, wysuwana osłona klawiatury.',
    controls: 'roller',
    hint: 'Lewy klawisz wybiera i pauzuje, prawy cofa. Górna i dolna połowa rolki przewijają. Osłona pozostaje otwarta.',
    lcd: 'green',
    design: {
      height: 930, bodyColors: ['#68756b', '#364c3c', '#1e3227'], keyColors: DARK_KEYS, ink: '#e0e1ca',
      body: 'M68 73Q150 53 232 73Q276 85 281 142L284 743L275 895Q273 918 250 923H50Q27 918 25 895L16 743L19 142Q24 85 68 73Z',
      trim: 'M49 105Q150 81 251 105L271 412Q262 514 226 547H74Q38 514 29 412Z',
      panel: 'M52 124Q150 107 248 124L261 393H39Z', panelColors: SILVER,
      glass: [43, 184, 214, 201, 12], brand: brand(164, '#636f66', 16),
      before: antenna(240, 4, 103),
      details: `<g fill="#18251c"><circle cx="132" cy="133" r="2.5"/><circle cx="150" cy="133" r="2.5"/><circle cx="168" cy="133" r="2.5"/></g>
        ${power(260, 100)}${calls(478)}
        <path d="M28 544v224m244 -224v224" stroke="#bec7bb" stroke-width="4"/>
        <path d="M25 774Q150 799 275 774L269 897Q150 930 31 897Z" fill="url(#retro-shell)" stroke="#13271b" stroke-width="2"/>
        <path d="M35 776Q86 791 107 784L123 800H177L193 784Q214 791 265 776L252 817Q150 848 48 817Z" fill="url(#retro-metal)" stroke="#263b2c"/>
        <g fill="#1b2b21"><circle cx="136" cy="891" r="2"/><circle cx="150" cy="891" r="2.5"/><circle cx="164" cy="891" r="2"/></g>`,
      keys: {
        ...grid(566, 51, { h: 43, shape: 'trapezoid', curve: 5 }),
        select: key(30, 407, 82, 45, 'wing'),
        back: key(188, 407, 82, 45, 'wing-right'),
        up: key(119, 452, 62, 44, 'roller'),
        down: key(119, 500, 62, 44, 'roller'),
      },
    },
  },
  {
    id: '8210', year: 1999, detail: 'Kompaktowa kobaltowa obudowa, czarny panel i srebrne boczne listwy.',
    controls: 'soft', hint: SOFT_HINT, lcd: 'grey',
    design: {
      height: 700, bodyColors: ['#718dce', '#234aa1', '#152b63'], keyColors: LIGHT_KEYS, ink: '#273542',
      body: 'M60 13Q150 -1 240 13Q263 25 271 65L284 382L278 658Q274 686 252 693H48Q26 686 22 658L16 382L29 65Q37 25 60 13Z',
      trim: 'M58 14Q150 4 242 14L264 288Q262 384 215 416H85Q38 384 36 288Z',
      panel: 'M68 22Q150 5 232 22L256 283Q150 328 44 283Z', panelColors: ['#394149', '#111a22', '#273543'],
      glass: [44, 153, 212, 151, 6], brand: brand(128, '#e4e9e9', 18),
      details: `<g fill="#121a20" stroke="#687479" stroke-width="1">
        <circle cx="108" cy="57" r="3"/><circle cx="128" cy="50" r="3"/><circle cx="150" cy="47" r="3"/>
        <circle cx="172" cy="50" r="3"/><circle cx="192" cy="57" r="3"/><circle cx="126" cy="70" r="3"/>
        <circle cx="150" cy="67" r="3"/><circle cx="174" cy="70" r="3"/></g>
        ${calls(396)}<path d="M45 677Q150 626 255 677L252 690H48Z" fill="#293448" stroke="#101c34"/>`,
      keys: { ...grid(450, 52, { h: 43, tilt: 7, curve: 7 }), ...softKeys(325, { w: 78, h: 46, scrollY: 340, scrollH: 40 }) },
    },
  },
  {
    id: '8850', year: 1999, detail: 'Szczotkowane aluminium, chromowane klawisze i wysunięta srebrna osłona.',
    controls: 'soft', hint: `${SOFT_HINT} Osłona pozostaje otwarta.`, lcd: 'grey',
    design: {
      height: 830, bodyColors: ['#eff0ec', '#a7afad', '#6b7475'], keyColors: ['#e9edeb', '#8e999b', '#354449'], ink: '#182b34',
      body: 'M44 12Q150 -1 256 12Q277 18 280 52L281 738Q277 801 255 821Q150 834 45 821Q23 801 19 738L20 52Q23 18 44 12Z',
      panel: 'M46 23H254L261 290Q150 332 39 290Z', panelColors: ['#565c5e', '#2a3337', '#3e474b'],
      glass: [47, 138, 206, 151, 12], brand: brand(113, '#e7ebea', 16),
      details: `<path d="M151 45v31" stroke="#aab3b2" stroke-width="4" stroke-linecap="round"/>
        <path d="M30 29v591m240 -591v591" stroke="#f4f6f1" stroke-width="4"/>
        ${calls(389)}
        <path d="M29 635Q150 660 271 635L266 793Q263 813 246 816H54Q37 813 34 793Z" fill="url(#retro-metal)" stroke="#5a676b" stroke-width="2"/>
        <path d="M40 650Q150 673 260 650M45 790Q150 814 255 790" fill="none" stroke="#f4f6f3" stroke-width="3"/>
        <path d="M135 683q15 9 30 0m-30 6q15 9 30 0" fill="none" stroke="#8a9799" stroke-width="2"/>
        <circle cx="150" cy="795" r="2" fill="#4a5759"/>`,
      keys: { ...grid(440, 48, { h: 38, shape: 'pill' }), ...softKeys(317, { w: 77, h: 45, scrollY: 326, scrollH: 40 }) },
    },
  },
  {
    id: '6210', year: 2000, detail: 'Smukły grafitowy korpus, srebrna ramka ekranu i długie szczeliny głośnika.',
    controls: 'soft', hint: SOFT_HINT, lcd: 'green',
    design: {
      height: 810, bodyColors: ['#586566', '#25383d', '#111f25'], keyColors: DARK_KEYS, ink: '#d7ded9',
      body: 'M69 12Q150 -4 231 12Q265 24 275 84L285 299L276 753Q275 792 254 803H46Q25 792 24 753L15 299L25 84Q35 24 69 12Z',
      trim: 'M34 224Q150 198 266 224L265 417Q251 503 217 528H83Q49 503 35 417Z',
      glass: [44, 250, 212, 160, 10], brand: brand(235, '#27333a', 18),
      details: `<g fill="#0e1e25" stroke="#516265" stroke-width="1"><path d="M143 43q7 -7 14 0l-7 11Z"/>
        <path d="M129 53l-9 47q7 11 13 0Zm42 0l9 47q-7 11 -13 0Z"/><path d="M150 59l-5 51q5 9 10 0Z"/></g>
        ${calls(541)}
        <path d="M71 777Q150 764 229 777L239 801H61Z" fill="url(#retro-metal)" stroke="#506066"/>`,
      keys: { ...grid(583, 49, { h: 41, shape: 'trapezoid', curve: 6 }), ...softKeys(433, { w: 79, h: 49, scrollY: 446, scrollH: 40 }) },
    },
  },
  {
    id: '8250', year: 2000, detail: 'Srebrno-lawendowa obudowa, motylkowe klawisze i niebieskie podświetlenie.',
    controls: 'soft', hint: SOFT_HINT, lcd: 'blue',
    design: {
      height: 710, bodyColors: ['#d3d5e8', '#929ac4', '#525f91'], keyColors: ['#e3e5f3', '#a7b2d3', '#6b78a5'], ink: '#1d315a',
      body: 'M63 14Q150 -3 237 14Q267 25 274 74L282 341L274 659Q270 691 246 703H54Q30 691 26 659L18 341L26 74Q33 25 63 14Z',
      trim: 'M58 28Q150 6 242 28L263 310Q258 402 210 434H90Q42 402 37 310Z',
      panel: 'M72 34Q150 19 228 34L252 310Q150 338 48 310Z', panelColors: ['#d5d9e8', '#959fbd', '#687798'],
      glass: [44, 155, 212, 154, 10], brand: brand(131, '#3f4f73', 18),
      details: `<ellipse cx="150" cy="62" rx="25" ry="6" fill="#465475"/>
        <path d="M127 83l8 6m15 -6v8m23 -8l-8 6" stroke="#475777" stroke-width="4" stroke-linecap="round"/>
        ${calls(417)}<path d="M74 683Q150 665 226 683" fill="none" stroke="#4c5c92" stroke-width="3"/>`,
      keys: { ...grid(469, 51, { h: 40, shape: 'lens', tilt: 8, curve: 6 }), ...softKeys(334, { w: 80, h: 50, scrollY: 350, scrollH: 41, shape: 'butterfly' }) },
    },
  },
  {
    id: '8310', year: 2001, detail: 'Czerwony panel Xpress-on, srebrne boki i wachlarzowa klawiatura.',
    controls: 'soft', hint: SOFT_HINT, lcd: 'grey',
    design: {
      height: 710, bodyColors: ['#edf0ec', '#adb7b6', '#687374'], keyColors: DARK_KEYS, ink: '#e2e7df',
      body: 'M52 17Q150 -4 248 17Q272 24 279 67L287 337L276 658Q274 692 252 702H48Q26 692 24 658L13 337L21 67Q28 24 52 17Z',
      panel: 'M55 30Q150 10 245 30L261 314Q250 377 215 402H85Q50 377 39 314Z',
      panelColors: ['#d27176', '#9d303f', '#571d31'], glass: [45, 160, 210, 151, 7], brand: brand(133, '#ece4df', 18),
      details: `<path d="M139 55q11 12 22 0m-36 19q8 20 18 19m32 -19q-8 20 -18 19" fill="none" stroke="#e0b0aa" stroke-width="6" stroke-linecap="round"/>
        <path d="M26 443Q150 409 274 443L264 646Q259 678 150 689Q41 678 36 646Z" fill="#26353b" stroke="#536468" stroke-width="2"/>
        ${calls(422)}`,
      keys: { ...grid(474, 50, { h: 40, shape: 'trapezoid', tilt: 15, curve: 8 }), ...softKeys(335, { w: 78, h: 49, scrollY: 345, scrollH: 40 }) },
    },
  },
  {
    id: '6510', year: 2002, detail: 'Szampańska obudowa, chromowane detale i chłodny błękit ekranu.',
    controls: 'soft', hint: SOFT_HINT, lcd: 'ice',
    design: {
      height: 700, bodyColors: ['#ede7d7', '#b8af98', '#776f60'], keyColors: ['#f2eee4', '#c2bfb2', '#827e73'], ink: '#2d3d46',
      body: 'M48 13Q150 -4 252 13Q275 22 278 60L283 326L274 652Q272 684 252 693H48Q28 684 26 652L17 326L22 60Q25 22 48 13Z',
      trim: 'M47 24Q150 7 253 24L260 311Q247 390 212 418H88Q53 390 40 311Z',
      panel: 'M55 27Q150 14 245 27L251 149H49Z', panelColors: ['#d7cdb5', '#b4a78b', '#867963'],
      glass: [44, 155, 212, 155, 7], brand: brand(129, '#707365', 17),
      details: `<path d="M142 54q8 8 16 0m-32 19q5 16 14 17m34 -17q-5 16 -14 17" fill="none" stroke="#4b5149" stroke-width="5" stroke-linecap="round"/>
        <path d="M31 34L24 316m245 -282 7 282" stroke="#fbf8ee" stroke-opacity=".7" stroke-width="2"/>
        ${calls(416)}<path d="M40 674Q150 689 260 674" fill="none" stroke="#f4eee0" stroke-width="2"/>`,
      keys: { ...grid(465, 51, { h: 40, shape: 'trapezoid', tilt: 12, curve: 7 }), ...softKeys(332, { w: 78, h: 50, scrollY: 348, scrollH: 40 }) },
    },
  },
  {
    id: '8110', year: 1996, detail: 'Czarny „banan” znany z filmu Matrix: antena, zielony ekran i wysunięta osłona.',
    controls: 'soft',
    hint: 'Lewy klawisz wybiera i pauzuje, prawy cofa, strzałki przewijają. Osłona pozostaje otwarta, aby odsłonić klawiaturę.',
    lcd: 'green',
    design: {
      height: 930, bodyColors: ['#626661', '#303733', '#131b18'], keyColors: ['#787d70', '#414b40', '#252e26'], ink: '#e1e4c4',
      body: 'M61 98Q150 77 239 98Q264 107 267 140L272 700Q262 812 267 898Q268 919 247 924H53Q32 919 33 898Q38 812 28 700L33 140Q36 107 61 98Z',
      panel: 'M42 195Q43 149 81 140Q150 123 219 140Q257 149 258 195L261 385Q150 407 39 385Z',
      panelColors: ['#6b7064', '#3e493b', '#252f27'], glass: [47, 228, 206, 153, 17], brand: brand(212, '#e3e3cd', 16),
      before: antenna(232, 4, 117),
      details: `<path d="M37 118Q150 94 263 118M38 718Q150 742 262 718" fill="none" stroke="#a9aca1" stroke-opacity=".5" stroke-width="2"/>
        <g fill="#17231c"><circle cx="136" cy="158" r="2"/><circle cx="150" cy="158" r="2"/><circle cx="164" cy="158" r="2"/>
        <circle cx="136" cy="168" r="2"/><circle cx="150" cy="168" r="2"/><circle cx="164" cy="168" r="2"/></g>
        <path d="M42 194Q150 168 258 194" fill="none" stroke="#9ba08d" stroke-opacity=".4" stroke-width="2"/>
        ${calls(486)}
        <path d="M37 518L39 717m224 -199 -2 199" stroke="#939b87" stroke-opacity=".6" stroke-width="3"/>
        <path d="M36 731Q150 752 264 731Q255 820 263 900Q264 916 246 919H54Q36 916 37 900Q45 820 36 731Z" fill="url(#retro-shell)" stroke="#101c15" stroke-width="2"/>
        <path d="M42 742Q70 761 78 807M258 742Q230 761 222 807M45 905Q150 924 255 905" fill="none" stroke="#89917f" stroke-opacity=".35" stroke-width="2"/>
        <g fill="#263328"><circle cx="138" cy="765" r="2"/><circle cx="150" cy="765" r="2"/><circle cx="162" cy="765" r="2"/></g>
        <g fill="#101b15"><circle cx="136" cy="896" r="2"/><circle cx="150" cy="896" r="2"/><circle cx="164" cy="896" r="2"/></g>`,
      keys: { ...grid(529, 47, { h: 40, shape: 'pill' }), ...softKeys(404, { x: 35, w: 73, h: 43, scrollY: 410, scrollH: 40 }) },
    },
  },
  {
    id: '6310i', year: 2002, artwork: '6310',
    detail: 'Nokia 6310i: złoto-grafitowa obudowa Mistral Beige, jasne napisy klawiszy i niebieskie podświetlenie.',
    controls: 'soft', hint: SOFT_HINT, lcd: 'ice',
  },
];

const CAP_SHAPES = {
  oval: 'M4 29C4 8 26 3 50 3S96 8 96 29S74 57 50 57S4 50 4 29Z',
  trapezoid: 'M7 8Q50 -1 93 8L87 41Q82 57 50 57T13 41Z',
  pill: 'M7 17Q50 4 93 17L93 42Q50 57 7 42Z',
  lens: 'M3 32Q8 10 50 3Q92 10 97 32Q80 57 50 57T3 32Z',
  wing: 'M5 6Q50 2 96 28Q88 46 61 57Q28 56 5 6Z',
  up: 'M5 48Q13 13 50 4Q87 13 95 48Q50 58 5 48Z',
  down: 'M5 12Q50 2 95 12Q87 47 50 56Q13 47 5 12Z',
  butterfly: 'M4 5Q47 11 96 32L76 56Q30 49 4 5Z',
  roller: 'M10 3H90Q97 3 97 12V49Q97 57 90 57H10Q3 57 3 49V12Q3 3 10 3Z',
};

function keyFace(id, box, skin) {
  const mirrored = box.shape.endsWith('-right');
  const shape = CAP_SHAPES[box.shape.replace('-right', '')];
  if (!shape) throw new Error(`Unknown key shape: ${box.shape}`);
  const fill = box.shape === 'roller' ? 'url(#retro-rubber)' : 'url(#retro-key)';
  let print;
  if (/^[0-9*#]$/.test(id)) {
    const letters = { 1: 'oo', 2: 'abc', 3: 'def', 4: 'ghi', 5: 'jkl', 6: 'mno', 7: 'pqrs', 8: 'tuv', 9: 'wxyz', '*': '+', 0: '_', '#': '' }[id];
    print = `<text x="${box.w * (letters ? .29 : .5)}" y="${box.h * .65}" font-size="${box.h * .49}" font-weight="600">${id}</text>
      <text x="${box.w * .66}" y="${box.h * .62}" font-size="${box.h * .26}">${letters}</text>`;
  } else if (id === 'select' || id === 'back') {
    print = id === 'back' && skin.controls === 'navi'
      ? `<text x="${box.w / 2}" y="${box.h * .67}" font-size="${box.h * .48}">C</text>`
      : `<path d="M${box.w * .32} ${box.h * .44}h${box.w * .36}" stroke="#78b8cf" stroke-width="3" stroke-linecap="round"/>`;
  } else {
    const y = box.h / 2;
    const sign = id === 'up' ? -1 : 1;
    print = box.shape === 'roller'
      ? [0.25, 0.4, 0.55, 0.7].map((line) => `<path d="M12 ${box.h * line}H${box.w - 12}" stroke="#727c70" stroke-width="1.5"/>`).join('')
      : `<path d="M${box.w * .35} ${y - sign * 3}l${box.w * .15} ${sign * 6}l${box.w * .15} ${-sign * 6}" fill="none" stroke="${skin.design.ink}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return `<svg class="retro-face" viewBox="0 0 ${box.w} ${box.h}" aria-hidden="true" focusable="false">
    <g transform="scale(${box.w / 100} ${box.h / 60})${mirrored ? ' translate(100 0) scale(-1 1)' : ''}">
      <path class="retro-hit" d="${shape}" fill="${fill}" stroke="#182227" stroke-width="1.5"/>
      <path d="${shape}" fill="url(#retro-key-sheen)" stroke="#fff" stroke-opacity=".35" stroke-width="1"/>
      <path class="retro-focus" d="${shape}" fill="none" stroke="#7cc4ff" stroke-width="5"/>
    </g><g fill="${skin.design.ink}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif">${print}</g></svg>`;
}

function gradient(id, colors) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">
    <stop stop-color="${colors[0]}"/><stop offset=".18" stop-color="${colors[1]}"/>
    <stop offset=".52" stop-color="${colors[0]}" stop-opacity=".85"/><stop offset=".86" stop-color="${colors[1]}"/>
    <stop offset="1" stop-color="${colors[2]}"/></linearGradient>`;
}

function bodyArt(skin) {
  const d = skin.design;
  const [x, y, w, h, radius] = d.glass;
  return `<defs>
    ${gradient('retro-shell', d.bodyColors)}${gradient('retro-panel', d.panelColors ?? d.bodyColors)}
    ${gradient('retro-metal', SILVER)}${gradient('retro-key', d.keyColors)}
    ${gradient('retro-rubber', ['#4e5852', '#27332e', '#17201d'])}
    <linearGradient id="retro-key-sheen" x2=".2" y2="1"><stop stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>
    <pattern id="retro-grain" width="3" height="3" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".3" fill="#fff"/><circle cx="2" cy="2" r=".3" fill="#000"/></pattern>
    </defs>${d.before ?? ''}
    <path d="${d.body}" fill="url(#retro-shell)" stroke="#101a22" stroke-width="2"/>
    <path d="${d.body}" fill="url(#retro-grain)" opacity=".18"/>
    <path d="${d.body}" fill="none" stroke="#fff" stroke-opacity=".24" stroke-width="1"/>
    ${d.trim ? `<path d="${d.trim}" fill="url(#retro-metal)" stroke="#647176" stroke-width="1.5"/>` : ''}
    ${d.panel ? `<path d="${d.panel}" fill="url(#retro-panel)" stroke="#232f37" stroke-width="1.5"/>` : ''}
    <rect x="${x - 6}" y="${y - 7}" width="${w + 12}" height="${h + 14}" rx="${radius + 4}" fill="#19282b" stroke="#7c8b87" stroke-width="1.5"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${LCD_COLORS[skin.lcd].off}"/>
    <text x="${d.brand.x}" y="${d.brand.y}" text-anchor="middle" fill="${d.brand.color}" font-family="Arial, Helvetica, sans-serif" font-size="${d.brand.size}" font-weight="800" letter-spacing="1">NOKIA</text>
    ${d.details ?? ''}`;
}

export function applySkinArtwork(phoneElement, skin) {
  phoneElement.dataset.artwork = skin.design ? 'classic' : 'original';
  if (!skin.design) return;
  const d = skin.design;
  phoneElement.style.setProperty('--retro-height', d.height);
  phoneElement.style.setProperty('--retro-ratio', 300 / d.height);
  for (const [name, value] of Object.entries(LCD_COLORS[skin.lcd])) phoneElement.style.setProperty(`--glass-${name}`, value);
  let art = phoneElement.querySelector('.art-classic');
  if (!art) {
    art = phoneElement.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg');
    art.classList.add('phone-art', 'art-classic');
    art.setAttribute('aria-hidden', 'true');
    art.setAttribute('focusable', 'false');
    phoneElement.prepend(art);
  }
  art.setAttribute('viewBox', `0 0 300 ${d.height}`);
  art.innerHTML = bodyArt(skin);
  const glass = phoneElement.querySelector('.lcd-glass');
  for (const [i, name] of ['x', 'y', 'w', 'h', 'radius'].entries()) glass.style.setProperty(`--glass-${name}`, d.glass[i]);
  for (const button of phoneElement.querySelectorAll('button[data-key]')) {
    const id = button.dataset.key;
    const box = d.keys[id];
    if (!box) throw new Error(`Nokia ${skin.id} is missing the ${id} key`);
    for (const [name, value] of Object.entries(box)) {
      if (name !== 'shape') button.style.setProperty(`--retro-${name}`, value);
    }
    button.querySelector('.retro-face')?.remove();
    button.insertAdjacentHTML('afterbegin', keyFace(id, box, skin));
  }
}
