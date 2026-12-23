import { useEffect, useMemo, useState } from 'react'
import { dbFetch } from '../dbFetch'
import { GAMES, useGameIds } from '../games'
import type { GameId } from '../types'
import { NO_PROGRESS, type Progress } from '../progress'
import { ItemDetails, type Item } from './ItemDetails'

interface Props {
  progress: Partial<Record<GameId, Progress>>
  onSave: (game: GameId, value: Progress) => void
}

export function Items({ progress, onSave }: Props) {
  const gameIds = useGameIds()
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

  // nomes dos itens marcados como pegos nas rotas, no jogo do filtro (ou em qualquer um)
  const picked = new Set((game ? [game] : gameIds).flatMap((id) => progress[id]?.items ?? []).map((key) => key.split('|')[1]))

  const toggle = (item: Item) => {
    if (picked.has(item.name)) {
      // desmarca também o que foi marcado nas rotas, nos jogos em vista
      for (const id of game ? [game] : gameIds) {
        const mine = progress[id]
        if (mine?.items?.some((key) => key.split('|')[1] === item.name)) {
          onSave(id, { ...mine, items: mine.items.filter((key) => key.split('|')[1] !== item.name) })
        }
      }
      return
    }
    // sem jogo no filtro, vale o primeiro em que o item existe
    const target = game || gameIds.find((id) => item.locations[id]) || gameIds[0]
    const mine = progress[target] ?? NO_PROGRESS
    onSave(target, { ...mine, items: [...(mine.items ?? []), `itens|${item.name}`.slice(0, 200)] })
  }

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
          {gameIds.map((id) => (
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
          <article key={item.name} className={picked.has(item.name) ? 'card picked' : 'card'}>
            <button className="open" onClick={() => setSelected(item)} title="Ver detalhes">
              <img className="art" src={item.sprite} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
              <h3>{item.name}</h3>
            </button>
            <button className={picked.has(item.name) ? 'pick on' : 'pick'} aria-pressed={picked.has(item.name)} onClick={() => toggle(item)}>
              {picked.has(item.name) ? '✓ Pego' : 'Marcar como pego'}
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
