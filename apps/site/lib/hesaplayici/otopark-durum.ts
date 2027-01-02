import { mevsimBul, type Mevsim } from './hesap'
import { SINIR, SINIR_ALT } from './hesapla-sinir'
import { KAYNAK } from './kaynak'
import type { Kip, Trafik } from './otopark'
import { katAlani, saftlariUyarla, varsayilanSaftlar, type Fan, type Kat, type RampaKose, type Saftlar, type Sekil } from './otopark-geometri'

/**
 * Otopark kat planı sayfa durumu (TSR-332; şartname HS3-108…HS3-123, HS3-169, HS3-242, HS3-205, HS3-206). Saf modül.
 * Kutular YAZI tutar; `kat` ve `trafik` son geçerli değerdir. Hatalı yazım değeri kırpmaz ve elle yerleşimi silmez; ekran o sırada sonuç yazmaz (HS3-120).
 */
export type OlcuAlani = 'w' | 'b' | 'k1' | 'k2' | 'h' | 'kolon'
export type OtoparkAlani = OlcuAlani | 'c' | 'pay' | 'kanalEn' | 'kanalBoy' | 'hat' | 'dirsek'

/** Sınır dışı kutu: `ust` üst sınır aşıldı, `alt` alt sınırın altında, boş ya da sayı değil. */
export interface GirdiHatasi { tur: 'ust' | 'alt'; sinir: number }
export type Hatalar = Partial<Record<OtoparkAlani | 'toplam', GirdiHatasi>>

/** Kutu aralıkları; üst uçlar `hesapla-sinir.ts`ten (HS3-109, HS3-117, HS3-118). Kol eninin üst ucu ayrıca karşı kenara bağlıdır. */
export const KOL_PAYI = 6
const ARALIK: Readonly<Record<OtoparkAlani, readonly [number, number]>> = {
  w: [15, SINIR.otBoy], b: [12, SINIR.otEn], k1: [KOL_PAYI, SINIR.otEn - KOL_PAYI], k2: [KOL_PAYI, SINIR.otBoy - KOL_PAYI], h: [2.2, SINIR.otYuk], kolon: [4, SINIR.otKolon],
  c: [0, SINIR.jfKap], pay: [SINIR_ALT.jfPay, SINIR.jfPay],
  kanalEn: [0.3, SINIR.otKanal], kanalBoy: [0.3, SINIR.otKanal], hat: [0, SINIR.otHat], dirsek: [0, SINIR.otDirsek],
}

/** Elle yerleşim silinmeden önceki hâl ("Geri al" bir adım). */
interface Anlik { yazi: Record<OtoparkAlani, string>; sekil: Sekil; rampa: RampaKose; kat: Kat; saft: Saftlar; elle: Fan[] }

export interface OtoparkDurumu {
  yazi: Record<OtoparkAlani, string>
  /** null: kutu kat alanını izler (HS3-242) */
  toplam: string | null
  sekil: Sekil
  rampa: RampaKose
  kat: Kat
  trafik: Trafik
  saft: Saftlar
  /** Elle düzenlenmiş yerleşim; null: otomatik */
  elle: Fan[] | null
  /** Seçilen jet fan SKU'su; null ya da listede yoksa ilk öneri */
  sku: string | null
  kip: Kip
  akis: boolean
  detay: boolean
  /** Kullanıcı araç kapasitesini yazdı (HS3-123 notunun ilk cümlesi kalkar); hareket payının hazır değeri kaynaklıdır, örnek sayılmaz */
  trafikElle: boolean
  geri: Anlik | null
}

const KAT0: Kat = { sekil: 'dik', W: 72, B: 40, k1: 18, k2: 26, H: 3, kolon: 8, rampa: 'sa' }
export const OTOPARK_BAS: OtoparkDurumu = {
  yazi: { w: '72', b: '40', k1: '18', k2: '26', h: '3', kolon: '8', c: '100', pay: String(KAYNAK.jfPay.deger), kanalEn: '2', kanalBoy: '1.5', hat: '20', dirsek: '2' },
  toplam: null, sekil: 'dik', rampa: 'sa', kat: KAT0, trafik: { kapasite: 100, pay: KAYNAK.jfPay.deger, mevsim: 'yaz' }, saft: varsayilanSaftlar(KAT0),
  elle: null, sku: null, kip: 'gunluk', akis: true, detay: false, trafikElle: false, geri: null,
}

/** Kutu yazısı → sayı; harf, boş ve yarım yazım null (virgül ya da nokta ondalık). */
export function kutuSayisi(v: string): number | null {
  const s = v.trim().replace(',', '.')
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null
}
const denetle = (v: string, az: number, cok: number): GirdiHatasi | null => {
  const x = kutuSayisi(v)
  return x === null || x < az ? { tur: 'alt', sinir: az } : x > cok ? { tur: 'ust', sinir: cok } : null
}
const oku = (d: Pick<OtoparkDurumu, 'yazi'>, a: OtoparkAlani): number => kutuSayisi(d.yazi[a]) ?? Number.NaN

