import { spriteUrl } from '../api'
import { GAMES, gameStyle, isBase, useGameIds, useGameLogo } from '../games'
import { blockReason } from '../useCollection'
import type { GameId, Pokemon } from '../types'
import { TypeIcon } from './TypeIcon'
import type { Mark } from '../useMarks'

interface Props {
  pokemon: Pokemon
  teams: Record<GameId, number[]>
  onAdd: (pokemon: Pokemon, game: GameId) => void
  onOpen: (pokemon: Pokemon) => void
  /** jogo em que as marcas de visto/capturado valem */
  markGame: GameId
  mark: Mark | undefined
  onMark: (mark: Mark | null) => void
}

export function PokemonCard({ pokemon, teams, onAdd, onOpen, markGame, mark, onMark }: Props) {
  // quem está no time foi capturado
  const inTeam = teams[markGame].includes(pokemon.id)
  const status = inTeam ? 'caught' : mark
  const gameIds = useGameIds()
  const logoOf = useGameLogo()
  return (
    <article className="card" style={{ '--tc': `var(--type-${pokemon.types[0]})` } as React.CSSProperties}>
      <header>
        <span className="number">#{String(pokemon.id).padStart(4, '0')}</span>
        {pokemon.games.includes(markGame) && (
          <div className="marks">
            <button className={status ? 'seen on' : 'seen'} aria-pressed={status !== undefined} aria-label={`Vi ${pokemon.name}`} title={status ? 'Visto' : 'Marcar como visto'} disabled={status === 'caught'} onClick={() => onMark(status ? null : 'seen')}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
            <button className={status === 'caught' ? 'caught on' : 'caught'} aria-pressed={status === 'caught'} aria-label={`Capturei ${pokemon.name}`} title={inTeam ? 'Capturado (está no seu time)' : status === 'caught' ? 'Capturado' : 'Marcar como capturado'} disabled={inTeam} onClick={() => onMark(status === 'caught' ? 'seen' : 'caught')}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m4 13 5 5L20 6" />
              </svg>
            </button>
          </div>
        )}
      </header>
      <button className="open" onClick={() => onOpen(pokemon)} title="Ver ficha">
        <img className="art" src={spriteUrl(pokemon.id)} alt="" loading="lazy" />
        <h3>{pokemon.name}</h3>
      </button>
      <div className="types">
        {pokemon.types.map((type) => (
          <TypeIcon key={type} type={type} />
        ))}
      </div>
      <div className="logos">
        {pokemon.games.filter((game) => gameIds.includes(game)).map((game) => {
          const logo = logoOf(game)
          return logo
            ? <img key={game} src={logo} alt={GAMES[game].name} title={GAMES[game].name} />
            : <span key={game} className="game-name" style={gameStyle(game)}>{GAMES[game].name}</span>
        })}
      </div>
      <div className="actions">
        {gameIds.filter((game) => pokemon.games.includes(game)).map((game) => {
          const reason = blockReason(pokemon, game, teams[game])
          return (
            <button
              key={game}
              className={`add ${isBase(game) ? game : 'imported'}`}
              style={gameStyle(game)}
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
