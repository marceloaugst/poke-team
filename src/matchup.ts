// Confronto "meu time × inimigo": quem do time se sai melhor e com qual golpe.
// É uma estimativa pela fórmula de dano dos jogos (IV 31, sem itens, clima ou golpes de status).
import { movePenalty } from './advice'
import { loadBase, loadDetails, loadEffectiveness, loadMove, loadNatures, projectStat, statAt, STATS, type Move, type Nature } from './details'
import { DEFAULT_BUILD, type Build } from '../shared/build'
import type { GameId, Pokemon } from './types'

export interface Enemy {
  dex: number
  name: string
  level: number
  /** minúsculos */
  types: string[]
  tera: string
  ability: string
  /** nomes dos golpes; vazio quando não se sabe (treinadores do teste) */
  moves: string[]
}

export interface Fighter {
  pokemon: Pokemon
  level: number
  stats: Record<string, number>
  moves: Move[]
}

export interface Matchup {
  fighter: Fighter
  move: Move | null
  /** multiplicador de tipo do golpe escolhido */
  effect: number
  /** % do HP do inimigo que o golpe tira */
  damage: number
  /** maior golpe do inimigo contra este pokémon, em % do HP dele */
  taken: number
  threat: string
  takenEffect: number
  faster: boolean
  score: number
}

const NEUTRAL: Nature = { name: 'Hardy', up: null, down: null }

// habilidades do inimigo que anulam um tipo de golpe
const IMMUNITY: Record<string, string> = {
  Levitate: 'ground', 'Earth Eater': 'ground', 'Flash Fire': 'fire', 'Well-Baked Body': 'fire',
  'Water Absorb': 'water', 'Storm Drain': 'water', 'Dry Skin': 'water', 'Volt Absorb': 'electric',
  'Lightning Rod': 'electric', 'Motor Drive': 'electric', 'Sap Sipper': 'grass',
}

const slug = (name: string) => name.toLowerCase().replace(/['’.]/g, '').trim().replace(/\s+/g, '-')

const statsOf = (base: Record<string, number>, level: number, nature: Nature, id: number) =>
  Object.fromEntries(STATS.map(([key]) => [key, statAt(key, base[key], level, nature, id)]))

/** Status e golpes do time, no nível e natureza de cada um. */
export async function loadFighters(
  team: Pokemon[], builds: Record<number, Build>, game: GameId, withMachines: boolean,
): Promise<Fighter[]> {
  const natures = await loadNatures()
  return Promise.all(team.map(async (pokemon) => {
    const details = await loadDetails(pokemon.id)
    const build = builds[pokemon.id] ?? DEFAULT_BUILD
    const nature = natures.find((n) => n.name === build.nature) ?? NEUTRAL
    const typed = build.stats
    const stats = typed
      ? Object.fromEntries(STATS.map(([key]) => [key, projectStat(
          key, details.base[key], typed.values[key],
          { level: typed.level, nature: natures.find((n) => n.name === typed.nature) ?? nature },
          { level: build.level, nature }, pokemon.id,
        )]))
      : statsOf(details.base, build.level, nature, pokemon.id)
    const { byLevel, machine } = details.moves[game]
    const moves: Move[] = byLevel.filter((m) => m.level <= build.level)
    if (withMachines) moves.push(...await Promise.all(machine.map(loadMove)))
    return { pokemon, level: build.level, stats, moves }
  }))
}

const damagePercent = (level: number, power: number, attack: number, defense: number, hp: number, modifier: number) =>
  modifier === 0 ? 0 : ((Math.floor(((2 * level) / 5 + 2) * power * (attack / defense) / 50) + 2) * modifier * 100) / hp

/** O time ordenado do melhor para o pior contra este inimigo. */
export async function rankAgainst(enemy: Enemy, fighters: Fighter[]): Promise<Matchup[]> {
  const base = await loadBase(enemy.dex)
  const foe = statsOf(base, enemy.level, NEUTRAL, enemy.dex)
  // Terastalizado, o inimigo passa a defender só como o tipo Tera
  const defending = enemy.tera ? [enemy.tera] : enemy.types
  const weakness = await loadEffectiveness(defending)
  const immune = IMMUNITY[enemy.ability]
  const attacking = new Set([...enemy.types, ...(enemy.tera ? [enemy.tera] : [])])

  const known = await Promise.all(enemy.moves.map((name) => loadMove(slug(name)).catch(() => null)))
  let threats = known.filter((m): m is Move => Boolean(m?.power))
  // sem golpes conhecidos: supõe um golpe médio de cada tipo do inimigo
  if (!threats.length) {
    const category = base.attack >= base['special-attack'] ? 'physical' : 'special'
    threats = [...attacking].map((type) => ({ name: '', type, category, power: 70, accuracy: 100, pp: 0 }))
  }

  const ranked = await Promise.all(fighters.map(async (fighter): Promise<Matchup> => {
    const { pokemon, stats, level } = fighter
    const resist = await loadEffectiveness(pokemon.types)
    const stat = (s: Record<string, number>, move: Move, side: 'attack' | 'defense') =>
      s[move.category === 'physical' ? side : `special-${side}`]

    let move: Move | null = null
    let effect = 0
    let damage = 0
    let best = 0
    for (const m of fighter.moves) {
      if (!m.power) continue
      const multiplier = m.type === immune ? 0 : weakness[m.type] ?? 1
      const hit = damagePercent(level, m.power, stat(stats, m, 'attack'), stat(foe, m, 'defense'), foe.hp,
        multiplier * (pokemon.types.includes(m.type) ? 1.5 : 1))
      const value = hit * ((m.accuracy ?? 100) / 100) * movePenalty(m.name)
      if (value > best) [move, effect, damage, best] = [m, multiplier, hit, value]
    }

    let taken = 0
    let threat = ''
    let takenEffect = 1
    for (const m of threats) {
      const multiplier = resist[m.type] ?? 1
      const hit = damagePercent(enemy.level, m.power!, stat(foe, m, 'attack'), stat(stats, m, 'defense'), stats.hp,
        multiplier * (attacking.has(m.type) ? 1.5 : 1))
      if (hit > taken) [taken, threat, takenEffect] = [hit, m.name, multiplier]
    }

    const faster = stats.speed > foe.speed
    const score = Math.min(best, 100) - Math.min(taken, 100) * 0.6 + (faster ? 8 : 0)
    return { fighter, move, effect, damage, taken, threat, takenEffect, faster, score }
  }))
  // quem não tem golpe que funcione vai para o fim
  return ranked.sort((a, b) => Number(!a.move) - Number(!b.move) || b.score - a.score)
}
