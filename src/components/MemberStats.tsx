import { GRADES, rateStats } from '../advice'
import type { Build } from '../../shared/build'
import type { Nature } from '../details'

interface Props {
  id: number
  base: Record<string, number>
  natures: Nature[]
  build: Build
  onBuild: (build: Build) => void
  /** jogo anterior a Scarlet (importado) */
  classic: boolean
}

/** Status editáveis, a avaliação e o que falta para ficar bom. */
export function MemberStats({ id, base, natures, build, onBuild, classic }: Props) {
  const rating = rateStats(id, base, build, natures, classic)
  if (!rating) return null
  const typed = Boolean(build.stats)

  const setStat = (key: string, value: number) => {
    if (!Number.isInteger(value) || value < 1 || value > 999) return
    const values = Object.fromEntries(rating.rows.map((row) => [row.key, row.value]))
    onBuild({ ...build, stats: { level: build.level, nature: build.nature, values: { ...values, [key]: value } } })
  }

  return (
    <section>
      <h3>Status no nível {rating.level}</h3>
      <p className={`verdict grade-${rating.grade}`}>Treino: {GRADES[rating.grade]}</p>
      {/* duas fileiras de três, na ordem HP, Ataque, Defesa / Atq. Esp., Def. Esp., Velocidade */}
      <ul className="stat-grid">
        {rating.rows.map((row) => (
          <li key={row.key}>
            <strong>{row.name}</strong>
            <div>
              {/* a chave recria o campo quando o valor muda por fora (nível ou natureza), sem tirar o foco ao digitar */}
              <input
                key={`${build.level}-${build.nature}`}
                type="number"
                min={1}
                max={999}
                defaultValue={row.value}
                aria-label={row.name}
                onChange={(e) => setStat(row.key, e.target.valueAsNumber)}
              />
              <span className={row.target === null ? '' : row.ok ? 'ok' : 'low'}>
                {row.target === null ? 'sem meta' : `${row.ok ? '✓' : '✗'} meta ${row.target}`}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {rating.tips.length > 0 ? (
        <>
          <p><strong>O que falta para ficar bom:</strong></p>
          <ul>{rating.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
        </>
      ) : (
        <p>Não falta nada nos status que importam para ele.</p>
      )}
      <p>
        {typed ? 'Valores a partir dos que você digitou; sobem com o nível e a natureza. ' : 'Valores calculados (IV 31, sem treino). Digite os que aparecem no seu jogo. '}
      </p>
    </section>
  )
}
