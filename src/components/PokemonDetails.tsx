import { useEffect, useRef, useState } from 'react'
import { DEFAULT_BUILD, type Build } from '../../shared/build'
import { TYPE_NAMES, spriteUrl } from '../api'
import { STATS, loadDetails, loadEvolutions, loadMove, statAt, type Details, type Evolution, type LevelMove, type Move } from '../details'
import { GAMES, gameStyle, isBase, useGameIds } from '../games'
import { blockReason } from '../useCollection'
import { NaturePicker } from './NaturePicker'
import { Location } from './Location'
import { Effectiveness, Megas } from './GameExtras'
import type { GameId, Pokemon } from '../types'
import { TypeIcon } from './TypeIcon'

interface Props {
  pokemon: Pokemon
  byId: Map<number, Pokemon>
  onOpen: (pokemon: Pokemon) => void
  teams: Record<GameId, number[]>
  builds: Record<GameId, Record<number, Build>>
  onBuild: (game: GameId, id: number, build: Build) => void
  onAdd: (pokemon: Pokemon, game: GameId) => void
  dbError: string
  onClose: () => void
}

type Tab = 'status' | 'abilities' | 'moves' | 'location'
const TABS: [Tab, string][] = [
  ['status', 'Status'],
  ['abilities', 'Habilidades'],
  ['moves', 'Golpes por nível'],
  ['location', 'Onde encontrar'],
]

interface NodeProps {
  node: Evolution
  current: number
  byId: Map<number, Pokemon>
  onOpen: (pokemon: Pokemon) => void
}

const MOVE_TABS = [['machine', 'Por TM'], ['egg', 'Por ovo']] as const

// posições em volta do centro, no sentido horário a partir do topo
const AROUND = [['n', '↑'], ['ne', '↗'], ['e', '→'], ['se', '↘'], ['s', '↓'], ['sw', '↙'], ['w', '←'], ['nw', '↖']]

