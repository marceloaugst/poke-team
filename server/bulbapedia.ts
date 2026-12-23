// Importa "onde encontrar" da Bulbapedia para pokemon_wild_locations. Pode rodar de novo sem duplicar nada.
//   npm run db:bulbapedia                    importa todos
//   npm run db:bulbapedia -- --dry           só mostra o que seria gravado (não usa o banco)
//   npm run db:bulbapedia -- --only=Pikachu,Chikorita
import type { BaseGameId } from '../shared/pokeapi.ts'
import { readFile } from 'node:fs/promises'
import { fetchPokemon } from '../shared/pokeapi.ts'
import { fetchGameLocations, pageUrl, parseAvailability } from '../shared/bulbapedia.ts'
import { createPool } from './db.ts'

const dry = process.argv.includes('--dry')
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',').map((n) => n.trim().toLowerCase())

// nomes da PokéAPI que não batem com o título da página
const TITLES: Record<string, string> = {
  'Mr Mime': 'Mr. Mime',
  'Mime Jr': 'Mime Jr.',
  'Nidoran F': 'Nidoran♀',
  'Nidoran M': 'Nidoran♂',
  'Type Null': 'Type: Null',
  Farfetchd: "Farfetch'd",
  Sirfetchd: "Sirfetch'd",
  'Ho Oh': 'Ho-Oh',
  'Porygon Z': 'Porygon-Z',
  'Jangmo O': 'Jangmo-o',
  'Hakamo O': 'Hakamo-o',
  'Kommo O': 'Kommo-o',
  'Mr Rime': 'Mr. Rime',
  'Tapu Koko': 'Tapu Koko',
  Flabebe: 'Flabébé',
  'Wo Chien': 'Wo-Chien',
  'Chien Pao': 'Chien-Pao',
  'Ting Lu': 'Ting-Lu',
  'Chi Yu': 'Chi-Yu',
}

const pokemon = (await fetchPokemon()).filter((p) => !only || only.includes(p.name.toLowerCase()))
const pool = dry ? null : createPool(process.env)
if (pool) await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))

const missing: string[] = []
let saved = 0
let next = 0

async function worker() {
  while (next < pokemon.length) {
    const p = pokemon[next++]
    const title = `${TITLES[p.name] ?? p.name} (Pokémon)`
    try {
      const found = await fetchGameLocations(title)
      if (!found) { missing.push(p.name); continue }
      const locations = parseAvailability(found.wikitext)
      for (const game of p.games) {
        const text = locations[game as BaseGameId]
        if (!text) continue
        if (dry) console.log(`\n#${p.id} ${p.name} [${game}]\n${text}`)
        else {
          await pool!.query(
            `INSERT INTO pokemon_wild_locations (pokemon_id, game_id, location, source_url) VALUES ($1, $2, $3, $4)
             ON CONFLICT (pokemon_id, game_id) DO UPDATE SET location = EXCLUDED.location, source_url = EXCLUDED.source_url, updated_at = now()`,
            [p.id, game, text, pageUrl(found.title)],
          )
        }
        saved++
      }
    } catch (error) {
      console.error(`${p.name}: ${(error as Error).message}`)
      missing.push(p.name)
    }
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
}

try {
  await Promise.all([worker(), worker()])
  console.log(`\n${dry ? 'Encontrados' : 'Gravados'}: ${saved} locais em ${pokemon.length} pokémon.`)
  if (missing.length) console.log(`Sem página ou sem seção (${missing.length}): ${missing.join(', ')}`)
} finally {
  await pool?.end()
}
