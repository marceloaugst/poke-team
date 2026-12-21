// Cria as tabelas e grava o catálogo da PokéAPI. Pode rodar de novo sem duplicar nada.
import { readFile } from 'node:fs/promises'
import { TYPE_NAMES, fetchPokemon } from '../shared/pokeapi.ts'
import { createPool } from './db.ts'

const GAME_NAMES = { sv: 'Scarlet', za: 'Legends Z-A' }
const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork'

const pool = createPool(process.env)
const client = await pool.connect()
try {
  const pokemon = await fetchPokemon()
  await client.query('BEGIN')
  await client.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))

  for (const [table, rows] of [['games', GAME_NAMES], ['types', TYPE_NAMES]] as const) {
    for (const [id, name] of Object.entries(rows)) {
      await client.query(
        `INSERT INTO ${table} (id, name) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
        [id, name],
      )
    }
  }

  for (const p of pokemon) {
    await client.query(
      `INSERT INTO pokemon (id, name, sprite_url) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, sprite_url = EXCLUDED.sprite_url, updated_at = now()`,
      [p.id, p.name, `${SPRITES}/${p.id}.png`],
    )
    for (const [index, type] of p.types.entries()) {
      await client.query(
        `INSERT INTO pokemon_types (pokemon_id, slot, type_id) VALUES ($1, $2, $3)
         ON CONFLICT (pokemon_id, slot) DO UPDATE SET type_id = EXCLUDED.type_id`,
        [p.id, index + 1, type],
      )
    }
    for (const game of p.games) {
      await client.query(
        'INSERT INTO pokemon_games (pokemon_id, game_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [p.id, game],
      )
    }
  }
  await client.query('COMMIT')

  for (const table of ['games', 'types', 'pokemon', 'pokemon_types', 'pokemon_games', 'team_members', 'favorites', 'pokemon_locations', 'users']) {
    const { rows } = await client.query(`SELECT count(*) FROM ${table}`)
    console.log(`${table}: ${rows[0].count}`)
  }
} catch (error) {
  await client.query('ROLLBACK').catch(() => {})
  throw error
} finally {
  client.release()
  await pool.end()
}
