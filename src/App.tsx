import { useEffect, useMemo, useState } from 'react'
import { loadPokemon } from './api'
import { PokemonDetails } from './components/PokemonDetails'
import { AddDialog } from './components/NaturePicker'
import { ImportDialog } from './components/ImportDialog'
import { PokemonCard } from './components/PokemonCard'
import { Gyms } from './components/Gyms'
import { Rivals } from './components/Rivals'
import { Items } from './components/Items'
import { Routes } from './components/routes/Routes'
import { RouteMarks } from './components/routes/marks'
import { Profile } from './components/Profile'
import { PcBox } from './components/PcBox'
import { TypeFilter } from './components/TypeFilter'
import { TeamAdvice } from './components/TeamAdvice'
import { useProgress } from './useProgress'
import { useMarks } from './useMarks'
import { NO_PROGRESS } from './progress'
import { starterLine } from './starters'
import { DEFAULT_BUILD } from '../shared/build'
import { TeamPanel } from './components/TeamPanel'
import { BASE_GAMES, GAMES, GameIdsContext, GameLogosContext, TEAM_SIZE, gameStyle, isBase } from './games'
import { useImports } from './useImports'
import type { ImportedGameId } from '../shared/imports'
import { blockReason, useCollection } from './useCollection'
import type { GameId, Pokemon } from './types'

type Page = 'home' | 'teams' | 'items' | 'routes' | 'gyms' | 'rivals' | 'profile' | 'caught'
type Filter = 'all' | 'sv' | 'za' | 'both' | 'only-sv' | 'only-za' | ImportedGameId

type FilterDef = { label: string; match: (p: Pokemon) => boolean }

const has = (p: Pokemon, game: GameId) => p.games.includes(game)

const BASE_FILTERS: Partial<Record<Filter, FilterDef>> = {
  all: { label: 'Todos', match: () => true },
  sv: { label: `Todos de ${GAMES.sv.name}`, match: (p) => has(p, 'sv') },
  za: { label: `Todos de ${GAMES.za.name}`, match: (p) => has(p, 'za') },
  both: { label: 'Nos dois', match: (p) => has(p, 'sv') && has(p, 'za') },
  'only-sv': { label: `Só ${GAMES.sv.name}`, match: (p) => has(p, 'sv') && !has(p, 'za') },
  'only-za': { label: `Só ${GAMES.za.name}`, match: (p) => has(p, 'za') && !has(p, 'sv') },
}

