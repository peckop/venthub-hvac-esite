// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { existsSync,mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

/**
 * INV-E2E-KAYIT-1 · E2E Smoke anon katalog kaydı (ALT-460 madde 4).
 *
 * NİÇİN VAR: `e2e-smoke.yml` canlı Supabase'e her koşuda anon katalog okuması atıyordu; okumalar günde bir kez kaydedilip önbellekten oynatılır
 * (scripts/ci/e2e-kayit.cjs). Bu, kapıyı gevşetebilecek bir yerdir: kullanıcı jetonlu ya da yazma isteği kayıttan dönerse, bayat kayıt sessizce
 * kullanılırsa ya da damga kırmızı koşuda yazılırsa smoke yalan söyler. Bu dosya (1) kayıt mantığını gerçek geçici dizinde, (2) iş akışının
 * bağlantısını ölçer ve bilerek bozulmuş kopyada kırmızı verdiğini kanıtlar.
 * Cetvel: docs/standards/ci-runner-install-standard.md §2.10 (ALT-460 m4).
 */

const KOK = path.resolve(__dirname, '../../..')
const esi = createRequire(import.meta.url)

interface Sayac {
  kayittan: number
  canli: number
  kaydedilen: number
}
interface Ayar {
  kip: string
  dizin: string
  supabaseUrl: string
  anonAnahtar: string
  sayac: Sayac
}
interface KayitModulu {
  anahtarUret: (y: string, a: string, b: Headers) => string
  sarmala: (asil: typeof fetch, ayar: Ayar) => typeof fetch
  karar: (dizin: string, azamiSaat: number, simdi: number, zorla: boolean) => { kip: string; neden: string }
}
const kayit: KayitModulu = esi(path.join(KOK, 'scripts/ci/e2e-kayit.cjs'))

const URL_ = 'https://proje.supabase.co'
const ANON = 'anon-anahtar-test'
const gecici: string[] = []
const yeniDizin = () => {
  const d = mkdtempSync(path.join(tmpdir(), 'vh-gecici-'))
  gecici.push(d)
  return d
}
afterEach(() => {
  for (const d of gecici.splice(0)) rmSync(d, { recursive: true, force: true })
})

function sahteFetch() {
  const cagrilar: string[] = []
  const f: typeof fetch = async (girdi, secenek) => {
    cagrilar.push(`${secenek?.method ?? 'GET'} ${String(girdi)}`)
    return new Response(JSON.stringify([{ id: cagrilar.length }]), { status: 200, headers: { 'content-type': 'application/json', 'content-range': '0-0/1' } })
  }
  return { f, cagrilar }
}
const ayar = (kip: string, dizin: string): Ayar => ({ kip, dizin, supabaseUrl: URL_, anonAnahtar: ANON, sayac: { kayittan: 0, canli: 0, kaydedilen: 0 } })
const anonBasliklar = { apikey: ANON, authorization: `Bearer ${ANON}` }
const ADRES = `${URL_}/rest/v1/products?select=id&limit=10`

