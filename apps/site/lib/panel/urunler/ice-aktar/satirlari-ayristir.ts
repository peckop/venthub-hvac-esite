import { satirSayisiKabulEdilir } from './dosya-kapisi'
import { formulKoru } from '@/lib/panel/liste/disa-aktar'
import { parcaliKorumayiGeriAl } from './formul-koruma'
import type { DosyaRedSebebi, HamSatir, IceAktarGirisi, TeknikAlanlar, Uyari } from './tipler'

/**
 * Başlık eşleme ve satır normalleştirme (IA-5, IA-6, F2, F6). Biçimden bağımsızdır: CSV ve xlsx aynı `IceAktarGirisi`ni verir.
 * Eşleme yalnız otomatiktir (normalize başlık adı); elle eşleme yoktur. Tanınmayan sütun SESSİZ atlanmaz, uyarı olur.
 */

/** Şablonun 11 taban sütunu (prototip `TABAN`; kolon adları prototipteki, F10). */
export const TABAN_SUTUNLAR = ['model_kodu', 'model_adi', 'seri', 'tur', 'marka', 'fiyat', 'para_birimi', 'kdv', 'sitede', 'stok', 'teslim_gun'] as const
export type TabanSutun = (typeof TABAN_SUTUNLAR)[number]

/**
 * Hata dosyasının eklediği sütunlar (IA-10): düzeltilip yeniden yüklenince uyarı vermez, değerleri okunmaz.
 */
export const SESSIZ_SUTUNLAR: readonly string[] = ['satir_no', 'row_no', 'hata', 'error']

/** Başlığı eşleme anahtarına indirger: kırp, küçült, `ı`→`i`, boşluk ve `-` → `_`, ü ö ş ç ğ → ASCII. */
export function baslikNormalle(ham: string): string {
  return ham
    .trim()
    .replace(/İ/g, 'i')
    .toLocaleLowerCase('en-US')
    .replace(/\u0307/g, '')
    .replace(/ı/g, 'i')
    .replace(/[\s-]+/g, '_')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
}

/** Hata dosyasındaki `'=x` korumasını geri alır (formülKoru'nun tersi); elle yazılmış `'abc` olduğu gibi kalır. */
const korumayiGeriAl = (hucre: string): string => {
  const icten = parcaliKorumayiGeriAl(hucre)
  if (!icten.startsWith("'")) return icten
  const gerisi = icten.slice(1)
  return formulKoru(gerisi) !== gerisi ? gerisi : icten
}

export type SatirAyristirmaSonucu =
  | { readonly ok: true; readonly satirlar: readonly HamSatir[]; readonly uyarilar: readonly Uyari[] }
  | { readonly ok: false; readonly sebep: Extract<DosyaRedSebebi, 'bos' | 'cokSatir' | 'tekrarBaslik' | 'kodSutunuYok'>; readonly ayrinti?: string }

export function satirlariAyristir(giris: IceAktarGirisi, teknik: TeknikAlanlar = {}): SatirAyristirmaSonucu {
  const teknikKodu = new Map<string, string>()
  for (const kod of Object.keys(teknik)) teknikKodu.set(baslikNormalle(kod), kod)
  const taban: ReadonlySet<string> = new Set(TABAN_SUTUNLAR)

  /** Sütun indeksi → kanonik anahtar (tanınmayan ve adsız sütun yok). */
  const sutunlar: (string | null)[] = []
  const gorulen = new Set<string>()
  const uyarilar: Uyari[] = []
  for (const ham of giris.baslik) {
    const n = baslikNormalle(ham)
    if (n === '') {
      sutunlar.push(null)
      continue
    }
    const kanonik = taban.has(n) ? n : teknikKodu.get(n)
    if (kanonik === undefined) {
      sutunlar.push(null)
      if (!SESSIZ_SUTUNLAR.includes(n)) uyarilar.push({ tur: 'taninmayan-sutun', ad: ham.trim() })
      continue
    }
    if (gorulen.has(kanonik)) return { ok: false, sebep: 'tekrarBaslik', ayrinti: ham.trim() }
    gorulen.add(kanonik)
    sutunlar.push(kanonik)
  }
  if (!gorulen.has('model_kodu')) return { ok: false, sebep: 'kodSutunuYok' }

  const satirlar: HamSatir[] = []
  giris.satirlar.forEach((hucreler, i) => {
    if (!hucreler.some((h) => h.trim() !== '')) return
    const deger: Record<string, string> = {}
    sutunlar.forEach((kanonik, j) => {
      if (kanonik !== null) deger[kanonik] = korumayiGeriAl((hucreler[j] ?? '').trim())
    })
    satirlar.push({ satirNo: giris.satirNolari?.[i] ?? i + 2, deger })
  })
  if (satirlar.length === 0) return { ok: false, sebep: 'bos' }
  if (!satirSayisiKabulEdilir(satirlar.length)) return { ok: false, sebep: 'cokSatir' }
  return { ok: true, satirlar, uyarilar }
}
