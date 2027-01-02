import { PressureLoss } from '@/components/ds/data/basinc'
import type { Dil } from '@/lib/dil'
import { CAPLAR, MEKAN, hatHesap, ihtiyac, mekanBul, type HatSonucu, type Ihtiyac, type MekanAnahtari } from '@/lib/hesaplayici/fan-secim'
import type { FanCikis } from '@/lib/hesaplayici/fan-tipler'
import { anaKanal, CAP_OTO, hatAgaci, KOL_KIMLIGI, type HatAgaci } from '@/lib/hesaplayici/hat-agaci'
import type { MekanTuru } from '@/lib/hesaplayici/hat-veri'
import { capSec } from '@/lib/hesaplayici/hat-yontemi'
import { kanalMi, turDegistir, type HatSatiri } from '@/lib/hesaplayici/hesap'
import { darCapListesi, P_AZAMI, Q_AZAMI, type SecSorgu } from '@/lib/hesaplayici/hesapla-sec'
import { KAYNAK } from '@/lib/hesaplayici/kaynak'

/**
 * Hesapla aracı: sayfa durumu ve saf yardımcıları (TSR-311 dilim 2b, TSR-336; şartname HS2-8, HS2-11, HS2-12, HS2-22, HS2-125, HS2-126).
 * Kaynak: çizim `app.jsx` satır 54-61 (BAS, olcuBasla) ve 64 (adres okuma). Saf modül: sözlüğe, rotaya, ağa ulaşmaz.
 * Sayı alanları metin tutar (kutuya yazılan haliyle; ondalık nokta ya da virgül), ayrıştırma `n`/`sy` ile (fan-secim).
 */
export type Arac = 'fan' | 'perde' | 'jet'
export type Yontem = 'degisim' | 'kaynak' | 'davlumbaz'

/** Elle girilen (mekân değişince korunan) alanlar. */
export interface Elle { alan?: boolean; yuk?: boolean; deg?: boolean }

export interface Durum {
  arac: Arac
  /** "Detaylı seçim" bölümü açık mı (TSR-325): adreste `detay=1`; eski `gor=muh` bağlantısı da bölümü açık getirir. */
  detay: boolean
  mekan: MekanAnahtari
  /** Mekânın kullanımı (TSR-336): ses hedefini ve kanal hız sınırını seçer */
  kullanim: MekanTuru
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
  /** Kullanıcının verdiği menfez adedi ve boyutu; boşsa hesaplanır (TSR-336) */
  menfez: { adet: string; boy: string }
  /** Kol satırında kullanıcının değiştirdiği alanlar */
  kol: Partial<HatSatiri>
  /** Son satır kimliği sayacı */
  sira: number
  hpEn: string
  hpBoy: string
  /** İç ve dış sıcaklık, °C */
  hpIc: string
  hpDis: string
  /** Cephenin rüzgâra açıklığı (`PerdeCephe`) ve tasarım rüzgârı, m/s */
  hpCep: string
  hpVw: string
  /** "var" iken yalnız ısıtıcılı modeller önerilir */
  hpIsi: string
  jfTip: string
  jfMod: string
  jfBoy: string
  jfEn: string
  jfYuk: string
  jfKap: string
  /** Tünel: saatlik trafik */
  jfTra: string
  /** Otopark: pik saatte hareket eden araç, kapasitenin yüzdesi; mevsim salım satırını seçer (TSR-340) */
  jfPay: string
  jfMev: string
  /** Tünel: yangın gücü, MW, ve dışarıdan karşı basınç, Pa (isteğe bağlı) */
  jfGuc: string
  jfKarsi: string
}

