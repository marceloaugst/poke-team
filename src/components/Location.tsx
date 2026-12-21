import { useEffect, useState } from 'react'
import { dbFetch } from '../dbFetch'
import type { GameId, Pokemon } from '../types'

export function Location({ pokemon, game }: { pokemon: Pokemon; game: GameId }) {
  const [text, setText] = useState('')
  const [ready, setReady] = useState(false)
  const [wild, setWild] = useState<{ text: string; url: string } | null>(null)
  const [status, setStatus] = useState('Carregando…')
  const url = `/api/location?pokemon=${pokemon.id}&game=${game}`

  useEffect(() => {
    dbFetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        setText(data.location)
        setWild(data.bulbapedia)
        setReady(true)
        setStatus('')
      })
      .catch(() => setStatus('Não foi possível ler o banco.'))
  }, [url])

  const save = async () => {
    setStatus('Salvando…')
    try {
      const response = await dbFetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location: text }),
      })
      setStatus(response.ok ? 'Salvo no banco.' : 'Não foi possível salvar.')
    } catch {
      setStatus('Não foi possível salvar.')
    }
  }

  return (
    <section>
      <h3>Onde encontrar</h3>
      {wild ? (
        <>
          <p className="wild">{wild.text}</p>
          <p className="hint">
            Fonte:{' '}
            <a href={wild.url} target="_blank" rel="noreferrer">Bulbapedia</a>{' '}
            (<a href="https://creativecommons.org/licenses/by-nc-sa/2.5/" target="_blank" rel="noreferrer">CC BY-NC-SA 2.5</a>).
            Use o campo abaixo para a sua anotação.
          </p>
        </>
      ) : (
        <p className="hint">
          Sem dados da Bulbapedia para este jogo. Consulte na{' '}
          <a
            href={`https://bulbapedia.bulbagarden.net/w/index.php?search=${encodeURIComponent(`${pokemon.name} (Pokémon)`)}`}
            target="_blank"
            rel="noreferrer"
          >
            Bulbapedia
          </a>{' '}
          e anote aqui.
        </p>
      )}
      <div className="location">
        <input
          value={text}
          maxLength={500}
          disabled={!ready}
          placeholder="Rota ou área"
          onChange={(e) => {
            setText(e.target.value)
            setStatus('')
          }}
        />
        <button disabled={!ready} onClick={save}>Salvar</button>
      </div>
      <p className="hint" role="status">{status}</p>
    </section>
  )
}
