import { type BelgeToplami, satirTutar, toplam } from '@/lib/alan/belge'

import { gunEkle, gunFarki, tarihCoz, tarihGoster } from './belge-tarih'
import type { KurTablosu } from './musteri-okuma'
import type { TaslakGuncelleGirdisi } from './taslak-guncelle'
import type { AcilanTaslak } from './taslak-oku'
import { denetimKarakteriVar, GRUP_ETIKETI_EN_COK, ikiOndalik, metinTemizMi, TASLAK_EN_COK_KALEM, TASLAK_PARALARI, TASLAK_SINIRLARI, type TaslakIstegi, type TaslakKalemi, tarihMi, type TeklifTuru } from './taslak-yazma'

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
  /** Kalem teslim tarihi, ISO ('' = belirtilmedi). Tabloya yazılırken yarım kalan yazı `teslimYaz`da durur. */
  readonly teslim: string
  /** Tarih kutusuna yazılmış ama henüz GG.AA.YYYY olmamış yazı; `null` = yarım yazı yok. Doluyken kalem hatalıdır (kaydedilmez). */
  readonly teslimYaz: string | null
  /** Bölüm etiketi (`group_label`, en çok 100 karakter; '' = bölümsüz). */
  readonly bolum: string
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
  /** Belge teslim tarihi, kullanıcının yazdığı biçimle (GG.AA.YYYY); '' = belirtilmedi (STS-174). */
  readonly teslim: string
  /** Resimleri gizle: `true` gizle, `false` göster, `null` firma varsayılanı (STS-174). */
  readonly resimleriGizle: boolean | null
}

export type AlanHatasi = 'zorunlu' | 'gecersiz' | 'iskonto'
export interface EkranHatalari {
  readonly baslik: Readonly<Partial<Record<'cari' | 'gecerlilik' | 'para' | 'sorumlu' | 'teslim', AlanHatasi>>>
  /** Kalem id → alan → hata. */
  readonly kalemler: Readonly<Record<string, Readonly<Partial<Record<'miktar' | 'fiyat' | 'kdv' | 'isk' | 'teslim' | 'bolum', AlanHatasi>>>>>
  /** Hiç kalem yok ya da en çok sayı aşıldı. */
  readonly kalemSayisi: 'bos' | 'cok' | null
}

export const VARSAYILAN_GECERLILIK_GUN = 30

export function bosBaslik(bugun: string, sorumluId: string): EkranBasligi {
  const bit = gunEkle(bugun, VARSAYILAN_GECERLILIK_GUN)
  return { cariId: '', yetkiliId: '', projeId: '', yerId: '', tur: 'satis', gecerlilik: bit === null ? '' : tarihGoster(bit), para: 'TRY', sorumluId, teslim: '', resimleriGizle: null }
}

/** Teslim tarihi yazısı → ISO ('' = belirtilmedi); yazı GG.AA.YYYY değilse ya da tarih 2000-01-01'den önceyse `'gecersiz'` (işlevdeki kısıtla aynı). */
export function teslimTarihiCoz(yazi: string): string | 'gecersiz' {
  if (yazi.trim() === '') return ''
  const iso = tarihCoz(yazi)
  return iso === null || !tarihMi(iso) ? 'gecersiz' : iso
}

/** Bölüm etiketi işlevin kuralına uyar mı (boş serbest; ≤100 karakter, denetim karakteri ve yalnız yarım vekil yok). */
export const bolumGecerliMi = (e: string): boolean => e.length <= GRUP_ETIKETI_EN_COK && !denetimKarakteriVar(e) && metinTemizMi(e)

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

/** Geçerlilik yazısı → ISO tarih ya da null; ve teklif tarihinden (bugün) gün sayısı. */
export function gecerlilikGunu(yazi: string, bugun: string): { readonly iso: string | null; readonly gun: number | null } {
  const iso = tarihCoz(yazi)
  return { iso, gun: iso === null ? null : gunFarki(bugun, iso) }
}

