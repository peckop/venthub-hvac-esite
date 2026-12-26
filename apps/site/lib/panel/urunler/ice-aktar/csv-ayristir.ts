import { ICE_AKTAR_MAKS_SATIR } from './dosya-kapisi'
import type { DosyaRedSebebi, IceAktarGirisi } from './tipler'

/**
 * CSV ayrıştırıcı (IA-5, F2). Eski sitenin `src/lib/csv/ayristir.ts` durum makinesinden uyarlandı (bağımlılık yok).
 *  - BOM atılır. Ayraç ilk kayıtta tırnak DIŞINDAKİ `;` / sekme / `,` sayısına göre seçilir (eşitlikte `;`, sekme, `,` sırası).
 *  - Tırnak yalnız hücre başında açılır; `""` kaçıştır; tırnak içinde satır sonu hücrenin parçasıdır.
 *  - Boş satırlar ATLANIR ama satır numarası KAYMAZ: `satirNolari` dosyadaki gerçek (fiziksel) başlangıç satırıdır (başlık = 1, F2).
 *  - Dolu veri satırı `maksSatir`ı aşarsa okuma durur ve dosyanın tamamı reddedilir.
 */
export type CsvAyristirmaSonucu =
  | (IceAktarGirisi & { readonly ok: true; readonly ayrac: Ayrac; readonly satirNolari: readonly number[] })
  | { readonly ok: false; readonly sebep: Extract<DosyaRedSebebi, 'bos' | 'cokSatir' | 'kapanmamisTirnak'> }

type Ayrac = ';' | '\t' | ','
const AYRAC_SIRASI: readonly Ayrac[] = [';', '\t', ',']

function ayracBul(kaynak: string): Ayrac {
  const sayac: Record<Ayrac, number> = { ';': 0, '\t': 0, ',': 0 }
  let tirnakta = false
  for (let i = 0; i < kaynak.length; i++) {
    const k = kaynak.charAt(i)
    if (k === '"') tirnakta = !tirnakta
    else if (!tirnakta && (k === '\n' || k === '\r')) {
      if (kaynak.slice(0, i).trim() !== '') break
    } else if (!tirnakta && (k === ';' || k === '\t' || k === ',')) sayac[k] += 1
  }
  let secilen: Ayrac = ','
  let enCok = 0
  for (const a of AYRAC_SIRASI) {
    if (sayac[a] > enCok) {
      enCok = sayac[a]
      secilen = a
    }
  }
  return secilen
}

export function csvAyristir(metin: string, secenek: { readonly maksSatir?: number } = {}): CsvAyristirmaSonucu {
  const maksSatir = secenek.maksSatir ?? ICE_AKTAR_MAKS_SATIR
  const kaynak = metin.replace(/^\uFEFF/, '')
  const ayrac = ayracBul(kaynak)
  const kayitlar: { hucreler: string[]; satir: number }[] = []

  let hucre = ''
  let hucreler: string[] = []
  let tirnakta = false
  let hucreBasi = true
  let satir = 1
  let kayitBasi = 1

  /** false: dolu kayıt sayısı sınırı aştı. */
  const kayitBitir = (): boolean => {
    hucreler.push(hucre)
    hucre = ''
    if (hucreler.some((h) => h.trim() !== '')) {
      kayitlar.push({ hucreler, satir: kayitBasi })
      if (kayitlar.length > maksSatir + 1) return false
    }
    hucreler = []
    return true
  }

  for (let i = 0; i < kaynak.length; i++) {
    const k = kaynak.charAt(i)
    if (tirnakta) {
      if (k === '"') {
        if (kaynak.charAt(i + 1) === '"') {
          hucre += '"'
          i++
        } else tirnakta = false
      } else {
        if (k === '\n' || (k === '\r' && kaynak.charAt(i + 1) !== '\n')) satir++
        hucre += k
      }
      continue
    }
    if (k === '"' && hucreBasi) {
      tirnakta = true
      hucreBasi = false
    } else if (k === ayrac) {
      hucreler.push(hucre)
      hucre = ''
      hucreBasi = true
    } else if (k === '\n' || k === '\r') {
      if (k === '\r' && kaynak.charAt(i + 1) === '\n') i++
      if (!kayitBitir()) return { ok: false, sebep: 'cokSatir' }
      satir++
      kayitBasi = satir
      hucreBasi = true
    } else {
      hucre += k
      hucreBasi = false
    }
  }
  if (tirnakta) return { ok: false, sebep: 'kapanmamisTirnak' }
  if (!kayitBitir()) return { ok: false, sebep: 'cokSatir' }

  const [baslik, ...veri] = kayitlar
  if (baslik === undefined || veri.length === 0) return { ok: false, sebep: 'bos' }
  return {
    ok: true,
    ayrac,
    baslik: baslik.hucreler,
    satirlar: veri.map((k) => k.hucreler),
    satirNolari: veri.map((k) => k.satir),
  }
}
