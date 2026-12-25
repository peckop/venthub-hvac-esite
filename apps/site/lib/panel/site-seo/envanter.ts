import { sozluk } from '@/i18n'
import { DILLER, type Dil } from '@/lib/dil'
import { dilAdi, urunlerAdresi } from '@/lib/katalog/sayfa/icerik'
import { kasaSerisiMi } from '@/lib/katalog/sayfa/kasa-iliskisi'
import { ROTA_TABLOSU, kayitAdresi, type RotaTuru } from '@/lib/rota'
import { yaziAdresi } from '@/lib/yazi/adres'

import { dilDegeri, durumBul, sekmeBasligi } from './baslik'
import { sabitSayfalar } from './sabit'
import type { DilDegeri, SeoSayfasi, SeoTuru } from './tipler'

/**
 * Sayfa envanteri (SS-8): katalog ağacı (ürün grubu, ürün türü, seri) + Bilgi Merkezi yazıları + sabit sayfalar. SAF: veritabanı satırları girer, satırlar çıkar.
 * Adresler vitrinin kullandığı üreticilerden gelir (`urunlerAdresi`: slug rota tablosunda o dilde ve beklenen türde çözülüyorsa; `yaziAdresi`; `rotaAdresi`), yeni
 * adres kuralı yoktur. Bir dilin adı boşsa o dilde sayfa yoktur (vitrin başka dilden ad ödünç almaz, 404 verir). Ayrı sayfa çizmeyen kayıtlar (rota kaydında
 * `yonlenir`: sığınak mekânı gibi; kasa serisi: adresi üst serinin bölümüne yönlenir) listeye girmez. Sayfa başlığı vitrinin bugün ürettiğidir: kategori,
 * seri ve yazı sayfaları başlığı `generateMetadata`da çözülen ad/başlık olarak verir (`app/[lang]/(vitrin)/[bolum]/[slug]/page.tsx`), açıklama üretmezler
 * (yazı hariç: `ozet_tr`), marka eki kök düzenin şablonundandır.
 */

export interface SeriSatiri {
  kod: string
  ad_tr: string | null
  ad_en: string | null
  slug_tr: string | null
  slug_en: string | null
}

/** Kategori ağacı düğümünün envanterin okuduğu alanları (`KategoriDugumu` bunu karşılar). */
export interface AgacDugumu extends SeriSatiri {
  ust_id: string | null
  baslik: boolean
  cocuklar: readonly AgacDugumu[]
}

export interface YaziSatiri {
  kod: string
  slug_tr: string
  baslik_tr: string
  ozet_tr: string | null
}

export interface EnvanterGirdisi {
  agac: readonly AgacDugumu[]
  seriler: readonly SeriSatiri[]
  yazilar: readonly YaziSatiri[]
}

/** Ayrı sayfa çizmeyen (başka kayda yönlenen) rota kayıtlarının adresleri: bunlar listeye girmez. */
const YONLENEN_ADRESLER: ReadonlySet<string> = new Set(
  ROTA_TABLOSU.filter((k) => k.yonlenir !== undefined).flatMap((k) => DILLER.flatMap((d) => kayitAdresi(k, d) ?? [])),
)

const markaAdi = (dil: Dil): string => sozluk(dil)['ds.genel-kapak-ust']

const slugDilde = (satir: { slug_tr: string | null; slug_en: string | null }, dil: Dil): string | null => (dil === 'tr' ? satir.slug_tr : satir.slug_en)

/** Katalog satırının sayfa adresi: o dilde adı doluysa ve rota tablosu çözüyorsa; ayrı sayfa çizmiyorsa `null`. */
function katalogAdresi(ad: string | null, slug: string | null, dil: Dil, tur: RotaTuru): string | null {
  if (ad === null) return null
  const adres = urunlerAdresi(dil, slug, [tur])
  return adres === undefined || YONLENEN_ADRESLER.has(adres) ? null : adres
}

function katalogSatiri(id: string, tur: SeoTuru, kayit: { ad_tr: string | null; ad_en: string | null; slug_tr: string | null; slug_en: string | null }, rotaTuru: RotaTuru): SeoSayfasi | null {
  const ad: DilDegeri = dilDegeri((dil) => dilAdi(kayit.ad_tr, kayit.ad_en, dil))
  const adres = dilDegeri((dil) => katalogAdresi(ad[dil], slugDilde(kayit, dil), dil, rotaTuru))
  if (adres.tr === null && adres.en === null) return null
  const baslik = dilDegeri((dil) => {
    const a = ad[dil]
    return adres[dil] === null || a === null ? null : sekmeBasligi(a, markaAdi(dil))
  })
  const aciklama = dilDegeri(() => null)
  return { id, tur, ad, adres, baslik, aciklama, durum: durumBul(baslik, aciklama) }
}

/** Ağaç sırasıyla (kardeşler servisin sırasıyla) grup ve türler: kök kategori `grup`, altındakiler (3. kademe dahil) `tur`. Sayfasız başlık düğümleri (`baslik`) girmez ama altları gezilir. */
function agacSatirlari(dugumler: readonly AgacDugumu[]): SeoSayfasi[] {
  return dugumler.flatMap((d) => {
    const kok = d.ust_id === null
    const satir = d.baslik ? null : katalogSatiri(`${kok ? 'g' : 't'}:${d.kod}`, kok ? 'grup' : 'tur', d, 'kategori')
    return [...(satir === null ? [] : [satir]), ...agacSatirlari(d.cocuklar)]
  })
}

function yaziSatiri(y: YaziSatiri): SeoSayfasi | null {
  const baslikTr = y.baslik_tr.trim()
  const adresTr = yaziAdresi(y.kod, y.slug_tr, 'tr')
  if (adresTr === null || baslikTr === '') return null
  const aciklamaTr = y.ozet_tr?.trim() ?? ''
  const ad: DilDegeri = { tr: baslikTr, en: null }
  const adres: DilDegeri = { tr: adresTr, en: null }
  const baslik: DilDegeri = { tr: sekmeBasligi(baslikTr, markaAdi('tr')), en: null }
  const aciklama: DilDegeri = { tr: aciklamaTr === '' ? null : aciklamaTr, en: null }
  return { id: `r:${y.kod}`, tur: 'rehber', ad, adres, baslik, aciklama, durum: durumBul(baslik, aciklama) }
}

/**
 * Bütün sayfalar, sıralı: ürün grupları ve türleri (ağaç sırası), seriler (servisin sırası), sabit sayfalar, Bilgi Merkezi kökü ve yazıları (kod sırası).
 * Aynı kimlik iki kez gelirse ilki kalır.
 */
export function seoEnvanteri(g: EnvanterGirdisi): SeoSayfasi[] {
  const seriler = g.seriler.flatMap((s) => (kasaSerisiMi(s.kod) ? [] : (katalogSatiri(`s:${s.kod}`, 'seri', s, 'aile') ?? [])))
  const yazilar = g.yazilar.flatMap((y) => yaziSatiri(y) ?? [])
  const sabit = sabitSayfalar()
  const sabitler = sabit.filter((s) => s.tur === 'sabit')
  const rehberKoku = sabit.filter((s) => s.tur === 'rehber')
  const hepsi = [...agacSatirlari(g.agac), ...seriler, ...sabitler, ...rehberKoku, ...yazilar]
  const gorulen = new Set<string>()
  return hepsi.filter((s) => {
    if (gorulen.has(s.id)) return false
    gorulen.add(s.id)
    return true
  })
}
