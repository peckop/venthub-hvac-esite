import { describe, expect, it } from 'vitest'
import { DILLER, type Dil } from '@/lib/dil'
import { beklenenAdresler, hamTohum, type HamUc } from './ham-tohum'
import { BOLUMLER, TUR_BOLUMU, adresParcala } from './kural'
import { SITE_EKI_KAYITLARI } from './site-eki'
import { ROTA_TABLOSU, adresCakismalari, ortakSonParcalar } from './tablo'
import { tabloUret, tohumSemasi, tohumdanTablo } from './tohum'
import type { RotaKaydi, RotaTuru } from './tipler'

/**
 * INV-YENI-SITE-ROTA-2 — K3 çakışma kapısı (Recep kararı, OPS-698, 11 Aralık 2026; plan §2.8 madde 4, §6 K3):
 *   FARKLI bölümde aynı son parça İZİNLİ; AYNI bölümde aynı ad YASAK. Adreslerde esas Vitrin-ERP prototipidir.
 *
 * BÖLÜM TANIMI (kapı `adresParcala` ile uygular, bu dosya `kural` alanından türetip doğrular):
 *   adres = /<dil>/<bölüm>/<ad>
 *   - dil   : adresin ilk parçası (`tr`, `en`); bölüm her dilde ayrı yazılır (urunler | products).
 *   - ad    : adresin SON parçası (slug, `{param}` şablonu dahil).
 *   - bölüm : dil önekiyle son parça arasındaki yol. Öneksiz sabitlerde ve kök sayfalarda bölüm BOŞTUR ('').
 *   Bölüm adları `adres.json` `kural` alanından gelir: urunler/products (kategori, aile sayfası, seri, model),
 *   uygulama-alanlari/applications (mekân, bina), bilgi-merkezi/knowledge-hub (rehber), markalar/brands (marka);
 *   sabitlerin alt bölümleri (auth, yasal/legal, teklif/quote, odeme/checkout) `kural.sabit`te yazılı değildir ("a.sabit"),
 *   tohumdaki sabit adreslerinden okunur ve aşağıda açıkça sayılır. `auth` (giriş, kayıt, şifre adımları: VRP-36, 11 Aralık
 *   19:37 sürümü) prototipin `kural` metninde hiçbir yerde geçmez; bölüm olarak yalnız sabit adreslerin yolundan görünür.
 *   Çakışma anahtarı (dil, bölüm, ad). Bölüm tam yoldan türediği için bu, "aynı tam adres iki kayıtta" ile aynı
 *   kümeyi verir; K3'ün ayrıca söylediği şey: bölümler arası aynı son parça çakışma SAYILMAZ.
 */

const SABIT_ALT_BOLUMLER: Readonly<Record<Dil, readonly string[]>> = {
  tr: ['', 'auth', 'odeme', 'teklif', 'yasal'],
  en: ['', 'auth', 'checkout', 'legal', 'quote'],
}

function sonParca(adres: string | null): string {
  const ad = adres?.split('/').pop()
  if (ad === undefined || ad === '') throw new Error('tohumda adres yok')
  return ad
}

/** kural alanındaki bir metinden `/<dil>/<bölüm>` biçimindeki ilk bölüm adı. */
function kuralBolumu(metin: string | string[] | undefined, dil: Dil): string | null {
  if (typeof metin !== 'string') return null
  return new RegExp(`/${dil}/([a-z-]+)`).exec(metin)?.[1] ?? null
}

