/**
 * Hesapla sayfası saf hesabı (TSR-166, şartname HS-108…HS-115; prototip `templates/hesapla/Hesapla.dc.html` satır 112-124, 138-139 ve
 * `templates/_kart/hesap-arac.js` satır 56-175). Formül gövdesi, sabit, yuvarlama ve birim prototipten AYNEN taşındı; yalnız tip eklendi. İstisna: hava perdesi (TSR-338, MVZ-43 yöntemi).
 * Basınç kaybı formülü (kanal, hat) `components/ds/data/basinc.ts`'te tek kopya; burada yalnız sayfaya bağlanışı var (H:116-124).
 * Saf modül: sözlüğe, rotaya, ağa ulaşmaz; sunucuda ve istemcide koşar. Üretici verisi parametre gelir (yoksa öneri "model verisi okunamadı").
 */
import { ELEMAN_PA, hatKaybi, type HatParca } from '@/components/ds/data/basinc'
import { KAYNAK, type KaynakAnahtar } from './kaynak'
import { SINIR, SINIR_ALT, sinirAsti, type SinirAlani } from './hesapla-sinir'
import type { Fan } from './otopark-geometri'
import { kritikHizKennedy, kritikHizLi, tunelKaybi, yanginGucuBul, type TunelKaybi } from './tunel'

/* ——— Ortak yardımcılar (HS-108, HA:56-57, 61-62) ——— */
const k = (a: KaynakAnahtar): number => KAYNAK[a].deger ?? Number.NaN
/** ornek: kaynakta yalnız örnek girdi → yaklaşık. */
export const kaynaksiz = (L: readonly KaynakAnahtar[]): boolean => L.some((a) => {
  const K: { kaynak: string | null; ornek?: boolean } = KAYNAK[a]
  return !K.kaynak || K.ornek === true
})
export const sayi = (v: unknown): number | null => {
  const x = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.'))
  return isFinite(x) ? x : null
}
export const yuv = (x: number, n = 0): number => { const p = Math.pow(10, n); return Math.round(x * p) / p }
/** `n(v)`: değer > 0 ya da null (H:112). */
export const pozitif = (v: unknown): number | null => {
  const x = parseFloat(String(v || '').replace(',', '.'))
  return isFinite(x) && x > 0 ? x : null
}
/** `sy(v)`: değer ≥ 0 ya da 0 (H:117). */
export const sifirdanBuyuk = (v: unknown): number => {
  const x = parseFloat(String(v == null ? '' : v).replace(',', '.'))
  return isFinite(x) && x >= 0 ? x : 0
}
/** Sayfa biçimleyicisi `f1`/`fmt` (H:71, H:118): geçersiz → "–". `yer`: TR 'tr-TR', EN 'en-GB'. */
export const sayiYaz = (x: number | null | undefined, yer: string, n = 0): string =>
  x == null || !isFinite(x) ? '–' : x.toLocaleString(yer, { maximumFractionDigits: n, minimumFractionDigits: n })
/** `yk(y, t)`: kaynaksız katsayıya dayanan sonuç "≈ " ile başlar (H:72). */
export const yaklasikYaz = (y: boolean | undefined, t: string): string => (y === true ? '≈ ' : '') + t
export const yerSecimi = (dil: 'TR' | 'EN'): string => (dil === 'EN' ? 'en-GB' : 'tr-TR')
/**
 * Giriş kutusunda görünen sayı yazısı (TSR-328): TR ondalık virgül, EN ondalık nokta. Durumdaki ham yazı değişmez; "2.7" ve "2,7" ikisi de
 * `pozitif`/`sifirdanBuyuk` ile aynı sayıya çözülür. Hesapla kutularının hepsi (Alan, hat tablosu, hat debisi) bu işlevden geçer.
 */
export const girdiYaz = (v: string | null | undefined, dil: 'TR' | 'EN'): string => (v == null ? '' : dil === 'EN' ? v.replace(',', '.') : v.replace('.', ','))

