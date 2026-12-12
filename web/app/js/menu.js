// Meniuri pentru baruri și locurile cu mâncare.
// Fiecare locație primește un meniu generat din tipul ei (food court, street food, pizza, bar, beach bar):
// produsele, prețurile și valorile sunt alese pseudo-aleator, dar stabil (același meniu la fiecare deschidere).
// Detaliile fiecărui produs: alergeni (cele 14 din regulamentul UE 1169/2011), kcal, macronutrienți, sare, alcool.
import { POI_TYPES } from './data.js';
import { state, save, queue, queueLevel } from './store.js';
import { icon } from './art.js';
import { $, $$, esc, openPage, openSheet, closeSheet, toast, haptic } from './ui.js';

export const ALLERGENS = {
  gluten: 'Gluten', crustacee: 'Crustacee', oua: 'Ouă', peste: 'Pește', arahide: 'Arahide', soia: 'Soia', lapte: 'Lapte',
  nuci: 'Fructe cu coajă', telina: 'Țelină', mustar: 'Muștar', susan: 'Susan', sulfiti: 'Sulfiți', lupin: 'Lupin', moluste: 'Moluște',
};
const TAGS = { vegan: ['Vegan', 'leaf'], veg: ['Vegetarian', 'leaf'], picant: ['Picant', 'flame'], fg: ['Fără gluten', 'check'] };

// I(nume, descriere, [preț min, max], porție, alergeni, etichete, [proteine, carbohidrați, grăsimi], % alcool)
const I = (n, d, p, s, a = '', t = '', m = [0, 0, 0], abv = 0) => ({ n, d, p, s, a: a ? a.split(' ') : [], t: t ? t.split(' ') : [], m, abv });

const SOFT = [
  I('Limonadă cu mentă', 'Lămâie stoarsă, mentă proaspătă, sirop de trestie, apă minerală', [14, 18], '500 ml', '', 'vegan', [0, 32, 0]),
  I('Limonadă cu fructe de pădure', 'Zmeură, mure, lămâie și puțin busuioc', [16, 19], '500 ml', '', 'vegan', [0, 36, 0]),
  I('Cola', 'Rece, cu gheață și lămâie', [10, 13], '330 ml', '', 'vegan', [0, 35, 0]),
  I('Ice tea piersică', 'Ceai negru rece, piersică, fără conservanți', [11, 14], '500 ml', '', 'vegan', [0, 24, 0]),
  I('Apă plată', 'Apă minerală naturală, rece', [7, 9], '500 ml', '', 'vegan', [0, 0, 0]),
  I('Apă minerală', 'Apă carbogazoasă naturală', [7, 9], '500 ml', '', 'vegan', [0, 0, 0]),
  I('Energizant', 'Doză rece, cu taurină și cofeină', [13, 16], '250 ml', '', 'vegan', [0, 27, 0]),
  I('Fresh de portocale', 'Portocale stoarse pe loc', [18, 22], '330 ml', '', 'vegan', [2, 30, 0]),
  I('Cold brew', 'Cafea extrasă la rece 18 ore, cu gheață', [15, 18], '300 ml', '', 'vegan', [1, 2, 0]),
];
const BEER = [
  I('Lager la draft', 'Bere blondă, ușoară, servită foarte rece', [16, 19], '500 ml', 'gluten', 'vegan', [2, 18, 0], 5),
  I('IPA craft', 'Notă de citrice și pin, amăruie, de la o berărie locală', [21, 25], '400 ml', 'gluten', 'vegan', [2, 17, 0], 6.5),
  I('Bere de grâu', 'Nefiltrată, cu note de banană și cuișoare', [18, 22], '500 ml', 'gluten', 'vegan', [2, 20, 0], 5.2),
  I('Bere fără alcool', 'Lager fără alcool, la fel de rece', [13, 16], '500 ml', 'gluten', 'vegan', [1, 22, 0], 0.5),
  I('Cidru de mere', 'Sec, din mere românești', [17, 20], '330 ml', 'sulfiti', 'vegan fg', [0, 15, 0], 4.5),
  I('Radler lămâie', 'Bere cu limonadă, jumătate-jumătate', [14, 17], '500 ml', 'gluten', 'vegan', [1, 28, 0], 2),
];

