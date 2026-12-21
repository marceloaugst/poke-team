import { createApi } from '../server/api.ts'

const api = createApi(process.env)

export default { fetch: (request: Request) => api('collection', request) }