/** HS2-11: başlangıç durumu. İlk hat: menfez · yuvarlak kanal, 2 dirsek, 1 giriş/çıkış (çap, boy ve damper hesaplanır) · panjur; duvar için tek Ø100 satır. */
export const BAS: Durum = {
  arac: 'fan', detay: false, mekan: 'oda', kullanim: 'ozel-ofis', yontem: 'degisim', alan: '20', yuk: '2.7', elle: {}, deg: '6', hDebi: '', cikis: 'kanal', adim: 1, sec: null, tur: null, formul: false, hepsi: false,
  hatlar: {
    kanal: [{ id: 1, tip: 'menfez' }, { id: 2, tip: 'yuvarlak', cap: '200', a: '300', b: '200', boy: '10', dirsek: '2', te: '0', damper: '0', gc: '1', oto: ['cap', 'boy', 'damper'] }, { id: 3, tip: 'panjur' }],
    duvar: [{ id: 1, tip: 'yuvarlak', cap: '100', a: '300', b: '200', boy: '0', dirsek: '0', te: '0', damper: '0', gc: '2' }],
  },
  menfez: { adet: '', boy: '' }, kol: {}, sira: 3,
  hpEn: '1.5', hpBoy: '2.5', hpIc: '20', hpDis: '0', hpCep: 'kismen', hpVw: '5', hpIsi: 'yok',
  jfTip: 'otopark', jfMod: 'normal', jfBoy: '50', jfEn: '20', jfYuk: '3', jfKap: '40', jfTra: '100', jfPay: String(KAYNAK.jfPay.deger), jfMev: 'yaz', jfGuc: '30', jfKarsi: '0',
}

export const MEKANLAR = Object.keys(MEKAN) as MekanAnahtari[]

/** Ev ve depoda alan (depoda tavan da) hazır sayı almaz, kullanıcıya sorulur; elle girilen sayı mekân değişince korunur (HS2-22). */
const BOS: Readonly<Partial<Record<MekanAnahtari, ReadonlyArray<'alan' | 'yuk'>>>> = { ev: ['alan'], depo: ['alan', 'yuk'] }

export const olcuBasla = (x: Pick<Durum, 'elle' | 'mekan'>): Partial<Pick<Durum, 'alan' | 'yuk'>> => {
  const o: Partial<Pick<Durum, 'alan' | 'yuk'>> = {}
  for (const k of ['alan', 'yuk'] as const) if (!x.elle[k]) o[k] = (BOS[x.mekan] ?? []).includes(k) ? '' : BAS[k]
  return o
}

/** Mekânda seçilebilen kullanımlar; ilki başlangıçtır, tek seçenekli mekânda sorulmaz (TSR-336). Ses ve hız değerleri `hat-veri.ts`te. */
export const KULLANIMLAR: Readonly<Record<MekanAnahtari, readonly [MekanTuru, ...MekanTuru[]]>> = {
  banyo: ['konut'],
  mutfak: ['konut', 'ticari-mutfak'],
  oda: ['ozel-ofis', 'acik-ofis', 'toplanti', 'derslik', 'yatak', 'lokanta'],
  ev: ['yatak'],
  depo: ['atolye'],
  baska: ['genel', 'ozel-ofis', 'acik-ofis', 'toplanti', 'derslik', 'yatak', 'konut', 'lokanta', 'atolye', 'ticari-mutfak'],
}

/** Kullanım değişimi: ticari mutfakta debi davlumbazdan gelir (elle girilir); oradan çıkınca mekânın kendi yöntemine dönülür. */
export function kullanimDegistir(x: Durum, kullanim: MekanTuru): Durum {
  const dav = kullanim === 'ticari-mutfak', o: Durum = { ...x, kullanim, sec: null }
  return dav === (x.yontem === 'davlumbaz') ? o : { ...o, hDebi: '', yontem: dav ? 'davlumbaz' : mekanBul(x.mekan).debi ? 'kaynak' : 'degisim' }
}

