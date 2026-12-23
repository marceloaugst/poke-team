import { useEffect, useState } from 'react'
import { TYPE_NAMES, spriteUrl } from '../api'
import { dbFetch } from '../dbFetch'
import { loadBase, loadEffectiveness, loadEvolutions, type Evolution } from '../details'
import { GAMES, TEAM_SIZE, isBase } from '../games'
import { NO_PROGRESS, gymSteps, reachable, storyOrder, type Progress } from '../progress'
import { allStarterLines } from '../starters'
import type { Mark } from '../useMarks'
import type { ImportedGame } from '../useImports'
import type { GameId, Pokemon } from '../types'
import { TypeIcon } from './TypeIcon'

interface Place { name: string; wild: { dex: number; levels: string; biome?: string; rate?: { all?: number }; floors?: string }[] }
interface Suggestion { pokemon: Pokemon; reasons: string[]; where: string[]; /** tipos em que os golpes do próprio tipo são super efetivos */ strong?: string[] }
interface Swap { pokemon: Pokemon; out: Pokemon | null; reasons: string[] }
/** um ponto que falta; com `picks`, abre o modal de quem capturar por perto */
interface Gap { text: string; title?: string; picks?: Suggestion[] }
interface Analysis { missing: Gap[]; suggestions: Suggestion[]; swaps: Swap[] }
type MarkList = Record<number, Mark>

const TYPES = Object.keys(TYPE_NAMES) as (keyof typeof TYPE_NAMES)[]
const names = (types: string[]) => types.map((t) => TYPE_NAMES[t as keyof typeof TYPE_NAMES]).join(', ')

/** quem vem depois deste pokémon na linha evolutiva */
async function evolutionsOf(id: number): Promise<number[]> {
  const ids = (node: Evolution): number[] => [node.id, ...node.next.flatMap(ids)]
  const find = (node: Evolution): Evolution | undefined =>
    node.id === id ? node : node.next.map(find).find(Boolean)
  const stage = find(await loadEvolutions(id))
  return stage ? stage.next.flatMap(ids) : []
}

function CaughtIcon() {
  return (
    <svg className="check" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m4 13 5 5L20 6" />
    </svg>
  )
}

/** vara e Surf só depois das insígnias que os liberam (Kanto e Hoenn) */
function canCatch(biome: string | undefined, badges: number) {
  if (biome === 'Surfando' || biome === 'Super vara') return badges >= 4
  if (biome === 'Vara boa') return badges >= 3
  if (biome === 'Vara velha') return badges >= 2
  return true
}