describe('INV-YENI-SITE-ROTA-2: bölüm tanımı kural alanından türer', () => {
  it('kod sabitleri (BOLUMLER, TUR_BOLUMU) tohumdaki kural metinleriyle aynı', () => {
    const { kural } = hamTohum()
    // kural anahtarı -> rota türü. Not: tohumda `kural.seri` `aile` bölümünün (104), `kural.aile` ise `aileSayfa`
    // bölümünün (17) kuralıdır; adlandırma tohumunkidir.
    const eslesme: ReadonlyArray<readonly [string, Exclude<RotaTuru, 'kok' | 'sabit'>]> = [
      ['kategori', 'kategori'],
      ['aile', 'aileSayfa'],
      ['seri', 'aile'],
      ['model', 'urun'],
      ['mekan', 'uygulama'],
      ['bina', 'uygulama'],
      ['rehber', 'rehber'],
      ['marka', 'marka'],
    ]
    let denetlenen = 0
    for (const [anahtar, tur] of eslesme) {
      for (const dil of DILLER) {
        const bolum = kuralBolumu(kural[anahtar], dil)
        if (bolum === null) continue // kural metni bu dili yazmamış (ör. model yalnız TR örneği verir)
        expect(BOLUMLER[TUR_BOLUMU[tur]][dil], `${anahtar}/${dil}`).toBe(bolum)
        denetlenen += 1
      }
    }
    // TR için sekizi de, EN için kategori, aile, mekan, rehber, marka yazılı: en az 13 karşılaştırma.
    expect(denetlenen).toBeGreaterThanOrEqual(13)
  })

  it('kök bölümleri kural.kok metnindeki iki kök ile aynıdır; kök adresi öneksiz bölümdedir', () => {
    const { kural } = hamTohum()
    const metin = kural['kok']
    if (typeof metin !== 'string') throw new Error('kural.kok metin değil')
    for (const dil of DILLER) {
      const kokler = [...metin.matchAll(new RegExp(`/${dil}/([a-z-]+)`, 'g'))].map((m) => m[1])
      expect(kokler.sort()).toEqual([BOLUMLER.urunler[dil], BOLUMLER['uygulama-alanlari'][dil]].sort())
    }
  })

  it('tohumdaki HER adres kendi türünün bölümünde; sabitlerin alt bölümleri sayılı', () => {
    const sapan: string[] = []
    const sabitBolumler: Record<Dil, Set<string>> = { tr: new Set(), en: new Set() }
    for (const b of beklenenAdresler(hamTohum())) {
      const parca = adresParcala(b.adres)
      if (parca === null) {
        sapan.push(`ayrışmadı ${b.adres}`)
        continue
      }
      if (b.tur === 'kok' || b.tur === 'sabit') {
        if (b.tur === 'sabit') sabitBolumler[b.dil].add(parca.bolum)
        if (b.tur === 'kok' && parca.bolum !== '') sapan.push(`kök bölümde ${b.adres}`)
        continue
      }
      const beklenen = BOLUMLER[TUR_BOLUMU[b.tur]][b.dil]
      if (parca.bolum !== beklenen) sapan.push(`${b.tur}:${b.kimlik} ${b.adres} bölüm ${parca.bolum} != ${beklenen}`)
    }
    expect(sapan).toEqual([])
    for (const dil of DILLER) expect([...sabitBolumler[dil]].sort()).toEqual([...SABIT_ALT_BOLUMLER[dil]])
  })
})

describe('INV-YENI-SITE-ROTA-2: bugünkü tohum', () => {
  it('aynı bölümde aynı ad yok (çakışma 0, tohumun kendi _sayim.cakisma değeriyle aynı)', () => {
    expect(hamTohum()._sayim['cakisma']).toBe(0)
    expect(adresCakismalari(ROTA_TABLOSU)).toEqual([])
  })

  it('her (dil, bölüm, ad) anahtarı tek kayda ait', () => {
    const sahipler = new Map<string, string>()
    for (const kayit of ROTA_TABLOSU) {
      for (const dil of DILLER) {
        const adres = kayit.adres[dil]
        if (adres === '') continue
        const parca = adresParcala(adres)
        if (parca === null) throw new Error(`ayrışmayan adres ${adres}`)
        const anahtar = `${parca.dil}|${parca.bolum}|${parca.ad}`
        const onceki = sahipler.get(anahtar)
        expect(onceki === undefined || onceki === `${kayit.tur}:${kayit.kimlik}`, anahtar).toBe(true)
        sahipler.set(anahtar, `${kayit.tur}:${kayit.kimlik}`)
      }
    }
    // 15 Aralık tohumunda 1531 kayıt x 2 dil - 18 (EN'siz rehber yazısı) = 3044 adres; hiçbiri başka kayıtla aynı üçlüyü paylaşmaz.
    // STS-78: site eki kayıtları (iki dilli) tohumun dışında eklenir.
    expect(sahipler.size).toBe(3044 + SITE_EKI_KAYITLARI.length * 2)
  })
})

