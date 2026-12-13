// FestOS demo data: festivalul VYRA (powered by FestOS). Scenele și artiștii sunt fictivi (demo pentru Hackstage).
// Logo-urile scenelor: web/assets/vyra/<logo>.webp; pozele artiștilor: web/assets/artists/<id>.webp și <id>-wide.webp
export const FESTIVAL = {
  name: 'VYRA',
  tagline: 'Music & Arts Festival',
  poweredBy: 'FestOS',
  edition: '2027',
  dates: '8 – 11 iulie 2027',
  place: 'Litoral',
  // perimetrul pentru Fit Check (în modul fără server); serverul are propriul FESTOS_GEOFENCE
  geo: { lat: 44.2465, lon: 28.6232, r: 1200 },
};

// Sistem de coordonate al hărții: 1000 x 1400 (portret). Marea e la est.
export const MAP_W = 1000;
export const MAP_H = 1400;

export const STAGES = [
  { id: 'horizon', name: 'Main Stage', kind: 'Scena principală', x: 470, y: 270, color: '#D6FF34', color2: '#7B2CF5', capacity: 40000, logo: 'main' },
  { id: 'dome', name: 'Pulse Stage', kind: 'Techno & house', x: 220, y: 600, color: '#FF55BB', color2: '#B517C9', capacity: 12000, logo: 'pulse' },
  { id: 'dune', name: 'Eclipse Stage', kind: 'Hip-hop & trap', x: 640, y: 690, color: '#B9ACFF', color2: '#5B3FD9', capacity: 18000, logo: 'eclipse' },
  { id: 'lagoon', name: 'Wave Stage', kind: 'Drum & bass, garage', x: 745, y: 1015, color: '#4FFFD3', color2: '#1F7BFF', capacity: 8000, logo: 'wave' },
  { id: 'sunset', name: 'Solar Stage', kind: 'Indie, afro & chill', x: 330, y: 960, color: '#FFAD25', color2: '#FF4A1C', capacity: 6000, logo: 'solar' },
];

// în ce direcție stă publicul față de scenă (grade; 0 = est, 90 = sud)
export const FACING = { horizon: 90, dome: 0, dune: 180, lagoon: 215, sunset: 10 };

