// Rotas do banco. Recebem um Request e devolvem um Response: servem tanto na Vercel (pasta api/)
// quanto no servidor local do Vite (vite.config.ts).
import type pg from 'pg'
import { currentUser, login, logout, sessionCookie } from './auth.ts'
import { createPool } from './db.ts'
import { runImportStep, type ImportedData } from './importer.ts'
import { IMPORTABLE, IMPORTABLE_IDS, IMPORT_STEPS, isImported, isLogo, type ImportStep } from '../shared/imports.ts'
import type { GameId } from '../shared/pokeapi.ts'
import { DEFAULT_BUILD, NATURE_NAMES, STAT_KEYS, type Build, type TypedStats } from '../shared/build.ts'

const GAMES: GameId[] = ['sv', 'za', ...IMPORTABLE_IDS]
const isGame = (game: unknown): game is GameId => GAMES.includes(game as GameId)
const perGame = <T>(value: () => T) => Object.fromEntries(GAMES.map((g) => [g, value()])) as Record<GameId, T>

interface Collection {
  teams: Record<GameId, number[]>
  builds: Record<GameId, Record<number, Build>>
  favorites: number[]
}

const inRange = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= max

const isStats = (s: TypedStats | undefined) =>
  s === undefined || (inRange(s?.level, 100) && (s.nature === undefined || NATURE_NAMES.includes(s.nature)) && STAT_KEYS.every((key) => inRange(s.values?.[key], 999)))

const isIdList = (value: unknown, max: number): value is number[] =>
  Array.isArray(value) &&
  value.length <= max &&
  value.every((id) => Number.isInteger(id) && id > 0) &&
  new Set(value).size === value.length

const isMoves = (value: unknown) =>
  value === undefined ||
  (Array.isArray(value) && value.length === 4 &&
    value.every((m) => m === null || (typeof m === 'string' && /^[a-z0-9-]{1,60}$/.test(m))))

