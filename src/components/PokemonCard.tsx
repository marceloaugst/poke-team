import { TYPE_NAMES, spriteUrl } from '../api'
import { GAMES, GAME_IDS } from '../games'
import { blockReason } from '../useCollection'
import type { GameId, Pokemon } from '../types'

interface Props {
  pokemon: Pokemon
  teams: Record<GameId, number[]>
  favorite: boolean
  onAdd: (pokemon: Pokemon, game: GameId) => void
  onToggleFavorite: (id: number) => void
  onOpen: (pokemon: Pokemon) => void
}

export function PokemonCard({ pokemon, teams, favorite, onAdd, onToggleFavorite, onOpen }: Props) {
  return (
    <article className="card" style={{ '--tc': `var(--type-${pokemon.types[0]})` } as React.CSSProperties}>
      <header>
        <span className="number">#{String(pokemon.id).padStart(4, '0')}</span>
        <button
          className={favorite ? 'star on' : 'star'}
          onClick={() => onToggleFavorite(pokemon.id)}
          aria-pressed={favorite}
          aria-label={`Favoritar ${pokemon.name}`}
        >
          {favorite ? '★' : '☆'}
        </button>
      </header>
      <button className="open" onClick={() => onOpen(pokemon)} title="Ver ficha">
        <img className="art" src={spriteUrl(pokemon.id)} alt="" loading="lazy" />
        <h3>{pokemon.name}</h3>
      </button>
      <div className="types">
        {pokemon.types.map((type) => (
          <span key={type} className={`type ${type}`}>{TYPE_NAMES[type]}</span>
        ))}
      </div>
      <div className="logos">
        {pokemon.games.map((game) => (
          <img key={game} src={GAMES[game].logo} alt={GAMES[game].name} title={GAMES[game].name} />
        ))}
      </div>
      <div className="actions">
        {GAME_IDS.filter((game) => pokemon.games.includes(game)).map((game) => {
          const reason = blockReason(pokemon, game, teams[game])
          return (
            <button
              key={game}
              className={`add ${game}`}
              disabled={reason !== null}
              title={reason ?? undefined}
              onClick={() => onAdd(pokemon, game)}
            >
              {teams[game].includes(pokemon.id) ? '✓' : '+'} {GAMES[game].name}
            </button>
          )
        })}
      </div>
    </article>
  )
}
