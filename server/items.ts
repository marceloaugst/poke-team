// Importa itens e onde achá-los (Scarlet/Violet e Legends Z-A) da Bulbapedia. Pode rodar de novo sem duplicar nada.
//   npm run db:items                  importa todos
//   npm run db:items -- --dry         só mostra o que seria gravado (não usa o banco)
//   npm run db:items -- --only="Leftovers,Rare Candy"
import { readFile } from 'node:fs/promises'
import { fetchItemIndex, fetchPages, pageUrl, parseItemAcquisition } from '../shared/bulbapedia.ts'
import { createPool } from './db.ts'

const dry = process.argv.includes('--dry')
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',').map((n) => n.trim().toLowerCase())
const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items'
const BATCH = 25

const spriteSlug = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const items = (await fetchItemIndex()).filter((i) => !only || only.includes(i.name.toLowerCase()))
console.log(`${items.length} itens na lista da Bulbapedia.`)

const pool = dry ? null : createPool(process.env)
if (pool) await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))

const skipped: string[] = []
let saved = 0
try {
  for (let start = 0; start < items.length; start += BATCH) {
    const batch = items.slice(start, start + BATCH)
    const pages = await fetchPages(batch.map((i) => i.title))
    for (const item of batch) {
      const wikitext = pages.get(item.title)
      const locations = wikitext ? parseItemAcquisition(wikitext) : {}
      if (!Object.keys(locations).length) { skipped.push(item.name); continue }
      if (dry) {
        console.log(`\n${item.name} (${item.pocket})`)
        for (const [game, text] of Object.entries(locations)) console.log(`[${game}] ${text}`)
      } else {
        const client = await pool!.connect()
        try {
          await client.query('BEGIN')
          await client.query(
            `INSERT INTO items (name, pocket, sprite_url, source_url) VALUES ($1, $2, $3, $4)
             ON CONFLICT (name) DO UPDATE SET pocket = EXCLUDED.pocket, sprite_url = EXCLUDED.sprite_url,
               source_url = EXCLUDED.source_url, updated_at = now()`,
            [item.name, item.pocket, `${SPRITES}/${spriteSlug(item.name)}.png`, pageUrl(item.title)],
          )
          await client.query('DELETE FROM item_locations WHERE item_name = $1', [item.name])
          for (const [game, text] of Object.entries(locations)) {
            await client.query('INSERT INTO item_locations (item_name, game_id, location) VALUES ($1, $2, $3)', [item.name, game, text])
          }
          await client.query('COMMIT')
        } catch (error) {
          await client.query('ROLLBACK').catch(() => {})
          throw error
        } finally {
          client.release()
        }
      }
      saved++
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  console.log(`\n${dry ? 'Encontrados' : 'Gravados'}: ${saved} itens.`)
  if (skipped.length) console.log(`Sem aquisição em SV/Z-A (${skipped.length}): ${skipped.join(', ')}`)
} finally {
  await pool?.end()
}