async function readCollection(pool: pg.Pool, userId: number): Promise<Collection> {
  const [team, favorites] = await Promise.all([
    // SELECT *: continua lendo num banco que ainda não tem a coluna stats
    pool.query('SELECT * FROM team_members WHERE user_id = $1 ORDER BY game_id, slot', [userId]),
    pool.query('SELECT pokemon_id FROM favorites WHERE user_id = $1 ORDER BY created_at, pokemon_id', [userId]),
  ])
  const collection: Collection = { teams: perGame(() => []), builds: perGame(() => ({})), favorites: [] }
  for (const row of team.rows) {
    const game = row.game_id as GameId
    if (!isGame(game)) continue
    collection.teams[game].push(row.pokemon_id)
    collection.builds[game][row.pokemon_id] = { level: row.level, nature: row.nature, stats: row.stats ?? undefined, moves: row.moves ?? undefined }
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
    for (const game of GAMES) {
      for (const [index, id] of (teams[game] ?? []).entries()) {
        const { level, nature, stats, moves } = builds?.[game]?.[id] ?? DEFAULT_BUILD
        // stats e moves só entram quando preenchidos: sem a coluna no banco, o resto continua salvando
        const optional = Object.entries({ stats, moves: moves && JSON.stringify(moves) }).filter(([, value]) => value)
        await client.query(
          `INSERT INTO team_members (game_id, slot, pokemon_id, level, nature, added_at, user_id${optional.map(([column]) => `, ${column}`).join('')})
           VALUES ($1, $2, $3, $4, $5, COALESCE($6, now()), $7${optional.map((_, i) => `, $${8 + i}`).join('')})`,
          [game, index + 1, id, level, nature, addedAt.get(`${game}:${id}`) ?? null, userId, ...optional.map(([, value]) => value)],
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
  if (!body?.teams || !GAMES.every((g) => isIdList(body.teams?.[g] ?? [], 6)) || !isIdList(body.favorites, 2000)) {
    return send(400, { error: 'Dados inválidos' })
  }
  const validBuilds = Object.values(body.builds ?? {})
    .flatMap((game) => Object.values(game))
    .every((b) => inRange(b?.level, 100) && NATURE_NAMES.includes(b.nature) && isStats(b.stats) && isMoves(b.moves))
  if (!validBuilds) return send(400, { error: 'Dados inválidos' })
  await saveCollection(pool, userId, body)
  return send(200, { ok: true })
}

/** /api/location?pokemon=1&game=sv */
const location: Route = async (pool, userId, request) => {
  const params = new URL(request.url).searchParams
  const pokemon = Number(params.get('pokemon'))
  const game = params.get('game')
  if (!Number.isInteger(pokemon) || pokemon <= 0 || !isGame(game)) {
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
    let found = wild.rows[0] ? { text: wild.rows[0].location as string, url: wild.rows[0].source_url as string } : null
    if (isImported(game)) {
      // nos jogos importados, o texto sai das próprias rotas
      const data = await importedData(pool, userId, game)
      const places = (data?.routes ?? []).flatMap((route) => route.wild.filter((w) => w.dex === pokemon)
        .map((w) => `${route.name}: ${w.biome.toLowerCase()}${w.rate.all === undefined ? '' : `, ${w.rate.all}%`}, Nv. ${w.levels}`))
      found = places.length ? { text: places.join('\n'), url: '' } : null
    }
    return send(200, { location: note.rows[0]?.location ?? '', bulbapedia: found })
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
const items: Route = async (pool, userId, request) => {
  if (request.method !== 'GET') return send(405, { error: 'Método não permitido' })
  const [rows, locations] = await Promise.all([
    pool.query('SELECT name, pocket, sprite_url, source_url FROM items ORDER BY pocket, name'),
    pool.query('SELECT item_name, game_id, location FROM item_locations'),
  ])
  const byItem = new Map<string, Record<string, string>>()
  for (const row of locations.rows) {
    byItem.set(row.item_name, { ...byItem.get(row.item_name), [row.game_id]: row.location })
  }
  const list = new Map(rows.rows.map((row) => [row.name as string, {
    name: row.name as string,
    pocket: row.pocket as string,
    sprite: row.sprite_url as string,
    url: row.source_url as string,
    locations: byItem.get(row.name) ?? {},
  }]))
  // junta os itens dos jogos que este usuário importou
  const imported = await pool.query('SELECT game_id, data -> \'items\' AS items FROM imported_games WHERE user_id = $1 AND ready', [userId]).catch(() => ({ rows: [] }))
  for (const { game_id, items } of imported.rows) {
    for (const { location, ...item } of (items ?? []) as NonNullable<ImportedData['items']>) {
      const entry = list.get(item.name) ?? { ...item, locations: {} }
      list.set(item.name, { ...entry, locations: { ...entry.locations, [game_id]: location } })
    }
  }
  return send(200, { items: [...list.values()].sort((a, b) => a.pocket.localeCompare(b.pocket) || a.name.localeCompare(b.name)) })
}

async function importedData(pool: pg.Pool, userId: number, game: string): Promise<ImportedData | null> {
  const { rows } = await pool.query('SELECT data FROM imported_games WHERE user_id = $1 AND game_id = $2 AND ready', [userId, game]).catch(() => ({ rows: [] }))
  return rows[0]?.data ?? null
}

/**
 * /api/import: jogos importados pelo usuário.
 *   GET            lista, com a Pokédex e os ginásios de cada um
 *   POST           { game, step }: executa um passo da importação; { game, logo }: grava a logo
 *   DELETE         { game }: exclui o jogo, o time dele e as anotações
 */
const imports: Route = async (pool, userId, request) => {
  if (request.method === 'GET') {
    const { rows } = await pool.query(
      'SELECT game_id, data -> \'dex\' AS dex, data -> \'gyms\' AS gyms, data ->> \'logo\' AS logo FROM imported_games WHERE user_id = $1 AND ready ORDER BY imported_at', [userId],
    ).catch((error) => {
      // banco sem a tabela (antes de npm run db:setup): não há jogo importado
      if (error.code === '42P01') return { rows: [] }
      throw error
    })
    // Scarlet e Z-A vêm prontos: a linha deles só diz que foram habilitados
    const base = rows.map((r) => r.game_id).filter((id) => id === 'sv' || id === 'za')
    return send(200, { base, games: rows.filter((r) => isImported(r.game_id)).map((r) => ({ id: r.game_id, dex: r.dex, gyms: r.gyms, logo: r.logo })) })
  }
  if (request.method !== 'POST' && request.method !== 'DELETE') return send(405, { error: 'Método não permitido' })
  if (!request.headers.get('content-type')?.startsWith('application/json')) return send(415, { error: 'Envie JSON' })
  const body = (await readBody(request).catch(() => null)) as { game?: unknown; step?: unknown; logo?: unknown } | null
  const game = body?.game
  if (game === 'sv' || game === 'za') {
    if (request.method === 'DELETE') {
      // só esconde: o time e as anotações continuam guardados
      await pool.query('DELETE FROM imported_games WHERE user_id = $1 AND game_id = $2', [userId, game])
    } else {
      await pool.query('INSERT INTO games (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [game, game === 'sv' ? 'Scarlet' : 'Legends Z-A'])
      await pool.query(
        'INSERT INTO imported_games (user_id, game_id, ready) VALUES ($1, $2, true) ON CONFLICT (user_id, game_id) DO NOTHING',
        [userId, game])
    }
    return send(200, { ok: true })
  }
  if (!isImported(game)) return send(400, { error: 'Dados inválidos' })

  if (request.method === 'DELETE') {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      for (const table of ['team_members', 'pokemon_locations', 'game_progress', 'pokemon_marks', 'imported_games']) {
        await client.query(`DELETE FROM ${table} WHERE user_id = $1 AND game_id = $2`, [userId, game])
      }
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
    return send(200, { ok: true })
  }

  if (body?.logo !== undefined) {
    if (!isLogo(body.logo)) return send(400, { error: 'Imagem inválida' })
    const { rowCount } = await pool.query(
      'UPDATE imported_games SET data = data || jsonb_build_object(\'logo\', $3::text) WHERE user_id = $1 AND game_id = $2',
      [userId, game, body.logo])
    return rowCount ? send(200, { ok: true }) : send(404, { error: 'Jogo não importado' })
  }

  const step = body?.step as ImportStep
  if (!IMPORT_STEPS.some(([id]) => id === step)) return send(400, { error: 'Dados inválidos' })
  try {
    return send(200, { count: await runImportStep(pool, userId, game, step) })
  } catch (error) {
    console.error(`Importação de ${IMPORTABLE[game].name} (${step}):`, (error as Error).message)
    const missing = (error as { code?: string }).code === '42P01'
    return send(502, { error: missing ? 'O banco ainda não foi atualizado. Rode npm run db:setup.' : (error as Error).message })
  }
}

/** /api/profile: cidade e insígnias por jogo. GET lê tudo; PUT grava um jogo. */
const profile: Route = async (pool, userId, request) => {
  if (request.method === 'GET') {
    const { rows } = await pool.query('SELECT * FROM game_progress WHERE user_id = $1', [userId])
    return send(200, { progress: Object.fromEntries(rows.map((r) => [r.game_id, { city: r.city, badges: r.badges, starter: r.starter ?? undefined, items: r.items ?? [] }])) })
  }
  if (request.method !== 'PUT') return send(405, { error: 'Método não permitido' })
  if (!request.headers.get('content-type')?.startsWith('application/json')) return send(415, { error: 'Envie JSON' })
  const body = (await readBody(request).catch(() => null)) as { game?: unknown; city?: unknown; badges?: unknown; starter?: unknown; items?: unknown } | null
  if (!isGame(body?.game) || typeof body.city !== 'string' || body.city.length > 80 || !isIdList(body.badges, 40) ||
    !(body.starter === undefined || (Number.isInteger(body.starter) && (body.starter as number) > 0))) {
    return send(400, { error: 'Dados inválidos' })
  }
  const { items } = body
  if (items !== undefined && !(Array.isArray(items) && items.length <= 2000 && items.every((i) => typeof i === 'string' && i.length <= 200))) {
    return send(400, { error: 'Dados inválidos' })
  }
  await pool.query(
    `INSERT INTO game_progress (user_id, game_id, city, badges, starter) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, game_id) DO UPDATE SET city = EXCLUDED.city, badges = EXCLUDED.badges, starter = EXCLUDED.starter`,
    [userId, body.game, body.city, JSON.stringify(body.badges), body.starter ?? null])
  if (items !== undefined) {
    await pool.query('UPDATE game_progress SET items = $3 WHERE user_id = $1 AND game_id = $2', [userId, body.game, JSON.stringify(items)])
  }
  return send(200, { ok: true })
}

/** /api/marks: pokémon vistos e capturados. GET lê tudo; PUT marca um (status null desmarca). */
const marks: Route = async (pool, userId, request) => {
  if (request.method === 'GET') {
    const { rows } = await pool.query('SELECT * FROM pokemon_marks WHERE user_id = $1', [userId])
    const result: Record<string, Record<number, string>> = {}
    /** nível, natureza e golpes de quem está no PC */
    const builds: Record<string, Record<number, Build>> = {}
    for (const r of rows) {
      (result[r.game_id] ??= {})[r.pokemon_id] = r.status
      if (r.build) (builds[r.game_id] ??= {})[r.pokemon_id] = r.build
    }
    return send(200, { marks: result, builds })
  }
  if (request.method !== 'PUT') return send(405, { error: 'Método não permitido' })
  if (!request.headers.get('content-type')?.startsWith('application/json')) return send(415, { error: 'Envie JSON' })
  const body = (await readBody(request).catch(() => null)) as { game?: unknown; pokemon?: unknown; status?: unknown; build?: Build | null } | null
  const pokemon = body?.pokemon as number
  if (!isGame(body?.game) || !Number.isInteger(pokemon) || pokemon <= 0 || ![null, 'seen', 'caught'].includes(body.status as string | null)) {
    return send(400, { error: 'Dados inválidos' })
  }
  // build ausente: mantém o que o PC guarda; null: apaga
  const build = body.build
  if (build && !(inRange(build.level, 100) && NATURE_NAMES.includes(build.nature) && isStats(build.stats) && isMoves(build.moves))) {
    return send(400, { error: 'Dados inválidos' })
  }
  if (body.status === null) {
    await pool.query('DELETE FROM pokemon_marks WHERE user_id = $1 AND game_id = $2 AND pokemon_id = $3', [userId, body.game, pokemon])
  } else {
    await pool.query(
      `INSERT INTO pokemon_marks (user_id, game_id, pokemon_id, status) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, game_id, pokemon_id) DO UPDATE SET status = EXCLUDED.status`,
      [userId, body.game, pokemon, body.status])
    if (build !== undefined) {
      await pool.query(
        'UPDATE pokemon_marks SET build = $4 WHERE user_id = $1 AND game_id = $2 AND pokemon_id = $3',
        [userId, body.game, pokemon, build && JSON.stringify(build)])
    }
  }
  return send(200, { ok: true })
}

/**
 * /api/routes: rotas de Paldea (npm run db:routes).
 *   sem parâmetros (ou ?game=sv|za): lista com contagens e o líder de ginásio de cada rota
 *   ?id=s1: encontros (com % de aparição), itens e encontros especiais da rota
 *   ?gym=katy: time do líder de ginásio
 *   ?royale / ?opponent=zach: adversários do Z-A Royale e o time de cada um
 */
const routes: Route = async (pool, userId, request) => {
  if (request.method !== 'GET') return send(405, { error: 'Método não permitido' })
  const params = new URL(request.url).searchParams
  const gymId = params.get('gym')
  const game = params.get('game') === 'za' ? 'za' : 'sv'
  const id = params.get('id')

  // jogos importados: ids no formato "firered:kanto-route-1"
  const asked = params.get('game') ?? (id ?? gymId ?? '').split(':')[0]
  if (isImported(asked)) {
    const data = await importedData(pool, userId, asked)
    const gyms = (data?.gyms ?? []).map((g) => ({ id: g.id, name: g.leader, type: g.type, town: g.town, badge: g.order, team: g.team }))
    const inTown = (name: string) => gyms.filter((g) => ['', ' City', ' Town', ' Island'].some((kind) => name === g.town + kind)).map(({ team: _, ...g }) => g)
    if (params.get('wild') !== null) {
      return send(200, { places: (data?.routes ?? []).map((r) => ({ name: r.name, wild: r.wild })) })
    }
    if (gymId) {
      const gym = gyms.find((g) => g.id === gymId)
      return gym ? send(200, { gym }) : send(404, { error: 'Líder não encontrado' })
    }
    if (id) {
      const found = data?.routes?.find((r) => r.id === id)
      if (!found) return send(404, { error: 'Rota não encontrada' })
      return send(200, { route: { id: found.id, name: found.name, game: asked, wild: found.wild, fixed: [], tera: [], special: [], items: found.items, gyms: inTown(found.name) } })
    }
    return send(200, {
      routes: (data?.routes ?? []).map((r) => ({ id: r.id, name: r.name, wild: r.wild.length, items: r.items.length, gyms: inTown(r.name) })),
    })
  }

  // ?wild: todos os encontros do jogo, para as sugestões do time
  if (params.get('wild') !== null) {
    const { rows } = await pool.query('SELECT name, wild FROM routes WHERE game = $1 ORDER BY sort', [game])
    return send(200, { places: rows })
  }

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

export const ROUTES = ['session', 'collection', 'location', 'items', 'routes', 'import', 'profile', 'marks'] as const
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
      return await { collection, location, items, routes, import: imports, profile, marks }[name](pool, user.id, request)
    } catch (error) {
      console.error('Erro no banco:', (error as Error).message)
      return send(500, { error: 'Falha ao acessar o banco' })
    }
  }
}
