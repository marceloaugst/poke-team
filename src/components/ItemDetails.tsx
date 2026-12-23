import { useEffect, useRef, useState } from 'react'
import { loadItemInfo } from '../details'
import { GAMES, gameStyle, isBase, useGameIds } from '../games'
import type { GameId } from '../types'

export interface Item {
  name: string
  pocket: string
  sprite: string
  url: string
  locations: Partial<Record<GameId, string>>
}

function isOutside(e: { clientX: number; clientY: number }, el: HTMLElement) {
  const r = el.getBoundingClientRect()
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
}

export function ItemDetails({ item, onClose }: { item: Item; onClose: () => void }) {
  const gameIds = useGameIds()
  const dialog = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  const [info, setInfo] = useState<{ effect: string; description: string } | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow }
  }, [])

  useEffect(() => {
    dialog.current?.showModal()
    const slug = item.sprite.split('/').pop()?.replace(/\.png$/, '') ?? ''
    loadItemInfo(slug).then(setInfo).catch(() => setError(true))
  }, [item])

  return (
    <dialog
      ref={dialog}
      className="details item-details"
      onClose={onClose}
      onMouseDown={(e) => { pressedOutside.current = e.target === e.currentTarget && isOutside(e, e.currentTarget) }}
      onClick={(e) => {
        if (pressedOutside.current && e.target === e.currentTarget && isOutside(e, e.currentTarget)) e.currentTarget.close()
        pressedOutside.current = false
      }}
    >
      <div className="layout">
        <header>
          <img src={item.sprite} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
          <div>
            <h2>{item.name}</h2>
            <small>{item.pocket}</small>
          </div>
          <button onClick={() => dialog.current?.close()} aria-label="Fechar">✕</button>
        </header>

        <div className="info">
          <section>
            <h3>Descrição</h3>
            {error ? <p className="hint">Não foi possível carregar a descrição.</p>
              : !info ? <p className="hint">Carregando…</p>
              : <p>{info.description || 'Sem descrição.'}</p>}
          </section>
          <section>
            <h3>O que faz</h3>
            {error ? <p className="hint">Não foi possível carregar.</p>
              : !info ? <p className="hint">Carregando…</p>
              : <p>{info.effect || 'Sem efeito listado.'}</p>}
          </section>
          <section>
            <h3>Onde encontrar</h3>
            {gameIds.filter((id) => item.locations[id]).map((id) => (
              <p key={id} className={`wild ${isBase(id) ? id : 'imported'}`} style={gameStyle(id)}><strong>{GAMES[id].name}</strong>{'\n'}{item.locations[id]}</p>
            ))}
            <a href={item.url} target="_blank" rel="noreferrer">Bulbapedia</a>
          </section>
        </div>
      </div>
    </dialog>
  )
}