/** HS2-22: mekân değişimi; seçili model, tür süzgeci, hat debisi, menfez ve kol girdileri sıfırlanır (elle verilen ana kanal korunur); yöntem kaynaklı debisi olan mekânda `kaynak`. */
export function mekanDegistir(x: Durum, id: MekanAnahtari): Durum {
  const M = mekanBul(id), eski = mekanBul(x.mekan)
  return {
    ...x, ...olcuBasla({ ...x, mekan: id }), mekan: id, kullanim: KULLANIMLAR[id][0], menfez: BAS.menfez, kol: {}, sec: null, tur: null, hDebi: '',
    yontem: M.debi ? 'kaynak' : 'degisim', deg: M.deg || (eski.deg && x.deg === eski.deg ? '6' : x.deg),
  }
}

/**
 * Hat satırına yazar (TSR-336). Yazılan alan artık hesaplanmaz; çapta `CAP_OTO` seçilince yeniden hesaplanır. Kol satırı durumda tutulmaz, değişikliği
 * `kol`a yazılır ve bütün kollara uygulanır.
 */
export function satirYaz(x: Pick<Durum, 'cikis' | 'hatlar' | 'kol'>, id: number, o: Partial<HatSatiri>): Partial<Durum> {
  const capOto = o.cap === CAP_OTO
  if (id === KOL_KIMLIGI) {
    const { cap, ...kalan } = { ...x.kol, ...o }
    return { sec: null, kol: capOto || cap === undefined ? kalan : { ...kalan, cap } }
  }
  const yaz = (r: HatSatiri): HatSatiri => {
    if (capOto) return { ...r, oto: [...(r.oto ?? []).filter((a) => a !== 'cap'), 'cap'] }
    if (o.tip !== undefined) return { ...turDegistir(r, o.tip), ...(kanalMi(r) || o.tip !== 'yuvarlak' ? {} : { oto: ['cap'] as const }) }
    return { ...r, ...o, ...(r.oto ? { oto: r.oto.filter((a) => !(a in o)) } : {}) }
  }
  return { sec: null, hatlar: hatGuncelle(x, (L) => L.map((r) => (r.id === id ? yaz(r) : r))) }
}

/** Durumdan hat (TSR-336): kanalla dışarı çıkışta kritik yolun satırları ve ağacı (`hat-agaci.ts`), duvardan çıkışta yalnız kullanıcının satırı. */
export interface HatDurumu { I: Ihtiyac; agac: HatAgaci | null; hat: readonly HatSatiri[]; hs: HatSonucu }
export function hatCoz(s: Durum): HatDurumu {
  const I = ihtiyac(s), oda = s.yontem === 'degisim'
  const agac = s.cikis === 'kanal'
    ? hatAgaci({ hat: s.hatlar.kanal, Q: I.HQ, alan: oda ? I.a : null, tavan: oda ? I.h : null, V: oda ? I.V : null, tur: s.kullanim, menfez: s.menfez, kol: s.kol })
    : null
  const hat = agac?.satirlar ?? s.hatlar.duvar
  return { I, agac, hat, hs: hatHesap(PressureLoss, hat, I.HQ) }
}

const CIKIS: readonly string[] = ['kanal', 'duvar']

/**
 * HS2-12, HS3-7: adres parametrelerini okur (test ve paylaşım): `mekan, cikis, alan, yuk, deg, cap, adim, formul, detay`; eski `gor=muh` `detay=1` ile aynı (bölüm açık).
 * Araç YOLDAN gelir (`taban.arac`); `?arac=` okunmaz, eski sorgulu adres sunucuda araca 308 ile gider (HS3-6). Yalnız ilk yüklemede okunur; "Detaylı seçim" aç/kapat dışında etkileşimde adres güncellenmez (`detay` `history.replaceState` ile yazılır, HS2-10). Okunan `alan/yuk/deg/cap` "elle girildi" sayılır. Bilinmeyen değer yok sayılır (çizim doğrulamazdı; adres çubuğundan gelir).
 */
