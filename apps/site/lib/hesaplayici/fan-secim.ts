/**
 * Hesapla aracı: ihtiyaç, hat ve fan seçimi saf mantığı (TSR-311, şartname HS2-99…HS2-104, HS2-71…HS2-75).
 * Kaynak: çizim `mantik.js` (Design, 29 Aralık); işlev gövdesi, sabit, yuvarlama ve birim AYNEN taşındı, yalnız tip ve dışa aktarma eklendi.
 * Çizimden farklar (davranışı geçerli girdide değiştirmez, hata yolunu kapatır):
 *  - `adaylar`: `egri[m.e]` yoksa (bozuk veri) model "eğrisiz" sayılır; çizimde TypeError atardı.
 *  - `adaylar`: `calismaNoktasi` null verip eğride en az iki nokta varsa model "kısa" (hattı kesmiyor) sayılır, "eğrisiz" değil
 *    (sitedeki `kesisim` TSR-312 sonrası ilk nokta hat üstündeyse null döner; çizimin `kesisim`'i ilk noktayı döndürür ve aşağıdaki denetim "kısa" sayardı).
 *  - `hatHesap`: eksik/geçersiz kanalın `cap`/`a`/`b` değeri `null` yerine `undefined` verilir (kanalKaybi'nda ikisi de yanlış-değer).
 *  - `ihtiyac`: bilinmeyen/prototip adlı mekân "Başka yer" olur (`mekanBul`).
 * Formüller sitedeki tek kopyadan gelir: `PressureLoss` (basinc.ts) ve `FanEgrisi.calismaNoktasi` (fanEgrisi.ts, TSR-312 düzeltmeli).
 * Saf modül: sözlüğe, rotaya, Supabase'e, ağa ulaşmaz; sunucuda ve istemcide koşar. Veri parametre gelir, modülde veri tutulmaz.
 */
import { egriAra, YETER_ESIK, type CalismaNoktasi, type FanKademe } from '@/components/ds/data/fanEgrisi'
import type { HatParca, PressureLoss } from '@/components/ds/data/basinc'
import { HAT_CAPLARI, HAT_ELEMANLARI, kanalMi, pozitif, sifirdanBuyuk, type HatSatiri } from './hesap'
import { sinirAsti } from './hesapla-sinir'
import { MEKAN, mekanBul,type MekanAnahtari, type MekanKaydi } from './fan-metin'
import type { FanAday, FanCikis, FanSecimVeri } from './fan-tipler'

/** Girdi ayrıştırma (HS2-102): `n` > 0 ya da null, `sy` ≥ 0 ya da 0; virgül ondalık. Tek kopya: hesap.ts `pozitif` / `sifirdanBuyuk`. */
export const n = pozitif
export const sy = sifirdanBuyuk
/** Kanal çapı listesi, mm (HS2-102, HS2-30). */
export const CAPLAR: readonly number[] = HAT_CAPLARI
/** Hat elemanı türleri (HS2-102). */
export const ELT = HAT_ELEMANLARI
export { kanalMi, MEKAN, mekanBul }
export type { MekanAnahtari, MekanKaydi }