describe('INV-E2E-KAYIT-1 kayıt mantığı', () => {
  it('kaydet kipi canlıdan okur, yazar; oynat kipi aynı isteği canlıya SORMADAN döner', async () => {
    const d = yeniDizin()
    const k = sahteFetch()
    const a1 = ayar('kaydet', d)
    const r1 = await kayit.sarmala(k.f, a1)(ADRES, { headers: anonBasliklar })
    expect(await r1.json()).toEqual([{ id: 1 }])
    expect(a1.sayac).toEqual({ kayittan: 0, canli: 1, kaydedilen: 1 })

    const k2 = sahteFetch()
    const a2 = ayar('oynat', d)
    const r2 = await kayit.sarmala(k2.f, a2)(ADRES, { headers: anonBasliklar })
    expect(r2.status).toBe(200)
    expect(r2.headers.get('content-range')).toBe('0-0/1')
    expect(await r2.json()).toEqual([{ id: 1 }])
    expect(k2.cagrilar).toEqual([])
    expect(a2.sayac).toEqual({ kayittan: 1, canli: 0, kaydedilen: 0 })
  })

  it('kayıtta olmayan anon sorgu canlıya gider ve sayılır (sessiz atlama yok)', async () => {
    const d = yeniDizin()
    const k = sahteFetch()
    const a = ayar('oynat', d)
    await kayit.sarmala(k.f, a)(ADRES, { headers: anonBasliklar })
    expect(k.cagrilar).toHaveLength(1)
    expect(a.sayac.canli).toBe(1)
  })

  it.each([
    ['kullanıcı jetonlu GET', ADRES, { method: 'GET', headers: { apikey: ANON, authorization: 'Bearer kullanici.jetonu' } }],
    ['yazma (POST)', `${URL_}/rest/v1/orders`, { method: 'POST', headers: anonBasliklar }],
    ['yazma (PATCH)', ADRES, { method: 'PATCH', headers: anonBasliklar }],
    ['kimlik doğrulama yolu', `${URL_}/auth/v1/user`, { method: 'GET', headers: anonBasliklar }],
    ['başka köken', 'https://baska.example.com/rest/v1/products', { method: 'GET', headers: anonBasliklar }],
    ['yanlış apikey', ADRES, { method: 'GET', headers: { apikey: 'baska', authorization: `Bearer ${ANON}` } }],
  ])('%s kayda GİRMEZ ve oynatılmaz', async (_ad, adres, secenek) => {
    const d = yeniDizin()
    const k = sahteFetch()
    const a = ayar('kaydet', d)
    await kayit.sarmala(k.f, a)(adres, secenek)
    expect(a.sayac.kaydedilen).toBe(0)
    const a2 = ayar('oynat', d)
    const k2 = sahteFetch()
    await kayit.sarmala(k2.f, a2)(adres, secenek)
    expect(k2.cagrilar).toHaveLength(1)
    expect(a2.sayac.kayittan).toBe(0)
  })

  it('2xx olmayan yanıt kaydedilmez', async () => {
    const d = yeniDizin()
    const f: typeof fetch = async () => new Response('{"hata":1}', { status: 500 })
    const a = ayar('kaydet', d)
    const r = await kayit.sarmala(f, a)(ADRES, { headers: anonBasliklar })
    expect(r.status).toBe(500)
    expect(a.sayac.kaydedilen).toBe(0)
  })

  it('Prefer/Range gibi yanıtı değiştiren başlık anahtarı ayırır', () => {
    const b1 = new Headers({ prefer: 'count=exact' })
    const b2 = new Headers({ prefer: 'count=planned' })
    expect(kayit.anahtarUret('GET', ADRES, b1)).not.toBe(kayit.anahtarUret('GET', ADRES, b2))
    expect(kayit.anahtarUret('GET', ADRES, new Headers({ PREFER: 'count=exact' }))).toBe(kayit.anahtarUret('GET', ADRES, b1))
  })

  it('bozuk kayıt dosyası AÇIK hata verir (sessiz canlıya düşmez)', async () => {
    const d = yeniDizin()
    const k = sahteFetch()
    await kayit.sarmala(k.f, ayar('kaydet', d))(ADRES, { headers: anonBasliklar })
    const dosya = path.join(d, 'kayit', `${kayit.anahtarUret('GET', ADRES, new Headers(anonBasliklar))}.json`)
    expect(existsSync(dosya)).toBe(true)
    writeFileSync(dosya, '{bozuk')
    await expect(kayit.sarmala(sahteFetch().f, ayar('oynat', d))(ADRES, { headers: anonBasliklar })).rejects.toThrow(/bozuk/)
  })
})

describe('INV-E2E-KAYIT-1 kip kararı', () => {
  const SAAT = 3_600_000
  const manifest = (d: string, olusturma: string, n = 5) => {
    mkdirSync(d, { recursive: true })
    writeFileSync(path.join(d, 'manifest.json'), JSON.stringify({ olusturma, kayit_sayisi: n }))
  }
  const simdi = Date.parse('2026-12-26T12:00:00Z')

  it('kayıt yok, bayat, bozuk, boş ya da gelecekte: KAYDET; taze: OYNAT; zorla: KAYDET', () => {
    const d = yeniDizin()
    expect(kayit.karar(d, 36, simdi, false).kip).toBe('kaydet') // yok
    manifest(d, new Date(simdi - 20 * SAAT).toISOString())
    expect(kayit.karar(d, 36, simdi, false).kip).toBe('oynat')
    expect(kayit.karar(d, 36, simdi, true).kip).toBe('kaydet')
    manifest(d, new Date(simdi - 37 * SAAT).toISOString())
    expect(kayit.karar(d, 36, simdi, false).neden).toMatch(/bayat/)
    manifest(d, new Date(simdi + 5 * SAAT).toISOString())
    expect(kayit.karar(d, 36, simdi, false).kip).toBe('kaydet')
    manifest(d, new Date(simdi - SAAT).toISOString(), 0)
    expect(kayit.karar(d, 36, simdi, false).kip).toBe('kaydet')
    writeFileSync(path.join(d, 'manifest.json'), 'x')
    expect(kayit.karar(d, 36, simdi, false).kip).toBe('kaydet')
  })
})

