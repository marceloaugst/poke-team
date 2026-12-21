import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { ROUTES, createApi, type RouteName } from './server/api.ts'

/** API do banco no mesmo processo do Vite: as credenciais do .env nunca vão para o navegador. */
function databaseApi(env: Record<string, string>): Plugin {
  const api = createApi(env)

  const middleware = async (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const name = url.pathname.slice(1) as RouteName
    if (!ROUTES.includes(name)) return next()

    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 100_000) return void res.writeHead(413).end()
    }
    const request = new Request(url, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
    })
    const response = await api(name, request)
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(await response.text())
  }

  return {
    name: 'database-api',
    configureServer: (server) => void server.middlewares.use('/api', middleware),
    configurePreviewServer: (server) => void server.middlewares.use('/api', middleware),
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), databaseApi(loadEnv(mode, process.cwd(), ['DB_', 'DATABASE_URL']))],
  server: { port: 5273, strictPort: true },
}))
