// Meniuri pentru baruri și locurile cu mâncare.
// Fiecare locație primește un meniu generat din tipul ei (food court, street food, pizza, bar, beach bar):
// produsele, prețurile și valorile sunt alese pseudo-aleator, dar stabil (același meniu la fiecare deschidere).
// Detaliile fiecărui produs: alergeni (cele 14 din regulamentul UE 1169/2011), kcal, macronutrienți, sare, alcool.
import { POI_TYPES } from './data.js';
import { state, save, queue, queueLevel, notify, emit, on, route } from './store.js';
import { icon } from './art.js';
import { $, $$, esc, openPage, openSheet, closeSheet, toast, haptic } from './ui.js';
import { balance, charge, openTopUp } from './hub.js';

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
  langosi: [
    I('Langoș cu brânză și smântână', 'Aluat pufos prăjit, brânză telemea, smântână, mărar', [22, 27], '300 g', 'gluten lapte', 'veg', [16, 70, 30]),
    I('Langoș cu usturoi', 'Ulei cu usturoi, sare de mare, pătrunjel', [17, 21], '250 g', 'gluten', 'vegan', [9, 64, 20]),
    I('Langoș cu cașcaval și șuncă', 'Cașcaval topit, șuncă afumată, ketchup', [25, 30], '330 g', 'gluten lapte', '', [22, 68, 32]),
    I('Langoș cu Nutella', 'Cremă de alune, zahăr pudră', [21, 25], '280 g', 'gluten lapte nuci soia', 'veg', [10, 82, 30]),
  ],
  gogosi: [
    I('Gogoși cu zahăr pudră', 'Gogoși calde, zahăr pudră cu vanilie', [14, 17], '4 buc.', 'gluten lapte oua', 'veg', [8, 60, 18]),
    I('Gogoși cu gem de caise', 'Umplute cu gem de caise de casă', [16, 19], '4 buc.', 'gluten lapte oua', 'veg', [8, 72, 18]),
    I('Papanași', 'Brânză dulce, smântână și dulceață de afine', [24, 28], '2 buc.', 'gluten lapte oua', 'veg', [18, 70, 26]),
  ],
  wok: [
    I('Pad thai cu pui', 'Tăiței de orez, pui, ou, arahide, lime, sos tamarind', [34, 39], '400 g', 'arahide oua soia peste', '', [32, 74, 20]),
    I('Noodles cu legume', 'Tăiței de grâu, legume crocante, sos de soia și ghimbir', [28, 33], '380 g', 'gluten soia susan', 'vegan', [14, 78, 14]),
    I('Orez prăjit cu creveți', 'Orez iasomie, creveți, mazăre, ou, ceapă verde', [36, 41], '380 g', 'crustacee oua soia', '', [24, 70, 16]),
    I('Curry verde cu tofu', 'Lapte de cocos, tofu, legume, orez', [31, 36], '400 g', 'soia', 'vegan picant fg', [18, 62, 22]),
    I('Gyoza', 'Colțunași cu legume și sos ponzu', [22, 26], '6 buc.', 'gluten soia susan', 'vegan', [10, 34, 10]),
  ],
  coffee: [
    I('Espresso', 'Boabe de specialitate, prăjite local', [9, 11], '30 ml', '', 'vegan fg', [0, 0, 0]),
    I('Flat white', 'Espresso dublu, lapte catifelat', [15, 18], '200 ml', 'lapte', 'veg fg', [7, 10, 7]),
    I('Cappuccino', 'Espresso, lapte spumat, cacao', [14, 17], '250 ml', 'lapte', 'veg fg', [7, 10, 7]),
    I('Iced latte', 'Espresso, lapte rece, gheață', [16, 19], '350 ml', 'lapte', 'veg fg', [8, 12, 8]),
    I('Matcha latte', 'Matcha ceremonial, lapte de ovăz', [18, 21], '350 ml', 'gluten', 'vegan', [3, 22, 5]),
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
  langos: { label: 'Langoși & gogoși', hours: '15:00 – 05:00', sections: [['Langoși', 'langosi', [4, 4]], ['Gogoși', 'gogosi', [2, 3], .62], ['Băuturi', SOFT, [3, 4], .95, 1]] },
  wok: { label: 'Asian street food', hours: '16:00 – 04:00', sections: [['Wok & bowls', [...POOLS.wok, ...POOLS.bowls], [5, 6]], ['Băuturi', SOFT, [3, 4], .95, 1]] },
  sweets: { label: 'Deserturi', hours: '14:00 – 04:00', sections: [['Înghețată & deserturi', 'dessert', [4, 5], .62], ['Băuturi', [...SOFT, ...POOLS.coffee], [4, 5], .9, 1]] },
  coffee: { label: 'Cafenea', hours: '08:00 – 04:00', sections: [['Cafea', 'coffee', [4, 5], .5, 1], ['Clătite & dulce', 'dessert', [2, 3], .62], ['Răcoritoare', SOFT, [3, 4], .95, 1]] },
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
            const qty = cartQty(poi, it.id);
            return `<div class="menu-item${bad.length ? ' warn' : ''}" data-item="${it.id}" role="button" tabindex="0">
              <span class="grow">
                <span class="mi-name">${esc(it.name)}${it.badge ? `<span class="mi-badge">${it.badge}</span>` : ''}</span>
                <span class="mi-desc">${esc(it.desc)}</span>
                <span class="mi-meta">${it.size} · ${it.kcal} kcal${it.abv > 0.5 ? ` · ${it.abv}% alc.` : ''}${it.tags.filter(t => TAGS[t]).map(t => `<i title="${TAGS[t][0]}">${icon(TAGS[t][1], 12)}${TAGS[t][0]}</i>`).join('')}</span>
                ${bad.length ? `<span class="mi-warn">${icon('alert', 13)}Conține ${bad.map(a => ALLERGENS[a].toLowerCase()).join(', ')}</span>` : ''}
              </span>
              <span class="mi-side"><span class="mi-price">${lei(it.price)}</span>
                <button class="mi-add${qty ? ' has' : ''}" data-add="${it.id}" aria-label="Adaugă ${esc(it.name)} în comandă">${qty ? `${qty}×` : '+'}</button></span>
            </div>`;
          }).join('')}</div>` : '<p class="mute" style="font-size:13px;padding:8px 0">Niciun produs nu se potrivește filtrelor.</p>'}
        </section>`;
      }).join('')}
      ${cartBar(poi)}
      <p class="note" style="margin-top:18px">Meniu demo generat pentru ${esc(poi.name)}. Valorile nutriționale sunt orientative, per porție. ${M.traces.length ? `În bucătărie se folosesc și: ${M.traces.map(a => ALLERGENS[a].toLowerCase()).join(', ')}. ` : ''}Dacă ai o alergie severă, întreabă personalul înainte să comanzi.</p>`);
    pageEl.scrollTop = st;
    $$('[data-mf]', body).forEach(b => b.onclick = () => { const k = b.dataset.mf; filters.has(k) ? filters.delete(k) : filters.add(k); haptic(6); render(true); });
    $$('[data-cat]', body).forEach(b => b.onclick = () => { const s = $(`#mcat-${b.dataset.cat}`, body); pageEl.scrollTo({ top: s.offsetTop - 70, behavior: 'smooth' }); });
    const flat = M.sections.flatMap(s => s.items.map(i => ({ ...i, cat: s.title })));
    $$('[data-item]', body).forEach(b => b.onclick = () => openItem(poi, flat.find(i => i.id === b.dataset.item), M, () => render(true)));
    $$('[data-add]', body).forEach(b => b.onclick = e => { e.stopPropagation(); addToCart(poi, b.dataset.add); haptic(10); render(true); });
    $('[data-cart]', body)?.addEventListener('click', () => openCart(poi, () => render(true)));
    $('[data-allergies]', body).onclick = () => openAllergies(() => render(true));
  };
  render(false);
}

