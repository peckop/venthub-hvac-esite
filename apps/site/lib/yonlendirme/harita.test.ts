// @vitest-environment node
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { dilOnekiKarari } from '@/lib/dil-oneki'
import { adresCoz, ROTA_TABLOSU } from '@/lib/rota'
import { hamTohum } from '@/lib/rota/ham-tohum'
import { haritaKur, KARAR_GIRDILERI, VITRIN_DISI_KOKLER as URETICI_VITRIN_DISI_KOKLER } from '../../scripts/yonlendirme-uret.mjs'
import { HEDEFSIZ, KARAR_BEKLIYOR } from './bekleyenler'
import { HARITA_SATIRLARI } from './harita'
import { ESKI_ADRES_HARITASI, yonlendirmeHedefi } from './index'
import ozet from './kaynak-ozeti.json'

/**
 * INV-ADRES-HARITA-1 (ALT-261 Dalga 0 parça E; cetvel docs/standards/adres-semasi-standard.md A7, A9, §3, §7).
 * Eski adres -> yeni adres 308 haritası (`harita.ts`, `scripts/yonlendirme-uret.mjs` üretir):
 *  (a) her hedef rota tablosunda, ayrı sayfası olan (200 olacak) bir adres;
 *  (b) zincir yok: hedef başka bir anahtar değil (tek sıçrama);
 *  (c) hedefte sondaki `/`, `//`, `\`, `?`, `#`, boşluk, denetim karakteri ve DEL (0x7f) yok. `dil-oneki.ts` `guvenliHedefMi`
 *      sondaki `/` ve DEL'i geçirir (denetçi bulgusu); bu kapı onları DERLEME ZAMANINDA yakalar;
 *  (d) anahtar, yeni sitenin yaşayan bir adresi değil (yeni adres yönlendirilemez);
 *  (e) sayı sabit ve raporlanmış (özet dosyasıyla eşit); boş harita kırmızı.
 * Beklenen değer yükleyiciden bağımsız ham tohumdan ve `adresCoz`'dan gelir; harita kendi kendini doğrulamaz.
 */

const DEPO_KOKU = path.resolve(import.meta.dirname, '../../../..')
const URN_KLASORU = path.join(DEPO_KOKU, 'docs/plans/rec-300-adres-esleme')
const TOHUM_YOLU = path.join(import.meta.dirname, '../rota/tohum/adres.json')

/** Haritanın üretildiği sayılar (kaynak-ozeti.json ile eşit olmalı). Değişirse üretici yeniden koşulur, sayı bilerek güncellenir. */
const BEKLENEN_SATIR = 386
const BEKLENEN_KAYNAK = { karar: 2, adres: 4, alt263: 158, urn157: 222 } as const

/**
 * Vitrin dışı kökler (`app/[lang]` altında vitrin olmayan rota kökleri): altındaki yol yeni sitenin KENDİ rotasıdır
 * (`/tr/panel`; `/tr/auth/*` oturum rotaları, Dalga 2), eski adres anahtarı olamaz. Üreticideki `VITRIN_DISI_KOKLER` ile aynı liste;
 * `app/[lang]` dizininden türeyen kökler bu listede olmalı (yeni kök eklenip buraya yazılmazsa test kırmızı).
 */
const VITRIN_DISI_KOKLER: readonly string[] = ['panel', 'auth']
const VITRIN_DISI_ANAHTAR = new RegExp(`^/(?:tr|en)/(?:${VITRIN_DISI_KOKLER.join('|')})(?:/|$)`)
const LANG_DIZINI = path.join(import.meta.dirname, '../../app/[lang]')

/** Kapı satırı: üretilmiş harita satırı (`HaritaSatiri`) buna atanabilir; sabotajlar bilinmeyen kaynak da yazabilir. */
type Satir = readonly [eski: string, yeni: string, kaynak: string]