/** `ihtiyac` girdisi: kutular metin olabilir (virgüllü ondalık); yöntem `kaynak` ise mekânın kaynaklı debisi kullanılır, `davlumbaz` ise debi yalnız kutudan gelir (TSR-336). */
export interface IhtiyacGirdi { alan?: unknown; yuk?: unknown; deg?: unknown; mekan?: string; yontem?: string; hDebi?: unknown }
export interface Ihtiyac {
  a: number | null
  h: number | null
  d: number | null
  /** Hacim, m³ */
  V: number | null
  /** Hacim × saatlik değişim, 5'in üst katı (prototip) */
  Qo: number | null
  /** Seçili yönteme göre debi (kaynaklı ya da hacimden) */
  Qh: number | null
  /** Hat debisi: kutu doluysa o, değilse Qh */
  HQ: number | null
  kay: boolean
  M: MekanKaydi
}
export function ihtiyac(s: IhtiyacGirdi): Ihtiyac {
  /* TSR-330: üst sınırı aşan alan, yükseklik ve değişim kırpılmaz, hesaba girmez (null; sonuç boş hâlde kalır) */
  const a = sinirAsti('alan', s.alan) ? null : n(s.alan), h = sinirAsti('yuk', s.yuk) ? null : n(s.yuk), d = sinirAsti('deg', s.deg) ? null : n(s.deg), V = a && h ? a * h : null
  const M = mekanBul(s.mekan), kay = s.yontem === 'kaynak' && !!M.debi
  const Qo = V && d ? Math.ceil(V * d / 5) * 5 : null /* prototip: hacim × saatlik değişim, 5'in üst katı */
  const Qh = kay ? (M.debi ?? null) : s.yontem === 'davlumbaz' ? null : Qo, HQ = n(s.hDebi) || Qh
  return { a, h, d, V, Qo, Qh, HQ, kay, M }
}

/** `hatHesap`'ın ihtiyaç duyduğu basınç kaybı hesabı: sitedeki `PressureLoss`'un bu iki üyesi (çizimde dışarıdan verilirdi). */
export type HatKaybiHesabi = Pick<typeof PressureLoss, 'ELEMAN_PA' | 'hatKaybi'>
export interface HatSatirSonucu {
  /** Yüzde pay, en büyük kalan yöntemiyle 100'e tamamlanmış */
  yuz: number
  /** Ara toplam içindeki oran (0-1) */
  pay: number
  /** Gerçek hız, m/s; yalnız geçerli kanal satırında */
  hiz: number | null
  /** Hız sınırı, m/s: satırın mekân türünden gelen sınırı, yoksa `HIZ_TAVANI` */
  sinir: number
  /** Hız sınırın üstünde (HS2-44) */
  hizli: boolean
}
/** Mekân sınırı taşımayan satırın hız sınırı, m/s: alçak basınç kanalında azami (VA HVAC DM 3.7.1.11; MVZ-42 §1.5). */
export const HIZ_TAVANI = 8
export interface HatSonucu {
  /** Emniyet payı dahil toplam, Pa (yuvarlanmamış) */
  TOP: number
  /** Ekranda ve seçimde kullanılan: `ceil(TOP/5)·5` */
  P: number
  satir: HatSatirSonucu[]
}
/* Prototip renderValsAna 116-124 ile aynı: emniyet 0,15 (şirket kuralı, oranı ekranda yazılmaz), geçersiz kanal 0 Pa.
 * TSR-336: satır kendi debisini (`debi`), hesaplanmış kaybını (`pa`) ve hız sınırını taşıyabilir; kollu hatta liste KRİTİK YOLDUR (`hat-agaci.ts`), paralel kollar toplanmaz. */
export function hatHesap(PL: HatKaybiHesabi, hat: readonly HatSatiri[], HQ: number | null): HatSonucu {
  const ELP: Readonly<Record<string, number>> = PL.ELEMAN_PA
  const ham = hat.map((r): HatParca => (kanalMi(r) && r.pa === undefined
    ? { tur: 'kanal', surtunme: 'altshul', debi: (HQ && r.debi) || HQ || 0, cap: r.tip === 'yuvarlak' ? n(r.cap) ?? undefined : undefined, a: r.tip === 'dikdortgen' ? n(r.a) ?? undefined : undefined, b: r.tip === 'dikdortgen' ? n(r.b) ?? undefined : undefined, boy: sy(r.boy), dirsek: sy(r.dirsek), te: sy(r.te), damper: sy(r.damper), girisCikis: sy(r.gc) }
    : { tur: 'eleman', ad: r.tip, pa: r.pa ?? (ELP[r.tip] || 0) }))
  const gec = ham.map((h) => h.tur === 'eleman' || (h.debi > 0 && !!(h.cap || (h.a && h.b))))
  const HK = PL.hatKaybi(ham.map((h, i): HatParca => (gec[i] ? h : { tur: 'eleman', ad: '', pa: 0 })), { emniyet: 0.15 })
  const TOP = HK.toplam, P = Math.ceil(TOP / 5) * 5
  const yuz = yuzdeler(HK.satir.map((x) => x.toplam))
  return { TOP, P, satir: HK.satir.map((x, i) => {
    const kanalGec = ham[i]?.tur === 'kanal' && !!gec[i], hiz = kanalGec && 'hiz' in x ? x.hiz : hat[i]?.hiz ?? null
    const sinir = hat[i]?.hizSinir ?? HIZ_TAVANI
    return { yuz: yuz[i] ?? 0, pay: HK.ara > 0 ? x.toplam / HK.ara : 0, hiz, sinir, hizli: hiz != null && hiz > sinir }
  }) }
}

