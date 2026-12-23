import { useEffect, useState } from 'react'
import { adviseItems, type RankedMove } from '../advice'
import { dbFetch } from '../dbFetch'
import { loadEvolutions, loadMegas, type Evolution } from '../details'
import type { GameId, Pokemon } from '../types'
import type { Item } from './ItemDetails'

interface Props {
  pokemon: Pokemon
  game: GameId
  base: Record<string, number>
  best?: RankedMove
}

const find = (node: Evolution, id: number): Evolution | undefined =>
  node.id === id ? node : node.next.map((child) => find(child, id)).find(Boolean)

/** Itens para segurar indicados para o pokémon, entre os que existem no jogo do time. */
export function MemberItems({ pokemon, game, base, best }: Props) {
  const [data, setData] = useState<{ items: Item[]; canEvolve: boolean; megas: boolean } | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    Promise.all([
      dbFetch('/api/items').then((r) => (r.ok ? r.json() : Promise.reject())),
      loadEvolutions(pokemon.id),
      game === 'za' ? loadMegas(pokemon.id) : [],
    ])
      .then(([{ items }, evolution, megas]) => setData({
        items,
        canEvolve: Boolean(find(evolution, pokemon.id)?.next.length),
        megas: megas.length > 0,
      }))
      .catch(() => setError(true))
  }, [pokemon.id, game])

  if (error) return <p className="hint">Não foi possível carregar os itens.</p>
  if (!data) return <p className="hint">Carregando itens…</p>

  const available = new Map(data.items.filter((i) => i.locations[game]).map((i) => [i.name, i]))
  // as Mega Stones começam com o nome do pokémon: Charizard → Charizardite X
  const prefix = pokemon.name.slice(0, 5)
  const megaStones = data.megas
    ? [...available.keys()].filter((n) => n.startsWith(prefix) && /ite( [XYZ])?$/.test(n))
    : []
  const advice = adviseItems({ name: pokemon.name, base, canEvolve: data.canEvolve, megaStones, best })
    .filter((a) => available.has(a.name))
    .slice(0, 4)

  if (!advice.length) return <p className="hint">Nenhum item indicado foi encontrado para este jogo.</p>

  return (
    <ul className="held-items">
      {advice.map(({ name, why }) => {
        const item = available.get(name)!
        return (
          <li key={name}>
            <img src={item.sprite} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
            <div>
              <strong>{name}</strong>
              <span>{why}</span>
              <details>
                <summary>Onde encontrar</summary>
                <p>{item.locations[game]}</p>
              </details>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
