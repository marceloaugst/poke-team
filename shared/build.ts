export const STAT_KEYS = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'] as const

/** Status digitados pelo usuário (os que aparecem no jogo), com o nível e a natureza de quando foram anotados. */
export interface TypedStats {
  level: number
  nature?: string
  values: Record<string, number>
}

/** Nível, natureza e status de um pokémon que está em um time. */
export interface Build {
  level: number
  nature: string
  /** ausente: os status são calculados */
  stats?: TypedStats
  /** golpe escolhido em cada um dos 4 slots (slug); null ou ausente: o ideal */
  moves?: (string | null)[]
}

export const DEFAULT_BUILD: Build = { level: 50, nature: 'Hardy' }

export const NATURE_NAMES = [
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
]