/* En büyük kalan yöntemi: tam sayı yüzdeler 100'e tamamlanır. */
export function yuzdeler(L: readonly number[]): number[] {
  const T = L.reduce((t, x) => t + x, 0); if (!(T > 0)) return L.map(() => 0)
  const h = L.map((x) => x / T * 100), t = h.map(Math.floor); let k = 100 - t.reduce((a, b) => a + b, 0)
  h.map((x, i): [number, number] => [x - (t[i] ?? 0), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (k > 0) { t[i] = (t[i] ?? 0) + 1; k-- } })
  return t
}

/* Tip: üründe kayıtlı grup (dal) + seri kaydındaki "Kullanım yeri" cümlesi (veri-uret.py TIP).
 * Kanalla dışarı (URN-443, OPS-1014, MVZ-45 §2): 0 kanal tipi, kutulu (`cabinet-fans`), plug (`plug-fans`) ve radyal (`centrifugal-fans`) ·
 * 1 öteki gruplar · 2 duvar tipi aksiyel ve çatı (listede kalır, öne geçmez; kanallı hatta basınç karşılığı kaynakta tipe göre ~125 / ~250 Pa, Aerovent FE-2300).
 * Duvardan dışarı: 0 duvar tipi · 1 öteki gruplar · 2 çatı ve radyal. Duman egzoz fanı (`smoke-exhaust-fans`) özel amaçlıdır, genel öneriden `adaylar`da çıkarılır. */
export type TipSirasi = 0 | 1 | 2
/** Kanallı hatta kanal tipiyle birlikte öne geçen gruplar: kutulu, plug ve radyal (dirence karşı uygun, DW/172 §15.1-15.4). */
const KANALLI_UYGUN_GRUPLAR: ReadonlySet<string> = new Set(['cabinet-fans', 'plug-fans', 'centrifugal-fans'])
/** Genel öneriden çıkan özel amaçlı grup: 400 °C / 2 saat duman tahliye fanı. */
export const OZEL_AMACLI_GRUPLAR: ReadonlySet<string> = new Set(['smoke-exhaust-fans'])
/**
 * Genel havalandırma önerisinden çıkan özel amaçlı SERİLER (seri kimliği = `FanAday.f`): duman tahliyesi (Heatmaster F400, Torrette TR-ED ve TR-ED-V, MPC-ED, MPC-ED F400),
 * korozif ortam (Vorticent CRC-A ve CRC-R) ve radon tahliyesi (Radon çatı). Kaynak: KATALOG KTL-397 belge uygunluk tablosu §2 (31 Aralık 2026, üretici belgeleri).
 * Ürün kaydında seri uygunluğu alanı YOK; alan gelince buradaki liste oradan okunur ve bu sabit kalkar.
 */