/* ——— Üretici verisi (HV) ——— */
/** `govdeM`: cihazın gerçek boyu (TSR-334; adet, ağız genişliği, çizim, en küçük kapı eni); `motorW`: fan motorunun gücü, en yüksek hızda (TSR-338). */
export interface PerdeModel { sku: string; seri: string; govdeM?: number | undefined; motorW?: number | undefined; debi: number; cikisHiz: number; isitici?: boolean }
export interface JetModel { sku: string; seri: string; itki: number; jetHiz: number; debi: number; sinif: string; ters?: boolean }
export interface HesapVeri {
  perde?: { model?: readonly PerdeModel[] }
  jet?: { model?: readonly JetModel[]; aralik?: { tablo?: readonly (readonly number[])[] } }
}
const hucre = (x: readonly number[], i: number): number => x[i] ?? Number.NaN

/* ——— Hava debisi (HS-109, H:113) ——— */
export interface HavaDebisi { V: number | null; Q: number | null }
export function havaDebisi(alan: unknown, yukseklik: unknown, degisim: unknown): HavaDebisi {
  const a = pozitif(alan), h = pozitif(yukseklik), d = pozitif(degisim)
  const V = a && h ? a * h : null
  const Q = V && d ? Math.ceil(V * d / 5) * 5 : null /* Q = hacim × saatlik hava değişimi, 5'e yuvarlanır */
  return { V, Q }
}

/* ——— Hava perdesi (TSR-338, HS2-131…HS2-135; yöntem MVZ-43: her cihaz kendi debisi ve hızıyla sınanır, kapıya çarpan uygulanmaz) ——— */
/** Cephenin rüzgâra açıklığı (basınç katsayısı Cp). */
export type PerdeCephe = 'korunakli' | 'kismen' | 'acik'
const CEPHE_CP: Readonly<Record<PerdeCephe, KaynakAnahtar>> = { korunakli: 'hpCpKorunakli', kismen: 'hpCpKismen', acik: 'hpCpAcik' }
export const PERDE_CEPHELERI = Object.keys(CEPHE_CP) as readonly PerdeCephe[]
/** `ic`, `dis` °C; `ruzgar` tasarım rüzgârı m/s; `isitma`: yalnız `true` iken ısıtıcılı modeller aday olur. */
export interface PerdeGirdi { en: unknown; boy: unknown; ic: unknown; dis: unknown; cephe: string; ruzgar: unknown; isitma?: boolean }
export interface PerdeHata { hata: 'hp.hata-olcu' }
/** Rüzgâr sınavı cihazdan bağımsızdır: cephe basıncı (Pa) her cephede, rüzgâr hızı yalnız korunaklı dışındaki cephelerde sınırını geçince perde tek başına yetmez. */
export interface PerdeRuzgar { tur: PerdeCephe; ruzgar: number; basinc: number; yetmez: boolean }
export interface PerdeSonuc {
  hata?: undefined
  /** Zemindeki hedef hız ve payı (±), zeminden 15 cm yukarıda en az hız, m/s */
  hedef: number; pay: number; zeminMin: number
  /** Rüzgâr ya da cephe geçersizse null */
  cephe: PerdeRuzgar | null
  /** `ic`, `dis`: geçersiz ya da sınır dışıysa null */
  girdi: { W: number; H: number; ic: number | null; dis: number | null; isitma: boolean }
}

/** Montaj yüksekliğine göre zemindeki hedef hız, m/s. */
export const zeminHedefi = (H: number): number => k(H < 2.5 ? 'hpHedefAlcak' : H <= 4.2 ? 'hpHedefOrta' : 'hpHedefYuksek')
/** Kuru havanın yoğunluğu, kg/m³ (`t` °C, deniz seviyesi). */
export const havaYogunlugu = (t: number): number => k('hpHavaSabit') / (273.15 + t)
/** Ağızdan `x` m uzakta jet hızı, m/s; ağza çok yakında çıkış hızını aşmaz. */
const jetHizi = (u0: number, b0: number, x: number): number => Math.min(u0, k('hpJetKp') * u0 * Math.sqrt(b0 / x))
/** Kutunun kendi aralığındaki sayı; boş, harf ya da sınır dışı → null. */
const aralikta = (a: 'hpIc' | 'hpDis' | 'hpVw', v: unknown): number | null => {
  const x = sayi(v)
  return x !== null && x >= SINIR_ALT[a] && x <= SINIR[a] ? x : null
}

