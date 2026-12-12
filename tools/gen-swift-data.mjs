// Generează ios/FestOS/Model/FestData.swift din web/app/js/data.js, ca PWA-ul și aplicația iOS să aibă aceleași date.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const D = await import(path.join(root, 'web/app/js/data.js'));
const S = D;
const q = s => JSON.stringify(s);
const hex = c => `Color(hex: ${q(c)})`;
let o = `// GENERAT de tools/gen-swift-data.mjs din web/app/js/data.js. Nu edita manual.\nimport SwiftUI\n\nenum FestData {\n`;
o += `  static let festivalName = ${q(D.FESTIVAL.name)}\n  static let dates = ${q(D.FESTIVAL.dates)}\n`;
o += `  static let stages: [Stage] = [\n${D.STAGES.map(s => `    Stage(id: ${q(s.id)}, name: ${q(s.name)}, kind: ${q(s.kind)}, x: ${s.x}, y: ${s.y}, color: ${hex(s.color)}, color2: ${hex(s.color2)}, capacity: ${s.capacity})`).join(',\n')}\n  ]\n`;
o += `  static let artists: [Artist] = [\n${D.ARTISTS.map(a => `    Artist(id: ${q(a.id)}, name: ${q(a.name)}, genre: ${q(a.genre)}, stage: ${q(a.stage)}, tier: .${a.tier}, origin: ${q(a.origin)})`).join(',\n')}\n  ]\n`;
o += `  static let schedule: [Slot] = [\n${D.SCHEDULE.map(s => `    Slot(id: ${q(s.id)}, artist: ${q(s.artist)}, stage: ${q(s.stage)}, start: ${s.start}, end: ${s.end})`).join(',\n')}\n  ]\n`;
o += `  static let pois: [POI] = [\n${D.POIS.map(p => `    POI(id: ${q(p.id)}, type: .${p.type}, name: ${q(p.name)}, x: ${p.x}, y: ${p.y}, baseQueue: ${p.q ?? 'nil'})`).join(',\n')}\n  ]\n`;
o += `  static let demoFriends: [DemoFriend] = [\n${D.FRIENDS.map(f => `    DemoFriend(id: ${q(f.id)}, name: ${q(f.name)}, color: ${hex(f.color)}, x: ${f.x}, y: ${f.y})`).join(',\n')}\n  ]\n`;
o += `  static let treasures: [Treasure] = [\n${D.TREASURES.map(t => `    Treasure(id: ${q(t.id)}, riddle: ${q(t.riddle)}, x: ${t.x}, y: ${t.y}, prize: ${q(t.prize)})`).join(',\n')}\n  ]\n`;
o += `  static let quiz: [QuizQ] = [\n${D.QUIZ.map(x => `    QuizQ(q: ${q(x.q)}, a: ${q(x.a)}, c: ${x.c})`).join(',\n')}\n  ]\n`;
o += `  static let genres: [String] = ${q(D.GENRES)}\n`;
if (S) {
  o += `  static let nodes: [String: CGPoint] = [\n${Object.entries(S.NODES).map(([k, v]) => `    ${q(k)}: CGPoint(x: ${v[0]}, y: ${v[1]})`).join(',\n')}\n  ]\n`;
  o += `  static let edges: [(String, String)] = [${S.EDGES.map(([a, b]) => `(${q(a)}, ${q(b)})`).join(', ')}]\n`;
}
o += `}\n`;
mkdirSync(path.join(root, 'ios/FestOS/Model'), { recursive: true });
writeFileSync(path.join(root, 'ios/FestOS/Model/FestData.swift'), o);
console.log('ok', o.length);
