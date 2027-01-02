import type { Dil } from '@/lib/dil'
import type { KatalogAile, KatalogMarka, KatalogMarkaSerisi, KatalogModelGorsel, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { markasizAd } from './grup-istemci'
import { dilAdi, modelBaglantilari, type SeriKarti } from './icerik'
import { KASA_ILISKISI } from './kasa-iliskisi'
import { modelKartFotosu } from './model-fotosu'

/**
 * "Kasalar ve Valf Grupları" bölümü (SR-101, OPS-802 kararı: prototip esas). Üst serinin sayfasında, ona bağlı BAŞKA serinin (kasa serisi)
 * ürünleri kendi model kartlarından çizilir: başlık bölüm adı, alt satır kasa serisinin tam adı, her ürün ad (baştaki marka adı düşer), foto ve
 * bağlantı; metin eklenmez, marka kasa serisinin markası kalır. Kasa serisinin kendi sayfası yoktur (adres tablosu notu 11-24: modellerin konumu
 * Quadro Evo); ürünler model sayfalarına gider.
 *
 * İlişki sabiti `kasa-iliskisi.ts`'tedir (GEÇİCİ; kolon Katalog'un ayrı işi, OPS-802).
 */

export interface KasaBolumu {
  id: string
  baslik: string
  /** Kasa serisinin tam adı. */
  alt: string
  urunler: SeriKarti[]
}

export interface KasaYukleyicileri {
  aileModelleri(aileId: string): Promise<readonly KatalogModelOzet[]>
  fotografliModeller(): Promise<readonly string[]>
  modelGorselleri(modelId: string): Promise<readonly KatalogModelGorsel[]>
  /** Seri türündeki galeri yolları (model kimliği, yol): dosya adı SKU olan, modelin kendi fotoğrafıdır (URN-448, `model-fotosu.ts`). */
  seriGorselYollari(): Promise<readonly Pick<KatalogModelGorsel, 'model_id' | 'yol'>[]>
}

/** Üst serinin kasa bölümleri; ilişki yoksa, kasa serisi yayında değilse ya da ürünü yoksa boş. */
export async function kasaBolumleri(girdi: {
  aile: KatalogAile
  seriler: readonly KatalogMarkaSerisi[]
  markalar: readonly KatalogMarka[]
  dil: Dil
  y: KasaYukleyicileri
}): Promise<KasaBolumu[]> {
  const { aile, seriler, markalar, dil, y } = girdi
  const iliskiler = KASA_ILISKISI[aile.kod] ?? []
  if (iliskiler.length === 0) return []
  const fotoluKume = new Set(await y.fotografliModeller())
  const seriYollari = new Map<string, string[]>()
  for (const g of await y.seriGorselYollari()) seriYollari.set(g.model_id, [...(seriYollari.get(g.model_id) ?? []), g.yol])
  const sonuc: KasaBolumu[] = []
  for (const i of iliskiler) {
    const kasa = seriler.find((s) => s.kod === i.seriKodu)
    if (kasa === undefined) continue
    const modeller = await y.aileModelleri(kasa.id)
    const markaAdi = markalar.find((m) => m.id === kasa.marka_id)?.ad
    const baglantilar = modelBaglantilari(modeller, dil)
    const urunler: SeriKarti[] = []
    for (const b of baglantilar) {
      const model = modeller.find((m) => m.sku === b.sku)
      if (model === undefined) continue
      // Fotoğraf (URN-448): model türü, yoksa dosya adı SKU olan seri fotoğrafı; serinin başka fotoğrafı ve kapak bu kartta kullanılmaz (etiket yok, foto yok).
      const galeri = fotoluKume.has(model.id) ? await y.modelGorselleri(model.id) : []
      const kendi = modelKartFotosu(model.sku, galeri, seriYollari.get(model.id) ?? [], null)
      const foto = kendi.seriGorseli ? undefined : kendi.gorseller[0]
      urunler.push({
        slug: b.sku,
        ad: markasizAd(b.ad, markaAdi),
        ...(b.href === undefined ? {} : { href: b.href }),
        ...(foto === undefined ? {} : { foto }),
      })
    }
    const alt = dilAdi(kasa.ad_tr, kasa.ad_en, dil)
    if (urunler.length === 0 || alt === null) continue
    sonuc.push({ id: i.id, baslik: i.baslik[dil], alt, urunler })
  }
  return sonuc
}
