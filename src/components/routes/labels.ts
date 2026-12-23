import { TYPE_NAMES } from '../../../shared/pokeapi'
import type { Rate } from './types'

// Nomes e cores de tipo vêm de um lugar só: TYPE_NAMES (shared/pokeapi.ts) e as variáveis --type-* de styles.css.
// Aqui os tipos chegam com inicial maiúscula ("Fire"); o resto do app usa minúsculas ("fire").
export const typeKey = (type: string) => type.toLowerCase()
export const TYPE_PT: Record<string, string> = Object.fromEntries(
  Object.entries(TYPE_NAMES).map(([key, name]) => [key.charAt(0).toUpperCase() + key.slice(1), name]),
)
export const typeColor = (type: string) => (TYPE_NAMES[typeKey(type)] ? `var(--type-${typeKey(type)})` : 'var(--muted)')
export const BIOME_PT: Record<string, string> = {
  P: 'Pradaria', Fo: 'Floresta', T: 'Cidade', D: 'Deserto', Mo: 'Montanha', Sn: 'Neve', Sw: 'Pântano', L: 'Lago', Ri: 'Margem do rio',
  Oc: 'Oceano', U: 'Subterrâneo', Ro: 'Área rochosa', Ca: 'Caverna', Be: 'Praia', Fl: 'Campo de flores', Ba: 'Bambuzal', Ru: 'Ruínas', Mi: 'Mina', Ol: 'Olival', W: 'Terra devastada', V: 'Vulcão',
}
export const TIMES: [keyof Rate, string][] = [['morning', 'manhã'], ['day', 'dia'], ['evening', 'tarde'], ['night', 'noite']]

export const sprite = (dex: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dex}.png`

export function rateText(rate: Rate) {
  const base = rate.all ?? rate.base
  if (base === undefined && !TIMES.some(([key]) => rate[key] !== undefined)) return ''
  const head = base === undefined ? '?' : `${base}%`
  const extras = TIMES.filter(([key]) => rate[key] !== undefined && rate[key] !== base).map(([key, label]) =>
    rate[key] === 0 ? `não à ${label === 'dia' ? 'dia' : label}` : `${label} ${rate[key]}%`)
  return extras.length ? `${head} (${extras.join(', ')})` : head
}

export const versionTag = (s: boolean, v: boolean) => (s && v ? null : s ? 'só Scarlet' : v ? 'só Violet' : null)
