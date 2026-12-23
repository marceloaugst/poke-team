import { useCallback, useEffect, useRef, useState } from 'react'
import { ALL_GAMES, TEAM_SIZE, otherGame } from './games'
import { dbFetch } from './dbFetch'
import { DEFAULT_BUILD, type Build } from '../shared/build'
import type { GameId, Pokemon } from './types'

const STORAGE_KEY = 'pokedex-times:collection:v1'

interface Collection {
  teams: Record<GameId, number[]>
  builds: Record<GameId, Record<number, Build>>
  favorites: number[]
}

const perGame = <T,>(value: () => T) => Object.fromEntries(ALL_GAMES.map((g) => [g, value()])) as Record<GameId, T>
const EMPTY: Collection = { teams: perGame<number[]>(() => []), builds: perGame(() => ({})), favorites: [] }

/** Times e favoritos que ficaram no navegador antes de existir o banco. */
function readLocal(): Collection | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (saved?.teams?.sv && saved.teams.za && saved.favorites) return { ...EMPTY, ...saved, teams: { ...EMPTY.teams, ...saved.teams }, builds: { ...EMPTY.builds, ...saved.builds } }
  } catch {
    // dado corrompido: ignora
  }
  return null
}

const isEmpty = (c: Collection) => ALL_GAMES.every((g) => !c.teams[g].length) && !c.favorites.length

async function request(init?: RequestInit) {
  const response = await dbFetch('/api/collection', init)
  if (!response.ok) throw new Error('Falha ao acessar o banco')
  return response.json()
}

/** Motivo pelo qual o pokémon não pode entrar no time, ou null se puder. */
export function blockReason(pokemon: Pokemon, game: GameId, team: number[]): string | null {
  if (!pokemon.games.includes(game)) return 'Não existe neste jogo'
  if (team.includes(pokemon.id)) return 'Já está no time'
  if (team.length >= TEAM_SIZE) return 'Time cheio'
  return null
}

export function useCollection() {
  const [collection, setState] = useState<Collection>(EMPTY)
  const [ready, setReady] = useState(false)
  const [dbError, setDbError] = useState('')
  const changed = useRef(false)
  const queue = useRef(Promise.resolve())

  const save = useCallback((data: Collection) => {
    // um salvamento por vez, na ordem em que as mudanças aconteceram
    queue.current = queue.current.then(async () => {
      try {
        await request({
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
        localStorage.removeItem(STORAGE_KEY)
        setDbError('')
      } catch {
        setDbError('Não foi possível salvar no banco.')
      }
    })
  }, [])

  const load = useCallback(async () => {
    try {
      const saved: Collection = await request()
      const local = readLocal()
      changed.current = Boolean(local && isEmpty(saved))
      setState(changed.current ? local! : saved)
      setReady(true)
      setDbError('')
    } catch {
      setDbError('Não foi possível ler o banco.')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (ready && changed.current) save(collection)
  }, [collection, ready, save])

  // sem a leitura do banco, nada muda: evita apagar o que está salvo
  const setCollection = (update: (c: Collection) => Collection) => {
    if (!ready) return
    changed.current = true
    setState(update)
  }

  const retry = () => (ready ? save(collection) : load())

  const add = (pokemon: Pokemon, game: GameId) =>
    setCollection((c) =>
      blockReason(pokemon, game, c.teams[game])
        ? c
        : { ...c, teams: { ...c.teams, [game]: [...c.teams[game], pokemon.id] } },
    )

  const remove = (id: number, game: GameId) =>
    setCollection((c) => ({
      ...c,
      teams: { ...c.teams, [game]: c.teams[game].filter((x) => x !== id) },
      builds: { ...c.builds, [game]: { ...c.builds[game], [id]: DEFAULT_BUILD } },
    }))

  const move = (pokemon: Pokemon, from: GameId) =>
    setCollection((c) => {
      const to = otherGame(from)
      if (!to || blockReason(pokemon, to, c.teams[to])) return c
      const teams = { ...c.teams }
      teams[from] = c.teams[from].filter((x) => x !== pokemon.id)
      teams[to] = [...c.teams[to], pokemon.id]
      // o nível e a natureza vão junto para o outro jogo
      const builds = { ...c.builds, [to]: { ...c.builds[to], [pokemon.id]: c.builds[from][pokemon.id] ?? DEFAULT_BUILD } }
      return { ...c, teams, builds }
    })

  /** troca o pokémon pela evolução, no mesmo lugar do time */
  const evolve = (game: GameId, from: number, to: number) =>
    setCollection((c) => {
      if (!c.teams[game].includes(from) || c.teams[game].includes(to)) return c
      // os status digitados eram da forma anterior: voltam a ser calculados
      const { stats: _, ...build } = c.builds[game][from] ?? DEFAULT_BUILD
      return {
        ...c,
        teams: { ...c.teams, [game]: c.teams[game].map((id) => (id === from ? to : id)) },
        builds: { ...c.builds, [game]: { ...c.builds[game], [from]: DEFAULT_BUILD, [to]: build } },
      }
    })

  const setBuild = (game: GameId, id: number, build: Build) =>
    setCollection((c) => ({ ...c, builds: { ...c.builds, [game]: { ...c.builds[game], [id]: build } } }))

  /** esvazia o time de um jogo excluído */
  const clearGame = (game: GameId) =>
    setCollection((c) => ({ ...c, teams: { ...c.teams, [game]: [] }, builds: { ...c.builds, [game]: {} } }))

  const toggleFavorite = (id: number) =>
    setCollection((c) => ({
      ...c,
      favorites: c.favorites.includes(id)
        ? c.favorites.filter((x) => x !== id)
        : [...c.favorites, id],
    }))

  return { ...collection, add, remove, move, clearGame, toggleFavorite, setBuild, evolve, dbError, retry }
}
