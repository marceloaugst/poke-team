// Rotas do banco. Recebem um Request e devolvem um Response: servem tanto na Vercel (pasta api/)
// quanto no servidor local do Vite (vite.config.ts).
import type pg from 'pg'
import { currentUser, login, logout, sessionCookie } from './auth.ts'
import { createPool } from './db.ts'
import { DEFAULT_BUILD, NATURE_NAMES, type Build } from '../shared/build.ts'

interface Collection {
  teams: { sv: number[]; za: number[] }
  builds: { sv: Record<number, Build>; za: Record<number, Build> }
  favorites: number[]
}

const isIdList = (value: unknown, max: number): value is number[] =>
  Array.isArray(value) &&
  value.length <= max &&
  value.every((id) => Number.isInteger(id) && id > 0) &&
  new Set(value).size === value.length

async function readCollection(pool: pg.Pool, userId: number): Promise<Collection> {
  const [team, favorites] = await Promise.all([
    pool.query('SELECT game_id, pokemon_id, level, nature FROM team_members WHERE user_id = $1 ORDER BY game_id, slot', [userId]),
    pool.query('SELECT pokemon_id FROM favorites WHERE user_id = $1 ORDER BY created_at, pokemon_id', [userId]),
  ])
  const collection: Collection = { teams: { sv: [], za: [] }, builds: { sv: {}, za: {} }, favorites: [] }
  for (const row of team.rows) {
    const game = row.game_id as 'sv' | 'za'
    collection.teams[game].push(row.pokemon_id)
    collection.builds[game][row.pokemon_id] = { level: row.level, nature: row.nature }
  }
  collection.favorites = favorites.rows.map((row) => row.pokemon_id)
  return collection
}

async function saveCollection(pool: pg.Pool, userId: number, { teams, builds, favorites }: Collection) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('LOCK TABLE team_members, favorites IN EXCLUSIVE MODE')
    const previous = await client.query('DELETE FROM team_members WHERE user_id = $1 RETURNING game_id, pokemon_id, added_at', [userId])
    const addedAt = new Map(previous.rows.map((r) => [`${r.game_id}:${r.pokemon_id}`, r.added_at]))
    for (const game of ['sv', 'za'] as const) {
      for (const [index, id] of teams[game].entries()) {
        const { level, nature } = builds?.[game]?.[id] ?? DEFAULT_BUILD
        await client.query(
          `INSERT INTO team_members (game_id, slot, pokemon_id, level, nature, added_at, user_id)
           VALUES ($1, $2, $3, $4, $5, COALESCE($6, now()), $7)`,
          [game, index + 1, id, level, nature, addedAt.get(`${game}:${id}`) ?? null, userId],
        )
      }
    }
    // mantém a data de quem já era favorito
    await client.query('DELETE FROM favorites WHERE user_id = $2 AND pokemon_id <> ALL($1::int[])', [favorites, userId])
    await client.query(
      'INSERT INTO favorites (pokemon_id, user_id) SELECT unnest($1::int[]), $2::int ON CONFLICT DO NOTHING',
      [favorites, userId],
    )
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

type Env = Record<string, string | undefined>
type Route = (pool: pg.Pool, userId: number, request: Request) => Promise<Response>

const send = (status: number, data: unknown) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

async function readBody(request: Request): Promise<unknown> {
  const body = await request.text()
  if (body.length > 100_000) throw new Error('corpo grande demais')
  return JSON.parse(body)
}

const collection: Route = async (pool, userId, request) => {
  if (request.method === 'GET') return send(200, await readCollection(pool, userId))
  if (request.method !== 'PUT') return send(405, { error: 'Método não permitido' })

  const body = (await readBody(request).catch(() => null)) as Collection | null
  if (!body || !isIdList(body.teams?.sv, 6) || !isIdList(body.teams?.za, 6) || !isIdList(body.favorites, 2000)) {
    return send(400, { error: 'Dados inválidos' })
  }
  const validBuilds = Object.values(body.builds ?? {})
    .flatMap((game) => Object.values(game))
    .every((b) => Number.isInteger(b?.level) && b.level >= 1 && b.level <= 100 && NATURE_NAMES.includes(b.nature))
  if (!validBuilds) return send(400, { error: 'Dados inválidos' })
  await saveCollection(pool, userId, body)
  return send(200, { ok: true })
}

