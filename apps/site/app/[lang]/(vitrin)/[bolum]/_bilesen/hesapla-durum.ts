import { PressureLoss } from '@/components/ds/data/basinc'
import type { Dil } from '@/lib/dil'
import { CAPLAR, MEKAN, basCap, hatHesap, ihtiyac, mekanBul, type MekanAnahtari } from '@/lib/hesaplayici/fan-secim'
import type { FanCikis } from '@/lib/hesaplayici/fan-tipler'
import type { HatSatiri } from '@/lib/hesaplayici/hesap'
import { darCapListesi, P_AZAMI, Q_AZAMI, type SecSorgu } from '@/lib/hesaplayici/hesapla-sec'

/**
 * Hesapla aracı: sayfa durumu ve saf yardımcıları (TSR-311 dilim 2b; şartname HS2-8, HS2-11, HS2-12, HS2-22, HS2-23).
 * Kaynak: çizim `app.jsx` satır 54-61 (BAS, olcuBasla, capBasla) ve 64 (adres okuma). Saf modül: sözlüğe, rotaya, ağa ulaşmaz.
 * Sayı alanları metin tutar (kutuya yazılan haliyle; ondalık nokta ya da virgül), ayrıştırma `n`/`sy` ile (fan-secim).
 */
export type Arac = 'fan' | 'perde' | 'jet'
export type Yontem = 'degisim' | 'kaynak'

/** Elle girilen (mekân değişince korunan) alanlar. */
export interface Elle { alan?: boolean; yuk?: boolean; deg?: boolean; cap?: boolean }

export interface Durum {
  arac: Arac
  /** "Detaylı seçim" bölümü açık mı (TSR-325): adreste `detay=1`; eski `gor=muh` bağlantısı da bölümü açık getirir. */
  detay: boolean
  mekan: MekanAnahtari
  yontem: Yontem
  alan: string
  yuk: string
  elle: Elle
  deg: string
  hDebi: string
  cikis: FanCikis
  /** Açık adım: 0 (hiçbiri), 1 ya da 2 */
  adim: number
  /** Seçili model SKU'su; yoksa ilk satır */
  sec: string | null
  /** Ürün grubu süzgeci (dal kimliği) */
  tur: string | null
  formul: boolean
  hepsi: boolean
  hatlar: { kanal: HatSatiri[]; duvar: HatSatiri[] }
  /** Son satır kimliği sayacı */
  sira: number
  hpEn: string
  hpBoy: string
  hpUyg: string
  hpRuz: string
  hpTra: string
  jfTip: string
  jfMod: string
  jfBoy: string
  jfEn: string
  jfYuk: string
  jfKap: string
  jfTra: string
}

/** HS2-11: başlangıç durumu. İlk hat: menfez · yuvarlak Ø200 10 m 2 dirsek 1 giriş/çıkış · panjur; duvar için tek Ø100 satır. */
export const BAS: Durum = {
  arac: 'fan', detay: false, mekan: 'oda', yontem: 'degisim', alan: '20', yuk: '2.7', elle: {}, deg: '6', hDebi: '', cikis: 'kanal', adim: 1, sec: null, tur: null, formul: false, hepsi: false,
  hatlar: {
    kanal: [{ id: 1, tip: 'menfez' }, { id: 2, tip: 'yuvarlak', cap: '200', a: '300', b: '200', boy: '10', dirsek: '2', te: '0', damper: '0', gc: '1' }, { id: 3, tip: 'panjur' }],
    duvar: [{ id: 1, tip: 'yuvarlak', cap: '100', a: '300', b: '200', boy: '0', dirsek: '0', te: '0', damper: '0', gc: '2' }],
  },
  sira: 3,
  hpEn: '1.5', hpBoy: '2.5', hpUyg: 'konfor', hpRuz: 'yok', hpTra: 'orta',
  jfTip: 'otopark', jfMod: 'normal', jfBoy: '50', jfEn: '20', jfYuk: '3', jfKap: '40', jfTra: '100',
}

export const MEKANLAR = Object.keys(MEKAN) as MekanAnahtari[]

/** Ev ve depoda alan (depoda tavan da) hazır sayı almaz, kullanıcıya sorulur; elle girilen sayı mekân değişince korunur (HS2-22). */
const BOS: Readonly<Partial<Record<MekanAnahtari, ReadonlyArray<'alan' | 'yuk'>>>> = { ev: ['alan'], depo: ['alan', 'yuk'] }

