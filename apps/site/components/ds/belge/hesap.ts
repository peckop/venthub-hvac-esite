/**
 * Belge çıktılarının saf yazım ve hesap işlevleri. Tutar kuralı TEK yerde: `lib/alan/belge.ts` (kuruş tamsayı,
 * prototiple eşlik testli); burada yalnız satır listesine ve ekran metnine çevrilir. Sunucuda da çalışır.
 */
import { kurus, satirTutar, toplam, toplamda, type BelgeToplami, type Sayisal } from '@/lib/alan/belge'
import type { BelgeAnahtar, BelgeM } from './metin'
import type { BankaHesabi, BelgeKalemi, Kosul } from './tipler'

/** Geçersiz ya da eksik tutar "0,00" gibi okunmasın diye bu işaretle basılır. */
export const EKSIK = '—'

const sayiMi = (x: Sayisal): boolean => x != null && x !== '' && Number.isFinite(Number(x))

/** Fiyatlı satırın fiyatı ve miktarı sayı mı (alan kuralı geçersizi sessizce 0 sayar; ekranda saklanmaz). */
const kalemGecerli = (k: BelgeKalemi): boolean => sayiMi(k.fiyat) && sayiMi(k.miktar)

/** Tevkifat oranı boş ya da 0..1 arası olmalı (alan kuralı okunamayanı sessizce 0, "70"i 70 kat sayar). */
const tevkifatGecerli = (k: BelgeKalemi): boolean => {
  const oran = Number(k.tevkifat ?? 0)
  return oran >= 0 && oran <= 1
}

/** Toplama giren satırlardan biri geçersizse bütün toplamlar NaN olur (yazımda tire). */
export function belgeToplami(kalemler: readonly BelgeKalemi[]): BelgeToplami {
  const T = toplam({ satirlar: kalemler })
  if (kalemler.every((k) => !toplamda(k) || (kalemGecerli(k) && tevkifatGecerli(k)))) return T
  const kdvOran = Object.fromEntries(Object.keys(T.kdvOran).map((oran) => [oran, NaN]))
  return { brut: NaN, iskonto: NaN, net: NaN, kdv: NaN, tevkifat: NaN, genel: NaN, kdvOran }
}

/** Ana birim tutar: iki ondalık, sıfır "0,00" görünür; sayı değilse tire. */
export const tutarYaz = (n: number, yerel = 'tr-TR'): string =>
  Number.isFinite(n) ? new Intl.NumberFormat(yerel, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0) : EKSIK
export const kurusYaz = (k: number, yerel = 'tr-TR'): string => tutarYaz(k / 100, yerel)
export const fiyatYaz = (fiyat: Sayisal, yerel = 'tr-TR'): string => (sayiMi(fiyat) ? kurusYaz(kurus(fiyat), yerel) : EKSIK)