/** /api/location?pokemon=1&game=sv */
const location: Route = async (pool, userId, request) => {
  const params = new URL(request.url).searchParams
  const pokemon = Number(params.get('pokemon'))
  const game = params.get('game')
  if (!Number.isInteger(pokemon) || pokemon <= 0 || (game !== 'sv' && game !== 'za')) {
    return send(400, { error: 'Dados inválidos' })
  }
  const key = [pokemon, game]

  if (request.method === 'GET') {
    const [note, wild] = await Promise.all([
      pool.query(
        'SELECT location FROM pokemon_locations WHERE pokemon_id = $1 AND game_id = $2 AND user_id = $3',
        [...key, userId]),
      // a tabela só existe depois de npm run db:bulbapedia; sem ela, a anotação continua funcionando
      pool.query(
        'SELECT location, source_url FROM pokemon_wild_locations WHERE pokemon_id = $1 AND game_id = $2',
        key).catch(() => ({ rows: [] })),
    ])
    return send(200, {
      location: note.rows[0]?.location ?? '',
      bulbapedia: wild.rows[0] ? { text: wild.rows[0].location, url: wild.rows[0].source_url } : null,
    })
  }
  if (request.method !== 'PUT') return send(405, { error: 'Método não permitido' })

  const body = (await readBody(request).catch(() => null)) as { location?: unknown } | null
  if (typeof body?.location !== 'string' || body.location.trim().length > 500) {
    return send(400, { error: 'Dados inválidos' })
  }
  const text = body.location.trim()
  if (text) {
    await pool.query(
      `INSERT INTO pokemon_locations (pokemon_id, game_id, location, user_id) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, pokemon_id, game_id) DO UPDATE SET location = EXCLUDED.location, updated_at = now()`,
      [...key, text, userId])
  } else {
    await pool.query('DELETE FROM pokemon_locations WHERE pokemon_id = $1 AND game_id = $2 AND user_id = $3', [...key, userId])
  }
  return send(200, { location: text })
}

/** /api/items: catálogo importado da Bulbapedia (npm run db:items) */
const items: Route = async (pool, _userId, request) => {
  if (request.method !== 'GET') return send(405, { error: 'Método não permitido' })
  const [rows, locations] = await Promise.all([
    pool.query('SELECT name, pocket, sprite_url, source_url FROM items ORDER BY pocket, name'),
    pool.query('SELECT item_name, game_id, location FROM item_locations'),
  ])
  const byItem = new Map<string, Record<string, string>>()
  for (const row of locations.rows) {
    byItem.set(row.item_name, { ...byItem.get(row.item_name), [row.game_id]: row.location })
  }
  return send(200, {
    items: rows.rows.map((row) => ({
      name: row.name,
      pocket: row.pocket,
      sprite: row.sprite_url,
      url: row.source_url,
      locations: byItem.get(row.name) ?? {},
    })),
  })
}

/**
 * /api/routes: rotas de Paldea (npm run db:routes).
 *   sem parâmetros (ou ?game=sv|za): lista com contagens e o líder de ginásio de cada rota
 *   ?id=s1: encontros (com % de aparição), itens e encontros especiais da rota
 *   ?gym=katy: time do líder de ginásio
 *   ?royale / ?opponent=zach: adversários do Z-A Royale e o time de cada um
 */