const POOLS = {
  burgers: [
    I('Smash Burger Clasic', 'Două chiftele de vită smash, cheddar, ceapă caramelizată, sosul casei, chiflă brioche', [38, 46], '320 g', 'gluten lapte oua mustar susan', '', [34, 42, 38]),
    I('Crispy Chicken Burger', 'Piept de pui pane crocant, iceberg, castraveți murați, maioneză cu lămâie', [36, 42], '300 g', 'gluten oua mustar susan', '', [32, 52, 26]),
    I('Truffle Double', 'Vită maturată, Emmental, maioneză cu trufe, rucola', [52, 62], '360 g', 'gluten lapte oua mustar', '', [42, 44, 46]),
    I('Smoky Plant Burger', 'Chiftea vegetală, cheddar vegan, roșii, ceapă roșie, sos BBQ afumat', [39, 45], '310 g', 'gluten soia susan telina', 'vegan', [24, 50, 24]),
    I('Halloumi Burger', 'Halloumi la grătar, ardei copți, pesto de busuioc, chiflă cu semințe', [37, 43], '290 g', 'gluten lapte nuci susan', 'veg', [26, 46, 32]),
    I('Spicy Jalapeño', 'Vită, pepper jack, jalapeño, sos chipotle, ceapă crocantă', [40, 47], '330 g', 'gluten lapte oua mustar', 'picant', [36, 44, 40]),
  ],
  street: [
    I('Cartofi cu rozmarin', 'Cartofi tăiați manual, sare de mare, rozmarin', [15, 19], '250 g', '', 'vegan fg', [5, 48, 17]),
    I('Loaded Fries', 'Cartofi, cheddar topit, bacon crocant, ceapă verde, sos ranch', [26, 32], '350 g', 'lapte oua mustar', 'fg', [18, 55, 36]),
    I('Hot dog New York', 'Crenvurst de vită, ceapă prăjită, muștar, ketchup', [22, 27], '220 g', 'gluten mustar susan', '', [14, 36, 22]),
    I('Aripioare buffalo', 'Aripioare de pui în sos buffalo, dip de brânză albastră, țelină', [32, 38], '6 buc.', 'lapte oua telina', 'picant fg', [30, 8, 32]),
    I('Nachos cu guacamole', 'Chips de porumb, guacamole, pico de gallo, smântână', [24, 29], '300 g', 'lapte', 'veg fg', [10, 60, 30]),
    I('Corn dog', 'Crenvurst în aluat de porumb, prăjit, cu muștar dulce', [18, 22], '180 g', 'gluten oua lapte mustar', '', [12, 34, 20]),
  ],
  tacos: [
    I('Tacos al pastor', 'Porc marinat cu ananas, coriandru, ceapă, tortilla de porumb', [28, 34], '3 buc.', '', 'picant fg', [26, 40, 22]),
    I('Tacos cu pui chipotle', 'Pui la grătar, sos chipotle, salsa de porumb, smântână', [27, 32], '3 buc.', 'lapte', 'picant fg', [28, 38, 18]),
    I('Tacos cu ciuperci', 'Ciuperci pleurotus crocante, fasole neagră, salsa verde', [25, 30], '3 buc.', '', 'vegan fg', [12, 44, 14]),
    I('Wrap shawarma', 'Pui marinat, salată, roșii, sos de usturoi, lipie', [29, 34], '380 g', 'gluten susan lapte', '', [34, 52, 24]),
    I('Burrito de vită', 'Vită, orez, fasole, cheddar, guacamole, tortilla de grâu', [34, 39], '420 g', 'gluten lapte', '', [36, 74, 28]),
    I('Quesadilla cu brânză', 'Cheddar, mozzarella, ardei, ceapă, tortilla de grâu', [24, 28], '260 g', 'gluten lapte', 'veg', [22, 40, 26]),
  ],
  bowls: [
    I('Poke bowl cu somon', 'Somon crud marinat, orez, edamame, avocado, castravete, susan', [42, 48], '400 g', 'peste soia susan', '', [30, 62, 20]),
    I('Bowl teriyaki', 'Pui glazurat teriyaki, orez iasomie, broccoli, ceapă verde', [36, 41], '420 g', 'soia susan gluten', '', [34, 70, 14]),
    I('Bowl cu falafel', 'Falafel, hummus, quinoa, varză murată, sos tahini', [33, 38], '380 g', 'susan', 'vegan', [18, 58, 24]),
  ],
  sides: [
    I('Cartofi dulci', 'Cartofi dulci prăjiți, sare afumată, maioneză vegană', [18, 22], '250 g', 'mustar', 'vegan fg', [3, 52, 16]),
    I('Elote', 'Porumb copt, brânză feta, chili, lime', [16, 19], '1 știulete', 'lapte oua', 'veg picant fg', [8, 30, 14]),
    I('Onion rings', 'Inele de ceapă în aluat de bere', [17, 20], '200 g', 'gluten lapte', 'veg', [5, 42, 22]),
  ],
  pizza: [
    I('Margherita', 'Roșii San Marzano, fior di latte, busuioc, ulei de măsline', [36, 42], '30 cm', 'gluten lapte', 'veg', [30, 98, 24]),
    I('Diavola', 'Salam picant, mozzarella, roșii, ulei cu chili', [42, 48], '30 cm', 'gluten lapte', 'picant', [36, 96, 34]),
    I('Quattro formaggi', 'Mozzarella, gorgonzola, parmezan, taleggio', [44, 50], '30 cm', 'gluten lapte', 'veg', [40, 92, 42]),
    I('Prosciutto e funghi', 'Șuncă praga, ciuperci, mozzarella, roșii', [42, 47], '30 cm', 'gluten lapte', '', [38, 96, 30]),
    I('Tartufo', 'Cremă de trufe, ciuperci, mozzarella, rucola', [49, 56], '30 cm', 'gluten lapte', 'veg', [34, 94, 36]),
    I('Marinara', 'Roșii, usturoi, oregano, ulei de măsline', [30, 34], '30 cm', 'gluten', 'vegan', [18, 100, 14]),
    I('Mortadella e pistacchio', 'Mortadella, burrata, fistic, lămâie', [52, 58], '30 cm', 'gluten lapte nuci', '', [40, 92, 44]),
  ],
  focaccia: [
    I('Focaccia cu rozmarin', 'Aluat maturat 48 de ore, rozmarin, sare de mare', [16, 19], '200 g', 'gluten', 'vegan', [10, 66, 14]),
    I('Bruschete', 'Pâine prăjită, roșii, usturoi, busuioc', [19, 23], '4 buc.', 'gluten', 'vegan', [8, 44, 10]),
    I('Arancini', 'Bile de risotto cu mozzarella, pane, sos de roșii', [24, 28], '4 buc.', 'gluten lapte oua', 'veg', [14, 52, 22]),
    I('Salată caprese', 'Roșii, mozzarella di bufala, busuioc, pesto', [27, 31], '250 g', 'lapte nuci', 'veg fg', [18, 8, 26]),
  ],
  dessert: [
    I('Churros cu ciocolată', 'Churros calzi, zahăr cu scorțișoară, dip de ciocolată', [19, 23], '6 buc.', 'gluten lapte oua', 'veg', [6, 58, 22]),
    I('Clătită Nutella & banană', 'Clătită subțire, cremă de alune, banană', [20, 24], '220 g', 'gluten lapte oua nuci soia', 'veg', [9, 70, 20]),
    I('Înghețată artizanală', 'Două cupe: vanilie de Madagascar și fistic', [17, 21], '2 cupe', 'lapte oua nuci', 'veg fg', [6, 34, 16]),
    I('Gofră belgiană', 'Gofră caldă, frișcă, căpșuni', [21, 25], '200 g', 'gluten lapte oua', 'veg', [8, 62, 24]),
    I('Tiramisu', 'Mascarpone, savoiarzi, espresso, cacao', [22, 26], '150 g', 'gluten lapte oua', 'veg', [8, 40, 26]),
    I('Cannoli siciliene', 'Ricotta dulce, coajă de portocală, fistic', [20, 24], '2 buc.', 'gluten lapte nuci', 'veg', [10, 46, 22]),
  ],
  cocktails: [
    I('Aperol Spritz', 'Aperol, prosecco, apă minerală, portocală', [32, 38], '350 ml', 'sulfiti', 'vegan fg', [0, 18, 0], 11),
    I('Gin Tonic', 'Gin, apă tonică premium, castravete, piper roz', [34, 40], '350 ml', '', 'vegan fg', [0, 16, 0], 12),
    I('Mojito', 'Rom alb, lime, mentă, zahăr brun, sifon', [33, 39], '350 ml', '', 'vegan fg', [0, 24, 0], 11),
    I('Moscow Mule', 'Vodcă, ginger beer, lime, mentă', [34, 39], '350 ml', '', 'vegan fg', [0, 22, 0], 11),
    I('Espresso Martini', 'Vodcă, lichior de cafea, espresso proaspăt', [36, 42], '150 ml', '', 'vegan fg', [0, 14, 0], 20),
    I('Negroni', 'Gin, Campari, vermut roșu, coajă de portocală', [36, 42], '120 ml', 'sulfiti', 'vegan fg', [0, 12, 0], 24),
    I('Paloma', 'Tequila, grapefruit, lime, sare', [35, 40], '350 ml', '', 'vegan fg', [0, 20, 0], 11),
    I('Whisky Sour', 'Bourbon, lămâie, sirop, albuș spumat', [36, 42], '200 ml', 'oua', 'fg', [2, 14, 0], 15),
    I('Pornstar Martini', 'Vodcă vanilie, fructul pasiunii, shot de prosecco', [38, 44], '200 ml', 'sulfiti', 'vegan fg', [0, 22, 0], 16),
    I('Cuba Libre', 'Rom, cola, lime', [30, 35], '350 ml', '', 'vegan fg', [0, 26, 0], 10),
  ],
  tropical: [
    I('Piña Colada', 'Rom, ananas, cremă de cocos, frappé', [38, 44], '400 ml', 'lapte', 'veg fg', [1, 48, 10], 9),
    I('Sex on the Beach', 'Vodcă, lichior de piersici, portocale, merișoare', [35, 40], '400 ml', '', 'vegan fg', [0, 34, 0], 9),
    I('Mai Tai', 'Rom brun și alb, curaçao, lime, sirop de migdale', [40, 46], '300 ml', 'nuci', 'vegan fg', [0, 24, 0], 16),
    I('Blue Lagoon', 'Vodcă, blue curaçao, limonadă', [34, 39], '400 ml', '', 'vegan fg', [0, 30, 0], 9),
    I('Frozen Margarita', 'Tequila, triple sec, lime, gheață pisată', [37, 42], '350 ml', '', 'vegan fg', [0, 26, 0], 12),
    I('Hugo Spritz', 'Prosecco, sirop de soc, mentă, lime', [32, 37], '350 ml', 'sulfiti', 'vegan fg', [0, 20, 0], 8),
    I('Tequila Sunrise', 'Tequila, portocale, grenadină', [34, 39], '350 ml', '', 'vegan fg', [0, 32, 0], 10),
  ],
  wine: [
    I('Rosé Dealu Mare', 'Sec, fructe roșii, servit foarte rece', [24, 29], '150 ml', 'sulfiti', 'vegan fg', [0, 3, 0], 12.5),
    I('Prosecco', 'Spumant italian, extra dry', [28, 33], '150 ml', 'sulfiti', 'vegan fg', [0, 2, 0], 11),
    I('Fetească Albă', 'Vin alb sec din Podișul Târnavelor', [23, 27], '150 ml', 'sulfiti', 'vegan fg', [0, 2, 0], 12.5),
  ],
  shots: [
    I('Tequila', 'Blanco, cu sare și lime', [16, 20], '40 ml', '', 'vegan fg', [0, 0, 0], 38),
    I('Jägermeister', 'Rece ca gheața', [15, 19], '40 ml', '', 'vegan fg', [0, 6, 0], 35),
    I('Vodcă', 'Premium, servită rece', [14, 18], '40 ml', '', 'vegan fg', [0, 0, 0], 40),
    I('B-52', 'Kahlúa, Baileys, Grand Marnier, în straturi', [19, 23], '40 ml', 'lapte', 'fg', [0, 8, 1], 26),
    I('Pălincă de prune', 'De Bihor, dublu distilată', [16, 20], '40 ml', '', 'vegan fg', [0, 0, 0], 50),
    I('Shot de fistic', 'Lichior cremos de fistic', [17, 21], '40 ml', 'lapte nuci', 'fg', [0, 9, 2], 17),
  ],
  mocktails: [
    I('Virgin Mojito', 'Lime, mentă, zahăr brun, sifon', [19, 23], '400 ml', '', 'vegan fg', [0, 26, 0]),
    I('Sunset Mocktail', 'Fructul pasiunii, portocale, grenadină, sifon', [20, 24], '400 ml', '', 'vegan fg', [0, 34, 0]),
    I('Ginger Fizz', 'Ghimbir proaspăt, lămâie, miere, apă tonică', [19, 22], '350 ml', '', 'veg fg', [0, 28, 0]),
  ],
  beachsnacks: [
    I('Calamari prăjiți', 'Calamari pane, lămâie, maioneză cu usturoi', [36, 42], '250 g', 'moluste gluten oua', '', [24, 30, 22]),
    I('Creveți tempura', 'Creveți în aluat crocant, sos sweet chili', [44, 50], '8 buc.', 'crustacee gluten oua soia', '', [22, 34, 20]),
    I('Hummus cu pita', 'Hummus de casă, ulei de măsline, boia, pita caldă', [22, 26], '300 g', 'susan gluten', 'vegan', [12, 54, 20]),
    I('Nachos de plajă', 'Chips de porumb, cheddar topit, jalapeño', [24, 28], '280 g', 'lapte', 'veg picant fg', [10, 58, 30]),
  ],
};