export const olcuBasla = (x: Pick<Durum, 'elle' | 'mekan'>): Partial<Pick<Durum, 'alan' | 'yuk'>> => {
  const o: Partial<Pick<Durum, 'alan' | 'yuk'>> = {}
  for (const k of ['alan', 'yuk'] as const) if (!x.elle[k]) o[k] = (BOS[x.mekan] ?? []).includes(k) ? '' : BAS[k]
  return o
}

/** HS2-23: kanal çapı elle değiştirilmediyse mekâna göre başlar (yalnız yuvarlak kanal satırına). */
export const capBasla = (x: Pick<Durum, 'elle' | 'mekan' | 'hatlar'>): Partial<Pick<Durum, 'hatlar'>> =>
  x.elle.cap ? {} : { hatlar: { ...x.hatlar, kanal: x.hatlar.kanal.map((r) => (r.tip === 'yuvarlak' ? { ...r, cap: basCap(x.mekan) } : r)) } }

/** HS2-22: mekân değişimi; seçili model, tür süzgeci ve hat debisi sıfırlanır; yöntem kaynaklı debisi olan mekânda `kaynak`. */
export function mekanDegistir(x: Durum, id: MekanAnahtari): Durum {
  const M = mekanBul(id), eski = mekanBul(x.mekan)
  return { ...x, ...olcuBasla({ ...x, mekan: id }), ...capBasla({ ...x, mekan: id }), mekan: id, sec: null, tur: null, hDebi: '', yontem: M.debi ? 'kaynak' : 'degisim', deg: M.deg || (eski.deg && x.deg === eski.deg ? '6' : x.deg) }
}

const ARAC: readonly string[] = ['fan', 'perde', 'jet']
const CIKIS: readonly string[] = ['kanal', 'duvar']

/**
 * HS2-12: adres parametrelerini okur (test ve paylaşım): `arac, mekan, cikis, alan, yuk, deg, cap, adim, formul, detay`; eski `gor=muh` `detay=1` ile aynı (bölüm açık).
 * Yalnız ilk yüklemede okunur; "Detaylı seçim" aç/kapat dışında etkileşimde adres güncellenmez (`detay` `history.replaceState` ile yazılır, HS2-10). Okunan `alan/yuk/deg/cap` "elle girildi" sayılır. Bilinmeyen değer yok sayılır (çizim doğrulamazdı; adres çubuğundan gelir).
 */
export function adresDurumu(arama: string, taban: Durum = BAS): Durum {
  const q = new URLSearchParams(arama)
  const o: Durum = { ...taban }
  const arac = q.get('arac'), mekan = q.get('mekan'), cikis = q.get('cikis')
  if (arac && ARAC.includes(arac)) o.arac = arac as Arac
  if (q.get('detay') === '1' || q.get('gor') === 'muh') o.detay = true
  if (cikis && CIKIS.includes(cikis)) o.cikis = cikis as FanCikis
  if (mekan && MEKANLAR.includes(mekan as MekanAnahtari) && mekan !== 'oda') {
    const M = mekanBul(mekan)
    o.mekan = mekan as MekanAnahtari
    if (M.debi) o.yontem = 'kaynak'
    if (M.deg) o.deg = M.deg
  }
  Object.assign(o, olcuBasla(o), capBasla(o))
  for (const k of ['alan', 'yuk', 'deg'] as const) {
    const v = q.get(k)
    if (v) { o[k] = v; o.elle = { ...o.elle, [k]: true } }
  }
  const cap = q.get('cap')
  if (cap && CAPLAR.includes(Number(cap))) {
    o.elle = { ...o.elle, cap: true }
    o.hatlar = { ...o.hatlar, [o.cikis]: o.hatlar[o.cikis].map((r) => (r.tip === 'yuvarlak' ? { ...r, cap } : r)) }
  }
  const adim = Number(q.get('adim'))
  if (q.get('adim') && Number.isInteger(adim) && adim >= 0 && adim <= 2) o.adim = adim
  if (q.get('formul')) o.formul = true
  return o
}

