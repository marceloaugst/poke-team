import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type pg from 'pg'

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>
const SESSION_DAYS = 30
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`
}

async function matches(password: string, stored: string) {
  const [salt, hash] = stored.split(':')
  const expected = Buffer.from(hash, 'hex')
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'hex'), expected.length), expected)
}

/** Cria o usuário ou troca a senha. O primeiro usuário herda os dados salvos antes de existir login. */
export async function saveUser(pool: pg.Pool, username: string, password: string) {
  const { rows } = await pool.query(
    `INSERT INTO users (username, password_hash) VALUES ($1, $2)
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash, failed_attempts = 0, locked_until = NULL
     RETURNING id`,
    [username.trim().toLowerCase(), await hashPassword(password)],
  )
  const id: number = rows[0].id
  await pool.query('DELETE FROM sessions WHERE user_id = $1', [id])
  if ((await pool.query('SELECT count(*)::int AS total FROM users')).rows[0].total === 1) {
    for (const table of ['team_members', 'favorites', 'pokemon_locations']) {
      await pool.query(`UPDATE ${table} SET user_id = $1 WHERE user_id IS NULL`, [id])
    }
  }
}

/** Devolve o token da nova sessão, ou null se usuário/senha não conferem ou a conta está bloqueada. */
export async function login(pool: pg.Pool, username: string, password: string) {
  const { rows } = await pool.query(
    'SELECT id, password_hash, locked_until > now() AS locked FROM users WHERE username = $1',
    [username.trim().toLowerCase()],
  )
  const user = rows[0]
  if (!user) {
    await hashPassword(password) // gasta o mesmo tempo de um usuário que existe
    return null
  }
  if (user.locked) return null
  if (!(await matches(password, user.password_hash))) {
    // 5 erros seguidos bloqueiam a conta por 5 minutos
    await pool.query(
      `UPDATE users SET
         locked_until = CASE WHEN failed_attempts >= 4 THEN now() + interval '5 minutes' END,
         failed_attempts = CASE WHEN failed_attempts >= 4 THEN 0 ELSE failed_attempts + 1 END
       WHERE id = $1`,
      [user.id],
    )
    return null
  }
  const token = randomBytes(32).toString('hex')
  await pool.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [user.id])
  await pool.query('DELETE FROM sessions WHERE expires_at < now()')
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`,
    [sha256(token), user.id, SESSION_DAYS],
  )
  return token
}

const tokenFrom = (request: Request) =>
  /(?:^|;\s*)session=([a-f0-9]{64})/.exec(request.headers.get('cookie') ?? '')?.[1]

export async function currentUser(pool: pg.Pool, request: Request) {
  const token = tokenFrom(request)
  if (!token) return null
  const { rows } = await pool.query(
    `SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  )
  return (rows[0] as { id: number; username: string } | undefined) ?? null
}

export async function logout(pool: pg.Pool, request: Request) {
  const token = tokenFrom(request)
  if (token) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)])
}

export const sessionCookie = (token: string, secure: boolean) =>
  `session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? SESSION_DAYS * 86400 : 0}${secure ? '; Secure' : ''}`
