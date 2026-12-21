/** fetch para /api. A sessão vai no cookie; se ela expirar, volta para a tela de login. */
export async function dbFetch(url: string, init?: RequestInit) {
  const response = await fetch(url, init)
  if (response.status === 401) window.location.reload()
  return response
}
