import type { GameId } from '../../types'

export interface GymRef { id: string; name: string; type: string; town: string; badge: number }
export interface RouteSummary { id: string; name: string; wild: number; items: number; gyms: GymRef[] }

export interface Rate { all?: number; morning?: number; day?: number; evening?: number; night?: number; base?: number }
export interface Wild { dex: number; name: string; form: string; types: string[]; biome: string; levels: string; rate: Rate; scarlet: boolean; violet: boolean }
export interface Fixed { dex: number; name: string; form: string; types: string[]; where: string; levels: string; respawns: string; tera: string; scarlet: boolean; violet: boolean }
export interface Member { dex: number; name: string; level: number; types: string[]; tera: string; ability: string; moves: string[]; gender: string }
export interface Special extends Member { note: string }
export interface Loot { name: string; qty: number; note: string; hidden: boolean; scarlet: boolean; violet: boolean; sprite: string | null }
export interface ZaWild { dex: number; name: string; form: string; types: string[]; levels: string; alpha: boolean; group: string; day: boolean; night: boolean; weather: { clear: boolean; sun: boolean; cloudy: boolean; rain: boolean; fog: boolean } }
export interface RouteDetail { id: string; name: string; game: GameId; wild: (Wild | ZaWild)[]; fixed: Fixed[]; tera: Fixed[]; special: Special[]; items: Loot[]; gyms: GymRef[] }
export interface Gym { id: string; name: string; type: string; town: string; badge: number; team: Member[] }
export interface Opponent { id: string; rank: string; name: string; className: string; location: string; reward: string; team: Member[] }
export interface OpponentRef { id: string; rank: string; name: string; className: string; location: string }
