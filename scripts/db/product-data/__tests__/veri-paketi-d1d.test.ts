/**
 * KTL-334 (KTL-306 D1d): genel veri yazıcısında model ad_en ve adres kolonları (yalnız taslak modelde), bütün yazılan JSON kolonları ve aile kapak
 * görseli. `durum` bu yazıcıda karşılanmaz. Ağa çıkmaz (durumlu sahte Supabase); onay modülü yalnız testte taklit edilir.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { argumanlar, calis, metinIcerikIhlalleri, paketOzeti } from '../veri-paketi-yaz.mjs'
import { ADRES_KOLONLARI, DUZ_ALANLARI, TABLOLAR, paketIhlalleri } from '../veri-paketi-kurallar.mjs'

vi.mock('../_ops-onay.mjs', () => ({
  betikIsaretiPaket: () => true,
  paketOnayNo: () => '1000',
  onayDurumu: () => ({ izin: true, sebep: 'sahte izin', yol: 'anahtar' }),
}))

type Kayit = Record<string, unknown>
interface Satir { tablo: string; anahtar: string; hucre: string; yeni: unknown; beklenen_eski: unknown; kaynak: string; alinti: string }

const satir = (tablo: string, anahtar: string, hucre: string, yeni: unknown, beklenen_eski: unknown = null): Satir => ({ tablo, anahtar, hucre, yeni, beklenen_eski, kaynak: 'Katalog 2026 s.12', alinti: 'ham değer' })
const model = (hucre: string, yeni: unknown, eski: unknown = null) => satir('katalog_model', 'VRT-1', hucre, yeni, eski)
const KAPAK = 'https://medya.venthub.com.tr/seri/lineo.webp'
const KAYNAK = { ref: 'Katalog 2026 s.12', tur: 'katalog' }
const EGRI = [[0, 9], [1, 6], [2, 4]]
const turu = (ad: string) => DUZ_ALANLARI[ad as keyof typeof DUZ_ALANLARI]?.tur
const paket = (satirlar: Satir[], kurallar: Record<string, Kayit> = {}) => {
  const sayim: Record<string, number> = {}
  const alan: Record<string, Kayit> = {}
  for (const s of satirlar) {
    const ad = `${s.tablo}.${s.hucre}`
    sayim[ad] = (sayim[ad] ?? 0) + 1
    alan[ad] = kurallar[ad] ?? { tur: turu(ad) ?? 'metin' }
  }
  // onay_no eğri sapma taramasının (KTL-302) başladığı numaradan büyük: profil kolonları o taramaya girmemeli
  return {
    paket: 'deneme-d1d', onay_no: '1000', kiraci: 'd3b07384-d113-495f-a558-8c38634e0000', kaynak_dosyalar: [], kaynak_dosyasiz_gerekce: 'deneme',
    alan_kurallari: alan, beklenen_sayim: sayim, beklenen_hedef: new Set(satirlar.map((s) => `${s.tablo}/${s.anahtar}`)).size, satirlar,
  }
}
const ihlal = (s: Satir, kurallar: Record<string, Kayit> = {}) => paketIhlalleri(paket([s], kurallar)).join(' | ')

const GECERLI: Satir[] = [
  model('ad_en', 'Lineo 100'),
  model('slug_tr', 'lineo-100'),
  model('slug_en', 'lineo-100-en'),
  model('ekstra', ['Geri akış klapesi', 'Zaman ayarlı']),
  model('kontrol', 'Harici hız anahtarı'),
  model('hiz_profili', EGRI),
  model('hiz_profili_kaynak', KAYNAK),
  model('isi_egrisi', EGRI),
  model('isi_egrisi_kaynak', KAYNAK),
  satir('katalog_aile', 'lineo', 'kapak_gorsel_yol', KAPAK),
]

describe('KTL-334 D1d: paket kuralları', () => {
  it('her D1d kolonu için geçerli doldurma ihlalsiz; kolon listede ve sabit kuralı var', () => {
    expect(paketIhlalleri(paket(GECERLI))).toEqual([])
    for (const s of GECERLI) {
      expect(TABLOLAR[s.tablo as keyof typeof TABLOLAR].kolonlar).toContain(s.hucre)
      expect(turu(`${s.tablo}.${s.hucre}`), s.hucre).toBeDefined()
    }
    expect(ADRES_KOLONLARI).toEqual(['katalog_model.slug_tr', 'katalog_model.slug_en'])
  })

  it('durum, üst aile içeriği ve görsel satırı karşılanmaz', () => {
    expect(ihlal(model('durum', 'yayinda', 'taslak'))).toMatch(/hücre bu tabloda yazılamaz/)
    expect(ihlal(satir('katalog_aile', 'lineo', 'durum', 'yayinda', 'taslak'))).toMatch(/hücre bu tabloda yazılamaz/)
    expect(ihlal(satir('katalog_ust_aile', 'x', 'icerik', 'y'))).toMatch(/bu programda yazılamaz/)
    expect(ihlal(satir('katalog_model_gorsel', 'x', 'yol', KAPAK))).toMatch(/bu programda yazılamaz/)
  })

  it('alt alan yazılamaz, kural türü paketten gevşetilemez, JSON türü başka kolonda kullanılamaz', () => {
    expect(ihlal(model('hiz_profili.a', EGRI), { 'katalog_model.hiz_profili.a': { tur: 'nokta-dizisi' } })).toMatch(/düz kolondur/)
    expect(ihlal(model('ekstra', { a: 1 }), { 'katalog_model.ekstra': { tur: 'nesne' } })).toMatch(/kural türü "metin-dizisi" olmalı/)
    expect(ihlal(model('teknik.x', ['a']), { 'katalog_model.teknik.x': { tur: 'metin-dizisi' } })).toMatch(/bu hücrede kullanılamaz/)
  })

  it.each([
    ['ekstra', [[], [''], [' a'], [1], ['a'.repeat(501)], Array<string>(51).fill('a'), 'metin', { a: 'b' }]],
    ['hiz_profili', [[[0, 1], [1, 2]], [[0, 1], [0, 2], [1, 1]], [[0, 1], [1, -1], [2, 1]], [[0, 1], [1, '2'], [2, 1]], [[0], [1], [2]], { x: [0] }, Array.from({ length: 201 }, (_, i) => [i, 1])]],
    ['isi_egrisi', [[[2, 1], [1, 1], [3, 1]], 'x']],
    ['hiz_profili_kaynak', [{}, 'Katalog 2026 s.12', { ref: 'kısa', tur: 'katalog' }, { ref: 'Katalog 2026 s.12' }, ['a'], { ...KAYNAK, ek: 'a'.repeat(5000) }]],
    ['slug_tr', ['Lineo 100', 'lineo--100', '-lineo', 'lineo_100']],
    ['kontrol', ['', ' a', 'a'.repeat(501), 5]],
    ['ad_en', ['', ' a', 5]],
  ])('%s: şema ve boyut sınırı dışı değer reddedilir', (kolon, degerler) => {
    for (const v of degerler as unknown[]) expect(ihlal(model(kolon as string, v)), JSON.stringify(v)?.slice(0, 80)).not.toBe('')
  })

  it('kapak görseli yalnız medya adresi olabilir', () => {
    for (const v of ['https://www.vortice.com/a.jpg', 'http://medya.venthub.com.tr/a.jpg', 'https://medya.venthub.com.tr/a b.jpg', '/a.jpg']) {
      expect(ihlal(satir('katalog_aile', 'lineo', 'kapak_gorsel_yol', v)), v).toMatch(/biçimi geçersiz/)
    }
  })

  it('boşaltma: slug_tr ve ad_en yasak; öteki D1d kolonları dolu beklenen_eski ile geçer', () => {
    expect(ihlal(model('slug_tr', null, 'a'))).toMatch(/boşaltılamaz/)
    expect(ihlal(model('ad_en', null, 'A'))).toMatch(/boşaltılamaz/)
    for (const s of GECERLI.filter((x) => !['slug_tr', 'ad_en'].includes(x.hucre))) expect(ihlal({ ...s, yeni: null, beklenen_eski: s.yeni }), s.hucre).toBe('')
  })

  it('sağlık beyanı: ad_en, adres, madde ve kontrol taranır; görsel adresi ve kaynak taranmaz', () => {
    for (const s of [model('ad_en', 'Antibacterial fan'), model('slug_tr', 'antibakteriyel-fan'), model('ekstra', ['Sade', 'Hijyenik gövde']), model('kontrol', 'Sterilizasyon modu')]) {
      expect(metinIcerikIhlalleri(paket([s])), s.hucre).toHaveLength(1)
    }
    expect(metinIcerikIhlalleri(paket([satir('katalog_aile', 'lineo', 'kapak_gorsel_yol', 'https://medya.venthub.com.tr/hijyen.webp'), model('hiz_profili_kaynak', { ref: 'Hijyen kataloğu s.3', tur: 'katalog' })]))).toEqual([])
  })
})

describe('KTL-334 D1d: yazıcı bağlantısı (calis, durumlu sahte Supabase)', () => {
  const dizinler: string[] = []
  const hatalar: string[] = []
  beforeEach(() => {
    hatalar.length = 0
    vi.stubEnv('SUPABASE_URL', 'http://sahte.test')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'x')
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation((m: unknown) => { hatalar.push(String(m)) })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    for (const d of dizinler.splice(0)) rmSync(d, { recursive: true, force: true })
  })

  const ANAHTAR: Record<string, string> = { katalog_aile: 'kod', katalog_model: 'sku' }
  const CANLI = (durum = 'yayinda'): Record<string, Kayit[]> => ({
    katalog_aile: [{ kod: 'lineo', durum: 'yayinda', kapak_gorsel_yol: null }],
    katalog_model: [{ sku: 'VRT-1', durum, slug_tr: 'eski-adres', ekstra: ['Eski'], hiz_profili: null, hiz_profili_kaynak: null }],
  })

  function kur(satirlar: Satir[], canli = CANLI(), medyaKodu = 200) {
    const yazmalar: { p_tablo: string; p_satirlar: Kayit[] }[] = []
    const headler: string[] = []
    vi.stubGlobal('fetch', async (u: string, o: { body?: string; method?: string } = {}) => {
      const yanit = (g: unknown) => ({ ok: true, status: 200, json: async () => structuredClone(g) })
      const url = String(u)
      if (o.method === 'HEAD') { headler.push(url); return { status: medyaKodu } }
      if (url.includes('/rpc/katalog_yukle')) {
        const b = JSON.parse(o.body ?? '{}') as { p_tablo: string; p_satirlar: Kayit[]; p_kuru_kosu: boolean }
        const k = ANAHTAR[b.p_tablo]
        const rapor = b.p_satirlar.map((r, sira) => {
          const m = canli[b.p_tablo].find((x) => x[k] === r[k]) ?? {}
          return { sira, fark: Object.fromEntries(Object.keys(r).filter((c) => c !== k).map((c) => [c, { eski: m[c] ?? null, yeni: r[c] }])) }
        })
        if (!b.p_kuru_kosu) {
          yazmalar.push(b)
          for (const r of b.p_satirlar) Object.assign(canli[b.p_tablo].find((x) => x[k] === r[k]) ?? {}, r)
        }
        return yanit({ ok: true, ozet: { toplam: b.p_satirlar.length, guncelle: b.p_satirlar.length }, satirlar: rapor })
      }
      const tablo = /\/rest\/v1\/([a-z_]+)\?/.exec(url)?.[1] ?? ''
      return yanit(canli[tablo] ?? [])
    })
    const cikti = mkdtempSync(join(tmpdir(), 'ktl334d1d-'))
    dizinler.push(cikti)
    const p = paket(satirlar)
    const yol = join(cikti, 'p.json')
    writeFileSync(yol, JSON.stringify(p))
    const bul = (on: string) => readdirSync(cikti).filter((f: string) => f.startsWith(on)).sort().at(-1) ?? ''
    const kos = (...ek: string[]) => calis(argumanlar(['--paket', 'deneme-d1d', '--cikti', cikti, ...ek]), p as never, yol)
    return {
      canli, yazmalar, headler,
      yaz: () => kos('--apply', '--beklenen-ozet', paketOzeti(yol)),
      geri: () => kos('--rollback', join(cikti, bul('yedek-')), '--beklenen-ozet', paketOzeti(yol)),
      geriDosyasi: () => JSON.parse(readFileSync(join(cikti, bul('geri-alma-')), 'utf8')) as { atlanan: { hucre: string; neden: string }[]; dogrulanamayan: string[] },
    }
  }

  const JSON_SATIRLARI = () => [
    model('ekstra', ['Yeni', 'İkinci'], ['Eski']),
    model('hiz_profili', EGRI),
    model('hiz_profili_kaynak', KAYNAK),
    satir('katalog_aile', 'lineo', 'kapak_gorsel_yol', KAPAK),
  ]

  it('JSON kolonları ve kapak bütün olarak yazılır; geri alma eski hâle döndürür', async () => {
    const s = kur(JSON_SATIRLARI())
    expect(await s.yaz()).toBe(0)
    expect(s.canli.katalog_model[0]).toMatchObject({ ekstra: ['Yeni', 'İkinci'], hiz_profili: EGRI, hiz_profili_kaynak: KAYNAK })
    expect(s.canli.katalog_aile[0].kapak_gorsel_yol).toBe(KAPAK)
    expect(s.headler).toEqual([KAPAK])
    expect(await s.geri()).toBe(0)
    expect(s.canli).toEqual(CANLI())
  })

  it('kapak görseli medyada yoksa (200 dışı ya da yönlendirme) hiçbir şey yazılmaz', async () => {
    for (const kod of [404, 302]) {
      const s = kur(JSON_SATIRLARI(), CANLI(), kod)
      expect(await s.yaz()).toBe(3)
      expect(s.yazmalar).toEqual([])
      expect(hatalar.join('\n')).toMatch(/gorsel-yok/)
    }
  })

  it('adres: yayındaki modelde hiçbir şey yazılmaz, taslak modelde yazılır ve geri alınır', async () => {
    const satirlar = () => [model('slug_tr', 'yeni-adres', 'eski-adres')]
    const yayinda = kur(satirlar())
    expect(await yayinda.yaz()).toBe(3)
    expect(yayinda.yazmalar).toEqual([])
    expect(hatalar.join('\n')).toMatch(/adres-donuk/)

    const taslak = kur(satirlar(), CANLI('taslak'))
    expect(await taslak.yaz()).toBe(0)
    expect(taslak.canli.katalog_model[0]).toMatchObject({ slug_tr: 'yeni-adres', durum: 'taslak' })
    expect(await taslak.geri()).toBe(0)
    expect(taslak.canli.katalog_model[0]).toMatchObject({ slug_tr: 'eski-adres' })
  })

  it('adres geri alması: model sonradan yayına alınmışsa atlanır ve çıkış 1', async () => {
    const s = kur([model('slug_tr', 'yeni-adres', 'eski-adres')], CANLI('taslak'))
    expect(await s.yaz()).toBe(0)
    s.canli.katalog_model[0].durum = 'yayinda'
    s.yazmalar.length = 0
    expect(await s.geri()).toBe(1)
    expect(s.yazmalar).toEqual([])
    expect(s.geriDosyasi().atlanan).toMatchObject([{ hucre: 'slug_tr', neden: 'model taslak değil (adres dondurulmuş)' }])
  })

  it('adres dışındaki model kolonu taslak modele yazılmaz (yayında şartı aynen)', async () => {
    const s = kur([model('kontrol', 'Anahtar')], CANLI('taslak'))
    expect(await s.yaz()).toBe(3)
    expect(s.yazmalar).toEqual([])
  })
})
