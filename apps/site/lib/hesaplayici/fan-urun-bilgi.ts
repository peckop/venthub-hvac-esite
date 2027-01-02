import type { Dil } from '@/lib/dil'
import { urunKarti } from '@/lib/katalog/sayfa/anasayfa'
import type { HesaplaYukleyicileri } from '@/lib/katalog/sayfa/hesapla-urunler'
import type { SecSatir, SecYaniti } from './hesapla-sec'

/**
 * Fan öneri satırlarının ürün bilgisi (TSR-311, şartname HS2-113; OPS incelemesi): seçimden SONRA yalnız dönen satırların SKU'ları (en çok 25 seri
 * satırı, `SATIR_AZAMI`) için marka, seri adı, ilk fotoğraf ve model sayfası adresi okunur. Ana sayfa kartıyla AYNI kurucu (`urunKarti`) ve perde/jet
 * kartlarıyla aynı önbellekli yükleyiciler (`HESAPLA_YUKLEYICILERI`): yeni sorgu türü yok, 1.238 modelin tamamı için okuma yok.
 * Not (Ürün'e): `hesaplaUrunleri` yalnız ad, foto ve adres döndürür; marka ve seri adı oradan gelmediği için aynı kurucu burada ayrıca çağrılır.
 * `hesaplaUrunleri` bu iki alanı da dönerse bu dosyadaki okuma ona devredilip silinebilir.
 */
export interface FanUrunBilgisi {
  marka?: string
  seri?: string
  gorsel?: string
  href?: string
}

export type FanUrunOkuyucu = (dil: Dil, skular: readonly string[]) => Promise<Record<string, FanUrunBilgisi>>

export interface UrunKartBilgisi extends FanUrunBilgisi {
  /** Ürün adı (marka ön ekli, dile göre); yoksa SKU */
  ad: string
}

/** Perde ve jet kartları (ad, foto, adres, marka, seri) ve fan satırları aynı okumayı kullanır. */
export async function urunKartBilgileri(dil: Dil, skular: readonly string[], y: HesaplaYukleyicileri): Promise<Record<string, UrunKartBilgisi>> {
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
  const sonuc: Record<string, UrunKartBilgisi> = {}
  bulunan.forEach(({ model, aile }, i) => {
    const marka = aile.marka_id === null ? undefined : markaAdi.get(aile.marka_id)
    const temel = { dil, gorseller: galeriler[i] ?? [] }
    const kart = urunKarti({ aile, model }, marka === undefined || marka === '' ? temel : { ...temel, markaAdi: marka })
    const bilgi: UrunKartBilgisi = { ad: kart.urun.adlar[dil] ?? model.sku }
    if (kart.urun.marka) bilgi.marka = kart.urun.marka
    if (kart.urun.seri) bilgi.seri = kart.urun.seri
    const foto = kart.urun.gorseller?.[0]
    if (foto !== undefined) bilgi.gorsel = foto
    if (kart.href !== undefined) bilgi.href = kart.href
    sonuc[model.sku] = bilgi
  })
  return sonuc
}

/** Fan satırı için dört alan (marka, seri, gorsel, href); `ad` satırın kendi model adıdır, ezilmez. */
export async function fanUrunBilgileri(dil: Dil, skular: readonly string[], y: HesaplaYukleyicileri): Promise<Record<string, FanUrunBilgisi>> {
  const tam = await urunKartBilgileri(dil, skular, y)
  const sonuc: Record<string, FanUrunBilgisi> = {}
  for (const [sku, b] of Object.entries(tam)) {
    const k: FanUrunBilgisi = {}
    if (b.marka !== undefined) k.marka = b.marka
    if (b.seri !== undefined) k.seri = b.seri
    if (b.gorsel !== undefined) k.gorsel = b.gorsel
    if (b.href !== undefined) k.href = b.href
    sonuc[sku] = k
  }
  return sonuc
}

/**
 * Yanıt satırlarını ürün bilgisiyle zenginleştirir; girdiyi değiştirmez. Okuma düşerse satırlar olduğu gibi döner ve `tamam` false olur (çağıran
 * yanıtı önbelleğe yazdırmaz ya da öneriyi istemciden ister); hata ayrıntısı `hataBildir` ile yalnız günlüğe gider. Katalogda bulunamayan SKU'nun satırı
 * eksik alanlı kalır (kart yine çizilir, fotoğraf ve bağlantı çizilmez).
 */
export async function satirlariZenginlestir(yanit: SecYaniti, dil: Dil, oku: FanUrunOkuyucu, hataBildir?: (hata: unknown) => void): Promise<{ yanit: SecYaniti; tamam: boolean }> {
  if (yanit.satirlar.length === 0) return { yanit, tamam: true }
  let bilgi: Record<string, FanUrunBilgisi>
  try {
    bilgi = await oku(dil, yanit.satirlar.map((s) => s.sku))
  } catch (hata) {
    hataBildir?.(hata)
    return { yanit, tamam: false }
  }
  const satirlar = yanit.satirlar.map((s): SecSatir => {
    const b = bilgi[s.sku]
    return b === undefined ? s : { ...s, ...b }
  })
  return { yanit: { ...yanit, satirlar }, tamam: true }
}