export const ARTISTS = [
  // headlineri Main Stage
  { id: 'kairo', name: 'KAIRO', genre: 'hip-hop', stage: 'horizon', tier: 'headliner', origin: 'RO' },
  { id: 'miravolt', name: 'Mira Volt', genre: 'pop', stage: 'horizon', tier: 'headliner', origin: 'UK' },
  { id: 'lunarkids', name: 'Lunar Kids', genre: 'indie', stage: 'horizon', tier: 'main', origin: 'SE' },
  { id: 'ozzyrae', name: 'Ozzy Rae', genre: 'trap', stage: 'horizon', tier: 'main', origin: 'US' },
  { id: 'vela', name: 'VELA', genre: 'pop', stage: 'horizon', tier: 'main', origin: 'RO' },
  { id: 'neonsaints', name: 'Neon Saints', genre: 'hip-hop', stage: 'horizon', tier: 'main', origin: 'FR' },
  // Pulse Stage
  { id: 'halcyon', name: 'DJ Halcyon', genre: 'techno', stage: 'dome', tier: 'headliner', origin: 'DE' },
  { id: 'staticbloom', name: 'Static Bloom', genre: 'house', stage: 'dome', tier: 'main', origin: 'NL' },
  { id: 'polarclub', name: 'Polar Club', genre: 'techno', stage: 'dome', tier: 'main', origin: 'RO' },
  { id: 'junonyx', name: 'Juno Nyx', genre: 'house', stage: 'dome', tier: 'main', origin: 'IT' },
  { id: 'aether', name: 'Aether 909', genre: 'techno', stage: 'dome', tier: 'rising', origin: 'PL' },
  { id: 'softwire', name: 'Softwire', genre: 'house', stage: 'dome', tier: 'rising', origin: 'RO' },
  // Eclipse Stage
  { id: 'ricoblanco', name: 'Rico Blanco', genre: 'trap', stage: 'dune', tier: 'headliner', origin: 'ES' },
  { id: 'ghostline', name: 'Ghostline', genre: 'hip-hop', stage: 'dune', tier: 'main', origin: 'RO' },
  { id: 'yungdelta', name: 'Yung Delta', genre: 'trap', stage: 'dune', tier: 'main', origin: 'US' },
  { id: 'sava', name: 'SAVA', genre: 'hip-hop', stage: 'dune', tier: 'main', origin: 'RO' },
  { id: 'nightcourt', name: 'Night Court', genre: 'drill', stage: 'dune', tier: 'rising', origin: 'UK' },
  { id: 'luxe', name: 'Lil Luxe', genre: 'trap', stage: 'dune', tier: 'rising', origin: 'RO' },
  // Wave Stage
  { id: 'tidewalker', name: 'Tidewalker', genre: 'drum & bass', stage: 'lagoon', tier: 'headliner', origin: 'UK' },
  { id: 'pulsar', name: 'Pulsar Twins', genre: 'drum & bass', stage: 'lagoon', tier: 'main', origin: 'BE' },
  { id: 'garageboy', name: 'Garage Boy', genre: 'garage', stage: 'lagoon', tier: 'main', origin: 'UK' },
  { id: 'liquidmoon', name: 'Liquid Moon', genre: 'drum & bass', stage: 'lagoon', tier: 'rising', origin: 'RO' },
  { id: 'subtera', name: 'Subtera', genre: 'garage', stage: 'lagoon', tier: 'rising', origin: 'HU' },
  { id: 'raveon', name: 'Rave-On', genre: 'drum & bass', stage: 'lagoon', tier: 'rising', origin: 'RO' },
  // Solar Stage
  { id: 'amaraa', name: 'Amaraa', genre: 'afro', stage: 'sunset', tier: 'headliner', origin: 'NG' },
  { id: 'paloma', name: 'Paloma Grey', genre: 'indie', stage: 'sunset', tier: 'main', origin: 'PT' },
  { id: 'coastal', name: 'Coastal Kids', genre: 'indie', stage: 'sunset', tier: 'main', origin: 'RO' },
  { id: 'mellow', name: 'Mellow Orbit', genre: 'chill', stage: 'sunset', tier: 'rising', origin: 'GR' },
  { id: 'kenji', name: 'Kenji Sol', genre: 'afro', stage: 'sunset', tier: 'rising', origin: 'JP' },
  { id: 'iris', name: 'Iris Moreau', genre: 'chill', stage: 'sunset', tier: 'rising', origin: 'FR' },
];

export const artistById = Object.fromEntries(ARTISTS.map(a => [a.id, a]));
export const stageById = Object.fromEntries(STAGES.map(s => [s.id, s]));

// Program: fiecare scenă are 6 seturi, din 17:00 până la ~05:00 (minute de la 00:00 ale zilei de festival)
export const SCHEDULE = (() => {
  const out = [];
  for (const st of STAGES) {
    const list = ARTISTS.filter(a => a.stage === st.id);
    // ordine: rising -> main -> headliner la ora de vârf, apoi un main la final
    const order = [...list.filter(a => a.tier === 'rising'), ...list.filter(a => a.tier === 'main')];
    const heads = list.filter(a => a.tier === 'headliner');
    const late = order.pop();
    order.push(...heads, late);
    const offsets = { horizon: 0, dome: 20, dune: 10, lagoon: 30, sunset: -30 };
    let t = 17 * 60 + offsets[st.id];
    order.forEach((a, i) => {
      const dur = a.tier === 'headliner' ? 100 : a.tier === 'main' ? 80 : 60;
      out.push({ id: `${st.id}-${i}`, artist: a.id, stage: st.id, start: t, end: t + dur });
      t += dur + 20;
    });
  }
  return out.sort((a, b) => a.start - b.start);
})();

