/**
 * İade ve servis ekranının saf yardımcıları (TSR-199, HT-25, HT-26; TSR-255 ALT-409): form seçenek listeleri, özet sayıları ve kayıt
 * satırı görünümü. Durum eşlemesi (adım, grup, metin anahtarı) ve talep numarası `lib/hesap/iade-ortak.ts`'tedir (tek yer); burada
 * yalnız ekranın gördüğü biçime çevrilir. Sözlüğe, Next'e ve Supabase'e bağlı değildir.
 */
import type { HesapIade } from '@/lib/hesap/iade'
import { iadeAciklamasiniCoz, iadeAdimi, iadeDurumAnahtari, IADE_NEDEN_KODLARI, iadeGrubu, iadeTalepNo, type IadeAdimi, type IadeGrubu, type IadeNedenKodu } from '@/lib/hesap/iade-ortak'
import type { HesapSiparisi } from '@/lib/hesap/siparis'
import type { HesapAnahtari } from './metin'

const NEDEN_ANAHTARLARI: Record<IadeNedenKodu, HesapAnahtari> = {
  hasarli: 'isv.n-hasarli',
  'yanlis-urun': 'isv.n-yanlis',
  'eksik-parca': 'isv.n-eksik',
  arizali: 'isv.n-arizali',
  vazgectim: 'isv.n-vazgectim',
  diger: 'isv.n-diger',
}

/** İade nedenleri (HT-25: altı seçenek, sabit kodlar; DB'de CHECK yok, kod serbest metin kolonuna yazılır). */
export const IADE_NEDENLERI = IADE_NEDEN_KODLARI.map((deger) => ({ deger, anahtar: NEDEN_ANAHTARLARI[deger] }))

/** Kayıtlı `reason` bir neden koduysa sözlük anahtarı; eski kayıtlarda serbest metin olabilir (o zaman `null`, ekran metni olduğu gibi gösterir). */
export function nedenAnahtari(reason: string): HesapAnahtari | null {
  return (IADE_NEDEN_KODLARI as readonly string[]).includes(reason) ? NEDEN_ANAHTARLARI[reason as IadeNedenKodu] : null
}

/** Servis için uygun zaman (HT-26: dört seçenek). */
export const SERVIS_ZAMANLARI = [
  { deger: 'hafta-ici-sabah', anahtar: 'isv.z-sabah' },
  { deger: 'hafta-ici-ogle', anahtar: 'isv.z-ogle' },
  { deger: 'cumartesi', anahtar: 'isv.z-cumartesi' },
  { deger: 'farketmez', anahtar: 'isv.z-farketmez' },
] as const

/** Fotoğraf sayısı üst sınırı (HT-25, HT-26: en çok 6). Dosyalar bugün yüklenmez, yalnız seçilir (IS-16: A). */
export const EN_COK_FOTO = 6

/**
 * İade ve servis özet sayıları (IS-4, IM-7). İade sayıları kullanıcının iade kayıtlarından gelir. `acikServis` servis kaydı kaynağı olmadığı için
 * `null`dur ve ekran "0" değil "–" yazar (kaynaksız sayı 0 olarak yalan söylemez). Toplam talep şimdilik yalnız iadeyi sayar (karar E0). Kaynak
 * okunamadıysa özetin kendisi `null` olur ("–" ve "yeniden deneyin": okunamadı ile kayıt yok ayrı iletilerdir).
 */
export interface IadeOzeti {
  /** Açık servis talebi: servis kaydı kaynağı yok → `null` ("–"). */
  acikServis: number | null
  /** Bekleyen iade: Açık gruptaki iade sayısı (bilinmeyen durum dahil, "kalanı Açık"). */
  bekleyenIade: number
  /** İade kayıtlarının tümü. */
  iade: number
  /** Toplam talep (şimdilik yalnız iade). */
  toplam: number
}

/** İade satırlarından özet. */
export function iadeOzeti(iadeler: readonly { status: string }[]): IadeOzeti {
  const bekleyenIade = iadeler.filter((i) => iadeGrubu(i.status) === 'acik').length
  return { acikServis: null, bekleyenIade, iade: iadeler.length, toplam: iadeler.length }
}

/** Sipariş seçicinin gördüğü sipariş: tarayıcıya yalnız bunlar gider (adres, tutar, kargo, ödeme alanları gitmez). */
export interface IadeSiparisi {
  id: string
  /** Sipariş numarası; yoksa `null` (seçenekte yalnız tarih görünür). */
  no: string | null
  /** ISO tarih (görünüm `siparisTarihi`). */
  tarih: string
  kalemler: readonly { id: string; ad: string; adet: number }[]
}

/** Sipariş servisi sonucundan seçici görünümü. Kalemi olmayan sipariş listede kalır (kayıt satırı numarasını çözer) ama form onu seçenek yapmaz (`iadeSecilebilirSiparisler`). */
export function iadeSiparisleri(siparisler: readonly HesapSiparisi[]): IadeSiparisi[] {
  return siparisler.map((s) => ({
    id: s.id,
    no: s.order_number,
    tarih: s.created_at,
    kalemler: s.kalemler.map((k) => ({ id: k.id, ad: k.product_name, adet: k.quantity })),
  }))
}

/** İade formunun sipariş seçenekleri: ürünü seçilebilen (kalemi olan) siparişler. */
export function iadeSecilebilirSiparisler(siparisler: readonly IadeSiparisi[]): IadeSiparisi[] {
  return siparisler.filter((s) => s.kalemler.length > 0)
}

/** Tabloda ve panelde çizilen iade kaydı (IS-6..IS-9). */
export interface IadeSatiri {
  id: string
  /** Gösterim numarası (`TL2026ABCDEF`); sorgu anahtarı değildir, anahtar `id`dir. */
  no: string
  urun: string | null
  miktar: number | null
  /** Kullanıcının açıklaması (ürün satırı çıkarılmış). */
  not: string | null
  siparisNo: string | null
  /** Neden: kodsa sözlük anahtarı, serbest metinse metnin kendisi. */
  nedenAnahtari: HesapAnahtari | null
  nedenMetni: string
  tarih: string
  adim: IadeAdimi | null
  grup: IadeGrubu
  durumAnahtari: string | null
  /** Ürün fotoğrafının adresi; kaynak (iade kaydında fotoğraf kolonu) bağlanana dek `iadeSatiri` vermez ve ekran kutu ÇİZMEZ. */
  foto?: string | null
}

export function iadeSatiri(iade: HesapIade, siparisler: readonly IadeSiparisi[]): IadeSatiri {
  const aciklama = iadeAciklamasiniCoz(iade.description)
  return {
    id: iade.id,
    no: iadeTalepNo(iade.id, iade.created_at),
    urun: aciklama.urun,
    miktar: aciklama.miktar,
    not: aciklama.not,
    siparisNo: siparisler.find((s) => s.id === iade.order_id)?.no ?? null,
    nedenAnahtari: nedenAnahtari(iade.reason),
    nedenMetni: iade.reason,
    tarih: iade.created_at,
    adim: iadeAdimi(iade.status),
    grup: iadeGrubu(iade.status),
    durumAnahtari: iadeDurumAnahtari(iade.status),
  }
}