const ruzgarSinavi = (cephe: string, hiz: unknown): PerdeRuzgar | null => {
  const tur = PERDE_CEPHELERI.find((c) => c === cephe), v = aralikta('hpVw', hiz)
  if (!tur || v === null) return null
  const p = k(CEPHE_CP[tur]) * 0.5 * k('rho') * v * v
  return { tur, ruzgar: v, basinc: yuv(p, 1), yetmez: p > k('hpBasincMax') || (tur !== 'korunakli' && v > k('hpRuzgarMax')) }
}

/** Kapı tarafı: hedef hız ve rüzgâr sınavı. Cihaz tarafı `perdeOner()`'dedir. */
export const perde = (g: PerdeGirdi): PerdeSonuc | PerdeHata => {
  const W = sayi(g.en), H = sayi(g.boy)
  if (W === null || H === null || !(W >= SINIR_ALT.hpEn && W <= SINIR.hpEn && H >= SINIR_ALT.hpBoy && H <= SINIR.hpBoy)) return { hata: 'hp.hata-olcu' } /* sınırlar hesapla-sinir.ts'te; en alt ucu en kısa cihazın boyu (TSR-334) */
  return {
    hedef: zeminHedefi(H), pay: k('hpHedefPay'), zeminMin: k('hpZeminMin'), cephe: ruzgarSinavi(g.cephe, g.ruzgar),
    girdi: { W, H, ic: aralikta('hpIc', g.ic), dis: aralikta('hpDis', g.dis), isitma: g.isitma === true },
  }
}

export type PerdeHukum = 'yeter' | 'sinirda' | 'yetmez'
/** Kapıda sınanmış cihaz. `agizM`: katalogdan türetilmiş ağız genişliği b0; `hiz15`: zeminden 15 cm yukarıdaki hız; `dm`: sapma modülü (gösterge); `guc`: toplam motor gücü. */
export interface PerdeCihaz extends PerdeModel {
  govdeM: number; n: number; toplamDebi: number; agizM: number; zeminHiz: number; hiz15: number; hukum: PerdeHukum; dm: number | null; guc: number | null
}
/** `liste`: yeten ve sınırdaki cihazlar, öneri sırasıyla. `enYakin`: listenin ilki; liste boşsa zemine en hızlı ulaşan ("yetmez" hükmüyle gösterilir, önerilmez). */
export interface PerdeOneri { yok: 'hp.oner-girdi' | 'hp.oner-veri' | 'hp.oner-yuksek' | 'ha.perde-yok' | null; liste: PerdeCihaz[]; enYakin: PerdeCihaz | null }

/** Sapma modülü Dm = ρ0·b0·u0² / (g·H²·Δρ); ρ0 sıcak tarafın havasıdır (cihaz orada durur). Sıcaklık eksikse ya da fark yoksa null. */
const sapmaModulu = (u0: number, b0: number, { H, ic, dis }: PerdeSonuc['girdi']): number | null => {
  if (ic === null || dis === null || ic === dis) return null
  const sicak = havaYogunlugu(Math.max(ic, dis)), soguk = havaYogunlugu(Math.min(ic, dis))
  return yuv(sicak * b0 * u0 * u0 / (9.81 * H * H * (soguk - sicak)), 2)
}

