import { spriteUrl } from '../api'
import { GAMES, gameStyle, isBase, useGameIds, useGameLogo } from '../games'
import { blockReason } from '../useCollection'
import type { GameId, Pokemon } from '../types'
import { TypeIcon } from './TypeIcon'
import { MarkButtons } from './MarkButtons'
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
  const inTeam = teams[markGame].includes(pokemon.id)
  const gameIds = useGameIds()
  const logoOf = useGameLogo()
  return (
    <article className="card" style={{ '--tc': `var(--type-${pokemon.types[0]})` } as React.CSSProperties}>
      <header>
        <span className="number">#{String(pokemon.id).padStart(4, '0')}</span>
        {pokemon.games.includes(markGame) && (
          <MarkButtons name={pokemon.name} mark={mark} inTeam={inTeam} onMark={onMark} />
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
