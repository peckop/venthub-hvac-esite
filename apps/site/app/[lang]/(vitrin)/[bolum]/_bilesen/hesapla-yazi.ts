import type { HatAgaci } from '@/lib/hesaplayici/hat-agaci'
import type { HatSatiri } from '@/lib/hesaplayici/hesap'
import { kanalMi, type MekanAnahtari } from '@/lib/hesaplayici/fan-secim'
import type { SecSatir } from '@/lib/hesaplayici/hesapla-sec'
import type { FanSahneMetin } from './hesapla-sahne-fan'
import type { JetSahneMetin } from './hesapla-sahne-jet'
import type { PerdeSahneMetin } from './hesapla-sahne-perde'
import type { FanEgriIsaretMetin } from '@/components/ds/data/FanEgri'
import { bagla, type HesaplaMetinFn } from './hesapla-ortak'

/**
 * Hesapla aracı: sözlükten kurulan cümleler (TSR-311 dilim 2b; şartname HS2-28, 34, 49, 53, 69, 76, 77, 79). Saf modül: metin `A` ile gelir,
 * sayı biçimi `f0`. Kullanıcıya görünen düz yazı BURADA DA YOKTUR; yalnız birleştirme işaretleri ("·", ", ") ve birimler kodda durur.
 */
export type Bicim = (x: number | null | undefined, ondalik?: number) => string

/** Yüzde yazımı dile göre: TR "%45", EN "45%". */
export const yuzdeYaz = (dil: 'TR' | 'EN', n: number | string): string => (dil === 'EN' ? `${n}%` : `%${n}`)

export const mekanAdi = (A: HesaplaMetinFn, m: MekanAnahtari): string => A('ha.mekan-' + m)
export const odaAdi = (A: HesaplaMetinFn, m: MekanAnahtari): string => A('ha.oda-' + m)
export const icinMetni = (A: HesaplaMetinFn, kul: string | null): string => (kul ? A('ha.icin-' + kul) : '')

/** HS2-34: ihtiyaç girilmediyse metin; ticari mutfakta davlumbaz debisi istenir (TSR-336). */
export const ihtiyacMetni = (A: HesaplaMetinFn, m: MekanAnahtari, davlumbaz = false): string => A(davlumbaz ? 'ha.iht-davlumbaz' : m === 'ev' ? 'ha.iht-ev' : m === 'depo' ? 'ha.iht-depo' : 'ha.iht-diger')

/**
 * Bölünmeyen boşluk (U+00A0): sayı ile birimi ("10 V", "39,7 dB(A), 3 m") ve "en düşük/yüksek", "lowest/highest speed" ikilisini satır sonunda ayırmaz
 * (TSR-320). Yalnız boşluk türünü değiştirir; sözlük metni aynı kalır.
 */
export { bagla }

/** HS2-76: hız adı ("4 V kumandada", "en düşük devirde"); yön adı ve tek eğri için null. */
export function hizSade(A: HesaplaMetinFn, s: SecSatir): string | null {
  if (s.hiz.volt) return bagla(A('ha.hiz-volt', { v: s.hiz.volt }))
  if (s.hiz.sira) return bagla(A('ha.hiz-' + s.hiz.sira))
  return null
}

const yuzdeFazla = (r: number): number => Math.round((r - 1) * 100)

/** Seçili model bandındaki cümle (çizim `neden`). */
export function nedenCumle(A: HesaplaMetinFn, f0: Bicim, s: SecSatir): string {
  const f = yuzdeFazla(s.r)
  const h = hizSade(A, s)
  return A(f > 0 ? 'ha.neden-sade' : 'ha.neden-sade-tam', { hiz: h ? ' ' + h : '', q: f0(s.q), f })
}

/** Model kartındaki cümle (çizim `kartYazi`). */
export function kartCumle(A: HesaplaMetinFn, f0: Bicim, s: SecSatir): string {
  const f = yuzdeFazla(s.r), h = hizSade(A, s)
  return A(f > 0 ? 'ha.kart-sade' : 'ha.kart-sade-tam', { q: f0(s.q), hiz: h ? ', ' + h : '', f })
}

export const tipAdi = (A: HesaplaMetinFn, s: Pick<SecSatir, 'tip' | 'dal'>): string => (s.tip ? A('ha.tip-' + s.tip) : (s.dal ?? ''))

/** Kartın ayırt eden parçaları (HS2-77): tip, ağız, ses, güç; kayıtsız alan yazılmaz. */
export function ayirtParcalari(A: HesaplaMetinFn, f0: Bicim, s: SecSatir): string[] {
  return [
    tipAdi(A, s),
    s.agiz ? A('ha.agiz', { cap: f0(s.agiz) }) : null,
    s.ses != null ? bagla(f0(s.ses, 1) + ' dB(A), 3 m') : null,
    s.guc != null ? bagla(f0(s.guc, s.guc < 100 ? 1 : 0) + ' W') : null,
  ].filter((x): x is string => !!x)
}

/** Koşullu mekân uyarısı (çizim `uygYazi`): kayıt "koşullu" ise. Kaydı olmayan seri için ayrı not (`mekanKaydiYok`). */
export const kosulluYazi = (A: HesaplaMetinFn, s: SecSatir, icin: string): string | null => (s.uyg === 'kosullu' && icin ? A('ha.kosullu') : null)
export const mekanKaydiYok = (A: HesaplaMetinFn, s: SecSatir, icin: string): string | null => (s.kayitYok && icin ? A('ha.mekan-kaydi-yok') : null)

