import { useEffect, useRef, useState } from 'react'
import { adviseNature } from '../advice'
import { spriteUrl } from '../api'
import { NATURE_NAMES } from '../../shared/build'
import { STATS, loadBase, loadNatures } from '../details'
import type { Pokemon } from '../types'

const VERDICTS = { ideal: 'é a ideal para ele', boa: 'é boa para ele', neutra: 'é neutra para ele', fraca: 'não é recomendada para ele' }
const statName = (stat: string | null) => STATS.find(([key]) => key === stat)?.[1]

interface Props {
  from: string
  to: Pokemon
  nature: string
  onNature: (nature: string) => void
  onClose: () => void
}

/** Aviso depois de evoluir: a natureza se mantém até a pessoa escolher outra; a avaliação é a da nova forma. */
export function EvolvedDialog({ from, to, nature, onNature, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [info, setInfo] = useState('')

  useEffect(() => {
    dialog.current?.showModal()
    Promise.all([loadBase(to.id), loadNatures()])
      .then(([base, natures]) => {
        const current = natures.find((n) => n.name === nature)
        if (!current) return
        const advice = adviseNature(base, current, natures)
        const effect = current.up && current.up !== current.down ? ` (+${statName(current.up)}, −${statName(current.down)})` : ''
        setInfo(`${nature}${effect} ${VERDICTS[advice.verdict]}.${advice.verdict === 'ideal' ? '' : ` Ideais: ${advice.ideal.map((n) => n.name).join(', ')}.`}`)
      })
      .catch(() => {})
  }, [to.id, nature])

  return (
    <dialog ref={dialog} className="slot-dialog" onClose={onClose}>
      <img src={spriteUrl(to.id)} alt="" width={120} height={120} />
      <h3>{from} evoluiu para {to.name}!</h3>
      <p>
        <label>
          Natureza{' '}
          <select value={nature} onChange={(e) => onNature(e.target.value)}>
            {NATURE_NAMES.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      </p>
      {info && <p>{info}</p>}
      <button onClick={() => dialog.current?.close()}>OK</button>
    </dialog>
  )
}
