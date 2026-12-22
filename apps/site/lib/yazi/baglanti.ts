import type { ArticleBlok } from '../../components/ds/content/ArticleBody'
import type { Dil } from '../dil'
import { ROTA_TABLOSU, adresUret, kayitAdresi, type RotaKaydi, type RotaTuru } from '../rota'

/**
 * Bilgi Merkezi yazı gövdesindeki bağlantıların çözücüleri (URN-204; şartname BM-105, BM-138, BM-139, BM-207, BM-208; OPS hükmü 13).
 * SAF SUNUCU modülü: sözlüğe, veritabanına ve tarayıcıya ulaşmaz; rota tablosu ve yayındaki yazı listesi girdi olarak gelir.
 *
 *  - `vh:aile/<anahtar>`, `vh:kategori/<anahtar>`: rota tablosundan adrese. Anahtar kanonik kimlik, ya da adresin son parçası (EN slug ya da TR adı) olabilir.
 *  - `vh:yazi/<kod>`: YAYINDAKİ yazı listesinden (`yaziOzetleri`) kodla bulunur, adres rota kuralıyla (`adresUret`) kurulur: tabloda olmayan yeni yazı da çözülür,
 *    yayında olmayan yazı tabloda kayıtlı olsa da çözülmez.
 *  - Bulunamayan ya da desteklenmeyen hedef haritaya GİRMEZ: çizen taraf (`satirIci.tsx`) onu düz yazı çizer, kırık bağlantı üretilmez.
 * Adres parçaları elle yazılmaz: dil öneki, bölüm adı ve ayırıcı `lib/rota` kurallarından gelir.
 */

export interface YaziAdresKaynagi {
  kod: string
  slug_tr: string
}

export interface BaglantiGirdisi {
  /** Yayındaki yazılar (kod ve TR slug). */
  yazilar: readonly YaziAdresKaynagi[]
  /** Rota tablosu; verilmezse gerçek tablo. */
  tablo?: readonly RotaKaydi[]
}

const VH = /\]\((vh:[^)\s]+)\)/g

function metinleriTopla(deger: unknown, cikti: string[]): void {
  if (typeof deger === 'string') cikti.push(deger)
  else if (Array.isArray(deger)) for (const d of deger) metinleriTopla(d, cikti)
  else if (deger !== null && typeof deger === 'object') for (const d of Object.values(deger)) metinleriTopla(d, cikti)
}

/** Blokların (iç içe liste, tablo ve nesne alanları dahil) tüm `vh:tür/anahtar` bağlantı hedefleri, tekil. */
export function vhHedefleri(bloklar: readonly ArticleBlok[]): string[] {
  const metinler: string[] = []
  metinleriTopla(bloklar, metinler)
  const hedefler = new Set<string>()
  for (const metin of metinler) for (const m of metin.matchAll(VH)) if (m[1] !== undefined) hedefler.add(m[1])
  return [...hedefler]
}

const sonParca = (adres: string): string => adres.split('/').filter((p) => p !== '').pop() ?? ''

/** `vh:` türü → aranacak rota türleri, öncelik sırasıyla. */
const VH_TURLERI: Readonly<Record<string, readonly RotaTuru[]>> = { aile: ['aile', 'aileSayfa'], kategori: ['kategori'] }

const DILLER_SIRASI: Readonly<Record<Dil, readonly Dil[]>> = { tr: ['tr', 'en'], en: ['en', 'tr'] }

/** Tür ve anahtar için kaydın adresi: kimlik, ya da bir dilin adresinin son parçası eşitse. */
function kayitBul(tablo: readonly RotaKaydi[], turler: readonly RotaTuru[], anahtar: string, dil: Dil): string | null {
  for (const tur of turler) {
    const adaylar = tablo.filter((k) => k.tur === tur)
    const kayit =
      adaylar.find((k) => k.kimlik === anahtar) ??
      adaylar.find((k) => DILLER_SIRASI[dil].some((d) => sonParca(k.adres[d]) === anahtar))
    if (kayit === undefined) continue
    const adres = kayitAdresi(kayit, dil)
    if (adres !== null) return adres
  }
  return null
}

