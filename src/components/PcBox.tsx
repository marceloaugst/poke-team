import type { Build } from '../../shared/build'
import { spriteUrl } from '../api'
import { TEAM_SIZE } from '../games'
import { TypeIcon } from './TypeIcon'
import type { Pokemon } from '../types'

interface Props {
  /** capturados que não estão no time */
  stored: Pokemon[]
  /** o que o PC guardou de cada um */
  builds: Record<number, Build>
  teamSize: number
  onReturn: (pokemon: Pokemon) => void
  onOpen: (pokemon: Pokemon) => void
}

const titleOf = (slug: string) => slug.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')

export function PcBox({ stored, builds, teamSize, onReturn, onOpen }: Props) {
  const full = teamSize >= TEAM_SIZE
  return (
    <section className="pc-box">
      <h3>No PC ({stored.length})</h3>
      {stored.length === 0 && <p>Ninguém no PC neste jogo.</p>}
      <ul>
        {stored.map((p) => {
          const build = builds[p.id]
          const moves = build?.moves?.flatMap((m) => (m ? [titleOf(m)] : [])) ?? []
          return (
            <li key={p.id}>
              <button className="open" onClick={() => onOpen(p)} title="Ver ficha">
                <img src={spriteUrl(p.id)} alt="" />
                <strong>{p.name}</strong>
              </button>
              <span className="types">{p.types.map((t) => <TypeIcon key={t} type={t} />)}</span>
              {build ? (
                <>
                  <small>Nv. {build.level} · {build.nature}</small>
                  <small>Golpes: {moves.length ? moves.join(', ') : 'os ideais'}</small>
                  <small>Status: {build.stats ? 'os que você digitou' : 'calculados'}</small>
                </>
              ) : (
                <small>Sem dados guardados: você informa nível e natureza.</small>
              )}
              <button disabled={full} title={full ? 'Time cheio' : undefined} onClick={() => onReturn(p)}>
                {full ? 'Time cheio' : 'Voltar para o time'}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