// Culori în stilul pinilor Apple Maps (mod întunecat): fiecare categorie are culoarea și glifa ei.
export const POI_TYPES = {
  gate: { label: 'Intrare', icon: 'ticket', color: '#8E8E93' },
  food: { label: 'Mâncare', icon: 'food', color: '#FF9F0A' },
  bar: { label: 'Bar', icon: 'martini', color: '#BF5AF2' },
  water: { label: 'Apă gratuită', icon: 'water', color: '#40C8E0' },
  wc: { label: 'Toalete', icon: 'wc', color: '#5E5CE6' },
  medic: { label: 'Prim ajutor', icon: 'medic', color: '#FF453A' },
  merch: { label: 'Merch', icon: 'merch', color: '#FF6482' },
  charge: { label: 'Încărcare telefon', icon: 'charge', color: '#30D158' },
  meet: { label: 'Punct de întâlnire', icon: 'flag', color: '#FFD60A' },
};

// q = minute de coadă estimate (pornire), cap = debit (oameni/min)
export const POIS = [
  { id: 'g1', type: 'gate', name: 'Poarta A · Nord', x: 90, y: 1250, q: 18 },
  { id: 'g2', type: 'gate', name: 'Poarta B · Sud', x: 470, y: 1345, q: 6 },
  { id: 'g3', type: 'gate', name: 'Poarta C · Camping', x: 60, y: 420, q: 11 },
  { id: 'f1', type: 'food', name: 'Food Court Central', x: 430, y: 610, q: 14, menu: 'court' },
  { id: 'f2', type: 'food', name: 'Street Food Eclipse', x: 790, y: 560, q: 7, menu: 'street', icon: 'burger' },
  { id: 'f3', type: 'food', name: 'Pizza Wave', x: 590, y: 1110, q: 4, menu: 'pizza', icon: 'pizza' },
  { id: 'b1', type: 'bar', name: 'Bar Main Stage', x: 640, y: 330, q: 12, menu: 'bar' },
  { id: 'b2', type: 'bar', name: 'Bar Pulse', x: 330, y: 470, q: 9, menu: 'bar' },
  { id: 'b3', type: 'bar', name: 'Beach Bar', x: 845, y: 820, q: 3, menu: 'beach', icon: 'umbrella' },
  { id: 'b4', type: 'bar', name: 'Bar Solar', x: 200, y: 1040, q: 5, menu: 'bar' },
  { id: 'w1', type: 'water', name: 'Apă · Main Stage', x: 330, y: 330 },
  { id: 'w2', type: 'water', name: 'Apă · Central', x: 520, y: 520 },
  { id: 'w3', type: 'water', name: 'Apă · Eclipse', x: 770, y: 740 },
  { id: 'w4', type: 'water', name: 'Apă · Solar', x: 440, y: 1080 },
  { id: 'w5', type: 'water', name: 'Apă · Pulse', x: 120, y: 760 },
  { id: 't1', type: 'wc', name: 'Toalete Nord', x: 250, y: 260, q: 6 },
  { id: 't2', type: 'wc', name: 'Toalete Central', x: 540, y: 860, q: 10 },
  { id: 't3', type: 'wc', name: 'Toalete Sud', x: 280, y: 1220, q: 3 },
  { id: 'm1', type: 'medic', name: 'Punct medical', x: 500, y: 960 },
  { id: 'm2', type: 'medic', name: 'Punct medical Nord', x: 700, y: 180 },
  { id: 'mr', type: 'merch', name: 'Merch Store', x: 640, y: 1240, q: 8 },
  { id: 'c1', type: 'charge', name: 'Stație încărcare', x: 380, y: 760 },
  { id: 'mp1', type: 'meet', name: 'Turnul cu ceas', x: 450, y: 780 },
  { id: 'mp2', type: 'meet', name: 'Roata mare', x: 160, y: 900 },
  { id: 'mp3', type: 'meet', name: 'Steagul FestOS', x: 610, y: 450 },
  { id: 'mp4', type: 'meet', name: 'Farul de pe plajă', x: 860, y: 1120 },
  // spații adăugate ca festivalul să pară plin: mâncare, baruri și utilități pe toată suprafața
  { id: 'f4', type: 'food', name: 'Langoși & Gogoși', x: 420, y: 495, q: 6, menu: 'langos', icon: 'food' },
  { id: 'f5', type: 'food', name: 'Shaormeria Plajă', x: 720, y: 825, q: 5, menu: 'street', icon: 'burger' },
  { id: 'f6', type: 'food', name: 'Vegan Corner', x: 90, y: 960, q: 3, menu: 'wok', icon: 'leaf' },
  { id: 'f7', type: 'food', name: 'Burger Truck', x: 315, y: 1110, q: 8, menu: 'street', icon: 'burger' },
  { id: 'f8', type: 'food', name: 'Gelato & Churros', x: 390, y: 1155, q: 4, menu: 'sweets', icon: 'icecream' },
  { id: 'f9', type: 'food', name: 'Wok Station', x: 525, y: 1215, q: 6, menu: 'wok', icon: 'soup' },
  { id: 'f10', type: 'food', name: 'Cafenea Camping', x: 135, y: 375, q: 4, menu: 'coffee', icon: 'coffee' },
  { id: 'f11', type: 'food', name: 'Coffee & Clătite', x: 180, y: 1275, q: 3, menu: 'coffee', icon: 'coffee' },
  { id: 'b5', type: 'bar', name: 'Cocktail Lab', x: 735, y: 345, q: 7, menu: 'bar' },
  { id: 'b6', type: 'bar', name: 'Craft Beer Garden', x: 285, y: 750, q: 5, menu: 'bar', icon: 'beer' },
  { id: 'b7', type: 'bar', name: 'Shot Bar', x: 105, y: 1155, q: 2, menu: 'bar' },
  { id: 'b8', type: 'bar', name: 'Garden Bar', x: 705, y: 1170, q: 4, menu: 'bar', icon: 'beer' },
  { id: 'b9', type: 'bar', name: 'Lounge Wave', x: 600, y: 930, q: 6, menu: 'bar' },
  { id: 't4', type: 'wc', name: 'Toalete Camping', x: 225, y: 360, q: 4 },
  { id: 't5', type: 'wc', name: 'Toalete Est', x: 540, y: 1035, q: 3 },
  { id: 'w6', type: 'water', name: 'Apă · Parc', x: 75, y: 1050 },
  { id: 'w7', type: 'water', name: 'Apă · Solar Vest', x: 255, y: 825 },
  { id: 'c2', type: 'charge', name: 'Încărcare · Intrare Sud', x: 420, y: 1230 },
];