export const OZEL_AMACLI_SERILER: ReadonlySet<string> = new Set([
  'vortice-heatmaster-f400', 'vortice-torrette-tr-ed', 'vortice-torrette-tr-ed-v', 'vortice-mpc-ed', 'vortice-mpc-ed-f400',
  'vortice-vorticent-crc-a', 'vortice-vorticent-crc-r', 'vortice-radon-range-roof',
  /* Radon kanal (CA-RM ES) ve sığınak havalandırma üniteleri (BVU; H13 serpinti filtreli): KTL-397 dilim 2 "Özel amaç" sütunu */
  'vortice-radon-range-circular', 'avens-siginak-havalandirma-uniteleri',
])
/**
 * Ticari mutfak (davlumbaz) seçiminde önerilen tek seri: üretici belgesinde yağlı havaya uygunluğu ve motorun hava akımının dışında olduğu AÇIKÇA yazan seri
 * (VORT QBK SAL KC EVO; KTL-397 §1). Öteki seriler "belgede yok" olduğu için önerilmez; sonuç kalmazsa liste boş döner; ekranda "teklif isteyin" hâli çıkar (`hesapla-modeller.tsx`, `davlumbazBos`).
 * 120 °C yalnız üç fazlı modellerde yazılıdır; tek fazlı modele sıcaklık bilgisi yazılmaz. Alan gelince bu sabit ürün kaydından okunur.
 */
export const DAVLUMBAZ_UYGUN_SERILER: ReadonlySet<string> = new Set(['vortice-vort-qbk-sal-kc-evo'])
/** Ağız (bağlantı) çapı kaydı tutulan gruplar (`hesapla-adaylar.ts` AGIZ_GRUPLARI ile aynı): kanalla çıkışta öteki gruplarda (radyal, plug, kutulu) ağız çapı sırada nötrdür (`cs` 0); yoksa kanal tipiyle aynı `ts` grubunda olsalar da hep arkada kalırlardı. Duvardan çıkışta eski kural. */
const AGIZ_KAYITLI_GRUPLAR: ReadonlySet<string> = new Set(['duct-fans', 'bathroom-toilet-fans', 'ducted-central-hrv'])
export const tipSira = (m: Pick<FanAday, 'y' | 'd'>, cikis: FanCikis): TipSirasi => {
  if (cikis === 'duvar') return m.y === 'duvar' ? 0 : m.y === 'cati' || m.d === 'roof-fans' || m.d === 'smoke-exhaust-fans' || m.d === 'centrifugal-fans' ? 2 : 1
  if (m.y === 'kanal' || KANALLI_UYGUN_GRUPLAR.has(m.d)) return 0
  return m.y === 'duvar' || m.y === 'cati' || m.d === 'roof-fans' ? 2 : 1
}
/* Ağız çapı hattın çapına uyuyor mu: 0 uyar · 1 kayıtlı ama başka çap · 2 kayıt yok */
export const capSira = (m: Pick<FanAday, 'c'>, cap: string | number | null | undefined): TipSirasi => (!m.c || !cap ? 2 : +m.c === +cap ? 0 : 1)
/* Eğrisinin küçük ucunda çalışan fan: çalışma noktası, modelin en yüksek devirdeki serbest debisinin dörtte birinden az */
export const UC = 0.25

