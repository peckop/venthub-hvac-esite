/**
 * Hesapla aracı: fan önerisi ucunun çekirdeği (TSR-311 dilim 2b; şartname HS2-71…HS2-79, HS2-105…HS2-107).
 * `app/api/hesapla-sec/route.ts` bu işlevi çağıran ince kabuktur; veri yükleyicisi ENJEKTE edilir (testte fikstür, canlıda `fan-veri-yukle.ts`).
 * İstek: `?lang=tr|en&q=<debi m³/h>&p=<hat direnci Pa>&kul=<mekân anahtarı>&cikis=kanal|duvar&cap=<hat çapı mm>&tur=<ürün grubu>&alt=<çap:Pa,…>`.
 * Yanıt SINIRLIDIR: en çok `SATIR_AZAMI` seri satırı + sayaçlar; 1.238 modelin listesi ve eğrileri tarayıcıya gitmez. Her satır kartın ve seçili
 * sonuç grafiğinin ihtiyacı kadar alan taşır (kademe eğrileri dahil). Kullanıcıya görünen METİN döndürmez: hız adı, tip ve ağız yapısaldır;
 * cümleyi istemci sözlükten kurar (kural 7).
 * Girdi doğrulaması burada, sunucuda yapılır; geçersiz girdi 400 alır (kural 11: yanıt ayrıntı vermez).
 */
import { FanEgrisi } from '@/components/ds/data/fanEgrisi'
import type { Dil } from '@/lib/dil'
import { adaylar, CAPLAR, fanGucu, type FanAdayiSonucu, type FanSeriSonucu } from './fan-secim'
import type { FanCikis, FanTipi, FanVeriSeti } from './fan-tipler'
import type { HatSatiri } from './hesap'

/** Yanıttaki en çok seri satırı (tarayıcıya giden liste bu sayıyla sınırlı). */
export const SATIR_AZAMI = 25
/** Yedek (gereğinden büyük) satır sayısı: uygun model yoksa en yakın üçü. */
export const YEDEK_AZAMI = 3
/** `kul` için geçerli mekân anahtarları (`fan-metin.ts` MEKAN.kul; `ticari-mutfak` ticari davlumbaz seçimidir, URN-443: konut `mutfak` kaydı ticari mutfağı süzmez). */
export const KUL_ANAHTARLARI: readonly string[] = ['banyo-tuvalet', 'mutfak', 'ticari-mutfak', 'yasam-calisma-alani', 'endustriyel-havalandirma']
export const Q_AZAMI = 1_000_000
export const P_AZAMI = 1_000_000
const ALT_AZAMI = 15

export interface SecGirdi {
  dil: Dil
  q: number
  p: number
  kul: string | null
  cikis: FanCikis
  /** Hattın yuvarlak kanal çapı (mm); yoksa null (ağız sırası hesaba girmez) */
  cap: number | null
  /** Ürün grubu süzgeci; yoksa null */
  tur: string | null
  /** Daha dar çap denemesi: her biri o çapta hesaplanmış hat direnci; büyükten küçüğe */
  alt: ReadonlyArray<{ cap: number; p: number }>
}

export type SecDogrulama = { tamam: true; girdi: SecGirdi } | { tamam: false }

const SAYI = /^\d{1,9}(\.\d{1,3})?$/
const sayiOku = (v: string | null): number | null => (v !== null && SAYI.test(v) ? parseFloat(v) : null)

