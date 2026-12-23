import { useContext } from 'react'
import type { Pokemon } from '../../types'
import { MarkButtons } from '../MarkButtons'
import { sprite } from './labels'
import { RouteGame, RouteMarks } from './marks'

export function Mon({ dex, name, form, byId, onOpen, children }: { dex: number; name: string; form?: string; byId: Map<number, Pokemon>; onOpen: (p: Pokemon) => void; children: React.ReactNode }) {
  const known = byId.get(dex)
  const game = useContext(RouteGame)
  const saved = useContext(RouteMarks)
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
      {known && game && saved && (
        <MarkButtons
          name={name}
          mark={saved.marks[game]?.[dex]}
          inTeam={Boolean(saved.teams[game]?.includes(dex))}
          onMark={(mark) => saved.setMark(game, dex, mark)}
        />
      )}
    </li>
  )
}