/** `adaylar`'ın kullandığı fan eğrisi hesabı: sitedeki `FanEgrisi.calismaNoktasi` (çizimde dışarıdan verilirdi). */
export interface FanEgrisiHesabi {
  calismaNoktasi: (kademeler: ReadonlyArray<FanKademe> | null | undefined, Q: number, P: number) => CalismaNoktasi | null
}
/** Uygunluk sonucu: model, çalışma noktası, ihtiyaca oranı ve sıra anahtarları. */
export interface FanAdayiSonucu {
  m: FanAday
  /** Çalışma noktası: kademe sırası `i`, kesişim `x` ({ q, p }), oran `r` */
  k: CalismaNoktasi
  /** q₀ / Q */
  r: number
  /** Mekân kaydı [uygun, kaynak]; süzgeç yoksa null */
  uyg: readonly [string, string] | null
  /** Çalışma debisinin modelin en yüksek debisine oranı */
  pay: number
  ts: TipSirasi
  cs: TipSirasi
  /** 1 = küçük uçta çalışır (sıralama tercihi, model ELENMEZ) */
  us: 0 | 1
  /** 1 = mekân süzgeci açık ve serinin o mekân için kaydı YOK (elenmedi; satırda işaretlenir). Sıra: ts → cs → us → r → ks (URN-443): kayıt durumu yalnız eşit r'de belirler; kayıt durumu (evet/koşullu) kendi içinde sıralanmaz. */
  ks: 0 | 1
}
/** Seri başına ilk model + o serideki kalan modeller. */
export interface FanSeriSonucu extends FanAdayiSonucu { oteki: FanAdayiSonucu[] }
export interface FanSayac { yetmez: number; buyuk: number; egrisiz: number; kisa: number; bak: number; /** Süzgeç açıkken mekân kaydı olmayan (elenmeyen, işaretlenen) model sayısı */ kayitsiz: number }
export interface FanAdaylari {
  /** 1 ≤ r ≤ 1,3: sıralı, seri başına bir satır */
  uygun: FanSeriSonucu[]
  nUygun: number
  /** 0,9 ≤ r < 1 (r büyükten küçüğe) */
  sinir: FanSeriSonucu[]
  nSinir: number
  /** r > 1,3 */
  buyuk: FanSeriSonucu[]
  say: FanSayac
}

/* Seçim: r = q₀ / Q (q₀: hat direnciyle fan eğrisinin kesiştiği debi). Uygun = 1 ≤ r ≤ 1,3. Sıra: tip → ağız çapı → küçük uçta çalışmayan → r (ihtiyaca yakınlık) → mekân kaydı (yalnız eşit r'de);
 * her seriden sıradaki ilk model. URN-443: mekân kaydı eksikliği modeli geri itmez (1.196 modelin 741'inde kayıt yok, MVZ-45 §3); fazlalık için yeni sınır sayısı tanımlanmaz. */
