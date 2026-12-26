import { dosyaKapisi, ICE_AKTAR_MAKS_SATIR } from './dosya-kapisi'
import type { DosyaRedSebebi, IceAktarGirisi } from './tipler'

/**
 * xlsx okuma (IA-4, F3, F4). Paket (`read-excel-file`, Altyapı onayı) bu dosyada YOKTUR: okuyucu `XlsxOkuyucu` arayüzüyle
 * parametre olarak gelir; ekran, kutu açılınca paketi dinamik içe alıp okuyucuyu bağlar (paket ilk yüklemeye girmez).
 * Sıra: uzantı, boyut kapısı (paketten ÖNCE, dosya okunmaz) → okuyucu (yalnız İLK sayfa) → satır sınırı (okumadan sonra da) → dize çevirme.
 * Hücre tipleri dizeye çevrilir: sayı 1250 → "1250", ondalık virgülle ("1,123": nokta binlik sanılmasın), tarih → yyyy-aa-gg,
 * mantıksal → "true"/"false", boş → "". Formül hücresi paketin verdiği sonuç değeriyle gelir.
 */
export type XlsxHucre = string | number | boolean | Date | null | undefined
export type XlsxSatir = readonly XlsxHucre[]

/** İlk sayfanın satırlarını döndürür (başlık dahil, boş satırlar dahil: satır numarası dosyadaki satırdır). Okunamıyorsa fırlatır. */
export type XlsxOkuyucu = (dosya: Blob) => Promise<readonly XlsxSatir[]>

export type XlsxDosyasi = Blob & { readonly name: string }

export type XlsxOkumaSonucu =
  | { readonly ok: true; readonly giris: IceAktarGirisi }
  | { readonly ok: false; readonly sebep: DosyaRedSebebi }

export function hucreyiMetneCevir(h: XlsxHucre): string {
  if (h === null || h === undefined) return ''
  if (typeof h === 'string') return h
  if (typeof h === 'boolean') return h ? 'true' : 'false'
  if (typeof h === 'number') {
    if (!Number.isFinite(h)) return ''
    return h.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }).replace('.', ',')
  }
  return Number.isNaN(h.getTime()) ? '' : h.toISOString().slice(0, 10)
}

const bosSatir = (satir: XlsxSatir): boolean => satir.every((h) => hucreyiMetneCevir(h).trim() === '')

export async function xlsxOku(dosya: XlsxDosyasi, okuyucu: XlsxOkuyucu): Promise<XlsxOkumaSonucu> {
  const kapi = dosyaKapisi({ ad: dosya.name, boyut: dosya.size })
  if (!kapi.ok) return { ok: false, sebep: kapi.sebep }
  if (kapi.tur !== 'xlsx') return { ok: false, sebep: 'uzanti' }

  let ham: readonly XlsxSatir[]
  try {
    ham = await okuyucu(dosya)
  } catch {
    return { ok: false, sebep: 'okunamadi' }
  }

  // ilk dolu satır başlıktır; numaralar dosyadaki satırdır (1 tabanlı)
  const baslikIndeksi = ham.findIndex((s) => !bosSatir(s))
  if (baslikIndeksi === -1) return { ok: false, sebep: 'bos' }
  const veri: { satir: XlsxSatir; no: number }[] = []
  for (let i = baslikIndeksi + 1; i < ham.length; i++) {
    const satir = ham[i]
    if (satir === undefined || bosSatir(satir)) continue
    veri.push({ satir, no: i + 1 })
    if (veri.length > ICE_AKTAR_MAKS_SATIR) return { ok: false, sebep: 'cokSatir' }
  }
  if (veri.length === 0) return { ok: false, sebep: 'bos' }

  const baslikSatiri = ham[baslikIndeksi] ?? []
  return {
    ok: true,
    giris: {
      baslik: baslikSatiri.map(hucreyiMetneCevir),
      satirlar: veri.map((v) => v.satir.map(hucreyiMetneCevir)),
      satirNolari: veri.map((v) => v.no),
    },
  }
}