describe('INV-E2E-KAYIT-1 damga (komut satırı)', () => {
  const betik = path.join(KOK, 'scripts/ci/e2e-kayit.cjs')
  const calistir = (kip: string | undefined, dizin: string) => {
    const env = { ...process.env }
    delete env.GITHUB_OUTPUT
    if (kip) env.E2E_KAYIT_KIP = kip
    else delete env.E2E_KAYIT_KIP
    return spawnSync(process.execPath, [betik, 'muhur', dizin], { env, encoding: 'utf8' })
  }
  const dolu = () => {
    const d = path.join(yeniDizin(), 'e2e-kayit')
    mkdirSync(path.join(d, 'kayit'), { recursive: true })
    writeFileSync(path.join(d, 'kayit', 'a.json'), '{}')
    return d
  }

  it('kaydet kipinde kayıt varsa manifest yazar; oynat kipinde yazmaz', () => {
    const d = dolu()
    expect(calistir('oynat', d).stdout).toContain('muhurlu=false')
    expect(existsSync(path.join(d, 'manifest.json'))).toBe(false)
    expect(calistir('kaydet', d).stdout).toContain('muhurlu=true')
    expect(JSON.parse(readFileSync(path.join(d, 'manifest.json'), 'utf8')).kayit_sayisi).toBe(1)
  })

  it('kaydet kipinde kayıt BOŞSA dizini siler (boş kayıt önbelleğe girip bugünün anahtarını kilitlemesin)', () => {
    const d = path.join(yeniDizin(), 'e2e-kayit')
    mkdirSync(d, { recursive: true })
    writeFileSync(path.join(d, 'sayac-1.json'), '{}')
    expect(calistir('kaydet', d).stdout).toContain('muhurlu=false')
    expect(existsSync(d)).toBe(false)
  })

  it('adında e2e-kayit geçmeyen dizini SİLMEZ (karar komutu da, damga da)', () => {
    const d = yeniDizin()
    const r = calistir('kaydet', d)
    expect(r.status).not.toBe(0)
    expect(existsSync(d)).toBe(true)
  })
})

// ── İş akışı bağlantısı: bilerek bozulmuş kopyada kırmızı verir ─────────────────────────────────────────────────────────────────────────
const oku = (yol: string) => readFileSync(path.join(KOK, yol), 'utf8').replace(/\r\n/g, '\n')
const AKIS = oku('.github/workflows/e2e-smoke.yml')

