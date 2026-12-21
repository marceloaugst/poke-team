import { useEffect, useState } from 'react'
import { dbFetch } from '../../dbFetch'
import { TYPE_PT, sprite } from './labels'
import { TypeChip } from './TypeChip'
import { abilityName, className, moveName } from './names-pt'
import type { Gym, Member, Opponent } from './types'

/** líder de ginásio (Scarlet/Violet) ou adversário do Z-A Royale */
export interface TrainerRef { kind: 'gym' | 'royale'; id: string }

export function TrainerModal({ trainer, onClose }: { trainer: TrainerRef; onClose: () => void }) {
  const [who, setWho] = useState<{ name: string; head: React.ReactNode; team: Member[] } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setWho(null)
    setError('')
    const query = trainer.kind === 'gym' ? 'gym' : 'opponent'
    dbFetch(`/api/routes?${query}=${encodeURIComponent(trainer.id)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body: { gym?: Gym; opponent?: Opponent }) => {
        const { gym, opponent } = body
        if (gym) {
          setWho({
            name: gym.name, team: gym.team,
            head: <>Líder do Ginásio de {gym.town} · {gym.badge}º ginásio · tipo <TypeChip type={gym.type} /></>,
          })
        } else if (opponent) {
          setWho({
            name: opponent.name, team: opponent.team,
            head: <>Z-A Royale · Rank {opponent.rank === '???' ? 'especial' : opponent.rank}{opponent.className ? ` · ${/^of /i.test(opponent.className) ? 'Equipe: ' + opponent.className.replace(/^of (the )?/i, '') : className(opponent.className)}` : ''}{opponent.location ? ` · ${opponent.location}` : ''}</>,
          })
        } else throw new Error()
      })
      .catch(() => setError('Não foi possível ler o treinador.'))
  }, [trainer.kind, trainer.id])
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={trainer.kind === 'gym' ? 'Líder de Ginásio' : 'Adversário do Z-A Royale'} onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Fechar">×</button>
        {error && <p className="notice">{error}</p>}
        {!who && !error && <p className="hint">Carregando…</p>}
        {who && (
          <>
            <h2>{who.name}</h2>
            <p className="gym-head">{who.head}</p>
            <h3>Time ({who.team.length})</h3>
            <ul className="team-list">
              {who.team.map((m, i) => (
                <li key={i} className="team-member">
                  <img src={sprite(m.dex)} alt="" />
                  <div>
                    <strong>{m.name}</strong> <span className="lvl">Nv. {m.level}</span>
                    <div className="chips-row">
                      {m.types.map((t) => <TypeChip key={t} type={t} />)}
                      {m.tera && <span className="tera-chip" title="Terastaliza neste tipo">Tera: {TYPE_PT[m.tera] ?? m.tera}</span>}
                    </div>
                    {m.ability && <small>Habilidade: {abilityName(m.ability)}</small>}
                    {m.moves.length > 0 && <small className="moves">Golpes: {m.moves.map(moveName).join(', ')}</small>}
                  </div>
                </li>
              ))}
            </ul>
            <p className="hint">
              Dados da <a href="https://bulbapedia.bulbagarden.net" target="_blank" rel="noreferrer">Bulbapedia</a>, licença{' '}
              <a href="https://creativecommons.org/licenses/by-nc-sa/2.5/" target="_blank" rel="noreferrer">CC BY-NC-SA 2.5</a>.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