/** Sorgu dizgisini doğrular; her alan sunucuda sınırlanır (sayı sınırı, enum, çap listede). Geçersiz → `{ tamam: false }`. */
export function secGirdisiOku(sp: URLSearchParams): SecDogrulama {
  const dil = sp.get('lang')
  if (dil !== 'tr' && dil !== 'en') return { tamam: false }
  const q = sayiOku(sp.get('q')), p = sayiOku(sp.get('p'))
  if (q === null || p === null || !(q > 0) || q > Q_AZAMI || p > P_AZAMI) return { tamam: false }
  const kulHam = sp.get('kul')
  const kul = kulHam === null || kulHam === '' ? null : KUL_ANAHTARLARI.includes(kulHam) ? kulHam : undefined
  if (kul === undefined) return { tamam: false }
  const cikis = sp.get('cikis')
  if (cikis !== 'kanal' && cikis !== 'duvar') return { tamam: false }
  const capHam = sp.get('cap')
  let cap: number | null = null
  if (capHam !== null && capHam !== '') {
    const c = /^\d{3,4}$/.test(capHam) ? parseInt(capHam, 10) : NaN
    if (!CAPLAR.includes(c)) return { tamam: false }
    cap = c
  }
  const turHam = sp.get('tur')
  const tur = turHam === null || turHam === '' ? null : /^[a-z0-9-]{1,64}$/.test(turHam) ? turHam : undefined
  if (tur === undefined) return { tamam: false }
  const altHam = sp.get('alt')
  const alt: { cap: number; p: number }[] = []
  if (altHam !== null && altHam !== '') {
    const parcalar = altHam.split(',')
    if (parcalar.length > ALT_AZAMI) return { tamam: false }
    for (const x of parcalar) {
      const [c, pp, fazla] = x.split(':')
      const cc = c !== undefined && /^\d{3,4}$/.test(c) ? parseInt(c, 10) : NaN
      const pv = sayiOku(pp ?? null)
      if (fazla !== undefined || !CAPLAR.includes(cc) || pv === null || pv > P_AZAMI) return { tamam: false }
      alt.push({ cap: cc, p: pv })
    }
  }
  return { tamam: true, girdi: { dil, q, p, kul, cikis, cap, tur, alt } }
}

/** Seçili kademenin hız bilgisi (yapısal; cümleyi istemci kurar). */
export interface SecHiz {
  /** Katalogdaki kademe adı (çok kademeli modelde); yoksa null */
  kademe: string | null
  /** "4 V" gibi gerilim kademesi (sayı metni, virgüllü olabilir); yoksa null */
  volt: string | null
  /** Çok eğrili modelde debi sırası; yön adı ("… yönü") ya da tek eğri için null */
  sira: 'dusuk' | 'orta' | 'yuksek' | null
}

export interface SecSatir {
  sku: string
  /** Model adı (katalog) */
  ad: string
  /** Seri kimliği */
  f: string
  /** Ürün grubu kimliği */
  d: string
  /** Ürün grubunun görünen adı */
  dal: string | null
  /** Marka ve seri adı, görsel ve model sayfası adresi: `FanAday`da YOK; Ürün'ün veri katmanı verirse dolar (şimdilik tanımsız) */
  marka?: string
  seri?: string
  gorsel?: string
  href?: string
  tip: FanTipi | null
  /** Bağlantı (ağız) çapı, mm */
  agiz: number | null
  /** Ses, dB(A), 3 m */
  ses: number | null
  /** Çalışma noktasında güç, W */
  guc: number | null
  /** Çalışma debisinin ihtiyaca oranı */
  r: number
  /** Çalışma noktası: debi m³/h ve basınç Pa */
  q: number
  p: number | null
  /** Çalışma noktasının kademe sırası */
  i: number
  /** Eğrisinin küçük ucunda çalışır (sıralama tercihi, model elenmez) */
  us: 0 | 1
  /** Mekân uygunluğu: "evet" | "kosullu"; süzgeç yoksa null */
  uyg: 'evet' | 'kosullu' | null
  /** Mekân süzgeci açık ve serinin o mekân için kaydı yok (elenmedi; satırda "mekân kaydı yok" notu) */
  kayitYok: boolean
  /** Aynı serideki öteki model sayısı */
  oteki: number
  hiz: SecHiz
  /** Her kademenin basınç-debi noktaları (kart eğrisi ve sonuç grafiği) */
  kademeler: Array<Array<[number, number]>>
}

