import { useEffect, useMemo, useState } from 'react'
import { dbFetch } from '../dbFetch'
import { GAMES, GAME_IDS } from '../games'
import type { GameId } from '../types'
import { ItemDetails, type Item } from './ItemDetails'

export function Items() {
  const [selected, setSelected] = useState<Item | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [status, setStatus] = useState('Carregando itens…')
  const [search, setSearch] = useState('')
  const [pocket, setPocket] = useState('')
  const [game, setGame] = useState<GameId | ''>('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setStatus('Carregando itens…')
    dbFetch('/api/items')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: { items: Item[] }) => {
        setItems(data.items)
        setStatus(data.items.length ? '' : 'Nenhum item no banco. Rode npm run db:items.')
      })
      .catch(() => setStatus('Não foi possível ler os itens do banco.'))
  }, [attempt])

  const pockets = useMemo(() => [...new Set(items.map((i) => i.pocket))], [items])
  const term = search.trim().toLowerCase()
  const visible = items.filter(
    (i) =>
      (!pocket || i.pocket === pocket) &&
      (!game || i.locations[game]) &&
      (!term || i.name.toLowerCase().includes(term)),
  )

  return (
    <>
      <div className="filters">
        <input type="search" placeholder="Buscar item" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={pocket} onChange={(e) => setPocket(e.target.value)} aria-label="Categoria">
          <option value="">Todas as categorias</option>
          {pockets.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <div className="chips">
          <button className={game === '' ? 'active' : ''} onClick={() => setGame('')}>Todos</button>
          {GAME_IDS.map((id) => (
            <button key={id} className={game === id ? 'active' : ''} onClick={() => setGame(id)}>
              {GAMES[id].name}
            </button>
          ))}
        </div>
      </div>

      {status && (
        <p className="notice">
          {status} {status.startsWith('Não foi') && <button onClick={() => setAttempt((a) => a + 1)}>Tentar de novo</button>}
        </p>
      )}
      {!status && <p className="result">{visible.length} itens</p>}

      <div className="grid items">
        {visible.map((item) => (
          <article key={item.name} className="card">
            <button className="open" onClick={() => setSelected(item)} title="Ver detalhes">
              <img className="art" src={item.sprite} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
              <h3>{item.name}</h3>
            </button>
          </article>
        ))}
      </div>

      {selected && <ItemDetails item={selected} onClose={() => setSelected(null)} />}

      {!status && (
        <p className="hint">
          Dados da <a href="https://bulbapedia.bulbagarden.net" target="_blank" rel="noreferrer">Bulbapedia</a>, sob a licença{' '}
          <a href="https://creativecommons.org/licenses/by-nc-sa/2.5/" target="_blank" rel="noreferrer">CC BY-NC-SA 2.5</a>.
        </p>
      )}
    </>
  )
}