export const perdeOner = (s: PerdeSonuc | PerdeHata | null, veri: HesapVeri | null): PerdeOneri => {
  if (!s || s.hata !== undefined) return { yok: 'hp.oner-girdi', liste: [], enYakin: null }
  const { W, H, isitma } = s.girdi, yuksek = H > k('hpMontajMax')
  const aday = (veri?.perde?.model ?? []).flatMap((m): PerdeCihaz[] => {
    if (!m.govdeM || (m.isitici === true) !== isitma) return []
    const n = Math.ceil(W / m.govdeM - 1e-9), b0 = m.debi / 3600 / (m.cikisHiz * m.govdeM)
    const v = yuv(jetHizi(m.cikisHiz, b0, H), 2) /* hüküm ekranda görünen sayıyla verilir */
    const hukum: PerdeHukum = yuksek || v < s.hedef - s.pay ? 'yetmez' : v >= s.hedef + s.pay ? 'yeter' : 'sinirda'
    return [{ ...m, govdeM: m.govdeM, n, toplamDebi: n * m.debi, agizM: b0, zeminHiz: v, hiz15: yuv(jetHizi(m.cikisHiz, b0, H - 0.15), 2), hukum, dm: sapmaModulu(m.cikisHiz, b0, s.girdi), guc: m.motorW ? n * m.motorW : null }]
  })
  const enHizli = [...aday].sort((a, b) => b.zeminHiz - a.zeminHiz || a.n - b.n)[0]
  if (!enHizli) return { yok: 'hp.oner-veri', liste: [], enYakin: null }
  const sira = (c: PerdeCihaz): number => (c.hukum === 'yeter' ? 0 : 1)
  const liste = aday.filter((c) => c.hukum !== 'yetmez').sort((a, b) => sira(a) - sira(b) || a.n - b.n || a.n * a.govdeM - b.n * b.govdeM)
  return { yok: yuksek ? 'hp.oner-yuksek' : liste.length ? null : 'ha.perde-yok', liste, enYakin: liste[0] ?? enHizli }
}

/* ——— Jet fan (HS-113, HA:113-152) ——— */
export interface JetGirdi { tip: string; mod: string; boy: unknown; en: unknown; yukseklik: unknown; kapasite: unknown
  /** Yalnız tünel: saatlik trafik */
  trafik: unknown
  /** Yalnız otopark: pik saatte hareket eden araç, kapasitenin yüzdesi; mevsim salım satırını seçer */
  pay: unknown; mevsim: string
  /** Yalnız tünel: yangın gücü, MW (duman; `YANGIN_GUCLERI`) ve dışarıdan karşı basınç, Pa (boş = 0) */
  guc: unknown; karsi: unknown
}
export interface JetHata { hata: 'jf.hata-olcu' | 'jf.hata-arac' | 'ha.hata-sinir' | 'ha.jet-hata-pay' | 'ha.jet-hata-guc' | 'ha.jet-hata-karsi' }
/** Salım tablosunun iki satırı: yaz 32 °C, kış 0 °C (TSR-340). */
export type Mevsim = 'yaz' | 'kis'
export const MEVSIMLER: readonly Mevsim[] = ['yaz', 'kis']
export const mevsimBul = (v: unknown): Mevsim => (v === 'kis' ? 'kis' : 'yaz')
const SALIM: Readonly<Record<Mevsim, { sicak: KaynakAnahtar; soguk: KaynakAnahtar }>> = {
  yaz: { sicak: 'jfEmisyonSicak', soguk: 'jfEmisyonSoguk' }, kis: { sicak: 'jfEmisyonSicakKis', soguk: 'jfEmisyonSogukKis' },
}
export interface JetSonuc {
  hata?: undefined
  hacim: number; alan: number; kesit: number; debi: number; debiAlan: number; debiCo: number; debiDuman: number
  belirleyen: 'duman' | 'alan' | 'co'
  ach: number; hiz: number; itki: number; aracSayisi: number; anaFanDebi: number
  uyari: Array<'jf.uy-hiz' | 'ha.jet-uy-alt' | 'jf.uy-kapasite'>
  kurulum: number
  yaklasik: { debi: boolean; debiCo: boolean; ach: boolean; hiz: boolean; itki: boolean; aracSayisi: boolean }
  girdi: { tip: 'tunel' | 'otopark'; mod: 'duman' | 'normal'; L: number; W: number; H: number; C: number; T: number; pay: number; mevsim: Mevsim; MW: number; karsi: number }
  /** Tünelde duman: kritik hızın ana (Li) ve yan (Kennedy) değeri, m/s; öbür durumlarda null */
  kritik: { li: number; kennedy: number } | null
  /** Tünelde fanların yendiği basınç, Pa; `yanginVarsayim`: yangın kaybı bir üst güç noktasından alındı. Otoparkta null */
  kayip: (TunelKaybi & { yanginVarsayim: boolean }) | null
}

/** CO üretiminden (g/saat) sınır derişimi aşmayan temiz hava debisi, m³/saat. */
const coDebisi = (gco: number): number => gco * 1000 / ((k('jfCoSinir') - k('jfCoDis')) * k('jfPpmMg'))

