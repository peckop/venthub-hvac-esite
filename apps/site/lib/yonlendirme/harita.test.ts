// @vitest-environment node
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { dilOnekiKarari } from '@/lib/dil-oneki'
import { adresCoz, kayitAdresi, ROTA_TABLOSU } from '@/lib/rota'
import { hamTohum } from '@/lib/rota/ham-tohum'
import {
  adresKumeleri,
  ESKI_UYGULAMA_KOKLERI as URETICI_ESKI_UYGULAMA_KOKLERI,
  GONE_GIRDILERI,
  haritaKur,
  KARAR_GIRDILERI,
  kararHedefiCoz,
  SITE_EKI_HEDEFLERI,
  VITRIN_DISI_KOKLER as URETICI_VITRIN_DISI_KOKLER,
} from '../../scripts/yonlendirme-uret.mjs'
import { HEDEFSIZ, KARAR_BEKLIYOR } from './bekleyenler'
import { GONE_SATIRLARI } from './gone'
import { HARITA_SATIRLARI } from './harita'
import { ESKI_ADRES_HARITASI, GONE_ADRESLERI, yonlendirmeHedefi } from './index'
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
 * Kalkmış adresler (`gone.ts`, proxy 410): aynı anahtar biçimi kuralları, harita ile kesişim yok (anahtar ve hedef), anahtar
 * yaşayan adres, vitrin dışı kök (panel) ya da eski uygulama kökü (admin: plan §2.1) olamaz; sayı sabit ve raporlanmış.
 * Beklenen değer yükleyiciden bağımsız ham tohumdan ve `adresCoz`'dan gelir; harita kendi kendini doğrulamaz.
 */

const DEPO_KOKU = path.resolve(import.meta.dirname, '../../../..')
const URN_KLASORU = path.join(DEPO_KOKU, 'docs/plans/rec-300-adres-esleme')
const TOHUM_YOLU = path.join(import.meta.dirname, '../rota/tohum/adres.json')

/** Haritanın üretildiği sayılar (kaynak-ozeti.json ile eşit olmalı). Değişirse üretici yeniden koşulur, sayı bilerek güncellenir. */
const BEKLENEN_SATIR = 444
const BEKLENEN_KAYNAK = { karar: 53, adres: 6, alt263: 62, urn157: 323 } as const
/** Gerçekten 410 olan satır: URN-157'nin 9 adet 410'unun hepsi jet-fan, hepsi 308'e gitti (OPS 2878); sahibinin açık 410 kararı yok. */
const BEKLENEN_GONE = 0

/**
 * Vitrin dışı kökler (`app/[lang]` altında vitrin olmayan rota kökleri): altındaki yol yeni sitenin KENDİ rotasıdır
 * (`/tr/panel`), eski adres anahtarı olamaz. Üreticideki `VITRIN_DISI_KOKLER` ile aynı liste. `auth` YASAK DEĞİL: eski
 * sitenin `/<dil>/auth/*` adresleri anahtar olabilir (VRP-36 adresleri gelince 308); anahtarı yeni sitenin yaşayan adresi
 * olan satırı `yeni-adres-anahtar` zaten yakalar. `app/[lang]` dizininden türeyen her kök bu iki listeden birinde olmalı
 * (yeni kök eklenip sınıflanmazsa test kırmızı).
 */
const VITRIN_DISI_KOKLER: readonly string[] = ['panel', 'panel-olcum']
const IZINLI_OTURUM_KOKLERI: readonly string[] = ['auth']
/** Eski uygulamada yaşayan kökler (plan §2.1, K16): `/admin/**` ters vekille eski uygulamaya gider, ne harita ne GONE anahtarı olabilir. */
const ESKI_UYGULAMA_KOKLERI: readonly string[] = ['admin']
const VITRIN_DISI_ANAHTAR = new RegExp(`^/(?:tr|en)/(?:${VITRIN_DISI_KOKLER.join('|')})(?:/|$)`)
const ESKI_UYGULAMA_ANAHTAR = new RegExp(`^/(?:tr|en)/(?:${ESKI_UYGULAMA_KOKLERI.join('|')})(?:/|$)`)
const LANG_DIZINI = path.join(import.meta.dirname, '../../app/[lang]')

/** Kapı satırı: üretilmiş harita satırı (`HaritaSatiri`) buna atanabilir; sabotajlar bilinmeyen kaynak da yazabilir. */
type Satir = readonly [eski: string, yeni: string, kaynak: string]
/** Kapı satırı: üretilmiş GONE satırı (`GoneSatiri`); sabotajlar bilinmeyen kaynak da yazabilir. */
type GoneSatir = readonly [eski: string, kaynak: string]

const ANAHTAR_BICIMI = /^\/(?:tr|en)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/
/** Hedefte yasak: sorgu, parça, ters eğik çizgi, boşluk, denetim karakteri (0x00-0x1f), DEL (0x7f). */
const YASAK_HEDEF_KARAKTERI = /[?#\\\u0000- \u007f]/
const KAYNAKLAR: readonly string[] = ['karar', 'adres', 'alt263', 'urn157']
const GONE_KAYNAKLARI: readonly string[] = ['karar', 'urn157']
const KARAR_NEDENLERI: readonly string[] = ['alt263-karar-gerek']
const HEDEFSIZ_NEDENLERI: readonly string[] = [
  'alt263-prototipte-yok',
  'alt263-prototipte-yok-karar-gerek',
  'alt263-prototipte-yok+urn157-eslesmeyen',
  'eski-uygulama-kok',
  'hedef-bayat',
  'urn157-410',
  'urn157-410+alt263-prototipte-yok-karar-gerek',
  'urn157-eslesmeyen',
  'vitrin-disi-kok',
  'vrp36-bekliyor',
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
    /* `(teklif-onay)` (STS-92) kabuksuz VİTRİN rota grubudur (`/tr/teklif/{no}`): adres vitrin adresidir, vitrin dışı kök değil. */
    else if (girdi.name !== '(vitrin)' && girdi.name !== '(teklif-onay)') kokler.push(...vitrinDisiKokleriDizindenBul(path.join(dizin, girdi.name)))
  }
  return [...new Set(kokler)].sort()
}

// --- yapısal rota taraması --------------------------------------------------------------------------------------------------

const APP_DIZINI = path.join(import.meta.dirname, '../../app')
const ROTA_DOSYASI = /^(?:page|route)\.(?:tsx?|jsx?|mdx)$/
const OTURUM_ANAHTAR = /^\/(?:tr|en)\/auth(?:\/|$)/

/**
 * `app/` ağacındaki her `page.*` ve `route.*` dosyasının göreli yolu ('/' ayraçlı). Rota tablosu (`adresCoz`) yalnız prototipin
 * vitrin adreslerini bilir; `app/[lang]/auth/**` sayfa ve route handler'ları (callback, confirm) ondan GÖRÜNMEZ. Bu tarama
 * ikinci, yapısal kaynaktır: yeni site hangi adresi gerçekten sunuyorsa o yaşayan adrestir.
 */
function appRotaDosyalari(dizin: string = APP_DIZINI, onek = ''): string[] {
  const dosyalar: string[] = []
  for (const girdi of readdirSync(dizin, { withFileTypes: true })) {
    if (girdi.isDirectory()) {
      if (girdi.name.startsWith('_') || girdi.name === 'node_modules') continue // özel klasör (`_x`) yönlendirilmez
      dosyalar.push(...appRotaDosyalari(path.join(dizin, girdi.name), `${onek}${girdi.name}/`))
    } else if (ROTA_DOSYASI.test(girdi.name)) {
      dosyalar.push(`${onek}${girdi.name}`)
    }
  }
  return dosyalar.sort()
}

/**
 * Bir rota dosyasının adres kolu. `agac`: yaşayan adres yalnız dosya yolundan türeyen desendir (statik rotalar ve katalog dışı
 * dinamik rotalar: `urun/[slug]`, `belge/[...yol]`). `katalog`: yeni sitenin ürünler ve uygulama alanları sayfası
 * (`[lang]/[bolum]/[slug]`); desen `/<dil>/<x>/<y>` eski adres anahtarlarının çoğunu da kapsar, bu yüzden bu rotanın yaşayan
 * adresi desenle değil rota tablosuyla tanımlıdır (`adresCoz(yol) !== null`, URN-189 D0, ALT-298).
 */
interface RotaDeseni {
  readonly desen: RegExp
  readonly kol: 'agac' | 'katalog'
}

/**
 * Katalog rotalarının URL segmentleri (grup ve slot segmentleri URL'de yok): `app/[lang]/(vitrin)/[bolum]/[slug]/page.tsx`
 * (URN-189 D0) ve bölüm kökü `app/[lang]/(vitrin)/[bolum]/page.tsx` (URN-189 ürünler kökü, OPS-754; ALTYAPI izni). İkisinin de
 * deseni (`/<dil>/<x>/<y>`, `/<dil>/<x>`) eski adres anahtarlarının çoğunu kapsar; yaşayan adresleri rota tablosuyla tanımlıdır.
 * Üçüncü rota `[lang]/[...yakala]` (TSR-157, OPS izni): her zaman `notFound()` verir, hiçbir adres sunmaz; deseni (`/<dil>/<bir ya da çok parça>`)
 * her eski adresi kapsadığından yaşayanlığı yine rota tablosuyla ölçülür. Gövdesi ileride içerik çizerse bu kural bozulur; `yakala.test.tsx` notFound'u kilitler.
 */
const KATALOG_ROTA_SEGMENTLERI: ReadonlySet<string> = new Set(['[lang]/[bolum]/[slug]', '[lang]/[bolum]', '[lang]/[...yakala]'])

/**
 * Rota dosyası listesinden adres desenleri: `[lang]` → tr|en, `(grup)` ve `@slot` URL'de yok, `[x]` → tek parça,
 * `[...x]` → bir ya da çok parça, `[[...x]]` → sıfır ya da çok parça. Dinamik segmentler DESEN olarak yaşayan adres sayılır;
 * tek istisna `[lang]/[bolum]/[slug]` katalog rotasıdır (`RotaDeseni.kol`).
 */
