import { useMemo, useState } from 'react'
import type { Pokemon } from '../../types'
import { BIOME_PT, rateText, versionTag } from './labels'
import { Mon } from './Mon'
import { TypeChip } from './TypeChip'
import type { Wild } from './types'

// ordem das abas; métodos fora daqui vêm depois, na ordem em que aparecem
const ORDER = ['Andando', 'Super vara', 'Surfando', 'Vara boa', 'Vara velha', 'Presente']
const rank = (biome: string) => (ORDER.indexOf(biome) + 1) || ORDER.length + 1

export function WildSv({ wild, byId, onOpen }: { wild: Wild[]; byId: Map<number, Pokemon>; onOpen: (p: Pokemon) => void }) {
  const biomes = useMemo(() => {
    const groups = new Map<string, Wild[]>()
    for (const w of wild) groups.set(w.biome, [...(groups.get(w.biome) ?? []), w])
    for (const list of groups.values()) list.sort((a, b) => (b.rate.all ?? b.rate.base ?? 0) - (a.rate.all ?? a.rate.base ?? 0) || a.name.localeCompare(b.name))
    return [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0]))
  }, [wild])
  const [tab, setTab] = useState('')
  // ao trocar de rota a aba escolhida pode não existir: vale a primeira
  const [biome, list] = biomes.find(([name]) => name === tab) ?? biomes[0] ?? ['', []]
  return (
    <section>
      <h3>Pokémon selvagens e chance de aparecer</h3>
      {!biomes.length && <p className="hint">Nenhum encontro selvagem listado.</p>}
      {biomes.length > 0 && (
        <>
          <div className="wild-tabs" role="tablist" aria-label="Como encontrar">
            {biomes.map(([name, group]) => (
              <button key={name} role="tab" aria-selected={name === biome} className={name === biome ? 'active' : ''} onClick={() => setTab(name)}>
                {BIOME_PT[name] ?? name} <small>{group.length}</small>
              </button>
            ))}
          </div>
          <ul className="mon-list" role="tabpanel">
            {list.map((w, i) => (
              <Mon key={`${biome}-${i}`} dex={w.dex} name={w.name} form={w.form} byId={byId} onOpen={onOpen}>
                <div className="chips-row">
                  {w.types.map((t) => <TypeChip key={t} type={t} />)}
                  {rateText(w.rate) && <span className="rate">{rateText(w.rate)}</span>}
                  <span className="lvl">Nv. {w.levels}</span>
                  {versionTag(w.scarlet, w.violet) && <span className="ver">{versionTag(w.scarlet, w.violet)}</span>}
                </div>
              </Mon>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
