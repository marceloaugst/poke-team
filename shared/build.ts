/** Nível e natureza de um pokémon que está em um time. */
export interface Build {
  level: number
  nature: string
}

export const DEFAULT_BUILD: Build = { level: 50, nature: 'Hardy' }

export const NATURE_NAMES = [
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
]
