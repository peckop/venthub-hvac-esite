import type { Dil } from '@/lib/dil'
import type { KatalogAile, KatalogMarka, KatalogMarkaSerisi, KatalogModelGorsel, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { markasizAd } from './grup-istemci'
import { dilAdi, modelBaglantilari, type SeriKarti } from './icerik'

/**
 * "Kasalar ve Valf Grupları" bölümü (SR-101, OPS-802 kararı: prototip esas). Üst serinin sayfasında, ona bağlı BAŞKA serinin (kasa serisi)
 * ürünleri kendi model kartlarından çizilir: başlık bölüm adı, alt satır kasa serisinin tam adı, her ürün ad (baştaki marka adı düşer), foto ve
 * bağlantı; metin eklenmez, marka kasa serisinin markası kalır. Kasa serisinin kendi sayfası yoktur (adres tablosu notu 11-24: modellerin konumu
 * Quadro Evo); ürünler model sayfalarına gider.
 *
 * GEÇİCİ: ilişki DB'de tutulmuyor, prototipteki grup dosyasında (`ustSeri` / `bolumler`) duruyor. Aşağıdaki sabit o dosyadaki tek kaydın karşılığıdır;
 * ilişki kolonu Katalog'un ayrı işidir (OPS-802). Kolon gelince bu sabit silinir ve okuma kolondan yapılır.
 */

export interface KasaIliskisi {
  id: string
  /** Kasa serisinin `katalog_aile.kod` değeri. */
  seriKodu: string
  /** Bölüm adı (prototip `bolum.ad`). */
  baslik: { tr: string; en: string }
}

/** GEÇİCİ eşleme (yukarıya bakın): üst serinin `katalog_aile.kod` değeri → bağlı bölümler. */
export const KASA_ILISKISI: Readonly<Record<string, readonly KasaIliskisi[]>> = {
  'vortice-vort-quadro-evo': [{ id: 'kasalar', seriKodu: 'avens-qe-b-kasa', baslik: { tr: 'Kasalar ve Valf Grupları', en: 'Housings and Valve Units' } }],
}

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
      const gorsel = fotoluKume.has(model.id) ? (await y.modelGorselleri(model.id)).find((g) => g.foto_turu === 'model' && g.yol.trim() !== '') : undefined
      urunler.push({
        slug: b.sku,
        ad: markasizAd(b.ad, markaAdi),
        ...(b.href === undefined ? {} : { href: b.href }),
        ...(gorsel === undefined ? {} : { foto: gorsel.yol.trim() }),
      })
    }
    const alt = dilAdi(kasa.ad_tr, kasa.ad_en, dil)
    if (urunler.length === 0 || alt === null) continue
    sonuc.push({ id: i.id, baslik: i.baslik[dil], alt, urunler })
  }
  return sonuc
}