// secțiunile fiecărui tip de locație: [titlu, sursă, câte produse, factor zaharuri, e băutură?]
const PROFILES = {
  court: { label: 'Food court', hours: '16:00 – 05:00', sections: [['Burgeri', 'burgers', [4, 5]], ['Street food', 'street', [4, 5]], ['Desert', 'dessert', [3, 4], .62], ['Băuturi', SOFT, [4, 5], .95, 1]] },
  street: { label: 'Street food', hours: '16:00 – 05:00', sections: [['Tacos & wraps', 'tacos', [4, 5]], ['Bowls', 'bowls', [2, 3]], ['Garnituri', 'sides', [2, 3]], ['Băuturi', SOFT, [3, 4], .95, 1]] },
  pizza: { label: 'Pizzerie napoletană', hours: '16:00 – 04:00', sections: [['Pizza napoletană', 'pizza', [5, 6]], ['Focaccia & antipasti', 'focaccia', [3, 4]], ['Desert', 'dessert', [2, 3], .62], ['Băuturi', [...SOFT, ...BEER.slice(0, 2)], [4, 5], .9, 1]] },
  bar: { label: 'Bar', hours: '18:00 – 06:00', sections: [['Cocktailuri', 'cocktails', [5, 7], .95, 1], ['Bere & cidru', BEER, [3, 5], .2, 1], ['Shots', 'shots', [3, 4], .9, 1], ['Fără alcool', [...POOLS.mocktails, ...SOFT], [4, 5], .95, 1]] },
  beach: { label: 'Beach bar', hours: '12:00 – 06:00', sections: [['Cocktailuri tropicale', 'tropical', [5, 6], .95, 1], ['Spritz & vin', 'wine', [2, 3], .9, 1], ['Bere', BEER, [3, 4], .2, 1], ['Gustări', 'beachsnacks', [3, 4]], ['Fără alcool', [...POOLS.mocktails, ...SOFT], [3, 4], .95, 1]] },
};