/**
 * Otopark çekirdeği (TSR-332, HS3-127, HS3-128): alan ve hava kesiti dışarıdan verilir, sonuç YUVARLANMAZ. `jet()` (boy × en) ve kat planı (`otopark.ts`, L kat)
 * aynı çekirdeği okur; formül tek yerdedir. `jet()`'in kendi yuvarlaması değişmez (`jet-donmus.test.ts`). Çalışan araç N = pay × kapasite (TSR-340, MVZ-44).
 */
export interface OtoparkCekirdekGirdi { alan: number; yukseklik: number; kesit: number; kapasite: number; pay: number; mevsim: Mevsim; duman: boolean }
export interface OtoparkCekirdek { hacim: number; Qalan: number; Qco: number; Qduman: number; Q: number; belirleyen: 'duman' | 'alan' | 'co'; u: number; ach: number; itki: number; nArac: number }
export const otoparkCekirdegi = ({ alan, yukseklik, kesit, kapasite, pay, mevsim, duman }: OtoparkCekirdekGirdi): OtoparkCekirdek => {
  const hacim = alan * yukseklik
  const nArac = (kapasite * pay) / 100, cikis = nArac * k('jfCikisPay'), giris = nArac - cikis, salim = SALIM[mevsim]
  const Qalan = alan * k('jfAlanDebi'), Qduman = duman ? hacim * k('jfDumanAch') : 0
  const Qco = coDebisi((giris * k(salim.sicak) + cikis * k(salim.soguk)) * k('jfIsletmeSure'))
  const Q = Math.max(Qalan, Qco, Qduman), u = Q / 3600 / kesit
  return { hacim, Qalan, Qco, Qduman, Q, belirleyen: Q === Qduman && duman ? 'duman' : Q === Qalan ? 'alan' : 'co', u, ach: Q / hacim, itki: k('rho') * (Q / 3600) * u, nArac }
}