const routes: Route = async (pool, _userId, request) => {
  if (request.method !== 'GET') return send(405, { error: 'Método não permitido' })
  const params = new URL(request.url).searchParams
  const gymId = params.get('gym')
  const game = params.get('game') === 'za' ? 'za' : 'sv'
  const id = params.get('id')

  const opponentId = params.get('opponent')
  if (opponentId) {
    const { rows } = await pool.query('SELECT id, rank, name, class_name, location, reward, team FROM royale_opponents WHERE id = $1', [opponentId]).catch(() => ({ rows: [] }))
    if (!rows[0]) return send(404, { error: 'Adversário não encontrado' })
    const o = rows[0]
    return send(200, { opponent: { id: o.id, rank: o.rank, name: o.name, className: o.class_name, location: o.location, reward: o.reward, team: o.team } })
  }
  if (params.get('royale') !== null) {
    const { rows } = await pool.query('SELECT id, rank, name, class_name, location FROM royale_opponents ORDER BY sort').catch(() => ({ rows: [] }))
    return send(200, { opponents: rows.map((o) => ({ id: o.id, rank: o.rank, name: o.name, className: o.class_name, location: o.location })) })
  }

  if (gymId) {
    const { rows } = await pool.query('SELECT id, name, gym_type, town, route_id, badge, team FROM gym_leaders WHERE id = $1', [gymId]).catch(() => ({ rows: [] }))
    if (!rows[0]) return send(404, { error: 'Líder não encontrado' })
    const g = rows[0]
    return send(200, { gym: { id: g.id, name: g.name, type: g.gym_type, town: g.town, route: g.route_id, badge: g.badge, team: g.team } })
  }

  if (id) {
    const { rows } = await pool.query('SELECT id, name, game, wild, fixed, tera, special, items FROM routes WHERE id = $1', [id]).catch(() => ({ rows: [] }))
    if (!rows[0]) return send(404, { error: 'Rota não encontrada' })
    const route = rows[0]
    const names = [...new Set((route.items as { name: string }[]).map((i) => i.name))]
    const sprites = names.length
      ? await pool.query('SELECT name, sprite_url FROM items WHERE name = ANY($1)', [names]).catch(() => ({ rows: [] }))
      : { rows: [] }
    const gyms = await pool.query('SELECT id, name, gym_type, town, badge FROM gym_leaders WHERE route_id = $1 ORDER BY badge', [id]).catch(() => ({ rows: [] }))
    return send(200, {
      route: {
        id: route.id, name: route.name, game: route.game, wild: route.wild, fixed: route.fixed, tera: route.tera, special: route.special,
        items: (route.items as { name: string }[]).map((item) => ({ ...item, sprite: sprites.rows.find((r) => r.name === item.name)?.sprite_url ?? null })),
        gyms: gyms.rows.map((g) => ({ id: g.id, name: g.name, type: g.gym_type, town: g.town, badge: g.badge })),
      },
    })
  }

  const [list, gyms] = await Promise.all([
    pool.query(`SELECT id, name, jsonb_array_length(wild) AS wild, jsonb_array_length(items) AS items FROM routes WHERE game = $1 ORDER BY sort`, [game]).catch(() => ({ rows: [] })),
    pool.query('SELECT id, name, gym_type, town, route_id, badge FROM gym_leaders ORDER BY badge').catch(() => ({ rows: [] })),
  ])
  return send(200, {
    routes: list.rows.map((r) => ({
      id: r.id, name: r.name, wild: r.wild, items: r.items,
      gyms: gyms.rows.filter((g) => g.route_id === r.id).map((g) => ({ id: g.id, name: g.name, type: g.gym_type, town: g.town, badge: g.badge })),
    })),
  })
}

export const ROUTES = ['session', 'collection', 'location', 'items', 'routes'] as const
export type RouteName = (typeof ROUTES)[number]

/** GET: quem está logado. POST: entrar. DELETE: sair. */
async function session(pool: pg.Pool, request: Request, secure: boolean) {
  if (request.method === 'GET') {
    const user = await currentUser(pool, request)
    return user ? send(200, { username: user.username }) : send(401, { error: 'Faça login' })
  }
  // exigir JSON impede que outro site envie o formulário em seu nome
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return send(415, { error: 'Envie JSON' })
  }
  if (request.method === 'DELETE') {
    await logout(pool, request)
    const response = send(200, { ok: true })
    response.headers.set('Set-Cookie', sessionCookie('', secure))
    return response
  }
  if (request.method !== 'POST') return send(405, { error: 'Método não permitido' })

  const body = (await readBody(request).catch(() => null)) as { username?: unknown; password?: unknown } | null
  if (typeof body?.username !== 'string' || typeof body.password !== 'string' || body.password.length > 200) {
    return send(400, { error: 'Dados inválidos' })
  }
  const token = await login(pool, body.username, body.password)
  if (!token) return send(401, { error: 'Usuário ou senha incorretos' })
  const response = send(200, { ok: true })
  response.headers.set('Set-Cookie', sessionCookie(token, secure))
  return response
}

export function createApi(env: Env) {
  let pool: pg.Pool | undefined
  return async (name: RouteName, request: Request): Promise<Response> => {
    try {
      pool ??= createPool(env)
      if (name === 'session') return await session(pool, request, Boolean(env.VERCEL))
      const user = await currentUser(pool, request)
      if (!user) return send(401, { error: 'Faça login' })
      return await { collection, location, items, routes }[name](pool, user.id, request)
    } catch (error) {
      console.error('Erro no banco:', (error as Error).message)
      return send(500, { error: 'Falha ao acessar o banco' })
    }
  }
}
