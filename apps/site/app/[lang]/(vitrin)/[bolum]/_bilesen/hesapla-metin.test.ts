import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { enHesapla, trHesapla } from '@/i18n/sozluk/hesapla-ek'
import { en } from '@/i18n/sozluk/en'
import { tr } from '@/i18n/sozluk/tr'
import { KAYNAK } from '@/lib/hesaplayici/kaynak'
import { doldur } from './hesapla-sahne-ortak'
import { HA_TAKMA_AD, HA_TAKMA_BICIM, HESAPLA_ANAHTARLARI, haMetinSuz, metinKur } from './hesapla-ortak'

/**
 * Hesapla metin kapısı (TSR-311 dilim 2b, HS2-117): `ha.*` anahtarlarının öksüzü ve eksiği yok; takma ad hedefleri iki dilde dolu.
 * Çizilen anahtarlar kaynaktan okunur (dosya sistemi); dinamik ön ekler (`'ha.mekan-' + m`) ön ek olarak sayılır.
 */
const burasi = path.dirname(fileURLToPath(import.meta.url))
const kok = path.resolve(burasi, '../../../../..')
/* `ha.giris-ust-veri` (HS3-15) hesapla kodunda değil, giriş sayfasının üst verisinde ve panel SEO listesinde okunur: iki okuyucu da taranır. */
const KAYNAKLAR = [
  path.join(burasi, '../page.tsx'),
  path.join(kok, 'lib/panel/site-seo/sabit.ts'),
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
      for (const [k, b] of Object.entries(HA_TAKMA_BICIM).filter(([, x]) => x !== 'tekil')) {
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

  it('ha.hk-* satırları KAYNAK\'taki `ek` kayıtlarla birebir (ad ve varsa kaynak yazısı, TR ve EN); öksüz yok (TSR-338)', () => {
    const beklenen = Object.entries(KAYNAK as Record<string, { ek?: boolean; kaynak: string | null }>).filter(([, k]) => k.ek).flatMap(([a, k]) => (k.kaynak === null ? ['ha.hk-' + a] : ['ha.hk-' + a, 'ha.hk-' + a + '-k'])).sort()
    for (const S of [trHesapla, enHesapla]) expect(Object.keys(S).filter((k) => k.startsWith('ha.hk-')).sort()).toEqual(beklenen)
  })

  it('HESAPLA_ANAHTARLARI yinelenmez', () => {
    expect(new Set(HESAPLA_ANAHTARLARI).size).toBe(HESAPLA_ANAHTARLARI.length)
  })
})

describe('EN tekil/çoğul ve sahne metni (TSR-320)', () => {
  const metin = (dil: 'tr' | 'en') => metinKur(haMetinSuz({ ...(dil === 'en' ? en : tr), ...(dil === 'en' ? enHesapla : trHesapla) } as Record<string, string>, dil))

  it('sayı alan her İngilizce cümle (n ekleme düğmesi ve "daha" hariç) tekilde bozuk çoğul yazmaz', () => {
    const E = metin('en')
    const kontrol: Array<[string, Record<string, number>]> = [
      ['ha.m-ozet', { n: 1, s: 1 }], ['ha.seriden-daha', { n: 1 }], ['ha.kayitsiz', { n: 1 }], ['ha.sinirda', { n: 1 }], ['ha.buyuk', { n: 1 }],
      ['ha.egrisiz', { n: 1 }], ['ha.kisa', { n: 1 }], ['ha.perde-satir', { n: 1, q: 1, v: 1 }], ['ha.jet-satir-aralik', { n: 1 }], ['ha.jet-satir-itki', { n: 1 }],
      ['ha.jet-adet-kisa', { n: 1 }],
    ]
    for (const [k, d] of kontrol) {
      const s = E(k, d)
      expect(s, k).not.toMatch(/\b1 (models|units|jet fans|bends|curtains)\b|1 more models/)
      expect(s, k).not.toContain('{?n')
    }
    expect(E('ha.seriden-daha', { n: 1 }).replace(/\u00A0/g, ' ')).toBe('1 more model in this series')
    expect(E('ha.seriden-daha', { n: 3 }).replace(/\u00A0/g, ' ')).toBe('3 more models in this series')
    expect(E('ha.m-ozet', { n: 1, s: 1 }).replace(/\u00A0/g, ' ')).toBe('1 model, 1 series.')
    expect(E('ha.kayitsiz', { n: 1 }).replace(/\u00A0/g, ' ')).toMatch(/^1 model has no manufacturer record .* it was not excluded/)
    expect(E('ha.perde-satir', { n: 1, z: '3.56', sonuc: 'enough' }).replace(/\u00A0/g, ' ')).toBe('1 unit covers the whole door; the air reaches the floor at ≈ 3.56 m/s; speed: enough.')
    expect(E('ha.perde-satir', { n: 2, z: '3.31', sonuc: 'enough' })).toMatch(/^2 units cover the whole door/)
  })

  it('sahne şablonları: EN "1 curtain", "1 jet fan", çoğulda "n curtains"; TR değişmez', () => {
    const E = metin('en'), T = metin('tr')
    expect(doldur(E('ha.s-perde-adet', { en: '{en}', boy: '{boy}', n: '{n}' }), { en: 3, boy: 2, n: 1 })).toBe('3 m × 2 m · 1 curtain')
    expect(doldur(E('ha.s-perde-adet', { en: '{en}', boy: '{boy}', n: '{n}' }), { en: 3, boy: 2, n: 2 })).toBe('3 m × 2 m · 2 curtains')
    expect(doldur(E('ha.s-jet-adet', { boy: '{boy}', en: '{en}', n: '{n}' }), { boy: 50, en: 20, n: 1 })).toBe('50 m × 20 m · 1 jet fan')
    expect(doldur(T('ha.s-perde-adet', { en: '{en}', boy: '{boy}', n: '{n}' }), { en: 3, boy: 2, n: 1 })).not.toContain('{')
  })

  it('adet birimi: EN tekil "pc", çoğul "pcs"; TR iki durumda "adet"', () => {
    expect(metin('en')('ha.birim-adet-tek')).toBe('pc')
    expect(metin('en')('ha.birim-adet')).toBe('pcs')
    expect(metin('tr')('ha.birim-adet-tek')).toBe('adet')
    expect(metin('tr')('ha.birim-adet')).toBe('adet')
  })

  it('jet sahne etiketi şartnameye uyar (HS2-47): "temiz hava" / "clean air" (sonuç cümlesindeki "taze hava" ayrı kalır)', () => {
    expect(metin('tr')('ha.s-temiz')).toBe('temiz hava')
    expect(metin('en')('ha.s-temiz')).toBe('clean air')
    expect(Object.keys(HA_TAKMA_AD)).not.toContain('ha.s-temiz')
  })
})
