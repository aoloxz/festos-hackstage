// Filtru simplu pentru @handle și nume: înjurături și insulte (română + engleză), inclusiv scrise cu cifre sau simboluri.
// Folosit și de server (server/server.js), și de aplicație, ca să vezi imediat de ce nu merge.
const fold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[0]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/[5$]/g, 's').replace(/7/g, 't').replace(/8/g, 'b');
// oriunde în text (sunt destul de lungi ca să nu apară în cuvinte normale)
const ANY = ['fuck', 'fck', 'pizd', 'cunt', 'nigg', 'muist', 'labagi', 'futai', 'fututi', 'futui', 'futum', 'dickhead', 'poponar', 'bozgor', 'jidan', 'retard', 'whore',
  'hitler', 'cacat', 'curva', 'curvi', 'pussy', 'bitch', 'slut', 'nazist', 'handicapat', 'mortiiti', 'mortiimati', 'sugipula', 'muiela', 'pulamea', 'coaiele'];
// ca început de cuvânt (ca să nu prindem „populara” sau „cocktail”)
const START = ['pula', 'pule', 'pulii', 'muie', 'coaie', 'fute', 'futem', 'shit', 'faggot', 'rapist', 'tigan', 'nazi', 'mortii', 'sugaci', 'labar'];
// doar cuvântul întreg
const EXACT = ['coi', 'fut', 'sug', 'sugi', 'cock', 'dick', 'cum', 'fag', 'rape', 'ass', 'mui', 'pl', 'pzd', 'lbg'];

export function badWord(text) {
  const f = fold(text);
  const flat = f.replace(/[^a-z]/g, '');
  if (ANY.some(w => flat.includes(w))) return true;
  const words = f.split(/[^a-z]+/).filter(Boolean);
  return words.some(w => START.some(b => w.startsWith(b)) || EXACT.includes(w));
}
