// Filtjeneste for shineonyou.no. Svarer på den delen av Supabase Storage sitt
// API som nettsiden bruker (opplasting og sletting), så `supabase.storage` i
// nettsidens kode virker uendret. Lesing går rett fra disk via nginx.
//
//   POST   /object/<bøtte>/<sti>   laster opp (multipart, eller rå kropp)
//   DELETE /object/<bøtte>         { prefixes: [sti, ...] }
//
// Filene ligger på samme domene som admin. Derfor slippes bare kjente filtyper
// inn: en opplastet .html ville ellers kunne kjørt skript som innlogget bruker.
import { createServer } from 'node:http'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { createWriteStream, readFileSync } from 'node:fs'
import { link, mkdir, rename, stat, statfs, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { pathToFileURL } from 'node:url'
import busboy from 'busboy'

const BUCKETS = new Set(['gallery', 'members', 'hero', 'presskit', 'media'])
// Egen fil, så importer-filer.sh bruker samme liste.
const TYPES = new Set(readFileSync(new URL('./filtyper.txt', import.meta.url), 'utf8').trim().split(/\s+/))

class Feil extends Error {
  constructor(status, error, message) {
    super(message)
    Object.assign(this, { status, error })
  }
}

/** Gir innholdet i et gyldig HS256-token fra GoTrue, ellers null. */
export function verifyToken(header, secret) {
  const [h, p, s, ...rest] = (header ?? '').replace(/^Bearer /i, '').split('.')
  if (!h || !p || !s || rest.length) return null
  try {
    if (JSON.parse(Buffer.from(h, 'base64url')).alg !== 'HS256') return null
    const expected = createHmac('sha256', secret).update(`${h}.${p}`).digest()
    const given = Buffer.from(s, 'base64url')
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    const claims = JSON.parse(Buffer.from(p, 'base64url'))
    return typeof claims.exp === 'number' && claims.exp > Date.now() / 1000 ? claims : null
  } catch {
    return null
  }
}

/** Samme tegn som admin selv lager filnavn av. Stopper også «..» og skjulte filer. */
export function validPath(path) {
  return typeof path === 'string' && path.length <= 500 &&
    path.split('/').every((part) => /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(part))
}

/** Løsere sjekk for sletting: eldre filer kan ha mellomrom, parentes eller æøå i navnet. */
export function safePath(path) {
  return typeof path === 'string' && path.length <= 1000 && !/[\\\p{Cc}]/u.test(path) &&
    path.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
}

export function createFileServer({ root, secret, maxBytes = 500 * 1024 ** 2, minFreeBytes = 3 * 1024 ** 3 }) {
  const tmp = join(root, 'tmp')
  const files = join(root, 'filer')

  async function save(req, bucket, path) {
    if (!validPath(path)) throw new Feil(400, 'InvalidKey', 'Ugyldig filnavn')
    if (!TYPES.has(path.split('.').pop().toLowerCase()) || !path.includes('.')) {
      throw new Feil(415, 'invalid_mime_type', 'Filtypen er ikke tillatt')
    }
    const tooLarge = () => new Feil(413, 'Payload too large', `Fila er større enn ${Math.round(maxBytes / 1024 ** 2)} MB`)
    const announced = Number(req.headers['content-length'] ?? 0)
    if (announced > maxBytes + 1024 ** 2) throw tooLarge()
    // Databasen ligger på samme disk, så den skal aldri kunne fylles herfra.
    const disk = await statfs(root)
    if (disk.bavail * disk.bsize - announced < minFreeBytes) throw new Feil(507, 'DiskFull', 'Det er for lite plass på serveren')

    await mkdir(tmp, { recursive: true })
    const part = join(tmp, randomUUID())
    try {
      const store = (source) => {
        let size = 0
        const limit = new Transform({
          transform(chunk, _enc, done) {
            size += chunk.length
            done(size > maxBytes ? tooLarge() : null, chunk)
          },
        })
        return pipeline(source, limit, createWriteStream(part, { flags: 'wx', mode: 0o644 }))
      }

      if (/^multipart\/form-data/i.test(req.headers['content-type'] ?? '')) {
        let stored = null
        const form = busboy({ headers: req.headers, limits: { files: 1, fields: 10, fieldSize: 10_000 } })
        form.on('file', (_name, stream) => {
          stored = store(stream)
          stored.catch((err) => form.destroy(err))
        })
        await pipeline(req, form)
        if (!stored) throw new Feil(400, 'InvalidRequest', 'Fant ingen fil i forespørselen')
        await stored
      } else {
        await store(req)
      }

      const target = join(files, bucket, path)
      await mkdir(dirname(target), { recursive: true })
      if (req.headers['x-upsert'] === 'true') {
        await rename(part, target)
      } else {
        // link feiler hvis målet finnes, så to samtidige opplastinger ikke
        // kan overskrive hverandre.
        await link(part, target).catch((err) => {
          throw err.code === 'EEXIST' ? new Feil(409, 'Duplicate', 'Fila finnes allerede') : err
        })
      }
    } finally {
      await unlink(part).catch(() => {})
    }
    return { Id: randomUUID(), Key: `${bucket}/${path}` }
  }

  async function remove(req, bucket) {
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 100_000) throw new Feil(413, 'Payload too large', 'For stor forespørsel')
    }
    let prefixes
    try {
      ({ prefixes } = JSON.parse(body))
    } catch { /* håndteres under */ }
    if (!Array.isArray(prefixes) || !prefixes.every(safePath)) throw new Feil(400, 'InvalidRequest', 'Ugyldig filliste')
    const removed = []
    for (const name of prefixes) {
      const target = join(files, bucket, name)
      const info = await stat(target).catch(() => null)
      if (!info?.isFile()) continue
      await unlink(target)
      removed.push({ name, bucket_id: bucket })
    }
    return removed
  }

  return createServer(async (req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json', ...(status >= 400 && { connection: 'close' }) })
      res.end(JSON.stringify(body))
    }
    try {
      const { pathname } = new URL(req.url, 'http://x')
      if (pathname === '/health') return reply(200, { ok: true })
      if (verifyToken(req.headers.authorization, secret)?.role !== 'authenticated') {
        throw new Feil(403, 'Unauthorized', 'Du må være logget inn')
      }
      const [, bucket, path] = pathname.match(/^\/object\/([^/]+)(?:\/(.+))?$/) ?? []
      if (!BUCKETS.has(bucket)) throw new Feil(404, 'Bucket not found', 'Ukjent bøtte')
      if (req.method === 'POST' && path) return reply(200, await save(req, bucket, path))
      if (req.method === 'DELETE' && !path) return reply(200, await remove(req, bucket))
      throw new Feil(405, 'MethodNotAllowed', 'Ikke støttet')
    } catch (err) {
      if (!(err instanceof Feil) && err.code !== 'ECONNRESET') console.error(req.method, req.url, err)
      const known = err instanceof Feil
      if (!res.headersSent && !res.destroyed) {
        reply(known ? err.status : 500, {
          statusCode: String(known ? err.status : 500),
          error: known ? err.error : 'InternalError',
          message: known ? err.message : 'Uventet feil på serveren',
        })
      }
      req.resume()
    }
  })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { FILER_ROOT: root = '/data', JWT_SECRET: secret, PORT = 3000 } = process.env
  if (!secret) throw new Error('JWT_SECRET mangler')
  const server = createFileServer({ root, secret })
  server.requestTimeout = 30 * 60 * 1000 // store videoer over trege linjer
  server.listen(PORT, () => console.log(`soy-filer lytter på ${PORT}`))
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0))
    server.closeIdleConnections()
  })
}
