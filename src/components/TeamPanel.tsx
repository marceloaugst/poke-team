import { DEFAULT_BUILD, type Build } from '../../shared/build'
import { spriteUrl } from '../api'
import { GAMES, TEAM_SIZE, otherGame } from '../games'
import { blockReason } from '../useCollection'
import type { GameId, Pokemon } from '../types'

interface Props {
  game: GameId
  teams: Record<GameId, number[]>
  builds: Record<GameId, Record<number, Build>>
  byId: Map<number, Pokemon>
  onOpen: (pokemon: Pokemon) => void
  onRemove: (id: number, game: GameId) => void
  onMove: (pokemon: Pokemon, from: GameId) => void
}

export function TeamPanel({ game, teams, builds, byId, onRemove, onMove, onOpen }: Props) {
  const team = teams[game]
  const target = otherGame(game)

  return (
    <section className={`team ${game}`}>
      <header>
        <img src={GAMES[game].logo} alt="" />
        <h2>Time {GAMES[game].name}</h2>
        <span>{team.length}/{TEAM_SIZE}</span>
      </header>
      <ol>
        {Array.from({ length: TEAM_SIZE }, (_, slot) => {
          const pokemon = byId.get(team[slot])
          if (!pokemon) return <li key={`vazio-${slot}`} className="slot empty">Vaga livre</li>
          const reason = blockReason(pokemon, target, teams[target])
          const build = builds[game][pokemon.id] ?? DEFAULT_BUILD
          return (
            <li key={pokemon.id} className="slot">
              <button className="open" onClick={() => onOpen(pokemon)} title="Ver ficha">
                <img src={spriteUrl(pokemon.id)} alt="" />
                <strong>{pokemon.name}</strong>
              </button>
              <small>Nv. {build.level} · {build.nature}</small>
              <button disabled={reason !== null} title={reason ?? undefined} onClick={() => onMove(pokemon, game)}>
                Mover para {GAMES[target].name}
              </button>
              <button className="remove" onClick={() => onRemove(pokemon.id, game)}>Remover</button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