function openItem(poi, it, M, rerender) {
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
    <p class="note" style="margin-top:16px">Valori orientative pentru demo.</p>
    <button class="btn block" style="margin-top:16px" data-add-one>${icon('menu', 18)}Adaugă în comandă · ${lei(it.price)}</button>`);
  $('.sheet [data-add-one]').onclick = () => { addToCart(poi, it.id); haptic(12); closeSheet(); toast('Adăugat în comandă', `${it.name} · ${lei(it.price)}`); rerender?.(); };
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

// ======================= comandă din meniu, fără coadă =======================
// Coșul e per locație; comanda plătită primește un cod și se ridică de la ghișeul Pre-order.
// Statusul avansează singur (primită → se prepară → gata), iar când e gata primești notificare.
let cart = { poi: null, lines: {} };
const cartQty = (poi, id) => (cart.poi === poi.id ? cart.lines[id] || 0 : 0);
function itemById(poi, id) { return menuFor(poi).sections.flatMap(s => s.items).find(i => i.id === id); }
function addToCart(poi, id, n = 1) {
  if (cart.poi !== poi.id) cart = { poi: poi.id, lines: {} };
  cart.lines[id] = Math.max(0, (cart.lines[id] || 0) + n);
  if (!cart.lines[id]) delete cart.lines[id];
}
function cartLines(poi) { return cart.poi === poi.id ? Object.entries(cart.lines).map(([id, q]) => ({ it: itemById(poi, id), q })) : []; }
function cartBar(poi) {
  const ls = cartLines(poi); if (!ls.length) return '';
  const n = ls.reduce((s, l) => s + l.q, 0), tot = ls.reduce((s, l) => s + l.q * l.it.price, 0);
  return `<button class="cart-bar" data-cart><span class="cb-n">${n}</span><span class="grow">Vezi comanda<small>Ridici fără coadă, de la ghișeul Pre-order</small></span><b>${lei(tot)}</b></button>`;
}
function openCart(poi, rerender) {
  let pay = 'band', adult = false;
  const draw = () => {
    const ls = cartLines(poi);
    if (!ls.length) { closeSheet(); rerender?.(); return; }
    const tot = ls.reduce((s, l) => s + l.q * l.it.price, 0);
    const alc = ls.some(l => l.it.abv > 0.5);
    const sh = openSheet(`<h2>Comanda ta</h2><p class="mute" style="font-size:13px;margin-top:4px">${esc(poi.name)} · ridici de la ghișeul Pre-order, fără să stai la coadă</p>
      <div class="cart-lines">${ls.map(l => `<div class="cl"><span class="grow"><b>${esc(l.it.name)}</b><small>${lei(l.it.price)} · ${l.it.size}</small></span>
        <span class="stepper"><button data-dec="${l.it.id}" aria-label="Mai puțin">−</button><b>${l.q}</b><button data-inc="${l.it.id}" aria-label="Mai mult">+</button></span></div>`).join('')}</div>
      <div class="cart-total"><span>Total</span><b>${lei(tot)}</b></div>
      <h3 style="margin-top:16px">Plătești cu</h3>
      <div class="chips" style="margin-top:8px"><button class="chip" data-pay="band" aria-pressed="${pay === 'band'}">Brățara · ${lei(balance())}</button><button class="chip" data-pay="card" aria-pressed="${pay === 'card'}">Card / Apple Pay</button></div>
      ${alc ? `<label class="age"><input type="checkbox" data-adult ${adult ? 'checked' : ''}> Confirm că am peste 18 ani. La ridicare se verifică brățara de vârstă.</label>` : ''}
      <button class="btn block" style="margin-top:16px" data-place ${alc && !adult ? 'disabled' : ''}>Plătește ${lei(tot)}</button>
      ${pay === 'band' && balance() < tot ? `<p class="note" style="margin-top:12px">Soldul brățării nu ajunge. Când apeși Plătește, îl încarci întâi.</p>` : ''}<p class="note" style="margin-top:12px">Demo: plata e simulată, nu se trage niciun ban.</p>`, { onClose: () => rerender?.() });
    $$('[data-inc]', sh).forEach(b => b.onclick = () => { addToCart(poi, b.dataset.inc, 1); draw(); });
    $$('[data-dec]', sh).forEach(b => b.onclick = () => { addToCart(poi, b.dataset.dec, -1); draw(); });
    $$('[data-pay]', sh).forEach(b => b.onclick = () => { pay = b.dataset.pay; draw(); });
    const ad = $('[data-adult]', sh); if (ad) ad.onchange = () => { adult = ad.checked; draw(); };
    $('[data-place]', sh).onclick = () => { if (pay === 'band' && !charge(tot, `Comandă ${poi.name}`)) { closeSheet(); setTimeout(() => openTopUp({ need: tot, then: () => openCart(poi, rerender) }), 350); return; } const o = placeOrder(poi, ls, tot, pay); cart = { poi: null, lines: {} }; rerender?.(); openOrder(o.id); };
  };
  draw();
}
function placeOrder(poi, ls, total, pay) {
  const items = ls.reduce((s, l) => s + l.q, 0);
  const n = (state.orders || []).length;
  const code = `${'ABCDEFGHJK'[hash(poi.id) % 10]}${String(17 + n * 7 + (Date.now() % 50)).padStart(2, '0')}`;
  // demo: pregătirea durează 40 s + 12 s/produs (în realitate câteva minute, estimate de bar)
  const prep = Math.min(150, 40 + items * 12) * 1000;
  const o = { id: `o${Date.now()}`, code, poiId: poi.id, poiName: poi.name, x: poi.x, y: poi.y, lines: ls.map(l => ({ name: l.it.name, q: l.q, price: l.it.price })), total, pay, at: Date.now(), readyAt: Date.now() + prep, notified: false, done: false };
  state.orders = [...(state.orders || []), o].slice(-10);
  save(); haptic([20, 30, 20]); emit('orders');
  return o;
}
export function orderStatus(o, t = Date.now()) {
  if (o.done) return { k: 'done', label: 'Ridicată', p: 1 };
  if (t >= o.readyAt) return { k: 'ready', label: 'Gata de ridicare', p: 1 };
  if (t - o.at < 6000) return { k: 'received', label: 'Primită', p: 0.12 };
  return { k: 'prep', label: 'Se prepară', p: 0.12 + 0.88 * (t - o.at) / (o.readyAt - o.at) };
}
export const activeOrders = () => (state.orders || []).filter(o => !o.done && Date.now() - o.readyAt < 45 * 60000);
let orderSheetId = null;
export function openOrder(id, { goMap } = {}) {
  const o = (state.orders || []).find(x => x.id === id); if (!o) return;
  const st = orderStatus(o);
  const mins = Math.max(0, Math.ceil((o.readyAt - Date.now()) / 60000));
  const step = (k, l) => { const order = ['received', 'prep', 'ready']; const on = order.indexOf(st.k) >= order.indexOf(k) || st.k === 'done'; return `<div class="os-step${on ? ' on' : ''}"><i></i><span>${l}</span></div>`; };
  const sh = openSheet(`<p class="mute" style="font-size:13px">${esc(o.poiName)} · ghișeul Pre-order</p>
    <div class="order-code"><span>Comanda</span><b>#${o.code}</b></div>
    <div class="os-steps" data-k="${st.k}">${step('received', 'Primită')}${step('prep', 'Se prepară')}${step('ready', 'Gata')}</div>
    <div class="progress" style="margin:4px 0 14px"><i style="width:${st.p * 100}%"></i></div>
    <p style="text-align:center;font:650 15px var(--display)" data-eta>${st.k === 'ready' ? 'E gata! Arată codul la ghișeu.' : st.k === 'done' ? 'Poftă bună!' : `Gata în ~${mins || 1} min. Îți trimitem notificare.`}</p>
    <div style="display:grid;place-items:center;margin:16px 0">${qrSvg(o.code + o.id)}</div>
    <div class="cart-lines">${o.lines.map(l => `<div class="cl"><span class="grow">${l.q}× ${esc(l.name)}</span><span>${lei(l.q * l.price)}</span></div>`).join('')}</div>
    <div class="cart-total"><span>Plătit cu ${o.pay === 'band' ? 'brățara (sold)' : 'cardul'}</span><b>${lei(o.total)}</b></div>
    <div class="btn-row" style="margin-top:14px"><button class="btn" data-go-order>${icon('route', 18)}Du-mă la ghișeu</button>${st.k === 'ready' ? '<button class="btn ghost" data-picked>Am ridicat-o</button>' : ''}</div>`,
  { onClose: () => { orderSheetId = null; } });
  orderSheetId = id;
  $('[data-go-order]', sh).onclick = () => { closeSheet(); (goMap || orderCtx.goMap)?.({ routeTo: [o.x, o.y], dest: { name: `${o.poiName} · Pre-order`, sub: `comanda #${o.code}`, poiId: o.poiId } }); };
  const pk = $('[data-picked]', sh); if (pk) pk.onclick = () => { o.done = true; save(); emit('orders'); closeSheet(); toast('Poftă bună!', 'Comanda a fost ridicată.'); };
}
const orderCtx = {};
export function initOrders(c) { Object.assign(orderCtx, c); }
// verificat la fiecare secundă de bucla aplicației
export function tickOrders() {
  let changed = false;
  for (const o of state.orders || []) {
    if (!o.done && !o.notified && Date.now() >= o.readyAt) {
      o.notified = true; changed = true;
      const r = route([state.me.x, state.me.y], [o.x, o.y]);
      notify(`Comanda #${o.code} e gata`, `Ridic-o de la ghișeul Pre-order, ${o.poiName} (${r.minutes} min de mers). Fără coadă.`, { tag: 'order-' + o.id });
    }
  }
  if (changed) { save(); emit('orders'); }
  // fișa comenzii deschisă: bara avansează, iar la schimbarea etapei se redesenează
  if (orderSheetId) {
    const o = state.orders.find(x => x.id === orderSheetId), steps = document.querySelector('.sheet.open .os-steps');
    if (o && steps) {
      const st = orderStatus(o);
      if (steps.dataset.k !== st.k) openOrder(o.id);
      else { const bar = document.querySelector('.sheet.open .progress i'); if (bar) bar.style.width = `${st.p * 100}%`; const m = document.querySelector('.sheet.open [data-eta]'); if (m && st.k === 'prep') m.textContent = `Gata în ~${Math.max(1, Math.ceil((o.readyAt - Date.now()) / 60000))} min. Îți trimitem notificare.`; }
    }
  }
}
function qrSvg(seed) {
  let h = hash(seed), cells = '';
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const f = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
    const on = f ? (x % 14 === 0 || x % 14 === 6 || y % 14 === 0 || y % 14 === 6 || (x % 14 >= 2 && x % 14 <= 4 && y % 14 >= 2 && y % 14 <= 4)) : ((h = (Math.imul(h, 1103515245) + 12345) >>> 0) & 4);
    if (on) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }
  return `<svg viewBox="-2 -2 25 25" width="132" height="132" style="background:#fff;border-radius:14px"><g fill="#000">${cells}</g></svg>`;
}