// ---------- generator pseudo-aleator, stabil per locație ----------
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const cache = {};
export function menuFor(poi) {
  if (cache[poi.id]) return cache[poi.id];
  const prof = PROFILES[poi.menu];
  const R = rng(hash(`festos:${poi.id}:nova-shore-2027`));
  const pick = arr => arr[Math.floor(R() * arr.length)];
  const priceK = poi.menu === 'beach' ? 1.08 : 1;
  const sections = prof.sections.map(([title, src, [mn, mx], sug = 0.12, drink = 0]) => {
    const pool = [...(Array.isArray(src) ? src : POOLS[src])];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const n = Math.min(pool.length, mn + Math.floor(R() * (mx - mn + 1)));
    const items = pool.slice(0, n).map((b, i) => {
      const j = () => 0.92 + R() * 0.16;
      const [p, c, f] = b.m.map(v => Math.round(v * j()));
      const ml = parseInt(b.s) || 0;
      const alcG = b.abv && /ml/.test(b.s) ? ml * b.abv / 100 * 0.789 : 0;
      const kcal = Math.round(4 * p + 4 * c + 9 * f + 7 * alcG);
      const price = Math.round((b.p[0] + R() * (b.p[1] - b.p[0])) * priceK);
      const sugar = Math.round(c * sug * (0.85 + R() * 0.3));
      const salt = drink ? Math.round(R() * 8) / 100 : Math.round((0.8 + R() * 2.6) * 10) / 10;
      return { id: `${poi.id}-${title}-${i}`, name: b.n, desc: b.d, price, size: b.s, allergens: b.a, tags: b.t, prot: p, carb: c, fat: f, sugar, salt, kcal, abv: b.abv, alcG: Math.round(alcG * 10) / 10, drink: !!drink };
    });
    return { title, items };
  });
  // urme posibile (bucătărie comună) și insigne
  const traces = poi.type === 'food' ? ['gluten', 'lapte', 'susan', 'nuci', 'oua'].filter(() => R() < 0.5).slice(0, 3) : ['nuci', 'lapte'].filter(() => R() < 0.5);
  const all = sections.flatMap(s => s.items);
  pick(sections[0].items).badge = 'Popular';
  const nw = pick(all); if (!nw.badge) nw.badge = 'Nou';
  return (cache[poi.id] = { profile: prof, sections, traces });
}

