import { useMemo } from 'react'
import type { Pokemon } from '../../types'
import { Mon } from './Mon'
import { TypeChip } from './TypeChip'
import type { ZaWild } from './types'

const WEATHER: [keyof ZaWild['weather'], string][] = [['clear', 'limpo'], ['sun', 'sol forte'], ['cloudy', 'nublado'], ['rain', 'chuva'], ['fog', 'névoa']]

/** "Only during Main Mission 40" → "Só durante a Main Mission 40" */
const groupLabel = (group: string) =>
  !group ? 'Aparecem normalmente' : /Fixed alpha/i.test(group) ? 'Pokémon Alfa fixos' : group.replace(/^Only during\s*/i, 'Só durante ')

function when(w: ZaWild) {
  const time = w.day && w.night ? 'dia e noite' : w.day ? 'só de dia' : w.night ? 'só à noite' : 'horário não informado'
  const on = WEATHER.filter(([key]) => w.weather[key]).map(([, label]) => label)
  const weather = on.length === WEATHER.length ? 'qualquer clima' : on.join(', ') || 'clima não informado'
  return `${time} · ${weather}`
}

/** Z-A: a Bulbapedia não dá % de aparição, só horário e clima em que cada Pokémon aparece. */
export function WildZa({ wild, byId, onOpen }: { wild: ZaWild[]; byId: Map<number, Pokemon>; onOpen: (p: Pokemon) => void }) {
  const groups = useMemo(() => {
    const map = new Map<string, ZaWild[]>()
    for (const w of wild) map.set(w.group, [...(map.get(w.group) ?? []), w])
    return [...map.entries()].sort((a, b) => (a[0] === '' ? -1 : b[0] === '' ? 1 : a[0].localeCompare(b[0])))
  }, [wild])
  return (
    <section>
      <h3>Pokémon selvagens ({wild.length})</h3>
      <p className="hint">A Bulbapedia não publica a chance de aparição em Legends: Z-A, só o horário e o clima em que cada Pokémon aparece.</p>
      {!groups.length && <p className="hint">Nenhum encontro selvagem listado.</p>}
      {groups.map(([group, list]) => (
        <details key={group} open>
          <summary>{groupLabel(group)} ({list.length})</summary>
          <ul className="mon-list">
            {list.map((w, i) => (
              <Mon key={i} dex={w.dex} name={w.name} form={w.form} byId={byId} onOpen={onOpen}>
                <div className="chips-row">
                  {w.types.map((t) => <TypeChip key={t} type={t} />)}
                  <span className="lvl">Nv. {w.levels}</span>
                  {w.alpha && <span className="tera-chip" title="Pokémon Alfa: maior e mais forte">Alfa</span>}
                </div>
                <small>{when(w)}</small>
              </Mon>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}
