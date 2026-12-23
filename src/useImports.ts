import { useCallback, useEffect, useState } from 'react'
import { dbFetch } from './dbFetch'
import type { BaseGameId } from './types'
import { IMPORT_STEPS, type ImportedGameId, type ImportStep } from '../shared/imports'
import type { ImportedGym } from '../server/importer'

export interface ImportedGame {
  id: ImportedGameId
  dex: { id: number; name: string; types: string[] }[]
  gyms: ImportedGym[]
  logo: string | null
}

async function send(method: 'POST' | 'DELETE', body: unknown) {
  const response = await dbFetch('/api/import', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? 'Falha ao acessar o servidor')
  return data as { count?: number }
}

export function useImports() {
  const [imported, setImported] = useState<ImportedGame[]>([])
  const [error, setError] = useState('')
  /** Scarlet e Z-A só aparecem depois de habilitados */
  const [base, setBaseGames] = useState<BaseGameId[]>([])
  const [loaded, setLoaded] = useState(false)

  const reload = useCallback(async () => {
    try {
      const response = await dbFetch('/api/import')
      if (!response.ok) throw new Error()
      const body = await response.json()
      setImported(body.games)
      setBaseGames(body.base)
      setLoaded(true)
      setError('')
    } catch {
      setError('Não foi possível ler os jogos importados.')
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  const importGame = async (game: ImportedGameId, onStep: (step: ImportStep, count?: number) => void, logo?: string) => {
    for (const [step] of IMPORT_STEPS) {
      onStep(step)
      const { count } = await send('POST', { game, step })
      onStep(step, count)
    }
    if (logo) await send('POST', { game, logo })
    await reload()
  }

  const saveLogo = async (game: ImportedGameId, logo: string) => {
    await send('POST', { game, logo })
    await reload()
  }

  const deleteGame = async (game: ImportedGameId) => {
    await send('DELETE', { game })
    setImported((list) => list.filter((g) => g.id !== game))
  }

  const setBase = async (game: BaseGameId, enabled: boolean) => {
    await send(enabled ? 'POST' : 'DELETE', { game })
    await reload()
  }

  return { base, loaded, setBase, imported, importError: error, reload, importGame, saveLogo, deleteGame }
}