// ---------- interfață ----------
const FILTERS = [['vegan', 'Vegan'], ['veg', 'Vegetarian'], ['fg', 'Fără gluten'], ['fl', 'Fără lactoză'], ['fa', 'Fără alcool']];
let filters = new Set();
const mine = () => state.allergies || [];
const conflicts = it => it.allergens.filter(a => mine().includes(a));
function passes(it) {
  for (const f of filters) {
    if (f === 'vegan' && !it.tags.includes('vegan')) return false;
    if (f === 'veg' && !(it.tags.includes('veg') || it.tags.includes('vegan'))) return false;
    if (f === 'fg' && it.allergens.includes('gluten')) return false;
    if (f === 'fl' && it.allergens.includes('lapte')) return false;
    if (f === 'fa' && it.abv > 0.5) return false;
  }
  return true;
}
const lei = n => `${n} lei`;

export function openMenu(poi) {
  const M = menuFor(poi);
  const T = POI_TYPES[poi.type];
  const q = queue(poi);
  const hasAlc = M.sections.some(s => s.items.some(i => i.abv > 0.5));
  const render = keepScroll => {
    const pageEl = document.querySelector('.page');
    const st = keepScroll ? pageEl.scrollTop : 0;
    const body = openPage(esc(poi.name), `
      <div class="menu-head">
        <span class="menu-ic" style="--c:${T.color}">${icon(poi.icon || T.icon, 22)}</span>
        <div class="grow"><p class="mute" style="font-size:13px">${M.profile.label} · deschis ${M.profile.hours}</p>
          <p style="font-size:13px;margin-top:2px">${q ? `Coadă acum <b class="q-${queueLevel(q.min)}">${q.min} min</b> · ` : ''}card, cash sau brățara FestOS</p></div>
      </div>
      <button class="allergy-bar" data-allergies>${icon('shield', 18)}<span class="grow">${mine().length ? `Te avertizăm pentru: <b>${mine().map(a => ALLERGENS[a]).join(', ')}</b>` : 'Setează alergiile tale și îți marcăm automat produsele'}</span>${icon('chev', 16)}</button>
      <div class="chips menu-filters">${FILTERS.filter(([k]) => k !== 'fa' || hasAlc).map(([k, l]) => `<button class="chip" data-mf="${k}" aria-pressed="${filters.has(k)}">${l}</button>`).join('')}</div>
      <div class="chips menu-cats">${M.sections.map((s, i) => `<button class="chip" data-cat="${i}">${s.title}</button>`).join('')}</div>
      ${M.sections.map((s, si) => {
        const items = s.items.filter(passes);
        return `<section class="menu-sec" id="mcat-${si}"><h3>${s.title}</h3>
          ${items.length ? `<div class="menu-list">${items.map(it => {
            const bad = conflicts(it);
            return `<button class="menu-item${bad.length ? ' warn' : ''}" data-item="${it.id}">
              <span class="grow">
                <span class="mi-name">${esc(it.name)}${it.badge ? `<span class="mi-badge">${it.badge}</span>` : ''}</span>
                <span class="mi-desc">${esc(it.desc)}</span>
                <span class="mi-meta">${it.size} · ${it.kcal} kcal${it.abv > 0.5 ? ` · ${it.abv}% alc.` : ''}${it.tags.filter(t => TAGS[t]).map(t => `<i title="${TAGS[t][0]}">${icon(TAGS[t][1], 12)}${TAGS[t][0]}</i>`).join('')}</span>
                ${bad.length ? `<span class="mi-warn">${icon('alert', 13)}Conține ${bad.map(a => ALLERGENS[a].toLowerCase()).join(', ')}</span>` : ''}
              </span>
              <span class="mi-price">${lei(it.price)}</span>
            </button>`;
          }).join('')}</div>` : '<p class="mute" style="font-size:13px;padding:8px 0">Niciun produs nu se potrivește filtrelor.</p>'}
        </section>`;
      }).join('')}
      <p class="note" style="margin-top:18px">Meniu demo generat pentru ${esc(poi.name)}. Valorile nutriționale sunt orientative, per porție. ${M.traces.length ? `În bucătărie se folosesc și: ${M.traces.map(a => ALLERGENS[a].toLowerCase()).join(', ')}. ` : ''}Dacă ai o alergie severă, întreabă personalul înainte să comanzi.</p>`);
    pageEl.scrollTop = st;
    $$('[data-mf]', body).forEach(b => b.onclick = () => { const k = b.dataset.mf; filters.has(k) ? filters.delete(k) : filters.add(k); haptic(6); render(true); });
    $$('[data-cat]', body).forEach(b => b.onclick = () => { const s = $(`#mcat-${b.dataset.cat}`, body); pageEl.scrollTo({ top: s.offsetTop - 70, behavior: 'smooth' }); });
    $$('[data-item]', body).forEach(b => b.onclick = () => openItem(poi, M.sections.flatMap(s => s.items.map(i => ({ ...i, cat: s.title }))).find(i => i.id === b.dataset.item), M));
    $('[data-allergies]', body).onclick = () => openAllergies(() => render(true));
  };
  render(false);
}