export const jet = (g: JetGirdi): JetSonuc | JetHata => {
  const L = sayi(g.boy), W = sayi(g.en), H = sayi(g.yukseklik), C = sayi(g.kapasite), tunel = g.tip === 'tunel', duman = g.mod === 'duman'
  /* Öbür uygulamanın kutusu ekranda yoktur: değeri okunmaz, hesabı durdurmaz */
  const T = tunel ? sayi(g.trafik) : null, pay = tunel ? null : sayi(g.pay), karsi = tunel && String(g.karsi ?? '').trim() !== '' ? sayi(g.karsi) : 0
  if (L === null || W === null || H === null || !(L > 0 && W > 0 && H > 0)) return { hata: 'jf.hata-olcu' }
  /* TSR-330: üst sınırı aşan girdi kırpılmaz, hesaba girmez (kutu yanında "En çok …" çıkar) */
  const sinirli: ReadonlyArray<readonly [SinirAlani, number | null]> = [['jfBoy', L], ['jfEn', W], ['jfYuk', H], ['jfKap', C], ['jfTra', T], ['jfPay', pay], ['jfKarsi', karsi]]
  if (sinirli.some(([a, x]) => sinirAsti(a, x))) return { hata: 'ha.hata-sinir' }
  /* prototip: `null >= 0` doğru çıkar, boş ya da sayı olmayan kapasite/trafik 0 sayılır (HS-94); yalnız negatif hata verir */
  const Cn = C ?? 0, Tn = T ?? 0
  if (!(Cn >= 0 && Tn >= 0)) return { hata: 'jf.hata-arac' }
  if (!tunel && (pay === null || pay < SINIR_ALT.jfPay)) return { hata: 'ha.jet-hata-pay' }
  if (karsi === null || karsi < SINIR_ALT.jfKarsi) return { hata: 'ha.jet-hata-karsi' }
  const yangin = tunel && duman ? yanginGucuBul(g.guc) : null
  if (tunel && duman && yangin === null) return { hata: 'ha.jet-hata-guc' }
  const mevsim = mevsimBul(g.mevsim), payi = pay ?? 0
  const V = L * W * H, Af = L * W, Ak = W * H
  let kritik: JetSonuc['kritik'] = null, kayip: JetSonuc['kayip'] = null
  const kul: KaynakAnahtar[] = ['jfCoSinir', 'jfPpmMg', 'jfCoDis', tunel ? 'jfEmisyonSicak' : SALIM[mevsim].sicak]
  let Qalan = 0, Qduman = 0, nArac: number, Qco: number, Q: number, u: number, ach: number, itki: number, kurulum: KaynakAnahtar, belirleyen: JetSonuc['belirleyen']
  if (!tunel) {
    ({ nArac, Qalan, Qduman, Qco, Q, u, ach, itki, belirleyen } = otoparkCekirdegi({ alan: Af, yukseklik: H, kesit: Ak, kapasite: Cn, pay: payi, mevsim, duman }))
    kul.push(SALIM[mevsim].soguk, 'jfIsletmeSure', 'jfCikisPay', 'jfAlanDebi')
    if (duman) kul.push('jfDumanAch')
    kurulum = 'jfKurulumOtopark'
  } else {
    const akan = Tn * (L / 1000) / k('jfTrafikHiz'); nArac = Math.max(akan, Cn)
    kul.push('jfTrafikHiz')
    if (yangin !== null) {
      const li = kritikHizLi(yangin.MW, H)
      Qduman = li * Ak * 3600
      kritik = { li: yuv(li, 2), kennedy: yuv(kritikHizKennedy(yangin.MW, H, Ak, yangin.K1), 2) }
      kul.push('jfKritikLi', 'jfOrtamT')
    }
    Qco = coDebisi(nArac * k('jfEmisyonSicak') * 60)
    Q = Math.max(Qco, Qduman)
    belirleyen = Q === Qduman && duman ? 'duman' : 'co'
    u = Q / 3600 / Ak; ach = Q / V
    const D = tunelKaybi({ u, L, W, H, yangin: yangin?.kayip ?? 0, karsi })
    kayip = { tunel: yuv(D.tunel, 1), yangin: D.yangin, karsi: D.karsi, toplam: yuv(D.toplam, 1), yanginVarsayim: yangin?.kayipVarsayim ?? false }
    itki = D.toplam * Ak; kurulum = 'jfKurulumTunel'; kul.push('jfSurtunme', 'jfGirisKayip', 'jfCikisKayip')
  }
  kul.push(kurulum)
  const uyari: JetSonuc['uyari'] = []
  if (!tunel && u > k('jfTazeHizMax')) uyari.push('jf.uy-hiz')
  if (tunel && duman) uyari.push('ha.jet-uy-alt') /* sıcakta itki düşer, yangına yakın fan arızalanabilir: adet alt sınırdır */
  if (!tunel && Cn > 0 && Af / Cn < k('jfParkYeri')) uyari.push('jf.uy-kapasite') /* girdi denetimi: araç başına park yeri bile sığmıyor */
  const yak = kaynaksiz(kul)
  const alanBelirler = belirleyen === 'alan' || (belirleyen === 'duman' && !tunel)
  return {
    hacim: Math.round(V), alan: Math.round(Af), kesit: yuv(Ak, 1), debi: Math.round(Q), debiAlan: Math.round(Qalan), debiCo: Math.round(Qco), debiDuman: Math.round(Qduman), belirleyen,
    ach: yuv(ach, 1), hiz: yuv(u, 2), itki: yuv(itki, 1), aracSayisi: yuv(nArac, 1), anaFanDebi: Math.round(Q * k('jfAnaFanPay')), uyari, kurulum: k(kurulum),
    yaklasik: { debi: alanBelirler ? false : yak, debiCo: true, ach: alanBelirler ? false : yak, hiz: alanBelirler ? false : yak, itki: true, aracSayisi: kaynaksiz([tunel ? 'jfTrafikHiz' : 'jfPay']) },
    girdi: { tip: tunel ? 'tunel' : 'otopark', mod: duman ? 'duman' : 'normal', L, W, H, C: Cn, T: Tn, pay: payi, mevsim, MW: yangin?.MW ?? 0, karsi },
    kritik, kayip,
  }
}

