// Gera src/gyms.json: ginásios de Scarlet/Violet (treinadores do teste, líder e revanche) e, como
// Legends: Z-A não tem ginásios, os chefes das batalhas de promoção do Z-A Royale. Não usa o banco.
//   npm run data:gyms
import { writeFile } from 'node:fs/promises'
import { cleanWikitext, fetchPages, splitParams } from '../shared/bulbapedia.ts'
import { parseOpponent, parsePartyMembers, parseRoyaleRanks } from '../shared/bulbapedia-routes.ts'

const GYMS = [
  ['cortondo', 'Cortondo', 'Katy', 'Bug'],
  ['artazon', 'Artazon', 'Brassius', 'Grass'],
  ['levincia', 'Levincia', 'Iono', 'Electric'],
  ['cascarrafa', 'Cascarrafa', 'Kofu', 'Water'],
  ['medali', 'Medali', 'Larry', 'Normal'],
  ['montenevera', 'Montenevera', 'Ryme', 'Ghost'],
  ['alfornada', 'Alfornada', 'Tulip', 'Psychic'],
  ['glaseado', 'Glaseado', 'Grusha', 'Ice'],
]

/** trecho depois do título até o próximo título do mesmo nível ou acima */
function after(text: string, heading: RegExp, stop: RegExp) {
  const match = heading.exec(text)
  if (!match) return ''
  const rest = text.slice(match.index + match[0].length)
  const next = rest.search(stop)
  return next < 0 ? rest : rest.slice(0, next)
}

/** linhas {{Trainerentry|imagem|game=9|classe|nome|prêmio|quantos|dex|espécie|sexo|nível|item…}} */
function testTrainers(text: string) {
  return text.split('\n').filter((line) => line.startsWith('{{Trainerentry')).map((line) => {
    const params = splitParams(line.trim().slice(2, -2)).slice(1).filter((p) => !/^\w+=/.test(p))
    const [, className, name, , count, ...rest] = params
    const team = Array.from({ length: Number(count) }, (_, i) => {
      const [dex, species, , level] = rest.slice(i * 5, i * 5 + 5)
      return { dex: Number.parseInt(dex, 10), name: species, level: Number(level) }
    })
    return { name: cleanWikitext(name), className, team }
  })
}

const pages = await fetchPages(GYMS.map(([, town]) => `${town} Gym`))
const sv = GYMS.map(([id, town, leader, type], index) => {
  const text = pages.get(`${town} Gym`) ?? ''
  const test = after(text, /^===\s*Gym Test\s*===\s*$/m, /^===[^=]/m)
  const trainers = testTrainers(test)
  // Artazon: não há treinadores, mas algumas Sunflora batalham no teste
  const sunflora = parsePartyMembers(test)
  if (sunflora.length) {
    trainers.push({ name: 'Sunflora escondida', className: 'Teste do ginásio', team: [{ ...sunflora[0], level: 14 }] })
  }
  const team = parsePartyMembers(after(text, /^===\s*Gym battle\s*===\s*$/m, /^===?[^=]/m))
  const rematch = parsePartyMembers(after(text, /^===\s*\[\[Rematch\]\]\s*===\s*$/m, /^===?[^=]/m))
  if (!team.length) throw new Error(`sem time: ${town} Gym`)
  console.log(`${town.padEnd(12)} treinadores=${trainers.length} líder=${team.length} revanche=${rematch.length}`)
  return { id, order: index + 1, town, leader, type, trainers, team, rematch }
})

const ranks = parseRoyaleRanks((await fetchPages(['Z-A Royale'])).get('Z-A Royale') ?? '').filter((r) => r.rank !== 'A' && r.names[0])
const bosses = await fetchPages(ranks.map((r) => r.names[0]))
const za = ranks.map((r) => {
  const name = r.names[0]
  const fight = parseOpponent(bosses.get(name) ?? '', r.reward)
  if (!fight) throw new Error(`sem time: ${name}`)
  console.log(`rank ${r.rank.padEnd(4)} ${name.padEnd(9)} time=${fight.team.length}`)
  return { id: name.toLowerCase(), rank: r.rank, leader: name, location: fight.location, team: fight.team }
})

await writeFile(new URL('../src/gyms.json', import.meta.url), JSON.stringify({ sv, za }, null, 1) + '\n')
