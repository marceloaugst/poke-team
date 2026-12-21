import logoScarlet from './assets/logo-scarlet.png'
import logoZa from './assets/logo-za.png'
import type { GameId } from './types'

export const GAMES: Record<GameId, { name: string; logo: string }> = {
  sv: { name: 'Scarlet', logo: logoScarlet },
  za: { name: 'Legends Z-A', logo: logoZa },
}

export const GAME_IDS: GameId[] = ['sv', 'za']
export const TEAM_SIZE = 6
export const otherGame = (game: GameId): GameId => (game === 'sv' ? 'za' : 'sv')
