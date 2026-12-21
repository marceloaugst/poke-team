import { useEffect, useRef, useState } from 'react'
import { DEFAULT_BUILD, type Build } from '../../shared/build'
import { TYPE_NAMES, spriteUrl } from '../api'
import { STATS, loadDetails, statAt, type Details } from '../details'
import { GAMES } from '../games'
import { Location } from './Location'
import type { GameId, Pokemon } from '../types'

interface Props {
  pokemon: Pokemon
  teams: Record<GameId, number[]>
  builds: Record<GameId, Record<number, Build>>
  onBuild: (game: GameId, id: number, build: Build) => void
  dbError: string
  onClose: () => void
}

export function PokemonDetails({ pokemon, teams, builds, onBuild, dbError, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [details, setDetails] = useState<Details | null>(null)
  const [error, setError] = useState('')
  const [game, setGame] = useState<GameId>(pokemon.games[0])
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

  useEffect(() => {
    dialog.current?.showModal()
    loadDetails(pokemon.id).then(setDetails).catch((e: Error) => setError(e.message))
  }, [pokemon.id])

  const nature = details?.natures.find((n) => n.name === natureName)
  const label = (stat: string | null) => STATS.find(([key]) => key === stat)?.[1]
  const moves = details?.moves[game]

  return (
    <dialog ref={dialog} className="details" onClose={onClose}>
      <header>
        <img src={spriteUrl(pokemon.id)} alt="" />
        <div>
          <h2>{pokemon.name} <small>#{String(pokemon.id).padStart(4, '0')}</small></h2>
          <div className="types">
            {pokemon.types.map((t) => <span key={t} className={`type ${t}`}>{TYPE_NAMES[t]}</span>)}
          </div>
        </div>
        <button onClick={() => dialog.current?.close()} aria-label="Fechar">✕</button>
      </header>

      <div className="chips">
        {pokemon.games.map((g) => (
          <button key={g} className={game === g ? 'active' : ''} onClick={() => { commit(); setGame(g) }}>
            {GAMES[g].name}
          </button>
        ))}
      </div>

      {error && <p className="notice">{error}</p>}
      {!error && !details && <p className="notice">Carregando ficha…</p>}

      {details && nature && moves && (
        <>
          <section>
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
          </section>

          <section>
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
          </section>

          <section>
            <h3>Golpes por nível</h3>
            {moves.byLevel.length === 0 ? (
              <p className="hint">A PokéAPI não lista golpes deste pokémon neste jogo.</p>
            ) : (
              <table>
                <thead>
                  <tr><th>Nível</th><th>Golpe</th><th>Tipo</th><th>Poder</th><th>Precisão</th><th>PP</th></tr>
                </thead>
                <tbody>
                  {moves.byLevel.map((m) => (
                    <tr key={`${m.name}-${m.level}`} className={m.level > level ? 'locked' : ''}>
                      <td>{m.level === 0 ? 'Evolução' : m.level}</td>
                      <td>{m.name}</td>
                      <td><span className={`type ${m.type}`}>{TYPE_NAMES[m.type]}</span></td>
                      <td>{m.power ?? '—'}</td>
                      <td>{m.accuracy ?? '—'}</td>
                      <td>{m.pp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {([['Por TM', moves.machine], ['Por ovo', moves.egg]] as const).map(
              ([name, list]) =>
                list.length > 0 && (
                  <details key={name}>
                    <summary>{name} ({list.length})</summary>
                    <p>{list.join(', ')}</p>
                  </details>
                ),
            )}
          </section>
        </>
      )}

      <Location key={game} pokemon={pokemon} game={game} />
    </dialog>
  )
}
