// Cria um usuário (ou troca a senha). A senha é digitada aqui no terminal e só o hash vai para o banco.
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { saveUser } from './auth.ts'
import { createPool } from './db.ts'

let hidden = false
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk)
    done()
  },
})
const terminal = createInterface({ input: process.stdin, output, terminal: true })

const username = (await terminal.question('Usuário: ')).trim()
process.stdout.write('Senha (não aparece na tela): ')
hidden = true
const password = await terminal.question('')
hidden = false
terminal.close()
process.stdout.write('\n')

if (username.length < 3 || password.length < 8) {
  console.error('Use um usuário com pelo menos 3 letras e uma senha com pelo menos 8 caracteres.')
  process.exit(1)
}

const pool = createPool(process.env)
try {
  await saveUser(pool, username, password)
  console.log(`Usuário "${username.toLowerCase()}" salvo.`)
} finally {
  await pool.end()
}