export interface SecYaniti {
  durum: 'ok'
  /** Süzgeçsiz sayaçlar (çizim `AD.say`, `nUygun`, `nSinir`) */
  say: { nUygun: number; nSinir: number; buyuk: number; egrisiz: number; kisa: number; yetmez: number; bak: number; kayitsiz: number }
  /** Tür süzgecine uyan model ve seri sayısı */
  nModel: number
  nSeri: number
  /** Ürün grubu çipleri: model sayısına göre çoktan aza */
  turler: Array<{ d: string; ad: string; n: number }>
  /** `satirlar` gereğinden büyük yedeklerse true (uygun model yok) */
  yedek: boolean
  satirlar: SecSatir[]
  /** Daha dar çap ipucu: büyük çap yerine denenecek çap (HS2-33); yoksa null */
  dahaDar: number | null
}

const volt = (a: string): string | null => a.match(/(?:^|\()(\d+(?:,\d+)?) V\)?$/)?.[1] ?? null

function hizBilgisi(veri: FanVeriSeti, o: FanAdayiSonucu): SecHiz {
  const e = o.m.e === null ? undefined : veri.egri[o.m.e]
  const L = o.m.k ?? []
  const kademe = L.length >= 2 ? (L[o.k.i] ?? null) : null
  const ad = (L[o.k.i] ?? '') || ''
  if (!e || e.length < 2) return { kademe, volt: null, sira: null }
  const v = volt(ad)
  if (v) return { kademe, volt: v, sira: null }
  if (/yönü/.test(ad)) return { kademe, volt: null, sira: null }
  const qs = e.map((x) => Math.max(...x[0].map((p) => p[0])))
  const benim = qs[o.k.i] ?? 0
  const sira = qs.filter((x) => x < benim).length
  return { kademe, volt: null, sira: sira === 0 ? 'dusuk' : benim >= Math.max(...qs) ? 'yuksek' : 'orta' }
}

function satirKur(veri: FanVeriSeti, o: FanSeriSonucu): SecSatir {
  const e = o.m.e === null ? [] : (veri.egri[o.m.e] ?? [])
  const lp = o.m.lp && (o.m.lp.length === e.length || e.length === 1) ? (o.m.lp[o.k.i] ?? null) : null
  const uyg = o.uyg ? (o.uyg[0] === 'evet' ? 'evet' : o.uyg[0] === 'kosullu' ? 'kosullu' : null) : null
  return {
    sku: o.m.s, ad: o.m.a, f: o.m.f, d: o.m.d, dal: veri.dal[o.m.d] ?? null,
    tip: o.m.y, agiz: o.m.c, ses: lp, guc: fanGucu(veri, o),
    r: o.r, q: o.k.x.q, p: o.k.x.p, i: o.k.i, us: o.us, uyg, kayitYok: o.ks === 1, oteki: o.oteki.length, hiz: hizBilgisi(veri, o),
    kademeler: e.map((k) => k[0].map((n): [number, number] => [n[0], n[1]])),
  }
}

/** Hesaplanamaz girdide (debi ya da basınç geçersiz) `adaylar` null verir; uç bunu 400 sayar. */
export function secHesapla(veri: FanVeriSeti, g: SecGirdi): SecYaniti | null {
  const A = adaylar(FanEgrisi, veri, g.q, g.p, g.kul, g.cikis, g.cap)
  if (!A) return null
  const sayac = new Map<string, number>()
  A.uygun.forEach((o) => sayac.set(o.m.d, (sayac.get(o.m.d) ?? 0) + 1 + o.oteki.length))
  const turler = [...sayac.entries()].sort((a, b) => b[1] - a[1]).map(([d, n]) => ({ d, ad: veri.dal[d] ?? d, n }))
  const tur = g.tur !== null && turler.some((t) => t.d === g.tur) ? g.tur : null
  const uygun = tur === null ? A.uygun : A.uygun.filter((o) => o.m.d === tur)
  const yedek = A.uygun.length === 0
  const kaynak = yedek ? A.buyuk.slice(0, YEDEK_AZAMI) : uygun.slice(0, SATIR_AZAMI)
  /* HS2-33: ilk uygun model küçük uçtaysa, listenin başını küçük uçtan çıkaran en geniş daha dar çap (çizim `dahaDar`) */
  let dahaDar: number | null = null
  const ilk = A.uygun[0]
  if (g.cikis === 'kanal' && g.cap !== null && ilk && ilk.us) {
    for (const c of g.alt) {
      const i = adaylar(FanEgrisi, veri, g.q, c.p, g.kul, g.cikis, c.cap)?.uygun[0]
      if (i && i.ts === 0 && i.cs === 0 && !i.us) { dahaDar = c.cap; break }
    }
  }
  return {
    durum: 'ok',
    say: { nUygun: A.nUygun, nSinir: A.nSinir, buyuk: A.say.buyuk, egrisiz: A.say.egrisiz, kisa: A.say.kisa, yetmez: A.say.yetmez, bak: A.say.bak, kayitsiz: A.say.kayitsiz },
    nModel: uygun.reduce((t, o) => t + 1 + o.oteki.length, 0),
    nSeri: uygun.length,
    turler,
    yedek,
    satirlar: kaynak.map((o) => satirKur(veri, o)),
    dahaDar,
  }
}

