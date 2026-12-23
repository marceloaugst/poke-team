// Gera src/rivals.json: os times do rival em cada batalha (FireRed/LeafGreen, Scarlet/Violet e Z-A),
// uma versão para cada inicial do jogador. Não usa o banco.
//   npm run data:rivals
import { writeFile } from 'node:fs/promises'
import { cleanWikitext, fetchPages } from '../shared/bulbapedia.ts'
import { parsePartyMembers } from '../shared/bulbapedia-routes.ts'

/** inicial do rival (e evoluções) → inicial que o jogador escolheu */
const byFamily = (pairs: [number, number][]) => new Map(pairs.flatMap(([rival, player]) => [0, 1, 2].map((n) => [rival + n, player])))
const KANTO = byFamily([[1, 7], [4, 1], [7, 4]])
const PALDEA = byFamily([[906, 909], [909, 912], [912, 906]])
const LUMIOSE = [152, 158, 498]

const GAMES = [
  { key: 'frlg', page: 'Blue (game)/FireRed and LeafGreen', player: (dex: number[]) => KANTO.get(dex.find((d) => KANTO.has(d)) ?? 0) },
  { key: 'sv', page: 'Nemona', player: (dex: number[]) => PALDEA.get(dex.find((d) => PALDEA.has(d)) ?? 0) },
  // no Z-A o rival usa os dois que você não escolheu (e depois só um deles): vale o que não aparece
  { key: 'za', page: 'Urbain', player: (dex: number[]) => LUMIOSE.find((s) => !dex.some((d) => d >= s && d <= s + 2)) },
]

const pages = await fetchPages(GAMES.map((g) => g.page))
const output: Record<string, unknown[]> = {}

for (const game of GAMES) {
  const text = pages.get(game.page)
  if (!text) throw new Error(`Página não encontrada: ${game.page}`)
  const battles = new Map<string, unknown>()
  let heading = ''
  let block: string[] | null = null
  for (const line of text.split('\n')) {
    const title = /^(={2,})(.+?)\1\s*$/.exec(line)
    if (title) heading = cleanWikitext(title[2]).trim()
    if (line.trim() === '{{Party') block = []
    block?.push(line)
    if (!block || !line.startsWith('{{Party/end')) continue
    const party = block.join('\n')
    block = null
    if (/partner|tournament|club room/i.test(heading)) continue
    const team = parsePartyMembers(party).map((m) => ({ dex: m.dex, name: m.name, level: Number(m.level), types: m.types, ability: m.ability, moves: m.moves }))
    const player = game.player(team.map((m) => m.dex))
    if (!team.length || !player) continue
    const place = cleanWikitext(/\|\s*location\s*=([^\n]*)/.exec(party)?.[1] ?? '').trim()
    const top = Math.max(...team.map((m) => m.level))
    const key = `${heading}|${place}|${top}|${player}`
    if (!battles.has(key)) battles.set(key, { stage: heading, place, player, team })
  }
  if (!battles.size) throw new Error(`Nenhuma batalha em ${game.page}`)
  output[game.key] = [...battles.values()]
  console.log(game.key, battles.size, 'times')
}

await writeFile(new URL('../src/rivals.json', import.meta.url), JSON.stringify(output) + '\n')