function ihlaller(metin: string, paket: string): string[] {
  const s: string[] = []
  const sat = metin.split('\n')
  const idx = (ad: string) => sat.findIndex((x) => x === `      - name: ${ad}`)
  const GETIR = 'E2E anon kaydı (önbellekten getir)'
  const KARAR = 'E2E anon kaydı kararı (kaydet ya da oynat)'
  const BUILD = 'Build (real Supabase env)'
  const SMOKE = 'Run smoke suite (admin + checkout)'
  const MUHUR = 'E2E anon kaydı damgala'
  const YAZ = 'E2E anon kaydı (önbelleğe yaz)'
  const OZET = 'E2E anon kaydı özeti'
  for (const ad of [GETIR, KARAR, BUILD, SMOKE, MUHUR, YAZ, OZET]) if (idx(ad) < 0) s.push(`adım yok: ${ad}`)
  if (s.length) return s
  if (!(idx(GETIR) < idx(KARAR) && idx(KARAR) < idx(BUILD))) s.push('getir ve karar adımları Build öncesinde değil')
  if (!(idx(SMOKE) < idx(MUHUR) && idx(MUHUR) < idx(YAZ))) s.push('damga ve yazma adımları smoke sonrasında değil')
  const blok = (ad: string) => {
    const b = idx(ad)
    let e = sat.findIndex((x, i) => i > b && /^ {6}- name: /.test(x))
    if (e < 0) e = sat.length
    return sat.slice(b, e).join('\n')
  }
  const dar = `!contains(fromJSON('["belge","edge","betik","karma"]'), steps.sinif.outputs.sinif) && steps.canlidb.outputs.atla != 'true'`
  for (const ad of [GETIR, KARAR, MUHUR, YAZ]) if (!blok(ad).includes(dar)) s.push(`"${ad}" daraltma koşulunu TAM taşımıyor`)
  if (!blok(MUHUR).includes('E2E_KAYIT_KIP: ${{ steps.kayit.outputs.kip }}')) s.push('damga kip bilgisini almıyor (oynat kipinde manifest yenilenir)')
  if (/always\(\)|failure\(\)|cancelled\(\)/.test(blok(MUHUR)) || /always\(\)|failure\(\)|cancelled\(\)/.test(blok(YAZ))) s.push('damga/yazma kırmızı koşuda da koşabilir')
  if (!/E2E_KAYIT_ZORLA: \$\{\{ \(github\.event_name == 'schedule' \|\| github\.event_name == 'workflow_dispatch' \|\| github\.event_name == 'push'\)/.test(blok(KARAR))) s.push('zamanlı, elle ve master itmesi kaydı yenilemeye zorlamıyor')
  if (/continue-on-error/.test(blok(KARAR)) || /continue-on-error/.test(blok(MUHUR))) s.push('karar/damga en-iyi-çabaya düştü')
  const b = blok(BUILD)
  if (!/run: pnpm run build:ci/.test(b)) s.push('Build komutu değişti')
  for (const k of ['E2E_KAYIT_KIP: ${{ steps.kayit.outputs.kip }}', 'E2E_KAYIT_NODE: --require=${{ github.workspace }}/scripts/ci/e2e-kayit.cjs']) if (!b.includes(k)) s.push(`Build env eksik: ${k}`)
  const t = blok(SMOKE)
  if (!/run: pnpm exec playwright test\n/.test(t)) s.push('smoke komutu değişti (süzgeç/--grep eklenmiş olabilir)')
  for (const k of ['E2E_KAYIT_KIP: ${{ steps.kayit.outputs.kip }}', 'NODE_OPTIONS: --require=${{ github.workspace }}/scripts/ci/e2e-kayit.cjs']) if (!t.includes(k)) s.push(`smoke env eksik: ${k}`)
  if (!/"build:ci": "cross-env NODE_OPTIONS='--max-old-space-size=8192 \$\{E2E_KAYIT_NODE\}' next build"/.test(paket)) s.push('build:ci biçimi değişti')
  return s
}

describe('INV-E2E-KAYIT-1 iş akışı bağlantısı', () => {
  const PAKET = oku('package.json')
  it('gerçek iş akışı ve package.json ihlalsiz', () => {
    expect(ihlaller(AKIS, PAKET)).toEqual([])
  })

  const BOZMALAR: Array<{ ad: string; boz: (m: string) => string; beklenen: RegExp }> = [
    { ad: 'damga adımı always() ile kırmızı koşuda da koşar', boz: (m) => m.replace('id: kayit-muhur\n        if: ${{ ', 'id: kayit-muhur\n        if: ${{ always() && '), beklenen: /kırmızı koşuda/ },
    { ad: 'damga kip bilgisini kaybeder', boz: (m) => m.replace('        env:\n          E2E_KAYIT_KIP: ${{ steps.kayit.outputs.kip }}\n        run: node scripts/ci/e2e-kayit.cjs muhur', '        run: node scripts/ci/e2e-kayit.cjs muhur'), beklenen: /kip bilgisini almıyor/ },
    { ad: 'zamanlı koşu kaydı zorlamıyor', boz: (m) => m.replace("(github.event_name == 'schedule' || github.event_name == 'workflow_dispatch' || github.event_name == 'push') && '1' || '0'", "'0'"), beklenen: /zorlam/ },
    { ad: 'smoke komutuna süzgeç eklenir (kapı daralır)', boz: (m) => m.replace('run: pnpm exec playwright test\n', 'run: pnpm exec playwright test --grep-invert admin\n'), beklenen: /smoke komutu değişti/ },
    { ad: 'karar adımı en-iyi-çabaya düşer', boz: (m) => m.replace('        id: kayit\n', '        id: kayit\n        continue-on-error: true\n'), beklenen: /en-iyi-çabaya/ },
    { ad: 'Build env ön yüklemeyi kaybeder', boz: (m) => m.replace('E2E_KAYIT_NODE: --require=', 'E2E_KAYIT_X: --require='), beklenen: /Build env eksik/ },
    { ad: 'getir adımı silinir', boz: (m) => m.replace('- name: E2E anon kaydı (önbellekten getir)', '- name: baska'), beklenen: /adım yok/ },
    { ad: 'karar daraltma koşulunu kaybeder', boz: (m) => m.replace("        id: kayit\n        if: ${{ !contains(fromJSON('[\"belge\",\"edge\",\"betik\",\"karma\"]'), steps.sinif.outputs.sinif) && steps.canlidb.outputs.atla != 'true' }}\n", '        id: kayit\n'), beklenen: /daraltma koşulunu/ },
  ]
  it.each(BOZMALAR)('sabotaj: $ad', ({ boz, beklenen }) => {
    const bozuk = boz(AKIS)
    expect(bozuk).not.toBe(AKIS) // sabotaj gerçekten bir şeyi değiştirdi
    expect(ihlaller(bozuk, PAKET).join('\n')).toMatch(beklenen)
  })

  it('package.json sabotajı: build:ci ön yüklemeyi kaybeder', () => {
    expect(ihlaller(AKIS, PAKET.replace(' ${E2E_KAYIT_NODE}', '')).join('\n')).toMatch(/build:ci biçimi/)
  })
})
