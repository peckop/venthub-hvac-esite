/**
 * Belge çıktılarının saf yazım ve hesap işlevleri. Tutar kuralı TEK yerde: `lib/alan/belge.ts` (kuruş tamsayı,
 * prototiple eşlik testli); burada yalnız satır listesine ve ekran metnine çevrilir. Sunucuda da çalışır.
 */
import { kurus, satirTutar, toplam, type BelgeToplami, type Sayisal } from '@/lib/alan/belge'
import type { BelgeM } from './metin'
import type { BankaHesabi, BelgeKalemi } from './tipler'

export const belgeToplami = (kalemler: readonly BelgeKalemi[]): BelgeToplami => toplam({ satirlar: kalemler })

/** Ana birim tutar: iki ondalık, sıfır "0,00" görünür. */
export const tutarYaz = (n: number, yerel = 'tr-TR'): string => new Intl.NumberFormat(yerel, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)
export const kurusYaz = (k: number, yerel = 'tr-TR'): string => tutarYaz(k / 100, yerel)
export const fiyatYaz = (fiyat: Sayisal, yerel = 'tr-TR'): string => kurusYaz(kurus(fiyat), yerel)

export function tarihYaz(x: string | undefined | null, yerel = 'tr-TR'): string {
  if (!x) return '—'
  const d = new Date(String(x).slice(0, 10) + 'T00:00:00Z')
  return Number.isNaN(d.getTime()) ? String(x) : d.toLocaleDateString(yerel, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export function iskontoYaz(isk: readonly Sayisal[] | null | undefined): string {
  return (isk ?? []).filter((x) => Number(x)).map((x) => '%' + x).join(' + ') || '—'
}

export function miktarYaz(miktar: number, birim: string | undefined, yerel = 'tr-TR'): string {
  const ayrac = yerel.startsWith('tr') ? ',' : '.'
  return String(miktar).replace('.', ayrac) + (birim && birim !== 'adet' ? ' ' + birim : '')
}

export interface ToplamSatiri {
  ad: string
  tutar: string
}

/** Genel toplam dışındaki satırlar: ara toplam, (iskonto, net), oran oran KDV, tevkifat. */
export function toplamSatirlari(T: BelgeToplami, M: BelgeM, yerel = 'tr-TR'): ToplamSatiri[] {
  const oranlar = Object.keys(T.kdvOran).sort((a, b) => Number(a) - Number(b))
  return [
    { ad: M('bg.ara-toplam'), tutar: kurusYaz(T.brut, yerel) },
    ...(T.iskonto ? [{ ad: M('bg.iskonto'), tutar: '− ' + kurusYaz(T.iskonto, yerel) }, { ad: M('bg.net'), tutar: kurusYaz(T.net, yerel) }] : []),
    ...oranlar.map((oran) => ({ ad: M('bg.kdv-oran', { oran }), tutar: kurusYaz(T.kdvOran[oran] ?? 0, yerel) })),
    ...(T.tevkifat ? [{ ad: M('bg.tevkifat'), tutar: '− ' + kurusYaz(T.tevkifat, yerel) }] : []),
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
export const kalemNetYaz = (k: BelgeKalemi, yerel = 'tr-TR'): string => kurusYaz(satirTutar(k).net, yerel)

export const kalemNotu = (k: BelgeKalemi, M: BelgeM): string =>
  [k.alternatif ? M('bg.alternatif') : '', k.opsiyonel ? M('bg.opsiyonel') : '', k.not ?? ''].filter(Boolean).join(' · ')

/** Fiyatsız (dahil, hariç, bedelsiz) satır tutar yerine durumunu yazar. */
export function bedelAdi(bedel: string, M: BelgeM): string {
  if (bedel === 'dahil') return M('bg.bedel-dahil')
  if (bedel === 'haric') return M('bg.bedel-haric')
  return bedel === 'bedelsiz' ? M('bg.bedel-bedelsiz') : bedel
}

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
