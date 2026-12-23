// Recomendações para quem está no time: natureza e golpe. São estimativas a partir dos status base.
import { STATS, projectStat, statAt, type LevelMove, type Nature } from './details'
import type { Build } from '../shared/build'

export type Verdict = 'ideal' | 'boa' | 'neutra' | 'fraca'

export interface NatureAdvice {
  verdict: Verdict
  ideal: Nature[]
  /** status que vale a pena aumentar e o que dá para sacrificar */
  ups: string[]
  down: string[]
}

export function adviseNature(base: Record<string, number>, current: Nature, natures: Nature[]): NatureAdvice {
  const attack = base.attack
  const special = base['special-attack']
  const primary = attack >= special ? 'attack' : 'special-attack'
  const weaker = attack >= special ? 'special-attack' : 'attack'
  const mixed = Math.abs(attack - special) <= 5
  const defensive =
    Math.max(base.defense, base['special-defense']) >= Math.max(attack, special) + 20 && base.speed < 80

  let ups: string[]
  let down = [weaker]
  if (defensive) {
    ups = [base.defense >= base['special-defense'] ? 'defense' : 'special-defense']
  } else {
    ups = mixed ? ['attack', 'special-attack'] : [primary]
    if (base.speed >= 70) ups.push('speed')
    // atacante misto usa os dois ataques: quem cede é uma das defesas
    if (mixed) down = ['defense', 'special-defense']
  }

  const ideal = natures.filter((n) => n.up && n.down && ups.includes(n.up) && down.includes(n.down))

  let verdict: Verdict
  if (current.up === current.down) verdict = 'neutra'
  else if (ideal.some((n) => n.name === current.name)) verdict = 'ideal'
  else {
    const vital = defensive ? ups : mixed ? ['attack', 'special-attack'] : [primary]
    if (base.speed >= 70) vital.push('speed')
    const helps = ups.includes(current.up!) && !vital.includes(current.down!)
    const harmless = down.includes(current.down!) && current.up !== weaker
    verdict = helps || harmless ? 'boa' : 'fraca'
  }
  return { verdict, ideal, ups, down }
}

// golpes que gastam um turno carregando/descansando, derrubam o próprio usuário ou só funcionam em certas condições
const PENALTY: [number, string[]][] = [
  [0.5, ['Hyper Beam', 'Giga Impact', 'Blast Burn', 'Hydro Cannon', 'Frenzy Plant', 'Rock Wrecker', 'Roar Of Time',
    'Prismatic Laser', 'Meteor Assault', 'Eternabeam', 'Solar Beam', 'Solar Blade', 'Sky Attack', 'Skull Bash',
    'Meteor Beam', 'Electro Shot', 'Freeze Shock', 'Ice Burn', 'Future Sight', 'Doom Desire']],
  [0.3, ['Explosion', 'Self Destruct', 'Misty Explosion', 'Focus Punch', 'Last Resort', 'Dream Eater',
    'Synchronoise', 'Belch', 'Snore']],
]

export const movePenalty = (name: string) => PENALTY.find(([, names]) => names.includes(name))?.[0] ?? 1

export interface RankedMove extends LevelMove {
  score: number
  stab: boolean
}

/** Golpes de dano por nível, do melhor para o pior (poder × precisão × STAB × ataque usado). */
export function rankMoves(
  moves: LevelMove[],
  types: string[],
  attack: number,
  special: number,
): RankedMove[] {
  const best = new Map<string, RankedMove>() // o mesmo golpe pode aparecer em dois níveis: vale o menor
  for (const move of moves) {
    if (!move.power || best.has(move.name)) continue
    const stab = types.includes(move.type)
    const stat = move.category === 'physical' ? attack : special
    const score = move.power * ((move.accuracy ?? 100) / 100) * (stab ? 1.5 : 1) * (stat / Math.max(attack, special)) * movePenalty(move.name)
    best.set(move.name, { ...move, score, stab })
  }
  return [...best.values()].sort((a, b) => b.score - a.score)
}

const TYPE_BOOSTERS: Record<string, string> = {
  normal: 'Silk Scarf', fire: 'Charcoal', water: 'Mystic Water', electric: 'Magnet', grass: 'Miracle Seed',
  ice: 'Never-Melt Ice', fighting: 'Black Belt', poison: 'Poison Barb', ground: 'Soft Sand', flying: 'Sharp Beak',
  psychic: 'Twisted Spoon', bug: 'Silver Powder', rock: 'Hard Stone', ghost: 'Spell Tag', dragon: 'Dragon Fang',
  dark: 'Black Glasses', steel: 'Metal Coat', fairy: 'Fairy Feather',
}

export interface ItemAdvice {
  name: string
  why: string
}

interface ItemContext {
  name: string
  base: Record<string, number>
  canEvolve: boolean
  /** Mega Stones da espécie (vazio para quem não tem) */
  megaStones: string[]
  best?: RankedMove
}

