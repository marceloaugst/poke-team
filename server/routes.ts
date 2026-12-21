// Importa as rotas de Paldea (Pokémon com % de aparição, encontros fixos e especiais, itens) e os líderes de Ginásio.
// Pode rodar de novo sem duplicar nada.
//   npm run db:routes             importa tudo
//   npm run db:routes -- --dry    só mostra o resumo (não usa o banco)
import { readFile } from 'node:fs/promises'
import { fetchPages } from '../shared/bulbapedia.ts'
import { parseFixed, parseGymTeam, parseItems, parseOpponent, parseRoyaleRanks, parseSpecial, parseTera, parseWild, parseWildZone, zoneDistrict, type SpecialEntry } from '../shared/bulbapedia-routes.ts'
import { createPool } from './db.ts'

const dry = process.argv.includes('--dry')

const AREAS: [string, string][] = [
  ['n1', 'North'], ['n2', 'North'], ['n3', 'North'], ['e1', 'East'], ['e2', 'East'], ['e3', 'East'],
  ['s1', 'South'], ['s2', 'South'], ['s3', 'South'], ['s4', 'South'], ['s5', 'South'], ['s6', 'South'],
  ['w1', 'West'], ['w2', 'West'], ['w3', 'West'],
]
const NUMBER = ['One', 'Two', 'Three', 'Four', 'Five', 'Six']
const PT = { North: 'Norte', East: 'Leste', South: 'Sul', West: 'Oeste' } as const

interface RouteDef { id: string; name: string; page: string }
const ROUTES: RouteDef[] = [
  ...AREAS.map(([id, province]) => {
    const n = Number(id.slice(1))
    return { id, name: `Província ${PT[province as keyof typeof PT]} · Área ${n}`, page: `${province} Province (Area ${NUMBER[n - 1]})` }
  }),
  { id: 'glaseado', name: 'Glaseado Mountain', page: 'Glaseado Mountain' },
  { id: 'dalizapa', name: 'Dalizapa Passage', page: 'Dalizapa Passage' },
  { id: 'casseroya', name: 'Casseroya Lake', page: 'Casseroya Lake' },
  { id: 'socarrat', name: 'Socarrat Trail', page: 'Socarrat Trail' },
  { id: 'asado', name: 'Asado Desert', page: 'Asado Desert' },
  { id: 'tagtree', name: 'Tagtree Thicket', page: 'Tagtree Thicket' },
  { id: 'alfornada-cavern', name: 'Alfornada Cavern', page: 'Alfornada Cavern' },
  { id: 'poco-path', name: 'Poco Path', page: 'Poco Path' },
  { id: 'inlet', name: 'Inlet Grotto', page: 'Inlet Grotto' },
  { id: 'area-zero', name: 'Area Zero', page: 'Area Zero' },
]

// líder → rota onde fica o ginásio (a cidade pertence a essa rota, segundo as páginas da Bulbapedia)
const GYMS = [
  { id: 'katy', name: 'Katy', page: 'Katy', type: 'Bug', town: 'Cortondo', route: 's2', badge: 1 },
  { id: 'brassius', name: 'Brassius', page: 'Brassius', type: 'Grass', town: 'Artazon', route: 'e1', badge: 2 },
  { id: 'iono', name: 'Iono', page: 'Iono', type: 'Electric', town: 'Levincia', route: 'e2', badge: 3 },
  { id: 'kofu', name: 'Kofu', page: 'Kofu', type: 'Water', town: 'Cascarrafa', route: 'asado', badge: 4 },
  { id: 'larry', name: 'Larry', page: 'Larry', type: 'Normal', town: 'Medali', route: 'w3', badge: 5 },
  { id: 'ryme', name: 'Ryme', page: 'Ryme', type: 'Ghost', town: 'Montenevera', route: 'glaseado', badge: 6 },
  { id: 'tulip', name: 'Tulip', page: 'Tulip', type: 'Psychic', town: 'Alfornada', route: 's6', badge: 7 },
  { id: 'grusha', name: 'Grusha', page: 'Grusha', type: 'Ice', town: 'Glaseado Mountain', route: 'glaseado', badge: 8 },
]

