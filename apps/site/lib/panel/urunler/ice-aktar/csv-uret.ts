import { slugUret } from '../slug'
import { parcaliFormulKoru } from './formul-koruma'
import { ICE_AKTAR_ANAHTAR, type Metin } from './metin'
import { baslikNormalle, TABAN_SUTUNLAR } from './satirlari-ayristir'
import type { HataKaydi, IceAktarGirisi, TeknikAlanlar } from './tipler'

/**
 * Şablon CSV (IA-3) ve hata dosyası CSV (IA-10, F6). Ayraç `;`, UTF-8 BOM, CRLF (Excel TR açar). Saf: indirme DOM tarafındadır.
 * Her hücre formül korumasından geçer (`parcaliFormulKoru`: hücre başı `formulKoru` + virgül/sekme sonrası parçalar): kullanıcının dosyasından yansıyan `=...` hücresi, virgül ayraçlı Excel'de
 * bölünse bile, formül olmaz.
 */

const hucre = (metin: string): string => {
  const g = parcaliFormulKoru(metin)
  // Virgül ayraçlı Excel tırnaksız hücreyi bölse bile her parça `'` ile korunmuştur; bu yüzden `,` ve sekme tırnak sebebi değildir (şablonun "1.250,00" örneği değişmez).
  return /[;"\n\r]/.test(g) ? `"${g.replace(/"/g, '""')}"` : g
}
const satirYaz = (hucreler: readonly string[]): string => hucreler.map(hucre).join(';')
const csvBirlestir = (satirlar: readonly string[]): string => `\uFEFF${satirlar.join('\r\n')}`

export interface SablonSecenegi {
  readonly teknik: TeknikAlanlar
  /** Seçili türün teknik alan kodları; verilmezse sözlüğün TÜM alanları (IA-3). */
  readonly teknikKodlari?: readonly string[]
  /** Örnek satırdaki tür adı. */
  readonly turAdi?: string
}

export function sablonCsv({ teknik, teknikKodlari, turAdi }: SablonSecenegi): string {
  const kodlar = teknikKodlari ?? Object.keys(teknik)
  const ornek: Record<string, string> = {
    model_kodu: 'ORNEK-001',
    model_adi: 'Örnek Model 160',
    seri: 'Örnek Seri',
    tur: turAdi ?? 'Kanal Tipi Fanlar',
    marka: 'Mağaza',
    fiyat: '1.250,00',
    para_birimi: 'TL',
    kdv: 'hariç',
    sitede: 'evet',
  }
  for (const k of kodlar) {
    const alan = teknik[k]
    if (alan !== undefined) ornek[k] = alan.tip === 'secim' ? (alan.secenek?.[0] ?? '') : (alan.ornek ?? '')
  }
  const sutunlar = [...TABAN_SUTUNLAR, ...kodlar]
  return csvBirlestir([satirYaz(sutunlar), satirYaz(sutunlar.map((s) => ornek[s] ?? ''))])
}

export const sablonDosyaAdi = (turKodu?: string): string => {
  const tur = turKodu === undefined ? '' : slugUret(turKodu)
  return tur === '' ? 'urun-sablonu.csv' : `urun-sablonu-${tur}.csv`
}

/**
 * Hata dosyası: ham dosyanın NORMALİZE başlıkları (F6, adsız sütun atılır) + `satir_no` + `hata`; yalnız hatalı satırlar, dosyadaki
 * satır sırasıyla. `satir_no` dosyadaki GERÇEK satırdır (F2). Düzeltilip yeniden yüklenince iki ek sütun uyarı vermez.
 */
export function hataCsv(giris: IceAktarGirisi, hatalar: readonly HataKaydi[], m: Metin): string {
  const sutunlar: { j: number; ad: string }[] = []
  giris.baslik.forEach((b, j) => {
    const ad = baslikNormalle(b)
    if (ad !== '') sutunlar.push({ j, ad })
  })
  const hataBicimi = new Map(hatalar.map((h) => [h.satirNo, h.sebep] as const))
  const baslik = satirYaz([...sutunlar.map((s) => s.ad), m(ICE_AKTAR_ANAHTAR.hdSatir), m(ICE_AKTAR_ANAHTAR.hdHata)])
  const govde: string[] = []
  giris.satirlar.forEach((hucreler, i) => {
    const no = giris.satirNolari?.[i] ?? i + 2
    const neden = hataBicimi.get(no)
    if (neden === undefined) return
    govde.push(satirYaz([...sutunlar.map((s) => (hucreler[s.j] ?? '').trim()), String(no), neden]))
  })
  return csvBirlestir([baslik, ...govde])
}

/** `<ad uzantısız>-hatali-satirlar.csv`; ad boşsa `urunler`. */
export function hataDosyaAdi(dosyaAdi: string): string {
  const govde = dosyaAdi.replace(/\.[^.]+$/, '').trim()
  return `${govde === '' ? 'urunler' : govde}-hatali-satirlar.csv`
}
