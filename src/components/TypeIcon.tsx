import { TYPE_NAMES } from '../api'

// imagens de tipo do X/Y (PokéAPI, 50×20), numeradas pelo id do tipo
const TYPE_IDS = ['normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel', 'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark', 'fairy']

export function TypeIcon({ type }: { type: string }) {
  const name = TYPE_NAMES[type as keyof typeof TYPE_NAMES]
  const src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/types/generation-vi/x-y/${TYPE_IDS.indexOf(type) + 1}.png`
  return <img className="type-icon" src={src} alt={name} title={name} />
}