/** "Yaklaşık her X dakikada": 60 ÷ değişim; 10'dan küçük ve tam değilse 1 ondalık (HS2-28). */
export const dakikaOndalik = (dk: number): number => (dk < 10 && dk % 1 ? 1 : 0)

/** `**kalın**` işaretli yazıyı parçalara böler: çift sayılı parçalar düz, tek sayılı parçalar kalın. */
export const zenginParcala = (s: string): string[] => s.split('**')

/** Geçerli çıkışın hat satırlarını `f` ile günceller (kanal ve duvar hatları ayrı tutulur, HS2-11). */
export const hatGuncelle = (x: Pick<Durum, 'cikis' | 'hatlar'>, f: (L: HatSatiri[]) => HatSatiri[]): Durum['hatlar'] =>
  x.cikis === 'kanal' ? { ...x.hatlar, kanal: f(x.hatlar.kanal) } : { ...x.hatlar, duvar: f(x.hatlar.duvar) }

/** Yazı tutan (kutuya yazılan ya da seçilen) durum alanları. */
export type MetinAlani = 'alan' | 'yuk' | 'deg' | 'hDebi' | 'hpEn' | 'hpBoy' | 'hpUyg' | 'hpRuz' | 'hpTra' | 'jfTip' | 'jfMod' | 'jfBoy' | 'jfEn' | 'jfYuk' | 'jfKap' | 'jfTra'

/** Tek yazı alanını yazar; seçili model sıfırlanır; ölçü alanları "elle girildi" sayılır (HS2-22). */
export function alanYaz(x: Pick<Durum, 'elle'>, k: MetinAlani, v: string): Partial<Durum> {
  const o: Partial<Durum> = { sec: null }
  o[k] = v
  if (k === 'alan' || k === 'yuk' || k === 'deg') o.elle = { ...x.elle, [k]: true }
  return o
}

/**
 * Fan önerisi sorgusu (uç ve istemcinin ortak anahtarı): ihtiyaç ve hat hesabından türetilir; debi yoksa ya da araç fan değilse null.
 * Sunucu varsayılan durum için aynı işlevle ilk öneriyi hesaplar (HS2-5), istemci aynı anahtarla önbelleği bulur.
 * `alt`: daha dar çap ipucu için denenecek çaplar ve o çaptaki hat direnci (HS2-33).
 */
export function fanSorgusu(s: Durum, dil: Dil): SecSorgu | null {
  if (s.arac !== 'fan') return null
  const I = ihtiyac(s)
  const Q = I.HQ
  if (!Q) return null
  const hat = s.hatlar[s.cikis]
  const hesap = hatHesap(PressureLoss, hat, Q)
  /* Uç en çok üç ondalık kabul eder (hat debisine 123,4567 yazılabilir): istemci yuvarlar. Uç sınırını aşan değer sorulmaz (`fanSinirAsimi` uyarıyı gösterir). */
  const q = yuvarla3(Q), p = yuvarla3(hesap.P)
  if (!(q > 0) || q > Q_AZAMI || p > P_AZAMI) return null
  const yuvarlak = hat.find((r) => r.tip === 'yuvarlak')
  const cap = yuvarlak?.cap ? yuvarlak.cap : null
  const alt = s.cikis === 'kanal' && cap !== null
    ? darCapListesi(hat, Number(cap), Q, (L, qq) => { const r = hatHesap(PressureLoss, L, qq); return { P: yuvarla3(r.P), hizli: r.satir.some((x) => x.hizli) } })
    : []
  return { dil, q, p, kul: I.M.kul, cikis: s.cikis, cap: cap === null ? null : Number(cap), tur: s.tur, alt }
}

const yuvarla3 = (x: number): number => Math.round(x * 1000) / 1000

/**
 * Debi ya da basınç, önerinin kabul ettiği üst sınırı (1.000.000) aşıyor mu: aşıyorsa uç soru sorulmaz ve gövde `ha.debi-sinir` uyarısını gösterir
 * ("yüklenemedi" değil). Fan dışı araçta ve debi yoksa false.
 */
export function fanSinirAsimi(s: Durum): boolean {
  if (s.arac !== 'fan') return false
  const Q = ihtiyac(s).HQ
  if (!Q) return false
  return yuvarla3(Q) > Q_AZAMI || yuvarla3(hatHesap(PressureLoss, s.hatlar[s.cikis], Q).P) > P_AZAMI
}