/* ——— Jet aralığı ve öneri (HS-114, HA:155-175) ——— */
export interface JetAralik { itki: number; yan: number; seri: number; altinda: boolean }
export const aralik = (itki: number, veri: HesapVeri | null): JetAralik | null => {
  const A = veri?.jet?.aralik?.tablo ?? []
  const ilk = A[0]
  if (!ilk) return null
  let r: readonly number[] = ilk
  A.forEach((x) => { if (itki >= hucre(x, 0)) r = x })
  return { itki: hucre(r, 0), yan: hucre(r, 1), seri: hucre(r, 3), altinda: itki < hucre(ilk, 0) }
}
/** `fanlar`: otoparkta sıralı dizimin fan yerleri (m); tünelde yoktur. */
export interface JetOneriAday extends JetModel { n: number; nItki: number; nKap: number; etkin: number; aralik: JetAralik | null; toplamItki: number; fanlar?: readonly Fan[] }
export interface JetOneri { yok: 'jf.oner-girdi' | 'jf.oner-veri' | 'jf.oner-yok' | null; liste: JetOneriAday[] }
/** En çok önerilen model (seri başına bir). */
export const JET_ONERI_SAYISI = 3
/** Tünel adayları: adet yalnız itkiden gelir. Otopark adedi burada DEĞİL, kat planının sıralı dizimindedir; iki tür tek uçtan okunur: `jetOner()` (`otopark.ts`, TSR-335). */
export const tunelAdaylari = (s: JetSonuc, M: readonly JetModel[]): JetOneriAday[] => {
  const aday: JetOneriAday[] = []
  M.forEach((m) => {
    const azal = 1 - s.hiz / m.jetHiz
    if (azal <= 0) return
    const etkin = m.itki * s.kurulum * azal, n = Math.max(1, Math.ceil(s.itki / etkin - 1e-9))
    if (n <= 200) aday.push({ ...m, n, nItki: n, nKap: 0, etkin: yuv(etkin, 1), aralik: null, toplamItki: n * m.itki })
  })
  aday.sort((a, b) => a.n - b.n || a.toplamItki - b.toplamItki || (a.ters ? 1 : 0) - (b.ters ? 1 : 0))
  const gor = new Set<string>()
  return aday.filter((a) => !gor.has(a.seri) && gor.add(a.seri)).slice(0, JET_ONERI_SAYISI)
}

