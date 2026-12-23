import { useEffect, useState } from 'react'
import { loadEvolutions, type Evolution } from '../details'
import { EvolutionNode } from './PokemonDetails'
import type { Pokemon } from '../types'

interface Props {
  pokemon: Pokemon
  level: number
  byId: Map<number, Pokemon>
  onOpen: (pokemon: Pokemon) => void
}

function findStage(node: Evolution, id: number): Evolution | undefined {
  if (node.id === id) return node
  return node.next.map((n) => findStage(n, id)).find(Boolean)
}

/** o que falta para chegar na próxima forma */
function howTo(stage: Evolution, level: number) {
  const needed = Number(/^Nível (\d+)/.exec(stage.how)?.[1])
  if (!needed) return stage.how
  const left = needed - level
  return left > 0 ? `${stage.how} (faltam ${left} ${left === 1 ? 'nível' : 'níveis'})` : `${stage.how} (já pode evoluir)`
}

/** Linha evolutiva com a forma atual destacada e como chegar na próxima. */
export function MemberEvolution({ pokemon, level, byId, onOpen }: Props) {
  const [chain, setChain] = useState<Evolution | null>(null)

  useEffect(() => {
    loadEvolutions(pokemon.id).then(setChain).catch(() => setChain(null)) // sem a PokéAPI o bloco não aparece
  }, [pokemon.id])

  if (!chain) return null
  const next = findStage(chain, pokemon.id)?.next ?? []
  return (
    <section className="member-evolution">
      <h3>Evoluções</h3>
      <div className="evolutions">
        <EvolutionNode node={chain} current={pokemon.id} byId={byId} onOpen={onOpen} />
      </div>
      <p>Você está em <strong>{pokemon.name}</strong>.</p>
      {next.length === 0
        ? <p>{chain.next.length ? 'É a última forma.' : 'Este pokémon não evolui.'}</p>
        : next.map((stage) => <p key={stage.id}>Para virar <strong>{stage.name}</strong>: {howTo(stage, level)}.</p>)}
    </section>
  )
}
