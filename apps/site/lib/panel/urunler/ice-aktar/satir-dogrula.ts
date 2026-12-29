import { teslimMetniniOku } from '../teslim-gun'
import { eslemeAnahtari, kdvOku, kucukYaz, paraOku, sayiOku, sitedeOku } from './sayi'
import type { Fiyat, HamSatir, KdvKipi, SatirHatasi, Satis, TeknikAlanlar, Uyari } from './tipler'

/**
 * Tek satırın alan okuması (IA-7). Satır başına İLK hata döner (F1). Sıra: kod-yok, kod-tekrar (onizleme.ts), para, kdv, sitede, fiyat,
 * uzun (onizleme.ts: yazılacak hücre sınırı aşıyor), sonra kod kiracıda yoksa ad-yok, seri-yok, tur (onizleme.ts). Veritabanı yok: eşleşme bilgisi çağıranın bağlamıdır.
 */
export const SATIR_HATA_SIRASI: readonly SatirHatasi[] = ['kod-yok', 'kod-tekrar', 'para', 'kdv', 'sitede', 'fiyat', 'uzun', 'ad-yok', 'seri-yok', 'seri-belirsiz', 'tur']

export interface OkunanAlanlar {
  readonly fiyat: Fiyat | null
  /** Fiyat sütunundan bağımsız: UnoPIM satırında yalnız KDV yazılır (D-3). */
  readonly kdv: KdvKipi | null
  /** `null` = sütun boş (varsayılan görünür); `true` görünür, `false` gizli. */
  readonly sitede: boolean | null
  readonly teknik: Readonly<Record<string, number | string>>
  readonly satis: Satis
  readonly uyarilar: readonly Uyari[]
}

export type AlanOkumaSonucu =
  | { readonly ok: false; readonly hata: Extract<SatirHatasi, 'para' | 'kdv' | 'sitede' | 'fiyat'> }
  | ({ readonly ok: true } & OkunanAlanlar)

export function alanlariOku(satir: HamSatir, teknik: TeknikAlanlar): AlanOkumaSonucu {
  const d = (anahtar: string): string => satir.deger[anahtar] ?? ''
  const kod = d('model_kodu')

  const para = paraOku(d('para_birimi'))
  if (para.tur === 'hata') return { ok: false, hata: 'para' }
  const kdv = kdvOku(d('kdv'))
  if (kdv.tur === 'hata') return { ok: false, hata: 'kdv' }
  const sitede = sitedeOku(d('sitede'))
  if (sitede.tur === 'hata') return { ok: false, hata: 'sitede' }

  let fiyat: Fiyat | null = null
  if (d('fiyat') !== '') {
    const tutar = sayiOku(d('fiyat'))
    // eksi fiyat okunamayan sayılır: satış fiyatı sıfırın altında olamaz
    if (tutar === null || tutar < 0) return { ok: false, hata: 'fiyat' }
    fiyat = { tutar, para: para.tur === 'deger' ? para.deger : 'TRY', kdv: kdv.tur === 'deger' ? kdv.deger : 'haric' }
  }

  const uyarilar: Uyari[] = []
  const teknikDegerler: Record<string, number | string> = {}
  for (const [alan, tanim] of Object.entries(teknik)) {
    const ham = d(alan)
    if (ham === '') continue
    if (tanim.tip === 'sayi') {
      const n = sayiOku(ham)
      // sayıya çevrilemeyen teknik değer atlanır AMA görünür uyarı olur (D2: sessiz atlama yok)
      if (n === null) uyarilar.push({ tur: 'teknik-sayi', satirNo: satir.satirNo, kod, alan })
      else teknikDegerler[alan] = n
    } else if (tanim.tip === 'secim' && tanim.secenek !== undefined && tanim.secenek.length > 0) {
      const anahtar = eslemeAnahtari(ham)
      const secilen = tanim.secenek.find((s) => eslemeAnahtari(s) === anahtar)
      // listede olmayan seçim atlanır AMA görünür uyarı olur; satırın kalanı yazılabilir kalır
      if (secilen === undefined) uyarilar.push({ tur: 'teknik-secim', satirNo: satir.satirNo, kod, alan, deger: ham })
      else teknikDegerler[alan] = secilen
    } else teknikDegerler[alan] = ham
  }

  let satis: Satis = {}
  const stokHam = d('stok')
  if (stokHam !== '') {
    const n = sayiOku(stokHam)
    if (/yok/.test(kucukYaz(stokHam))) satis = { stok: 'yok' }
    else if (n !== null) satis = { stok: 'adet', adet: n }
    else satis = { stok: 'var' }
  }
  // URN-409: teslim_gun YAZILIR (0-365 tam sayı). Okunamayan ya da aralık dışı değer sessizce boş kalmaz: teslim yazılmaz, satırın kalanı yazılır ve görünür uyarı çıkar.
  const teslim = teslimMetniniOku(d('teslim_gun'))
  if (teslim.tur === 'deger') satis = { ...satis, teslim: teslim.gun }
  else if (teslim.tur === 'hata') uyarilar.push({ tur: 'teslim-gun', satirNo: satir.satirNo, kod, deger: d('teslim_gun').trim() })

  return { ok: true, fiyat, kdv: kdv.tur === 'deger' ? kdv.deger : null, sitede: sitede.tur === 'deger' ? sitede.deger : null, teknik: teknikDegerler, satis, uyarilar }
}
