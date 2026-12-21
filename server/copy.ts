// Copia times, favoritos e anotações do banco antigo (DB_*) para o novo (DATABASE_URL).
// Rode `npm run db:setup` antes, para o destino ter as tabelas e o catálogo.
import { createPool } from './db.ts'

if (!process.env.DATABASE_URL) throw new Error('Preencha DATABASE_URL no .env com o banco de destino')

const TABLES = ['team_members', 'favorites', 'pokemon_locations']
const source = createPool({ ...process.env, DATABASE_URL: undefined })
const target = createPool(process.env)
const client = await target.connect()
try {
  await client.query('BEGIN')
  for (const table of TABLES) {
    const existing = await client.query(`SELECT 1 FROM ${table} LIMIT 1`)
    if (existing.rowCount) throw new Error(`O destino já tem dados em ${table}; nada foi copiado`)
  }
  for (const table of TABLES) {
    const { rows } = await source.query(`SELECT * FROM ${table}`)
    for (const row of rows) {
      const columns = Object.keys(row)
      await client.query(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
        Object.values(row),
      )
    }
    console.log(`${table}: ${rows.length} copiados`)
  }
  await client.query('COMMIT')
} catch (error) {
  await client.query('ROLLBACK').catch(() => {})
  throw error
} finally {
  client.release()
  await Promise.all([source.end(), target.end()])
}
