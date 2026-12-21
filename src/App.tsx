import { useEffect, useMemo, useState } from 'react'
import { TYPE_NAMES, loadPokemon } from './api'
import { PokemonDetails } from './components/PokemonDetails'
import { AddDialog } from './components/NaturePicker'
import { PokemonCard } from './components/PokemonCard'
import { Items } from './components/Items'
import { Routes } from './components/routes/Routes'
import { TeamPanel } from './components/TeamPanel'
import { GAMES, GAME_IDS } from './games'
import { useCollection } from './useCollection'
import type { GameId, Pokemon } from './types'

type Page = 'home' | 'teams' | 'favorites' | 'items' | 'routes'
type Filter = 'all' | 'sv' | 'za' | 'both' | 'only-sv' | 'only-za'

const FILTERS: Record<Filter, { label: string; match: (p: Pokemon) => boolean }> = {
  all: { label: 'Todos', match: () => true },
  sv: { label: `Todos de ${GAMES.sv.name}`, match: (p) => p.games.includes('sv') },
  za: { label: `Todos de ${GAMES.za.name}`, match: (p) => p.games.includes('za') },
  both: { label: 'Nos dois', match: (p) => p.games.length === 2 },
  'only-sv': { label: `Só ${GAMES.sv.name}`, match: (p) => p.games.length === 1 && p.games[0] === 'sv' },
  'only-za': { label: `Só ${GAMES.za.name}`, match: (p) => p.games.length === 1 && p.games[0] === 'za' },
}

export default function App({ username, onLogout }: { username: string; onLogout: () => void }) {
  const [pokemon, setPokemon] = useState<Pokemon[]>([])
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState<Page>('home')
  const [filter, setFilter] = useState<Filter>('all')
  const [type, setType] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Pokemon | null>(null)
  const [adding, setAdding] = useState<{ pokemon: Pokemon; game: GameId } | null>(null)
  const { teams, favorites, add, remove, move, toggleFavorite, builds, setBuild, dbError, retry } = useCollection()

  useEffect(() => {
    setError('')
    loadPokemon().then(setPokemon).catch((e: Error) => setError(e.message))
  }, [attempt])

  const byId = useMemo(() => new Map(pokemon.map((p) => [p.id, p])), [pokemon])

  const term = search.trim().toLowerCase()
  const visible = pokemon.filter(
    (p) =>
      (page !== 'favorites' || favorites.includes(p.id)) &&
      FILTERS[filter].match(p) &&
      (!type || p.types.includes(type)) &&
      (!term || p.name.toLowerCase().includes(term) || String(p.id) === term),
  )

  const pages: Record<Page, string> = {
    home: 'Pokédex',
    teams: 'Meus times',
    favorites: `Favoritos (${favorites.length})`,
    items: 'Itens',
    routes: 'Rotas',
  }

  return (
    <>
      <header className="topbar">
        <div className="lights" aria-hidden="true">
          <span className="lens" />
          <span className="led red" />
          <span className="led yellow" />
          <span className="led green" />
        </div>
        <h1>Pokédex Times</h1>
        <nav>
          {(Object.keys(pages) as Page[]).map((key) => (
            <button key={key} className={page === key ? 'active' : ''} onClick={() => setPage(key)}>
              {pages[key]}
            </button>
          ))}
        </nav>
        <div className="counts">
          {GAME_IDS.map((game) => (
            <span key={game} className={game}>{GAMES[game].name}: {teams[game].length}/6</span>
          ))}
          <button onClick={onLogout}>Sair ({username})</button>
        </div>
      </header>

      <main>
        {dbError && (
          <p className="notice" role="alert">
            {dbError} <button onClick={retry}>Tentar de novo</button>
          </p>
        )}
        {error && (
          <p className="notice">
            {error} <button onClick={() => setAttempt((a) => a + 1)}>Tentar de novo</button>
          </p>
        )}
        {!error && pokemon.length === 0 && <p className="notice">Carregando pokémon da PokéAPI…</p>}

        {page === 'items' && <Items />}

        {page === 'routes' && <Routes byId={byId} onOpen={setSelected} />}

        {pokemon.length > 0 && page === 'teams' && (
          <div className="teams">
            {GAME_IDS.map((game) => (
              <TeamPanel key={game} game={game} teams={teams} builds={builds} byId={byId} onRemove={remove} onMove={move} onOpen={setSelected} />
            ))}
          </div>
        )}

        {pokemon.length > 0 && page !== 'teams' && page !== 'items' && page !== 'routes' && (
          <>
            <div className="filters">
              <input
                type="search"
                placeholder="Buscar por nome ou número"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo">
                <option value="">Todos os tipos</option>
                {Object.entries(TYPE_NAMES).map(([key, name]) => (
                  <option key={key} value={key}>{name}</option>
                ))}
              </select>
              <div className="chips">
                {(Object.keys(FILTERS) as Filter[]).map((key) => (
                  <button key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>
                    {FILTERS[key].label} <small>{pokemon.filter(FILTERS[key].match).length}</small>
                  </button>
                ))}
              </div>
            </div>
            <p className="result">{visible.length} pokémon</p>
            {visible.length === 0 && (
              <p className="notice">
                {page === 'favorites' && favorites.length === 0
                  ? 'Você ainda não tem favoritos. Clique na estrela de um pokémon na Pokédex.'
                  : 'Nenhum pokémon com esses filtros.'}
              </p>
            )}
            <div className="grid">
              {visible.map((p) => (
                <PokemonCard
                  key={p.id}
                  pokemon={p}
                  teams={teams}
                  favorite={favorites.includes(p.id)}
                  onAdd={(pokemon, game) => setAdding({ pokemon, game })}
                  onToggleFavorite={toggleFavorite}
                  onOpen={setSelected}
                />
              ))}
            </div>
          </>
        )}
      </main>

      {adding && (
        <AddDialog
          pokemon={adding.pokemon}
          game={adding.game}
          onAdd={(build) => { add(adding.pokemon, adding.game); setBuild(adding.game, adding.pokemon.id, build) }}
          onClose={() => setAdding(null)}
        />
      )}

      {selected && (
        <PokemonDetails
          pokemon={selected}
          teams={teams}
          builds={builds}
          onBuild={setBuild}
          onAdd={add}
          dbError={dbError}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  )
}