async function analyze(game: GameId, team: Pokemon[], places: Place[], byId: Map<number, Pokemon>, progress: Progress, imported: ImportedGame[], marks: MarkList): Promise<Analysis> {
  const gyms = gymSteps(game, imported)
  const next = gyms.find((g) => !progress.badges.includes(g.order))
  // para cada tipo atacante, o dano que cada membro recebe
  const charts = await Promise.all(team.map((p) => loadEffectiveness(p.types)))
  const defense = Object.fromEntries(await Promise.all(TYPES.map(async (t) => [t, await loadEffectiveness([t])] as const)))
  const beats = (attacker: string[], target: string) => attacker.some((t) => defense[target][t] > 1)

  const weak = TYPES.filter((t) => charts.filter((c) => c[t] > 1).length >= 2 && !charts.some((c) => c[t] < 1))
  const uncovered = TYPES.filter((t) => !team.some((p) => beats(p.types, t)))

  const missing: Gap[] = []
  if (team.length < TEAM_SIZE) missing.push({ text: `Faltam ${TEAM_SIZE - team.length} pokémon para completar o time.` })
  if (next?.type) {
    const counter = team.filter((p) => beats(p.types, next.type))
    missing.push({
      text: counter.length
        ? `Contra ${next.leader} (${names([next.type])}): ${counter.map((p) => p.name).join(', ')} leva vantagem.`
        : `Ninguém tem vantagem contra ${next.leader} (${names([next.type])}).`,
      title: `Vantagem contra ${next.leader}`,
    })
  }
  if (weak.length) missing.push({ text: `Time fraco contra: ${names(weak)}.`, title: `Ajudam contra ${names(weak)}` })
  if (team.length && uncovered.length) missing.push({ text: `Sem golpe do próprio tipo que seja super efetivo contra: ${names(uncovered)}.` })

  // onde cada pokémon aparece, só nos lugares que já dá para alcançar
  const order = storyOrder(game)
  const reach = order && reachable(order, progress, gyms)
  const cap = next ? next.level + 3 : 100
  const distance = (name: string) => (reach ? Math.abs(reach.places.indexOf(name) - reach.here) : 0)
  const found = new Map<number, { text: string; distance: number }[]>()
  for (const place of places) {
    if (reach && !reach.places.includes(place.name)) continue
    for (const w of place.wild) {
      const level = Number.parseInt(w.levels, 10)
      if (!reach && level > cap) continue
      if (reach && !canCatch(w.biome, progress.badges.length)) continue
      const extra = [w.biome?.toLowerCase(), `Nv. ${w.levels}`, w.floors ?? (w.rate?.all === undefined ? '' : `${w.rate.all}%`)].filter(Boolean).join(', ')
      const list = found.get(w.dex) ?? []
      const text = `${place.name} (${extra})`
      if (!list.some((l) => l.text === text)) list.push({ text, distance: distance(place.name) })
      found.set(w.dex, list)
    }
  }

  // quem já está no time e os iniciais (com as evoluções) não são sugeridos
  // os capturados ficam na lista de trocas, não nesta
  const caught = Object.keys(marks).map(Number).filter((id) => marks[id] === 'caught')
  const starters = allStarterLines(game)
  const own = new Set([...team.map((p) => p.id), ...starters, ...caught])
  const scored = [...found.keys()].flatMap((id) => {
    const pokemon = byId.get(id)
    if (!pokemon || own.has(id)) return []
    const reasons: string[] = []
    let score = 0
    if (next?.type && beats(pokemon.types, next.type)) { score += 6; reasons.push(`vantagem contra ${next.leader}`) }
    const covers = uncovered.filter((t) => beats(pokemon.types, t))
    if (covers.length) { score += covers.length; reasons.push(`bate forte em ${names(covers)}`) }
    return [{ pokemon, reasons, score, where: found.get(id)! }]
  })
  const chart = new Map(await Promise.all(scored.map(async (s) => [s.pokemon.id, await loadEffectiveness(s.pokemon.types)] as const)))
  for (const s of scored) {
    const resists = weak.filter((t) => chart.get(s.pokemon.id)![t] < 1)
    if (resists.length) { s.score += resists.length * 2; s.reasons.push(`resiste a ${names(resists)}`) }
  }
  // quem dá para capturar por perto, para cada ponto clicável (os mais próximos primeiro)
  const nearby = (reasonsFor: (p: Pokemon) => string[]): Suggestion[] => scored
    .map((s) => ({ pokemon: s.pokemon, reasons: reasonsFor(s.pokemon), where: [...s.where].sort((a, b) => a.distance - b.distance) }))
    .filter((s) => s.reasons.length > 0)
    .sort((a, b) => a.where[0].distance - b.where[0].distance || b.reasons.length - a.reasons.length)
    .slice(0, 8)
    .map((s) => ({ ...s, where: s.where.slice(0, 3).map((w) => w.text), strong: TYPES.filter((t) => beats(s.pokemon.types, t)),
    }))
  for (const gap of missing) {
    if (!gap.title) continue
    gap.picks = gap.title.startsWith('Vantagem')
      ? nearby((p) => (beats(p.types, next!.type) ? [`bate forte em ${names([next!.type])}`] : []))
      : nearby((p) => {
          const resists = weak.filter((t) => chart.get(p.id)![t] < 1)
          const hits = weak.filter((t) => beats(p.types, t))
          return [
            ...(resists.length ? [`resiste a ${names(resists)}`] : []),
            ...(hits.length ? [`bate forte em ${names(hits)}`] : []),
          ]
        })
  }

  // desempate pela força: só entre os melhores, para não buscar a PokéAPI de todos
  const finalists = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, 15)
  const ranked = await Promise.all(finalists.map(async (s) => {
    const base = await loadBase(s.pokemon.id)
    return { ...s, score: s.score + Object.values(base).reduce((a, b) => a + b, 0) / 100 }
  }))

  // entre os capturados: quem entra numa vaga ou no lugar de quem
  // quem eu já tenho evoluído (no time ou capturado) fica de fora
  const have = new Set([...team.map((p) => p.id), ...caught])
  const candidates = caught.flatMap((id) => byId.get(id) ?? []).filter((p) => !team.some((m) => m.id === p.id))
  const outgrown = await Promise.all(candidates.map(async (p) =>
    (await evolutionsOf(p.id).catch(() => [])).some((id) => have.has(id))))
  const spare = candidates.filter((_, i) => !outgrown[i])
  const everyone = [...team, ...spare]
  const info = new Map(await Promise.all(everyone.map(async (p) => {
    const [chart, base] = await Promise.all([loadEffectiveness(p.types), loadBase(p.id)])
    return [p.id, { chart, power: Object.values(base).reduce((a, b) => a + b, 0) }] as const
  })))
  const evaluate = (members: Pokemon[]) => {
    const charts = members.map((p) => info.get(p.id)!.chart)
    const covered = TYPES.filter((t) => members.some((p) => beats(p.types, t)))
    const exposed = TYPES.filter((t) => charts.filter((c) => c[t] > 1).length >= 2 && !charts.some((c) => c[t] < 1))
    const counter = Boolean(next?.type && members.some((p) => beats(p.types, next.type)))
    const strength = members.reduce((sum, p) => sum + info.get(p.id)!.power, 0) / 200
    return { covered, exposed, counter, score: covered.length + (counter ? 6 : 0) - exposed.length * 2 + strength }
  }
  const now = evaluate(team)
  const swaps = spare.flatMap((pokemon) => {
    // o inicial não é trocado
    const outs: (Pokemon | null)[] = team.length < TEAM_SIZE ? [null] : team.filter((m) => !starters.has(m.id))
    const options = outs.map((out) => ({ out, ...evaluate([...team.filter((m) => m !== out), pokemon]) }))
    const best = options.sort((a, b) => b.score - a.score)[0]
    if (!best || (best.out && best.score <= now.score + 0.5)) return []
    const reasons: string[] = []
    if (best.counter && !now.counter) reasons.push(`dá vantagem contra ${next!.leader}`)
    const gained = best.covered.filter((t) => !now.covered.includes(t))
    if (gained.length) reasons.push(`passa a bater forte em ${names(gained)}`)
    const fixed = now.exposed.filter((t) => !best.exposed.includes(t))
    if (fixed.length) reasons.push(`cobre a fraqueza a ${names(fixed)}`)
    if (best.out && info.get(pokemon.id)!.power > info.get(best.out.id)!.power) reasons.push('tem status base maiores')
    return [{ pokemon, out: best.out, reasons, score: best.score }]
  }).sort((a, b) => b.score - a.score).slice(0, 4)

  return {
    swaps,
    missing,
    suggestions: ranked.sort((a, b) => b.score - a.score).slice(0, 6).map(({ pokemon, reasons, where }) => ({
      pokemon, reasons, where: where.sort((a, b) => a.distance - b.distance).slice(0, 3).map((w) => w.text),
      strong: TYPES.filter((t) => beats(pokemon.types, t)),
    })),
  }
}

