import { useEffect, useRef, useState } from 'react'
import { IMPORTABLE, IMPORTABLE_IDS, IMPORT_STEPS, BUILT_IN, CONSOLES, type ImportedGameId, type ImportStep } from '../../shared/imports'
import type { ImportedGame } from '../useImports'
import { readLogo } from '../logo'
import type { BaseGameId } from '../types'

interface Props {
  /** jogos prontos já habilitados */
  base: BaseGameId[]
  onBase: (game: BaseGameId, enabled: boolean) => Promise<void>
  imported: ImportedGame[]
  /** abre já pedindo a confirmação de exclusão deste jogo */
  confirming?: ImportedGameId
  onImport: (game: ImportedGameId, onStep: (step: ImportStep, count?: number) => void, logo?: string) => Promise<void>
  onLogo: (game: ImportedGameId, logo: string) => Promise<void>
  onDelete: (game: ImportedGameId) => Promise<void>
  onPlay: (game: ImportedGameId) => void
  onClose: () => void
}

const FOUND: Record<ImportStep, string> = { dex: 'pokémon', routes: 'locais', items: 'itens', gyms: 'ginásios' }

export function ImportDialog({ base, onBase, imported, confirming, onImport, onLogo, onDelete, onPlay, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [game, setGame] = useState<ImportedGameId | null>(null) // jogo sendo importado
  const [current, setCurrent] = useState<ImportStep>('dex')
  const [counts, setCounts] = useState<Partial<Record<ImportStep, number>>>({})
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState<ImportedGameId | null>(confirming ?? null)
  const [busy, setBusy] = useState(false)
  const [builtIn, setBuiltIn] = useState<BaseGameId | ''>('')
  const [choice, setChoice] = useState<ImportedGameId | ''>(confirming ?? '')
  const existing = imported.find((g) => g.id === choice)
  const has = Boolean(existing)
  const [logo, setLogo] = useState('') // imagem escolhida agora
  const [saved, setSaved] = useState(false)
  const preview = logo || existing?.logo

  const pickLogo = async (file?: File) => {
    setError('')
    setSaved(false)
    setLogo('')
    if (!file) return
    try {
      setLogo(await readLogo(file))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const changeLogo = async (id: ImportedGameId) => {
    setBusy(true)
    setError('')
    try {
      await onLogo(id, logo)
      setSaved(true)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  const working = busy || (game !== null && !done && !error)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const start = async (id: ImportedGameId) => {
    setGame(id)
    setCounts({})
    setDone(false)
    setError('')
    try {
      await onImport(id, (step, count) => {
        setCurrent(step)
        if (count !== undefined) setCounts((c) => ({ ...c, [step]: count }))
      }, logo || undefined)
      setDone(true)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const toggleBase = async (id: BaseGameId) => {
    setBusy(true)
    setError('')
    try {
      await onBase(id, !base.includes(id))
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  const remove = async (id: ImportedGameId) => {
    setBusy(true)
    setError('')
    try {
      await onDelete(id)
      setRemoving(null)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <dialog
      ref={dialog}
      className="details import-dialog"
      aria-label="Importar jogo"
      onClose={onClose}
      onCancel={(e) => { if (working) e.preventDefault() }}
      onClick={(e) => { if (e.target === e.currentTarget && !working) e.currentTarget.close() }}
    >
      <div>
        <header>
          <h2>{game ? `Importar ${IMPORTABLE[game].name}` : 'Qual jogo você quer jogar?'}</h2>
          <button disabled={working} onClick={() => dialog.current?.close()} aria-label="Fechar">✕</button>
        </header>

        {!game && !removing && (
          <form className="import-form" onSubmit={(e) => { e.preventDefault(); if (builtIn) toggleBase(builtIn); else if (choice) start(choice) }}>
            <select
              value={builtIn || choice}
              onChange={(e) => {
                const ready = BUILT_IN.find(([id]) => id === e.target.value)?.[0]
                setBuiltIn(ready ?? '')
                setChoice(ready ? '' : (e.target.value as ImportedGameId))
                setLogo('')
                setSaved(false)
              }}
              aria-label="Jogo"
            >
              <option value="" disabled>Selecione um jogo</option>
              {CONSOLES.map((console) => (
                <optgroup key={console} label={console}>
                  {IMPORTABLE_IDS.filter((id) => IMPORTABLE[id].console === console).map((id) => (
                    <option key={id} value={id}>{IMPORTABLE[id].name}{imported.some((g) => g.id === id) ? ' ✓ importado' : ''}</option>
                  ))}
                  {console === 'Switch' && BUILT_IN.map(([id, name]) => <option key={id} value={id}>{name}{base.includes(id) ? ' ✓ habilitado' : ''}</option>)}
                </optgroup>
              ))}
            </select>
            <label className="import-logo">
              Logo do jogo (opcional)
              {/* a chave limpa o arquivo escolhido quando o jogo muda */}
              <input key={choice} type="file" accept="image/*" disabled={!choice} onChange={(e) => pickLogo(e.target.files?.[0])} />
            </label>
            {preview && <img className="logo-preview" src={preview} alt="Logo escolhida" />}
            {saved && <p className="hint" role="status">Logo salva.</p>}
            <div className="import-actions">
              {has && logo && !saved && <button type="button" disabled={busy} onClick={() => changeLogo(choice as ImportedGameId)}>Salvar logo</button>}
              <button type="submit" disabled={busy || (!choice && !builtIn)}>
                {builtIn ? (base.includes(builtIn) ? 'Ocultar' : 'Habilitar') : has ? 'Atualizar' : 'Importar'}
              </button>
              {has && <button type="button" className="remove" onClick={() => setRemoving(choice as ImportedGameId)}>Excluir</button>}
            </div>
          </form>
        )}

        {!game && removing && (
          <>
            <p>Excluir <strong>{IMPORTABLE[removing].name}</strong>? O time e as anotações deste jogo também serão apagados.</p>
            <p className="import-actions">
              <button className="remove" disabled={busy} onClick={() => remove(removing)}>{busy ? 'Excluindo…' : 'Sim, excluir'}</button>
              <button disabled={busy} onClick={() => setRemoving(null)}>Cancelar</button>
            </p>
          </>
        )}

        {game && (
          <ol className="import-steps" role="status">
            {IMPORT_STEPS.map(([step, label]) => {
              const count = counts[step]
              const state = count !== undefined ? 'ok' : step === current ? (error ? 'fail' : 'running') : 'waiting'
              return (
                <li key={step} className={state}>
                  <span className="mark" aria-hidden="true">{state === 'ok' ? '✓' : state === 'fail' ? '✕' : ''}</span>
                  {label}{state === 'running' && '…'}
                  {count !== undefined && <small>{count} {FOUND[step]}</small>}
                </li>
              )
            })}
          </ol>
        )}

        {error && <p className="notice" role="alert">{error}</p>}
        {game && error && (
          <p className="import-actions">
            <button onClick={() => start(game)}>Tentar de novo</button>
            <button onClick={() => { setGame(null); setError('') }}>Voltar</button>
          </p>
        )}
        {game && done && (
          <p className="import-actions">
            <strong>{IMPORTABLE[game].name} habilitado em Meus times!</strong>
            <button onClick={() => onPlay(game)}>Montar meu time</button>
          </p>
        )}
        {working && !busy && <p className="hint">Leva alguns segundos. Deixe esta janela aberta.</p>}
      </div>
    </dialog>
  )
}