export const FRIENDS = [
  { id: 'radu', name: 'Radu', color: '#22D3EE', x: 610, y: 760 },
  { id: 'ana', name: 'Ana', color: '#F472B6', x: 300, y: 650 },
  { id: 'vlad', name: 'Vlad', color: '#FDE047', x: 520, y: 330 },
  { id: 'ioana', name: 'Ioana', color: '#4ADE80', x: 700, y: 980 },
];

// Treasure hunt: ghicitori care duc la un loc de pe hartă
export const TREASURES = [
  { id: 'tr1', riddle: 'Am ace, dar nu cos. Arăt ora, dar nu vorbesc. Găsește-mă unde se întâlnesc prietenii.', x: 450, y: 780, prize: 'Tricou VYRA ediție limitată' },
  { id: 'tr2', riddle: 'Lumina mea ghidează corăbiile, dar azi ghidează raverii. Caută lângă valuri.', x: 860, y: 1120, prize: 'Bandană FestOS + 2 jetoane de bar' },
  { id: 'tr3', riddle: 'Sub cupola unde basul nu se oprește niciodată, comoara stă la apa rece.', x: 120, y: 760, prize: 'Poster semnat de DJ Halcyon' },
];

export const QUIZ = [
  { q: 'Pe ce scenă cântă KAIRO?', a: ['Eclipse Stage', 'Main Stage', 'Wave Stage', 'Pulse Stage'], c: 1 },
  { q: 'Ce gen cântă Tidewalker?', a: ['Afro', 'Techno', 'Drum & bass', 'Indie'], c: 2 },
  { q: 'De unde e DJ Halcyon?', a: ['Germania', 'Olanda', 'România', 'Italia'], c: 0 },
  { q: 'Care artist e headliner pe Solar Stage?', a: ['Paloma Grey', 'Amaraa', 'Kenji Sol', 'Iris Moreau'], c: 1 },
  { q: 'Cine NU cântă pe Eclipse Stage?', a: ['Rico Blanco', 'SAVA', 'Ghostline', 'Static Bloom'], c: 3 },
  { q: 'Mira Volt e cunoscută pentru ce gen?', a: ['Pop', 'Trap', 'Garage', 'Techno'], c: 0 },
  { q: 'Câte scene are VYRA?', a: ['3', '4', '5', '6'], c: 2 },
  { q: 'Ce artist român deschide seara pe Pulse Stage?', a: ['Softwire', 'Polar Club', 'VELA', 'Liquid Moon'], c: 0 },
];

