/**
 * INV-WS-ETIKET-SATIRI-1 (ARC-367): yeni WrongStack etiketi için açık kart yoksa ARAÇ açılışında "kart aç" satırı.
 * CI Kanban'a yazamadığı için sinyal açılış satırıdır; açılışta ağ beklenmez (önbellek), bayatsa ayrık tazeleme.
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '..', '..', '..')
type Kart = { id?: string; title: string }
type Kayit = { saat: number; durum: { durum: string; taban?: string; yeni?: string; compare?: string } } | null
const m = require(path.join(KOK, 'scripts', 'board', 'wrongstack-etiket-satiri.cjs')) as {
  satir: (k: Kayit, kartlar: Kart[] | null, taban?: string) => string
  etiketKarti: (e: string, kartlar: Kart[]) => Kart | null
  tazeMi: (k: Kayit, simdi: number) => boolean
  sogumadaMi: (k: unknown, simdi: number) => boolean
  tazele: (o: { yol: string; ag: { getir: (y: string) => Promise<unknown> }; simdi: number }) => Promise<Kayit>
  acilisSatiri: (o: { yol: string; simdi: number; kartlar?: Kart[] | null; baslat?: () => void; taban?: string | null }) => string
  TAZE_MS: number
  SOGUMA_MS: number
}

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-etiket-'))
afterAll(() => fs.rmSync(gecici, { recursive: true, force: true }))
const T = 1_800_000_000_000
const yeni: Kayit = { saat: T, durum: { durum: 'yeni', taban: 'v1.8.3', yeni: 'v1.8.4' } }
const TB = 'v1.8.3'

describe('INV-WS-ETIKET-SATIRI-1 · satır kararı', () => {
  it('yeni etiket + kart yok → "kart aç"; kart varsa numarası; etiket yok / ölçülemedi / önbellek yok → sessiz', () => {
    expect(m.satir(yeni, [{ title: 'ARC-12 başka iş' }])).toMatch(/yeni etiket v1\.8\.4 \(taban v1\.8\.3\).*açık kart YOK: kart aç/)
    expect(m.satir(yeni, [{ title: 'ARC-380 WrongStack 1.8.4 yükselt mi bekle mi' }])).toMatch(/kart: ARC-380$/)
    expect(m.satir(yeni, [{ title: 'I18-7 WrongStack 1.8.4 yükselt mi bekle mi' }])).toMatch(/kart: I18-7$/) // rakam içeren ön ek (ARC-410)
    expect(m.satir({ saat: T, durum: { durum: 'yok', taban: 'v1.8.3' } }, [])).toBe('')
    expect(m.satir({ saat: T, durum: { durum: 'belirsiz' } }, [])).toBe('')
    expect(m.satir(null, [])).toBe('')
  })
  it('kart listesi ölçülemedi (null) → sessiz; "kart yok" denmez', () => {
    expect(m.satir(yeni, null)).toBe('')
  })
  it('taban önbellekteki etikete yetiştiyse ya da geçtiyse eski uyarı susar; geride ise basılır', () => {
    expect(m.satir(yeni, [], 'v1.8.4')).toBe('')
    expect(m.satir(yeni, [], 'v1.9.0')).toBe('')
    expect(m.satir(yeni, [], 'v1.8.3')).toContain('kart aç')
  })
  it('önbellek metni sürüm değilse basılmaz; karşılaştırma bağlantısı sabitlerden kurulur', () => {
    expect(m.satir({ saat: T, durum: { durum: 'yeni', taban: 'v1.8.3', yeni: 'v1.8.4 [tikla](http://x)' } }, [], TB)).toBe('')
    expect(m.satir({ saat: T, durum: { durum: 'yeni', taban: 'x', yeni: 'v1.8.4' } }, [])).toBe('')
    expect(m.satir(yeni, [], TB).endsWith('https://github.com/WrongStack/WrongStack/compare/v1.8.3...v1.8.4')).toBe(true)
  })
  it('etiket eşleşmesi sınırlı: 1.8.40 ve 11.8.4 başlığı 1.8.4 kartı sayılmaz; v önekli başlık sayılır', () => {
    expect(m.etiketKarti('v1.8.4', [{ title: 'ARC-1 WrongStack 1.8.40' }])).toBeNull()
    expect(m.etiketKarti('v1.8.4', [{ title: 'ARC-2 WrongStack 11.8.4' }])).toBeNull()
    expect(m.etiketKarti('v1.8.4', [{ title: 'ARC-4 WrongStack 1.8.4.2' }])).toBeNull()
    expect(m.etiketKarti('v1.8.4', [{ title: 'ARC-5 WrongStack 1.8.4.' }])?.title).toContain('ARC-5')
    expect(m.etiketKarti('v1.8.4', [{ title: 'ARC-3 WrongStack v1.8.4 hükmü' }])?.title).toContain('ARC-3')
  })
})

describe('INV-WS-ETIKET-SATIRI-1 · açılış ve önbellek', () => {
  it('taze önbellek: satır basılır, tazeleme başlamaz; bayat ya da yok: tazeleme başlar, açılış beklemez', () => {
    const yol = path.join(gecici, 'a.json')
    fs.writeFileSync(yol, JSON.stringify(yeni))
    const baslat = vi.fn()
    expect(m.acilisSatiri({ yol, simdi: T + 1000, kartlar: [], baslat, taban: TB })).toContain('kart aç')
    expect(baslat).not.toHaveBeenCalled()
    expect(m.acilisSatiri({ yol, simdi: T + m.TAZE_MS + 1, kartlar: [], baslat, taban: TB })).toContain('kart aç')
    expect(baslat).toHaveBeenCalledTimes(1)
    expect(m.acilisSatiri({ yol: path.join(gecici, 'yok.json'), simdi: T, kartlar: [], baslat, taban: TB })).toBe('')
    expect(baslat).toHaveBeenCalledTimes(2)
  })
  it('vana ve tazeleme hatası açılışı bozmaz', () => {
    const yol = path.join(gecici, 'b.json')
    fs.writeFileSync(yol, JSON.stringify(yeni))
    expect(m.acilisSatiri({ yol, simdi: T + m.TAZE_MS + 1, kartlar: [], baslat: () => { throw new Error('x') }, taban: TB })).toContain('kart aç')
    process.env.VENTHUB_ETIKET_SATIRI_KAPAT = '1'
    try {
      expect(m.acilisSatiri({ yol, simdi: T, kartlar: [] })).toBe('')
    } finally {
      delete process.env.VENTHUB_ETIKET_SATIRI_KAPAT
    }
  })
  it('taban okunamazsa sessiz; başarısız deneme bir saat soğutur', () => {
    const yol = path.join(gecici, 'd.json')
    fs.writeFileSync(yol, JSON.stringify(yeni))
    expect(m.acilisSatiri({ yol, simdi: T, kartlar: [], taban: null })).toBe('')
    const baslat = vi.fn()
    fs.writeFileSync(yol, JSON.stringify({ ...yeni, deneme: T + m.TAZE_MS }))
    m.acilisSatiri({ yol, simdi: T + m.TAZE_MS + 1000, kartlar: [], baslat, taban: TB })
    expect(baslat).not.toHaveBeenCalled()
    m.acilisSatiri({ yol, simdi: T + m.TAZE_MS + m.SOGUMA_MS + 1, kartlar: [], baslat, taban: TB })
    expect(baslat).toHaveBeenCalledTimes(1)
  })
  it('tazele: yeni etiketi önbelleğe yazar; ağ ölçülemezse eski önbelleğe dokunmaz', async () => {
    const yol = path.join(gecici, 'c.json')
    const ag = (etiket: string) => ({
      getir: async (y: string) => (y.includes('releases/latest') ? { tag_name: etiket, body: '' } : [{ name: etiket }]),
    })
    const k = await m.tazele({ yol, ag: ag('v99.0.0'), simdi: T })
    expect(k?.durum.durum).toBe('yeni')
    expect(JSON.parse(fs.readFileSync(yol, 'utf8')).durum.yeni).toBe('v99.0.0')
    const bozukAg = { getir: async () => { const e = new Error('503') as Error & { sinif: string }; e.sinif = 'gecici'; throw e } }
    expect(await m.tazele({ yol, ag: bozukAg, simdi: T + 1 })).toBeNull()
    const sonra = JSON.parse(fs.readFileSync(yol, 'utf8'))
    expect(sonra.saat).toBe(T)
    expect(sonra.durum.yeni).toBe('v99.0.0')
    expect(m.sogumadaMi(sonra, T + 2)).toBe(true)
  })
})

describe('INV-WS-ETIKET-SATIRI-1 · ayrık tazeleme', () => {
  it('kopuk süreç yalnız kopuk-baslat üzerinden (INV-KOPUK-1)', () => {
    const k = fs.readFileSync(path.join(KOK, 'scripts', 'board', 'wrongstack-etiket-satiri.cjs'), 'utf8')
    expect(k).not.toMatch(/detached\s*:/)
    expect(k).toContain("kopukBaslat(__filename, ['--tazele'])")
  })
})

describe('INV-WS-ETIKET-SATIRI-1 · session-board bağı', () => {
  it('satır yalnız ARAC rolünde eklenir ve yaz() içinde çağrılır', () => {
    const kaynak = fs.readFileSync(path.join(KOK, '.claude', 'hooks', 'session-board.cjs'), 'utf8')
    expect(kaynak).toMatch(/function etiketSatiriEkle\(\) \{\s*try \{\s*if \(String\(rolSeridi \|\| ''\)\.trim\(\)\.toUpperCase\(\) !== 'ARAC'\) return/)
    expect(kaynak).toMatch(/const yaz = \(\) => \{[\s\S]{0,200}etiketSatiriEkle\(\)/)
  })
})