/** Bütün kutuların hatası. L'de kol eninin üst sınırı karşı kenardan 6 m eksiktir (HS3-111, HS3-112); dikdörtgende kol kutuları denetlenmez. */
export function hatalar(d: OtoparkDurumu): Hatalar {
  const H: Hatalar = {}
  const yaz = (a: OtoparkAlani, cok = ARALIK[a][1]): void => { const h = denetle(d.yazi[a], ARALIK[a][0], cok); if (h !== null) H[a] = h }
  for (const a of Object.keys(ARALIK) as OtoparkAlani[]) if (a !== 'k1' && a !== 'k2') yaz(a)
  if (d.sekil === 'l') {
    yaz('k1', (H.b === undefined ? oku(d, 'b') : d.kat.B) - KOL_PAYI)
    yaz('k2', (H.w === undefined ? oku(d, 'w') : d.kat.W) - KOL_PAYI)
  }
  if (d.toplam !== null) { const h = denetle(d.toplam, katAlani(d.kat), SINIR.otToplam); if (h !== null) H.toplam = h }
  return H
}
const OLCULER: readonly OlcuAlani[] = ['w', 'b', 'k1', 'k2', 'h', 'kolon']
export const olcuHatali = (H: Hatalar): boolean => OLCULER.some((a) => H[a] !== undefined)
/** Hesabı durduran hata: ölçü ya da trafik (HS3-120). Kanal ve toplam alan kutuları yalnız kendi satırlarını boşaltır. */
export const hesapDurur = (H: Hatalar): boolean => olcuHatali(H) || H.c !== undefined || H.pay !== undefined
/** Yönetmelik cümlesinin kıyas alanı; kutu hatalıysa null (ekranda "–"). */
export const toplamAlan = (d: OtoparkDurumu, H: Hatalar): number | null => (H.toplam !== undefined ? null : d.toplam === null ? katAlani(d.kat) : kutuSayisi(d.toplam))
export function egzozKanali(d: OtoparkDurumu, H: Hatalar): { en: number; boy: number; hat: number; dirsek: number } | null {
  if (H.kanalEn ?? H.kanalBoy ?? H.hat ?? H.dirsek) return null
  return { en: oku(d, 'kanalEn'), boy: oku(d, 'kanalBoy'), hat: oku(d, 'hat'), dirsek: oku(d, 'dirsek') }
}

/** Kutulardaki geçerli ölçüyü kata işler. Ölçü değiştiyse yerleşim yeniden dizilir ve bir adım geri alma saklanır; kolon aralığı ve rampa yerleşimi bozmaz. */
function katiIsle(d: OtoparkDurumu, onceki: OtoparkDurumu): OtoparkDurumu {
  if (olcuHatali(hatalar(d))) return d
  const l = d.sekil === 'l'
  const kat: Kat = {
    sekil: d.sekil, W: oku(d, 'w'), B: oku(d, 'b'), H: oku(d, 'h'), kolon: oku(d, 'kolon'), rampa: d.rampa,
    k1: l ? oku(d, 'k1') : d.kat.k1, k2: l ? oku(d, 'k2') : d.kat.k2,
  }
  const e = d.kat, sekilDegisti = kat.sekil !== e.sekil
  if (!sekilDegisti && kat.W === e.W && kat.B === e.B && kat.H === e.H && kat.k1 === e.k1 && kat.k2 === e.k2) return { ...d, kat }
  const saft = sekilDegisti ? varsayilanSaftlar(kat) : saftlariUyarla(d.saft, e, kat)
  const geri: Anlik | null = d.elle === null ? d.geri : { yazi: gecerliYazi(onceki), sekil: e.sekil, rampa: e.rampa, kat: e, saft: d.saft, elle: d.elle }
  return { ...d, kat, saft, elle: null, geri }
}
/** Geri dönülecek yazılar: ölçü kutuları son geçerli kattan yazılır (yarım yazım geri gelmez). */
const gecerliYazi = (d: OtoparkDurumu): OtoparkDurumu['yazi'] => ({ ...d.yazi, w: String(d.kat.W), b: String(d.kat.B), k1: String(d.kat.k1), k2: String(d.kat.k2), h: String(d.kat.H), kolon: String(d.kat.kolon) })

/** Kutulardaki geçerli kapasite ve payı hesaba işler; biri hatalıysa son geçerli değer durur. */
function trafigiIsle(d: OtoparkDurumu): OtoparkDurumu {
  const H = hatalar(d)
  return H.c === undefined && H.pay === undefined ? { ...d, trafik: { ...d.trafik, kapasite: oku(d, 'c'), pay: oku(d, 'pay') } } : d
}

