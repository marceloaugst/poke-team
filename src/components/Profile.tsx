import { useState } from 'react'
import brendan from '../assets/brendan.png'
import { TYPE_NAMES, spriteUrl } from '../api'
import { startersOf } from '../starters'
import { GAMES, TEAM_SIZE, gameStyle, isBase, useGameIds } from '../games'
import { NO_PROGRESS, badgeImage, cityOptions, gymSteps, type Progress } from '../progress'
import type { ImportedGame } from '../useImports'
import type { GameId, Pokemon } from '../types'
import { TypeIcon } from './TypeIcon'

interface Props {
  username: string
  imported: ImportedGame[]
  progress: Partial<Record<GameId, Progress>>
  onSave: (game: GameId, value: Progress) => void
  error: string
  byId: Map<number, Pokemon>
  onStarter: (game: GameId, id: number) => void
}

export function Profile({ username, imported, progress, onSave, error, byId, onStarter }: Props) {
  const gameIds = useGameIds()
  const [game, setGame] = useState<GameId>(imported[0]?.id ?? gameIds[0])
  const mine = progress[game] ?? NO_PROGRESS
  const gyms = gymSteps(game, imported)

  const toggle = (order: number) => {
    const badges = mine.badges.includes(order) ? mine.badges.filter((b) => b !== order) : [...mine.badges, order]
    onSave(game, { ...mine, badges })
  }

  return (
    <section className="profile">
      <div className="trainer">
        <img src={brendan} alt="Brendan, treinador de Pokémon Ruby" />
        <h2>{username}</h2>
      </div>
      <div className="progress">
        <div className="team-tabs" role="tablist" aria-label="Jogo">
          {gameIds.map((id) => (
            <button key={id} role="tab" aria-selected={game === id} style={gameStyle(id)} className={`${isBase(id) ? id : 'imported'}${game === id ? ' active' : ''}`} onClick={() => setGame(id)}>
              {GAMES[id].name}
            </button>
          ))}
        </div>
        {error && <p className="notice" role="alert">{error}</p>}
        <label>
          Cidade em que estou{' '}
          <select value={mine.city} onChange={(e) => onSave(game, { ...mine, city: e.target.value })}>
            <option value="">Escolha a cidade…</option>
            {cityOptions(game, imported).map((city) => <option key={city}>{city}</option>)}
          </select>
        </label>
        <h3>Meu inicial</h3>
        <ul className="badges starters">
          {startersOf(game).map((id) => (
            <li key={id}>
              <button aria-pressed={mine.starter === id} className={mine.starter === id ? 'earned' : ''} disabled={!byId.has(id)} onClick={() => onStarter(game, id)}>
                <img src={spriteUrl(id)} alt="" />
                <strong>{byId.get(id)?.name ?? '…'}</strong>
                <small>{mine.starter === id ? '✓ Escolhido' : 'Escolher'}</small>
              </button>
            </li>
          ))}
        </ul>
        <h3>Insígnias {gyms.filter((g) => mine.badges.includes(g.order)).length}/{gyms.length}</h3>
        <ul className="badges">
          {gyms.map((g) => {
            const image = badgeImage(game, g.order)
            const earned = mine.badges.includes(g.order)
            return (
              <li key={g.order}>
                <button aria-pressed={earned} className={earned ? 'earned' : ''} onClick={() => toggle(g.order)}>
                  {image ? <img src={image} alt="" /> : g.type ? <TypeIcon type={g.type} /> : <span className="type">{g.order}</span>}
                  <strong>{g.leader}</strong>
                  <small>{earned ? '✓ Vencido' : g.town}</small>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="hint">Toque no líder que você derrotou. As sugestões em Meus times usam isso e a sua cidade (times de {TEAM_SIZE}).</p>
      </div>
    </section>
  )
}
