// Jogos que podem ser importados pelo botão "Importar" (Scarlet e Z-A já vêm prontos).
// O id de cada um é o nome da versão na PokéAPI.
export const CONSOLES = ['GBA', 'DS', '3DS', 'Switch'] as const
export type Console = (typeof CONSOLES)[number]

export interface ImportableGame {
  name: string
  console: Console
  color: string
  /** regiões da PokéAPI com as rotas do jogo */
  regions: string[]
  /** Pokédex(es) da PokéAPI */
  pokedexes: string[]
  /** version group da PokéAPI, usado nos golpes */
  versionGroup: string
  /** marca do jogo nas listas de itens da Bulbapedia ({{Itemlist|…|FR=yes}}) */
  itemKey: string
  /** marcas do jogo nos times de líder da Bulbapedia ({{Party|game=FRLG}}) */
  partyKeys: string[]
  /** cidades com ginásio, na ordem das insígnias */
  gyms: Gym[]
  /** quando a PokéAPI não tem os encontros: tabela da Bulbapedia e a coluna da versão nela */
  wiki?: { template: string; column: 0 | 1 | null }
}
/** [cidade, líder, tipo, página da Bulbapedia se não for "<cidade> Gym"] */
type Gym = [string, string, string, string?]

const kanto = (fuchsia = 'Koga', viridian = 'Giovanni'): Gym[] => [
  ['Pewter', 'Brock', 'Rock'], ['Cerulean', 'Misty', 'Water'], ['Vermilion', 'Lt. Surge', 'Electric'],
  ['Celadon', 'Erika', 'Grass'], ['Fuchsia', fuchsia, 'Poison'], ['Saffron', 'Sabrina', 'Psychic'],
  ['Cinnabar', 'Blaine', 'Fire'], ['Viridian', viridian, 'Ground'],
]
// Gold em diante: 8 de Johto e depois 8 de Kanto
const JOHTO: Gym[] = [
  ['Violet', 'Falkner', 'Flying'], ['Azalea', 'Bugsy', 'Bug'], ['Goldenrod', 'Whitney', 'Normal'],
  ['Ecruteak', 'Morty', 'Ghost'], ['Cianwood', 'Chuck', 'Fighting'], ['Olivine', 'Jasmine', 'Steel'],
  ['Mahogany', 'Pryce', 'Ice'], ['Blackthorn', 'Clair', 'Dragon'], ...kanto('Janine', 'Blue'),
]
const hoenn = (last: string): Gym[] => [
  ['Rustboro', 'Roxanne', 'Rock'], ['Dewford', 'Brawly', 'Fighting'], ['Mauville', 'Wattson', 'Electric'],
  ['Lavaridge', 'Flannery', 'Fire'], ['Petalburg', 'Norman', 'Normal'], ['Fortree', 'Winona', 'Flying'],
  ['Mossdeep', 'Tate', 'Psychic'], ['Sootopolis', last, 'Water'],
]
const ROARK: Gym = ['Oreburgh', 'Roark', 'Rock']
const GARDENIA: Gym = ['Eterna', 'Gardenia', 'Grass']
const MAYLENE: Gym = ['Veilstone', 'Maylene', 'Fighting']
const WAKE: Gym = ['Pastoria', 'Wake', 'Water']
const FANTINA: Gym = ['Hearthome', 'Fantina', 'Ghost']
const SINNOH_END: Gym[] = [['Canalave', 'Byron', 'Steel'], ['Snowpoint', 'Candice', 'Ice'], ['Sunyshore', 'Volkner', 'Electric']]
const UNOVA_MIDDLE: Gym[] = [
  ['Castelia', 'Burgh', 'Bug'], ['Nimbasa', 'Elesa', 'Electric'], ['Driftveil', 'Clay', 'Ground'], ['Mistralton', 'Skyla', 'Flying'],
]
const unova = (last: string): Gym[] => [
  ['Striaton', 'Cilan', 'Grass'], ['Nacrene', 'Lenora', 'Normal'], ...UNOVA_MIDDLE,
  ['Icirrus', 'Brycen', 'Ice'], ['Opelucid', last, 'Dragon'],
]
const UNOVA_2: Gym[] = [
  ['Aspertia', 'Cheren', 'Normal'], ['Virbank', 'Roxie', 'Poison'], ...UNOVA_MIDDLE,
  ['Opelucid', 'Drayden', 'Dragon'], ['Humilau', 'Marlon', 'Water'],
]
const KALOS: Gym[] = [
  ['Santalune', 'Viola', 'Bug'], ['Cyllage', 'Grant', 'Rock'], ['Shalour', 'Korrina', 'Fighting'],
  ['Coumarine', 'Ramos', 'Grass'], ['Lumiose', 'Clemont', 'Electric'], ['Laverre', 'Valerie', 'Fairy'],
  ['Anistar', 'Olympia', 'Psychic'], ['Snowbelle', 'Wulfric', 'Ice'],
]

