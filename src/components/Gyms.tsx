import { useEffect, useMemo, useRef, useState } from 'react'
import data from '../gyms.json'
import { GAMES, isBase, useGameIds } from '../games'
import type { ImportedGame } from '../useImports'
import { loadFighters, rankAgainst, type Enemy, type Matchup } from '../matchup'
import { TYPE_PT, sprite, typeColor } from './routes/labels'
import { gymSteps, type Progress } from '../progress'
import { TypeChip } from './routes/TypeChip'
import { abilityName, moveName } from './routes/names-pt'
import type { Member } from './routes/types'
import type { Build } from '../../shared/build'
import type { GameId, Pokemon } from '../types'

interface Trainer { name: string; team: { dex: number; name: string; level: number }[] }
interface Gym { id: string; title: string; subtitle: string; type: string; sections: { title: string; who: string; enemies: Enemy[] }[] }

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function buildGyms(game: GameId, byId: Map<number, Pokemon>, imported: ImportedGame[]): Gym[] {
  const fromMember = (m: Member): Enemy => ({
    dex: m.dex, name: m.name, level: m.level, types: m.types.map((t) => t.toLowerCase()),
    tera: m.tera.toLowerCase(), ability: m.ability, moves: m.moves,
  })
  // dos treinadores do teste só se sabe espécie e nível: os tipos vêm da Pokédex
  const fromTrainer = (t: Trainer) => ({
    title: 'Teste do ginásio', who: t.name,
    enemies: t.team.map((m): Enemy => ({ ...m, types: byId.get(m.dex)?.types ?? [], tera: '', ability: '', moves: [] })),
  })

  if (!isBase(game)) {
    return (imported.find((g) => g.id === game)?.gyms ?? []).map((g) => ({
      id: g.id, type: g.type, title: `${g.order}º · ${g.town}`, subtitle: `Líder ${g.leader}`,
      sections: [{ title: 'Líder', who: g.leader, enemies: g.team.map(fromMember) }],
    }))
  }
  if (game === 'sv') {
    return data.sv.map((g) => ({
      id: g.id, type: g.type, title: `${g.order}º · ${g.town}`, subtitle: `Líder ${g.leader}`,
      sections: [
        ...g.trainers.map(fromTrainer),
        { title: 'Líder', who: g.leader, enemies: g.team.map(fromMember) },
        { title: 'Revanche (pós-jogo)', who: g.leader, enemies: g.rematch.map(fromMember) },
      ],
    }))
  }
  return data.za.map((b) => ({
    id: b.id, type: '', title: `Rank ${b.rank === '???' ? 'especial' : b.rank} · ${b.leader}`, subtitle: b.location,
    sections: [{ title: 'Batalha de promoção', who: b.leader, enemies: b.team.map(fromMember) }],
  }))
}

const effectLabel = (effect: number) =>
  effect > 1 ? `super efetivo ×${effect}` : effect === 0 ? 'não afeta' : effect < 1 ? `pouco efetivo ×${effect}` : 'dano normal'

const percent = (value: number) => (value >= 100 ? '100% ou mais' : `~${Math.max(1, Math.round(value))}%`)

