import { useCallback, useEffect, useState } from 'react'
import { dbFetch } from './dbFetch'
import type { Build } from '../shared/build'
import type { GameId } from './types'

export type Mark = 'seen' | 'caught'
export type Marks = Partial<Record<GameId, Record<number, Mark>>>

export function useMarks() {
  const [marks, setMarks] = useState<Marks>({})
  const [error, setError] = useState('')
  /** nível, natureza e golpes de quem está no PC */
  const [pcBuilds, setPcBuilds] = useState<Partial<Record<GameId, Record<number, Build>>>>({})

  useEffect(() => {
    dbFetch('/api/marks')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body) => { setMarks(body.marks); setPcBuilds(body.builds) })
      .catch(() => setError('Não foi possível ler os pokémon marcados.'))
  }, [])

  /** status null tira a marca; build guarda no PC (null apaga, ausente mantém) */
  const setMark = useCallback((game: GameId, pokemon: number, status: Mark | null, build?: Build | null) => {
    if (build !== undefined || status === null) {
      setPcBuilds((old) => {
        const list = { ...old[game] }
        if (status && build) list[pokemon] = build
        else delete list[pokemon]
        return { ...old, [game]: list }
      })
    }
    setMarks((old) => {
      const list = { ...old[game] }
      if (status) list[pokemon] = status
      else delete list[pokemon]
      return { ...old, [game]: list }
    })
    dbFetch('/api/marks', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game, pokemon, status, build }) })
      .then((r) => (r.ok ? setError('') : Promise.reject()))
      .catch(() => setError('Não foi possível salvar a marcação.'))
  }, [])

  return { marks, pcBuilds, setMark, marksError: error }
}
