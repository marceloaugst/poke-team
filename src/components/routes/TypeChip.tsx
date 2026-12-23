import { TYPE_NAMES } from '../../api'
import { TypeIcon } from '../TypeIcon'
import { TYPE_PT, typeKey } from './labels'

export function TypeChip({ type }: { type: string }) {
  const key = typeKey(type)
  // tipo desconhecido não tem imagem: fica o texto
  return key in TYPE_NAMES ? <TypeIcon type={key} /> : <span className="type type-chip">{TYPE_PT[type] ?? type}</span>
}