type Group = Pick<ImportableGame, 'console' | 'versionGroup' | 'regions' | 'pokedexes'>
const group = (console: Console, versionGroup: string, regions: string[], pokedexes: string[]): Group => ({ console, versionGroup, regions, pokedexes })
const RS = group('GBA', 'ruby-sapphire', ['hoenn'], ['hoenn'])
const EMERALD = group('GBA', 'emerald', ['hoenn'], ['hoenn'])
const FRLG = group('GBA', 'firered-leafgreen', ['kanto'], ['kanto'])
const DP = group('DS', 'diamond-pearl', ['sinnoh'], ['original-sinnoh'])
const PT = group('DS', 'platinum', ['sinnoh'], ['extended-sinnoh'])
const HGSS = group('DS', 'heartgold-soulsilver', ['johto', 'kanto'], ['updated-johto'])
const BW = group('DS', 'black-white', ['unova'], ['original-unova'])
const B2W2 = group('DS', 'black-2-white-2', ['unova'], ['updated-unova'])
const XY = group('3DS', 'x-y', ['kalos'], ['kalos-central', 'kalos-coastal', 'kalos-mountain'])
const ORAS = group('3DS', 'omega-ruby-alpha-sapphire', ['hoenn'], ['updated-hoenn'])
const SM = group('3DS', 'sun-moon', ['alola'], ['original-alola'])
const USUM = group('3DS', 'ultra-sun-ultra-moon', ['alola'], ['updated-alola'])
const LETSGO = group('Switch', 'lets-go-pikachu-lets-go-eevee', ['kanto'], ['letsgo-kanto'])
const SWSH = group('Switch', 'sword-shield', ['galar'], ['galar', 'isle-of-armor', 'crown-tundra'])
const BDSP = group('Switch', 'brilliant-diamond-shining-pearl', ['sinnoh'], ['original-sinnoh'])
const LA = group('Switch', 'legends-arceus', ['hisui'], ['hisui'])

// Alola não tem ginásios: os kahunas fazem esse papel
const KAHUNAS: Gym[] = [
  ['Iki', 'Hala', 'Fighting', 'Hala'], ['Ruins of Life', 'Olivia', 'Rock', 'Olivia'],
  ['Malie', 'Nanu', 'Dark', 'Nanu'], ['Vast Poni Canyon', 'Hapu', 'Ground', 'Hapu'],
]
const galar = (fourth: Gym, sixth: Gym): Gym[] => [
  ['Turffield', 'Milo', 'Grass'], ['Hulbury', 'Nessa', 'Water'], ['Motostoke', 'Kabu', 'Fire'], fourth,
  ['Ballonlea', 'Opal', 'Fairy'], sixth, ['Spikemuth', 'Piers', 'Dark'], ['Hammerlocke', 'Raihan', 'Dragon'],
]
const SWORD_GYMS = galar(['Stow-on-Side', 'Bea', 'Fighting'], ['Circhester', 'Gordie', 'Rock'])
const SHIELD_GYMS = galar(['Stow-on-Side', 'Allister', 'Ghost'], ['Circhester', 'Melony', 'Ice'])
const SINNOH_DP: Gym[] = [ROARK, GARDENIA, MAYLENE, WAKE, FANTINA, ...SINNOH_END]

const game = (base: Group, name: string, color: string, itemKey: string, partyKeys: string[], gyms: Gym[], wiki?: ImportableGame['wiki']): ImportableGame =>
  ({ ...base, name, color, itemKey, partyKeys, gyms, wiki })
const table = (template: string, column: 0 | 1 | null) => ({ template: `Catch/${template}`, column })