/** Itens para segurar, do mais indicado para o menos. Quem chama filtra pelos que existem no jogo. */
export function adviseItems({ name, base, canEvolve, megaStones, best }: ItemContext): ItemAdvice[] {
  const attack = base.attack
  const special = base['special-attack']
  const bulk = Math.max(base.defense, base['special-defense'])
  const defensive = bulk >= Math.max(attack, special) + 20 && base.speed < 80
  const frail = base.hp + base.defense + base['special-defense'] <= 220

  const list: ItemAdvice[] = megaStones.map((stone) => ({ name: stone, why: 'Permite Mega Evoluir na batalha.' }))
  const add = (item: string, why: string) => list.push({ name: item, why })

  if (name === 'Pikachu') add('Light Ball', 'Dobra o Ataque e o Atq. Esp. do Pikachu.')
  if (name === 'Cubone' || name === 'Marowak') add('Thick Club', 'Dobra o Ataque de Cubone e Marowak.')
  if (canEvolve) add('Eviolite', 'Aumenta a Defesa e a Def. Esp. de quem ainda pode evoluir.')

  const booster = () => {
    if (best) add(TYPE_BOOSTERS[best.type], `Fortalece ${best.name}, o melhor golpe neste nível.`)
  }
  if (defensive) {
    add('Leftovers', 'Recupera um pouco de HP durante a batalha, bom para quem aguenta bastante.')
    if (base.defense >= base['special-defense']) add('Rocky Helmet', 'Machuca quem ataca com contato.')
    else add('Assault Vest', 'Aumenta a Def. Esp., mas só permite usar golpes de dano.')
    add('Sitrus Berry', 'Recupera HP quando ele fica baixo.')
    booster()
  } else {
    booster()
    add('Life Orb', 'Aumenta o dano de todos os golpes, em troca de um pouco de HP.')
    if (frail) add('Focus Sash', 'Segura um golpe que o derrubaria com o HP cheio.')
    if (base.speed >= 60 && base.speed <= 110) add('Choice Scarf', 'Deixa bem mais rápido, mas prende em um golpe só.')
    if (attack >= special) add('Choice Band', 'Aumenta muito o Ataque, mas prende em um golpe só.')
    else add('Choice Specs', 'Aumenta muito o Atq. Esp., mas prende em um golpe só.')
    add('Leftovers', 'Recupera um pouco de HP durante a batalha.')
    add('Sitrus Berry', 'Recupera HP quando ele fica baixo.')
  }
  return list
}

export type Grade = 'bom' | 'quase' | 'fraco'

export const GRADES: Record<Grade, string> = {
  bom: 'Está bom',
  quase: 'Quase bom',
  fraco: 'Precisa melhorar',
}

// vitamina que treina cada status
const VITAMINS: Record<string, string> = {
  hp: 'HP Up', attack: 'Protein', defense: 'Iron',
  'special-attack': 'Calcium', 'special-defense': 'Zinc', speed: 'Carbos',
}

export interface StatRow {
  key: string
  name: string
  base: number
  value: number
  /** meta, só para os status que importam para este pokémon */
  target: number | null
  ok: boolean
}

/**
 * Compara os status (digitados ou calculados) com a meta de um pokémon bem treinado:
 * IV 31, 252 EVs nos dois status que mais importam e natureza ideal.
 */
export function rateStats(id: number, base: Record<string, number>, build: Build, natures: Nature[], classic = false) {
  const nature = natures.find((n) => n.name === build.nature)
  if (!nature) return null
  const advice = adviseNature(base, nature, natures)
  const { level, stats } = build
  const typedNature = natures.find((n) => n.name === stats?.nature) ?? nature
  const main = advice.ups[0]
  const attacker = main === 'attack' || main === 'special-attack'
  const keys = [main, attacker && base.speed >= 70 ? 'speed' : 'hp']
  const goal = advice.verdict === 'ideal' ? nature : (advice.ideal[0] ?? nature)
  const tips: string[] = []

  if (advice.verdict === 'fraca' || advice.verdict === 'neutra') {
    // nos jogos antigos (importados) não há Mint, e a vitamina só vale até 10 por status
    tips.push(classic
      ? `A natureza ideal é ${goal.name}. Neste jogo ela não muda: só capturando outro.`
      : `Trocar a natureza para ${goal.name} (use a ${goal.name} Mint).`)
  }

  let worst = 1
  const rows: StatRow[] = STATS.map(([key, name]) => {
    const value = stats
      ? projectStat(key, base[key], stats.values[key], { level: stats.level, nature: typedNature }, { level, nature }, id)
      : statAt(key, base[key], level, nature, id)
    if (!keys.includes(key) || (key === 'hp' && id === 292)) return { key, name, base: base[key], value, target: null, ok: true }
    // 252 EVs equivalem a 63 pontos de status base x2
    const target = statAt(key, base[key] + 31.5, level, goal, id)
    const ok = value >= Math.floor(target * 0.95)
    if (!ok) {
      worst = Math.min(worst, value / target)
      const vitamins = Math.min(classic ? 10 : 26, Math.ceil(((target - value) * 40) / level))
      tips.push(`Faltam ${target - value} de ${name}: treine com até ${vitamins} ${VITAMINS[key]}.`)
    }
    return { key, name, base: base[key], value, target, ok }
  })

  // a avaliação do treino olha só os status; a da natureza vai separada em `nature`
  const grade: Grade = worst === 1 ? 'bom' : worst >= 0.88 ? 'quase' : 'fraco'
  return { grade, rows, tips, level, nature: advice.verdict }
}