// fit-uri demo pe categorii (poze reale de la Fit Check): solo = 1 persoană, duo = 2, grup = 3+
export const FITS = [
  { id: 'fit-solo1', user: 'ana.mrc', votes: 418, img: '../assets/fits/solo-1.webp', category: 'solo', gender: 'girls' },
  { id: 'fit-solo2', user: 'vlad.cargo', votes: 377, img: '../assets/fits/solo-2.webp', category: 'solo', gender: 'boys' },
  { id: 'fit-solo3', user: 'denisa.blue', votes: 351, img: '../assets/fits/solo-3.webp', category: 'solo', gender: 'girls' },
  { id: 'fit-solo4', user: 'tudor.92', votes: 264, img: '../assets/fits/solo-4.webp', category: 'solo', gender: 'boys' },
  { id: 'fit-solo5', user: 'rares.linen', votes: 203, img: '../assets/fits/solo-5.webp', category: 'solo', gender: 'boys' },
  { id: 'fit-solo6', user: 'ilinca.plaid', votes: 171, img: '../assets/fits/solo-6.webp', category: 'solo', gender: 'girls' },
  { id: 'fit-duo1', user: 'maria&alex', votes: 395, img: '../assets/fits/duo-1.webp', category: 'duo' },
  { id: 'fit-duo2', user: 'bia_si_ioana', votes: 338, img: '../assets/fits/duo-2.webp', category: 'duo' },
  { id: 'fit-duo3', user: 'mihnea.duo', votes: 246, img: '../assets/fits/duo-3.webp', category: 'duo' },
  { id: 'fit-grup1', user: 'gasca_sunset', votes: 402, img: '../assets/fits/grup-1.webp', category: 'grup' },
  { id: 'fit-grup2', user: 'night_crew', votes: 311, img: '../assets/fits/grup-2.webp', category: 'grup' },
  { id: 'fit-grup3', user: 'vyra_squad', votes: 229, img: '../assets/fits/grup-3.webp', category: 'grup' },
];

export const GENRES = ['hip-hop', 'trap', 'drill', 'techno', 'house', 'drum & bass', 'garage', 'pop', 'indie', 'afro', 'chill'];

// Rețeaua de alei (pentru rutare)
export const NODES = {
  n1: [470, 1300], n2: [470, 1150], n3: [450, 990], n4: [450, 790], n5: [460, 620], n6: [470, 440], n7: [470, 345],
  n8: [295, 610], n9: [575, 705], n10: [690, 990], n11: [395, 955], n12: [150, 1220], n13: [110, 440], n14: [170, 880],
  n15: [810, 790], n16: [835, 1100], n17: [640, 1205], n18: [700, 410],
};
export const EDGES = [
  ['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4'], ['n4', 'n5'], ['n5', 'n6'], ['n6', 'n7'], ['n5', 'n8'], ['n4', 'n8'], ['n8', 'n13'],
  ['n13', 'n6'], ['n4', 'n9'], ['n9', 'n15'], ['n15', 'n16'], ['n16', 'n10'], ['n10', 'n3'], ['n9', 'n10'], ['n3', 'n11'],
  ['n11', 'n14'], ['n14', 'n8'], ['n14', 'n12'], ['n12', 'n1'], ['n1', 'n17'], ['n17', 'n10'], ['n2', 'n17'], ['n6', 'n18'],
  ['n18', 'n9'], ['n18', 'n15'], ['n11', 'n12'],
];
