// Marcas de visto/capturado dentro das Rotas, sem passar props por cada lista.
import { createContext } from 'react'
import type { Mark, Marks } from '../../useMarks'
import type { GameId } from '../../types'

export const RouteMarks = createContext<{
  marks: Marks
  teams: Record<GameId, number[]>
  setMark: (game: GameId, pokemon: number, status: Mark | null) => void
} | null>(null)

/** jogo da rota aberta: é nele que a marca vale */
export const RouteGame = createContext<GameId | null>(null)
