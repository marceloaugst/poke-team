import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Build } from '../../shared/build'
import { adviseNature, rankMoves, type Verdict } from '../advice'
import { MemberStats } from './MemberStats'
import { MoveSet } from './MoveSet'
import { MemberEvolution } from './MemberEvolution'
import { TypeIcon } from './TypeIcon'
import { TYPE_NAMES, spriteUrl } from '../api'
import { STATS, loadDetails, statAt, type Details } from '../details'
import { GAMES, isBase } from '../games'
import { MemberItems } from './MemberItems'
import type { GameId, Pokemon } from '../types'

const VERDICTS: Record<Verdict, string> = {
  ideal: '✓ Natureza ideal',
  boa: 'Natureza boa, mas não é a ideal',
  neutra: 'Natureza neutra: não ajuda nem atrapalha',
  fraca: '✗ Natureza não recomendada',
}

const statName = (stat: string | null) => STATS.find(([key]) => key === stat)?.[1]

interface Props {
  pokemon: Pokemon
  game: GameId
  build: Build
  dbError: string
  onBuild: (build: Build) => void
  onClose: () => void
  byId: Map<number, Pokemon>
  onOpen: (pokemon: Pokemon) => void
  /** botão de evoluir, quando o nível permite */
  evolve: ReactNode
}

/** Análise de um pokémon do time: natureza, melhor golpe no nível atual e subida de nível. */
export function MemberDetails({ pokemon, game, build, dbError, onBuild, onClose, evolve, byId, onOpen }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [details, setDetails] = useState<Details | null>(null)
  const [error, setError] = useState('')
  const { level, nature: natureName } = build

  useEffect(() => {
    dialog.current?.showModal()
    loadDetails(pokemon.id).then(setDetails).catch((e: Error) => setError(e.message))
  }, [pokemon.id])

  const setLevel = (value: number) => onBuild({ ...build, level: Math.min(100, value) })

  const nature = details?.natures.find((n) => n.name === natureName)
  let content = <p className="notice">{error || 'Carregando análise…'}</p>

  if (details && nature) {
    const advice = adviseNature(details.base, nature, details.natures)
    const stat = (key: string) => statAt(key, details.base[key], level, nature, pokemon.id)
    const ranked = rankMoves(details.moves[game].byLevel, pokemon.types, stat('attack'), stat('special-attack'))
    const learned = ranked.filter((m) => m.level <= level)
    const best = learned[0]
    content = (
      <>
        <MemberStats id={pokemon.id} base={details.base} natures={details.natures} build={build} onBuild={onBuild} classic={!isBase(game)} />

        <section>
          <h3>Natureza: {natureName}</h3>
          <p className={`verdict ${advice.verdict}`}>{VERDICTS[advice.verdict]}</p>
          {nature.up && nature.up !== nature.down && (
            <p>Atual: +{statName(nature.up)}, −{statName(nature.down)}</p>
          )}
          <p>
            Melhor para {pokemon.name}: {advice.ups.map((s) => `+${statName(s)}`).join(' ou ')},{' '}
            {advice.down.map((s) => `−${statName(s)}`).join(' ou ')}
          </p>
          {advice.verdict !== 'ideal' && <p>Ideais: <strong>{advice.ideal.map((n) => n.name).join(', ')}</strong></p>}
        </section>

        <section>
          <h3>Golpe ideal no nível {level}</h3>
          <MoveSet
            key={game}
            moves={details.moves[game]}
            ranked={ranked}
            level={level}
            chosen={build.moves ?? []}
            onChoose={(moves) => onBuild({ ...build, moves })}
            onLevel={setLevel}
          />
          {best && (
            <p>
              {best.stab ? 'O golpe ★ tem bônus por ser do mesmo tipo do pokémon. ' : ''}
              Ele usa {best.category === 'physical' ? 'Ataque' : 'Atq. Esp.'} ({stat(best.category === 'physical' ? 'attack' : 'special-attack')}).
            </p>
          )}
        </section>

        <section>
          <h3>Itens ideais para segurar</h3>
          <MemberItems pokemon={pokemon} game={game} base={details.base} best={best} />
        </section>

        <p className="hint">
          Estimativa pelos status base, poder, precisão e tipo. Os golpes ideais consideram só os de dano aprendidos por nível.
        </p>
      </>
    )
  }

  return (
    <dialog
      ref={dialog}
      className="details member-dialog"
      onClose={(e) => { if (e.target === e.currentTarget) onClose() }}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}
    >
      <div>
        <header>
          <img src={spriteUrl(pokemon.id)} alt="" />
          <div>
            <h2>{pokemon.name}</h2>
            <div className="types">{pokemon.types.map((t) => <TypeIcon key={t} type={t} />)}</div>
            <span>Time {GAMES[game].name}</span>
          </div>
          <button onClick={() => dialog.current?.close()} aria-label="Fechar">✕</button>
        </header>

        <div className="level-up">
          <strong>Nível {level}</strong>
          {[1, 5, 10].map((step) => (
            <button key={step} disabled={level >= 100} onClick={() => setLevel(level + step)}>+{step}</button>
          ))}
          <button disabled={level <= 1} onClick={() => setLevel(level - 1)}>−1</button>
          {evolve}
          <p className="hint" role="status">{dbError || 'O nível e os status são salvos no time.'}</p>
        </div>

        <MemberEvolution pokemon={pokemon} level={level} byId={byId} onOpen={onOpen} />

        {content}
      </div>
    </dialog>
  )
}
