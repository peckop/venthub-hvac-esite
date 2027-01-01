import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogModelGorsel, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { torunlar } from './anasayfa'
import { kasaSerisiMi } from './kasa-iliskisi'
import { dosyaAdiSkuMu, modelKartFotosu } from './model-fotosu'

/**
 * Ana sayfa şeritlerinin ortak girdileri (URN-245), SAF. Prototip: `AnaSayfa.dc.html` `one` / `bant` / `seritSec` (`fV`). Sorgu atmaz.
 */

/** Seri türündeki galeri satırı (model kimliği ve yol). */
export type SeriGorseli = Pick<KatalogModelGorsel, 'model_id' | 'yol'>

/** Dosya adı modelin SKU'su mu (`.../VRT-30134.webp`): aktarım modele özel fotoğrafı `seri` türünde yazar ve SKU ile adlandırır. */
export function skuAdliMi(yol: string, sku: string): boolean {
  return dosyaAdiSkuMu(yol, sku)
}

/**
 * Prototip `fV`: modelin KENDİ fotoğrafı var mı. Model türünde fotoğrafı olanlar ile SKU adlı seri fotoğrafı olanlar. Paylaşılan seri
 * kapağı (dosya adı SKU değil) sayılmaz. 20 Aralık ölçümü: 1297 modelde prototipin `g` alanıyla yalnız 2 model (VRT-HP-1400, -1400-D) ayrışır.
 */
export function seritFotograflilari(
  modelFotolu: ReadonlySet<string>,
  seriGorselleri: readonly SeriGorseli[],
  modeller: Iterable<KatalogModelOzet>,
): Set<string> {
  const yollar = new Map<string, string[]>()
  for (const g of seriGorselleri) yollar.set(g.model_id, [...(yollar.get(g.model_id) ?? []), g.yol])
  const sonuc = new Set(modelFotolu)
  for (const model of modeller) {
    if (yollar.get(model.id)?.some((yol) => skuAdliMi(yol, model.sku)) === true) sonuc.add(model.id)
  }
  return sonuc
}

/**
 * Modelin kendi fotoğrafı (prototip `k.urun.gorseller[0]`): ortak kural (`model-fotosu.ts`, URN-448): model türündeki ilk galeri yolu, yoksa SKU adlı
 * seri fotoğrafı. Serinin başka fotoğrafı ve kapak modelin kendisi değildir: bu durumda `undefined` (şerit kapağı kendi yedeğini seçer).
 */
export function modelinFotografi(
  galeri: readonly KatalogModelGorsel[],
  sku: string,
  seriGorselleri: readonly SeriGorseli[],
  modelId: string,
): string | undefined {
  const foto = modelKartFotosu(sku, galeri, seriGorselleri.filter((g) => g.model_id === modelId).map((g) => g.yol), null)
  return foto.seriGorseli ? undefined : foto.gorseller[0]
}

/** Prototip `one`: banttan düşen kök gruplar (`/^ak/`) ve kategoriler (yedek, aksesuar). */
const GRUP_ELENEN = /^ak/
const KATEGORI_ELENEN = /yedek|spare|aksesuar|accessor/i
/** Prototip `one`: banda giren en çok seri. */
const BANT_EN_COK = 10
/** Prototip `onSec`: her kök gruptan en çok bu kadar tur (en büyük 1., sonra 2. seri). */
const GRUP_TURU = 2

export interface BantGirdisi {
  /** Kategori ağacı; kök sırası prototipin grup sırasıdır (`sira`, `kod`). */
  agac: readonly KategoriDugumu[]
  /** Yayındaki tüm seriler. */
  aileler: readonly KatalogAile[]
  /** Seri kimliği -> yayındaki modeller (SKU sırasıyla). */
  modeller: ReadonlyMap<string, readonly KatalogModelOzet[]>
  fotografli: ReadonlySet<string>
  /** `ana_sayfa` işaretli uygulama bölümlerinin serileri (prototip `blokS`). */
  blokAileleri: ReadonlySet<string>
}

const kapakliMi = (aile: KatalogAile): number => ((aile.kapak_gorsel_yol?.trim() ?? '') === '' ? 0 : 1)

/**
 * Öne çıkan serilerin ilk modelleri (prototip `bant`): bu modeller sayfadaki HİÇBİR şeride girmez (`kul` tohumu). Önce her kök gruptan en büyük
 * seri (kapaklı önce, model sayısına göre çoktan aza), sonra ikinci tur; kapaklılar öne alınır; `ana_sayfa` bloğundaki seriler, `ak` grupları
 * ve yedek/aksesuar kategorileri çıkarılır; ilk 10 serinin ilk modeli, fotoğraflıysa. Prototipin kiracı sabitlemesi (`R.one`) ölçüldüğünde
 * boştur ve DB karşılığı yoktur.
 */
export function bantModelleri({ agac, aileler, modeller, fotografli, blokAileleri }: BantGirdisi): Set<string> {
  const sayi = (aile: KatalogAile): number => modeller.get(aile.id)?.length ?? 0
  const gruplar = agac.map((kok) => {
    const kategoriKodu = new Map(torunlar(kok).map((d) => [d.id, d.kod] as const))
    const serileri = aileler
      .filter((a) => kategoriKodu.has(a.kategori_id) && sayi(a) > 0 && !kasaSerisiMi(a.kod))
      .sort((p, q) => kapakliMi(q) - kapakliMi(p) || sayi(q) - sayi(p))
      .map((aile) => ({ aile, kokKod: kok.kod, kategoriKod: kategoriKodu.get(aile.kategori_id) ?? '' }))
    return serileri
  })

  const secilen: (typeof gruplar)[number] = []
  const gorulen = new Set<string>()
  for (let tur = 0; tur < GRUP_TURU; tur++) {
    for (const grup of gruplar) {
      const aday = grup[tur]
      if (aday === undefined || gorulen.has(aday.aile.id)) continue
      gorulen.add(aday.aile.id)
      secilen.push(aday)
    }
  }

  const bant = secilen
    .sort((p, q) => kapakliMi(q.aile) - kapakliMi(p.aile))
    .filter((s) => !blokAileleri.has(s.aile.id) && !GRUP_ELENEN.test(s.kokKod) && !KATEGORI_ELENEN.test(s.kategoriKod))
    .slice(0, BANT_EN_COK)
    .flatMap((s) => {
      const ilk = modeller.get(s.aile.id)?.[0]
      return ilk !== undefined && fotografli.has(ilk.id) ? [ilk.id] : []
    })
  return new Set(bant)
}
