import { useEffect, useMemo, useState } from 'react'
import { GAMES, useGameIds } from '../games'
import { loadFighters, rankAgainst, type Enemy, type Matchup } from '../matchup'
import { NO_PROGRESS, type Progress } from '../progress'
import { nextBattle, rivalOf, stageName, topLevel } from '../rivals'
import type { ImportedGame } from '../useImports'
import type { Build } from '../../shared/build'
import type { GameId, Pokemon } from '../types'
import { Advice } from './Gyms'
import { moveName } from './routes/names-pt'
import { sprite } from './routes/labels'
import { TypeChip } from './routes/TypeChip'

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

interface Props {
  imported: ImportedGame[]
  byId: Map<number, Pokemon>
  teams: Record<GameId, number[]>
  builds: Record<GameId, Record<number, Build>>
  onOpen: (p: Pokemon) => void
  progress: Partial<Record<GameId, Progress>>
}

export function Rivals({ imported, byId, teams, builds, onOpen, progress }: Props) {
  const gameIds = useGameIds()
  // abre no primeiro jogo em que há time
  const [game, setGame] = useState<GameId>(gameIds.find((g) => teams[g]?.length) ?? gameIds[0])
  const [chosen, setChosen] = useState<number | null>(null)
  const [advice, setAdvice] = useState<Map<Enemy, Matchup[]> | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  const mine = progress[game] ?? NO_PROGRESS
  const rival = rivalOf(game)
  // o rival muda de time conforme o seu inicial
  const battles = useMemo(() => {
    if (!rival) return []
    const starter = rival.battles.some((b) => b.player === mine.starter) ? mine.starter : rival.battles[0].player
    return rival.battles.filter((b) => b.player === starter)
  }, [rival, mine.starter])
  const next = battles.length ? nextBattle(game, battles, mine, imported) : 0
  const index = chosen ?? next
  const battle = battles[index]
  const knowsStarter = Boolean(rival?.battles.some((b) => b.player === mine.starter))

  const enemies = useMemo(
    () => (battle?.team ?? []).map((m): Enemy => ({ ...m, types: m.types.map((t) => t.toLowerCase()), tera: '' })),
    [battle],
  )
  const team = (teams[game] ?? []).flatMap((id) => byId.get(id) ?? [])
  const teamKey = JSON.stringify((teams[game] ?? []).map((id) => [id, builds[game]?.[id]]))

  useEffect(() => {
    setAdvice(null)
    setError('')
    if (!enemies.length || !team.length) return
    let current = true
    loadFighters(team, builds[game], game, false)
      .then((fighters) => Promise.all(enemies.map(async (e) => [e, await rankAgainst(e, fighters)] as const)))
      .then((entries) => current && setAdvice(new Map(entries)))
      .catch(() => current && setError('Não foi possível comparar os times.'))
    return () => { current = false }
  }, [enemies, teamKey, attempt])

  const myTop = Math.max(0, ...team.map((p) => builds[game]?.[p.id]?.level ?? 50))
  const covered = advice ? [...advice.values()].filter(([best]) => best?.effect > 1).length : 0

  return (
    <div className="routes gyms">
      <div className="routes-list">
        <div className="game-switch" role="group" aria-label="Jogo">
          {gameIds.map((g) => (
            <button key={g} className={game === g ? 'on' : ''} aria-pressed={game === g} onClick={() => { setGame(g); setChosen(null) }}>
              {GAMES[g].name}
            </button>
          ))}
        </div>
        <ul>
          {battles.map((b, i) => (
            <li key={i}>
              <button className={`route-card${index === i ? ' selected' : ''}`} onClick={() => setChosen(i)}>
                <strong>{stageName(b.stage)}</strong>
                <small>{b.place.split('#')[0]} · até Nv. {topLevel(b)}</small>
                {i === next && <span className="defeated-tag">Próxima</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="routes-detail">
        {!battle && <p className="hint">Ainda não há dados do rival deste jogo.</p>}
        {battle && rival && (
          <>
            <h2>Rival {rival.rival}: {stageName(battle.stage)}</h2>
            <p className="gym-head">{battle.place.split('#')[0]}{mine.city && ` · você está em ${mine.city}`}</p>
            {!knowsStarter && <p className="notice">Marque o seu inicial no Perfil: o time do rival muda conforme ele.</p>}
            {team.length === 0 && <p className="notice">Seu time de {GAMES[game].name} está vazio.</p>}
            {advice && (
              <p className="notice">
                Seu maior nível é {myTop} e o do rival é {topLevel(battle)}. Você tem golpe super efetivo contra {covered} de {enemies.length}.
              </p>
            )}
            {error && <p className="notice">{error} <button onClick={() => setAttempt((a) => a + 1)}>Tentar de novo</button></p>}
            {team.length > 0 && !advice && !error && <p className="hint" role="status">Comparando com o seu time…</p>}
            <ul className="team-list">
              {enemies.map((enemy, i) => {
                const ranked = advice?.get(enemy)
                return (
                  <li key={`${index}-${i}`} className="gym-enemy">
                    <div className="team-member">
                      <img src={sprite(enemy.dex)} alt="" loading="lazy" />
                      <div>
                        <strong>{enemy.name}</strong> <span className="lvl">Nv. {enemy.level}</span>
                        <div className="chips-row">{enemy.types.map((t) => <TypeChip key={t} type={capital(t)} />)}</div>
                        {enemy.moves.length > 0 && <small>Golpes: {enemy.moves.map(moveName).join(', ')}</small>}
                      </div>
                    </div>
                    {ranked?.length ? <Advice ranked={ranked} onOpen={onOpen} /> : null}
                  </li>
                )
              })}
            </ul>
            <p className="hint">
              Estimativa pelos tipos, status e golpes aprendidos por nível. Times da{' '}
              <a href="https://bulbapedia.bulbagarden.net" target="_blank" rel="noreferrer">Bulbapedia</a>, licença{' '}
              <a href="https://creativecommons.org/licenses/by-nc-sa/2.5/" target="_blank" rel="noreferrer">CC BY-NC-SA 2.5</a>.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