export const UST = 1.3
export function adaylar(FE: FanEgrisiHesabi, VR: FanSecimVeri, Q: number, P: number, kul: string | null, cikis: FanCikis, cap: string | number | null | undefined): FanAdaylari | null {
  if (!(Q > 0) || !(P >= 0)) return null
  const nok: Record<number, CalismaNoktasi | null | undefined> = {}, say: FanSayac = { yetmez: 0, buyuk: 0, egrisiz: 0, kisa: 0, bak: 0, kayitsiz: 0 }
  const uygun: FanAdayiSonucu[] = [], sinir: FanAdayiSonucu[] = [], buyuk: FanAdayiSonucu[] = []
  for (const m of VR.model) {
    if (OZEL_AMACLI_GRUPLAR.has(m.d) || OZEL_AMACLI_SERILER.has(m.f)) continue /* URN-443: duman egzoz fanı ve özel amaçlı seriler genel öneride yok; sayaçlara da girmez */
    const davlumbaz = kul === 'ticari-mutfak'
    if (davlumbaz && !DAVLUMBAZ_UYGUN_SERILER.has(m.f)) continue /* URN-443: ticari davlumbazda yalnız belgesi olan seri; öteki seriler sayaçlara girmez */
    let uyg: readonly [string, string] | null = null
    /* OPS kararı (29 Aralık): mekân kullanım kaydı canlıda henüz çoğu seride yok. Kayıt YOKSA seri elenmez, listelenir ve "kaydı yok" diye işaretlenir;
     * kaydı olup evet/koşullu olmayan (hayır, teyit) seri ELENİR; evet/koşullu eskisi gibi girer. */
    let kayitYok = false
    if (kul && !davlumbaz) { const kk = VR.kullanim[m.f]; uyg = (kk ? kk[kul] : undefined) || null; if (!uyg) kayitYok = true; else if (uyg[0] !== 'evet' && uyg[0] !== 'kosullu') continue }
    say.bak++
    if (kayitYok) say.kayitsiz++
    if (m.e == null) { say.egrisiz++; continue }
    const eg = VR.egri[m.e]
    if (!eg) { say.egrisiz++; continue }
    const onceki = nok[m.e]
    const k = onceki !== undefined ? onceki : (nok[m.e] = FE.calismaNoktasi(eg.map((x) => ({ ad: '', pq: x[0] })), Q, P))
    /* null: kademelerin hiçbiri hattı kesmiyor (TSR-312: ilk nokta hat üstündeyse `kesisim` null verir) ya da noktalı eğri yok.
     * Çizimde ilk durum ilk noktayı döndürüp aşağıdaki denetimle "kısa" sayılırdı; burada eğri noktası varsa yine "kısa" (HS2-104, HS2-79). */
    if (!k) { if (eg.some((x) => x[0].length >= 2)) say.kisa++; else say.egrisiz++; continue }
    /* kesisim, eğri hattı kesmeden biterse eğrinin son noktasını döndürür; o nokta çalışma noktası DEĞİLDİR (eğri hattın ötesinde başlıyorsa ilk nokta için de aynı) → önerilmez, sayılır */
    const pSis = P * (k.x.q / Q) * (k.x.q / Q), kp = k.x.p ?? 0; if (kp > pSis * 1.02 + 1 || kp < pSis * 0.98 - 1) { say.kisa++; continue }
    const enQ = Math.max(...eg.map((x) => Math.max(...x[0].map((p) => p[0]))))
    const o: FanAdayiSonucu = { m, k, r: k.r, uyg, pay: k.x.q / enQ, ts: tipSira(m, cikis), cs: cikis === 'kanal' && !AGIZ_KAYITLI_GRUPLAR.has(m.d) ? 0 : capSira(m, cap), us: k.x.q / enQ < UC ? 1 : 0, ks: kayitYok ? 1 : 0 }
    if (k.r >= YETER_ESIK && k.r <= UST) uygun.push(o); else if (k.r > UST) { say.buyuk++; buyuk.push(o) } else { say.yetmez++; if (k.r >= 0.9) sinir.push(o) }
  }
  const sirala = (L: FanAdayiSonucu[]): FanAdayiSonucu[] => L.sort((x, y) => x.ts - y.ts || x.cs - y.cs || x.us - y.us || x.r - y.r || x.ks - y.ks || String(x.m.a).length - String(y.m.a).length || String(x.m.s).localeCompare(String(y.m.s)))
  const seri = (L: FanAdayiSonucu[]): FanSeriSonucu[] => { const g = new Map<string, FanSeriSonucu>(); sirala(L).forEach((o) => { const v = g.get(o.m.f); if (v) v.oteki.push(o); else g.set(o.m.f, { ...o, oteki: [] }) }); return [...g.values()] }
  return { uygun: seri(uygun), nUygun: uygun.length, sinir: seri(sinir.sort((x, y) => y.r - x.r)), nSinir: sinir.length, buyuk: seri(buyuk), say }
}

/**
 * Kartın güç satırı (çizim `guc`): seçilen kademenin güç eğrisinden çalışma debisindeki değer, W; güç eğrisi kayıtsızsa ya da debi
 * eğrinin aralığı dışındaysa null (HS2-77, HS2-112: eğrisi kademeyle eşleşmeyen modelde yazılmaz).
 */
export const fanGucu = (VR: Pick<FanSecimVeri, 'egri'>, o: Pick<FanAdayiSonucu, 'm' | 'k'>): number | null => {
  if (o.m.e == null) return null
  const pw = VR.egri[o.m.e]?.[o.k.i]?.[1]
  return pw && pw.length ? egriAra(pw.slice().sort((a, b) => a[0] - b[0]), o.k.x.q) : null
}
