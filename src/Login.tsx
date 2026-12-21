import { useEffect, useState, type FormEvent } from 'react'
import App from './App'

export function Login() {
  const [user, setUser] = useState<string | null | undefined>(undefined) // undefined: verificando
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const check = async () => {
    try {
      const response = await fetch('/api/session')
      if (response.ok) return setUser((await response.json()).username)
      if (response.status !== 401) setError('Não foi possível conectar ao banco.')
    } catch {
      setError('Não foi possível conectar ao banco.')
    }
    setUser(null)
  }

  useEffect(() => {
    check()
  }, [])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      if (response.ok) await check()
      else if (response.status === 401) setError('Usuário ou senha incorretos. Após 5 erros, espere 5 minutos.')
      else setError('Não foi possível conectar ao banco.')
    } catch {
      setError('Não foi possível conectar ao banco.')
    }
    setBusy(false)
  }

  const logout = async () => {
    await fetch('/api/session', { method: 'DELETE', headers: { 'Content-Type': 'application/json' } })
    window.location.reload()
  }

  if (user) return <App username={user} onLogout={logout} />
  if (user === undefined) return <p className="notice">Carregando…</p>

  return (
    <form className="login" onSubmit={submit}>
      <h1>Pokédex Times</h1>
      <label>
        Usuário
        <input value={username} autoComplete="username" autoCapitalize="none" onChange={(e) => setUsername(e.target.value)} />
      </label>
      <label>
        Senha
        <input type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="active" disabled={busy || !username || !password}>{busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
  )
}