/**
 * Eski sitenin yazı metnindeki kimlik → yeni sitenin rota tablosundaki kimlik (KTL-182). Yazı metni (müşteri sitesiyle ortak kaynak) DEĞİŞMEZ; eşleme yalnız burada.
 * Anahtar ve değer `tür/anahtar`. `aile/vortice-aksiyel-endustriyel-fanlar` için aile kaydı yoktur: kategori sayfasına gider; aile sayfası gelirse bu satır silinir.
 */
export const ESKI_KIMLIK_ESLEMESI: Readonly<Record<string, string>> = {
  'kategori/heat-recovery-vmc': 'kategori/igk',
  'aile/avens-qe-b-kasa-serisi': 'aile/avens-qe-b-kasa',
  'aile/vortice-radon-serisi-cati-fanlari': 'aile/vortice-radon-range-roof',
  'aile/vortice-radon-serisi-kanal-fanlari': 'aile/vortice-radon-range-circular',
  'aile/vortice-aksiyel-endustriyel-fanlar': 'kategori/axial-industrial-fans',
}

/** `vh:` hedeflerinin adres haritası (anahtar: hedefin tamamı, ör. `vh:kategori/radyal-fanlar`). Çözülemeyen hedef haritada yoktur. */
export function vhAdresleriCoz(hedefler: readonly string[], girdi: BaglantiGirdisi, dil: Dil): Record<string, string> {
  const tablo = girdi.tablo ?? ROTA_TABLOSU
  const harita: Record<string, string> = {}
  for (const hedef of hedefler) {
    const m = /^vh:([a-z]+)\/([a-z0-9][a-z0-9-]*)$/.exec(hedef)
    const eslenmis = m?.[1] === undefined || m[2] === undefined ? undefined : ESKI_KIMLIK_ESLEMESI[`${m[1]}/${m[2]}`]
    const [tur, anahtar] = eslenmis === undefined ? [m?.[1], m?.[2]] : eslenmis.split('/')
    if (tur === undefined || anahtar === undefined) continue
    let adres: string | null = null
    if (tur === 'yazi') {
      const yazi = girdi.yazilar.find((y) => y.kod === anahtar)
      if (yazi !== undefined) adres = adresUret({ tur: 'rehber', kimlik: yazi.kod, slug: { tr: yazi.slug_tr, en: null } }, 'tr')
    } else if (Object.hasOwn(VH_TURLERI, tur)) {
      adres = kayitBul(tablo, VH_TURLERI[tur] ?? [], anahtar, dil)
    }
    if (adres !== null) harita[hedef] = adres
  }
  return harita
}

const HARF: Readonly<Record<string, string>> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }
const ATIF = /\s*\[\d+(?:[,\s\u2013-]+\d+)*\]/g

function adreslestir(x: string): string {
  return x
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (h) => HARF[h] ?? h)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Hücre → aday anahtarlar: atıf ve parantez açıklaması silinir; tür adı çoğulu ("radyal" → "radyal-fanlar"). */
function adaylar(hucre: string): string[] {
  const temiz = adreslestir(hucre.replace(ATIF, '').replace(/\([^)]*\)/g, ' '))
  return temiz === '' ? [] : [temiz, `${temiz}-fanlar`, `${temiz}-fanlari`]
}

/**
 * Tablo satırı → tür/seri sayfası (BM-105, BM-208): her tablonun İLK sütunundaki hücre (atıfıyla BİREBİR anahtar, `ArticleBody` böyle arar) adresleştirilir
 * ve kategori, seri sayfası ya da seri adresleriyle eşleşirse adrese bağlanır. Eşleşmeyen hücre haritada yoktur (düz kalır). Girdi değişmez.
 */
export function satirBaglariCoz(bloklar: readonly ArticleBlok[], tablo: readonly RotaKaydi[] = ROTA_TABLOSU, dil: Dil = 'tr'): Record<string, string> {
  const harita: Record<string, string> = {}
  for (const blok of bloklar) {
    if (blok.t !== 'tablo') continue
    for (const satir of blok.s ?? []) {
      const hucre = satir[0]
      if (hucre === undefined || Object.hasOwn(harita, hucre)) continue
      for (const aday of adaylar(hucre)) {
        const adres = kayitBul(tablo, ['kategori', 'aileSayfa', 'aile'], aday, dil)
        if (adres !== null) {
          harita[hucre] = adres
          break
        }
      }
    }
  }
  return harita
}
