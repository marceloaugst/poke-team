import { useEffect, useState } from 'react'
import { dbFetch } from '../../dbFetch'
import type { Pokemon } from '../../types'
import { TYPE_PT, versionTag } from './labels'
import { Mon } from './Mon'
import { TypeChip } from './TypeChip'
import { itemName, itemNote, specialNote } from './names-pt'
import type { TrainerRef } from './TrainerModal'
import { WildSv } from './WildSv'
import { WildZa } from './WildZa'
import type { RouteDetail, Wild, ZaWild } from './types'
import { RouteGame } from './marks'
import { NO_PROGRESS, type Progress } from '../../progress'
import type { GameId } from '../../types'

interface Props {
  id: string
  byId: Map<number, Pokemon>
  onOpen: (p: Pokemon) => void
  onTrainer: (trainer: TrainerRef) => void
  progress: Partial<Record<GameId, Progress>>
  onSave: (game: GameId, value: Progress) => void
}

export function RouteView({ id, byId, onOpen, onTrainer, progress, onSave }: Props) {
  const [route, setRoute] = useState<RouteDetail | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setRoute(null)
    setError('')
    dbFetch(`/api/routes?id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body: { route: RouteDetail }) => setRoute(body.route))
      .catch(() => setError('Não foi possível ler a rota.'))
  }, [id])

  if (error) return <p className="notice">{error}</p>
  if (!route) return <p className="hint">Carregando…</p>
  return (
    <RouteGame.Provider value={route.game}>
      <div className="route-detail">
        <h2>{route.name}</h2>
        {route.gyms.length > 0 && (
          <p className="gym-line">
            {route.gyms.map((g) => (
              <button key={g.id} className="gym-leader" onClick={() => onTrainer({ kind: 'gym', id: g.id })}>
                ★ {g.name} · Ginásio de {g.town} <TypeChip type={g.type} />
              </button>
            ))}
          </p>
        )}
  
        {route.special.length > 0 && (
          <section>
            <h3>Lendários, Titãs e encontros especiais ({route.special.length})</h3>
            <ul className="mon-list">
              {route.special.map((s, i) => (
                <Mon key={i} dex={s.dex} name={s.name} byId={byId} onOpen={onOpen}>
                  <div className="chips-row">
                    {s.types.map((t) => <TypeChip key={t} type={t} />)}
                    {s.level > 0 && <span className="lvl">Nv. {s.level}</span>}
                    {s.tera && <span className="tera-chip">Tera: <TypeChip type={s.tera} /></span>}
                  </div>
                  {s.note && <small>{specialNote(s.note)}</small>}
                </Mon>
              ))}
            </ul>
          </section>
        )}
  
        {route.tera.length > 0 && (
          <section>
            <h3>Pokémon Tera ({route.tera.length})</h3>
            <ul className="mon-list">
              {route.tera.map((t, i) => (
                <Mon key={i} dex={t.dex} name={t.name} form={t.form} byId={byId} onOpen={onOpen}>
                  <div className="chips-row">
                    {t.types.map((x) => <TypeChip key={x} type={x} />)}
                    <span className="lvl">Nv. {t.levels}</span>
                    {t.tera && <span className="tera-chip">Tera: <TypeChip type={t.tera} /></span>}
                  </div>
                  {t.where && t.where !== 'Fixed' && <small>{t.where}</small>}
                </Mon>
              ))}
            </ul>
          </section>
        )}
  
        {route.game === 'za'
          ? <WildZa wild={route.wild as ZaWild[]} byId={byId} onOpen={onOpen} />
          : <WildSv wild={route.wild as Wild[]} byId={byId} onOpen={onOpen} />}
  
        {route.fixed.length > 0 && (
          <section>
            <h3>Encontros fixos ({route.fixed.length})</h3>
            <details>
              <summary>Mostrar</summary>
              <ul className="mon-list">
                {route.fixed.map((f, i) => (
                  <Mon key={i} dex={f.dex} name={f.name} form={f.form} byId={byId} onOpen={onOpen}>
                    <div className="chips-row">
                      {f.types.map((t) => <TypeChip key={t} type={t} />)}
                      <span className="lvl">Nv. {f.levels}</span>
                      {versionTag(f.scarlet, f.violet) && <span className="ver">{versionTag(f.scarlet, f.violet)}</span>}
                    </div>
                    {f.where && f.where !== 'Fixed' && <small>{f.where}</small>}
                  </Mon>
                ))}
              </ul>
            </details>
          </section>
        )}
  
        <section>
          <h3>Itens ({route.items.length})</h3>
          {!route.items.length && <p className="hint">Nenhum item listado.</p>}
          <ul className="item-list">
            {route.items.map((item, i) => {
              // itens repetidos na mesma rota são marcados um a um
              const twin = route.items.slice(0, i).filter((other) => other.name === item.name && other.note === item.note).length
              const key = `${route.id}|${item.name}|${twin}|${item.note}`.slice(0, 200)
              const mine = progress[route.game] ?? NO_PROGRESS
              const picked = mine.items?.includes(key) ?? false
              const toggle = () => onSave(route.game, { ...mine, items: picked ? mine.items!.filter((k) => k !== key) : [...(mine.items ?? []), key] })
              return (
              <li
                key={i}
                className={picked ? 'route-item pickable picked' : 'route-item pickable'}
                role="button"
                tabIndex={0}
                aria-pressed={picked}
                onClick={toggle}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle() } }}
              >
                {item.sprite ? <img src={item.sprite} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} /> : <span className="no-sprite" />}
                <div>
                  <strong>{itemName(item.name)}{item.qty > 1 ? ` ×${item.qty}` : ''}</strong>
                  {item.hidden && <span className="ver">oculto</span>}
                  {versionTag(item.scarlet, item.violet) && <span className="ver">{versionTag(item.scarlet, item.violet)}</span>}
                  {item.note && <small>{itemNote(item.note)}</small>}
                  {picked && <span className="defeated-tag">✓ Pego</span>}
                </div>
              </li>
              )
            })}
          </ul>
        </section>
  
        <p className="hint">
          Dados da <a href="https://bulbapedia.bulbagarden.net" target="_blank" rel="noreferrer">Bulbapedia</a>, licença{' '}
          <a href="https://creativecommons.org/licenses/by-nc-sa/2.5/" target="_blank" rel="noreferrer">CC BY-NC-SA 2.5</a>.
          {route.game === 'sv' ? ' As chances são as da Bulbapedia para o jogo base (sem DLC).' : ''}
        </p>
      </div>
    </RouteGame.Provider>
  )
}
