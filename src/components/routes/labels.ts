import type { Rate } from './types'

export const TYPE_PT: Record<string, string> = {
  Normal: 'Normal', Fire: 'Fogo', Water: 'Água', Electric: 'Elétrico', Grass: 'Planta', Ice: 'Gelo', Fighting: 'Lutador',
  Poison: 'Veneno', Ground: 'Terra', Flying: 'Voador', Psychic: 'Psíquico', Bug: 'Inseto', Rock: 'Pedra', Ghost: 'Fantasma',
  Dragon: 'Dragão', Dark: 'Sombrio', Steel: 'Aço', Fairy: 'Fada',
}
export const TYPE_COLOR: Record<string, string> = {
  Normal: '#9099a1', Fire: '#ff9c54', Water: '#4d90d5', Electric: '#f3d23b', Grass: '#63bb5b', Ice: '#74cec0', Fighting: '#ce416b',
  Poison: '#ab6ac8', Ground: '#d97746', Flying: '#8fa8dd', Psychic: '#f97176', Bug: '#90c12c', Rock: '#c7b78b', Ghost: '#5269ac',
  Dragon: '#0a6dc4', Dark: '#5a5465', Steel: '#5a8ea1', Fairy: '#ec8fe6',
}
export const BIOME_PT: Record<string, string> = {
  P: 'Pradaria', Fo: 'Floresta', T: 'Cidade', D: 'Deserto', Mo: 'Montanha', Sn: 'Neve', Sw: 'Pântano', L: 'Lago', Ri: 'Margem do rio',
  Oc: 'Oceano', U: 'Subterrâneo', Ro: 'Área rochosa', Ca: 'Caverna', Be: 'Praia', Fl: 'Campo de flores', Ba: 'Bambuzal', Ru: 'Ruínas', Mi: 'Mina', Ol: 'Olival', W: 'Terra devastada', V: 'Vulcão',
}
export const TIMES: [keyof Rate, string][] = [['morning', 'manhã'], ['day', 'dia'], ['evening', 'tarde'], ['night', 'noite']]

export const sprite = (dex: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dex}.png`

export function rateText(rate: Rate) {
  const base = rate.all ?? rate.base
  const head = base === undefined ? '?' : `${base}%`
  const extras = TIMES.filter(([key]) => rate[key] !== undefined && rate[key] !== base).map(([key, label]) =>
    rate[key] === 0 ? `não à ${label === 'dia' ? 'dia' : label}` : `${label} ${rate[key]}%`)
  return extras.length ? `${head} (${extras.join(', ')})` : head
}

export const versionTag = (s: boolean, v: boolean) => (s && v ? null : s ? 'só Scarlet' : v ? 'só Violet' : null)