export default function App({ username, onLogout }: { username: string; onLogout: () => void }) {
  const [basePokemon, setPokemon] = useState<Pokemon[]>([])
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState<Page>('home')
  const [chosenTeamGame, setTeamGame] = useState<GameId>('sv')
  const [filter, setFilter] = useState<Filter>('all')
  const [types, setTypes] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Pokemon | null>(null)
  const [adding, setAdding] = useState<{ pokemon: Pokemon; game: GameId } | null>(null)
  const { teams, add, remove, move, clearGame, builds, setBuild, evolve, dbError, retry } = useCollection()

  const { base, loaded, setBase, imported, importError, reload, importGame, saveLogo, deleteGame } = useImports()
  const { progress, save: saveProgress, progressError } = useProgress()
  const { marks, pcBuilds, setMark, marksError } = useMarks()
  const [chosenMarkGame, setMarkGame] = useState<GameId | null>(null)
  const [situation, setSituation] = useState<'all' | 'caught' | 'seen' | 'unseen'>('all')
  const [importing, setImporting] = useState<{ confirming?: ImportedGameId } | null>(null)

  const gameIds = useMemo<GameId[]>(() => {
    const ids: GameId[] = [...BASE_GAMES.filter((g) => base.includes(g)), ...imported.map((g) => g.id)]
    return ids.length ? ids : BASE_GAMES // sem nenhum jogo o app não teria o que mostrar
  }, [base, imported])
  const teamGame = gameIds.includes(chosenTeamGame) ? chosenTeamGame : gameIds[0]

  const gameLogos = useMemo(() => Object.fromEntries(imported.flatMap((g) => (g.logo ? [[g.id, g.logo]] : []))), [imported])

  // a Pokédex do app mais a de cada jogo importado
  const pokemon = useMemo(() => {
    if (!basePokemon.length || !imported.length) return basePokemon
    const all = new Map(basePokemon.map((p) => [p.id, p]))
    for (const game of imported) {
      for (const entry of game.dex) {
        const current = all.get(entry.id)
        all.set(entry.id, current ? { ...current, games: [...current.games, game.id] } : { ...entry, games: [game.id] })
      }
    }
    return [...all.values()].sort((a, b) => a.id - b.id)
  }, [basePokemon, imported])

  // quem vem do PC volta como foi: nível, natureza, status e golpes
  const takeFromPc = (pokemon: Pokemon, game: GameId) => {
    const stored = pcBuilds[game]?.[pokemon.id]
    if (!stored || blockReason(pokemon, game, teams[game])) return false
    add(pokemon, game)
    setBuild(game, pokemon.id, stored)
    setMark(game, pokemon.id, 'caught', null)
    return true
  }
  const addToTeam = (pokemon: Pokemon, game: GameId) => { if (!takeFromPc(pokemon, game)) add(pokemon, game) }

  // o inicial escolhido entra no time; o anterior (ou uma evolução dele) sai
  const pickStarter = (game: GameId, id: number) => {
    const mine = progress[game] ?? NO_PROGRESS
    const starter = byId.get(id)
    if (!starter) return
    if (mine.starter && mine.starter !== id) {
      for (const old of starterLine(game, mine.starter)) remove(old, game)
    }
    saveProgress(game, { ...mine, starter: id })
    if (!starterLine(game, id).some((member) => teams[game].includes(member))) {
      if (!takeFromPc(starter, game)) {
        add(starter, game)
        setBuild(game, id, { ...DEFAULT_BUILD, level: 5 })
      }
    }
  }

  // só os filtros dos jogos habilitados
  const needs: Partial<Record<Filter, GameId[]>> = { sv: ['sv'], za: ['za'], both: ['sv', 'za'], 'only-sv': ['sv', 'za'], 'only-za': ['sv', 'za'] }
  const inGames = pokemon.filter((p) => p.games.some((g) => gameIds.includes(g)))
  const filters: Partial<Record<Filter, FilterDef>> = {
    ...Object.fromEntries(Object.entries(BASE_FILTERS).filter(([key]) => (needs[key as Filter] ?? []).every((g) => gameIds.includes(g)))),
    ...Object.fromEntries(imported.map(({ id }) => [id, { label: GAMES[id].name, match: (p: Pokemon) => has(p, id) }])),
  }

  const removeGame = async (game: ImportedGameId) => {
    await deleteGame(game)
    clearGame(game)
    if (teamGame === game) setTeamGame('sv')
    if (filter === game) setFilter('all')
    setSelected(null)
  }

  useEffect(() => {
    setError('')
    loadPokemon().then(setPokemon).catch((e: Error) => setError(e.message))
  }, [attempt])

  const byId = useMemo(() => new Map(pokemon.map((p) => [p.id, p])), [pokemon])

  // jogos em andamento: com time, marcas ou progresso no perfil
  const started = gameIds.filter((g) => teams[g].length || Object.keys(marks[g] ?? {}).length || progress[g])
  const playing = started.length ? started : gameIds
  const filtered = page !== 'caught' ? gameIds.find((g) => g === filter) : undefined
  const wanted = filtered ?? chosenMarkGame ?? started.find((g) => !isBase(g)) ?? playing[0]
  const markGame = (page === 'caught' ? playing : gameIds).includes(wanted) ? wanted : playing[0]
  const statusOf = (id: number) => (teams[markGame].includes(id) ? 'caught' : marks[markGame]?.[id])
  const inSituation = (p: Pokemon) => {
    const wantedStatus = page === 'caught' ? 'caught' : situation
    if (wantedStatus === 'all') return true
    return p.games.includes(markGame) && (wantedStatus === 'unseen' ? !statusOf(p.id) : statusOf(p.id) === wantedStatus)
  }

  const term = search.trim().toLowerCase()
  const visible = inGames.filter(
    (p) =>
      (page === 'caught' || (filters[filter]?.match(p) ?? true)) &&
      inSituation(p) &&
      types.every((t) => p.types.includes(t)) &&
      (!term || p.name.toLowerCase().includes(term) || String(p.id) === term),
  )

  const pages: Record<Page, string> = {
    home: 'Pokédex',
    teams: 'Meus times',
    items: 'Itens',
    routes: 'Rotas',
    gyms: 'Ginásios', rivals: 'Rivais',
    profile: 'Perfil',
    caught: 'Capturados',
  }

  return (
    <GameIdsContext.Provider value={gameIds}>
    <GameLogosContext.Provider value={gameLogos}>
      <header className="topbar">
        <div className="lights" aria-hidden="true">
          <span className="lens" />
          <span className="led red" />
          <span className="led yellow" />
          <span className="led green" />
        </div>
        <h1>Pokédex Times</h1>
        <nav>
          {(Object.keys(pages) as Page[]).filter((key) => key !== 'profile').map((key) => (
            <button key={key} className={page === key ? 'active' : ''} onClick={() => setPage(key)}>
              {pages[key]}
            </button>
          ))}
        </nav>
        <div className="counts">
          {/* abre ao passar o mouse ou ao clicar (foco) */}
          <div className="team-count">
            <button aria-haspopup="true" onClick={(e) => e.currentTarget.focus()}>Pokémon time ▾</button>
            <ul>
              {gameIds.map((game) => (
                <li key={game} className={isBase(game) ? game : 'imported'} style={gameStyle(game)}>{GAMES[game].name}: {teams[game].length}/6</li>
              ))}
            </ul>
          </div>
          <button className={page === 'profile' ? 'active' : ''} onClick={() => setPage('profile')}>{pages.profile}</button>
          <button className="icon" onClick={() => setImporting({})} aria-label="Importar jogo" title="Importar jogo">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" />
            </svg>
          </button>
          <button onClick={onLogout}>Sair ({username})</button>
        </div>
      </header>

      <main>
        {dbError && (
          <p className="notice" role="alert">
            {dbError} <button onClick={retry}>Tentar de novo</button>
          </p>
        )}
        {importError && (
          <p className="notice" role="alert">
            {importError} <button onClick={reload}>Tentar de novo</button>
          </p>
        )}
        {error && (
          <p className="notice">
            {error} <button onClick={() => setAttempt((a) => a + 1)}>Tentar de novo</button>
          </p>
        )}
        {!error && (pokemon.length === 0 || !loaded) && !importError && <p className="notice">Carregando pokémon da PokéAPI…</p>}

        {page === 'profile' && <Profile key={gameIds.join()} username={username} imported={imported} progress={progress} onSave={saveProgress} error={progressError} byId={byId} onStarter={pickStarter} />}

        {page === 'items' && <Items progress={progress} onSave={saveProgress} key={gameIds.join()} />}

        {page === 'routes' && <RouteMarks.Provider value={{ marks, teams, setMark }}><Routes progress={progress} onSave={saveProgress} key={gameIds.join()} byId={byId} onOpen={setSelected} /></RouteMarks.Provider>}

        {pokemon.length > 0 && page === 'gyms' && <Gyms progress={progress} key={gameIds.join()} imported={imported} byId={byId} teams={teams} builds={builds} onOpen={setSelected} />}
        {pokemon.length > 0 && page === 'rivals' && <Rivals progress={progress} key={gameIds.join()} imported={imported} byId={byId} teams={teams} builds={builds} onOpen={setSelected} />}

        {pokemon.length > 0 && page === 'teams' && (
          <>
            <div className="team-tabs" role="tablist" aria-label="Jogo">
              {gameIds.map((game) => (
                <button key={game} role="tab" aria-selected={teamGame === game} style={gameStyle(game)} className={`${isBase(game) ? game : 'imported'}${teamGame === game ? ' active' : ''}`} onClick={() => setTeamGame(game)}>
                  {GAMES[game].name} <small>{teams[game].length}/{TEAM_SIZE}</small>
                </button>
              ))}
              {!isBase(teamGame) && (
                <button className="remove" onClick={() => setImporting({ confirming: teamGame as ImportedGameId })}>Excluir {GAMES[teamGame].name}</button>
              )}
            </div>
            <TeamAdvice onCapture={(pokemon) => {
              setMark(teamGame, pokemon.id, 'caught')
              // com vaga, abre a mesma janela de adicionar (natureza e nível)
              if (!blockReason(pokemon, teamGame, teams[teamGame])) setAdding({ pokemon, game: teamGame })
            }} marks={marks[teamGame]} key={`advice-${teamGame}`} game={teamGame} team={teams[teamGame]} byId={byId} imported={imported} progress={progress[teamGame]} onOpen={setSelected} />
            <TeamPanel key={teamGame} game={teamGame} teams={teams} builds={builds} byId={byId} onRemove={remove} onMove={move} onOpen={setSelected} onBuild={setBuild} onEvolve={(game, from, to) => { evolve(game, from, to); setMark(game, from, 'seen', null) }} dbError={dbError} onSendToPc={(id, game) => { setMark(game, id, 'caught', builds[game][id] ?? DEFAULT_BUILD); remove(id, game) }} />
          </>
        )}

        {pokemon.length > 0 && page !== 'teams' && page !== 'items' && page !== 'routes' && page !== 'gyms' && page !== 'rivals' && page !== 'profile' && (
          <>
            <div className="filters">
              <input
                type="search"
                placeholder="Buscar por nome ou número"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <TypeFilter selected={types} onChange={setTypes} />
              {page !== 'caught' && (
                <select value={situation} onChange={(e) => setSituation(e.target.value as typeof situation)} aria-label="Situação">
                  <option value="all">Vistos ou não</option>
                  <option value="caught">Capturados</option>
                  <option value="seen">Vistos, sem capturar</option>
                  <option value="unseen">Ainda não vistos</option>
                </select>
              )}
              {page !== 'caught' && <div className="chips">
                {(Object.keys(filters) as Filter[]).map((key) => (
                  <button key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>
                    {filters[key]!.label} <small>{inGames.filter(filters[key]!.match).length}</small>
                  </button>
                ))}
              </div>}
            </div>
            {page === 'caught' ? (
              <div className="team-tabs" role="tablist" aria-label="Jogo">
                {playing.map((game) => (
                  <button key={game} role="tab" aria-selected={markGame === game} style={gameStyle(game)} className={`${isBase(game) ? game : 'imported'}${markGame === game ? ' active' : ''}`} onClick={() => setMarkGame(game)}>
                    {GAMES[game].name}
                  </button>
                ))}
              </div>
            ) : null}
            {marksError && <p className="notice" role="alert">{marksError}</p>}
            {page === 'caught' && (
              <PcBox
                stored={inGames.filter((p) => p.games.includes(markGame) && marks[markGame]?.[p.id] === 'caught' && !teams[markGame].includes(p.id))}
                builds={pcBuilds[markGame] ?? {}}
                teamSize={teams[markGame].length}
                onReturn={(pokemon) => { if (!takeFromPc(pokemon, markGame)) setAdding({ pokemon, game: markGame }) }}
                onOpen={setSelected}
              />
            )}
            <p className="result">{visible.length} pokémon</p>
            {visible.length === 0 && (
              <p className="notice">
                {page === 'caught'
                  ? 'Nenhum capturado neste jogo ainda. Marque “Capturei” nos cards da Pokédex.'
                  : 'Nenhum pokémon com esses filtros.'}
              </p>
            )}
            <div className="grid">
              {visible.map((p) => (
                <PokemonCard
                  key={p.id}
                  pokemon={p}
                  teams={teams}
                  onAdd={(pokemon, game) => { if (!takeFromPc(pokemon, game)) setAdding({ pokemon, game }) }}
                  onOpen={setSelected}
                  markGame={markGame}
                  mark={marks[markGame]?.[p.id]}
                  onMark={(mark) => setMark(markGame, p.id, mark)}
                />
              ))}
            </div>
          </>
        )}
      </main>

      {importing && (
        <ImportDialog
          base={base}
          onBase={setBase}
          imported={imported}
          confirming={importing.confirming}
          onImport={importGame}
          onLogo={saveLogo}
          onDelete={removeGame}
          onPlay={(game) => { setImporting(null); setTeamGame(game); setPage('teams') }}
          onClose={() => setImporting(null)}
        />
      )}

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
          key={selected.id}
          pokemon={selected}
          byId={byId}
          onOpen={setSelected}
          teams={teams}
          builds={builds}
          onBuild={setBuild}
          onAdd={addToTeam}
          dbError={dbError}
          onClose={() => setSelected(null)}
        />
      )}
    </GameLogosContext.Provider>
    </GameIdsContext.Provider>
  )
}
