import { useEffect, useState, type ReactNode } from 'react'
import { DEFAULT_BUILD, type Build } from '../../shared/build'
import { GRADES, rateStats, type Grade, type Verdict } from '../advice'
import { spriteUrl } from '../api'
import { loadBase, loadNatures, type Nature } from '../details'
import { GAMES, TEAM_SIZE, gameStyle, isBase, otherGame, useGameIds, useGameLogo } from '../games'
import { blockReason } from '../useCollection'
import { MemberDetails } from './MemberDetails'
import { EvolveButton } from './EvolveButton'
import { TypeIcon } from './TypeIcon'
import { EvolvedDialog } from './EvolvedDialog'
import type { GameId, Pokemon } from '../types'

const RATINGS: Record<Verdict, { color: string; label: string }> = {
  ideal: { color: 'good', label: 'Natureza ideal' },
  boa: { color: 'good', label: 'Natureza boa' },
  neutra: { color: 'medium', label: 'Natureza neutra' },
  fraca: { color: 'bad', label: 'Natureza ruim' },
}

/** Verde: natureza e status bons. Vermelho: os dois ruins. Amarelo: o resto. */
function cardColor(nature: Verdict, stats: Grade) {
  if (nature === 'fraca' && stats === 'fraco') return 'bad'
  return RATINGS[nature].color === 'good' && stats === 'bom' ? 'good' : 'medium'
}

/** Status e avaliação, ou null enquanto os dados não chegam (o card fica sem cor). */
function useRating(id: number, build: Build) {
  const [data, setData] = useState<{ base: Record<string, number>; natures: Nature[] } | null>(null)
  useEffect(() => {
    let current = true
    Promise.all([loadBase(id), loadNatures()])
      .then(([base, natures]) => current && setData({ base, natures }))
      .catch(() => current && setData(null))
    return () => { current = false }
  }, [id])
  return data && rateStats(id, data.base, build, data.natures)
}

/** Card do time: identificação (children), avisos, status e, por último, os botões. */
function Slot({ id, build, actions, children }: { id: number; build: Build; actions: ReactNode; children: ReactNode }) {
  const rating = useRating(id, build)
  return (
    <li className={rating ? `slot ${cardColor(rating.nature, rating.grade)}` : 'slot'}>
      {children}
      {rating && (
        <>
          <span className="rating">{RATINGS[rating.nature].label}</span>
          <span className="rating">Status: {GRADES[rating.grade].toLowerCase()}</span>
          <table className="slot-stats">
            <thead>
              <tr><th>Atributo</th><th>Base</th><th /><th>Nv. {rating.level}</th></tr>
            </thead>
            <tbody>
              {rating.rows.map((row) => (
                <tr key={row.key} className={row.ok ? '' : 'low'}>
                  <td>{row.name}</td>
                  <td>{row.base}</td>
                  <td><meter min={0} max={200} value={row.base} aria-label={`${row.name} base`} /></td>
                  <td><strong>{row.value}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {actions}
    </li>
  )
}

interface Props {
  game: GameId
  teams: Record<GameId, number[]>
  builds: Record<GameId, Record<number, Build>>
  byId: Map<number, Pokemon>
  onOpen: (pokemon: Pokemon) => void
  onRemove: (id: number, game: GameId) => void
  onMove: (pokemon: Pokemon, from: GameId) => void
  onBuild: (game: GameId, id: number, build: Build) => void
  dbError: string
  /** tira do time e deixa só como capturado */
  onSendToPc: (id: number, game: GameId) => void
  onEvolve: (game: GameId, from: number, to: number) => void
}

export function TeamPanel({ game, teams, builds, byId, onRemove, onMove, onOpen, onBuild, dbError, onEvolve, onSendToPc }: Props) {
  const team = teams[game]
  const logo = useGameLogo()(game)
  const gameIds = useGameIds()
  const other = otherGame(game)
  const target = other && gameIds.includes(other) ? other : null
  const [evolved, setEvolved] = useState<{ from: string; to: number } | null>(null)
  const evolve = (from: Pokemon, to: number) => {
    onEvolve(game, from.id, to)
    setEvolved({ from: from.name, to })
  }
  const [analyzing, setAnalyzing] = useState<number | null>(null)
  const member = analyzing !== null && team.includes(analyzing) ? byId.get(analyzing) : undefined

  return (
    <section className={`team ${isBase(game) ? game : 'imported'}`} style={gameStyle(game)}>
      <header>
        {logo && <img src={logo} alt="" />}
        <h2>Time {GAMES[game].name}</h2>
        <span>{team.length}/{TEAM_SIZE}</span>
      </header>
      <ol>
        {Array.from({ length: TEAM_SIZE }, (_, slot) => {
          const pokemon = byId.get(team[slot])
          if (!pokemon) return <li key={`vazio-${slot}`} className="slot empty">Vaga livre</li>
          const reason = target && blockReason(pokemon, target, teams[target])
          const build = builds[game][pokemon.id] ?? DEFAULT_BUILD
          return (
            <Slot
              key={pokemon.id}
              id={pokemon.id}
              build={build}
              actions={
                <>
                  <EvolveButton pokemon={pokemon} game={game} level={build.level} team={team} byId={byId} onEvolve={(to) => evolve(pokemon, to)} />
                  <button onClick={() => setAnalyzing(pokemon.id)}>Detalhes</button>
                  {target && (
                    <button disabled={reason !== null} title={reason ?? undefined} onClick={() => onMove(pokemon, game)}>
                      Mover para {GAMES[target].name}
                    </button>
                  )}
                  <button title="Sai do time e fica em Capturados" onClick={() => onSendToPc(pokemon.id, game)}>Mandar para o PC</button>
                  <button className="remove" onClick={() => onRemove(pokemon.id, game)}>Remover</button>
                </>
              }
            >
              <button className="open" onClick={() => onOpen(pokemon)} title="Ver ficha">
                <img src={spriteUrl(pokemon.id)} alt="" />
                <strong>{pokemon.name}</strong>
              </button>
              <span className="types">{pokemon.types.map((t) => <TypeIcon key={t} type={t} />)}</span>
              <small className="slot-level">
                Nv. {build.level} · {build.nature}
                <button disabled={build.level >= 100} onClick={() => onBuild(game, pokemon.id, { ...build, level: build.level + 1 })} aria-label={`Subir ${pokemon.name} um nível`} title="Subir um nível">+1</button>
              </small>
            </Slot>
          )
        })}
      </ol>
      {member && (
        <MemberDetails
          key={member.id}
          pokemon={member}
          game={game}
          build={builds[game][member.id] ?? DEFAULT_BUILD}
          dbError={dbError}
          byId={byId}
          onOpen={onOpen}
          evolve={
            <EvolveButton
              pokemon={member}
              game={game}
              level={(builds[game][member.id] ?? DEFAULT_BUILD).level}
              team={team}
              byId={byId}
              onEvolve={(to) => { evolve(member, to); setAnalyzing(to) }}
            />
          }
          onBuild={(build) => onBuild(game, member.id, build)}
          onClose={() => setAnalyzing(null)}
        />
      )}
      {evolved && byId.get(evolved.to) && (
        <EvolvedDialog from={evolved.from} to={byId.get(evolved.to)!} nature={(builds[game][evolved.to] ?? DEFAULT_BUILD).nature} onNature={(nature) => onBuild(game, evolved.to, { ...(builds[game][evolved.to] ?? DEFAULT_BUILD), nature })} onClose={() => setEvolved(null)} />
      )}
    </section>
  )
}