export function adresDurumu(arama: string, taban: Durum = BAS): Durum {
  const q = new URLSearchParams(arama)
  const o: Durum = { ...taban }
  const mekan = q.get('mekan'), cikis = q.get('cikis')
  if (q.get('detay') === '1' || q.get('gor') === 'muh') o.detay = true
  if (cikis && CIKIS.includes(cikis)) o.cikis = cikis as FanCikis
  if (mekan && MEKANLAR.includes(mekan as MekanAnahtari) && mekan !== 'oda') {
    const M = mekanBul(mekan)
    o.mekan = mekan as MekanAnahtari
    o.kullanim = KULLANIMLAR[o.mekan][0]
    if (M.debi) o.yontem = 'kaynak'
    if (M.deg) o.deg = M.deg
  }
  Object.assign(o, olcuBasla(o))
  for (const k of ['alan', 'yuk', 'deg'] as const) {
    const v = q.get(k)
    if (v) { o[k] = v; o.elle = { ...o.elle, [k]: true } }
  }
  const cap = q.get('cap')
  if (cap && CAPLAR.includes(Number(cap))) {
    for (const r of o.hatlar[o.cikis]) if (r.tip === 'yuvarlak') Object.assign(o, satirYaz(o, r.id, { cap }))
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
export type MetinAlani = 'alan' | 'yuk' | 'deg' | 'hDebi' | 'hpEn' | 'hpBoy' | 'hpIc' | 'hpDis' | 'hpCep' | 'hpVw' | 'hpIsi' | 'jfTip' | 'jfMod' | 'jfBoy' | 'jfEn' | 'jfYuk' | 'jfKap' | 'jfTra' | 'jfPay' | 'jfMev' | 'jfGuc' | 'jfKarsi'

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
  const { I, hat, hs: hesap } = hatCoz(s)
  const Q = I.HQ
  if (!Q) return null
  /* Uç en çok üç ondalık kabul eder (hat debisine 123,4567 yazılabilir): istemci yuvarlar. Uç sınırını aşan değer sorulmaz (`fanSinirAsimi` uyarıyı gösterir). */
  const q = yuvarla3(Q), p = yuvarla3(hesap.P)
  if (!(q > 0) || q > Q_AZAMI || p > P_AZAMI) return null
  const kan = anaKanal(hat), cap = kan?.tip === 'yuvarlak' && kan.cap ? kan.cap : null
  /* Hesaplanan çapa ve gres hız bandına göre seçilen ticari mutfak kanalına dar çap önerilmez (TSR-336) */
  const alt = s.cikis === 'kanal' && cap !== null && kan?.oto?.includes('cap') !== true && s.kullanim !== 'ticari-mutfak'
    ? darCapListesi(hat, Number(cap), Q, (L, qq) => { const r = hatHesap(PressureLoss, L, qq); return { P: yuvarla3(r.P), hizli: r.satir.some((x) => x.hizli) } }, capSec(Q, kan?.hizSinir ?? Infinity).cap)
    : []
  /* URN-443: ticari mutfak (davlumbaz) seçimi süzgece ulaşır; konut `mutfak` anahtarı ticari davlumbaza gitmez (konut kaydı ticari mutfağı süzmez) */
  return { dil, q, p, kul: s.kullanim === 'ticari-mutfak' ? 'ticari-mutfak' : I.M.kul, cikis: s.cikis, cap: cap === null ? null : Number(cap), tur: s.tur, alt }
}

const yuvarla3 = (x: number): number => Math.round(x * 1000) / 1000

/**
 * Debi ya da basınç, önerinin kabul ettiği üst sınırı (1.000.000) aşıyor mu: aşıyorsa uç soru sorulmaz ve gövde `ha.debi-sinir` uyarısını gösterir
 * ("yüklenemedi" değil). Fan dışı araçta ve debi yoksa false.
 */
export function fanSinirAsimi(s: Durum): boolean {
  if (s.arac !== 'fan') return false
  const { I, hs } = hatCoz(s)
  return I.HQ !== null && (yuvarla3(I.HQ) > Q_AZAMI || yuvarla3(hs.P) > P_AZAMI)
}
