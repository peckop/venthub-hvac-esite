import { describe, expect, it } from 'vitest'
import { DILLER, type Dil } from '@/lib/dil'
import { adresCoz, type RotaKaydi } from '@/lib/rota'
import { hamTohum, type HamUc } from '@/lib/rota/ham-tohum'
import { sayfaBolumu } from './bolum'
import { statikParametreler } from './statik-parametreler'

/**
 * URN-189 D0: `[bolum]/[slug]` için önceden üretilecek adresler. Beklenen küme ROTA_TABLOSU'ndan (üretici) değil, ham
 * tohum dosyasından (`lib/rota/ham-tohum.ts`, JSON'u zod ve adres kuralı olmadan okur) dize ayırmayla çıkarılır:
 * yükleyici ya da kural bir adresi düşürse test bunu görür.
 *
 * Sayılar (tohum 15 Aralık 2026 sürümü, URN-201): kategori 33 + üst aile 17 + seri 105 + model 1307 + uygulama 16 (11 mekân + 5 bina)
 * = 1478 adres her dilde, iki dilde 2956 (11 Aralık sürümünde 1334 / 2668: seri 104, model 1165, mekân 10). URN-190 ÖNCESİ üst aile sayfaları (`aileSayfa`, 17 kayıt, dil başına 17 adres,
 * toplam 34) bu kümenin DIŞINDAYDI (üst aile için katalog yükleyicisi yoktu: adın DB'de olup olmadığı doğrulanamıyordu) ve
 * küme 1317 / 2634 idi. Yükleyici (`ustAileYukle`) gelince üst aile adresleri de önceden üretilir.
 * URN-248: model adresleri derlemede üretilmez (ilk istekte): dil başına 171, iki dilde 342.
 * URN-202: marka sayfaları (7 marka, `_liste` kökü hariç: o `[bolum]/page.tsx`in işidir) çiftlere girer: dil başına 178, iki dilde 356.
 */
const SAYFA_BOLUMLERI_HAM: Readonly<Record<Dil, readonly string[]>> = {
  tr: ['urunler', 'uygulama-alanlari', 'markalar'],
  en: ['products', 'applications', 'brands'],
}

const BEKLENEN_DIL_BASINA = 178
const BEKLENEN_MARKA_DIL_BASINA = 7
const BEKLENEN_UST_AILE_DIL_BASINA = 17

interface Cift {
  bolum: string
  slug: string
}

/** Ham tohum satırlarından dile göre (bolum, slug) çiftleri: yalnız dize bölme (`/tr/urunler/x` -> urunler, x). */
function hamCiftler(dil: Dil, bolumler: readonly Record<string, HamUc>[]): Cift[] {
  const cikti: Cift[] = []
  for (const bolum of bolumler) {
    for (const uc of Object.values(bolum)) {
      const adres = uc[dil]
      if (adres === null) continue
      const [bos, onek, bolumAdi, slug, ...fazla] = adres.split('/')
      expect([bos, onek, fazla.length]).toEqual(['', dil, 0])
      expect(bolumAdi).toBeTruthy()
      expect(slug).toBeTruthy()
      cikti.push({ bolum: bolumAdi ?? '', slug: slug ?? '' })
    }
  }
  return cikti
}

const anahtar = (c: Cift): string => `${c.bolum}/${c.slug}`