export const IMPORTABLE = {
  ruby: game(RS, 'Ruby', '#9f1239', 'Ru', ['RS'], hoenn('Wallace')),
  sapphire: game(RS, 'Sapphire', '#1d4ed8', 'Sa', ['RS'], hoenn('Wallace')),
  emerald: game(EMERALD, 'Emerald', '#047857', 'E', ['E'], hoenn('Juan')),
  firered: game(FRLG, 'FireRed', '#c2410c', 'FR', ['FRLG'], kanto()),
  leafgreen: game(FRLG, 'LeafGreen', '#4d7c0f', 'LG', ['FRLG'], kanto()),
  diamond: game(DP, 'Diamond', '#4338ca', 'D', ['DP'], SINNOH_DP),
  pearl: game(DP, 'Pearl', '#a21caf', 'P', ['DP'], SINNOH_DP),
  platinum: game(PT, 'Platinum', '#52525b', 'Pt', ['Pt'], [ROARK, GARDENIA, FANTINA, MAYLENE, WAKE, ...SINNOH_END]),
  heartgold: game(HGSS, 'HeartGold', '#92400e', 'HG', ['HGSS'], JOHTO),
  soulsilver: game(HGSS, 'SoulSilver', '#64748b', 'SS', ['HGSS'], JOHTO),
  black: game(BW, 'Black', '#18181b', 'Bl', ['Bl', 'BW'], unova('Drayden')),
  white: game(BW, 'White', '#6b7280', 'W', ['W', 'BW'], unova('Iris')),
  'black-2': game(B2W2, 'Black 2', '#27272a', 'B2', ['B2W2'], UNOVA_2),
  'white-2': game(B2W2, 'White 2', '#78716c', 'W2', ['B2W2'], UNOVA_2),
  x: game(XY, 'X', '#075985', 'X', ['XY'], KALOS),
  y: game(XY, 'Y', '#be123c', 'Y', ['XY'], KALOS),
  'omega-ruby': game(ORAS, 'Omega Ruby', '#991b1b', 'OR', ['ORAS'], hoenn('Wallace')),
  'alpha-sapphire': game(ORAS, 'Alpha Sapphire', '#1e3a8a', 'AS', ['ORAS'], hoenn('Wallace')),
  sun: game(SM, 'Sun', '#d97706', 'Su', ['SM'], KAHUNAS, table('entry7', 0)),
  moon: game(SM, 'Moon', '#5b21b6', 'M', ['SM'], KAHUNAS, table('entry7', 1)),
  'ultra-sun': game(USUM, 'Ultra Sun', '#ea580c', 'US', ['USUM', 'US'], KAHUNAS, table('entryusum', 0)),
  'ultra-moon': game(USUM, 'Ultra Moon', '#6d28d9', 'UM', ['USUM', 'UM'], KAHUNAS, table('entryusum', 1)),
  'lets-go-pikachu': game(LETSGO, "Let's Go Pikachu", '#b45309', 'LP', ['PE'], kanto()),
  'lets-go-eevee': game(LETSGO, "Let's Go Eevee", '#7c2d12', 'LE', ['PE'], kanto()),
  sword: game(SWSH, 'Sword', '#0369a1', 'Sw', ['Sw', 'SwSh'], SWORD_GYMS, table('entry8', 0)),
  shield: game(SWSH, 'Shield', '#be185d', 'Sh', ['Sh', 'SwSh'], SHIELD_GYMS, table('entry8', 1)),
  'brilliant-diamond': game(BDSP, 'Brilliant Diamond', '#3730a3', 'BD', ['BDSP'], SINNOH_DP, table('entrybdsp', 0)),
  'shining-pearl': game(BDSP, 'Shining Pearl', '#86198f', 'SP', ['BDSP'], SINNOH_DP, table('entrybdsp', 1)),
  'legends-arceus': game(LA, 'Legends Arceus', '#155e75', 'LA', ['LA'], [], table('entryla', null)),
} satisfies Record<string, ImportableGame>

export type ImportedGameId = keyof typeof IMPORTABLE
export const IMPORTABLE_IDS = Object.keys(IMPORTABLE) as ImportedGameId[]
export const isImported = (game: unknown): game is ImportedGameId =>
  typeof game === 'string' && Object.hasOwn(IMPORTABLE, game)

/** já vêm no app: aparecem no select, mas não há o que importar */
/** jogos que vêm prontos: só precisam ser habilitados */
export const BUILT_IN = [['sv', 'Scarlet / Violet'], ['za', 'Legends Z-A']] as const

/** a logo é guardada como data URL, já reduzida pelo navegador; o limite cabe no corpo da requisição */
export const LOGO_MAX_LENGTH = 90_000
export const isLogo = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= LOGO_MAX_LENGTH && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)

export const IMPORT_STEPS = [
  ['dex', 'Analisando a Pokédex'],
  ['routes', 'Analisando rotas'],
  ['items', 'Analisando itens'],
  ['gyms', 'Analisando ginásios'],
] as const
export type ImportStep = (typeof IMPORT_STEPS)[number][0]
