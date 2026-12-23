import { useEffect, useState } from 'react'
import { TYPE_NAMES } from '../api'
import { loadMove, type Details, type Move } from '../details'
import type { RankedMove } from '../advice'
import type { GameId } from '../types'
import { TypeIcon } from './TypeIcon'

interface Props {
  /** golpes do jogo do time */
  moves: Details['moves'][GameId]
  /** golpes de dano por nível, do melhor para o pior */
  ranked: RankedMove[]
  level: number
  /** golpe escolhido em cada slot (slug); null = o ideal */
  chosen: (string | null)[]
  onChoose: (chosen: (string | null)[] | undefined) => void
  onLevel: (level: number) => void
}

const slugOf = (name: string) => name.toLowerCase().replace(/ /g, '-')
const titleOf = (slug: string) => slug.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')

/** Os quatro slots como no jogo, a próxima troca e a escolha manual de qualquer golpe. */
export function MoveSet({ moves, ranked, level, chosen, onChoose, onLevel }: Props) {
  const [picked, setPicked] = useState('')
  const [extra, setExtra] = useState<Record<string, Move>>({})

  const levelSlugs = new Set(moves.byLevel.map((m) => slugOf(m.name)))
  const available = new Set([...levelSlugs, ...moves.machine, ...moves.egg])
  // um golpe escolhido em outro jogo pode não existir neste
  const fixed = [0, 1, 2, 3].map((i) => (chosen[i] && available.has(chosen[i]) ? chosen[i] : null))
  const missing = fixed.filter((slug): slug is string => slug !== null && !levelSlugs.has(slug)).join()

  useEffect(() => {
    if (!missing) return
    Promise.all(missing.split(',').map(async (slug) => [slug, await loadMove(slug)] as const))
      .then((loaded) => setExtra((old) => ({ ...old, ...Object.fromEntries(loaded) })))
      .catch(() => {}) // sem a PokéAPI o slot mostra só o nome
  }, [missing])

  // os slots livres recebem os melhores que não foram escolhidos à mão
  const ideal = ranked.filter((m) => m.level <= level && !fixed.includes(slugOf(m.name)))
  let next = 0
  const slots = fixed.map((slug) => {
    if (!slug) {
      const move = ideal[next++]
      return move ? { move, slug: slugOf(move.name), custom: false } : null
    }
    const move = moves.byLevel.find((m) => slugOf(m.name) === slug) ?? extra[slug]
    return { move, slug, custom: true }
  })
  const auto = slots.filter((s) => s && !s.custom)
  const free = slots.some((s) => !s)
  const weakest = free ? undefined : auto.at(-1)
  const upgrade = free || weakest
    ? ranked
        .filter((m) => m.level > level && !fixed.includes(slugOf(m.name)) && m.score > (ranked.find((r) => r.name === weakest?.move?.name)?.score ?? 0))
        .sort((a, b) => a.level - b.level || b.score - a.score)[0]
    : undefined
  const best = ranked.find((m) => m.level <= level)

  // o que ele aprende no próximo nível com golpe novo, compensando ou não
  const nextLevel = Math.min(...moves.byLevel.filter((m) => m.level > level).map((m) => m.level))
  const coming = moves.byLevel.filter((m) => m.level === nextLevel && m.name !== upgrade?.name && !slots.some((slot) => slot?.move?.name === m.name))
  const floor = free ? 0 : Math.min(...slots.map((slot) => ranked.find((r) => r.name === slot?.move?.name)?.score ?? 0))
  const verdict = (name: string) => {
    const scored = ranked.find((r) => r.name === name)
    if (!scored) return 'é um golpe de status (sem dano): não compensa colocar no lugar de um golpe de ataque'
    return scored.score > floor ? 'também compensa colocar' : 'não compensa colocar: é mais fraco que os seus'
  }

  const nameOf = (i: number) => {
    const slot = slots[i]
    return slot ? slot.move?.name ?? titleOf(slot.slug) : 'vazio'
  }

  const place = (index: number) => {
    // o mesmo golpe não ocupa dois slots
    const result = fixed.map((slug) => (slug === picked ? null : slug))
    result[index] = picked
    onChoose(result)
    setPicked('')
  }

  const byLevel = [...new Map([...moves.byLevel].reverse().map((m) => [slugOf(m.name), m])).values()].reverse()

  return (
    <>
      <ul className="move-grid">
        {slots.map((slot, i) => (
          <li key={i} className={`type ${slot?.move?.type ?? ''}`}>
            <strong>{slot && slot.move?.name === best?.name && '★ '}{nameOf(i)}</strong>
            {slot?.move && (
              <span><TypeIcon type={slot.move.type} /> · Poder {slot.move.power ?? '—'} · Precisão {slot.move.accuracy ?? '—'}</span>
            )}
            {upgrade && slot && slot === weakest && (
              <span className="swap">⇄ Trocar por {upgrade.name} no nv. {upgrade.level}</span>
            )}
          </li>
        ))}
      </ul>
      {upgrade && (
        <p className="upgrade">
          No nível {upgrade.level} aprende <strong>{upgrade.name}</strong> <TypeIcon type={upgrade.type} /> (poder {upgrade.power})
          {weakest?.move ? <>, no lugar de <strong>{weakest.move.name}</strong></> : ', que ocupa uma vaga livre'}.{' '}
          <button onClick={() => onLevel(upgrade.level)}>Subir para o nível {upgrade.level}</button>
        </p>
      )}
      {coming.map((m) => (
        <p key={m.name} className="coming">
          No nível {m.level} vai aprender <strong>{m.name}</strong> <TypeIcon type={m.type} />
          {m.power ? ` (poder ${m.power})` : ''}, {verdict(m.name).startsWith('também') ? 'e' : 'mas'} {verdict(m.name)}.
        </p>
      ))}
      <p>
        <select value="" aria-label="Adicionar golpe" onChange={(e) => setPicked(e.target.value)}>
          <option value="" disabled>Adicionar um golpe…</option>
          <optgroup label="Por nível">
            {byLevel.map((m) => (
              <option key={m.name} value={slugOf(m.name)}>{m.name} ({m.level === 0 ? 'evolução' : `nv. ${m.level}`})</option>
            ))}
          </optgroup>
          {([['TM', moves.machine], ['Ovo', moves.egg]] as const).map(([label, slugs]) => slugs.length > 0 && (
            <optgroup key={label} label={label}>
              {slugs.map((slug) => <option key={slug} value={slug}>{titleOf(slug)}</option>)}
            </optgroup>
          ))}
        </select>{' '}
        {fixed.some(Boolean) && <button onClick={() => onChoose(undefined)}>Usar os golpes ideais</button>}
      </p>

      {picked && (
        <dialog
          className="slot-dialog"
          ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal() }}
          onClose={() => setPicked('')}
        >
          <h3>Onde colocar {titleOf(picked)}?</h3>
          <div className="slot-choices">
            {slots.map((_, i) => (
              <button key={i} onClick={() => place(i)}>Slot {i + 1}<small>{nameOf(i)}</small></button>
            ))}
          </div>
          <button onClick={() => setPicked('')}>Cancelar</button>
        </dialog>
      )}
    </>
  )
}
