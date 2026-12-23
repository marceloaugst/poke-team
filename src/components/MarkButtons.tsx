import type { Mark } from '../useMarks'

/** Olho (vi) e V verde (capturei). Quem está no time conta como capturado e não muda. */
export function MarkButtons({ name, mark, inTeam, onMark }: { name: string; mark: Mark | undefined; inTeam: boolean; onMark: (mark: Mark | null) => void }) {
  const status = inTeam ? 'caught' : mark
  return (
    <div className="marks">
      <button className={status ? 'seen on' : 'seen'} aria-pressed={status !== undefined} aria-label={`Vi ${name}`} title={status ? 'Visto' : 'Marcar como visto'} disabled={status === 'caught'} onClick={() => onMark(status ? null : 'seen')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      <button className={status === 'caught' ? 'caught on' : 'caught'} aria-pressed={status === 'caught'} aria-label={`Capturei ${name}`} title={inTeam ? 'Capturado (está no seu time)' : status === 'caught' ? 'Capturado' : 'Marcar como capturado'} disabled={inTeam} onClick={() => onMark(status === 'caught' ? 'seen' : 'caught')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m4 13 5 5L20 6" />
        </svg>
      </button>
    </div>
  )
}
