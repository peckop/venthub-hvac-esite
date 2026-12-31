import { type BelgeToplami, satirTutar, toplam } from '@/lib/alan/belge'

import { ikiOndalik, TASLAK_EN_COK_KALEM, TASLAK_EPOSTA, TASLAK_SINIRLARI, type TaslakIstegi, type TaslakKalemi } from './taslak-yazma'

/**
 * Panel › Teklifler › Yeni teklif belge ekranı: EKRAN DURUMU → hesap → yazma isteği (STS-169; şartname STS-130 TB-6, TB-7, EK-3). SAF ve çerezsiz.
 * Hesap kuralları YENİDEN YAZILMAZ: kuruş, satır tutarı ve belge toplamı `lib/alan/belge.ts`'tedir (EK-3 ile birebir, tek yuvarlama sonda). Yazma SINIRLARI da burada
 * ÜÇÜNCÜ KOPYA olarak yazılmaz: kalem sayısı ve alan sınırları `taslak-yazma.ts`'ten gelir; bu dosya yalnız ekran girdisini (yazı) o çekirdeğin beklediği sayılara çevirir ve
 * çekirdeğin reddedeceği girdiyi RPC'den ÖNCE alan alan açıklar (kullanıcı neyi düzelteceğini görür). Taslakta iskonto yoktur: işlev 0'dan büyük iskontoyu reddeder.
 */

export interface EkranKalemi {
  /** Ekran içi kimlik (tablo satırı); sunucuya GİTMEZ. */
  readonly id: string
  readonly urunId: string
  readonly kod: string
  readonly ad: string
  readonly miktar: string
  readonly fiyat: string
  readonly kdv: string
}

export interface EkranMusterisi {
  readonly ad: string
  readonly eposta: string
  readonly telefon: string
  readonly para: string
}

export type AlanHatasi = 'zorunlu' | 'gecersiz'
export interface EkranHatalari {
  readonly musteri: Readonly<Partial<Record<'ad' | 'eposta' | 'telefon' | 'para', AlanHatasi>>>
  /** Kalem id → alan → hata. */
  readonly kalemler: Readonly<Record<string, Readonly<Partial<Record<'miktar' | 'fiyat' | 'kdv', AlanHatasi>>>>>
  /** Hiç kalem yok ya da en çok sayı aşıldı. */
  readonly kalemSayisi: 'bos' | 'cok' | null
}

export const BOS_MUSTERI: EkranMusterisi = { ad: '', eposta: '', telefon: '', para: 'TRY' }

