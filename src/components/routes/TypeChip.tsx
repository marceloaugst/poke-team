import { TYPE_PT, typeKey } from './labels'

export function TypeChip({ type }: { type: string }) {
  return <span className={`type type-chip ${typeKey(type)}`}>{TYPE_PT[type] ?? type}</span>
}
