import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { enHesapla, trHesapla } from '@/i18n/sozluk/hesapla-ek'
import { en } from '@/i18n/sozluk/en'
import { tr } from '@/i18n/sozluk/tr'
import { HA_TAKMA_AD, HA_TAKMA_BICIM, HESAPLA_ANAHTARLARI, haMetinSuz } from './hesapla-ortak'

/**
 * Hesapla metin kapısı (TSR-311 dilim 2b, HS2-117): `ha.*` anahtarlarının öksüzü ve eksiği yok; takma ad hedefleri iki dilde dolu.
 * Çizilen anahtarlar kaynaktan okunur (dosya sistemi); dinamik ön ekler (`'ha.mekan-' + m`) ön ek olarak sayılır.
 */
const burasi = path.dirname(fileURLToPath(import.meta.url))
const kok = path.resolve(burasi, '../../../../..')
const KAYNAKLAR = [
  ...readdirSync(burasi).filter((d) => /^hesapla.*\.tsx?$/.test(d) && !/\.test\.tsx?$/.test(d)).map((d) => path.join(burasi, d)),
  ...readdirSync(path.join(kok, 'lib/hesaplayici')).filter((d) => /\.tsx?$/.test(d) && !/\.(test|fikstur)\.tsx?$/.test(d)).map((d) => path.join(kok, 'lib/hesaplayici', d)),
]
const kaynakMetni = KAYNAKLAR.map((d) => readFileSync(d, 'utf8')).join('\n')

const tamAnahtarlar = new Set([...kaynakMetni.matchAll(/'(ha\.[a-z0-9-]+)'/g)].map((m) => m[1] ?? '').filter((k) => k !== '' && !k.endsWith('-')))
/** `'ha.mekan-' + m` gibi birleştirilen ön ekler (tire ile biten). */
const onEkler = [...new Set([...kaynakMetni.matchAll(/'(ha\.[a-z0-9-]+-)'\s*\+/g)].map((m) => m[1] ?? '').filter((o) => o !== ''))]

const trAnahtar = Object.keys(trHesapla)
const enAnahtar = Object.keys(enHesapla)

describe('ha.* anahtar kümeleri', () => {
  it('kaynaktan en az bir tam anahtar ve dinamik ön ek okunur (dedektör boş çalışmıyor)', () => {
    expect(tamAnahtarlar.size).toBeGreaterThan(50)
    expect(onEkler).toEqual(expect.arrayContaining(['ha.mekan-', 'ha.oda-', 'ha.icin-', 'ha.tip-', 'ha.hiz-']))
  })

  it('TR ve EN anahtarları eşit ve değerleri dolu', () => {
    expect(trAnahtar.filter((k) => !(k in enHesapla))).toEqual([])
    expect(enAnahtar.filter((k) => !(k in trHesapla))).toEqual([])
    const bos = [...Object.entries(trHesapla), ...Object.entries(enHesapla)].filter(([, v]) => v.trim() === '').map(([k]) => k)
    expect(bos).toEqual([])
  })

  it('öksüz yok: her ha.* anahtarı kodda tam adıyla ya da bir dinamik ön ekle çizilir', () => {
    const oksuz = trAnahtar.filter((k) => !tamAnahtarlar.has(k) && !onEkler.some((o) => k.startsWith(o)))
    expect(oksuz).toEqual([])
  })

  it('eksik yok: kodda çizilen her ha.* anahtarı sözlükte ya da takma adda var (yoksa ekranda ⟦anahtar⟧ görünür)', () => {
    const eksik = [...tamAnahtarlar].filter((k) => !(k in trHesapla) && !(k in HA_TAKMA_AD))
    expect(eksik).toEqual([])
  })

  it('dinamik ön eklerin her biri için sözlükte en az bir anahtar var', () => {
    for (const o of onEkler) expect(trAnahtar.some((k) => k.startsWith(o)), o).toBe(true)
  })

  it('takma ad ve sözlükte aynı anahtar iki yerde tanımlı değil', () => {
    expect(Object.keys(HA_TAKMA_AD).filter((k) => k in trHesapla)).toEqual([])
  })

  it('yer tutucular iki dilde aynı kümede ({x} adları eşleşir)', () => {
    const yer = (s: string) => [...new Set([...s.matchAll(/\{([a-z0-9]+)\}/g)].map((m) => m[1]))].sort().join(',')
    const farkli = trAnahtar.filter((k) => yer(trHesapla[k as keyof typeof trHesapla]) !== yer(enHesapla[k as keyof typeof enHesapla]))
    expect(farkli).toEqual([])
  })
})

describe('HA_TAKMA_AD (üretilmiş sözlüğe bağlama)', () => {
  const trTum: Readonly<Record<string, string>> = tr
  const enTum: Readonly<Record<string, string>> = en

  it('her hedef anahtar TR ve EN üretilmiş sözlükte dolu', () => {
    const eksik: string[] = []
    for (const [ha, hedef] of Object.entries(HA_TAKMA_AD)) {
      if (!trTum[hedef]?.trim()) eksik.push(`tr:${ha}→${hedef}`)
      if (!enTum[hedef]?.trim()) eksik.push(`en:${ha}→${hedef}`)
    }
    expect(eksik).toEqual([])
  })

  it('biçim tablosunun anahtarları takma adlarda vardır', () => {
    expect(Object.keys(HA_TAKMA_BICIM).filter((k) => !(k in HA_TAKMA_AD))).toEqual([])
  })

  it('haMetinSuz: iki dilde bütün takma adlar ve bütün ha.* anahtarları dolu çıkar; harf biçimi uygulanır', () => {
    for (const [s, dil, tum] of [[trTum, 'tr', trHesapla], [enTum, 'en', enHesapla]] as const) {
      const eksiksiz: Record<string, string> = { ...s, ...tum }
      const m = haMetinSuz(eksiksiz, dil)
      for (const k of Object.keys(HA_TAKMA_AD)) expect(m[k]?.trim(), `${dil}:${k}`).toBeTruthy()
      for (const k of Object.keys(tum)) expect(m[k], `${dil}:${k}`).toBe((tum as Readonly<Record<string, string>>)[k])
      for (const [k, b] of Object.entries(HA_TAKMA_BICIM)) {
        const v = m[k] ?? ''
        const yer = dil === 'en' ? 'en-GB' : 'tr-TR'
        expect(v, `${dil}:${k}`).toBe(b === 'kucuk' ? v.toLocaleLowerCase(yer) : v.charAt(0).toLocaleUpperCase(yer) + v.slice(1))
      }
    }
  })

  it('haMetinSuz: boş sözlükte çökmez, yalnız ilgili anahtarları taşır', () => {
    expect(haMetinSuz({}, 'tr')).toEqual({})
    const m = haMetinSuz({ 'ha.x': 'a', 'baska.y': 'b', 't.hesapla': 'H' }, 'tr')
    expect(m).toEqual({ 'ha.x': 'a', 't.hesapla': 'H' })
  })

  it('HESAPLA_ANAHTARLARI yinelenmez', () => {
    expect(new Set(HESAPLA_ANAHTARLARI).size).toBe(HESAPLA_ANAHTARLARI.length)
  })
})