/** "1234,5" ve "1234.5" kabul edilir; binlik ayraç, boşluk ve işaret yazısı reddedilir (belirsizlik yok). Boş yazı null. */
export function sayiOku(yazi: string): number | null {
  const t = yazi.trim().replace(',', '.')
  if (t === '' || !/^\d+(\.\d+)?$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}


/** Ekran kalemlerinin belge hesabı (kuruş): satır başına tutar ve belge toplamı. Geçersiz sayı 0 sayılır (hata ayrıca `ekranHatalari`nda). */
export function ekranHesabi(kalemler: readonly EkranKalemi[]): { readonly satirlar: Readonly<Record<string, number>>; readonly toplam: BelgeToplami } {
  const girdi = kalemler.map((k) => ({ id: k.id, fiyat: sayiOku(k.fiyat) ?? 0, miktar: sayiOku(k.miktar) ?? 0, kdv: sayiOku(k.kdv) ?? 0 }))
  const satirlar: Record<string, number> = {}
  for (const g of girdi) satirlar[g.id] = satirTutar(g).net
  return { satirlar, toplam: toplam({ satirlar: girdi }) }
}

/** Para biçimi (kuruş → "1.234,50 ₺"). Bilinmeyen para kodunda düz sayı + kod. */
export function paraBicimle(kurus: number, para: string, yerel = 'tr-TR'): string {
  try {
    return new Intl.NumberFormat(yerel, { style: 'currency', currency: para }).format(kurus / 100)
  } catch {
    return `${new Intl.NumberFormat(yerel, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(kurus / 100)} ${para}`
  }
}

export function ekranHatalari(m: EkranMusterisi, kalemler: readonly EkranKalemi[]): EkranHatalari {
  const musteri: { ad?: AlanHatasi; eposta?: AlanHatasi; telefon?: AlanHatasi; para?: AlanHatasi } = {}
  if (m.ad.trim() === '') musteri.ad = 'zorunlu'
  else if (m.ad.trim().length > TASLAK_SINIRLARI.adEnCok) musteri.ad = 'gecersiz'
  if (m.eposta.trim() === '') musteri.eposta = 'zorunlu'
  else if (m.eposta.trim().length > TASLAK_SINIRLARI.epostaEnCok || !TASLAK_EPOSTA.test(m.eposta.trim())) musteri.eposta = 'gecersiz'
  if (m.telefon.trim() === '') musteri.telefon = 'zorunlu'
  else if (m.telefon.trim().length > TASLAK_SINIRLARI.telefonEnCok) musteri.telefon = 'gecersiz'
  if (!/^[A-Z]{3}$/.test(m.para)) musteri.para = 'gecersiz'
  const kalem: Record<string, { miktar?: AlanHatasi; fiyat?: AlanHatasi; kdv?: AlanHatasi }> = {}
  for (const k of kalemler) {
    const h: { miktar?: AlanHatasi; fiyat?: AlanHatasi; kdv?: AlanHatasi } = {}
    const miktar = sayiOku(k.miktar)
    if (k.miktar.trim() === '') h.miktar = 'zorunlu'
    else if (miktar === null || !Number.isInteger(miktar) || miktar < 1 || miktar > TASLAK_SINIRLARI.adetEnCok) h.miktar = 'gecersiz'
    const fiyat = sayiOku(k.fiyat)
    if (k.fiyat.trim() === '') h.fiyat = 'zorunlu'
    else if (fiyat === null || fiyat > TASLAK_SINIRLARI.fiyatEnCok || !ikiOndalik(fiyat)) h.fiyat = 'gecersiz'
    const kdv = sayiOku(k.kdv)
    if (k.kdv.trim() === '') h.kdv = 'zorunlu'
    else if (kdv === null || kdv > TASLAK_SINIRLARI.kdvEnCok || !ikiOndalik(kdv)) h.kdv = 'gecersiz'
    if (h.miktar !== undefined || h.fiyat !== undefined || h.kdv !== undefined) kalem[k.id] = h
  }
  return { musteri, kalemler: kalem, kalemSayisi: kalemler.length === 0 ? 'bos' : kalemler.length > TASLAK_EN_COK_KALEM ? 'cok' : null }
}

export function hataVar(h: EkranHatalari): boolean {
  return Object.keys(h.musteri).length > 0 || Object.keys(h.kalemler).length > 0 || h.kalemSayisi !== null
}

/** Hatasız ekran durumunu yazma çekirdeğinin isteğine çevirir; hata varsa null (RPC'ye GİTMEZ). Son söz yine `taslakIsteginiDogrula`dadır. */
export function taslakIstegi(m: EkranMusterisi, kalemler: readonly EkranKalemi[]): TaslakIstegi | null {
  if (hataVar(ekranHatalari(m, kalemler))) return null
  const k: TaslakKalemi[] = []
  for (const x of kalemler) {
    const miktar = sayiOku(x.miktar)
    const fiyat = sayiOku(x.fiyat)
    const kdv = sayiOku(x.kdv)
    if (miktar === null || fiyat === null || kdv === null) return null
    k.push({ product_id: x.urunId, qty: miktar, unit_price: fiyat, tax_rate: kdv })
  }
  return { contact_name: m.ad.trim(), contact_email: m.eposta.trim(), contact_phone: m.telefon.trim(), currency: m.para, kalemler: k }
}
