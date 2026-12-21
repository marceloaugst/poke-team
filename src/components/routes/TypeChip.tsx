import { TYPE_COLOR, TYPE_PT } from './labels'

export function TypeChip({ type }: { type: string }) {
  return <span className="type-chip" style={{ background: TYPE_COLOR[type] ?? '#777' }}>{TYPE_PT[type] ?? type}</span>
}