/** Titãs e Tesouros da Ruína: a Bulbapedia só cita a Área em texto corrido (sem tabela), então ficam aqui. Sem nível porque não há tabela com ele. */
const fixedBoss = (dex: number, name: string, types: string[], note: string): SpecialEntry =>
  ({ dex, name, level: 0, types, tera: '', ability: '', moves: [], gender: '', note })
const BOSSES: Record<string, SpecialEntry[]> = {
  s3: [fixedBoss(950, 'Klawf', ['Rock'], 'Pokémon Titã (Stony Cliff Titan)')],
  w1: [
    fixedBoss(962, 'Bombirdier', ['Flying', 'Dark'], 'Pokémon Titã (Open Sky Titan)'),
    fixedBoss(1002, 'Chien-Pao', ['Dark', 'Ice'], 'Tesouro da Ruína (Lendário)'),
  ],
  e3: [fixedBoss(968, 'Orthworm', ['Steel'], 'Pokémon Titã (Lurking Steel Titan)')],
  asado: [
    fixedBoss(984, 'Great Tusk', ['Ground', 'Fighting'], 'Pokémon Titã (Quaking Earth Titan), só em Scarlet'),
    fixedBoss(990, 'Iron Treads', ['Ground', 'Steel'], 'Pokémon Titã (Quaking Earth Titan), só em Violet'),
  ],
  casseroya: [
    fixedBoss(978, 'Tatsugiri', ['Dragon', 'Water'], 'Pokémon Titã (False Dragon Titan)'),
    fixedBoss(977, 'Dondozo', ['Water'], 'Pokémon Titã (False Dragon Titan)'),
  ],
  s1: [fixedBoss(1001, 'Wo-Chien', ['Dark', 'Grass'], 'Tesouro da Ruína (Lendário), no Grasswither Shrine')],
  socarrat: [fixedBoss(1003, 'Ting-Lu', ['Dark', 'Ground'], 'Tesouro da Ruína (Lendário)')],
  n2: [fixedBoss(1004, 'Chi-Yu', ['Dark', 'Fire'], 'Tesouro da Ruína (Lendário)')],
}

const pages = new Map<string, string>()
for (let i = 0; i < ROUTES.length; i += 10) for (const [k, v] of await fetchPages(ROUTES.slice(i, i + 10).map((r) => r.page))) pages.set(k, v)
for (const [k, v] of await fetchPages(GYMS.map((g) => g.page))) pages.set(k, v)

const ZONES = Array.from({ length: 20 }, (_, i) => i + 1)
for (let i = 0; i < ZONES.length; i += 10) for (const [k, v] of await fetchPages(ZONES.slice(i, i + 10).map((n) => `Wild Zone ${n}`))) pages.set(k, v)

// Z-A Royale: um adversário por rank (o rank A, Urbain/Taunie, tem batalha especial que a página não separa: fica de fora)
const royale = parseRoyaleRanks((await fetchPages(['Z-A Royale'])).get('Z-A Royale') ?? '').filter((r) => r.rank !== 'A' && r.names[0])
for (const [k, v] of await fetchPages(royale.map((r) => r.names[0]))) pages.set(k, v)