export type OtoparkEylemi =
  | { t: 'yaz'; alan: OtoparkAlani; deger: string }
  | { t: 'toplam'; deger: string }
  | { t: 'sekil'; sekil: Sekil }
  | { t: 'rampa'; rampa: RampaKose }
  | { t: 'saft'; hangi: keyof Saftlar; x: number; y: number }
  | { t: 'fanlar'; fanlar: Fan[] }
  | { t: 'diz' } | { t: 'geri' }
  | { t: 'model'; sku: string }
  | { t: 'mevsim'; mevsim: Mevsim }
  | { t: 'kip'; kip: Kip }
  | { t: 'akis' }
  | { t: 'detay'; acik: boolean }

export function otoparkIndirge(d: OtoparkDurumu, e: OtoparkEylemi): OtoparkDurumu {
  switch (e.t) {
    case 'yaz': {
      const y: OtoparkDurumu = { ...d, yazi: { ...d.yazi, [e.alan]: e.deger } }
      if (e.alan === 'c' || e.alan === 'pay') return trafigiIsle({ ...y, trafikElle: d.trafikElle || e.alan === 'c' })
      return (OLCULER as readonly string[]).includes(e.alan) ? katiIsle(y, d) : y
    }
    case 'toplam': return { ...d, toplam: e.deger }
    case 'sekil': {
      if (e.sekil === d.sekil) return d
      const kis = (v: string, cok: number): string => { const x = kutuSayisi(v); return x === null || x < KOL_PAYI ? String(KOL_PAYI) : x > cok ? String(cok) : v }
      const yazi = e.sekil === 'l' ? { ...d.yazi, k1: kis(d.yazi.k1, d.kat.B - KOL_PAYI), k2: kis(d.yazi.k2, d.kat.W - KOL_PAYI) } : d.yazi
      return katiIsle({ ...d, sekil: e.sekil, yazi }, d)
    }
    case 'rampa': return { ...d, rampa: e.rampa, kat: { ...d.kat, rampa: e.rampa } }
    case 'saft': return { ...d, saft: { ...d.saft, [e.hangi]: { x: e.x, y: e.y } } }
    case 'fanlar': return { ...d, elle: e.fanlar, geri: null }
    case 'diz': return { ...d, elle: null, geri: null }
    case 'geri': return d.geri === null ? d : { ...d, ...d.geri, geri: null }
    case 'model': return { ...d, sku: e.sku }
    case 'mevsim': return { ...d, trafik: { ...d.trafik, mevsim: e.mevsim } }
    case 'kip': return { ...d, kip: e.kip }
    case 'akis': return { ...d, akis: !d.akis }
    case 'detay': return { ...d, detay: e.acik }
  }
}

const RAMPALAR: readonly RampaKose[] = ['sa', 'su', 'ga', 'gu']
const ADRES_ALANI: ReadonlyArray<readonly [string, OtoparkAlani]> = [['w', 'w'], ['b', 'b'], ['k1', 'k1'], ['k2', 'k2'], ['h', 'h'], ['kolon', 'kolon'], ['kap', 'c'], ['pay', 'pay']]

/** HS3-205, HS3-206: adres parametreleri yalnız ilk yüklemede okunur. Sınır dışı değer kutuya yazılır (uyarı görünür), tanınmayan değer yok sayılır. */
export function otoparkAdresDurumu(arama: string, taban: OtoparkDurumu = OTOPARK_BAS): OtoparkDurumu {
  const q = new URLSearchParams(arama)
  const yazi = { ...taban.yazi }
  let trafikElle = false
  for (const [ad, alan] of ADRES_ALANI) {
    const v = q.get(ad)
    if (v === null || v === '') continue
    yazi[alan] = v
    if (alan === 'c') trafikElle = true
  }
  const r = q.get('rampa') as RampaKose | null
  let d: OtoparkDurumu = {
    ...taban, yazi, trafikElle, sekil: q.get('sekil') === 'l' ? 'l' : taban.sekil, rampa: r !== null && RAMPALAR.includes(r) ? r : taban.rampa,
    kip: q.get('kip') === 'yangin' ? 'yangin' : taban.kip, detay: q.get('detay') === '1', sku: q.get('model') || null, toplam: q.get('toplam') || null,
    trafik: { ...taban.trafik, mevsim: q.get('mevsim') === null ? taban.trafik.mevsim : mevsimBul(q.get('mevsim')) },
  }
  d = katiIsle({ ...d, kat: { ...d.kat, rampa: d.rampa } }, taban)
  return trafigiIsle(d)
}
