import { useEffect, useRef } from 'react'
import { TYPE_NAMES } from '../api'
import { TypeIcon } from './TypeIcon'

/** Dropdown com os tipos em ícones; dá para marcar vários. */
export function TypeFilter({ selected, onChange }: { selected: string[]; onChange: (types: string[]) => void }) {
  const box = useRef<HTMLDetailsElement>(null)

  // clicar fora ou apertar Esc fecha
  useEffect(() => {
    const close = (e: Event) => {
      const outside = e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)
      if (outside) box.current?.removeAttribute('open')
    }
    document.addEventListener('click', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('click', close)
      document.removeEventListener('keydown', close)
    }
  }, [])

  const toggle = (type: string) =>
    onChange(selected.includes(type) ? selected.filter((t) => t !== type) : [...selected, type])

  return (
    <details className="type-filter" ref={box}>
      <summary>Tipos{selected.length > 0 && ` (${selected.length})`}</summary>
      <div>
        <ul>
          {Object.keys(TYPE_NAMES).map((type) => (
            <li key={type}>
              <button type="button" aria-pressed={selected.includes(type)} onClick={() => toggle(type)}>
                <TypeIcon type={type} />
              </button>
            </li>
          ))}
        </ul>
        {selected.length > 0 && <button type="button" onClick={() => onChange([])}>Limpar</button>}
      </div>
    </details>
  )
}
