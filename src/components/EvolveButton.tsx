import { useEffect, useState } from 'react'
import { spriteUrl } from '../api'
import { loadEvolutions, type Evolution } from '../details'
import type { GameId, Pokemon } from '../types'

interface Props {
  pokemon: Pokemon
  game: GameId
  level: number
  team: number[]
  byId: Map<number, Pokemon>
  onEvolve: (to: number) => void
}

function findStage(node: Evolution, id: number): Evolution | undefined {
  if (node.id === id) return node
  for (const next of node.next) {
    const found = findStage(next, id)
    if (found) return found
  }
}

/** Aparece quando o nível já dá para evoluir. Pedra, troca e amizade ficam de fora. */
export function EvolveButton({ pokemon, game, level, team, byId, onEvolve }: Props) {
  const [next, setNext] = useState<Evolution[]>([])

  useEffect(() => {
    let current = true
    loadEvolutions(pokemon.id)
      .then((chain) => current && setNext(findStage(chain, pokemon.id)?.next ?? []))
      .catch(() => {}) // sem a PokéAPI o botão só não aparece
    return () => { current = false }
  }, [pokemon.id])

  return next.map((stage) => {
    const [, needed, condition] = /^Nível (\d+)(.*)$/.exec(stage.how) ?? []
    const evolved = byId.get(stage.id)
    if (!needed || level < Number(needed) || !evolved?.games.includes(game) || team.includes(stage.id)) return null
    return (
      <button key={stage.id} className="evolve" onClick={() => onEvolve(stage.id)}>
        <img src={spriteUrl(stage.id)} alt="" />
        Evoluir para {evolved.name}{condition && ` (${condition.replace(/^, /, '')})`}
      </button>
    )
  })
}
