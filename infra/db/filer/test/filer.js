// Kjører den ekte Supabase-klienten mot tjenesten, slik nettsiden gjør.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { createFileServer, safePath, validPath } from '../server.js'

const secret = 'hemmelig'
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const token = (claims, key = secret, alg = 'HS256') => {
  const body = `${b64({ alg })}.${b64({ exp: Date.now() / 1000 + 60, ...claims })}`
  return `${body}.${createHmac('sha256', key).update(body).digest('base64url')}`
}
const root = mkdtempSync(join(tmpdir(), 'soy-filer-'))
const servers = []
async function start(options) {
  const server = createFileServer({ root, secret, maxBytes: 1024 * 1024, minFreeBytes: 0, ...options })
  servers.push(server)
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return `http://127.0.0.1:${server.address().port}`
}
let base
// Klienten legger på /storage/v1, som nginx fjerner i drift.
const client = (jwt, url = base) => createClient('http://x.test/api', 'anon', {
  auth: { persistSession: false },
  accessToken: async () => jwt,
  global: { fetch: (u, o) => fetch(String(u).replace('http://x.test/api/storage/v1', url), o) },
}).storage
const user = token({ role: 'authenticated' })
const disk = (p) => join(root, 'filer', p)

before(async () => { base = await start() })
after(() => { servers.forEach((s) => { s.close(); s.closeAllConnections() }); rmSync(root, { recursive: true }) })

test('laster opp og sletter, med svar klienten forstår', async () => {
  const content = Buffer.alloc(300_000, 'æ')
  const { data, error } = await client(user).from('gallery').upload('1-a_b.jpg', new File([content], 'x.jpg', { type: 'image/jpeg' }))
  assert.equal(error, null)
  assert.equal(data.fullPath, 'gallery/1-a_b.jpg')
  assert.deepEqual(readFileSync(disk('gallery/1-a_b.jpg')), content)
  const removed = await client(user).from('gallery').remove(['1-a_b.jpg', 'finnes-ikke.jpg'])
  assert.equal(removed.error, null)
  assert.equal(removed.data.length, 1)
  assert.equal(existsSync(disk('gallery/1-a_b.jpg')), false)
})

test('undermapper og Blob uten filnavn virker, som i Mediabank', async () => {
  const { error } = await client(user).from('media').upload('previews/1.jpg', new Blob(['x']), { contentType: 'image/jpeg' })
  assert.equal(error, null)
  assert.equal(readFileSync(disk('media/previews/1.jpg'), 'utf8'), 'x')
})

test('overskriver bare med upsert', async () => {
  const b = client(user).from('hero')
  await b.upload('h.jpg', new Blob(['en']))
  const { error } = await b.upload('h.jpg', new Blob(['to']))
  assert.equal(error.message, 'Fila finnes allerede')
  assert.equal(readFileSync(disk('hero/h.jpg'), 'utf8'), 'en')
  assert.equal((await b.upload('h.jpg', new Blob(['to']), { upsert: true })).error, null)
  assert.equal(readFileSync(disk('hero/h.jpg'), 'utf8'), 'to')
})

test('avviser alle som ikke er logget inn', async () => {
  const bad = {
    anon: token({ role: 'anon' }),
    'feil nøkkel': token({ role: 'authenticated' }, 'annen'),
    utløpt: token({ role: 'authenticated', exp: 1 }),
    'uten utløp': token({ role: 'authenticated', exp: undefined }),
    'alg none': token({ role: 'authenticated' }, secret, 'none'),
    tull: 'a.b.c',
  }
  for (const [name, jwt] of Object.entries(bad)) {
    const up = await client(jwt).from('gallery').upload('nei.jpg', new Blob(['x']))
    assert.ok(up.error, name)
    assert.ok((await client(jwt).from('hero').remove(['h.jpg'])).error, name)
  }
  assert.equal(existsSync(disk('gallery/nei.jpg')), false)
  assert.equal(existsSync(disk('hero/h.jpg')), true)
})

test('sletter eldre filer med uvanlige navn, men ikke utenfor bøtta', async () => {
  mkdirSync(disk('presskit'), { recursive: true })
  for (const name of ['Rider (1).pdf', 'æøå & co.pdf', '.gammel']) {
    writeFileSync(disk(`presskit/${name}`), 'x')
    const { data, error } = await client(user).from('presskit').remove([name])
    assert.equal(error, null, name)
    assert.equal(data.length, 1, name)
    assert.equal(existsSync(disk(`presskit/${name}`)), false, name)
  }
  for (const p of ['../hero/h.jpg', 'a/../../hero/h.jpg', '..', '.', '', '/etc/passwd', 'a//b', 'a\\b', 'a\0b', null, 1]) {
    assert.equal(safePath(p), false, String(p))
  }
})

test('tar imot vanlige filtyper fra mobil og kamera', async () => {
  for (const type of ['jfif', 'heif', 'HEIC', '3gp', 'avi']) {
    assert.equal((await client(user).from('media').upload(`type.${type}`, new Blob(['x']))).error, null, type)
  }
})

test('avviser farlige navn, filtyper og bøtter', async () => {
  for (const p of ['../x.jpg', 'a/../../x.jpg', '.skjult.jpg', 'a//b.jpg', 'a\\b.jpg', '', 'a%2f..jpg', 'a\0.jpg']) assert.equal(validPath(p), false, p)
  const b = client(user)
  for (const p of ['x.html', 'x.js', 'x.jpg.htm', 'xhtml', 'x.xml']) assert.ok((await b.from('gallery').upload(p, new Blob(['x']))).error, p)
  assert.ok((await b.from('ukjent').upload('x.jpg', new Blob(['x']))).error)
  assert.ok((await b.from('gallery').remove(['../hero/h.jpg'])).error)
  const raw = await fetch(`${base}/object/gallery/%2e%2e%2fx.jpg`, { method: 'POST', body: 'x', headers: { authorization: `Bearer ${user}` } })
  assert.equal(raw.status, 400)
  assert.equal(existsSync(disk('hero/h.jpg')), true)
})

test('stopper for store filer og full disk, og rydder etter seg', async () => {
  const big = await client(user).from('media').upload('stor.mp4', new Blob([Buffer.alloc(1024 * 1024 + 10)]))
  assert.match(big.error.message, /større enn 1 MB/)
  const full = await start({ minFreeBytes: Number.MAX_SAFE_INTEGER })
  assert.match((await client(user, full).from('media').upload('a.mp4', new Blob(['x']))).error.message, /lite plass/)
  assert.equal(existsSync(disk('media/stor.mp4')), false)
  assert.deepEqual(readdirSync(join(root, 'tmp')), [])
})

test('avbrutt opplasting etterlater ingenting', async () => {
  const stop = new AbortController()
  const body = new ReadableStream({ async pull(c) {
    // Må stoppe selv: fetch avslutter ikke strømmen ved abort, og da ville testen aldri blitt ferdig.
    if (stop.signal.aborted) return c.close()
    c.enqueue(new Uint8Array(1000))
    await new Promise((r) => setTimeout(r, 20))
  } })
  setTimeout(() => stop.abort(), 100)
  await assert.rejects(fetch(`${base}/object/media/kutt.mp4`, { method: 'POST', body, duplex: 'half', signal: stop.signal, headers: { authorization: `Bearer ${user}` } }))
  await new Promise((r) => setTimeout(r, 150))
  assert.equal(existsSync(disk('media/kutt.mp4')), false)
  assert.deepEqual(readdirSync(join(root, 'tmp')), [])
})