const pool = dry ? null : createPool(process.env)
if (pool) await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))
try {
  for (const [index, route] of ROUTES.entries()) {
    const text = pages.get(route.page)
    if (!text) { console.log(`SEM PÁGINA: ${route.page}`); continue }
    const wild = parseWild(text), fixed = parseFixed(text), tera = parseTera(text), items = parseItems(text)
    const special = [...(BOSSES[route.id] ?? []), ...parseSpecial(text)]
    console.log(`${route.id.padEnd(17)} selvagens=${wild.length} fixos=${fixed.length} tera=${tera.length} especiais=${special.length} itens=${items.length}`)
    if (pool) {
      await pool.query(
        `INSERT INTO routes (id, name, page, sort, wild, fixed, tera, special, items) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (id) DO UPDATE SET name=$2, page=$3, sort=$4, wild=$5, fixed=$6, tera=$7, special=$8, items=$9`,
        [route.id, route.name, route.page, index, JSON.stringify(wild), JSON.stringify(fixed), JSON.stringify(tera), JSON.stringify(special), JSON.stringify(items)],
      )
    }
  }
  // Legends: Z-A: zonas selvagens de Lumiose (sem % na Bulbapedia: só horário e clima)
  for (const n of ZONES) {
    const text = pages.get(`Wild Zone ${n}`)
    if (!text) { console.log(`SEM PÁGINA: Wild Zone ${n}`); continue }
    const district = zoneDistrict(text)
    const wild = parseWildZone(text), special = parseSpecial(text)
    // a página quase não lista itens: junta os do banco (npm run db:items) que citam a zona, fora do DLC
    const own = parseItems(text)
    const extra = pool
      ? (await pool.query("SELECT item_name, location FROM item_locations WHERE game_id = 'za' AND location ~ $1", [`Wild Zone ${n}\\M`])).rows
      : []
    const items = [...own]
    for (const row of extra) {
      const notes = String(row.location).split('\n').filter((l) => new RegExp(`Wild Zone ${n}\\b`).test(l) && !/^Mega Dimension/.test(l))
      if (notes.length && !items.some((i) => i.name === row.item_name)) items.push({ name: row.item_name, qty: 1, note: notes.join('; ').slice(0, 300), hidden: false, scarlet: true, violet: true })
    }
    console.log(`za-${n}`.padEnd(8), `${district.padEnd(8)} selvagens=${wild.length} especiais=${special.length} itens=${items.length}`)
    if (pool) {
      await pool.query(
        `INSERT INTO routes (id, name, page, sort, game, wild, fixed, tera, special, items) VALUES ($1,$2,$3,$4,'za',$5,'[]','[]',$6,$7)
         ON CONFLICT (id) DO UPDATE SET name=$2, page=$3, sort=$4, game='za', wild=$5, fixed='[]', tera='[]', special=$6, items=$7`,
        [`za-${n}`, `Zona selvagem ${n}${district ? ' · ' + district : ''}`, `Wild Zone ${n}`, 100 + n, JSON.stringify(wild), JSON.stringify(special), JSON.stringify(items)],
      )
    }
  }
  for (const [index, r] of royale.entries()) {
    const name = r.names[0]
    const fight = pages.get(name) ? parseOpponent(pages.get(name)!, r.reward) : null
    console.log(`rank ${r.rank.padEnd(4)} ${name.padEnd(9)} time=${fight?.team.length ?? 0}`)
    if (pool && fight) {
      await pool.query(
        `INSERT INTO royale_opponents (id, rank, name, class_name, location, reward, sort, team) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET rank=$2, name=$3, class_name=$4, location=$5, reward=$6, sort=$7, team=$8`,
        [name.toLowerCase(), r.rank, name, fight.className, fight.location, r.reward, index, JSON.stringify(fight.team)],
      )
    }
  }
  for (const gym of GYMS) {
    const text = pages.get(gym.page)
    const team = text ? parseGymTeam(text) : []
    console.log(`${gym.id.padEnd(10)} time=${team.length}`)
    if (pool && team.length) {
      await pool.query(
        `INSERT INTO gym_leaders (id, name, gym_type, town, route_id, badge, team) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET name=$2, gym_type=$3, town=$4, route_id=$5, badge=$6, team=$7`,
        [gym.id, gym.name, gym.type, gym.town, gym.route, gym.badge, JSON.stringify(team)],
      )
    }
  }
} finally {
  await pool?.end()
}