export function Advice({ ranked, onOpen }: { ranked: Matchup[]; onOpen: (p: Pokemon) => void }) {
  const [best] = ranked
  if (!best.move) return <p className="advice bad">Ninguém do seu time tem um golpe de dano que funcione aqui.</p>
  const { fighter, move } = best
  return (
    <div className={`advice${best.effect > 1 ? ' good' : ''}`}>
      <img src={sprite(fighter.pokemon.id)} alt="" />
      <div>
        <p>
          Use <button className="link" onClick={() => onOpen(fighter.pokemon)}>{fighter.pokemon.name}</button> (Nv. {fighter.level})
          {' '}com <strong>{moveName(move.name)}</strong> <TypeChip type={capital(move.type)} />
        </p>
        <small>{effectLabel(best.effect)} · tira {percent(best.damage)} do HP · {best.faster ? 'ataca antes' : 'ataca depois'}</small>
        <small className={best.takenEffect > 1 || best.taken >= 60 ? 'warn' : ''}>
          {best.threat ? `Pior golpe contra ele: ${moveName(best.threat)}` : 'Golpe típico do inimigo'} tira {percent(best.taken)}
          {best.takenEffect > 1 ? ' (super efetivo)' : ''}
        </small>
        {ranked.length > 1 && (
          <details>
            <summary>Comparar o time todo</summary>
            <ol>
              {ranked.map((r) => (
                <li key={r.fighter.pokemon.id}>
                  <strong>{r.fighter.pokemon.name}</strong>:{' '}
                  {r.move ? `${moveName(r.move.name)}, tira ${percent(r.damage)}, leva ${percent(r.taken)}` : 'sem golpe que funcione'}
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </div>
  )
}

interface Props {
  imported: ImportedGame[]
  byId: Map<number, Pokemon>
  teams: Record<GameId, number[]>
  builds: Record<GameId, Record<number, Build>>
  onOpen: (p: Pokemon) => void
  progress: Partial<Record<GameId, Progress>>
}

export function Gyms({ imported, byId, teams, builds, onOpen, progress }: Props) {
  const gameIds = useGameIds()
  const [game, setGame] = useState<GameId>(gameIds[0])
  const [selected, setSelected] = useState<string | null>(null)
  const [machines, setMachines] = useState(false)
  const [advice, setAdvice] = useState<Map<Enemy, Matchup[]> | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const detail = useRef<HTMLDivElement>(null)

  const gyms = useMemo(() => buildGyms(game, byId, imported), [game, byId, imported])
  const gym = gyms.find((g) => g.id === selected)
  // os líderes marcados como vencidos no Perfil; a lista segue a mesma ordem dos ginásios
  const steps = gymSteps(game, imported)
  const defeated = new Set(gyms.filter((_, i) => progress[game]?.badges.includes(steps[i]?.order)).map((g) => g.id))
  const team = teams[game].flatMap((id) => byId.get(id) ?? [])
  // muda quando entra ou sai alguém do time, ou quando nível, natureza ou status mudam
  const teamKey = JSON.stringify(teams[game].map((id) => [id, builds[game][id]]))

  useEffect(() => {
    setAdvice(null)
    setError('')
    if (!gym || !team.length) return
    let current = true
    const enemies = gym.sections.flatMap((s) => s.enemies)
    loadFighters(team, builds[game], game, machines)
      .then((fighters) => Promise.all(enemies.map(async (e) => [e, await rankAgainst(e, fighters)] as const)))
      .then((entries) => current && setAdvice(new Map(entries)))
      .catch(() => current && setError('Não foi possível calcular as sugestões.'))
    return () => { current = false }
  }, [gym, teamKey, machines, attempt])

  useEffect(() => {
    // no celular a ficha fica abaixo da lista
    if (selected && window.innerWidth <= 800) detail.current?.scrollIntoView({ behavior: 'smooth' })
  }, [selected])

  return (
    <div className="routes gyms">
      <div className="routes-list">
        <div className="game-switch" role="group" aria-label="Jogo">
          {gameIds.map((g) => (
            <button key={g} className={game === g ? 'on' : ''} aria-pressed={game === g} onClick={() => { setGame(g); setSelected(null) }}>
              {GAMES[g].name}
            </button>
          ))}
        </div>
        {game === 'za' && <p className="hint">Legends Z-A não tem ginásios. Aqui estão os chefes do Z-A Royale, que fazem esse papel.</p>}
        <ul>
          {gyms.map((g) => (
            <li key={g.id}>
              <button className={`route-card${selected === g.id ? ' selected' : ''}${defeated.has(g.id) ? ' defeated' : ''}`} onClick={() => setSelected(g.id)}>
                <strong>{g.title}</strong>
                <small>{g.subtitle}</small>
                {defeated.has(g.id) && <span className="defeated-tag">✓ Derrotado</span>}
                {g.type && <span className="gym-badge" style={{ borderColor: typeColor(g.type) }}>★ <TypeChip type={g.type} /></span>}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="routes-detail" ref={detail}>
        {!gym && <p className="hint">Escolha um ginásio para ver os times e quem do seu time usar contra cada inimigo.</p>}
        {gym && (
          <>
            <h2>{gym.title}</h2>
            {defeated.has(gym.id) && <p><span className="defeated-tag">✓ Derrotado</span></p>}
            <p className="gym-head">{gym.subtitle}{gym.type && <> · tipo <TypeChip type={gym.type} /></>}</p>
            {team.length === 0 && <p className="notice">Seu time de {GAMES[game].name} está vazio. Adicione pokémon pela Pokédex para receber as sugestões.</p>}
            {team.length > 0 && (
              <label className="gym-option">
                <input type="checkbox" checked={machines} onChange={(e) => setMachines(e.target.checked)} />
                Considerar também golpes de TM (senão, só os aprendidos por nível)
              </label>
            )}
            {error && <p className="notice">{error} <button onClick={() => setAttempt((a) => a + 1)}>Tentar de novo</button></p>}
            {team.length > 0 && !advice && !error && <p className="hint" role="status">Calculando o melhor do seu time…</p>}

            {gym.sections.map((section) => (
              <section key={`${gym.id}:${section.title}:${section.who}`}>
                <h3>{section.title}: {section.who}</h3>
                <ul className="team-list">
                  {section.enemies.map((enemy, i) => {
                    const ranked = advice?.get(enemy)
                    return (
                      <li key={i} className="gym-enemy">
                        <div className="team-member">
                          <img src={sprite(enemy.dex)} alt="" loading="lazy" />
                          <div>
                            <strong>{enemy.name}</strong> <span className="lvl">Nv. {enemy.level}</span>
                            <div className="chips-row">
                              {enemy.types.map((t) => <TypeChip key={t} type={capital(t)} />)}
                              {enemy.tera && <span className="tera-chip" title="Terastaliza neste tipo">Tera: <TypeChip type={capital(enemy.tera)} /></span>}
                            </div>
                            {enemy.ability && <small>Habilidade: {abilityName(enemy.ability)}</small>}
                            {enemy.moves.length > 0 && <small>Golpes: {enemy.moves.map(moveName).join(', ')}</small>}
                          </div>
                        </div>
                        {ranked && <Advice ranked={ranked} onOpen={onOpen} />}
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
            <p className="hint">
              As sugestões são estimativas pelos tipos, status e golpes; itens, clima e habilidades do seu time não entram na conta.
              Times da <a href="https://bulbapedia.bulbagarden.net" target="_blank" rel="noreferrer">Bulbapedia</a>, licença{' '}
              <a href="https://creativecommons.org/licenses/by-nc-sa/2.5/" target="_blank" rel="noreferrer">CC BY-NC-SA 2.5</a>.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
