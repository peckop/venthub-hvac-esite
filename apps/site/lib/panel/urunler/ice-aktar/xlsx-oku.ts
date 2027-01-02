import { dosyaKapisi, ICE_AKTAR_MAKS_SATIR } from './dosya-kapisi'
import type { DosyaRedSebebi, IceAktarGirisi } from './tipler'

/**
 * xlsx okuma (IA-4, F3, F4). Paket (`read-excel-file`, Altyapı onayı) bu dosyada YOKTUR: okuyucu `XlsxOkuyucu` arayüzüyle
 * parametre olarak gelir; ekran, kutu açılınca paketi dinamik içe alıp okuyucuyu bağlar (paket ilk yüklemeye girmez).
 * Sıra: uzantı, boyut kapısı (paketten ÖNCE, dosya okunmaz) → açılmış boyut ön kapısı (zip merkez dizini) → okuyucu (yalnız İLK sayfa) → satır sınırı (okumadan sonra da) → dize çevirme.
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

/**
 * Paketin `readSheet` seçeneklerinde (`trim`, `parseNumber`, `dateFormat`) satır ya da sütun sınırı YOKTUR (read-excel-file 9.3.32 tipleri): zip bütünüyle açılır ve bütün sayfa
 * ayrıştırılır. Bu yüzden iki üst sınır paketin ÖNÜNE ve ardına konur: (1) zip merkez dizininde bildirilen toplam açılmış boyut (5 MB dosya, binlerce kat şişen girdiyi paketin
 * belleğine sokmasın); (2) paketin döndürdüğü ham satır sayısı (dolu satır sayımı yapılmadan). 64 MB: 5 MB'lık gerçek bir çalışma kitabının XML'i bunun çok altındadır.
 */
export const ICE_AKTAR_MAKS_ACILMIS_BAYT = 64 * 1024 * 1024
export const ICE_AKTAR_MAKS_HAM_SATIR = 100_000

const ZIP_BITIS_IMZASI = 0x06054b50
const ZIP_MERKEZ_IMZASI = 0x02014b50
const ZIP_64_KONUMLAYICI_IMZASI = 0x07064b50
/** Bitiş kaydı + en uzun açıklama + öncesindeki zip64 konumlayıcı (20 bayt): konumlayıcı da aynı pencerede okunur. */
const ZIP_BITIS_ARAMA_BAYT = 22 + 0xffff + 20

/**
 * Zip merkez dizinindeki bildirilen açılmış boyutların toplamı tavanı aşıyor mu (ya da zip64 işaretli mi). Zip olmayan ya da okunamayan bayt `false` döner:
 * karar paketindir (bozuk dosya `okunamadi` olur). Bildirilen boyut istemci beyanıdır; bu bir ön kapıdır, paketin kendi açma sınırının yerini tutmaz.
 */
export async function acilmisBoyutAsiliyor(dosya: Blob): Promise<boolean> {
  try {
    const kuyrukBasi = Math.max(0, dosya.size - ZIP_BITIS_ARAMA_BAYT)
    const kuyruk = new DataView(await dosya.slice(kuyrukBasi).arrayBuffer())
    let bitis = -1
    for (let i = kuyruk.byteLength - 22; i >= 0; i -= 1) {
      if (kuyruk.getUint32(i, true) === ZIP_BITIS_IMZASI) {
        bitis = i
        break
      }
    }
    if (bitis === -1) return false
    // Bitiş kaydı bulunduktan sonra her tutarsızlık reddedilir (kapalı kapı): paketin okuduğu dizinle burada okunan dizin ayrışmasın.
    if (bitis >= 20 && kuyruk.getUint32(bitis - 20, true) === ZIP_64_KONUMLAYICI_IMZASI) return true
    const girdiSayisi = kuyruk.getUint16(bitis + 10, true)
    const cdBoyu = kuyruk.getUint32(bitis + 12, true)
    const cdYeri = kuyruk.getUint32(bitis + 16, true)
    if (cdBoyu === 0xffffffff || cdYeri === 0xffffffff || girdiSayisi === 0xffff) return true
    if (kuyruk.getUint16(bitis + 8, true) !== girdiSayisi) return true
    if (cdYeri + cdBoyu > dosya.size) return true
    const cd = new DataView(await dosya.slice(cdYeri, cdYeri + cdBoyu).arrayBuffer())
    let toplam = 0
    let yer = 0
    for (let i = 0; i < girdiSayisi; i += 1) {
      if (yer + 46 > cd.byteLength || cd.getUint32(yer, true) !== ZIP_MERKEZ_IMZASI) return true
      const boyut = cd.getUint32(yer + 24, true)
      if (boyut === 0xffffffff) return true
      toplam += boyut
      if (toplam > ICE_AKTAR_MAKS_ACILMIS_BAYT) return true
      yer += 46 + cd.getUint16(yer + 28, true) + cd.getUint16(yer + 30, true) + cd.getUint16(yer + 32, true)
    }
    return yer > cd.byteLength
  } catch {
    return true
  }
}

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

  if (await acilmisBoyutAsiliyor(dosya)) return { ok: false, sebep: 'okunamadi' }

  let ham: readonly XlsxSatir[]
  try {
    ham = await okuyucu(dosya)
  } catch {
    return { ok: false, sebep: 'okunamadi' }
  }
  if (ham.length > ICE_AKTAR_MAKS_HAM_SATIR) return { ok: false, sebep: 'cokSatir' }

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
