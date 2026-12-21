import { useMemo } from 'react'
import type { Pokemon } from '../../types'
import { BIOME_PT, rateText, versionTag } from './labels'
import { Mon } from './Mon'
import { TypeChip } from './TypeChip'
import type { Wild } from './types'

export function WildSv({ wild, byId, onOpen }: { wild: Wild[]; byId: Map<number, Pokemon>; onOpen: (p: Pokemon) => void }) {
  const biomes = useMemo(() => {
    const groups = new Map<string, Wild[]>()
    for (const w of wild) groups.set(w.biome, [...(groups.get(w.biome) ?? []), w])
    for (const list of groups.values()) list.sort((a, b) => (b.rate.all ?? b.rate.base ?? 0) - (a.rate.all ?? a.rate.base ?? 0) || a.name.localeCompare(b.name))
    return [...groups.entries()]
  }, [wild])
  return (
    <section>
      <h3>Pokémon selvagens e chance de aparecer</h3>
      {!biomes.length && <p className="hint">Nenhum encontro selvagem listado.</p>}
      {biomes.map(([biome, list]) => (
        <details key={biome} open={biomes.length === 1}>
          <summary>{BIOME_PT[biome] ?? biome} ({list.length})</summary>
          <ul className="mon-list">
            {list.map((w, i) => (
              <Mon key={i} dex={w.dex} name={w.name} form={w.form} byId={byId} onOpen={onOpen}>
                <div className="chips-row">
                  {w.types.map((t) => <TypeChip key={t} type={t} />)}
                  <span className="rate">{rateText(w.rate)}</span>
                  <span className="lvl">Nv. {w.levels}</span>
                  {versionTag(w.scarlet, w.violet) && <span className="ver">{versionTag(w.scarlet, w.violet)}</span>}
                </div>
              </Mon>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}