interface Props {
  game: GameId
  team: number[]
  byId: Map<number, Pokemon>
  imported: ImportedGame[]
  progress: Progress | undefined
  onOpen: (p: Pokemon) => void
  marks: MarkList | undefined
  onCapture: (pokemon: Pokemon) => void
}

export function TeamAdvice({ game, team, byId, imported, progress = NO_PROGRESS, onOpen, marks, onCapture }: Props) {
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [error, setError] = useState('')
  const key = JSON.stringify([team, progress, marks])

  useEffect(() => {
    dbFetch(`/api/routes?game=${game}&wild`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body) => setPlaces(body.places))
      .catch(() => setError('Não foi possível ler as rotas.'))
  }, [game])

  useEffect(() => {
    if (!places) return
    let current = true
    analyze(game, team.flatMap((id) => byId.get(id) ?? []), places, byId, progress, imported, marks ?? {})
      .then((result) => { if (current) { setAnalysis(result); setError('') } })
      .catch(() => current && setError('Não foi possível analisar o time.'))
    return () => { current = false }
  }, [places, key, byId, imported])

  if (error) return <p className="notice" role="alert">{error}</p>
  if (!analysis) return <p className="notice">Analisando o time…</p>

  return (
    <details className="team-advice">
      <summary>O que está faltando</summary>
      {analysis.missing.length ? <ul className="missing">{analysis.missing.map((m) => (
        <li key={m.text}>
          {m.picks ? (
            <details className="gap">
              <summary>{m.text}</summary>
              {m.picks.length === 0 && <p>Nenhum pokémon nos lugares que você já alcança. Avance a cidade no Perfil para ver mais.</p>}
              <ul className="suggestions">
                {m.picks.map((s) => (
                  <li key={s.pokemon.id}>
                    <button className="open" onClick={() => onOpen(s.pokemon)} title="Ver ficha">
                      <img src={spriteUrl(s.pokemon.id)} alt="" />
                    </button>
                    <div>
                      <strong>{s.pokemon.name}</strong>
                      {s.pokemon.types.map((t) => <TypeIcon key={t} type={t} />)}
                      <button className="capture" onClick={() => onCapture(s.pokemon)}>
                        <CaughtIcon /> Capturei
                      </button>
                      <p>Encontrado em: {s.where.join(' · ')}</p>
                      <p className="strong-against">
                        Efetivo contra: {s.strong?.length ? s.strong.map((t) => <TypeIcon key={t} type={t} />) : 'nenhum tipo'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          ) : m.text}
        </li>
      ))}</ul> : <p>O time está bem coberto.</p>}

      <details>
        <summary>Dos seus capturados: {team.length < TEAM_SIZE ? 'quem colocar no time' : 'quem substituir'}</summary>
        {analysis.swaps.length === 0 && <p>Nada a mudar com os capturados. Marque “Capturei” na Pokédex para receber sugestões.</p>}
        <ul className="suggestions">
          {analysis.swaps.map((s) => (
            <li key={s.pokemon.id}>
              <button className="open" onClick={() => onOpen(s.pokemon)} title="Ver ficha">
                <img src={spriteUrl(s.pokemon.id)} alt="" />
              </button>
              <div>
                <strong>{s.pokemon.name}</strong>
                {s.pokemon.types.map((t) => <TypeIcon key={t} type={t} />)}
                <span className="caught-badge" role="img" aria-label="Capturado" title="Capturado"><CaughtIcon /></span>
                <p>{s.out ? <>Coloque no lugar de <strong>{s.out.name}</strong></> : 'Coloque na vaga livre'}{s.reasons.length > 0 && `: ${s.reasons.join('; ')}`}.</p>
              </div>
            </li>
          ))}
        </ul>
      </details>

      <details>
        <summary>Sugestões de pokémon{progress.city && ` perto de ${progress.city}`}</summary>
        {!progress.city && <p className="hint">Escolha a sua cidade e marque as insígnias na aba Perfil para sugestões melhores.</p>}
        {!storyOrder(game) && <p className="hint">Em {GAMES[game].name}, os lugares são filtrados pelo nível do próximo {isBase(game) && game === 'za' ? 'desafio' : 'líder'}, não pela cidade.</p>}
        {analysis.suggestions.length === 0 && <p>Nenhuma sugestão nos lugares que você já alcança.</p>}
        <ul className="suggestions">
          {analysis.suggestions.map((s) => (
            <li key={s.pokemon.id}>
              <button className="open" onClick={() => onOpen(s.pokemon)} title="Ver ficha">
                <img src={spriteUrl(s.pokemon.id)} alt="" />
              </button>
              <div>
                <strong>{s.pokemon.name}</strong>
                {s.pokemon.types.map((t) => (
                  <TypeIcon key={t} type={t} />
                ))}
                {marks?.[s.pokemon.id] === 'seen' && <span className="seen-tag">Já visto</span>}
                <button className="capture" onClick={() => onCapture(s.pokemon)} title={team.length < TEAM_SIZE ? 'Marcar como capturado e colocar no time' : 'Marcar como capturado (time cheio)'}>
                  <CaughtIcon /> Capturei
                </button>
                <p>Encontrado em: {s.where.join(' · ')}</p>
                <p className="strong-against">
                  Efetivo contra: {s.strong?.length ? s.strong.map((t) => <TypeIcon key={t} type={t} />) : 'nenhum tipo'}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </details>
    </details>
  )
}
