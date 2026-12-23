import { useCallback, useEffect, useState } from 'react'
import { dbFetch } from './dbFetch'
import type { Progress } from './progress'
import type { GameId } from './types'

export function useProgress() {
  const [progress, setProgress] = useState<Partial<Record<GameId, Progress>>>({})
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    dbFetch('/api/profile')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body) => { setProgress(body.progress); setLoaded(true) })
      .catch(() => setError('Não foi possível ler o seu perfil.'))
  }, [])

  const save = useCallback((game: GameId, value: Progress) => {
    // sem a leitura do banco, nada muda: evita apagar o que está salvo
    if (!loaded) return
    setProgress((old) => ({ ...old, [game]: value }))
    dbFetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game, ...value }) })
      .then((r) => (r.ok ? setError('') : Promise.reject()))
      .catch(() => setError('Não foi possível salvar o seu perfil.'))
  }, [loaded])

  return { progress, save, progressError: error }
}
