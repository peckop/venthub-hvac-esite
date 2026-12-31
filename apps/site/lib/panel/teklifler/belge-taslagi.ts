import { type BelgeToplami, satirTutar, toplam } from '@/lib/alan/belge'

import { gunEkle, gunFarki, tarihCoz, tarihGoster } from './belge-tarih'
import type { KurTablosu } from './musteri-okuma'
import { ikiOndalik, TASLAK_EN_COK_KALEM, TASLAK_PARALARI, TASLAK_SINIRLARI, type TaslakIstegi, type TaslakKalemi, type TeklifTuru } from './taslak-yazma'

/**
 * Panel › Teklifler › Yeni teklif belge ekranı: EKRAN DURUMU → hesap → yazma isteği (STS-169; şartname STS-130 TB-6, TB-7, EK-3). SAF ve çerezsiz.
 * Hesap kuralları YENİDEN YAZILMAZ: kuruş, satır tutarı ve belge toplamı `lib/alan/belge.ts`'tedir (EK-3 ile birebir, tek yuvarlama sonda). Yazma SINIRLARI da burada
 * ÜÇÜNCÜ KOPYA olarak yazılmaz: kalem sayısı, tür, para ve geçerlilik sınırları `taslak-yazma.ts`'ten gelir; bu dosya yalnız ekran girdisini (yazı) o çekirdeğin beklediği
 * sayılara çevirir ve çekirdeğin reddedeceği girdiyi RPC'den ÖNCE alan alan açıklar (kullanıcı neyi düzelteceğini görür).
 * Müşteri KAYITLI CARİDİR (serbest müşteri formu yok). İskonto sütunu görünür ve düzenlenir ama taslağa YALNIZ 0 yazılır: 0'dan büyük değer alan hatasıdır (kaydedilmeye çalışılmaz).
 */

export interface EkranKalemi {
  /** Ekran içi kimlik (tablo satırı); sunucuya GİTMEZ. */
  readonly id: string
  readonly urunId: string
  readonly kod: string
  readonly ad: string
  readonly stok: number | null
  readonly miktar: string
  readonly fiyat: string
  readonly isk: string
  readonly kdv: string
  /** Ürünün KDV hariç TRY liste fiyatı (para birimi değişince buradan yeniden çevrilir); yoksa `null` ("fiyat yok"). */
  readonly listeTL: number | null
}

export interface EkranBasligi {
  readonly cariId: string
  readonly yetkiliId: string
  readonly projeId: string
  readonly yerId: string
  readonly tur: TeklifTuru
  /** Geçerlilik tarihi, kullanıcının yazdığı biçimle (GG.AA.YYYY). */
  readonly gecerlilik: string
  readonly para: string
  readonly sorumluId: string
}

export type AlanHatasi = 'zorunlu' | 'gecersiz' | 'iskonto'
export interface EkranHatalari {
  readonly baslik: Readonly<Partial<Record<'cari' | 'gecerlilik' | 'para' | 'sorumlu', AlanHatasi>>>
  /** Kalem id → alan → hata. */
  readonly kalemler: Readonly<Record<string, Readonly<Partial<Record<'miktar' | 'fiyat' | 'kdv' | 'isk', AlanHatasi>>>>>
  /** Hiç kalem yok ya da en çok sayı aşıldı. */
  readonly kalemSayisi: 'bos' | 'cok' | null
}

export const VARSAYILAN_GECERLILIK_GUN = 30

export function bosBaslik(bugun: string, sorumluId: string): EkranBasligi {
  const bit = gunEkle(bugun, VARSAYILAN_GECERLILIK_GUN)
  return { cariId: '', yetkiliId: '', projeId: '', yerId: '', tur: 'satis', gecerlilik: bit === null ? '' : tarihGoster(bit), para: 'TRY', sorumluId }
}

