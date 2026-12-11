/**
 * Belge alanı: saf işlevler (ADM-16 dilim 1): tür tablosu, numara biçimi, revizyon kodu, silinebilirlik, kuruş toplamı.
 *
 * Kaynak: prototip _kart/belge.js, ADM-16. Eşlik: `__eslik__/belge.json` (üretici `__eslik__/uret.mjs`, elle koşar);
 * davranış prototiple birebirdir, ayrışan nokta bilinçli olarak yoktur.
 * Kapsam dışı (başka kart): numara sayacı/sequence (veritabanı), belge durum makinesi, ekran kuralları, kaydetme.
 * Taşınmayan prototip kuralı: prototip bağlantı yokken (çevrimdışı) numara vermez, boş döner. Burada bağlantı girdisi
 * yoktur; çevrimdışında numara istememek çağıranın işidir (ADM-17).
 * UI metni yok: hata değil, değer döner.
 *
 * Tutar kuruş tamsayıyla hesaplanır. Girdi alanları form/JSON kökenli olabileceğinden sayı yerine metin de gelebilir
 * (`Sayisal`); prototipteki `Number(x || 0)` çevirisi aynen korunur (virgüllü ham metin NaN verir; ayrıştırma çağıranın işi).
 */

export type BelgeTuru =
  | 'teklif'
  | 'siparis'
  | 'irsaliye'
  | 'fatura'
  | 'iade_fatura'
  | 'gider_pusulasi'
  | 'alis'
  | 'satinalma'
  | 'mal_kabul'
  | 'servis'

export interface TurTanimi {
  /** Numara öneki. e-Belgede (irsaliye, fatura) tam 3 karakter seri olmalıdır. */
  readonly onek: string
  /** `{O}` önek, `{YYYY}` yıl, `{0000}` sıra (sıfır sayısı kadar hane). */
  readonly bicim: string
  readonly ilk: 'taslak'
  /** GİB belge no: 3 seri + 4 yıl + 9 sıra = 16 hane, ayırıcısız; biçim ve seri ayardan serbestçe değişmez. */
  readonly eBelge?: true
}

export const TUR: Readonly<Record<BelgeTuru, TurTanimi>> = {
  teklif: { onek: 'TK', bicim: '{O}{YYYY}{0000}', ilk: 'taslak' },
  siparis: { onek: 'SP', bicim: '{O}{YYYY}{0000}', ilk: 'taslak' },
  irsaliye: { onek: 'IRS', bicim: '{O}{YYYY}{000000000}', eBelge: true, ilk: 'taslak' },
  fatura: { onek: 'FTR', bicim: '{O}{YYYY}{000000000}', eBelge: true, ilk: 'taslak' },
  iade_fatura: { onek: 'GIF', bicim: '{O}{YYYY}{0000}', ilk: 'taslak' },
  gider_pusulasi: { onek: 'GP', bicim: '{O}{YYYY}{0000}', ilk: 'taslak' },
  alis: { onek: 'AF', bicim: '{O}{YYYY}{0000}', ilk: 'taslak' },
  satinalma: { onek: 'SA', bicim: '{O}{YYYY}{0000}', ilk: 'taslak' },
  mal_kabul: { onek: 'MK', bicim: '{O}{YYYY}{0000}', ilk: 'taslak' },
  servis: { onek: 'SV', bicim: '{O}{YYYY}{0000}', ilk: 'taslak' },
}

export interface NumaraAyari {
  onek?: string
  bicim?: string
}
/** Kiracının tür başına numara ayarı (önek ve/veya biçim); verilmeyen tür tablodaki varsayılanı kullanır. */
export type NumaraAyarlari = Partial<Record<BelgeTuru, NumaraAyari>>

export type Sayisal = number | string | null | undefined

export interface BelgeSatiri {
  fiyat?: Sayisal
  miktar?: Sayisal
  /** Art arda uygulanan iskonto yüzdeleri (üç kademeye kadar kullanılır). */
  isk?: readonly Sayisal[] | null
  /** KDV yüzdesi. */
  kdv?: Sayisal
  /** KDV'nin tevkif edilen oranı (0,5 = 5/10). */
  tevkifat?: Sayisal
  para?: string
  /** Satır kurunun belge kuruna oranı; yalnız `para` doluyken ve sıfırdan büyükse çarpılır. */
  kurOran?: Sayisal
  alternatif?: boolean
  opsiyonel?: boolean
  /** `fiyatli` (varsayılan) | `dahil` | `haric` | `bedelsiz`; yalnız fiyatlı satır toplama girer. */
  bedel?: string
}

export interface SatirTutari {
  brut: number
  net: number
  iskonto: number
  kdv: number
  tevkifat: number
}

export interface BelgeToplami extends SatirTutari {
  /** KDV oranına (anahtar: oranın metni) göre KDV dökümü. */
  kdvOran: Record<string, number>
  /** net + KDV - tevkifat */
  genel: number
}

