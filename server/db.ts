import pg from 'pg'

/** Usa DATABASE_URL (banco na nuvem) quando existir; senão, as variáveis DB_*. */
export function createPool(env: Record<string, string | undefined>) {
  const connection = env.DATABASE_URL
    ? { connectionString: env.DATABASE_URL }
    : {
        host: env.DB_HOST,
        port: Number(env.DB_PORT ?? 5432),
        database: env.DB_DATABASE,
        user: env.DB_USERNAME,
        password: env.DB_PASSWORD,
      }
  const pool = new pg.Pool({ ...connection, max: 3, connectionTimeoutMillis: 10_000 })
  // conexão ociosa derrubada pela rede não pode encerrar o servidor
  pool.on('error', (error) => console.error('Conexão com o banco caiu:', error.message))
  return pool
}