/** "1234,5" ve "1234.5" kabul edilir; binlik ayraç, boşluk ve işaret yazısı reddedilir (belirsizlik yok). Boş yazı null. */
export function sayiOku(yazi: string): number | null {
  const t = yazi.trim().replace(',', '.')
  if (t === '' || !/^\d+(\.\d+)?$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Ekran kalemlerinin belge hesabı (kuruş): satır başına tutar ve belge toplamı. Geçersiz sayı 0 sayılır (hata ayrıca `ekranHatalari`nda). */
export function ekranHesabi(kalemler: readonly EkranKalemi[]): { readonly satirlar: Readonly<Record<string, number>>; readonly toplam: BelgeToplami } {
  const girdi = kalemler.map((k) => ({ id: k.id, fiyat: sayiOku(k.fiyat) ?? 0, miktar: sayiOku(k.miktar) ?? 0, kdv: sayiOku(k.kdv) ?? 0, isk: [sayiOku(k.isk) ?? 0] }))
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

const yuvarla2 = (n: number): number => Math.round(n * 100) / 100

/** Parayı TL'ye çeviren kur (TRY = 1); kuru olmayan para `null`. */
export function kurBul(para: string, kurlar: KurTablosu): number | null {
  if (para === 'TRY') return 1
  if (para === 'USD' || para === 'EUR') return kurlar[para]
  return null
}

/** TRY liste fiyatını belge parasına çevirir (2 ondalık); kur yoksa ya da fiyat yoksa `null`. */
export function listeFiyatiBelgeParasinda(listeTL: number | null, para: string, kurlar: KurTablosu): number | null {
  const kur = kurBul(para, kurlar)
  return listeTL === null || kur === null ? null : yuvarla2(listeTL / kur)
}

/** Fiyat yazısı (ondalık virgülsüz nokta biçimi; sayiOku ikisini de okur). */
export const fiyatYazisi = (n: number | null): string => (n === null ? '' : String(n))

/**
 * Belge parası değişince kalem fiyatları TL değeri korunarak yeni paraya çevrilir (elle yazılan fiyat da): yeni = eski × eskiKur / yeniKur (2 ondalık). Geçersiz/boş fiyat olduğu gibi kalır.
 * Kuru olmayan para için çağrılmaz (seçici yalnız kuru olan paraları sunar); yine de çağrılırsa kalemler değişmez.
 */
export function kalemleriParaylaCevir(kalemler: readonly EkranKalemi[], eskiPara: string, yeniPara: string, kurlar: KurTablosu): readonly EkranKalemi[] {
  const eski = kurBul(eskiPara, kurlar)
  const yeni = kurBul(yeniPara, kurlar)
  if (eski === null || yeni === null) return kalemler
  return kalemler.map((k) => {
    const f = sayiOku(k.fiyat)
    return f === null ? k : { ...k, fiyat: String(yuvarla2((f * eski) / yeni)) }
  })
}

export interface FiyatYenilemeSonucu {
  readonly kalemler: readonly EkranKalemi[]
  /** Fiyatı listeden yenilenen kalem sayısı. */
  readonly yenilenen: number
  /** Liste fiyatı (ya da belge parası için kur) bulunamadığı için MEVCUT fiyatı korunan kalem sayısı. */
  readonly fiyatsiz: number
}

/**
 * "Fiyatları listeden yenile": kalemler güncel TRY net liste fiyatıyla (ürün kimliği → fiyat; bulunamayan ürün haritada YOKTUR) BELGE PARASINA yeniden fiyatlanır, tek yuvarlama `listeFiyatiBelgeParasinda`dadır.
 * Liste fiyatı ya da belge parasının kuru yoksa kalem AYNEN kalır (elle yazılmış fiyat silinmez, 0 yazılmaz) ve `fiyatsiz`a sayılır. Miktar, KDV ve iskonto değişmez.
 * Aynı ürün birden çok satırdaysa her satır yenilenir.
 */
export function fiyatlariListedenYenile(kalemler: readonly EkranKalemi[], fiyatlar: Readonly<Record<string, number>>, para: string, kurlar: KurTablosu): FiyatYenilemeSonucu {
  let yenilenen = 0
  let fiyatsiz = 0
  const yeni = kalemler.map((k) => {
    const liste = fiyatlar[k.urunId] ?? null
    const belgeParasinda = listeFiyatiBelgeParasinda(liste, para, kurlar)
    if (liste === null || belgeParasinda === null) {
      fiyatsiz += 1
      return k
    }
    yenilenen += 1
    return { ...k, listeTL: liste, fiyat: fiyatYazisi(belgeParasinda) }
  })
  return { kalemler: yeni, yenilenen, fiyatsiz }
}

/** Geçerlilik yazısı → ISO tarih ya da null; ve teklif tarihinden (bugün) gün sayısı. */
export function gecerlilikGunu(yazi: string, bugun: string): { readonly iso: string | null; readonly gun: number | null } {
  const iso = tarihCoz(yazi)
  return { iso, gun: iso === null ? null : gunFarki(bugun, iso) }
}

export function ekranHatalari(b: EkranBasligi, kalemler: readonly EkranKalemi[], bugun: string): EkranHatalari {
  const baslik: { cari?: AlanHatasi; gecerlilik?: AlanHatasi; para?: AlanHatasi; sorumlu?: AlanHatasi } = {}
  if (b.cariId === '') baslik.cari = 'zorunlu'
  if (b.gecerlilik.trim() === '') baslik.gecerlilik = 'zorunlu'
  else {
    const { gun } = gecerlilikGunu(b.gecerlilik, bugun)
    if (gun === null || gun < TASLAK_SINIRLARI.gecerlilikEnAz || gun > TASLAK_SINIRLARI.gecerlilikEnCok) baslik.gecerlilik = 'gecersiz'
  }
  if (!(TASLAK_PARALARI as readonly string[]).includes(b.para)) baslik.para = 'gecersiz'
  if (b.sorumluId === '') baslik.sorumlu = 'zorunlu'
  const kalem: Record<string, { miktar?: AlanHatasi; fiyat?: AlanHatasi; kdv?: AlanHatasi; isk?: AlanHatasi }> = {}
  for (const k of kalemler) {
    const h: { miktar?: AlanHatasi; fiyat?: AlanHatasi; kdv?: AlanHatasi; isk?: AlanHatasi } = {}
    const miktar = sayiOku(k.miktar)
    if (k.miktar.trim() === '') h.miktar = 'zorunlu'
    else if (miktar === null || !Number.isInteger(miktar) || miktar < 1 || miktar > TASLAK_SINIRLARI.adetEnCok) h.miktar = 'gecersiz'
    const fiyat = sayiOku(k.fiyat)
    if (k.fiyat.trim() === '') h.fiyat = 'zorunlu'
    else if (fiyat === null || fiyat > TASLAK_SINIRLARI.fiyatEnCok || !ikiOndalik(fiyat)) h.fiyat = 'gecersiz'
    const kdv = sayiOku(k.kdv)
    if (k.kdv.trim() === '') h.kdv = 'zorunlu'
    else if (kdv === null || kdv > TASLAK_SINIRLARI.kdvEnCok || !ikiOndalik(kdv)) h.kdv = 'gecersiz'
    const isk = sayiOku(k.isk)
    if (k.isk.trim() !== '' && (isk === null || isk > 100)) h.isk = 'gecersiz'
    else if (isk !== null && isk > 0) h.isk = 'iskonto'
    if (h.miktar !== undefined || h.fiyat !== undefined || h.kdv !== undefined || h.isk !== undefined) kalem[k.id] = h
  }
  return { baslik, kalemler: kalem, kalemSayisi: kalemler.length === 0 ? 'bos' : kalemler.length > TASLAK_EN_COK_KALEM ? 'cok' : null }
}

export function hataVar(h: EkranHatalari): boolean {
  return Object.keys(h.baslik).length > 0 || Object.keys(h.kalemler).length > 0 || h.kalemSayisi !== null
}

/** Hatasız ekran durumunu yazma çekirdeğinin isteğine çevirir; hata varsa null (RPC'ye GİTMEZ). Son söz yine `taslakIsteginiDogrula`dadır. */
export function taslakIstegi(b: EkranBasligi, kalemler: readonly EkranKalemi[], bugun: string): TaslakIstegi | null {
  if (hataVar(ekranHatalari(b, kalemler, bugun))) return null
  const { gun } = gecerlilikGunu(b.gecerlilik, bugun)
  if (gun === null) return null
  const k: TaslakKalemi[] = []
  for (const x of kalemler) {
    const miktar = sayiOku(x.miktar)
    const fiyat = sayiOku(x.fiyat)
    const kdv = sayiOku(x.kdv)
    if (miktar === null || fiyat === null || kdv === null) return null
    k.push({ product_id: x.urunId, qty: miktar, unit_price: fiyat, tax_rate: kdv })
  }
  return {
    cari_id: b.cariId,
    ...(b.yetkiliId === '' ? {} : { yetkili_id: b.yetkiliId }),
    ...(b.projeId === '' ? {} : { proje_id: b.projeId }),
    ...(b.yerId === '' ? {} : { yer_id: b.yerId }),
    teklif_turu: b.tur,
    gecerlilik_gun: gun,
    currency: b.para,
    sorumlu_id: b.sorumluId,
    kalemler: k,
  }
}