/** Hat satırının payı etiketi (çizim `el`). Kollu hatta (`kollu`) ana kanal, kol ve ara kanal ayrı adlanır (TSR-336). */
export function parcaAdi(A: HesaplaMetinFn, r: HatSatiri, cikis: 'kanal' | 'duvar', kollu = false): string {
  if (!kanalMi(r)) return A('ds.bk-el-' + r.tip).replace(' (BDD)', '')
  if (r.tip === 'yuvarlak') return A(cikis === 'duvar' ? 'ha.pay-duvar' : r.parca === 'kol' ? 'ha.pay-kol' : r.parca === 'ara' ? 'ha.pay-ara' : kollu ? 'ha.pay-ana' : 'ha.pay-kanal', { cap: r.cap || '–' })
  return A('ha.pay-dik', { a: r.a || '–', b: r.b || '–' })
}

export const kolluMu = (hat: readonly HatSatiri[]): boolean => hat.some((r) => r.parca === 'kol')

/** Hattın iki satırlık özeti (adım 2 ve çizim): menfez ya da davlumbaz · kanal çapları. */
export function hatOzeti(A: HesaplaMetinFn, agac: HatAgaci, kan: HatSatiri | undefined): string[] {
  const { menfez: m, satirlar } = agac, kol = satirlar.find((r) => r.parca === 'kol')
  return [
    m ? A('ha.oz-menfez', { n: m.n, en: m.boy.en, boy: m.boy.boy }) : agac.davlumbaz ? A('ds.bk-el-davlumbaz') : null,
    kan ? parcaAdi(A, kan, 'kanal', kol !== undefined) + (kol ? ' · ' + A('ha.oz-kol', { cap: kol.cap || '–' }) : '') : null,
  ].filter((x): x is string => x !== null)
}

/** Hız yazımı: tam sayıysa ondalıksız. */
export const hizYaz = (f0: Bicim, v: number): string => f0(v, v % 1 ? 1 : 0)

/** HS2-49: pay cümlesi. */
export function payCumlesi(A: HesaplaMetinFn, f0: Bicim, hat: readonly HatSatiri[], yuzler: readonly number[], P: number, cikis: 'kanal' | 'duvar'): string | null {
  if (!(P > 0)) return null
  if (cikis === 'duvar') return A('ha.pay-c-duvar', { p: f0(P) })
  const elPay = yuzler.reduce((t, y, i) => t + (hat[i] && kanalMi(hat[i]) ? 0 : y), 0) / 100
  if (elPay > 0.5) {
    const elemanlar = hat.filter((r) => !kanalMi(r))
    return A(elemanlar.length === 2 && hat[0]?.tip === 'menfez' ? 'ha.pay-c-mp' : 'ha.pay-c-genel', { x: f0(elPay * 100) })
  }
  return A('ha.pay-c-kanal', { x: f0((1 - elPay) * 100) })
}

export const fanSahneMetni = (A: HesaplaMetinFn, dil: 'TR' | 'EN', etiket: string): FanSahneMetin => ({
  etiket, menfez: A('ha.s-menfez'), panjur: A('ha.s-panjur'), fan: A('ha.s-fan'), catiFan: A('ha.s-cati-fan'), fanDuvarda: A('ha.s-fan-duvarda', { cap: '{cap}' }),
  olcuGirin: A('ha.s-olcu-girin'), kaynakEtiket: A('ha.s-kaynak', { ad: '{ad}', debi: '{debi}' }), olcuEtiket: A('ha.s-olcu', { a: '{a}', h: '{h}' }), dkdaBir: A('ha.s-dk', { n: '{n}' }),
  dirsek: A('ha.s-dirsek', { n: '{n}' }), kanalYuvarlak: 'Ø{cap} · {boy} m', kanalDikdortgen: '{a}×{b} · {boy} m', yuzde: dil === 'EN' ? '{n}%' : '%{n}', yok: '–',
})

export const perdeSahneMetni = (A: HesaplaMetinFn, etiket: string): PerdeSahneMetin => ({
  etiket, ruzgar: A('ha.s-ruzgar'), cikisHiz: A('ha.s-cikis-hiz'), zeminHiz: A('ha.s-zemin-hiz'), yaklasik: '≈ {n}', olcu: '{en} m × {boy} m',
  olcuAdet: A('ha.s-perde-adet', { en: '{en}', boy: '{boy}', n: '{n}' }),
})

export const jetSahneMetni = (A: HesaplaMetinFn, etiket: string): JetSahneMetin => ({
  etiket, temizHava: A('ha.s-temiz'), cikis: A('ha.s-cikis'), egzoz: A('ha.s-egzoz'), olcu: '{boy} m × {en} m',
  olcuAdet: A('ha.s-jet-adet', { boy: '{boy}', en: '{en}', n: '{n}' }),
  kisa: A('ha.s-jet-kisa'), kisaAralik: A('ha.s-jet-kisa-aralik', { a: '{a}' }), kisaFan: A('ha.s-jet-kisa-fan', { m: '{m}', n: '{n}' }), kisaBos: A('ha.s-jet-kisa-bos', { m: '{m}' }),
})

export const egriIsaretMetni = (A: HesaplaMetinFn): FanEgriIsaretMetin => ({ ihtiyac: A('ha.egri-ihtiyac'), calisma: A('ha.egri-calisma'), hatDirenci: A('ha.egri-hat'), uygunAralik: A('ha.egri-aralik') })

/** Cümlenin ilk harfini büyütür (dile göre). */
export const buyukHarf = (s: string, dil: 'TR' | 'EN'): string => s.charAt(0).toLocaleUpperCase(dil === 'EN' ? 'en-GB' : 'tr-TR') + s.slice(1)