describe('INV-YENI-SITE-ROTA-2: sabotaj (tohum kopyası bellekte bozulur)', () => {
  function kopyadanTablo(boz: (ham: ReturnType<typeof hamTohum>) => void): readonly RotaKaydi[] {
    const ham = hamTohum()
    boz(ham)
    return tohumdanTablo(tohumSemasi.parse(ham))
  }

  function al(kayitlar: Record<string, HamUc>, kimlik: string): HamUc {
    const kayit = kayitlar[kimlik]
    if (kayit === undefined) throw new Error(`tohumda ${kimlik} yok`)
    return kayit
  }

  it('AYNI bölüm, aynı ad (aile sayfası ve kategori, TR): kırmızı', () => {
    const tablo = kopyadanTablo((ham) => {
      al(ham.aileSayfa, 'lineo').tr = al(ham.kategori, 'konut').tr
    })
    expect(adresCakismalari(tablo)).toEqual(['/tr/urunler/konut-havalandirma-urunleri'])
  })

  it('AYNI bölüm, aynı ad (seri ve kategori, EN): kırmızı; TR tarafı bozulmaz', () => {
    const tablo = kopyadanTablo((ham) => {
      al(ham.aile, 'vortice-lineo').en = al(ham.kategori, 'konut').en
    })
    expect(adresCakismalari(tablo)).toEqual(['/en/products/residential-ventilation-products'])
  })

  it('AYNI bölüm, aynı ad (mekân ve bina): kırmızı', () => {
    const tablo = kopyadanTablo((ham) => {
      al(ham.uygulama.bina, 'konut').tr = al(ham.uygulama.mekan, 'mutfak').tr
    })
    expect(adresCakismalari(tablo)).toEqual(['/tr/uygulama-alanlari/mutfak-havalandirmasi'])
  })

  it('öneksiz bölümde sabit ile kök aynı adı alırsa: kırmızı', () => {
    const tablo = kopyadanTablo((ham) => {
      al(ham.sabit, 'belgeler').tr = al(ham.kok, 'urunler').tr
    })
    expect(adresCakismalari(tablo)).toEqual(['/tr/urunler'])
  })

  it('FARKLI bölüm, aynı son parça: yeşil (izinli) ve ortak parça raporlanır', () => {
    const tablo = kopyadanTablo((ham) => {
      al(ham.rehber, 'sessiz-fan-secimi').tr = `/tr/bilgi-merkezi/${sonParca(al(ham.kategori, 'konut').tr)}`
      al(ham.marka, 'seat').en = `/en/brands/${sonParca(al(ham.uygulama.mekan, 'mutfak').en)}`
    })
    expect(adresCakismalari(tablo)).toEqual([])
    expect(ortakSonParcalar(tablo)).toEqual([
      { dil: 'en', ad: 'kitchen-ventilation', bolumler: ['applications', 'brands'] },
      { dil: 'tr', ad: 'konut-havalandirma-urunleri', bolumler: ['bilgi-merkezi', 'urunler'] },
    ])
  })

  it('öneksiz sabit ile bölümlü bir kayıt aynı son parçayı taşıyabilir: yeşil', () => {
    const tablo = kopyadanTablo((ham) => {
      al(ham.rehber, 'frekans-konvertoru').tr = '/tr/bilgi-merkezi/destek'
    })
    expect(adresCakismalari(tablo)).toEqual([])
    expect(ortakSonParcalar(tablo)).toEqual([{ dil: 'tr', ad: 'destek', bolumler: ['', 'bilgi-merkezi'] }])
  })

  it('bozulmamış tohumda ortak son parça raporu: yalnız hava-perdesi (bilgi-merkezi ve hesapla; izinli durum, ölçüm sabitidir)', () => {
    /* 11 Aralık ölçümü 0 idi; TSR-331 (OPS-1001) /tr/hesapla/hava-perdesi adresini ekledi, rehber /tr/bilgi-merkezi/hava-perdesi ile son parçası aynı.
       Bölümleri farklı olduğu için adres çakışması yok (üstteki adresCakismalari testleri yeşil); yeni ortak parça eklenirse bu satır bilerek değişir. */
    expect(ortakSonParcalar(ROTA_TABLOSU)).toEqual([{ dil: 'tr', ad: 'hava-perdesi', bolumler: ['bilgi-merkezi', 'hesapla'] }])
  })
})

describe('adresCakismalari sözleşmesi (iskelet imzası korunur)', () => {
  const kayit = (tur: RotaTuru, kimlik: string, tr: string, en: string): RotaKaydi => ({ tur, kimlik, adres: { tr, en } })

  it('aynı kaydın tekrarı çakışma değil; farklı kayıtta aynı adres çakışma; sonuç sıralı ve tekil', () => {
    const a = kayit('kategori', 'a', '/tr/urunler/x', '/en/products/x')
    expect(adresCakismalari([a, a])).toEqual([])
    const b = kayit('aile', 'b', '/tr/urunler/x', '/en/products/x')
    const c = kayit('aileSayfa', 'c', '/tr/urunler/x', '/en/products/z')
    expect(adresCakismalari([a, b, c])).toEqual(['/en/products/x', '/tr/urunler/x'])
  })

  it('dil önekli olmayan sabit adres (iskelet testi) çakışmaz; boş adres (sayfası olmayan dil) sayılmaz', () => {
    expect(adresCakismalari([kayit('sabit', 's', '/s', '/s')])).toEqual([])
    const bos1 = kayit('rehber', 'r1', '/tr/bilgi-merkezi/a', '')
    const bos2 = kayit('rehber', 'r2', '/tr/bilgi-merkezi/b', '')
    expect(adresCakismalari([bos1, bos2])).toEqual([])
  })

  it('aynı bölümde aynı ad: tür ve kimlik farklı olsa da çakışma; farklı dilde aynı ad çakışma değil', () => {
    const tablo = tabloUret([
      { tur: 'kategori', kimlik: 'k', slug: { tr: 'ortak', en: 'ortak' } },
      { tur: 'aile', kimlik: 's', slug: { tr: 'ortak', en: 'baska' } },
    ])
    // TR'de aynı bölüm (urunler) ve aynı ad: çakışma. EN'de adlar farklı (ortak / baska): çakışma yok.
    expect(adresCakismalari(tablo)).toEqual(['/tr/urunler/ortak'])
  })
})