export type SecYukleyici = (dil: Dil) => Promise<FanVeriSeti>
export interface SecSonucu { durum: 200 | 400 | 503; govde: SecYaniti | { durum: 'gecersiz' | 'veri-yok' } }

/**
 * Uç çekirdeği: sorguyu doğrular, veriyi enjekte edilen yükleyiciden okur, sonucu üretir.
 * Yükleyici hata verirse 503 `veri-yok` (ayrıntı sızdırılmaz; çağıran günlüğe yazar). Hesaplanamayan girdi 400.
 */
export async function hesaplaSecIsle(sp: URLSearchParams, yukle: SecYukleyici, hataBildir?: (hata: unknown) => void): Promise<SecSonucu> {
  const d = secGirdisiOku(sp)
  if (!d.tamam) return { durum: 400, govde: { durum: 'gecersiz' } }
  let veri: FanVeriSeti
  try {
    veri = await yukle(d.girdi.dil)
  } catch (hata) {
    hataBildir?.(hata)
    return { durum: 503, govde: { durum: 'veri-yok' } }
  }
  const s = secHesapla(veri, d.girdi)
  return s ? { durum: 200, govde: s } : { durum: 400, govde: { durum: 'gecersiz' } }
}

/** Uç ve istemcinin ortak anahtarı: aynı sorgu, aynı yanıt (istemci önbelleği ve debounce bunu kullanır). */
export interface SecSorgu {
  dil: Dil
  q: number
  p: number
  kul: string | null
  cikis: FanCikis
  cap: number | null
  tur: string | null
  alt: ReadonlyArray<{ cap: number; p: number }>
}
export const secSorguDizgisi = (s: SecSorgu): string => {
  const sp = new URLSearchParams()
  sp.set('lang', s.dil)
  sp.set('q', String(s.q))
  sp.set('p', String(s.p))
  if (s.kul) sp.set('kul', s.kul)
  sp.set('cikis', s.cikis)
  if (s.cap !== null) sp.set('cap', String(s.cap))
  if (s.tur) sp.set('tur', s.tur)
  if (s.alt.length) sp.set('alt', s.alt.map((x) => `${x.cap}:${x.p}`).join(','))
  return sp.toString()
}

/**
 * İstemcinin "daha dar çap" listesi: ana kanalın çapının altındaki çaplar büyükten küçüğe, en çok ucun kabul ettiği kadar; hızı sınırı aşan ilk çapta durur
 * (çizim `dahaDar`). `enDar`: yöntemin hesapladığı çap; ondan darı önerilmez (TSR-336).
 */
export function darCapListesi(hat: readonly HatSatiri[], hatCap: number, Q: number, hatDirenci: (hat: readonly HatSatiri[], Q: number) => { P: number; hizli: boolean }, enDar = 0): Array<{ cap: number; p: number }> {
  const kan = hat.find((r) => r.tip === 'yuvarlak' && r.parca === undefined)
  if (!kan) return []
  const cikti: Array<{ cap: number; p: number }> = []
  for (const c of CAPLAR.filter((x) => x < hatCap && x >= enDar).reverse().slice(0, ALT_AZAMI)) {
    const h2 = hatDirenci(hat.map((r) => (r === kan ? { ...r, cap: String(c) } : r)), Q)
    if (h2.hizli) break
    cikti.push({ cap: c, p: h2.P })
  }
  return cikti
}