function openItem(poi, it, M) {
  const bad = conflicts(it);
  const row = (l, v, sub) => `<div class="nut-row${sub ? ' sub' : ''}"><span>${l}</span><b>${v}</b></div>`;
  const traces = M.traces.filter(a => !it.allergens.includes(a));
  openSheet(`
    <p class="mute" style="font-size:13px">${esc(it.cat)} · ${esc(poi.name)}</p>
    <div class="row" style="align-items:flex-start;margin-top:4px"><h2 class="grow">${esc(it.name)}</h2><span class="mi-price big">${lei(it.price)}</span></div>
    <p style="margin-top:8px;color:#d1d1d6">${esc(it.desc)}</p>
    <div class="chips" style="flex-wrap:wrap;margin-top:12px"><span class="pill">${it.size}</span>${it.abv > 0.5 ? `<span class="pill">${it.abv}% alcool</span>` : ''}${it.tags.filter(t => TAGS[t]).map(t => `<span class="pill">${icon(TAGS[t][1], 13)}${TAGS[t][0]}</span>`).join('')}</div>
    ${bad.length ? `<div class="card warn-card">${icon('alert', 20)}<div><b>Atenție: conține ${bad.map(a => ALLERGENS[a].toLowerCase()).join(', ')}</b><p>Este în lista ta de alergii.</p></div></div>`
      : traces.some(a => mine().includes(a)) ? `<div class="card warn-card soft">${icon('alert', 20)}<div><b>Poate conține urme de ${traces.filter(a => mine().includes(a)).map(a => ALLERGENS[a].toLowerCase()).join(', ')}</b><p>Bucătăria folosește și acest alergen. Întreabă personalul.</p></div></div>` : ''}
    <div class="section" style="margin-top:20px"><h3>Alergeni</h3>
      ${it.allergens.length ? `<div class="allergen-grid">${it.allergens.map(a => `<span class="allergen${mine().includes(a) ? ' mine' : ''}">${ALLERGENS[a]}</span>`).join('')}</div>` : '<p class="mute" style="font-size:14px;margin-top:6px">Fără alergeni majori declarați.</p>'}
      ${traces.length ? `<p class="mute" style="font-size:12px;margin-top:10px">Poate conține urme de: ${traces.map(a => ALLERGENS[a].toLowerCase()).join(', ')}.</p>` : ''}
    </div>
    <div class="section" style="margin-top:20px"><h3>Valori nutriționale <span class="mute" style="font-weight:500;font-size:13px">· per porție (${it.size})</span></h3>
      <div class="kcal"><b>${it.kcal}</b><span>kcal · ${Math.round(it.kcal * 4.184)} kJ</span><div class="kbar"><i style="width:${Math.min(100, it.kcal / 20)}%"></i></div><small>${Math.round(it.kcal / 20)}% din necesarul zilnic de referință (2000 kcal)</small></div>
      <div class="nut">
        ${row('Grăsimi', `${it.fat} g`)}
        ${row('Carbohidrați', `${it.carb} g`)}
        ${row('din care zaharuri', `${it.sugar} g`, true)}
        ${row('Proteine', `${it.prot} g`)}
        ${row('Sare', `${it.salt} g`)}
        ${it.abv > 0.5 ? row('Alcool', `${it.alcG} g · ${it.abv}% vol.`) : ''}
      </div>
    </div>
    <p class="note" style="margin-top:16px">Valori orientative pentru demo.</p>`);
  haptic(8);
}

function openAllergies(done) {
  const sel = new Set(mine());
  const sh = openSheet(`<h2>Alergiile mele</h2>
    <p class="mute" style="margin:6px 0 14px;font-size:14px">Le păstrăm doar pe telefonul tău. În toate meniurile, produsele care le conțin primesc un avertisment.</p>
    <div class="allergen-grid pick">${Object.entries(ALLERGENS).map(([k, l]) => `<button class="allergen" data-al="${k}" aria-pressed="${sel.has(k)}">${l}</button>`).join('')}</div>
    <button class="btn block" style="margin-top:18px" data-save>Salvează</button>`);
  $$('[data-al]', sh).forEach(b => b.onclick = () => { const k = b.dataset.al; sel.has(k) ? sel.delete(k) : sel.add(k); b.setAttribute('aria-pressed', sel.has(k)); haptic(6); });
  $('[data-save]', sh).onclick = () => { state.allergies = [...sel]; save(); closeSheet(); toast('Salvat', sel.size ? 'Îți marcăm produsele cu alergenii tăi.' : 'Nu ai alergii setate.'); done?.(); };
}

export const hasMenu = poi => !!(poi && poi.menu && PROFILES[poi.menu]);