export function tarihYaz(x: string | undefined | null, yerel = 'tr-TR'): string {
  if (!x) return '—'
  const d = new Date(String(x).slice(0, 10) + 'T00:00:00Z')
  return Number.isNaN(d.getTime()) ? String(x) : d.toLocaleDateString(yerel, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/** Yerel verilmezse belge dilinden seçilir (İngilizce belgede tarih ve sayı da İngilizce). */
export const yerelSec = (dil: 'tr' | 'en', yerel?: string): string => yerel ?? (dil === 'en' ? 'en-GB' : 'tr-TR')

/** Uzun tarih; saat de verilmişse İstanbul saatiyle eklenir. */
export function tarihSaatYaz(x: string | undefined | null, yerel = 'tr-TR'): string {
  if (!x) return '—'
  if (String(x).length <= 10) return tarihYaz(x, yerel)
  const d = new Date(x)
  if (Number.isNaN(d.getTime())) return String(x)
  const gun = d.toLocaleDateString(yerel, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' })
  return gun + ', ' + d.toLocaleTimeString(yerel, { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })
}

/** Miktar (en çok üç ondalık); sayı değilse tire. */
export const miktarSayi = (n: number, yerel = 'tr-TR'): string => (Number.isFinite(n) ? new Intl.NumberFormat(yerel, { maximumFractionDigits: 3 }).format(n) : EKSIK)

/** Kısa (sayısal) tarih; boşsa boş, okunamazsa olduğu gibi. */
export function kisaTarihYaz(x: string | undefined | null, yerel = 'tr-TR'): string {
  if (!x) return ''
  const d = new Date(String(x).slice(0, 10) + 'T00:00:00Z')
  return Number.isNaN(d.getTime()) ? String(x) : d.toLocaleDateString(yerel, { timeZone: 'UTC' })
}

/** Kuruş tamsayı; boş 0, sayı olmayan NaN (yazımda tire). */
export const kurusOku = (x: Sayisal): number => (x == null || x === '' ? 0 : sayiMi(x) ? kurus(x) : NaN)

/** Yüzde yazımı: Türkçede "%12,5", İngilizcede "12.5%". */
export const yuzdeYaz = (x: Sayisal, yerel = 'tr-TR'): string => (yerel.startsWith('tr') ? '%' + String(x).replace('.', ',') : x + '%')

export function iskontoYaz(isk: readonly Sayisal[] | null | undefined, yerel = 'tr-TR'): string {
  return (isk ?? []).filter((x) => Number(x)).map((x) => yuzdeYaz(x, yerel)).join(' + ') || '—'
}

export function miktarYaz(miktar: number, birim: string | undefined, yerel = 'tr-TR'): string {
  if (!Number.isFinite(miktar)) return EKSIK
  const ayrac = yerel.startsWith('tr') ? ',' : '.'
  return String(miktar).replace('.', ayrac) + (birim && birim !== 'adet' ? ' ' + birim : '')
}

export interface ToplamSatiri {
  ad: string
  tutar: string
}

/** Genel toplam dışındaki satırlar: ara toplam, (iskonto, net), oran oran KDV, tevkifat. */
export function toplamSatirlari(
  T: BelgeToplami,
  M: BelgeM,
  yerel = 'tr-TR',
  adlar: { ara: BelgeAnahtar; kdv: BelgeAnahtar } = { ara: 'bg.ara-toplam', kdv: 'bg.kdv-oran' },
): ToplamSatiri[] {
  const oranlar = Object.keys(T.kdvOran).sort((a, b) => Number(a) - Number(b))
  return [
    { ad: M(adlar.ara), tutar: kurusYaz(T.brut, yerel) },
    ...(T.iskonto ? [{ ad: M('bg.iskonto'), tutar: '− ' + kurusYaz(T.iskonto, yerel) }, { ad: M('bg.net'), tutar: kurusYaz(T.net, yerel) }] : []),
    ...oranlar.map((oran) => ({ ad: M(adlar.kdv, { oran }), tutar: kurusYaz(T.kdvOran[oran] ?? 0, yerel) })),
    ...(T.tevkifat !== 0 ? [{ ad: M('bg.tevkifat'), tutar: '− ' + kurusYaz(T.tevkifat, yerel) }] : []),
  ]
}

const BIRLER = ['', 'Bir', 'İki', 'Üç', 'Dört', 'Beş', 'Altı', 'Yedi', 'Sekiz', 'Dokuz']
const ONLAR = ['', 'On', 'Yirmi', 'Otuz', 'Kırk', 'Elli', 'Altmış', 'Yetmiş', 'Seksen', 'Doksan']

function uclu(x: number): string {
  const y = Math.floor(x / 100)
  const r = x % 100
  return (y ? (y > 1 ? BIRLER[y]! : '') + 'Yüz' : '') + ONLAR[Math.floor(r / 10)]! + BIRLER[r % 10]!
}

/** Türkçe sayı okunuşu (kaynaktaki gibi, bitişik yazım). */
function tamsayiYazi(n: number): string {
  let x = Math.floor(n)
  let s = ''
  for (const [ad, d] of [['Milyar', 1e9], ['Milyon', 1e6], ['Bin', 1e3]] as const) {
    const q = Math.floor(x / d)
    if (q) {
      s += (ad === 'Bin' && q === 1 ? '' : uclu(q)) + ad
      x -= q * d
    }
  }
  return s + uclu(x) || 'Sıfır'
}

/** Kuruş tamsayıdan lira ve kuruş okunuşu; kuruş sıfırsa boş. */
export function yaziylaTutar(kurusTutar: number): { lira: string; kurus: string } {
  if (!Number.isFinite(kurusTutar)) return { lira: EKSIK, kurus: '' }
  const k = Math.abs(Math.round(kurusTutar))
  return { lira: tamsayiYazi(Math.floor(k / 100)), kurus: k % 100 ? tamsayiYazi(k % 100) : '' }
}

/** "Vergi dairesi V.D. · VKN 000" (11 haneli numara TCKN sayılır). */
export function vergiSatiri(t: { vergiDairesi?: string; vkn?: string } | undefined, M: BelgeM): string {
  if (!t) return ''
  return [t.vergiDairesi ? M('bg.vd', { ad: t.vergiDairesi }) : '', t.vkn ? M(t.vkn.length === 11 ? 'bg.tckn' : 'bg.vkn', { no: t.vkn }) : ''].filter(Boolean).join(' · ')
}

/** Revizyon sonekli görünen numara (belge şablonu biçimi: TK1R2); numarasızsa boş. */
export const belgeNoYaz = (no: string | undefined, revizyon?: number): string => (!no ? '' : no + ((revizyon ?? 0) > 1 ? 'R' + revizyon : ''))

/** Satırın iskontolu net tutarı (alternatif ve opsiyonel satır da kendi tutarını gösterir). */
export const kalemNetYaz = (k: BelgeKalemi, yerel = 'tr-TR'): string => (kalemGecerli(k) ? kurusYaz(satirTutar(k).net, yerel) : EKSIK)

export const kalemNotu = (k: BelgeKalemi, M: BelgeM): string =>
  [k.alternatif ? M('bg.alternatif') : '', k.opsiyonel ? M('bg.opsiyonel') : '', k.not ?? ''].filter(Boolean).join(' · ')

/** Fiyatsız (dahil, hariç, bedelsiz) satır tutar yerine durumunu yazar. */
export function bedelAdi(bedel: string, M: BelgeM): string {
  if (bedel === 'dahil') return M('bg.bedel-dahil')
  if (bedel === 'haric') return M('bg.bedel-haric')
  return bedel === 'bedelsiz' ? M('bg.bedel-bedelsiz') : bedel
}

/** Panel koşulu anahtarla da gelebilir (`ad` ya da `tur`: 'odeme'); kaynaktaki KOSUL_AD eşlemesi. */
const KOSUL_ANAHTARI: ReadonlyMap<string, BelgeAnahtar> = new Map([
  ['odeme', 'bg.odeme'],
  ['teslim', 'bg.teslim'],
  ['teslim_suresi', 'bg.teslim'],
  ['fiyat', 'bg.kosul-fiyat'],
  ['fiyat_esasi', 'bg.kosul-fiyat'],
  ['kur', 'bg.kosul-kur'],
  ['kur_esasi', 'bg.kosul-kur'],
  ['nakliye', 'bg.kosul-nakliye'],
  ['garanti', 'bg.kosul-garanti'],
  ['gecerlilik', 'bg.gecerlilik'],
])

/** Boş olmayan koşullar, anahtar adları etikete çevrilmiş. */
export function kosulSatirlari(kosullar: readonly Kosul[] | undefined, M: BelgeM): Kosul[] {
  return (kosullar ?? [])
    .filter((k) => k.metin.trim())
    .map((k) => {
      const ad = String(k.ad || k.tur || '')
      const anahtar = KOSUL_ANAHTARI.get(ad) ?? KOSUL_ANAHTARI.get(ad.toLowerCase())
      return { ad: anahtar ? M(anahtar) : ad, metin: k.metin }
    })
}

/** Kartlı ödeme mi: ödeme metninde "kart" sözcüğü ("Kartal Şubesi" sayılmaz). */
export const kartliMi = (odeme: string | undefined): boolean => /(^|[^\p{L}])(kart([ıiI]\p{L}*|la)?|card)([^\p{L}]|$)/iu.test(odeme ?? '')

/** Belgenin para birimindeki hesaplar (para verilmeyen hesap her belgede görünür). */
export function bankaSatirlari(banka: readonly BankaHesabi[] | undefined, para: string): string[] {
  return (banka ?? [])
    .filter((b) => !b.para || b.para === para)
    .map((b) => [b.banka, b.sube, b.hesapAdi, b.iban, b.para].filter(Boolean).join(' · '))
    .filter(Boolean)
}

/** Yabancı para belgede TL karşılığı; kur yoksa ya da TRY ise yok. */
export function yerelKarsilik(genelKurus: number, para: string, kur: number | undefined, yerel = 'tr-TR'): string | undefined {
  return para !== 'TRY' && kur ? kurusYaz(Math.round(genelKurus * kur), yerel) + ' TRY' : undefined
}