/* ——— Basınç kaybı hattının sayfaya bağlanışı (HS-47…HS-58, H:116-124, 138-139, 155) ——— */
export type HatTip = 'yuvarlak' | 'dikdortgen' | 'menfez' | 'panjur' | 'bdd' | 'g4Filtre' | 'aktifKarbon' | 'elektrikliIsitici' | 'davlumbaz'
export const HAT_ELEMANLARI: readonly HatTip[] = ['menfez', 'panjur', 'bdd', 'g4Filtre', 'aktifKarbon', 'elektrikliIsitici', 'davlumbaz']
export const HAT_CAPLARI: readonly number[] = [100, 125, 150, 160, 200, 250, 280, 315, 355, 400, 450, 500, 560, 630, 710, 800, 900, 1000, 1120, 1250]
/** Kullanıcı yazmadıkça hesaplanan satır alanları (TSR-336). */
export type OtoAlan = 'cap' | 'boy' | 'damper'
export interface HatSatiri {
  id: number; tip: HatTip; cap?: string; a?: string; b?: string; boy?: string; dirsek?: string; te?: string; damper?: string; gc?: string
  /** Bu alanlar hesaplanır; kullanıcı yazınca listeden çıkar. Yoksa satırın tamamı elle girilmiştir. */
  oto?: readonly OtoAlan[]
  /* Aşağısı durumda tutulmaz, `hat-agaci.ts` hesaplar (TSR-336) */
  /** Kollu hatta parçanın yeri: menfeze giden kol ya da kavşaklar arası ara kanal; yoksa ana hat */
  parca?: 'kol' | 'ara'
  /** Parçanın kendi debisi, m³/h; yoksa hat debisi */
  debi?: number
  /** Hesaplanmış kayıp, Pa (menfez tablosu, ara kanalların toplamı); verilirse satırın ölçüsü hesaba girmez */
  pa?: number
  /** `pa` verilen kanal satırının en yüksek hızı, m/s */
  hiz?: number
  /** Hız sınırı, m/s (mekân türünden) */
  hizSinir?: number
  /** Bu satırın temsil ettiği parça sayısı */
  adet?: number
}
export const kanalMi = (r: { tip: string }): boolean => r.tip === 'yuvarlak' || r.tip === 'dikdortgen'
/** Prototip başlangıç hattı (H:58): menfez, Ø200 kanal 10 m 2 dirsek 1 giriş/çıkış, panjur. */
export const VARSAYILAN_HAT: readonly HatSatiri[] = [
  { id: 1, tip: 'menfez' },
  { id: 2, tip: 'yuvarlak', cap: '200', a: '300', b: '200', boy: '10', dirsek: '2', te: '0', damper: '0', gc: '1' },
  { id: 3, tip: 'panjur' },
]
/** HS-48: kanal türüne geçişte boş alanlar varsayılanla dolar (mevcut dolu değer korunur); eleman türünde yalnız `tip` değişir. */
export function turDegistir(r: HatSatiri, tip: HatTip): HatSatiri {
  if (!kanalMi({ tip })) return { ...r, tip }
  return { ...r, tip, cap: r.cap || '200', a: r.a || '300', b: r.b || '200', boy: r.boy || '5', dirsek: r.dirsek || '0', te: r.te || '0', damper: r.damper || '0', gc: r.gc || '0' }
}
/** "+ Satır ekle" (OPS kararı, HS-46/HS-48): HS-48 kanal varsayılanlarıyla yuvarlak kanal satırı. */
export function yeniKanalSatiri(id: number): HatSatiri {
  return { id, tip: 'yuvarlak', cap: '200', a: '300', b: '200', boy: '5', dirsek: '0', te: '0', damper: '0', gc: '0' }
}
export interface HatSonuc {
  /** Hat debisi: kutu doluysa o, değilse Hava debisi kartındaki Q (HQ = n(hDebi) || Q). */
  HQ: number | null
  /** Toplam, emniyet payı dahil (Pa), yuvarlanmamış. */
  TOP: number
  /** Ekranda gösterilen: `ceil(TOP/5)·5` (H:155). */
  topPa: number
  /** Satır başına: kanal, geçerli ve gerçek hız > 8 m/s ise `true` (HS-44). */
  hizUyarisi: boolean[]
  /** Satır başına hesaba girip girmediği (geçersiz kanal 0 Pa eleman sayılır, HS-49). */
  gecerli: boolean[]
}
export function hatHesapla(hat: readonly HatSatiri[], hatDebisi: unknown, Q: number | null): HatSonuc {
  const HQ = pozitif(hatDebisi) || Q
  const emn = 0.15 /* şirket kuralı; kullanıcıya gösterilmez (Recep 10-28) */
  const ham = hat.map((r): HatParca => kanalMi(r)
    ? { tur: 'kanal', surtunme: 'altshul', debi: HQ || 0, ...(r.tip === 'yuvarlak' ? { cap: pozitif(r.cap) ?? undefined } : {}), ...(r.tip === 'dikdortgen' ? { a: pozitif(r.a) ?? undefined, b: pozitif(r.b) ?? undefined } : {}), boy: sifirdanBuyuk(r.boy), dirsek: sifirdanBuyuk(r.dirsek), te: sifirdanBuyuk(r.te), damper: sifirdanBuyuk(r.damper), girisCikis: sifirdanBuyuk(r.gc) }
    : { tur: 'eleman', ad: r.tip, pa: (ELEMAN_PA as Record<string, number>)[r.tip] || 0 } /* eleman kaybı veriden */)
  const gecerli = ham.map((h) => h.tur === 'eleman' || (h.debi > 0 && Boolean(h.cap || (h.a && h.b))))
  const HK = hatKaybi(ham.map((h, i): HatParca => (gecerli[i] ? h : { tur: 'eleman', ad: '', pa: 0 })), { emniyet: emn })
  const hizUyarisi = hat.map((r, i) => {
    const x = HK.satir[i]
    return Boolean(kanalMi(r) && x && gecerli[i] && 'hiz' in x && x.hiz > 8)
  })
  return { HQ, TOP: HK.toplam, topPa: Math.ceil(HK.toplam / 5) * 5, hizUyarisi, gecerli }
}
