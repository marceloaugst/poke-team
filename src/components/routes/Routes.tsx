import { useEffect, useState } from 'react'
import { dbFetch } from '../../dbFetch'
import type { Pokemon } from '../../types'
import { TrainerModal, type TrainerRef } from './TrainerModal'
import { TYPE_COLOR, TYPE_PT } from './labels'
import { className } from './names-pt'
import { RouteView } from './RouteView'
import type { OpponentRef, RouteSummary } from './types'

export function Routes({ byId, onOpen }: { byId: Map<number, Pokemon>; onOpen: (p: Pokemon) => void }) {
  const [routes, setRoutes] = useState<RouteSummary[]>([])
  const [status, setStatus] = useState('Carregando rotas…')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [trainer, setTrainer] = useState<TrainerRef | null>(null)
  const [opponents, setOpponents] = useState<OpponentRef[]>([])
  const [attempt, setAttempt] = useState(0)
  const [game, setGame] = useState<'sv' | 'za'>('sv')

  useEffect(() => {
    setStatus('Carregando rotas…')
    setRoutes([])
    setSelected(null)
    dbFetch(`/api/routes?game=${game}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body: { routes: RouteSummary[] }) => {
        setRoutes(body.routes)
        setStatus(body.routes.length ? '' : 'Sem dados. Rode npm run db:routes.')
      })
      .catch(() => setStatus('Não foi possível ler as rotas do banco.'))
  }, [attempt, game])

  useEffect(() => {
    if (game !== 'za') return
    dbFetch('/api/routes?royale')
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((body: { opponents: OpponentRef[] }) => setOpponents(body.opponents))
      .catch(() => setOpponents([]))
  }, [game])

  const shown = routes.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()) || r.gyms.some((g) => g.name.toLowerCase().includes(query.trim().toLowerCase())))

  return (
    <div className="routes">
      <div className="routes-list">
        <div className="game-switch" role="group" aria-label="Jogo">
          <button className={game === 'sv' ? 'on' : ''} aria-pressed={game === 'sv'} onClick={() => setGame('sv')}>Scarlet/Violet</button>
          <button className={game === 'za' ? 'on' : ''} aria-pressed={game === 'za'} onClick={() => setGame('za')}>Legends Z-A</button>
        </div>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={game === 'sv' ? 'Buscar rota ou líder' : 'Buscar zona'} aria-label="Buscar rota" />
        {status && (
          <p className="notice">
            {status} {status.startsWith('Não foi') && <button onClick={() => setAttempt((a) => a + 1)}>Tentar de novo</button>}
          </p>
        )}
        {game === 'za' && opponents.length > 0 && (
          <section className="royale">
            <h3>Z-A Royale: adversários por rank</h3>
            <ul>
              {opponents.map((o) => (
                <li key={o.id}>
                  <button className="route-card has-gym" onClick={() => setTrainer({ kind: 'royale', id: o.id })}>
                    <strong>Rank {o.rank === '???' ? 'especial' : o.rank} · {o.name}</strong>
                    <small>{className(o.className)}{o.location ? ` · ${o.location}` : ''}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <ul>
          {shown.map((r) => (
            <li key={r.id}>
              <button className={`route-card${selected === r.id ? ' selected' : ''}${r.gyms.length ? ' has-gym' : ''}`} onClick={() => setSelected(r.id)}>
                <strong>{r.name}</strong>
                <small>{r.wild} encontros · {r.items} itens</small>
                {r.gyms.map((g) => (
                  <span key={g.id} className="gym-badge" style={{ borderColor: TYPE_COLOR[g.type] }}>★ {g.name} ({TYPE_PT[g.type] ?? g.type})</span>
                ))}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="routes-detail">
        {!selected && (
          <p className="hint">
            {game === 'sv'
              ? 'Escolha uma rota para ver os Pokémon, as chances de aparecer e os itens. Rotas com ginásio mostram o líder: clique nele para ver o time.'
              : 'Escolha uma zona selvagem de Lumiose City para ver os Pokémon e quando eles aparecem. Z-A não tem ginásios: os adversários do Z-A Royale ficam na lista à esquerda, e o clique abre o time.'}
          </p>
        )}
        {selected && <RouteView id={selected} byId={byId} onOpen={onOpen} onTrainer={setTrainer} />}
      </div>
      {trainer && <TrainerModal trainer={trainer} onClose={() => setTrainer(null)} />}
    </div>
  )
}