export function EvolutionNode({ node, current, byId, onOpen }: NodeProps) {
  const isCurrent = node.id === current
  const target = byId.get(node.id) // fica sem clique quem não está em nenhum dos jogos
  const around = node.next.length > 3 // muitas evoluções (Eevee): em volta, numa grade 3×3
  return (
    <div className={around ? 'evo-node around' : 'evo-node'}>
      <button type="button" className={isCurrent ? 'evo-mon current' : 'evo-mon'}
        aria-current={isCurrent || undefined}
        disabled={!target}
        title={target ? undefined : 'Não está em nenhum dos jogos'}
        onClick={() => { if (target && !isCurrent) onOpen(target) }}>
        <img src={spriteUrl(node.id)} alt="" loading="lazy" />
        <span>{node.name}</span>
      </button>
      {node.next.length > 0 && (
        <div className="evo-next">
          {node.next.map((child, i) => {
            const [slot, arrow] = around ? AROUND[Math.round((i * AROUND.length) / node.next.length) % AROUND.length] : ['', '→']
            return (
              <div key={child.id} className={`evo-branch ${slot}`}>
                <span className="evo-arrow">{arrow} <small>{child.how}</small></span>
                <EvolutionNode node={child} current={current} byId={byId} onOpen={onOpen} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Tabela de golpes; com `level`, mostra a coluna de nível e apaga o que ainda não foi aprendido. */
function MoveTable({ moves, level }: { moves: (Move | LevelMove)[]; level?: number }) {
  const byLevel = level !== undefined
  return (
    <table>
      <thead>
        <tr>{byLevel && <th>Nível</th>}<th>Golpe</th><th>Tipo</th><th>Poder</th><th>Precisão</th><th>PP</th></tr>
      </thead>
      <tbody>
        {moves.map((m) => {
          const learnedAt = 'level' in m ? m.level : undefined
          return (
            <tr key={`${m.name}-${learnedAt}`} className={byLevel && learnedAt! > level ? 'locked' : ''}>
              {byLevel && <td>{learnedAt === 0 ? 'Evolução' : learnedAt}</td>}
              <td>{m.name}</td>
              <td><TypeIcon type={m.type} /></td>
              <td>{m.power ?? '—'}</td>
              <td>{m.accuracy ?? '—'}</td>
              <td>{m.pp}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Golpes por TM ou ovo: os dados de cada golpe só são lidos quando a aba é aberta. */
function LazyMoves({ slugs }: { slugs: string[] }) {
  const [moves, setMoves] = useState<Move[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all(slugs.map(loadMove))
      .then((list) => setMoves(list.sort((a, b) => a.name.localeCompare(b.name))))
      .catch((e: Error) => setError(e.message))
  }, [slugs])

  if (!slugs.length) return <p className="hint">A PokéAPI não lista golpes deste pokémon neste jogo.</p>
  if (error) return <p className="notice">{error}</p>
  if (!moves) return <p className="notice">Carregando golpes…</p>
  return <MoveTable moves={moves} />
}

function isOutside(e: { clientX: number; clientY: number }, el: HTMLElement) {
  const r = el.getBoundingClientRect()
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
}

export function PokemonDetails({ pokemon, byId, onOpen, teams, builds, onBuild, onAdd, dbError, onClose }: Props) {
  const gameIds = useGameIds()
  const dialog = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  const [details, setDetails] = useState<Details | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('status')
  const [moveTab, setMoveTab] = useState<'machine' | 'egg'>('machine')
  const [picking, setPicking] = useState<GameId | null>(null) // jogo em que a natureza está sendo escolhida
  const [evolution, setEvolution] = useState<Evolution | null>(null)
  const [game, setGame] = useState<GameId>(() => pokemon.games.find((g) => gameIds.includes(g)) ?? pokemon.games[0])
  const [free, setFree] = useState(DEFAULT_BUILD) // simulação de quem não está no time
  const [draft, setDraft] = useState<Build | null>(null) // barra de nível sendo arrastada

  const inTeam = teams[game].includes(pokemon.id)
  const saved = inTeam ? builds[game][pokemon.id] ?? DEFAULT_BUILD : free
  const { level, nature: natureName } = draft ?? saved

  // só grava quando a barra é solta, para não salvar a cada passo
  const commit = () => {
    if (draft) onBuild(game, pokemon.id, draft)
    setDraft(null)
  }
  const setLevel = (value: number) =>
    inTeam ? setDraft({ level: value, nature: natureName }) : setFree({ ...free, level: value })
  const setNature = (value: string) => {
    if (inTeam) onBuild(game, pokemon.id, { level, nature: value })
    else setFree({ ...free, nature: value })
    setDraft(null)
  }

  // trava a rolagem da página enquanto a ficha está aberta
  useEffect(() => {
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow }
  }, [])

  useEffect(() => {
    dialog.current?.showModal()
    loadDetails(pokemon.id).then(setDetails).catch((e: Error) => setError(e.message))
    loadEvolutions(pokemon.id).then(setEvolution).catch(() => setEvolution(null))
  }, [pokemon.id])

  const nature = details?.natures.find((n) => n.name === natureName)
  const label = (stat: string | null) => STATS.find(([key]) => key === stat)?.[1]
  const moves = details?.moves[game]

  return (
    <dialog
      ref={dialog}
      className="details"
      onClose={onClose}
      onMouseDown={(e) => { pressedOutside.current = e.target === e.currentTarget && isOutside(e, e.currentTarget) }}
      onClick={(e) => {
        // fecha só se o clique começou e terminou fora da caixa (arrastar a barra de nível não conta)
        if (pressedOutside.current && e.target === e.currentTarget && isOutside(e, e.currentTarget)) e.currentTarget.close()
        pressedOutside.current = false
      }}
    >
      <div className="layout">
      <header>
        <img src={spriteUrl(pokemon.id)} alt="" />
        <div>
          <h2>{pokemon.name} <small>#{String(pokemon.id).padStart(4, '0')}</small></h2>
          <div className="types">
            {pokemon.types.map((t) => <TypeIcon key={t} type={t} />)}
          </div>
        </div>
        <div className="add-buttons">
          {gameIds.filter((g) => pokemon.games.includes(g)).map((g) => {
            const reason = blockReason(pokemon, g, teams[g])
            return (
              <button key={g} className={`add ${isBase(g) ? g : 'imported'}`} style={gameStyle(g)} disabled={reason !== null || !details} title={reason ?? undefined}
                onClick={() => setPicking(picking === g ? null : g)}>
                {teams[g].includes(pokemon.id) ? '✓' : '+'} {GAMES[g].name}
              </button>
            )
          })}
          {picking && details && (
            <NaturePicker
              key={picking}
              pokemon={pokemon}
              game={picking}
              natures={details.natures}
              initial={free}
              onConfirm={(build) => { onAdd(pokemon, picking); onBuild(picking, pokemon.id, build); setPicking(null) }}
              onCancel={() => setPicking(null)}
            />
          )}
        </div>
        <button onClick={() => dialog.current?.close()} aria-label="Fechar">✕</button>
      </header>

      <div className="info">
      <div className="chips">
        {pokemon.games.filter((g) => gameIds.includes(g)).map((g) => (
          <button key={g} className={game === g ? 'active' : ''} onClick={() => { commit(); setGame(g) }}>
            {GAMES[g].name}
          </button>
        ))}
      </div>

      {error && <p className="notice">{error}</p>}
      {!error && !details && <p className="notice">Carregando ficha…</p>}

      {evolution && evolution.next.length > 0 && (
        <div className="evolutions" aria-label="Evoluções">
          <EvolutionNode node={evolution} current={pokemon.id} byId={byId} onOpen={onOpen} />
        </div>
      )}

      <Effectiveness pokemon={pokemon} />
      {game === 'za' && <Megas pokemon={pokemon} base={details?.base} />}

      <div className="tabs" role="tablist">
        {TABS.map(([id, name]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {name}
          </button>
        ))}
      </div>

      {tab !== 'location' && details && nature && moves && (
        <>
          {tab === 'status' && <section>
            <h3>Status</h3>
            <div className="controls">
              <label>
                Nível <strong>{level}</strong>
                <input type="range" min={1} max={100} value={level} onChange={(e) => setLevel(Number(e.target.value))}
                  onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
              </label>
              <label>
                Natureza
                <select value={natureName} onChange={(e) => setNature(e.target.value)}>
                  {details.natures.map((n) => (
                    <option key={n.name} value={n.name}>
                      {n.name} {n.up && n.up !== n.down ? `(+${label(n.up)}, −${label(n.down)})` : '(neutra)'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="hint" role="status">
              {!inTeam
                ? `Simulação: adicione ao time de ${GAMES[game].name} para salvar o nível e a natureza.`
                : dbError || `Nível e natureza salvos no time de ${GAMES[game].name}.`}
            </p>
            <table className="stats">
              <thead>
                <tr><th>Atributo</th><th>Base</th><th /><th>No nível {level}</th></tr>
              </thead>
              <tbody>
                {STATS.map(([key, name]) => (
                  <tr key={key} className={nature.up === nature.down ? '' : nature.up === key ? 'up' : nature.down === key ? 'down' : ''}>
                    <td>{name}</td>
                    <td>{details.base[key]}</td>
                    <td><meter min={0} max={200} value={details.base[key]} /></td>
                    <td><strong>{statAt(key, details.base[key], level, nature, pokemon.id)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">Valores calculados com IV 31 e EV 0.</p>
          </section>}

          {tab === 'abilities' && <section>
            <h3>Habilidades</h3>
            {game === 'za' ? (
              <p className="hint">Legends Z-A não usa habilidades.</p>
            ) : (
              <ul>
                {details.abilities.map((a) => (
                  <li key={a.name}>
                    <strong>{a.name}</strong>{a.hidden && ' (oculta)'}: {a.effect}
                  </li>
                ))}
              </ul>
            )}
          </section>}

          {tab === 'moves' && <section>
            <h3>Golpes por nível</h3>
            {moves.byLevel.length === 0 ? (
              <p className="hint">A PokéAPI não lista golpes deste pokémon neste jogo.</p>
            ) : (
              <MoveTable moves={moves.byLevel} level={level} />
            )}

            <div className="tabs" role="tablist">
              {MOVE_TABS.map(([id, name]) => (
                <button key={id} role="tab" aria-selected={moveTab === id} className={moveTab === id ? 'active' : ''} onClick={() => setMoveTab(id)}>
                  {name} ({moves[id].length})
                </button>
              ))}
            </div>
            <LazyMoves key={`${game}-${moveTab}`} slugs={moves[moveTab]} />
          </section>}
        </>
      )}

      <div hidden={tab !== 'location'}>
        <Location key={game} pokemon={pokemon} game={game} />
      </div>
      </div>
      </div>
    </dialog>
  )
}
