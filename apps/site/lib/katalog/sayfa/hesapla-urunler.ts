import type { Dil } from '@/lib/dil'
import type { KatalogAile, KatalogMarka, KatalogModel, KatalogModelGorsel } from '@/lib/services/katalog/tipler'
import { urunKarti } from './anasayfa'

/**
 * Hesapla sayfası (URN-206, HS-145): hava perdesi ve jet fan öneri kartlarının model adı, fotoğrafı ve model sayfası adresi, SKU'ya göre.
 * Ana sayfa kartıyla AYNI kurucu (`urunKarti`): ad (marka ön eki ve harf düzeni), fotoğraf (modelin ilk fotoğrafı, yoksa seri fotoğrafı,
 * yoksa serinin kapağı) ve adres (rota tablosundan) tek yerde yaşar. Yeni sorgu yok: SKU başına `modelYukle`, bulunan model başına
 * `modelGorselleriYukle`, bir kez de yayındaki seriler ve marka listesi; hepsi önbellekli yükleyicilerdir (URN-193) ve ana sayfa
 * ya da ürün sayfalarıyla paylaşılır. Fiyat okunmaz (bu sayfa fiyat yüzeyi değildir). Hata YUTULMAZ: ISR yenilemesi düşerse son iyi
 * sayfa korunur; bilinmeyen SKU sonuçta yoktur ve gövde SKU'yu ad olarak yazar (HS-106).
 */

export interface HesaplaUrunBilgisi {
  ad: string
  foto?: string
  href?: string
}

export interface HesaplaYukleyicileri {
  model(sku: string): Promise<KatalogModel | null>
  modelGorselleri(modelId: string): Promise<readonly KatalogModelGorsel[]>
  yayindakiSeriler(): Promise<readonly KatalogAile[]>
  markaListesi(): Promise<readonly KatalogMarka[]>
}

export async function hesaplaUrunleri(dil: Dil, skular: readonly string[], y: HesaplaYukleyicileri): Promise<Record<string, HesaplaUrunBilgisi>> {
  const tekil = [...new Set(skular)]
  if (tekil.length === 0) return {}
  const [modeller, aileler, markalar] = await Promise.all([Promise.all(tekil.map((sku) => y.model(sku))), y.yayindakiSeriler(), y.markaListesi()])
  const aileBul = new Map(aileler.map((a) => [a.id, a] as const))
  const markaAdi = new Map(markalar.map((m) => [m.id, m.ad.trim()] as const))
  const bulunan = modeller.flatMap((m) => {
    if (m === null) return []
    const aile = aileBul.get(m.aile_id)
    return aile === undefined ? [] : [{ model: m, aile }]
  })
  const galeriler = await Promise.all(bulunan.map(({ model }) => y.modelGorselleri(model.id)))
  const sonuc: Record<string, HesaplaUrunBilgisi> = {}
  bulunan.forEach(({ model, aile }, i) => {
    const marka = aile.marka_id === null ? undefined : markaAdi.get(aile.marka_id)
    const temel = { dil, gorseller: galeriler[i] ?? [] }
    const kart = urunKarti({ aile, model }, marka === undefined || marka === '' ? temel : { ...temel, markaAdi: marka })
    const foto = kart.urun.gorseller?.[0]
    const bilgi: HesaplaUrunBilgisi = { ad: kart.urun.adlar[dil] ?? model.sku }
    if (foto !== undefined) bilgi.foto = foto
    if (kart.href !== undefined) bilgi.href = kart.href
    sonuc[model.sku] = bilgi
  })
  return sonuc
}