export interface BelgeNoGirdisi {
  kod?: string
  revizyon?: number
  geciciNo?: string
}

export interface SilinebilirGirdisi {
  kod?: string
  bag?: readonly unknown[]
}

/** e-Belge serisi tam 3 karakterdir (büyük harf ya da rakam); kısa ya da küçük harfli seri numaraya girmez. */
export function eBelgeSeriGecerli(onek: string | undefined): boolean {
  return /^[A-Z0-9]{3}$/.test(onek || '')
}

/** Tür için etkin önek ve biçim: ayar üstüne yazar; ayırıcılı biçim reddedilir; e-Belgede biçim sabit, seri geçerli olmalı. */
function etkinNumaraTanimi(tur: BelgeTuru, ayar: NumaraAyarlari | undefined): { onek: string; bicim: string } {
  const varsayilan = TUR[tur]
  const t = { ...varsayilan, ...(ayar?.[tur] ?? {}) }
  let { onek, bicim } = t
  if (/[-/ ]/.test(bicim || '')) bicim = varsayilan.bicim
  if (varsayilan.eBelge) {
    bicim = varsayilan.bicim
    if (!eBelgeSeriGecerli(onek)) onek = varsayilan.onek
  }
  return { onek, bicim }
}

/**
 * Sıradaki numaranın metni: `sira` çağıranın verdiği sayaçtır (bu işlev sayaç tutmaz). Yıl değişince sıranın 1'den
 * başlaması sayacın işidir. Sıra, biçimdeki sıfır sayısından uzunsa kesilmez, taşar.
 */
export function numaraBicimle(tur: BelgeTuru, yil: number, sira: number, ayar?: NumaraAyarlari): string {
  const { onek, bicim } = etkinNumaraTanimi(tur, ayar)
  return bicim
    .replace('{O}', onek)
    .replace('{YYYY}', String(yil))
    .replace(/\{(0+)\}/, (_eslesme, sifirlar: string) => String(sira).padStart(sifirlar.length, '0'))
}

/** İlk sürümde boş, sonraki sürümlerde `-R<revizyon+1>` (revizyon 1 = Rev.2). */
export function revizyonKodu(revizyon: number | undefined): string {
  return revizyon ? '-R' + (revizyon + 1) : ''
}

/** Görünen belge numarası: kalıcı numara + revizyon kodu; numarasızsa geçici numara; belge yoksa boş. */
export function belgeNo(b: BelgeNoGirdisi | null | undefined): string {
  if (!b) return ''
  if (!b.kod) return b.geciciNo || ''
  return b.kod + revizyonKodu(b.revizyon)
}

/** Yalnız numarasız ve bağsız (taslak) belge silinir. */
export function silinebilir(b: SilinebilirGirdisi | null | undefined): boolean {
  return !!b && !b.kod && !(b.bag || []).length
}

/** Tutarı kuruş tamsayıya çevirir (boş değer 0). */
export function kurus(x: Sayisal): number {
  return Math.round(Number(x || 0) * 100)
}

/** Alternatif, opsiyonel ve fiyatsız (dahil, hariç, bedelsiz) satır toplama girmez. */
export function toplamda(s: BelgeSatiri): boolean {
  return !s.alternatif && !s.opsiyonel && (s.bedel || 'fiyatli') === 'fiyatli'
}

/** Satır tutarı (kuruş): miktar × fiyat × kur oranı; art arda iskonto; KDV satır bazında; tevkifat KDV'nin oranı. */
export function satirTutar(s: BelgeSatiri): SatirTutari {
  const kurOrani = s.para && Number(s.kurOran) > 0 ? Number(s.kurOran) : 1
  const brut = Math.round(kurus(s.fiyat) * Number(s.miktar || 0) * kurOrani)
  const net = Math.round((s.isk || []).reduce<number>((t, i) => t * (1 - Number(i || 0) / 100), brut))
  const kdv = Math.round((net * Number(s.kdv || 0)) / 100)
  const tevkifat = Math.round(kdv * Number(s.tevkifat || 0))
  return { brut, net, iskonto: brut - net, kdv, tevkifat }
}

/** Belge toplamı (kuruş): toplama giren satırların brüt, iskonto, net, KDV (oran oran), tevkifat ve genel toplamı. */
export function toplam(b: { satirlar?: readonly BelgeSatiri[] }): BelgeToplami {
  const T: BelgeToplami = { brut: 0, iskonto: 0, net: 0, kdv: 0, tevkifat: 0, kdvOran: {}, genel: 0 }
  for (const s of (b.satirlar || []).filter(toplamda)) {
    const x = satirTutar(s)
    T.brut += x.brut
    T.iskonto += x.iskonto
    T.net += x.net
    T.kdv += x.kdv
    T.tevkifat += x.tevkifat
    const oran = String(s.kdv)
    T.kdvOran[oran] = (T.kdvOran[oran] || 0) + x.kdv
  }
  T.genel = T.net + T.kdv - T.tevkifat
  return T
}