export function ekranHatalari(b: EkranBasligi, kalemler: readonly EkranKalemi[], bugun: string): EkranHatalari {
  const baslik: { cari?: AlanHatasi; gecerlilik?: AlanHatasi; para?: AlanHatasi; sorumlu?: AlanHatasi; teslim?: AlanHatasi } = {}
  if (teslimTarihiCoz(b.teslim) === 'gecersiz') baslik.teslim = 'gecersiz'
  if (b.cariId === '') baslik.cari = 'zorunlu'
  if (b.gecerlilik.trim() === '') baslik.gecerlilik = 'zorunlu'
  else {
    const { gun } = gecerlilikGunu(b.gecerlilik, bugun)
    if (gun === null || gun < TASLAK_SINIRLARI.gecerlilikEnAz || gun > TASLAK_SINIRLARI.gecerlilikEnCok) baslik.gecerlilik = 'gecersiz'
  }
  if (!(TASLAK_PARALARI as readonly string[]).includes(b.para)) baslik.para = 'gecersiz'
  if (b.sorumluId === '') baslik.sorumlu = 'zorunlu'
  const kalem: Record<string, { miktar?: AlanHatasi; fiyat?: AlanHatasi; kdv?: AlanHatasi; isk?: AlanHatasi; teslim?: AlanHatasi; bolum?: AlanHatasi }> = {}
  for (const k of kalemler) {
    const h: { miktar?: AlanHatasi; fiyat?: AlanHatasi; kdv?: AlanHatasi; isk?: AlanHatasi; teslim?: AlanHatasi; bolum?: AlanHatasi } = {}
    // Yarım kalan teslim yazısı ya da geçersiz tarih: kalem hatalıdır (sessizce atılmaz). Bölüm etiketi işlev kuralına uymalıdır.
    if (k.teslimYaz !== null || (k.teslim !== '' && !tarihMi(k.teslim))) h.teslim = 'gecersiz'
    if (!bolumGecerliMi(k.bolum.trim())) h.bolum = 'gecersiz'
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
    if (h.miktar !== undefined || h.fiyat !== undefined || h.kdv !== undefined || h.isk !== undefined || h.teslim !== undefined || h.bolum !== undefined) kalem[k.id] = h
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
    k.push({ product_id: x.urunId, qty: miktar, unit_price: fiyat, tax_rate: kdv, ...(x.teslim === '' ? {} : { teslim_tarihi: x.teslim }), ...(x.bolum.trim() === '' ? {} : { group_label: x.bolum.trim() }) })
  }
  const teslim = teslimTarihiCoz(b.teslim)
  if (teslim === 'gecersiz') return null
  return {
    cari_id: b.cariId,
    ...(b.yetkiliId === '' ? {} : { yetkili_id: b.yetkiliId }),
    ...(b.projeId === '' ? {} : { proje_id: b.projeId }),
    ...(b.yerId === '' ? {} : { yer_id: b.yerId }),
    teklif_turu: b.tur,
    gecerlilik_gun: gun,
    currency: b.para,
    sorumlu_id: b.sorumluId,
    ...(teslim === '' ? {} : { teslim_tarihi: teslim }),
    ...(b.resimleriGizle === null ? {} : { resimleri_gizle: b.resimleriGizle }),
    kalemler: k,
  }
}

/**
 * Kayıtlı taslağın GÜNCELLEME girdisi (STS-177): aynı ekran doğrulaması (`taslakIstegi`), sonra güncelleme çekirdeğinin açık başlık listesi.
 * `cari_id` ve `sorumlu_id` GİTMEZ (kayıttan sonra değişmez). Boş yetkili/proje/yer `null` gider (temizle); kalemler TAM listedir. `surum` METİN olarak aynen geçer (ayrıştırılmaz).
 */
export function taslakGuncelleGirdisi(teklifId: string, surum: string, b: EkranBasligi, kalemler: readonly EkranKalemi[], bugun: string): TaslakGuncelleGirdisi | null {
  const istek = taslakIstegi(b, kalemler, bugun)
  if (istek === null) return null
  return {
    teklif_id: teklifId,
    beklenen_surum: surum,
    baslik: {
      currency: istek.currency,
      yetkili_id: istek.yetkili_id ?? null,
      proje_id: istek.proje_id ?? null,
      yer_id: istek.yer_id ?? null,
      teklif_turu: istek.teklif_turu,
      gecerlilik_gun: istek.gecerlilik_gun,
      // Güncellemede null = temizle (boş teslim tarihi ve firma varsayılanına dönen resim seçimi de yazılır; yoksa eski değer kalırdı).
      teslim_tarihi: istek.teslim_tarihi ?? null,
      resimleri_gizle: istek.resimleri_gizle ?? null,
    },
    // Kalemler TAM listedir: boş teslim tarihi ve bölüm etiketi hiç yollanmaz (yerinde yazımda yokluk = boş).
    kalemler: istek.kalemler.map((x) => ({ product_id: x.product_id, qty: x.qty, unit_price: x.unit_price, tax_rate: x.tax_rate, ...(x.teslim_tarihi == null ? {} : { teslim_tarihi: x.teslim_tarihi }), ...(x.group_label == null ? {} : { group_label: x.group_label }) })),
  }
}

/**
 * Kimlikle yeniden açılan kayıtlı taslağı (`taslak-oku.ts`) ekran durumuna çevirir (STS-178). Sayılar ekranın yazı biçimine döner (fiyat nokta biçimi); geçerlilik bitişi GG.AA.YYYY yazılır
 * (bitiş okunamadıysa boş: ekran zorunlu alan hatası gösterir, uydurma tarih yazılmaz). Yetkili/proje/yer boşsa '' (ekranın boş seçimi). Kalem ekran kimlikleri `k1..kn`.
 */
export function acilanTaslaktanEkran(t: AcilanTaslak): { readonly baslik: EkranBasligi; readonly kalemler: readonly EkranKalemi[] } {
  return {
    baslik: { cariId: t.cariId, yetkiliId: t.yetkiliId ?? '', projeId: t.projeId ?? '', yerId: t.yerId ?? '', tur: t.tur, gecerlilik: t.gecerlilikIso === null ? '' : tarihGoster(t.gecerlilikIso), para: t.para, sorumluId: t.sorumluId, teslim: t.teslimIso === null ? '' : tarihGoster(t.teslimIso), resimleriGizle: t.resimleriGizle },
    kalemler: t.kalemler.map((k, i) => ({ id: `k${i + 1}`, urunId: k.urunId, kod: k.kod, ad: k.ad, stok: k.stok, miktar: String(k.miktar), fiyat: fiyatYazisi(k.fiyat), isk: String(k.iskonto), kdv: String(k.kdv), listeTL: k.listeTL, teslim: k.teslimIso ?? '', teslimYaz: null, bolum: k.bolum })),
  }
}