describe('statikParametreler: adres tablosundan {bolum, slug} çiftleri', () => {
  const ham = hamTohum()
  // `_liste` marka LİSTESİNİN kökü (`/tr/markalar`, tür `kok`): tek parçalıdır ve `[bolum]/page.tsx`te üretilir, bu çiftlerde yoktur.
  const markalarHam = () => Object.fromEntries(Object.entries(ham.marka).filter(([kimlik]) => kimlik !== '_liste'))
  const sayfaBolumleri = [ham.kategori, ham.aileSayfa, ham.aile, ham.uygulama.mekan, ham.uygulama.bina, markalarHam()]

  it.each(DILLER)('%s: hiçbir model adresi derlemede üretilmez (URN-248)', (dil) => {
    const uretilen = new Set(statikParametreler(dil).map(anahtar))
    const modeller = hamCiftler(dil, [ham.model])
    expect(modeller.length).toBeGreaterThan(1000)
    expect(modeller.filter((c) => uretilen.has(anahtar(c)))).toEqual([])
  })

  it.each(DILLER)('%s: çiftler ham tohumdaki adreslerle birebir aynı kümedir (eksik de fazla da yok)', (dil) => {
    const beklenen = hamCiftler(dil, sayfaBolumleri).map(anahtar).sort()
    const gelen = statikParametreler(dil).map(anahtar).sort()
    expect(gelen).toHaveLength(BEKLENEN_DIL_BASINA)
    expect(beklenen).toHaveLength(BEKLENEN_DIL_BASINA)
    expect(gelen).toEqual(beklenen)
  })

  it('iki dilde toplam 356 adres (400 altı); her dilde çiftler tekil', () => {
    const toplam = DILLER.reduce((n, dil) => n + statikParametreler(dil).length, 0)
    expect(toplam).toBe(356)
    for (const dil of DILLER) {
      const anahtarlar = statikParametreler(dil).map(anahtar)
      expect(new Set(anahtarlar).size).toBe(anahtarlar.length)
    }
  })

  it.each(DILLER)('%s: her çift o dilin adresine çözülür ve bölüm adı o dile aittir', (dil) => {
    const turler = new Set<string>()
    for (const { bolum, slug } of statikParametreler(dil)) {
      expect(SAYFA_BOLUMLERI_HAM[dil], `${dil}: ${bolum} bu dilin bölümü değil`).toContain(bolum)
      expect(sayfaBolumu(dil, bolum), `${dil}/${bolum}/${slug}`).not.toBeNull()
      const hedef = adresCoz(`/${dil}/${bolum}/${slug}`)
      expect(hedef, `/${dil}/${bolum}/${slug} çözülemedi`).not.toBeNull()
      expect(hedef?.dil).toBe(dil)
      turler.add(hedef?.tur ?? 'yok')
    }
    // Beş tür birlikte: kategori, üst aile (aileSayfa), seri (aile), uygulama ve marka (URN-202); model derlemede üretilmez.
    expect([...turler].sort()).toEqual(['aile', 'aileSayfa', 'kategori', 'marka', 'uygulama'])
  })

  it('başka dilin bölüm adı sızmaz: tr çiftleri products/applications/brands, en çiftleri urunler/uygulama-alanlari/markalar taşımaz', () => {
    expect(statikParametreler('tr').filter((c) => c.bolum === 'products' || c.bolum === 'applications' || c.bolum === 'brands')).toEqual([])
    expect(statikParametreler('en').filter((c) => c.bolum === 'urunler' || c.bolum === 'uygulama-alanlari' || c.bolum === 'markalar')).toEqual([])
  })

  it('marka sayfaları (URN-202) çiftlerdedir: her dilde 7 marka, marka listesi kökü (`_liste`) değil', () => {
    for (const dil of DILLER) {
      const markaCiftleri = hamCiftler(dil, [markalarHam()])
      expect(markaCiftleri).toHaveLength(BEKLENEN_MARKA_DIL_BASINA)
      const gelen = new Set(statikParametreler(dil).map(anahtar))
      for (const c of markaCiftleri) {
        expect(gelen.has(anahtar(c)), `${dil}: ${anahtar(c)} çiftlerde olmalı`).toBe(true)
        expect(adresCoz(`/${dil}/${c.bolum}/${c.slug}`)?.tur, `${dil}: ${anahtar(c)}`).toBe('marka')
      }
      // Kök (`/tr/markalar`) çift değildir: tek parçalı adres `[bolum]/page.tsx`in işidir.
      expect(statikParametreler(dil).some((c) => c.slug === '' || c.slug === 'markalar' || c.slug === 'brands')).toBe(false)
    }
  })

  it('üst aile sayfaları (URN-190) çiftlerdedir: her dilde 17 adresin hepsi var ve çözülünce aileSayfa türü verir', () => {
    for (const dil of DILLER) {
      const ustAile = hamCiftler(dil, [ham.aileSayfa])
      expect(ustAile).toHaveLength(BEKLENEN_UST_AILE_DIL_BASINA)
      const gelen = new Set(statikParametreler(dil).map(anahtar))
      for (const c of ustAile) {
        expect(gelen.has(anahtar(c)), `${dil}: ${anahtar(c)} çiftlerde olmalı`).toBe(true)
        expect(adresCoz(`/${dil}/${c.bolum}/${c.slug}`)?.tur, `${dil}: ${anahtar(c)}`).toBe('aileSayfa')
      }
    }
  })

  it('URN-233: beş bina adresi iki dilde de önceden üretilir (TR 200 / EN 200 beklenen adresler, sabit literal) ve uygulama türü verir', () => {
    // Beklenen adresler OPS'un karta yazdığı sabit listedir (tohumdan türetilmez): tohum bir adresi düşürürse bu test görür.
    const BINA: Readonly<Record<Dil, readonly string[]>> = {
      tr: ['endustriyel-tesis-havalandirmasi', 'konut-havalandirmasi', 'magaza-ve-avm-havalandirmasi', 'ofis-ve-ticari-bina-havalandirmasi', 'spor-ve-spa-tesisi-havalandirmasi'],
      en: ['industrial-facility-ventilation', 'office-and-commercial-building-ventilation', 'residential-ventilation', 'retail-and-mall-ventilation', 'sports-and-spa-facility-ventilation'],
    }
    for (const dil of DILLER) {
      const bolum = SAYFA_BOLUMLERI_HAM[dil][1]
      const gelen = new Set(statikParametreler(dil).map(anahtar))
      for (const slug of BINA[dil]) {
        expect(gelen.has(anahtar({ bolum: bolum ?? '', slug })), `${dil}: ${slug} çiftlerde olmalı`).toBe(true)
        expect(adresCoz(`/${dil}/${bolum}/${slug}`)?.tur, `${dil}: ${slug}`).toBe('uygulama')
      }
      // Her dilde 16 uygulama adresi (11 mekân + 5 bina) çiftlerdedir; kök (`/tr/uygulama-alanlari`) çift değildir.
      expect(statikParametreler(dil).filter((c) => c.bolum === bolum)).toHaveLength(16)
    }
  })

  it('sayfası olmayan dil atlanır; kural dışı adres sessizce geçilmez, fırlatır', () => {
    const yalnizTr: RotaKaydi[] = [{ tur: 'kategori', kimlik: 'fans', adres: { tr: '/tr/urunler/fanlar', en: '' } }]
    expect(statikParametreler('tr', yalnizTr)).toEqual([{ bolum: 'urunler', slug: 'fanlar' }])
    expect(statikParametreler('en', yalnizTr)).toEqual([])

    const yanlisBolum: RotaKaydi[] = [{ tur: 'kategori', kimlik: 'fans', adres: { tr: '/tr/products/fanlar', en: '' } }]
    expect(() => statikParametreler('tr', yanlisBolum)).toThrow(/fans/)

    // Türü bu rotanın dışında olan kayıt (rehber, sabit, kök) çift üretmez; hata da vermez.
    const baskaTur: RotaKaydi[] = [
      { tur: 'rehber', kimlik: 'fan-secimi', adres: { tr: '/tr/bilgi-merkezi/fan-secimi', en: '/en/knowledge-hub/fan-secimi' } },
      { tur: 'kok', kimlik: 'markalar', adres: { tr: '/tr/markalar', en: '/en/brands' } },
      { tur: 'sabit', kimlik: 'kvkk', adres: { tr: '/tr/yasal/kvkk', en: '' } },
    ]
    expect(statikParametreler('tr', baskaTur)).toEqual([])
  })
})
