import type { Pokemon } from '../../types'
import { sprite } from './labels'

export function Mon({ dex, name, form, byId, onOpen, children }: { dex: number; name: string; form?: string; byId: Map<number, Pokemon>; onOpen: (p: Pokemon) => void; children: React.ReactNode }) {
  const known = byId.get(dex)
  return (
    <li className="mon">
      <img src={sprite(dex)} alt="" loading="lazy" />
      <div>
        <strong>
          {known ? <button className="link" onClick={() => onOpen(known)}>{name}</button> : name}
          {form ? <small> ({form})</small> : null}
        </strong>
        {children}
      </div>
    </li>
  )
}