const ANAHTAR_BICIMI = /^\/(?:tr|en)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/
/** Hedefte yasak: sorgu, parça, ters eğik çizgi, boşluk, denetim karakteri (0x00-0x1f), DEL (0x7f). */
const YASAK_HEDEF_KARAKTERI = /[?#\\\u0000- \u007f]/
const KAYNAKLAR: readonly string[] = ['karar', 'adres', 'alt263', 'urn157']
const KARAR_NEDENLERI: readonly string[] = ['alt263-karar-gerek']
const HEDEFSIZ_NEDENLERI: readonly string[] = [
  'alt263-prototipte-yok',
  'alt263-prototipte-yok-karar-gerek',
  'alt263-prototipte-yok+urn157-eslesmeyen',
  'hedef-bayat',
  'urn157-410',
  'urn157-410+alt263-prototipte-yok-karar-gerek',
  'urn157-eslesmeyen',
  'vitrin-disi-kok',
]

/** Hedef biçimi bozuk mu: tek eğik çizgiyle başlamıyor, `//` içeriyor, sonda `/`, ya da yasak karakter (sorgu, parça, `\`, boşluk, denetim, DEL). */
function hedefBicimiBozuk(yeni: string): boolean {
  return !yeni.startsWith('/') || yeni.startsWith('//') || yeni.includes('//') || yeni.endsWith('/') || YASAK_HEDEF_KARAKTERI.test(yeni)
}

/** `app/[lang]` altındaki vitrin dışı kök segmentleri: `(vitrin)` dışındaki rota grupları ve düz dizinler (dinamik/özel dizinler hariç). */
function vitrinDisiKokleriDizindenBul(dizin: string = LANG_DIZINI): string[] {
  const kokler: string[] = []
  for (const girdi of readdirSync(dizin, { withFileTypes: true })) {
    if (!girdi.isDirectory() || girdi.name.startsWith('[') || girdi.name.startsWith('_')) continue
    if (!girdi.name.startsWith('(')) kokler.push(girdi.name)
    else if (girdi.name !== '(vitrin)') kokler.push(...vitrinDisiKokleriDizindenBul(path.join(dizin, girdi.name)))
  }
  return [...new Set(kokler)].sort()
}

function lf(metin: string): string {
  return metin.replace(/\r\n/g, '\n')
}

function sha256(metin: string): string {
  return createHash('sha256').update(lf(metin), 'utf8').digest('hex')
}

function dosya(yol: string): string {
  return readFileSync(yol, 'utf8')
}

// --- gerçek kaynaklar (yükleyiciden bağımsız) ---------------------------------------------------------------------------

const ham = hamTohum()
/** Ayrı sayfa çizilmeyen seri adresleri (`sayfa:false`): rota tablosunda vardır ama 200 olmaz. */
const SAYFASIZ_SERILER = new Set(
  Object.entries(ham.aile as Record<string, { sayfa?: boolean }>)
    .filter(([, uc]) => uc.sayfa === false)
    .map(([kimlik]) => kimlik),
)
const KAYITLAR = new Map(ROTA_TABLOSU.map((k) => [`${k.tur}\u0000${k.kimlik}`, k]))

/** Hedef gerçekten 200 verecek bir sayfa mı: `adresCoz` çözer, şablon değil, yönlenen ya da sayfasız kayıt değil. */
function yayindaMi(hedef: string): boolean {
  if (hedef.includes('{')) return false
  const cozum = adresCoz(hedef)
  if (cozum === null || cozum.parametreler !== undefined) return false
  const kayit = KAYITLAR.get(`${cozum.tur}\u0000${cozum.kimlik}`)
  if (kayit === undefined || kayit.yonlenir !== undefined) return false
  if (cozum.tur === 'aile' && SAYFASIZ_SERILER.has(cozum.kimlik)) return false
  return true
}

type IhlalKodu =
  | 'bos'
  | 'anahtar-bicim'
  | 'anahtar-tekrar'
  | 'yeni-adres-anahtar'
  | 'kaynak-bilinmiyor'
  | 'hedef-yok'
  | 'hedef-bicim'
  | 'zincir'
  | 'kendine'
  | 'dil-uyumsuz'
  | 'vitrin-disi-kok'
  | 'hedef-bos'

/** Hedef seri ya da aile sayfasında kaç model var (ham tohumdan); seri/aile sayfası olmayan hedef için `null`. */
function hedefModelSayisi(hedef: string): number | null {
  const cozum = adresCoz(hedef)
  if (cozum === null) return null
  const sayi = (seri: string): number => Object.values(ham.model).filter((m) => (m as { aile?: string }).aile === seri).length
  if (cozum.tur === 'aile') return sayi(cozum.kimlik)
  if (cozum.tur === 'aileSayfa') {
    const seriler = (ham.aileSayfa[cozum.kimlik] as { seriler?: string[] } | undefined)?.seriler ?? []
    return seriler.reduce((n, s) => n + sayi(s), 0)
  }
  return null
}

interface Ihlal {
  kod: IhlalKodu
  eski: string
  ayrinti: string
}

/** INV-ADRES-HARITA-1'in kendisi: satır dizisini sınar, ihlalleri döndürür (boş dizi = sağlam). */
function haritaIhlalleri(satirlar: readonly Satir[], modelSayisi: (hedef: string) => number | null = hedefModelSayisi): Ihlal[] {
  const ihlaller: Ihlal[] = []
  const ekle = (kod: IhlalKodu, eski: string, ayrinti: string): void => {
    ihlaller.push({ kod, eski, ayrinti })
  }
  if (satirlar.length === 0) {
    ekle('bos', '', 'harita boş: boş haritayla yayın yok (A7)')
    return ihlaller
  }
  const anahtarlar = new Set(satirlar.map(([eski]) => eski))
  const gorulen = new Set<string>()
  for (const [eski, yeni, kaynak] of satirlar) {
    if (gorulen.has(eski)) ekle('anahtar-tekrar', eski, 'aynı anahtar iki kez (her anahtarın tek hedefi vardır)')
    gorulen.add(eski)
    if (!ANAHTAR_BICIMI.test(eski)) ekle('anahtar-bicim', eski, 'anahtar dil önekli, sorgusuz, sondaki / olmayan küçük harf yol değil')
    if (adresCoz(eski) !== null) ekle('yeni-adres-anahtar', eski, 'anahtar yeni sitenin yaşayan adresi (yeni adres yönlendirilemez)')
    // Rota tablosu yalnız vitrin adreslerini bilir; panel ve oturum rotaları (app/[lang]) ondan görünmez, ayrıca yasaklanır.
    if (VITRIN_DISI_ANAHTAR.test(eski)) ekle('vitrin-disi-kok', eski, 'anahtar vitrin dışı kökte (panel/auth): yeni sitenin kendi rotası, yönlendirilemez')
    if (!KAYNAKLAR.includes(kaynak)) ekle('kaynak-bilinmiyor', eski, `kaynak ${kaynak}`)

    if (hedefBicimiBozuk(yeni)) {
      ekle('hedef-bicim', eski, `hedef ${JSON.stringify(yeni)}: sondaki /, //, \\, ?, #, boşluk, denetim karakteri ya da DEL`)
    }
    if (!yayindaMi(yeni)) ekle('hedef-yok', eski, `hedef ${JSON.stringify(yeni)} rota tablosunda ayrı sayfası olan bir adres değil`)
    else if (modelSayisi(yeni) === 0) ekle('hedef-bos', eski, `hedef ${yeni} serisinde/aile sayfasında model yok (boş sayfaya 308 yumuşak 404 olur)`)
    if (anahtarlar.has(yeni)) ekle('zincir', eski, `hedef ${yeni} başka bir anahtar (iki sıçrama)`)
    if (yeni === eski) ekle('kendine', eski, 'hedef anahtarın kendisi (döngü)')
    const dil = /^\/(tr|en)\//.exec(eski)?.[1]
    if (dil !== undefined && !yeni.startsWith(`/${dil}/`)) ekle('dil-uyumsuz', eski, `hedef ${yeni} anahtarın diliyle (${dil}) başlamıyor`)
  }
  return ihlaller
}

const kodlar = (ihlaller: readonly Ihlal[]): IhlalKodu[] => [...new Set(ihlaller.map((i) => i.kod))].sort()

function haritaSatiri(sira: number): Satir {
  const satir = HARITA_SATIRLARI[sira]
  if (satir === undefined) throw new Error(`harita ${String(sira + 1)} satırdan kısa`)
  return satir
}

// --- gerçek harita ----------------------------------------------------------------------------------------------------

describe('INV-ADRES-HARITA-1 · gerçek harita', () => {
  it('(e) sayı sabit, özetle eşit ve kaynağa göre dağılım raporlanmış; harita boş değil', () => {
    expect(HARITA_SATIRLARI.length).toBe(BEKLENEN_SATIR)
    expect(ozet.sayimlar.harita).toBe(BEKLENEN_SATIR)
    expect(ozet.sayimlar.haritaKaynaga).toEqual(BEKLENEN_KAYNAK)
    for (const kaynak of KAYNAKLAR) {
      expect(HARITA_SATIRLARI.filter((s) => s[2] === kaynak).length, kaynak).toBe(
        BEKLENEN_KAYNAK[kaynak as keyof typeof BEKLENEN_KAYNAK],
      )
    }
    expect(ESKI_ADRES_HARITASI.size).toBe(BEKLENEN_SATIR)
    expect(ozet.sayimlar.haritaDile.tr + ozet.sayimlar.haritaDile.en).toBe(BEKLENEN_SATIR)
    expect(HARITA_SATIRLARI.filter((s) => s[0].startsWith('/tr/')).length).toBe(ozet.sayimlar.haritaDile.tr)
    expect(HARITA_SATIRLARI.filter((s) => s[0].startsWith('/en/')).length).toBe(ozet.sayimlar.haritaDile.en)
  })

  it('(a)(b)(c)(d) hiçbir ihlal yok: hedef 200, zincir yok, hedef temiz, anahtar yeni adres değil', () => {
    expect(haritaIhlalleri(HARITA_SATIRLARI)).toEqual([])
  })

  it('karar girdileri (kaynak "karar"): Lineo Quiet TR/EN haritada, hedef serisinde model var (boş sayfaya 308 yok)', () => {
    const kararSatirlari = HARITA_SATIRLARI.filter((s) => s[2] === 'karar').map(([eski, yeni]) => ({ eski, hedef: yeni }))
    expect(kararSatirlari).toEqual(ozet.kararGirdileri.map(({ eski, hedef }) => ({ eski, hedef })))
    expect(kararSatirlari).toEqual([
      { eski: '/en/products/vortice-lineo-quiet-sessiz-kanal-fanlari', hedef: '/en/products/vortice-lineo-quiet' },
      { eski: '/tr/products/vortice-lineo-quiet-sessiz-kanal-fanlari', hedef: '/tr/urunler/vortice-lineo-quiet' },
    ])
    for (const { hedef } of kararSatirlari) expect(hedefModelSayisi(hedef), hedef).toBe(12)
  })

  it('hiçbir hedef boş sayfa değil: her seri ve aile sayfası hedefinde en az bir model var', () => {
    const bos = HARITA_SATIRLARI.filter(([, yeni]) => hedefModelSayisi(yeni) === 0).map(([eski, yeni]) => `${eski} -> ${yeni}`)
    expect(bos).toEqual([])
    expect(HARITA_SATIRLARI.filter(([, yeni]) => hedefModelSayisi(yeni) !== null).length).toBeGreaterThan(100)
  })

  it('vitrin dışı kökler: liste app/[lang] dizininden türeyen köklerle uyumlu; haritada panel/auth anahtarı yok', () => {
    const dizinden = vitrinDisiKokleriDizindenBul()
    expect(dizinden).toContain('panel')
    for (const kok of dizinden) expect(VITRIN_DISI_KOKLER, `app/[lang]/${kok} vitrin dışı kök listesinde olmalı`).toContain(kok)
    expect(VITRIN_DISI_KOKLER).toContain('auth') // önlem: /tr/auth/* oturum rotaları Dalga 2'de gelir; bugün apps/site'ta rota, prototip kopyasında adres yok (ölçüldü 11 Aralık)
    expect(HARITA_SATIRLARI.filter(([eski]) => VITRIN_DISI_ANAHTAR.test(eski)).map(([eski]) => eski)).toEqual([])
    // `panelist` gibi önek benzeri ad vitrin dışı kök DEĞİL (segment sınırı).
    expect(VITRIN_DISI_ANAHTAR.test('/tr/panelist')).toBe(false)
    expect(VITRIN_DISI_ANAHTAR.test('/tr/panel')).toBe(true)
    expect(VITRIN_DISI_ANAHTAR.test('/en/auth/login')).toBe(true)
    expect(VITRIN_DISI_ANAHTAR.test('/tr/products/panel')).toBe(false)
  })

  it('satırlar anahtara göre sıralı ve tekil (kararlı çıktı)', () => {
    const anahtarlar = HARITA_SATIRLARI.map((s) => s[0])
    expect(anahtarlar).toEqual([...anahtarlar].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
    expect(new Set(anahtarlar).size).toBe(anahtarlar.length)
  })

  it('A9: her eski adres proxy kararında TEK sıçrama (308) ve ikinci istek 200 (dil önekli yeni adres geçer)', () => {
    for (const [eski, yeni] of HARITA_SATIRLARI) {
      const birinci = dilOnekiKarari({ yol: eski, harita: ESKI_ADRES_HARITASI })
      expect(birinci, eski).toEqual({ tur: 'eski-adres', durum: 308, hedefYol: yeni })
      expect(dilOnekiKarari({ yol: yeni, harita: ESKI_ADRES_HARITASI }), `${eski} -> ${yeni}`).toEqual({ tur: 'gec' })
    }
  })

  it('oturum adresleri (/tr/auth/*, VRP-36) haritada anahtar DEĞİL: proxy dokunmadan geçirir (dil önekli yol)', () => {
    // VRP-36 giriş/kayıt/şifre adreslerini /<dil>/auth/* olarak ekledi (canlıdaki yolla aynı): yönlendirme yok, 200.
    for (const dil of ['tr', 'en']) {
      for (const sayfa of ['login', 'register', 'callback', 'forgot-password', 'reset-password']) {
        const yol = `/${dil}/auth/${sayfa}`
        expect(ESKI_ADRES_HARITASI.has(yol), yol).toBe(false)
        expect(dilOnekiKarari({ yol, harita: ESKI_ADRES_HARITASI }), yol).toEqual({ tur: 'gec' })
      }
    }
  })

  it('sondaki / ile gelen eski adres de aynı tek 308 olur (normalizasyon haritadan önce)', () => {
    const [eski, yeni] = haritaSatiri(0)
    expect(dilOnekiKarari({ yol: `${eski}/`, harita: ESKI_ADRES_HARITASI })).toEqual({ tur: 'eski-adres', durum: 308, hedefYol: yeni })
    expect(yonlendirmeHedefi(eski)).toBe(yeni)
    expect(yonlendirmeHedefi(`${eski}/`)).toBeNull() // anahtar normalleştirilmiştir; kırpma çağıranın (proxy) işi
  })
})

// --- bekleyen listeler --------------------------------------------------------------------------------------------------

describe('INV-ADRES-HARITA-1 · haritaya girmeyenler (karar bekliyor, hedefsiz)', () => {
  const haritaAnahtarlari = new Set(HARITA_SATIRLARI.map((s) => s[0]))

  it('sayıları özetle eşit; nedenler bilinen kodlar; anahtarlar tekil', () => {
    expect(KARAR_BEKLIYOR.length).toBe(ozet.sayimlar.karar)
    expect(HEDEFSIZ.length).toBe(ozet.sayimlar.hedefsiz)
    for (const [, , neden] of KARAR_BEKLIYOR) expect(KARAR_NEDENLERI).toContain(neden)
    for (const [, neden] of HEDEFSIZ) expect(HEDEFSIZ_NEDENLERI).toContain(neden)
    const hepsi = [...KARAR_BEKLIYOR.map((s) => s[0]), ...HEDEFSIZ.map((s) => s[0])]
    expect(new Set(hepsi).size).toBe(hepsi.length)
  })

  it('hiçbiri haritada değil (karar gelmeden yönlendirme üretilmez)', () => {
    for (const [eski] of KARAR_BEKLIYOR) expect(haritaAnahtarlari.has(eski), eski).toBe(false)
    for (const [eski] of HEDEFSIZ) expect(haritaAnahtarlari.has(eski), eski).toBe(false)
  })

  it('karar bekleyenin aday hedefi yayında bir adres (karar "evet" gelirse harita kapısını geçer)', () => {
    for (const [eski, aday] of KARAR_BEKLIYOR) {
      expect(yayindaMi(aday), `${eski} -> ${aday}`).toBe(true)
    }
  })
})

// --- bütünlük ve kaynak bağı ----------------------------------------------------------------------------------------------

describe('INV-ADRES-HARITA-1 · bütünlük ve kaynak bağı', () => {
  it('çıktı dosyaları özetteki sha256 ile eşit (elle düzenleme ya da yarım üretim kırmızı)', () => {
    expect(sha256(dosya(path.join(import.meta.dirname, 'harita.ts')))).toBe(ozet.cikti['harita.ts'])
    expect(sha256(dosya(path.join(import.meta.dirname, 'bekleyenler.ts')))).toBe(ozet.cikti['bekleyenler.ts'])
  })

  it('harita, rota tablosunun tohumuyla AYNI prototip kopyasından üretildi (tohum değişip harita bayatlamasın)', () => {
    expect(sha256(dosya(TOHUM_YOLU))).toBe(ozet.kaynaklar.prototip.sha256)
  })

  it('URN-157 ve canlı site haritası görüntüsü özetteki sha256 ile eşit (kaynak sessizce değişmedi)', () => {
    expect(sha256(dosya(path.join(URN_KLASORU, 'eski-yeni.csv')))).toBe(ozet.kaynaklar.urn157.sha256)
    expect(sha256(dosya(path.join(URN_KLASORU, 'canli-site-haritasi-2026-11-10.txt')))).toBe(ozet.kaynaklar.siteHaritasi.sha256)
  })

  it('urn157 satırının anahtarı URN-157 tablosunda; adres satırı prototipin yonlenSabit çiftiyle birebir', () => {
    const csv = lf(dosya(path.join(URN_KLASORU, 'eski-yeni.csv'))).split('\n')
    for (const [eski] of HARITA_SATIRLARI.filter((s) => s[2] === 'urn157')) {
      expect(
        csv.some((satir) => satir.startsWith(`${eski};`)),
        eski,
      ).toBe(true)
    }
    const tohum = JSON.parse(dosya(TOHUM_YOLU)) as { yonlenSabit: [string, string][] }
    expect(HARITA_SATIRLARI.filter((s) => s[2] === 'adres').length).toBe(tohum.yonlenSabit.length)
    for (const [eski, yeni] of tohum.yonlenSabit) {
      // Hedefteki #parça atılır (haritada # yasak, A7); parça sunucu yönlendirmesinde zaten taşınmaz.
      expect(HARITA_SATIRLARI.find((s) => s[0] === eski)?.[1]).toBe(yeni.split('#')[0])
    }
  })

  it('canlı site haritası görüntüsündeki her adres: haritada, yeni sitede aynı yolla ya da bekleyen listede (eksik yok)', () => {
    const adresler = lf(dosya(path.join(URN_KLASORU, 'canli-site-haritasi-2026-11-10.txt')))
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s !== '')
    expect(adresler.length).toBe(ozet.kaynaklar.siteHaritasi.yolSayisi)
    const bekleyen = new Set([...KARAR_BEKLIYOR.map((s) => s[0]), ...HEDEFSIZ.map((s) => s[0])])
    const eksik = adresler.filter(
      (yol) => !ESKI_ADRES_HARITASI.has(yol) && adresCoz(yol) === null && yol !== '/tr' && yol !== '/en' && !bekleyen.has(yol),
    )
    expect(eksik).toEqual([])
    expect(ozet.siteHaritasiKapsami.eksik).toBe(0)
  })
})

// --- sabotajlar ---------------------------------------------------------------------------------------------------------

describe('INV-ADRES-HARITA-1 · sabotaj: bozuk satır kapıyı kırmızı yapar', () => {
  const [eski0, yeni0] = haritaSatiri(0)
  const [eski1] = haritaSatiri(1)
  // Hiçbir satırın hedefi olmayan, yaşayan bir adres: anahtar yapılınca yalnız bu satır kırmızı olur.
  const YASAYAN_MODEL_ADRESI = Object.values(ham.model)[0]?.tr ?? ''

  const sabotajlar: ReadonlyArray<[ad: string, satir: Satir, beklenen: IhlalKodu]> = [
    ['zincir: hedef başka bir anahtar', ['/tr/category/zz-sabotaj-zincir', eski1, 'urn157'], 'zincir'],
    ['var olmayan hedef', ['/tr/category/zz-sabotaj-yok', '/tr/urunler/zz-boyle-bir-sayfa-yok', 'urn157'], 'hedef-yok'],
    ['sondaki / (gerçek hedef + /)', ['/tr/category/zz-sabotaj-egik', `${yeni0}/`, 'urn157'], 'hedef-bicim'],
    ['DEL (0x7f) hedefin sonunda', ['/tr/category/zz-sabotaj-del', `${yeni0}\u007f`, 'urn157'], 'hedef-bicim'],
    ['DEL (0x7f) hedefin ortasında', ['/tr/category/zz-sabotaj-del-orta', '/tr/ur\u007funler', 'urn157'], 'hedef-bicim'],
    ['// ile açık yönlendirme (başta)', ['/tr/category/zz-sabotaj-acik', '//evil.example', 'urn157'], 'hedef-bicim'],
    ['// hedefin ortasında (/tr//urunler)', ['/tr/category/zz-sabotaj-cift', '/tr//urunler', 'urn157'], 'hedef-bicim'],
    ['vitrin dışı kök: /tr/panel anahtar', ['/tr/panel', yeni0, 'urn157'], 'vitrin-disi-kok'],
    ['vitrin dışı kök: /en/panel anahtar', ['/en/panel', '/en/products', 'urn157'], 'vitrin-disi-kok'],
    ['vitrin dışı kök: /tr/panel/siparisler alt yolu', ['/tr/panel/siparisler', yeni0, 'urn157'], 'vitrin-disi-kok'],
    ['vitrin dışı kök: /tr/auth/login anahtar (VRP-36)', ['/tr/auth/login', yeni0, 'urn157'], 'vitrin-disi-kok'],
    ['vitrin dışı kök: /en/auth anahtar', ['/en/auth', '/en/products', 'urn157'], 'vitrin-disi-kok'],
    ['ters eğik çizgi', ['/tr/category/zz-sabotaj-ters', '/tr/urunler\\x', 'urn157'], 'hedef-bicim'],
    ['sorgu (?)', ['/tr/category/zz-sabotaj-sorgu', `${yeni0}?sku=1`, 'urn157'], 'hedef-bicim'],
    ['parça (#)', ['/tr/category/zz-sabotaj-parca', `${yeni0}#sss`, 'urn157'], 'hedef-bicim'],
    ['boşluk', ['/tr/category/zz-sabotaj-bosluk', `${yeni0} `, 'urn157'], 'hedef-bicim'],
    ['denetim karakteri (tab)', ['/tr/category/zz-sabotaj-tab', `${yeni0}\t`, 'urn157'], 'hedef-bicim'],
    ['kendine yönlenen', [eski0, eski0, 'urn157'], 'kendine'],
    ['dil uyumsuz (tr anahtar, en hedef)', ['/tr/category/zz-sabotaj-dil', '/en/products', 'urn157'], 'dil-uyumsuz'],
    ['anahtar yeni sitenin yaşayan adresi (bir model sayfası)', [YASAYAN_MODEL_ADRESI, yeni0, 'urn157'], 'yeni-adres-anahtar'],
    ['anahtar biçimi: sondaki /', ['/tr/category/zz-sabotaj-anahtar/', yeni0, 'urn157'], 'anahtar-bicim'],
    ['anahtar biçimi: büyük harf', ['/tr/category/ZZ-Sabotaj', yeni0, 'urn157'], 'anahtar-bicim'],
    ['anahtar biçimi: sorgu', ['/tr/products/zz?sku=1', yeni0, 'urn157'], 'anahtar-bicim'],
    ['bilinmeyen kaynak', ['/tr/category/zz-sabotaj-kaynak', yeni0, 'elle'], 'kaynak-bilinmiyor'],
    ['ayrı sayfası olmayan seri (sayfa:false)', ['/tr/category/zz-sabotaj-sayfasiz', '/tr/urunler/avens-qe-b-kasa', 'urn157'], 'hedef-yok'],
    [
      'sayfa çizmeyen mekân (yonlenir)',
      ['/tr/category/zz-sabotaj-yonlenen', '/tr/uygulama-alanlari/siginak-havalandirmasi', 'urn157'],
      'hedef-yok',
    ],
    ['şablon adres (teklif/{no})', ['/tr/category/zz-sabotaj-sablon', '/tr/teklif/{no}', 'urn157'], 'hedef-yok'],
  ]

  it('sabotajsız harita temiz (kontrol)', () => {
    expect(haritaIhlalleri(HARITA_SATIRLARI)).toEqual([])
  })

  it.each(sabotajlar)('%s', (_ad, satir, beklenenKod) => {
    const ihlaller = haritaIhlalleri([...HARITA_SATIRLARI, satir])
    expect(kodlar(ihlaller)).toContain(beklenenKod)
    // Tek satır eklendi: ihlal yalnız o satıra bağlı (gerçek satırlar temiz kalır).
    expect(new Set(ihlaller.map((i) => i.eski)).size).toBeLessThanOrEqual(1)
  })

  it.each([
    ['/tr//urunler', true],
    ['/tr/urunler//x', true],
    ['//evil.example', true],
    ['/tr/urunler/', true],
    ['/tr/urunler\u007f', true],
    ['/tr/ur\u007funler', true],
    ['/tr/urunler?sku=1', true],
    ['/tr/urunler#sss', true],
    ['/tr/ur\\unler', true],
    ['/tr/ur unler', true],
    ['/tr/ur\tunler', true],
    ['/tr/ur\u0000unler', true],
    ['tr/urunler', true],
    ['/tr/urunler', false],
    ['/en/products/x-p-vrt-253490106xn', false],
  ])('hedef biçimi %j bozuk mu (çözücüden bağımsız yüklem): %s', (yeni, bozuk) => {
    expect(hedefBicimiBozuk(yeni)).toBe(bozuk)
  })

  it('hedef-bos: modeli olmayan seriye 308 kırmızı (model sayısı enjekte edilir; ham tohumda modelsiz seri yok)', () => {
    const lineo = '/tr/urunler/vortice-lineo-quiet'
    const bosluk = (hedef: string): number | null => (hedef === lineo ? 0 : hedefModelSayisi(hedef))
    const ihlaller = haritaIhlalleri([...HARITA_SATIRLARI, ['/tr/category/zz-sabotaj-bos', lineo, 'urn157']], bosluk)
    expect(kodlar(ihlaller)).toContain('hedef-bos')
    // Aynı hedefe giden gerçek satırlar da (karar girdisi) kırmızı olur: harita boş sayfaya yönlendiriyordu.
    expect(ihlaller.filter((i) => i.kod === 'hedef-bos').length).toBeGreaterThan(1)
  })

  it('aynı anahtar iki kez', () => {
    expect(kodlar(haritaIhlalleri([...HARITA_SATIRLARI, [eski0, yeni0, 'urn157']]))).toContain('anahtar-tekrar')
  })

  it('zincir: gerçek bir hedef anahtar yapılırsa hem zincir hem yeni-adres-anahtar kırmızı', () => {
    const ihlaller = haritaIhlalleri([...HARITA_SATIRLARI, [yeni0, '/tr/urunler', 'urn157']])
    expect(kodlar(ihlaller)).toEqual(expect.arrayContaining(['zincir', 'yeni-adres-anahtar']))
  })

  it('boş harita kırmızı', () => {
    expect(kodlar(haritaIhlalleri([]))).toEqual(['bos'])
  })
})

// --- üretici (scripts/yonlendirme-uret.mjs) -------------------------------------------------------------------------------

describe('INV-ADRES-HARITA-1 · üretici: vitrin dışı kök ve karar girdisi', () => {
  /** En küçük prototip: bir ürünler kökü, bir destek sabiti, ikisi de yayında. */
  const adres = {
    kok: { urunler: { tr: '/tr/urunler', en: '/en/products' } },
    kategori: {},
    aileSayfa: {},
    aile: { 'a-seri': { tr: '/tr/urunler/a-seri', en: '/en/products/a-seri' } },
    model: { 'AAA-1': { tr: '/tr/urunler/x-p-aaa-1', en: '/en/products/x-p-aaa-1', aile: 'a-seri' } },
    uygulama: { mekan: {}, bina: {} },
    marka: {},
    rehber: {},
    sabit: { destek: { tr: '/tr/destek', en: '/en/support' } },
    yonlenSabit: [],
    cevir: {},
    sorun: [],
  }
  const urnSatiri = (eski: string, yeni: string): Record<string, string> => ({ eski, yeni, kod: '308', tur: 'sabit', kaynak: 'x', not: '' })
  const kur = (urn: Array<Record<string, string>>, kararGirdileri: Array<{ eski: string; hedef: string; dayanak: string }> = []) =>
    haritaKur({ adres, urn, alt263: [], eslesmeyen: [], siteHaritasi: [], kararGirdileri })

  it('üreticideki vitrin dışı kök listesi kapıdaki listeyle aynı', () => {
    expect([...URETICI_VITRIN_DISI_KOKLER].sort()).toEqual([...VITRIN_DISI_KOKLER].sort())
  })

  it('panel ve auth kökündeki eski adres hedefi geçerli olsa da haritaya GİRMEZ, hedefsiz "vitrin-disi-kok" olur', () => {
    const sonuc = kur([
      urnSatiri('/tr/eski-sayfa', '/tr/destek'),
      urnSatiri('/tr/panel', '/tr/destek'),
      urnSatiri('/en/panel/siparisler', '/en/support'),
      urnSatiri('/tr/auth/login', '/tr/destek'),
      urnSatiri('/en/auth', '/en/support'),
    ])
    expect(sonuc.satirlar).toEqual([['/tr/eski-sayfa', '/tr/destek', 'urn157']])
    expect(sonuc.hedefsiz).toEqual([
      ['/en/auth', 'vitrin-disi-kok'],
      ['/en/panel/siparisler', 'vitrin-disi-kok'],
      ['/tr/auth/login', 'vitrin-disi-kok'],
      ['/tr/panel', 'vitrin-disi-kok'],
    ])
    expect(sonuc.ozet.sayimlar).toMatchObject({ vitrinDisiKokAnahtar: 4, harita: 1 })
  })

  it('segment sınırı: panelist ya da products/panel vitrin dışı sayılmaz', () => {
    const sonuc = kur([urnSatiri('/tr/panelist', '/tr/destek'), urnSatiri('/tr/products/panel', '/tr/destek')])
    expect(sonuc.satirlar.map((s) => s[0])).toEqual(['/tr/panelist', '/tr/products/panel'])
  })

  it('karar girdisi haritaya "karar" kaynağıyla girer ve bekleyen listeden çıkar', () => {
    const sonuc = kur(
      [urnSatiri('/tr/bekleyen', '/tr/destek')],
      [{ eski: '/tr/bekleyen', hedef: '/tr/urunler/a-seri', dayanak: 'test' }],
    )
    expect(sonuc.satirlar).toEqual([['/tr/bekleyen', '/tr/urunler/a-seri', 'karar']])
  })

  it('karar girdisi: hedef yayında değilse, modeli yoksa, vitrin dışı kökteyse ya da anahtar kaynaklarda yoksa üretici DURUR', () => {
    const urn = [urnSatiri('/tr/bekleyen', '/tr/destek'), urnSatiri('/tr/panel', '/tr/destek')]
    expect(() => kur(urn, [{ eski: '/tr/bekleyen', hedef: '/tr/urunler/yok-boyle-sayfa', dayanak: 't' }])).toThrow(/yayında bir adres değil/)
    expect(() => kur(urn, [{ eski: '/en/bekleyen', hedef: '/tr/urunler/a-seri', dayanak: 't' }])).toThrow(/haritaya girmedi/)
    expect(() => kur(urn, [{ eski: '/tr/bekleyen', hedef: '/en/products/a-seri', dayanak: 't' }])).toThrow(/yayında bir adres değil/) // dil uyumsuz
    expect(() => kur(urn, [{ eski: '/tr/panel', hedef: '/tr/urunler/a-seri', dayanak: 't' }])).toThrow(/vitrin dışı/)
    // Modeli olmayan seri hedef olamaz.
    const bosAdres = { ...adres, model: {} }
    expect(() =>
      haritaKur({
        adres: bosAdres,
        urn,
        alt263: [],
        eslesmeyen: [],
        siteHaritasi: [],
        kararGirdileri: [{ eski: '/tr/bekleyen', hedef: '/tr/urunler/a-seri', dayanak: 't' }],
      }),
    ).toThrow(/yayında bir adres değil/)
  })

  it('üreticinin gerçek karar girdileri özetteki karar girdileriyle birebir', () => {
    expect(KARAR_GIRDILERI.map(({ eski, hedef, dayanak }) => ({ eski, hedef, dayanak }))).toEqual(ozet.kararGirdileri)
  })
})