function rotaDesenleri(dosyalar: readonly string[]): RotaDeseni[] {
  return dosyalar.map((dosya) => {
    const parcalar = dosya
      .split('/')
      .slice(0, -1)
      .filter((p) => !((p.startsWith('(') && p.endsWith(')')) || p.startsWith('@')))
    let desen = ''
    for (const p of parcalar) {
      if (p === '[lang]') desen += '/(?:tr|en)'
      else if (/^\[\[\.\.\.[^\]]+\]\]$/.test(p)) desen += '(?:/.+)?'
      else if (/^\[\.\.\.[^\]]+\]$/.test(p)) desen += '/.+'
      else if (/^\[[^\].]+\]$/.test(p)) desen += '/[^/]+'
      else desen += `/${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`
    }
    return {
      desen: new RegExp(desen === '' ? '^/$' : `^${desen}/?$`),
      kol: KATALOG_ROTA_SEGMENTLERI.has(parcalar.join('/')) ? 'katalog' : 'agac',
    }
  })
}

const GERCEK_ROTA_DESENLERI = rotaDesenleri(appRotaDosyalari())
const yasayanRotaMi = (yol: string, desenler: readonly RotaDeseni[]): boolean =>
  desenler.some(({ desen, kol }) => desen.test(yol) && (kol === 'agac' || adresCoz(yol) !== null))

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
  | 'eski-uygulama-kok'
  | 'yasayan-rota-anahtar'
  | 'oturum-anahtar-kaynak'
  | 'hedef-bos'
  | 'gone-yasayan-rota'
  | 'gone-anahtar-bicim'
  | 'gone-tekrar'
  | 'gone-yeni-adres'
  | 'gone-vitrin-disi-kok'
  | 'gone-eski-uygulama-kok'
  | 'gone-kaynak-bilinmiyor'
  | 'gone-harita-kesisim'
  | 'gone-harita-hedefi'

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
function haritaIhlalleri(
  satirlar: readonly Satir[],
  modelSayisi: (hedef: string) => number | null = hedefModelSayisi,
  rotalar: readonly RotaDeseni[] = GERCEK_ROTA_DESENLERI,
): Ihlal[] {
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
    if (VITRIN_DISI_ANAHTAR.test(eski)) ekle('vitrin-disi-kok', eski, 'anahtar vitrin dışı kökte (panel): yeni sitenin kendi rotası, yönlendirilemez')
    if (ESKI_UYGULAMA_ANAHTAR.test(eski)) ekle('eski-uygulama-kok', eski, 'anahtar eski uygulamada yaşayan kökte (admin, plan §2.1): yeni site yönlendirmez')
    // Yapısal: app/ altındaki her page.* ve route.* (dinamik segmentler desen olarak) yaşayan adrestir; rota tablosu auth/** görmez.
    if (yasayanRotaMi(eski, rotalar)) ekle('yasayan-rota-anahtar', eski, 'anahtar app/ ağacındaki bir sayfa ya da route handler\'ın adresi (yaşayan adres yönlendirilemez)')
    // Oturum yolu haritaya yalnız sahibinin açık kararıyla girer (callback/confirm gibi route handler'lar kaynak satırıyla kırılmasın).
    if (OTURUM_ANAHTAR.test(eski) && kaynak !== 'karar') ekle('oturum-anahtar-kaynak', eski, `oturum anahtarı yalnız "karar" kaynağıyla girebilir (kaynak ${kaynak})`)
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

/**
 * GONE (410) kapısı: haritayla aynı anahtar biçimi kuralları (sondaki `/`, `//`, `\`, `?`, `#`, boşluk, denetim, DEL, büyük harf,
 * dilsiz yol: `ANAHTAR_BICIMI` hepsini reddeder), anahtar yeni sitenin yaşayan adresi, vitrin dışı kök ya da eski uygulama
 * kökü olamaz, haritayla kesişemez (anahtar da, hedef de). Boş GONE geçerlidir (şu an hiçbir adres gerçekten 410 değil).
 */
function goneIhlalleri(
  goneSatirlari: readonly GoneSatir[],
  haritaSatirlari: readonly Satir[],
  rotalar: readonly RotaDeseni[] = GERCEK_ROTA_DESENLERI,
): Ihlal[] {
  const ihlaller: Ihlal[] = []
  const ekle = (kod: IhlalKodu, eski: string, ayrinti: string): void => {
    ihlaller.push({ kod, eski, ayrinti })
  }
  const haritaAnahtarlari = new Set(haritaSatirlari.map(([eski]) => eski))
  const haritaHedefleri = new Set(haritaSatirlari.map(([, yeni]) => yeni))
  const gorulen = new Set<string>()
  for (const [eski, kaynak] of goneSatirlari) {
    if (gorulen.has(eski)) ekle('gone-tekrar', eski, 'aynı GONE anahtarı iki kez')
    gorulen.add(eski)
    if (!ANAHTAR_BICIMI.test(eski)) ekle('gone-anahtar-bicim', eski, 'anahtar dil önekli, sorgusuz, sondaki / olmayan küçük harf yol değil')
    if (adresCoz(eski) !== null) ekle('gone-yeni-adres', eski, 'anahtar yeni sitenin yaşayan adresi (yaşayan adres 410 olamaz)')
    if (VITRIN_DISI_ANAHTAR.test(eski)) ekle('gone-vitrin-disi-kok', eski, 'anahtar vitrin dışı kökte (panel): yeni sitenin kendi rotası')
    if (ESKI_UYGULAMA_ANAHTAR.test(eski)) ekle('gone-eski-uygulama-kok', eski, 'anahtar eski uygulamada yaşayan kökte (admin, plan §2.1): 410 verilemez')
    if (yasayanRotaMi(eski, rotalar)) ekle('gone-yasayan-rota', eski, 'anahtar app/ ağacındaki bir sayfa ya da route handler\'ın adresi (yaşayan adres 410 olamaz)')
    if (!GONE_KAYNAKLARI.includes(kaynak)) ekle('gone-kaynak-bilinmiyor', eski, `kaynak ${kaynak}`)
    if (haritaAnahtarlari.has(eski)) ekle('gone-harita-kesisim', eski, 'aynı adres hem 308 haritasında hem GONE kümesinde')
    if (haritaHedefleri.has(eski)) ekle('gone-harita-hedefi', eski, 'bir harita satırı bu 410 adresine yönlendiriyor (308 sonra 410: ölü uç)')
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

  it('karar girdileri (kaynak "karar"): Lineo 2, hesap 26, jet-fan 7, hesaplayıcı konuları ve eski hesaplayıcı sayfaları 18 (TSR-331); özetle birebir', () => {
    const kararSatirlari = HARITA_SATIRLARI.filter((s) => s[2] === 'karar').map(([eski, yeni]) => ({ eski, hedef: yeni }))
    expect(kararSatirlari).toEqual(ozet.kararGirdileri.map(({ eski, hedef }) => ({ eski, hedef })))
    expect(kararSatirlari.length).toBe(BEKLENEN_KAYNAK.karar)
    const hedefe = (hedef: string): string[] => kararSatirlari.filter((s) => s.hedef === hedef).map((s) => s.eski)

    // Lineo Quiet: hedef serisinde 12 model var (boş sayfaya 308 yok). Hedef, prototipin o anki seri adresidir (karar girdisi
    // seri kimliğiyle yazılır, VRP-39 uzun adresleri: 11 Aralık 19:37); beklenen değer ham tohumdan okunur.
    const lineoQuiet = ham.aile['vortice-lineo-quiet']
    if (lineoQuiet?.en == null) throw new Error('tohumda vortice-lineo-quiet seri adresi (tr/en) yok')
    expect(hedefe(lineoQuiet.tr)).toEqual(['/tr/products/vortice-lineo-quiet-sessiz-kanal-fanlari'])
    expect(hedefe(lineoQuiet.en)).toEqual(['/en/products/vortice-lineo-quiet-sessiz-kanal-fanlari'])
    expect(hedefModelSayisi(lineoQuiet.tr)).toBe(12)
    expect(hedefModelSayisi(lineoQuiet.en)).toBe(12)
    // 11 Aralık öncesi KISA seri adresleri artık yeni sitede yok: hedef olamazlar (karar bayatlamadı, adres değişti).
    expect(adresCoz('/tr/urunler/vortice-lineo-quiet')).toBeNull()
    expect(adresCoz('/en/products/vortice-lineo-quiet')).toBeNull()

    // Hesap alt sayfaları (OPS 2878 madde 1): TR /tr/hesap, EN /en/account köküne.
    const hesapAlt = ['addresses', 'data-requests', 'favorites', 'invoices', 'orders', 'orders/detail', 'profile', 'projects', 'quotes', 'quotes/detail', 'returns', 'security', 'shipments']
    expect(hedefe('/tr/hesap')).toEqual(hesapAlt.map((a) => `/tr/account/${a}`).sort())
    expect(hedefe('/en/account')).toEqual(hesapAlt.map((a) => `/en/account/${a}`).sort())

    // Jet-fan (madde 3): TR /tr/urunler/jet-fanlar, EN /en/products/jet-fans.
    expect(hedefe('/tr/urunler/jet-fanlar')).toEqual([
      '/tr/category/fanlar/otopark-jet-fan',
      '/tr/category/fanlar/otopark-jet-fanlari',
      '/tr/category/fans/parking-jet-fan',
      '/tr/category/otopark-jet-fan',
    ])
    expect(hedefe('/en/products/jet-fans')).toEqual([
      '/en/category/fans/jet-fans',
      '/en/category/fans/parking-jet-fan',
      '/en/category/parking-jet-fan',
    ])

    // Hesaplayıcı konuları ve eski hesaplayıcı sayfaları (TSR-331, HS3-26; OPS-1001): her biri kastettiği aracın kendi adresine, tek 308 (zincir yok); hrv araçsız, girişe.
    const dil = { tr: { giris: '/tr/hesapla', fan: '/tr/hesapla/oda-icin-fan', perde: '/tr/hesapla/hava-perdesi', jet: '/tr/hesapla/jet-fan' }, en: { giris: '/en/calculate', fan: '/en/calculate/room-fan', perde: '/en/calculate/air-curtain', jet: '/en/calculate/jet-fan' } } as const
    for (const d of ['tr', 'en'] as const) {
      expect(hedefe(dil[d].giris), d).toEqual(['hesaplayicilar', 'hesaplayicilar/hrv', 'konular/hrv'].map((k) => `/${d}/destek/${k}`).sort())
      expect(hedefe(dil[d].fan), d).toEqual([`/${d}/destek/hesaplayicilar/kanal`])
      expect(hedefe(dil[d].perde), d).toEqual(['hesaplayicilar/hava-perdesi', 'konular/air-curtain', 'konular/hava-perdesi'].map((k) => `/${d}/destek/${k}`).sort())
      expect(hedefe(dil[d].jet), d).toEqual(['hesaplayicilar/jet-fan', 'konular/jet-fan'].map((k) => `/${d}/destek/${k}`).sort())
    }
  })

  it('karar hedefleri rota tablosunda GERÇEKTEN var (ölçüm: kayıt türü ve adres, çözücüden bağımsız ham tohum)', () => {
    const sabit = ham.sabit as Record<string, { tr?: string; en?: string }>
    expect(sabit.hesap).toMatchObject({ tr: '/tr/hesap', en: '/en/account' })
    expect(sabit.hesapla).toMatchObject({ tr: '/tr/hesapla', en: '/en/calculate' })
    for (const hedef of ['/tr/hesap', '/en/account', '/tr/hesapla', '/en/calculate', '/tr/urunler/jet-fanlar', '/en/products/jet-fans']) {
      expect(adresCoz(hedef), hedef).not.toBeNull()
      expect(yayindaMi(hedef), hedef).toBe(true)
      expect(ESKI_ADRES_HARITASI.has(hedef), `${hedef} anahtar olamaz (zincir)`).toBe(false)
    }
    expect((ham.kategori as Record<string, { tr?: string; en?: string }>)['jet-fans']).toMatchObject({
      tr: '/tr/urunler/jet-fanlar',
      en: '/en/products/jet-fans',
    })
  })

  it('seri kaydındaki canliTr ESKİ canlı adrestir: yeni adres kümesinde yok, haritada anahtar ve hedefi serinin kendi (sayfasız seride hedef) adresi', () => {
    // Prototip `aile.<kimlik>.canliTr`: eşlendiği CANLI aile adresi (tohum `kural.seriKimlik`). Yaşayan adres değildir; üretici ya da
    // rota yükleyicisi bu alanı `tr`/`en` gibi toplarsa eski adres "yaşıyor" sanılır, `tum.has(eski)` ile haritadan düşer ve 46 satır
    // sessizce kaybolur (URN-181, 11 Aralık: URN-157 üreticisinde aynı kusur düzeltildi). Beklenen değer ham tohumdandır.
    type SeriUcu = { tr: string; en: string | null; canliTr?: string | null; sayfa?: boolean; hedef?: string }
    const seriler = Object.entries(ham.aile as Record<string, SeriUcu>)
    const canliOlanlar = seriler.filter(([, uc]) => typeof uc.canliTr === 'string')
    expect(canliOlanlar.length).toBe(46)
    const { tum, yayinda } = adresKumeleri(ham)
    for (const [kimlik, uc] of canliOlanlar) {
      const canli = uc.canliTr
      if (typeof canli !== 'string') continue
      expect(tum.has(canli), `${kimlik}: canliTr yeni adres kümesinde`).toBe(false)
      expect(yayinda.has(canli), `${kimlik}: canliTr yayında adres kümesinde`).toBe(false)
      expect(adresCoz(canli), `${kimlik}: canliTr rota tablosunda`).toBeNull()
      const hedefKimlik = uc.sayfa === false ? uc.hedef : kimlik
      const hedefUc = hedefKimlik === undefined ? undefined : seriler.find(([k]) => k === hedefKimlik)?.[1]
      expect(hedefUc, `${kimlik}: hedef seri`).toBeDefined()
      expect(ESKI_ADRES_HARITASI.get(canli), `${kimlik}: ${canli} haritada`).toBe(hedefUc?.tr)
    }
  })

  it('değişmeden kalan satırlar (OPS 2878 madde 6): 253490106xn ve Avens/Casals kaynakları; Casals adresi VRP-37b ile yeni sitede yaşıyor', () => {
    const satir = (eski: string): Satir | undefined => HARITA_SATIRLARI.find((s) => s[0] === eski)
    expect(satir('/en/products/vorticent-cms-atex-35-14-t4-4kw-253490106xn')?.[2]).toBe('urn157')
    expect(satir('/tr/products/vorticent-cms-atex-35-14-t4-4kw-253490106xn')?.[2]).toBe('urn157')
    expect(satir('/en/products/avens-qe-b-kasa-serisi')).toEqual(['/en/products/avens-qe-b-kasa-serisi', '/en/products/vortice-vort-quadro-evo', 'alt263'])
    // Prototip 11 Aralık 19:37: avens-nimax/-nimus serilerinin adresi casals-* oldu (VRP-37b · 1; iç kimlik aynı). ALT-263 tablosu eski
    // hedefi (`avens-nimax`) taşıyordu; o adres artık yok, geçerli hedefi URN-157 (aynı prototipten üretilmiş) verir. Eski sitenin
    // `/en/products/casals-*` adresleri yeni sitede aynı yolda yaşar: anahtar olamaz.
    const nimax = ham.aile['avens-nimax']
    const nimus = ham.aile['avens-nimus']
    if (nimax?.en == null || nimus?.en == null) throw new Error('tohumda avens-nimax/avens-nimus seri adresi (tr/en) yok')
    expect(satir('/tr/products/casals-nimax')).toEqual(['/tr/products/casals-nimax', nimax.tr, 'urn157'])
    expect(satir('/tr/products/casals-nimus')).toEqual(['/tr/products/casals-nimus', nimus.tr, 'urn157'])
    expect(satir('/en/products/avens-nimax')).toEqual(['/en/products/avens-nimax', nimax.en, 'urn157'])
    expect(satir('/en/products/avens-nimus')).toEqual(['/en/products/avens-nimus', nimus.en, 'urn157'])
    expect(nimax.tr).toBe('/tr/urunler/casals-nimax')
    expect(nimus.en).toBe('/en/products/casals-nimus')
    expect(satir('/en/products/casals-nimax')).toBeUndefined()
    expect(satir('/en/products/casals-nimus')).toBeUndefined()
    expect(adresCoz('/en/products/casals-nimus')).toEqual({ tur: 'aile', kimlik: 'avens-nimus', dil: 'en' })
    expect(adresCoz('/tr/urunler/avens-nimax')).toBeNull() // ALT-263'ün bayat hedefi artık yeni sitede yok
  })

  it('hiçbir hedef boş sayfa değil: her seri ve aile sayfası hedefinde en az bir model var', () => {
    const bos = HARITA_SATIRLARI.filter(([, yeni]) => hedefModelSayisi(yeni) === 0).map(([eski, yeni]) => `${eski} -> ${yeni}`)
    expect(bos).toEqual([])
    expect(HARITA_SATIRLARI.filter(([, yeni]) => hedefModelSayisi(yeni) !== null).length).toBeGreaterThan(100)
  })

  it('vitrin dışı kökler: dizinden türeyen her kök sınıflı; haritada panel (yeni site) ve admin (eski uygulama) anahtarı yok', () => {
    const dizinden = vitrinDisiKokleriDizindenBul()
    expect(dizinden).toContain('panel')
    for (const kok of dizinden) {
      expect([...VITRIN_DISI_KOKLER, ...IZINLI_OTURUM_KOKLERI], `app/[lang]/${kok} sınıflanmamış kök (yasak mı, izinli oturum kökü mü?)`).toContain(kok)
    }
    expect(HARITA_SATIRLARI.filter(([eski]) => VITRIN_DISI_ANAHTAR.test(eski) || ESKI_UYGULAMA_ANAHTAR.test(eski)).map(([eski]) => eski)).toEqual([])
    // `panelist` gibi önek benzeri ad vitrin dışı kök DEĞİL (segment sınırı).
    expect(VITRIN_DISI_ANAHTAR.test('/tr/panelist')).toBe(false)
    expect(VITRIN_DISI_ANAHTAR.test('/tr/panel')).toBe(true)
    expect(VITRIN_DISI_ANAHTAR.test('/tr/products/panel')).toBe(false)
    expect(ESKI_UYGULAMA_ANAHTAR.test('/tr/admin')).toBe(true)
    expect(ESKI_UYGULAMA_ANAHTAR.test('/en/admin/orders')).toBe(true)
    expect(ESKI_UYGULAMA_ANAHTAR.test('/tr/administrator')).toBe(false)
    // auth yasak DEĞİL: VRP-36 adresleri gelince eski oturum adresleri o adreslere 308 olacak (OPS 2878 madde 2).
    expect(VITRIN_DISI_ANAHTAR.test('/en/auth/login')).toBe(false)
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

  it('yapısal rota taraması: app/ ağacının page ve route dosyaları desen olarak yaşayan adres; haritada hiçbiri anahtar değil', () => {
    const dosyalar = appRotaDosyalari()
    expect(dosyalar).toEqual(expect.arrayContaining(['[lang]/(vitrin)/page.tsx', '[lang]/(panel)/panel/page.tsx', 'api/health/route.ts']))
    // URN-189 (OPS-754): ürünler kökü artık sayfa (`[lang]/(vitrin)/[bolum]/page.tsx`, katalog kolu).
    for (const yol of ['/tr', '/en', '/tr/panel', '/en/panel', '/api/health', '/api/webhook/supabase', '/tr/urunler', '/en/products']) {
      expect(yasayanRotaMi(yol, GERCEK_ROTA_DESENLERI), yol).toBe(true)
    }
    for (const yol of ['/', '/de', '/tr/panelist', '/tr/panel/x', '/tr/zz-tek-parca-tabloda-yok', '/en/urunler']) {
      expect(yasayanRotaMi(yol, GERCEK_ROTA_DESENLERI), yol).toBe(false)
    }
    expect(HARITA_SATIRLARI.filter(([eski]) => yasayanRotaMi(eski, GERCEK_ROTA_DESENLERI)).map(([eski]) => eski)).toEqual([])
    expect(GONE_SATIRLARI.filter(([eski]) => yasayanRotaMi(eski, GERCEK_ROTA_DESENLERI)).map(([eski]) => eski)).toEqual([])
  })

  it('desen türetimi: [lang], (grup), @slot, [x], [...x], [[...x]]; segment sınırı ve özel karakter kaçışı', () => {
    const d = rotaDesenleri([
      '[lang]/(vitrin)/page.tsx',
      '[lang]/auth/callback/route.ts',
      '[lang]/(vitrin)/urun/[slug]/page.tsx',
      '[lang]/(vitrin)/belge/[...yol]/page.tsx',
      '[lang]/(vitrin)/ara/[[...q]]/page.tsx',
      '[lang]/@modal/page.tsx',
      'page.tsx',
    ])
    const es = (y: string): boolean => yasayanRotaMi(y, d)
    expect([es('/tr'), es('/en'), es('/tr/'), es('/')]).toEqual([true, true, true, true])
    expect([es('/tr/auth/callback'), es('/en/auth/callback')]).toEqual([true, true])
    expect(es('/tr/auth/callback/x')).toBe(false)
    expect(es('/tr/auth/confirm')).toBe(false) // confirm route'u bu ağaçta yok
    expect([es('/tr/urun/eski-urun'), es('/tr/urun/a/b'), es('/tr/urun')]).toEqual([true, false, false])
    expect([es('/tr/belge/a'), es('/tr/belge/a/b/c'), es('/tr/belge')]).toEqual([true, true, false])
    expect([es('/tr/ara'), es('/tr/ara/x/y')]).toEqual([true, true])
    expect(es('/de')).toBe(false)
  })

  it('oturum adresleri (/<dil>/auth/*): giriş, kayıt ve şifre adımları yeni sitede AYNI yolda yaşar (anahtar değil); callback hedefsizde "vrp36-bekliyor" (410 DEĞİL)', () => {
    // VRP-36 (prototip 11 Aralık 19:37): Design giriş, kayıt, şifremi unuttum ve şifre yenile adreslerini canlı yollarıyla verdi
    // (tohum sabit giris, kayit, sifremi-unuttum, sifre-yenile). Yaşayan adres anahtar olamaz (yeni adres yönlendirilemez), GONE da
    // olamaz; proxy dokunmadan geçirir. Callback prototipte YOK (OAuth dönüş adresi sonraki karar): kaynak satırı hedef gösterse
    // de haritaya girmez, hedefsizde bekler ve proxy dokunmadan geçirir; yalnız sahibinin açık KARAR girdisiyle haritaya girer.
    const yasayanSabit: Readonly<Record<string, string>> = {
      login: 'giris',
      register: 'kayit',
      'forgot-password': 'sifremi-unuttum',
      'reset-password': 'sifre-yenile',
    }
    const sabit = ham.sabit as Record<string, { tr: string; en: string }>
    for (const dil of ['tr', 'en'] as const) {
      for (const [sayfa, kimlik] of Object.entries(yasayanSabit)) {
        const yol = `/${dil}/auth/${sayfa}`
        expect(sabit[kimlik]?.[dil], `tohum sabit.${kimlik}`).toBe(yol)
        expect(adresCoz(yol), yol).toEqual({ tur: 'sabit', kimlik, dil })
        expect(ESKI_ADRES_HARITASI.has(yol), yol).toBe(false)
        expect(GONE_ADRESLERI.has(yol), yol).toBe(false)
        expect(
          HEDEFSIZ.some(([eski]) => eski === yol),
          yol,
        ).toBe(false)
        expect(dilOnekiKarari({ yol, harita: ESKI_ADRES_HARITASI, gone: GONE_ADRESLERI }), yol).toEqual({ tur: 'gec' })
      }
    }
    const callback = ['/tr/auth/callback', '/en/auth/callback']
    for (const yol of callback) {
      expect(adresCoz(yol), yol).toBeNull() // prototipte callback adresi yok
      expect(ESKI_ADRES_HARITASI.has(yol), yol).toBe(false)
      expect(GONE_ADRESLERI.has(yol), yol).toBe(false)
      // Yönlendirme ya da 410 yok; dilli adres tabloda olmadığı için proxy 404'e çevirir (ALT-467, kayıt oluşmaz), sayfa da zaten 404 verirdi.
      expect(['gec', 'tabloda-yok'], yol).toContain(dilOnekiKarari({ yol, harita: ESKI_ADRES_HARITASI, gone: GONE_ADRESLERI }).tur)
    }
    const bekleyenAuth = HEDEFSIZ.filter(([eski]) => /^\/(?:tr|en)\/auth(?:\/|$)/.test(eski))
    expect(bekleyenAuth.map(([eski]) => eski).sort()).toEqual([...callback].sort())
    for (const [eski, neden] of bekleyenAuth) expect(neden, eski).toBe('vrp36-bekliyor')
    expect(ozet.sayimlar.hedefsizNedene['vrp36-bekliyor']).toBe(callback.length)
  })

  it('/admin/** haritada ve GONE kümesinde YOK: eski uygulamaya geçer (plan §2.1), hedefsizde kalır', () => {
    const adminler = HEDEFSIZ.filter(([eski]) => /^\/admin(?:\/|$)/.test(eski))
    expect(adminler.length).toBe(25)
    for (const [eski] of adminler) {
      expect(ESKI_ADRES_HARITASI.has(eski), eski).toBe(false)
      expect(GONE_ADRESLERI.has(eski), eski).toBe(false)
    }
    expect([...ESKI_ADRES_HARITASI.keys(), ...GONE_ADRESLERI].filter((y) => /\/admin(?:\/|$)/.test(y))).toEqual([])
  })

  it('sondaki / ile gelen eski adres de aynı tek 308 olur (normalizasyon haritadan önce)', () => {
    const [eski, yeni] = haritaSatiri(0)
    expect(dilOnekiKarari({ yol: `${eski}/`, harita: ESKI_ADRES_HARITASI })).toEqual({ tur: 'eski-adres', durum: 308, hedefYol: yeni })
    expect(yonlendirmeHedefi(eski)).toBe(yeni)
    expect(yonlendirmeHedefi(`${eski}/`)).toBeNull() // anahtar normalleştirilmiştir; kırpma çağıranın (proxy) işi
  })
})

// --- GONE (410) ------------------------------------------------------------------------------------------------------------

/** JSON içe aktarımında boş dizi `never[]` olur; açık tipe atanır. */
const OZET_GONE_GIRDILERI: ReadonlyArray<{ eski: string; dayanak: string }> = ozet.goneGirdileri

describe('INV-ADRES-HARITA-1 · GONE (kalkmış adresler, proxy 410)', () => {
  it('sayı sabit ve özetle eşit; kaynağa göre dağılım raporlanmış (şu an 0: URN-157 410 satırlarının hepsi 308 oldu)', () => {
    expect(GONE_SATIRLARI.length).toBe(BEKLENEN_GONE)
    expect(ozet.sayimlar.gone).toBe(BEKLENEN_GONE)
    expect(ozet.sayimlar.goneKaynaga).toEqual({ karar: 0, urn157: 0 })
    expect(GONE_ADRESLERI.size).toBe(BEKLENEN_GONE)
    expect(GONE_GIRDILERI.map(({ eski, dayanak }) => ({ eski, dayanak }))).toEqual(OZET_GONE_GIRDILERI)
  })

  it('hiçbir ihlal yok: anahtar biçimi, yaşayan adres, yasak kök, harita ile kesişim (anahtar ve hedef)', () => {
    expect(goneIhlalleri(GONE_SATIRLARI, HARITA_SATIRLARI)).toEqual([])
    const haritaAnahtarlari = new Set(HARITA_SATIRLARI.map((s) => s[0]))
    for (const [eski] of GONE_SATIRLARI) expect(haritaAnahtarlari.has(eski), eski).toBe(false)
  })

  it('satırlar anahtara göre sıralı ve tekil (kararlı çıktı)', () => {
    const anahtarlar = GONE_SATIRLARI.map((s) => s[0])
    expect(anahtarlar).toEqual([...anahtarlar].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
    expect(new Set(anahtarlar).size).toBe(anahtarlar.length)
  })

  it('A9: her GONE satırı proxy kararında TEK adım 410 (sondaki / dahil), hedefsiz; küme boşken sentetik satırla da koşar', () => {
    // GONE bugün bilerek boş (BEKLENEN_GONE = 0): gerçek satırlar üzerinde döngü sıfır tur atar. Boşluk açıkça iddia edilir ve
    // döngü her durumda en az bir sentetik satırla koşar (kural kendisi sınanır, boşluk yeşil sahte kanıt üretmez).
    const gercek = GONE_SATIRLARI.map(([eski]) => eski)
    expect(gercek.length).toBe(BEKLENEN_GONE)
    const sentetik = '/tr/category/zz-sentetik-gone'
    const gone = new Set([...GONE_ADRESLERI, sentetik])
    const yollar = [...gercek, sentetik]
    expect(yollar.length).toBeGreaterThan(0)
    for (const eski of yollar) {
      expect(dilOnekiKarari({ yol: eski, harita: ESKI_ADRES_HARITASI, gone }), eski).toEqual({ tur: 'gone', durum: 410 })
      expect(dilOnekiKarari({ yol: `${eski}/`, harita: ESKI_ADRES_HARITASI, gone }), `${eski}/`).toEqual({ tur: 'gone', durum: 410 })
    }
    // Aynı sentetik yol GONE kümesinde değilse 410 almaz (karar kümeye bağlı, yola değil).
    expect(dilOnekiKarari({ yol: sentetik, harita: ESKI_ADRES_HARITASI, gone: GONE_ADRESLERI }).tur).not.toBe('gone')
  })

  it('GONE satırı ya URN-157 tablosunda 410 olarak vardır ya da özetteki açık karar girdisidir', () => {
    const csv = lf(dosya(path.join(URN_KLASORU, 'eski-yeni.csv'))).split('\n')
    const karar = new Set(OZET_GONE_GIRDILERI.map((g) => g.eski))
    for (const [eski, kaynak] of GONE_SATIRLARI) {
      if (kaynak === 'urn157') expect(csv.some((satir) => satir.startsWith(`${eski};;410;`)), eski).toBe(true)
      else expect(karar.has(eski), eski).toBe(true)
    }
  })

  it('URN-157 tablosundaki her 410 satırı sınıflı: GONE ya da 308 (haritada); hiçbiri sessizce düşmedi', () => {
    const csv = lf(dosya(path.join(URN_KLASORU, 'eski-yeni.csv'))).split('\n')
    const urn410 = csv.filter((s) => s.includes(';;410;')).map((s) => s.split(';')[0] ?? '')
    expect(urn410.length).toBe(ozet.kaynaklar.urn157.kod410)
    const bekleyen = new Set([...KARAR_BEKLIYOR.map((s) => s[0]), ...HEDEFSIZ.map((s) => s[0])])
    for (const eski of urn410) {
      const yeri = [GONE_ADRESLERI.has(eski), ESKI_ADRES_HARITASI.has(eski), bekleyen.has(eski)].filter(Boolean).length
      expect(yeri, `${eski} tam bir yerde olmalı (GONE, harita ya da bekleyen)`).toBe(1)
    }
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

  it('hiçbiri haritada ya da GONE kümesinde değil (karar gelmeden yönlendirme ya da 410 üretilmez)', () => {
    for (const [eski] of KARAR_BEKLIYOR) expect(haritaAnahtarlari.has(eski) || GONE_ADRESLERI.has(eski), eski).toBe(false)
    for (const [eski] of HEDEFSIZ) expect(haritaAnahtarlari.has(eski) || GONE_ADRESLERI.has(eski), eski).toBe(false)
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
    expect(sha256(dosya(path.join(import.meta.dirname, 'gone.ts')))).toBe(ozet.cikti['gone.ts'])
    expect(sha256(dosya(path.join(import.meta.dirname, 'bekleyenler.ts')))).toBe(ozet.cikti['bekleyenler.ts'])
  })

  it('harita, rota tablosunun tohumuyla AYNI prototip kopyasından üretildi (tohum değişip harita bayatlamasın)', () => {
    expect(sha256(dosya(TOHUM_YOLU))).toBe(ozet.kaynaklar.prototip.sha256)
  })

  it('URN-157 ve canlı site haritası görüntüsü özetteki sha256 ile eşit (kaynak sessizce değişmedi)', () => {
    expect(sha256(dosya(path.join(URN_KLASORU, 'eski-yeni.csv')))).toBe(ozet.kaynaklar.urn157.sha256)
    expect(sha256(dosya(path.join(URN_KLASORU, 'canli-site-haritasi-2026-12-10.txt')))).toBe(ozet.kaynaklar.siteHaritasi.sha256)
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
    const adresler = lf(dosya(path.join(URN_KLASORU, 'canli-site-haritasi-2026-12-10.txt')))
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s !== '')
    expect(adresler.length).toBe(ozet.kaynaklar.siteHaritasi.yolSayisi)
    const bekleyen = new Set([...KARAR_BEKLIYOR.map((s) => s[0]), ...HEDEFSIZ.map((s) => s[0])])
    const eksik = adresler.filter(
      (yol) =>
        !ESKI_ADRES_HARITASI.has(yol) && !GONE_ADRESLERI.has(yol) && adresCoz(yol) === null && yol !== '/tr' && yol !== '/en' && !bekleyen.has(yol),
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
    ['eski uygulama kökü: /tr/admin anahtar (plan §2.1)', ['/tr/admin', yeni0, 'urn157'], 'eski-uygulama-kok'],
    ['eski uygulama kökü: /en/admin/orders alt yolu', ['/en/admin/orders', '/en/products', 'urn157'], 'eski-uygulama-kok'],
    ['dilsiz /admin anahtar', ['/admin', yeni0, 'urn157'], 'anahtar-bicim'],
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
    // Gerçek Lineo Quiet seri adresi (prototip 11 Aralık 19:37: uzun Türkçe ad); karar girdisi satırı bu adrese gider.
    const lineo = ham.aile['vortice-lineo-quiet']?.tr
    if (lineo === undefined) throw new Error('tohumda vortice-lineo-quiet seri adresi yok')
    expect(adresCoz(lineo)).toEqual({ tur: 'aile', kimlik: 'vortice-lineo-quiet', dil: 'tr' })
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

describe('INV-ADRES-HARITA-1 · sabotaj: oturum route handler\'ları ve dinamik rotalar (yapısal yaşayan adres)', () => {
  const [, yeni0] = haritaSatiri(0)
  /**
   * VRP-36 sonrası yeni site `app/[lang]/auth/**` açar. Rota tablosu (`adresCoz`) bunları görmez; ağaç taraması görür.
   * Bu sentetik ağaç gerçek ağacın ÜSTÜNE eklenir (gerçek rotalar da yaşayan kalır).
   */
  const AUTH_AGACI = rotaDesenleri([
    ...appRotaDosyalari(),
    '[lang]/auth/callback/route.ts',
    '[lang]/auth/confirm/route.ts',
    '[lang]/auth/login/page.tsx',
    '[lang]/(vitrin)/urun/[slug]/page.tsx',
    '[lang]/(vitrin)/belge/[...yol]/page.tsx',
  ])

  const satirlar: ReadonlyArray<[ad: string, satir: Satir]> = [
    ['/tr/auth/callback (OAuth dönüşü) karar kaynağıyla bile yaşayan route', ['/tr/auth/callback', yeni0, 'karar']],
    ['/en/auth/callback', ['/en/auth/callback', '/en/products', 'karar']],
    ['/tr/auth/confirm (e-posta onayı)', ['/tr/auth/confirm', yeni0, 'karar']],
    ['/en/auth/confirm', ['/en/auth/confirm', '/en/products', 'karar']],
    ['/tr/auth/login sayfası', ['/tr/auth/login', yeni0, 'karar']],
    ['dinamik rota deseni: /tr/urun/<slug>', ['/tr/urun/eski-urun-adi', yeni0, 'urn157']],
    ['dinamik catch-all deseni: /en/belge/<yol...>', ['/en/belge/a/b', '/en/products', 'urn157']],
  ]

  it('gerçek ağaçta sabotajsız harita ve GONE temiz (kontrol)', () => {
    expect(haritaIhlalleri(HARITA_SATIRLARI, hedefModelSayisi, AUTH_AGACI)).toEqual([])
    expect(goneIhlalleri(GONE_SATIRLARI, HARITA_SATIRLARI, AUTH_AGACI)).toEqual([])
  })

  it.each(satirlar)('harita: %s', (_ad, satir) => {
    const ihlaller = haritaIhlalleri([...HARITA_SATIRLARI, satir], hedefModelSayisi, AUTH_AGACI)
    expect(kodlar(ihlaller)).toContain('yasayan-rota-anahtar')
    expect(new Set(ihlaller.map((i) => i.eski)).size).toBeLessThanOrEqual(1)
  })

  it.each(satirlar)('GONE: %s', (_ad, [eski]) => {
    const ihlaller = goneIhlalleri([...GONE_SATIRLARI, [eski, 'karar']], HARITA_SATIRLARI, AUTH_AGACI)
    expect(kodlar(ihlaller)).toContain('gone-yasayan-rota')
  })

  it('route yokken (bugünkü ağaç) aynı satır yapısal kapıya takılmaz; oturum anahtarı yine yalnız karar kaynağıyla girer', () => {
    const karar: Satir = ['/tr/auth/callback', yeni0, 'karar']
    expect(kodlar(haritaIhlalleri([...HARITA_SATIRLARI, karar]))).not.toContain('yasayan-rota-anahtar')
    for (const kaynak of ['urn157', 'alt263', 'adres']) {
      for (const eski of ['/tr/auth/callback', '/en/auth/confirm', '/tr/auth/login']) {
        const ihlaller = haritaIhlalleri([...HARITA_SATIRLARI, [eski, eski.startsWith('/en') ? '/en/products' : yeni0, kaynak]])
        expect(kodlar(ihlaller), `${eski} (${kaynak})`).toContain('oturum-anahtar-kaynak')
      }
    }
  })

  it('oturum olmayan anahtar için "oturum-anahtar-kaynak" yok (segment sınırı)', () => {
    expect(kodlar(haritaIhlalleri([...HARITA_SATIRLARI, ['/tr/authority', yeni0, 'urn157']]))).not.toContain('oturum-anahtar-kaynak')
  })
})

/**
 * URN-189 D0 (ALT-298): yeni sitenin ürünler ve uygulama alanları sayfası TEK dinamik rotadır
 * (`app/[lang]/(vitrin)/[bolum]/[slug]/page.tsx`). Desen olarak `/<dil>/<x>/<y>` her iki parçalı yolu "yaşayan" sayardı;
 * eski adres anahtarlarının çoğu (`/tr/products/<slug>`, `/tr/category/<slug>`, `/tr/account/orders` ...) tam bu biçimdedir ve
 * 308 ALMAK ZORUNDA (proxy haritayı sayfadan önce okur, A9). Bu rotanın yaşayan adresi desenle değil rota tablosuyla
 * (`adresCoz`) tanımlıdır: tabloda olan adres yaşar, tabloda olmayan eski adres yaşamaz ve 308 kapsamında kalır.
 * Katalog dışı dinamik rotalar (`urun/[slug]`, `belge/[...yol]`) ve statik rotalar AYNEN desen kolunda kalır.
 */
describe('INV-ADRES-HARITA-1 · dinamik katalog rotası ([bolum]/[slug]): yaşayan adres rota tablosuyla çözülür', () => {
  const KATALOG_SAYFASI = '[lang]/(vitrin)/[bolum]/[slug]/page.tsx'
  /** Katalog rotasının desen biçimi: `/<dil>/<parça>/<parça>`. */
  const IKI_PARCALI = /^\/(?:tr|en)\/[^/]+\/[^/]+$/
  const yeniMap = (satir: Satir): ReadonlyMap<string, string> => new Map<string, string>([...HARITA_SATIRLARI.map(([e, y]): [string, string] => [e, y]), [satir[0], satir[1]]])

  it('gerçek ağaçta katalog sayfası var; haritada desene uyan çok sayıda eski adres anahtarı var (bu sayı sabotajı anlamlı kılar)', () => {
    expect(appRotaDosyalari()).toContain(KATALOG_SAYFASI)
    expect(HARITA_SATIRLARI.filter(([eski]) => IKI_PARCALI.test(eski)).length).toBeGreaterThan(100)
  })

  it('kol seçimi dosya yolundan: grup (vitrin) olsa da olmasa da katalog kolu; başka dinamik rotalar desen kolunda kalır', () => {
    const tabloAdresi = (ham.model as Record<string, { tr: string }>)[Object.keys(ham.model)[0] ?? '']?.tr ?? ''
    expect(adresCoz(tabloAdresi)).not.toBeNull()
    expect(IKI_PARCALI.test(tabloAdresi)).toBe(true)
    for (const dosya of [KATALOG_SAYFASI, '[lang]/[bolum]/[slug]/page.tsx']) {
      const d = rotaDesenleri([dosya])
      const es = (y: string): boolean => yasayanRotaMi(y, d)
      expect(es(tabloAdresi), `${dosya} tablo adresi`).toBe(true)
      expect(es('/tr/products/zz-tabloda-yok'), `${dosya} tabloda olmayan eski adres`).toBe(false)
      expect(es('/en/category/zz-tabloda-yok'), `${dosya} tabloda olmayan eski kategori adresi`).toBe(false)
      expect(es(`${tabloAdresi}/x`), `${dosya} üç parça`).toBe(false)
      expect(es('/de/x/y'), `${dosya} desteklenmeyen dil`).toBe(false)
    }
    // Katalog dışı dinamik rota: desen kolu, tabloya bakılmaz (herhangi bir slug yaşar).
    const baska = rotaDesenleri(['[lang]/(vitrin)/urun/[slug]/page.tsx'])
    expect(yasayanRotaMi('/tr/urun/zz-tabloda-yok', baska)).toBe(true)
    // Aynı parça sayısı ama [bolum]/[slug] değil: statik bölüm adı + [slug] desen kolunda kalır.
    const statikBolum = rotaDesenleri(['[lang]/(vitrin)/urunler/[slug]/page.tsx'])
    expect(yasayanRotaMi('/tr/urunler/zz-tabloda-yok', statikBolum)).toBe(true)
    // Katalog sayfası ağaçta yoksa desen yok: tablo adresi bile yapısal olarak yaşayan sayılmaz.
    expect(yasayanRotaMi(tabloAdresi, rotaDesenleri(['[lang]/(vitrin)/page.tsx']))).toBe(false)
  })

  it('rota tablosunun her adresi (iki dilde) katalog kolunda yaşayan; yapısal kapı yeni-adres-anahtar kapısıyla aynı kümeyi görür', () => {
    let sayi = 0
    for (const kayit of ROTA_TABLOSU) {
      for (const dil of ['tr', 'en'] as const) {
        const adres = kayitAdresi(kayit, dil)
        if (adres === null || !IKI_PARCALI.test(adres)) continue
        sayi += 1
        expect(adresCoz(adres), adres).not.toBeNull()
        expect(yasayanRotaMi(adres, GERCEK_ROTA_DESENLERI), adres).toBe(true)
      }
    }
    expect(sayi).toBeGreaterThan(1000)
  })

  it('rota tablosunda OLMAYAN, desene uyan eski adres anahtarları yaşayan sayılmaz ve 308 kapsamında kalır (tek sıçrama)', () => {
    const eskiler = HARITA_SATIRLARI.filter(([eski]) => IKI_PARCALI.test(eski))
    for (const [eski, yeni] of eskiler) {
      expect(adresCoz(eski), eski).toBeNull()
      expect(yasayanRotaMi(eski, GERCEK_ROTA_DESENLERI), eski).toBe(false)
      expect(dilOnekiKarari({ yol: eski, harita: ESKI_ADRES_HARITASI }), eski).toEqual({ tur: 'eski-adres', durum: 308, hedefYol: yeni })
    }
  })

  it('yeni eski-adres satırı (tabloda yok, desene uyuyor) kapıyı kırmızı yapmaz: ihlal yok, tek 308; GONE adayı da yapısal kapıya takılmaz', () => {
    for (const satir of [
      ['/tr/products/zz-katalog-eski-adres', '/tr/urunler', 'urn157'],
      ['/en/category/zz-katalog-eski-adres', '/en/products', 'urn157'],
    ] satisfies Satir[]) {
      expect(haritaIhlalleri([...HARITA_SATIRLARI, satir]), satir[0]).toEqual([])
      expect(dilOnekiKarari({ yol: satir[0], harita: yeniMap(satir) }), satir[0]).toEqual({ tur: 'eski-adres', durum: 308, hedefYol: satir[1] })
      expect(kodlar(goneIhlalleri([[satir[0], 'karar']], HARITA_SATIRLARI)), satir[0]).not.toContain('gone-yasayan-rota')
    }
  })

  it('tabloda olan adres anahtar yapılırsa hem yeni-adres-anahtar hem yapısal kapı kırmızı; GONE da kırmızı', () => {
    const adres = Object.values(ham.model)[0]?.tr ?? ''
    expect(kodlar(haritaIhlalleri([...HARITA_SATIRLARI, [adres, '/tr/urunler', 'urn157']]))).toEqual(expect.arrayContaining(['yeni-adres-anahtar', 'yasayan-rota-anahtar']))
    expect(kodlar(goneIhlalleri([[adres, 'karar']], HARITA_SATIRLARI))).toEqual(expect.arrayContaining(['gone-yeni-adres', 'gone-yasayan-rota']))
  })
})

/**
 * URN-189 ürünler kökü (OPS-754, ALTYAPI izni): `app/[lang]/(vitrin)/[bolum]/page.tsx` deseni `/<dil>/<x>` her tek parçalı yolu
 * "yaşayan" sayardı; tek parçalı eski adres anahtarları (`/tr/products`, `/tr/category` ...) 308 almak ZORUNDA. Bu segment de
 * katalog kolundadır: yaşayan adresi rota tablosuyla (`adresCoz`) tanımlıdır. Kümeye girmeyen yeni bir `[lang]/[x]` sayfa
 * dosyası desen koluna düşer ve tek parçalı eski anahtarları yaşayan sayar: gerçek harita taraması (yukarıdaki "haritada
 * hiçbiri anahtar değil" satırı) kırmızı olur; bu blok o kırmızının anlamlı olduğunu (anahtar sayısı > 0) ölçer.
 */
describe('INV-ADRES-HARITA-1 · bölüm kökü ([bolum]): yaşayan adres rota tablosuyla çözülür', () => {
  const KOK_SAYFASI = '[lang]/(vitrin)/[bolum]/page.tsx'
  const TEK_PARCALI = /^\/(?:tr|en)\/[^/]+$/

  it('gerçek ağaçta kök sayfası var; haritada tek parçalı eski adres anahtarı var (kümeye girmeyen dosya bunları yaşayan sayardı)', () => {
    expect(appRotaDosyalari()).toContain(KOK_SAYFASI)
    expect(HARITA_SATIRLARI.filter(([eski]) => TEK_PARCALI.test(eski)).length).toBeGreaterThan(0)
  })

  it('katalog kolu: tablodaki kök adresi yaşar; tabloda olmayan tek parça, iki parça ve desteklenmeyen dil yaşamaz', () => {
    for (const dosya of [KOK_SAYFASI, '[lang]/[bolum]/page.tsx']) {
      const es = (y: string): boolean => yasayanRotaMi(y, rotaDesenleri([dosya]))
      expect(es('/tr/urunler'), dosya).toBe(true)
      expect(es('/en/products'), dosya).toBe(true)
      expect(es('/tr/zz-tek-parca-tabloda-yok'), dosya).toBe(false)
      expect(es('/tr/urunler/x'), dosya).toBe(false)
      expect(es('/de/urunler'), dosya).toBe(false)
    }
  })

  it('tek parçalı eski adres anahtarlarının hiçbiri tabloda değil ve gerçek ağaçta yaşayan sayılmaz (308 kapsamında kalır)', () => {
    for (const [eski] of HARITA_SATIRLARI.filter(([e]) => TEK_PARCALI.test(e))) {
      expect(adresCoz(eski), eski).toBeNull()
      expect(yasayanRotaMi(eski, GERCEK_ROTA_DESENLERI), eski).toBe(false)
    }
  })

  it('sabotaj: kümeye girmeyen yeni bir [lang]/[x] sayfa dosyası desen koluna düşer ve tek parçalı eski anahtarı yaşayan sayar', () => {
    const [eski] = HARITA_SATIRLARI.find(([e]) => TEK_PARCALI.test(e)) ?? ['']
    expect(eski).not.toBe('')
    const kumeDisi = rotaDesenleri(['[lang]/(vitrin)/[baska]/page.tsx'])
    expect(yasayanRotaMi(eski, kumeDisi), eski).toBe(true)
    expect(yasayanRotaMi(eski, [...GERCEK_ROTA_DESENLERI, ...kumeDisi]), eski).toBe(true)
  })
})

describe('INV-ADRES-HARITA-1 · sabotaj: bozuk GONE satırı kapıyı kırmızı yapar', () => {
  const [eski0, yeni0] = haritaSatiri(0)
  const YASAYAN_MODEL_ADRESI = Object.values(ham.model)[0]?.tr ?? ''

  const sabotajlar: ReadonlyArray<[ad: string, satir: GoneSatir, beklenen: IhlalKodu]> = [
    ['harita ile kesişim: anahtar bir harita anahtarı', [eski0, 'urn157'], 'gone-harita-kesisim'],
    ['harita ile kesişim: anahtar bir harita satırının HEDEFİ (308 sonra 410)', [yeni0, 'karar'], 'gone-harita-hedefi'],
    ['/admin dilsiz (eski uygulama, plan §2.1)', ['/admin', 'karar'], 'gone-anahtar-bicim'],
    ['/admin/orders dilsiz alt yol', ['/admin/orders', 'karar'], 'gone-anahtar-bicim'],
    ['/tr/admin eski uygulama kökü', ['/tr/admin', 'karar'], 'gone-eski-uygulama-kok'],
    ['/en/admin/orders eski uygulama alt yolu', ['/en/admin/orders', 'karar'], 'gone-eski-uygulama-kok'],
    ['vitrin dışı kök: /tr/panel', ['/tr/panel', 'karar'], 'gone-vitrin-disi-kok'],
    ['vitrin dışı kök: /en/panel/siparisler alt yolu', ['/en/panel/siparisler', 'karar'], 'gone-vitrin-disi-kok'],
    ['yeni sitenin yaşayan adresi (bir model sayfası)', [YASAYAN_MODEL_ADRESI, 'urn157'], 'gone-yeni-adres'],
    ['anahtar biçimi: sondaki /', ['/tr/category/zz-gone/', 'karar'], 'gone-anahtar-bicim'],
    ['anahtar biçimi: // anahtarın ortasında (/tr//urunler)', ['/tr//zz-gone', 'karar'], 'gone-anahtar-bicim'],
    ['anahtar biçimi: DEL (0x7f)', ['/tr/category/zz-gone\u007f', 'karar'], 'gone-anahtar-bicim'],
    ['anahtar biçimi: boşluk', ['/tr/category/zz gone', 'karar'], 'gone-anahtar-bicim'],
    ['anahtar biçimi: denetim karakteri (tab)', ['/tr/category/zz-gone\t', 'karar'], 'gone-anahtar-bicim'],
    ['anahtar biçimi: sorgu (?)', ['/tr/category/zz-gone?x=1', 'karar'], 'gone-anahtar-bicim'],
    ['anahtar biçimi: parça (#)', ['/tr/category/zz-gone#x', 'karar'], 'gone-anahtar-bicim'],
    ['anahtar biçimi: ters eğik çizgi', ['/tr/category/zz\\gone', 'karar'], 'gone-anahtar-bicim'],
    ['anahtar biçimi: büyük harf', ['/tr/category/ZZ-Gone', 'karar'], 'gone-anahtar-bicim'],
    ['anahtar biçimi: dil öneksiz', ['/category/zz-gone', 'karar'], 'gone-anahtar-bicim'],
    ['bilinmeyen kaynak', ['/tr/category/zz-gone-kaynak', 'elle'], 'gone-kaynak-bilinmiyor'],
  ]

  it('sabotajsız GONE temiz (kontrol)', () => {
    expect(goneIhlalleri(GONE_SATIRLARI, HARITA_SATIRLARI)).toEqual([])
  })

  it.each(sabotajlar)('%s', (_ad, satir, beklenenKod) => {
    const ihlaller = goneIhlalleri([...GONE_SATIRLARI, satir], HARITA_SATIRLARI)
    expect(kodlar(ihlaller)).toContain(beklenenKod)
    // Tek satır eklendi: ihlal yalnız o satıra bağlı.
    expect(new Set(ihlaller.map((i) => i.eski)).size).toBeLessThanOrEqual(1)
  })

  it('aynı GONE anahtarı iki kez', () => {
    const iki: GoneSatir[] = [
      ['/tr/category/zz-gone-tekrar', 'karar'],
      ['/tr/category/zz-gone-tekrar', 'urn157'],
    ]
    expect(kodlar(goneIhlalleri(iki, HARITA_SATIRLARI))).toContain('gone-tekrar')
  })

  it('geçerli bir GONE satırı temiz (negatif kontrol: kapı her satırı reddetmiyor)', () => {
    expect(goneIhlalleri([['/tr/category/zz-gone-gecerli', 'urn157']], HARITA_SATIRLARI)).toEqual([])
    expect(goneIhlalleri([], HARITA_SATIRLARI)).toEqual([])
  })
})

describe('üretici site eki hedefleri (TSR-331)', () => {
  it('SITE_EKI_HEDEFLERI, rota tablosundaki hesapla araç kayıtlarıyla birebir aynı (üretici TypeScript okumaz); hedef olabilir, anahtar olamaz', () => {
    const tablo = ROTA_TABLOSU.filter((k) => k.tur === 'sabit' && k.kimlik.startsWith('hesapla-')).map((k) => ({ tr: k.adres.tr, en: k.adres.en }))
    expect(tablo.length).toBeGreaterThan(0)
    expect([...SITE_EKI_HEDEFLERI]).toEqual(tablo)
    for (const uc of SITE_EKI_HEDEFLERI) for (const a of [uc.tr, uc.en]) expect(ESKI_ADRES_HARITASI.has(a), a).toBe(false)
  })
})

// --- üretici (scripts/yonlendirme-uret.mjs) -------------------------------------------------------------------------------

describe('INV-ADRES-HARITA-1 · üretici: yasak kök, karar girdisi, GONE ve oturum yolları', () => {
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
  const urn410Satiri = (eski: string): Record<string, string> => ({ eski, yeni: '', kod: '410', tur: 'kategori', kaynak: 'x', not: '' })
  /** ALT-263 satırı; `yeni` boşsa "prototipte karşılığı yok" satırıdır. */
  const alt263Satiri = (eski: string, yeni: string, oneri: string): Record<string, string> => ({
    tür: '2',
    alt_tür: 'x',
    canlı_adres: eski,
    yeni_adres: yeni,
    öneri: oneri,
  })
  type KarardaGirdi = { eski: string; hedef: string; dayanak: string }
  type GonedeGirdi = { eski: string; dayanak: string }
  const kur = (
    urn: Array<Record<string, string>>,
    kararGirdileri: KarardaGirdi[] = [],
    ekstra: { alt263?: Array<Record<string, string>>; goneGirdileri?: GonedeGirdi[]; eslesmeyen?: Array<{ yol: string; neden: string }> } = {},
  ) =>
    haritaKur({
      adres,
      urn,
      alt263: ekstra.alt263 ?? [],
      eslesmeyen: ekstra.eslesmeyen ?? [],
      siteHaritasi: [],
      kararGirdileri,
      goneGirdileri: ekstra.goneGirdileri ?? [],
    })

  it('yaşayan adres kümesi yalnız tr ve en alanlarını toplar: canliTr ve başka adres biçimli alanlar yeni adres sayılmaz', () => {
    const seri = {
      tr: '/tr/urunler/a-seri-uzun-ad',
      en: '/en/products/a-seri-long-name',
      canliTr: '/tr/products/a-seri-eski',
      baska: '/tr/products/a-seri-baska',
    }
    const { tum, yayinda } = adresKumeleri({ ...adres, aile: { 'a-seri': seri } })
    for (const kume of [tum, yayinda]) {
      expect(kume.has('/tr/urunler/a-seri-uzun-ad')).toBe(true)
      expect(kume.has('/en/products/a-seri-long-name')).toBe(true)
      expect(kume.has('/tr/products/a-seri-eski')).toBe(false)
      expect(kume.has('/tr/products/a-seri-baska')).toBe(false)
    }
    // Sonuç haritaya yansır: eski canlı adres anahtar olur (yeni adresle çakışıp düşmez) ve serinin kendi adresine gider.
    const sonuc = haritaKur({
      adres: { ...adres, aile: { 'a-seri': seri } },
      urn: [urnSatiri('/tr/products/a-seri-eski', '/tr/urunler/a-seri-uzun-ad')],
      alt263: [],
      eslesmeyen: [],
      siteHaritasi: [],
      kararGirdileri: [],
    })
    expect(sonuc.satirlar).toEqual([['/tr/products/a-seri-eski', '/tr/urunler/a-seri-uzun-ad', 'urn157']])
    expect(sonuc.ozet.sayimlar).toMatchObject({ yeniAdresleCakisanAnahtar: 0 })
  })

  it('üreticideki yasak kök listeleri kapıdaki listelerle aynı', () => {
    expect([...URETICI_VITRIN_DISI_KOKLER].sort()).toEqual([...VITRIN_DISI_KOKLER].sort())
    expect([...URETICI_ESKI_UYGULAMA_KOKLERI].sort()).toEqual([...ESKI_UYGULAMA_KOKLERI].sort())
  })

  it('panel ve admin kökündeki eski adres hedefi geçerli olsa da haritaya GİRMEZ (vitrin-disi-kok, eski-uygulama-kok)', () => {
    const sonuc = kur([
      urnSatiri('/tr/eski-sayfa', '/tr/destek'),
      urnSatiri('/tr/panel', '/tr/destek'),
      urnSatiri('/en/panel/siparisler', '/en/support'),
      urnSatiri('/tr/admin', '/tr/destek'),
      urnSatiri('/en/admin/orders', '/en/support'),
    ])
    expect(sonuc.satirlar).toEqual([['/tr/eski-sayfa', '/tr/destek', 'urn157']])
    expect(sonuc.hedefsiz).toEqual([
      ['/en/admin/orders', 'eski-uygulama-kok'],
      ['/en/panel/siparisler', 'vitrin-disi-kok'],
      ['/tr/admin', 'eski-uygulama-kok'],
      ['/tr/panel', 'vitrin-disi-kok'],
    ])
    expect(sonuc.ozet.sayimlar).toMatchObject({ vitrinDisiKokAnahtar: 2, eskiUygulamaKokAnahtar: 2, harita: 1 })
  })

  it('oturum satırı kaynak (URN-157, ALT-263, adres) hedefi olsa da haritaya GİRMEZ; yalnız KARAR girdisiyle girer', () => {
    // Kaynak satırı callback/confirm gibi yaşayan bir route handler'ı vitrine 308'lerse OAuth dönüşü kırılır (proxy haritayı
    // önce okur; rota tablosu app/[lang]/auth/** görmez). Bu yüzden oturum anahtarı için kaynaklara güvenilmez.
    const urn = kur([urnSatiri('/tr/auth/login', '/tr/destek'), urnSatiri('/en/auth/register', '/en/support')])
    expect(urn.satirlar).toEqual([])
    expect(urn.hedefsiz).toEqual([
      ['/en/auth/register', 'vrp36-bekliyor'],
      ['/tr/auth/login', 'vrp36-bekliyor'],
    ])
    expect(urn.ozet.sayimlar).toMatchObject({ harita: 0, oturumKaynakHedefiEngellenen: 2 })

    const alt263 = kur([], [], { alt263: [alt263Satiri('/tr/auth/callback', '/tr/destek', '308 → /tr/destek')] })
    expect(alt263.satirlar).toEqual([])
    expect(alt263.hedefsiz).toEqual([['/tr/auth/callback', 'vrp36-bekliyor']])

    const prototip = haritaKur({
      adres: { ...adres, yonlenSabit: [['/en/auth/confirm', '/en/support']] },
      urn: [],
      alt263: [],
      eslesmeyen: [],
      siteHaritasi: [],
      kararGirdileri: [],
      goneGirdileri: [],
    })
    expect(prototip.satirlar).toEqual([])
    expect(prototip.hedefsiz).toEqual([['/en/auth/confirm', 'vrp36-bekliyor']])

    // Sahibinin açık kararı girer (kaynak "karar"); aynı satır için kaynak hedefi artık önemsiz.
    const karar = kur([urnSatiri('/tr/auth/login', '/tr/destek')], [{ eski: '/tr/auth/login', hedef: '/tr/urunler/a-seri', dayanak: 'VRP-36' }])
    expect(karar.satirlar).toEqual([['/tr/auth/login', '/tr/urunler/a-seri', 'karar']])
    expect(karar.hedefsiz).toEqual([])
  })

  it('segment sınırı: /tr/authority oturum yolu sayılmaz, kaynak hedefiyle haritaya girer', () => {
    const sonuc = kur([urnSatiri('/tr/authority', '/tr/destek')])
    expect(sonuc.satirlar).toEqual([['/tr/authority', '/tr/destek', 'urn157']])
  })

  it('auth satırı hedefsizse neden "vrp36-bekliyor" (alt263/URN-157 kökeni ne olursa olsun), 410 ya da GONE DEĞİL', () => {
    const sonuc = kur([urn410Satiri('/tr/auth/login'), urnSatiri('/en/auth/callback', '/en/yok-boyle-sayfa')], [], {
      alt263: [alt263Satiri('/tr/auth/register', '', 'prototipe giriş/kayıt adresi ekle ya da yolu aynen koru')],
      eslesmeyen: [{ yol: '/tr/auth/reset-password', neden: 'x' }],
    })
    expect(sonuc.satirlar).toEqual([])
    expect(sonuc.gone).toEqual([])
    expect(sonuc.hedefsiz).toEqual([
      ['/en/auth/callback', 'vrp36-bekliyor'],
      ['/tr/auth/login', 'vrp36-bekliyor'],
      ['/tr/auth/register', 'vrp36-bekliyor'],
      ['/tr/auth/reset-password', 'vrp36-bekliyor'],
    ])
    expect(sonuc.ozet.sayimlar).toMatchObject({ gone: 0, hedefsiz: 4, hedefsizNedene: { 'vrp36-bekliyor': 4 } })
  })

  it('GONE: yalnız SAF URN-157 410 satırı GONE olur; başka kaynak konuşuyorsa, karar girdisi varsa ya da biçim bozuksa olmaz', () => {
    const sonuc = kur(
      [
        urn410Satiri('/tr/category/kalkmis'), // saf 410 → GONE
        urn410Satiri('/tr/category/karar-gerek'), // ALT-263 "prototipte yok, karar gerek" da var → hedefsiz
        urn410Satiri('/tr/category/karara-baglandi'), // karar girdisi 308'e bağlıyor → harita
        urn410Satiri('/admin/orders'), // dilsiz: biçim bozuk → hedefsiz
        urn410Satiri('/tr/admin/orders'), // eski uygulama kökü → hedefsiz (GONE'a GİRMEZ)
        urn410Satiri('/tr/panel/x'), // vitrin dışı kök → hedefsiz
        urn410Satiri('/tr/Category/Buyuk'), // büyük harf: biçim bozuk → hedefsiz
      ],
      [{ eski: '/tr/category/karara-baglandi', hedef: '/tr/urunler/a-seri', dayanak: 't' }],
      { alt263: [alt263Satiri('/tr/category/karar-gerek', '', 'prototipe sayfa ekle ya da 308/410 karar gerek')] },
    )
    expect(sonuc.gone).toEqual([['/tr/category/kalkmis', 'urn157']])
    expect(sonuc.satirlar).toEqual([['/tr/category/karara-baglandi', '/tr/urunler/a-seri', 'karar']])
    expect(Object.fromEntries(sonuc.hedefsiz)).toEqual({
      '/admin/orders': 'urn157-410',
      '/tr/Category/Buyuk': 'urn157-410',
      '/tr/admin/orders': 'urn157-410',
      '/tr/category/karar-gerek': 'urn157-410+alt263-prototipte-yok-karar-gerek',
      '/tr/panel/x': 'urn157-410',
    })
    expect(sonuc.ozet.sayimlar).toMatchObject({ gone: 1, goneKaynaga: { karar: 0, urn157: 1 } })
  })

  it('GONE girdisi (sahibinin açık kararı) GONE olur ve kaynaktaki 308 hedefini ezer; sayım "karar" kaynağında', () => {
    const sonuc = kur([urnSatiri('/tr/eski-308', '/tr/destek'), urnSatiri('/tr/baska', '/tr/destek')], [], {
      goneGirdileri: [{ eski: '/tr/eski-308', dayanak: 'OPS kararı: kalıcı kalktı' }],
    })
    expect(sonuc.gone).toEqual([['/tr/eski-308', 'karar']])
    expect(sonuc.satirlar).toEqual([['/tr/baska', '/tr/destek', 'urn157']])
    expect(sonuc.ozet.goneGirdileri).toEqual([{ eski: '/tr/eski-308', dayanak: 'OPS kararı: kalıcı kalktı' }])
  })

  it('GONE girdisi: kaynakta yok, yaşayan adres, yasak kök ya da karar girdisiyle çakışıyorsa üretici DURUR', () => {
    const urn = [urnSatiri('/tr/bir', '/tr/destek'), urnSatiri('/tr/panel/x', '/tr/destek'), urnSatiri('/tr/admin/x', '/tr/destek'), urnSatiri('/tr/destek', '/tr/urunler')]
    const gone = (eski: string): { goneGirdileri: GonedeGirdi[] } => ({ goneGirdileri: [{ eski, dayanak: 't' }] })
    expect(() => kur(urn, [], gone('/tr/kaynakta-yok'))).toThrow(/uygulanmadı/)
    expect(() => kur(urn, [], gone('/tr/destek'))).toThrow(/uygulanmadı/) // yeni sitenin yaşayan adresi anahtar olamaz
    expect(() => kur(urn, [], gone('/tr/panel/x'))).toThrow(/yasak kökte/)
    expect(() => kur(urn, [], gone('/tr/admin/x'))).toThrow(/yasak kökte/)
    expect(() => kur(urn, [{ eski: '/tr/bir', hedef: '/tr/urunler/a-seri', dayanak: 't' }], gone('/tr/bir'))).toThrow(/çakışıyor/)
    expect(() => kur([urnSatiri('/tr/Buyuk', '/tr/destek')], [], gone('/tr/Buyuk'))).toThrow(/biçime uymuyor/)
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
    expect(() => kur(urn, [{ eski: '/tr/panel', hedef: '/tr/urunler/a-seri', dayanak: 't' }])).toThrow(/yasak kökte/)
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

  it('üreticinin gerçek karar girdileri (seri kimliği hedefleri çözülmüş) özetteki karar girdileriyle birebir (özet anahtara göre sıralı)', () => {
    const cozulmus = KARAR_GIRDILERI.map((g) => kararHedefiCoz(g, ham))
    const sirali = cozulmus.map(({ eski, hedef, dayanak }) => ({ eski, hedef, dayanak })).sort((a, b) => (a.eski < b.eski ? -1 : a.eski > b.eski ? 1 : 0))
    expect(sirali).toEqual(ozet.kararGirdileri)
    expect(new Set(KARAR_GIRDILERI.map((g) => g.eski)).size).toBe(KARAR_GIRDILERI.length) // anahtar tekil
  })

  it('karar girdisinin hedefi: sabit adres aynen, seri kimliği (aile) prototipin o anki adresinden ve anahtarın dilinde çözülür', () => {
    const prototip = { ...adres, aile: { 'a-seri': { tr: '/tr/urunler/a-seri-uzun-ad', en: '/en/products/a-seri-long-name' }, 'yalniz-tr': { tr: '/tr/urunler/yalniz-tr', en: null } } }
    expect(kararHedefiCoz({ eski: '/tr/x', hedef: '/tr/destek', dayanak: 't' }, prototip)).toMatchObject({ hedef: '/tr/destek' })
    expect(kararHedefiCoz({ eski: '/tr/x', aile: 'a-seri', dayanak: 't' }, prototip)).toMatchObject({ hedef: '/tr/urunler/a-seri-uzun-ad' })
    expect(kararHedefiCoz({ eski: '/en/x', aile: 'a-seri', dayanak: 't' }, prototip)).toMatchObject({ hedef: '/en/products/a-seri-long-name' })
    // Prototip seri adresini değiştirirse karar yeni adrese gider (bayatlamaz).
    const degisen = { ...prototip, aile: { 'a-seri': { tr: '/tr/urunler/baska-ad', en: '/en/products/other-name' } } }
    expect(kararHedefiCoz({ eski: '/tr/x', aile: 'a-seri', dayanak: 't' }, degisen)).toMatchObject({ hedef: '/tr/urunler/baska-ad' })
    // Bayat ya da bozuk karar sessiz kalmaz: kimlik yok, o dilde adres yok, dilsiz anahtar, hedef ve aile ikisi de var ya da ikisi de yok.
    expect(() => kararHedefiCoz({ eski: '/tr/x', aile: 'yok-boyle-seri', dayanak: 't' }, prototip)).toThrow(/seri kimliği prototipte yok/)
    expect(() => kararHedefiCoz({ eski: '/en/x', aile: 'yalniz-tr', dayanak: 't' }, prototip)).toThrow(/için en adres yok/)
    expect(() => kararHedefiCoz({ eski: '/x', aile: 'a-seri', dayanak: 't' }, prototip)).toThrow(/dilsiz adres yok/)
    expect(() => kararHedefiCoz({ eski: '/tr/x', hedef: '/tr/destek', aile: 'a-seri', dayanak: 't' } as never, prototip)).toThrow(/tam biri olmalı/)
    expect(() => kararHedefiCoz({ eski: '/tr/x', dayanak: 't' } as never, prototip)).toThrow(/tam biri olmalı/)
  })

  it('gerçek karar girdilerinden seri kimlikli olanların hedefi ham tohumdaki adresle aynı ve 12 modelli (Lineo Quiet)', () => {
    const serili = KARAR_GIRDILERI.filter((g) => g.aile !== undefined)
    expect(serili.map((g) => g.eski).sort()).toEqual([
      '/en/products/vortice-lineo-quiet-sessiz-kanal-fanlari',
      '/tr/products/vortice-lineo-quiet-sessiz-kanal-fanlari',
    ])
    for (const g of serili) {
      if (g.aile === undefined) continue
      const uc = ham.aile[g.aile]
      const dil = g.eski.startsWith('/tr/') ? 'tr' : 'en'
      expect(kararHedefiCoz(g, ham).hedef, g.eski).toBe(uc?.[dil])
      expect(hedefModelSayisi(kararHedefiCoz(g, ham).hedef), g.eski).toBe(12)
    }
  })
})
