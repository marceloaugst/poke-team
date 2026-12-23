import { useEffect, useRef, useState } from 'react'
import { DEFAULT_BUILD, type Build } from '../../shared/build'
import { STATS, loadNatures, type Nature } from '../details'
import { GAMES, gameStyle, isBase } from '../games'
import type { GameId, Pokemon } from '../types'

const statName = (stat: string | null) => STATS.find(([key]) => key === stat)?.[1]

interface FormProps {
  pokemon: Pokemon
  game: GameId
  natures: Nature[]
  initial?: Build
  onConfirm: (build: Build) => void
  onCancel: () => void
}

/** Escolha de natureza e nível ao adicionar ao time. */
export function NaturePicker({ pokemon, game, natures, initial = DEFAULT_BUILD, onConfirm, onCancel }: FormProps) {
  const [nature, setNature] = useState(initial.nature)
  const [level, setLevel] = useState(initial.level)
  return (
    <div className="nature-picker">
      <label>
        Natureza de {pokemon.name} em {GAMES[game].name}
        <select value={nature} onChange={(e) => setNature(e.target.value)}>
          {natures.map((n) => (
            <option key={n.name} value={n.name}>
              {n.name} {n.up && n.up !== n.down ? `(+${statName(n.up)}, −${statName(n.down)})` : '(neutra)'}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nível <strong>{level}</strong>
        <input type="range" min={1} max={100} value={level} onChange={(e) => setLevel(Number(e.target.value))} />
      </label>
      <div>
        <button className={`add ${isBase(game) ? game : 'imported'}`} style={gameStyle(game)} onClick={() => onConfirm({ level, nature })}>Adicionar</button>
        <button onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  )
}

/** Janelinha usada pelo + dos cards da lista. */
export function AddDialog({ pokemon, game, onAdd, onClose }: {
  pokemon: Pokemon
  game: GameId
  onAdd: (build: Build) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [natures, setNatures] = useState<Nature[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    dialog.current?.showModal()
    loadNatures().then(setNatures).catch(() => setError(true))
  }, [])

  return (
    <dialog
      ref={dialog}
      className="details add-dialog"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}
    >
      {natures ? (
        <NaturePicker
          pokemon={pokemon}
          game={game}
          natures={natures}
          onConfirm={(build) => { onAdd(build); dialog.current?.close() }}
          onCancel={() => dialog.current?.close()}
        />
      ) : (
        <p className="notice">{error ? 'Não foi possível carregar as naturezas.' : 'Carregando…'}</p>
      )}
    </dialog>
  )
}
