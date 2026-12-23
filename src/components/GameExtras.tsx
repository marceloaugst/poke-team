// Blocos extras da ficha: efetividade dos tipos e Mega Evoluções (só Legends Z-A).
import { useEffect, useState } from 'react'
import { TYPE_NAMES, spriteUrl } from '../api'
import { STATS, loadEffectiveness, loadMegas, type Mega } from '../details'
import type { Pokemon } from '../types'
import { TypeIcon } from './TypeIcon'

const Types = ({ types }: { types: string[] }) => (
  <span className="types">
    {types.map((t) => <TypeIcon key={t} type={t} />)}
  </span>
)

/** \`base\` são os atributos da forma normal, para mostrar quanto a mega muda. */
export function Megas({ pokemon, base }: { pokemon: Pokemon; base?: Record<string, number> }) {
  const [megas, setMegas] = useState<Mega[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    loadMegas(pokemon.id).then(setMegas).catch((e: Error) => setError(e.message))
  }, [pokemon.id])

  if (error) return <p className="notice">{error}</p>
  if (!megas.length) return null
  return (
    <div className="extra">
      <h4>Mega Evoluções</h4>
      <div className="megas">
        {megas.map((m) => (
          <div key={m.id} className="mega">
            <img src={spriteUrl(m.id)} alt="" loading="lazy"
              onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = spriteUrl(pokemon.id) }} />
            <strong>{m.name}</strong>
            <Types types={m.types} />
            <dl>
              {STATS.map(([key, name]) => {
                const diff = base ? m.base[key] - base[key] : 0
                return (
                  <div key={key}>
                    <dt>{name}</dt>
                    <dd>{m.base[key]} {diff !== 0 && <small className={diff > 0 ? 'up' : 'down'}>{diff > 0 ? '+' : '−'}{Math.abs(diff)}</small>}</dd>
                  </div>
                )
              })}
            </dl>
          </div>
        ))}
      </div>
    </div>
  )
}

const MULTIPLIER: Record<number, string> = { 4: '4', 2: '2', 0.5: '½', 0.25: '¼', 0: '0' } // neutro fica em branco

/** Quanto cada tipo de golpe causa neste pokémon. */
export function Effectiveness({ pokemon }: { pokemon: Pokemon }) {
  const [damage, setDamage] = useState<Record<string, number> | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    loadEffectiveness(pokemon.types).then(setDamage).catch((e: Error) => setError(e.message))
  }, [pokemon])

  return (
    <div className="extra">
      <h4>Efetividade contra {pokemon.name}</h4>
      {error && <p className="notice">{error}</p>}
      {!error && !damage && <p className="hint">Carregando…</p>}
      {damage && (
        <ul className="type-chart">
          {Object.entries(TYPE_NAMES).map(([type, name]) => (
            <li key={type} title={`${name}: ${damage[type]}×`} aria-label={`${name}: ${damage[type]}×`}>
              <TypeIcon type={type} />
              <span className={`mult x${String(damage[type]).replace('.', '')}`}>{MULTIPLIER[damage[type]]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
