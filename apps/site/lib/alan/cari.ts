/**
 * Cari alanı: saf işlevler (ADM-16 dilim 2): cari kodu, biçim denetimi (vergi no, vade, risk, e-posta, telefon),
 * VKN/TCKN sağlaması, risk limiti ve kullanımı (kuruş), yeni cari varsayılanları.
 *
 * Kaynak: prototip _kart/cari.js (+ risk kullanımı için belge.js), ADM-16. Eşlik: `__eslik__/cari.json`
 * (üretici `__eslik__/uret.mjs`, elle koşar); davranış prototiple birebirdir.
 * Prototipte depodan ya da başka modülden okunan her şey (cari kartı, ekstre bakiyesi, ayar, belge ve evrak listesi)
 * burada girdi olarak verilir; bu dosya veri okumaz ve yazmaz. Cari kodunun sayacı (sequence) veritabanının işidir.
 * UI metni yok: hata kodu ya da alan adı döner.
 */
import { kurus, toplam, type BelgeSatiri, type Sayisal } from './belge'

export type BicimAlani = 'vergiNo' | 'vade' | 'risk' | 'eposta' | 'tel'

export interface BicimHatasi {
  alan: BicimAlani
  sekme: 'bilgiler' | 'yetkililer'
  /** Yetkili sekmesindeki hatalarda yetkilinin sırası. */
  i?: number
}

export interface BicimDenetimi {
  vergiNo?: string | null
  vade?: Sayisal
  risk?: Sayisal
  yetkililer?: readonly { eposta?: string | null; tel?: string | null }[] | null
}

export interface HizliCariGirdisi {
  vergiNo?: string | null
  eposta?: string | null
  tel?: string | null
}

export interface CariAyari {
  vade: string | number
  para: string
  odeme: string
  /** Risk kuralı: `yok` | `uyar` | `engelle`. */
  risk: string
  zVergi: boolean
  zYetkili: boolean
  zAdres: boolean
  mutGun: string
  /** Açıksa açık teklifler de riske girer. */
  riskTeklif?: boolean
}

/** Saklanan ayarın ham hâli: alanlar eksik ya da boş olabilir. */
export type CariAyarHam = { readonly [K in keyof CariAyari]?: CariAyari[K] | null }

export interface CariYetkili {
  id?: string
  ad?: string
  unvan?: string
  tel?: string
  eposta?: string
  birincil?: boolean
}

export interface Cari {
  id: string | null
  kod: string
  tur: 'tuzel' | 'sahis'
  unvan: string
  kisaAd: string
  vergiDairesi: string
  vergiNo: string
  efatura: boolean
  senaryo: string
  eIrsaliye: boolean
  sektor: string
  web: string
  anaCari: string
  kanal: string[]
  teslim: string
  uyari: string
  blokaj: boolean
  blokajNeden: string
  roller: string[]
  grup: string
  bayi: boolean
  vade: string | number
  odeme: string
  para: string
  risk: string
  sorumlu: string
  etiket: string
  not: string
  pasif: boolean
  yetkililer: CariYetkili[]
  adresler: unknown[]
  fatura: { unvan: string; eposta: string; etiket: string; muhasebeKodu: string; tevkifat: string }
  bankalar: unknown[]
  teminatlar: unknown[]
  dosyalar: unknown[]
}

export interface YeniCariGirdisi {
  vade?: string | number | null
  odeme?: string | null
  para?: string | null
}

export interface RiskBelgesi {
  id?: string
  tur?: string
  cari?: string
  durum?: string
  para?: string
  kur?: Sayisal
  iade?: boolean
  bag?: readonly { belge?: string }[]
  satirlar?: readonly BelgeSatiri[]
}

export interface RiskEvraki {
  cari?: string
  yon?: string
  durum?: string
  /** Kuruş (prototip ham toplar). */
  tutar?: Sayisal
}

export interface RiskGirdisi {
  /** Cari kartındaki risk limiti metni (TL, Türkçe yazım); cari yoksa `undefined`. */
  limit?: string | null
  /** Cari ekstresinin bakiyesi (kuruş). */
  bakiye?: number
  belge: RiskBelgesi
  /** Aynı kayıt deposundaki belgeler (açık sipariş ve teklifleri bulmak için). */
  belgeler: readonly RiskBelgesi[]
  evraklar: readonly RiskEvraki[]
  ayar: { risk?: string; riskTeklif?: boolean }
  /** Kural `yok` olsa da hesapla (rapor ekranları). */
  hep?: boolean
}

export interface RiskSonucu {
  kural: string
  /** Kuruş. */
  limit: number
  bakiye: number
  siparis: number
  bu: number
  evrak: number
  teklif: number
  toplam: number
  /** Yüzde (tamsayı). */
  oran: number
  asar: boolean
}

export type RiskKarari = 'gec' | 'uyar' | 'engelle'

export const CARI_AYAR0: Readonly<CariAyari> = {
  vade: '30',
  para: 'TRY',
  odeme: 'havale',
  risk: 'uyar',
  zVergi: false,
  zYetkili: false,
  zAdres: false,
  mutGun: '15',
}

const rakam = (s: unknown): string => String(s || '').replace(/\D/g, '')

/**
 * Cari kodu: `C-` + en az 4 hane (C-0001). `sira` çağıranın verdiği sayaçtır; 9999'u aşınca hane sayısı artar.
 * Veritabanı biçimiyle AYNI olmalıdır: `cari.kod` CHECK'i `^C-[0-9]{4,9}$` (ERP-1b, `erp_kod_tetigi`; OPS kararı 15 Aralık 2026).
 */
export function cariKod(sira: number): string {
  return 'C-' + String(sira).padStart(4, '0')
}

/**
 * Kart biçim denetimi (kaydı durdurur): vergi no/TCKN yalnız rakam ve 10 ya da 11 hane; vade tamsayı gün; risk yalnız rakam,
 * nokta, virgül, boşluk; yetkili e-postası a@b.c; telefon yalnız rakam ve + ( ) - boşluk, en az 10 rakam.
 * Sıra: vergi no, vade, risk, sonra yetkili yetkili (e-posta, telefon).
 */
export function bicimHata(k: BicimDenetimi): BicimHatasi[] {
  const H: BicimHatasi[] = []
  const vn = String(k.vergiNo || '').trim()
  if (vn && !/^\d{10,11}$/.test(vn.replace(/\s/g, ''))) H.push({ alan: 'vergiNo', sekme: 'bilgiler' })
  if (String(k.vade ?? '').trim() && !/^\d+$/.test(String(k.vade).trim())) H.push({ alan: 'vade', sekme: 'bilgiler' })
  if (String(k.risk ?? '').trim() && !/^[\d.,\s]+$/.test(String(k.risk).trim())) H.push({ alan: 'risk', sekme: 'bilgiler' })
  ;(k.yetkililer || []).forEach((y, i) => {
    if (y.eposta && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(y.eposta).trim())) H.push({ alan: 'eposta', sekme: 'yetkililer', i })
    if (y.tel && (!/^[\d\s()+-]+$/.test(String(y.tel)) || rakam(y.tel).length < 10)) H.push({ alan: 'tel', sekme: 'yetkililer', i })
  })
  return H
}

/** Hızlı ekleme: kartla aynı biçim kuralı; dönen değer hatalı alan adlarıdır. */
export function hizliHata(d: HizliCariGirdisi | null | undefined): BicimAlani[] {
  return bicimHata({
    vergiNo: d?.vergiNo || '',
    yetkililer: [{ eposta: d?.eposta || '', tel: d?.tel || '' }],
  }).map((x) => x.alan)
}

/**
 * Vergi no sağlaması (uyarı; kaydı durdurmaz): boşsa `null`. Rakam dışı karakterler atılır, sonra hane sayısına bakılır.
 * VKN (10 hane): i=0..8 için t=(d+9-i)%10, r=(t·2^(9-i))%9 (t≠0 ve r=0 ise 9); kontrol hanesi (10-Σr%10)%10.
 * TCKN (11 hane): ilk hane 0 değil; 10. hane ((1,3,5,7,9. hane)·7 - (2,4,6,8. hane)) mod 10; 11. hane ilk on hanenin toplamı mod 10.
 * Algoritma kaynağı prototipteki yoruma göre ikincil kaynaklardır; GİB/NVİ belgesi okunmadı.
 */
export function vergiGecerli(no: string | null | undefined): boolean | null {
  const n = rakam(no)
  if (!n) return null
  const d = n.split('').map(Number)
  const h = (i: number): number => d[i] ?? 0
  if (n.length === 10) {
    let t0 = 0
    for (let i = 0; i < 9; i++) {
      const t = (h(i) + 9 - i) % 10
      let r = (t * 2 ** (9 - i)) % 9
      if (t !== 0 && r === 0) r = 9
      t0 += r
    }
    return (10 - (t0 % 10)) % 10 === h(9)
  }
  if (n.length === 11) {
    if (!h(0)) return false
    const x = ((((h(0) + h(2) + h(4) + h(6) + h(8)) * 7 - (h(1) + h(3) + h(5) + h(7))) % 10) + 10) % 10
    return x === h(9) && d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === h(10)
  }
  return false
}

/**
 * Risk limiti (TL) tek okuma yeri: alan Türkçe yazılır, nokta binlik, virgül ondalık ("250.000" = 250 000; "1.500,50").
 * Geçersiz, sıfır ya da negatif değer 0 (limit yok) sayılır. Sayı tipi bilerek kabul edilmez: 1500.5 sayısı "15005" okunurdu.
 */
export function riskTL(risk: string | null | undefined): number {
  const n = Number(String(risk ?? '').replace(/\s/g, '').replace(/\./g, '').replace(',', '.'))
  return n > 0 && isFinite(n) ? n : 0
}

/** Cari ayarı: kayıtlı ham değerin üstüne varsayılanlar; boş vade varsayılana döner (sıfır = peşin korunur). */
export function cariAyar(ham: CariAyarHam | null | undefined): CariAyari {
  const o = { ...CARI_AYAR0, ...(ham ?? {}) } as CariAyari
  if (!String(o.vade ?? '').trim()) o.vade = CARI_AYAR0.vade
  return o
}

/** Boş cari kartı (müşteri rolüyle başlar). */
export function bosCari(): Cari {
  return {
    id: null,
    kod: '',
    tur: 'tuzel',
    unvan: '',
    kisaAd: '',
    vergiDairesi: '',
    vergiNo: '',
    efatura: false,
    senaryo: 'ticari',
    eIrsaliye: false,
    sektor: '',
    web: '',
    anaCari: '',
    kanal: [],
    teslim: '',
    uyari: '',
    blokaj: false,
    blokajNeden: '',
    roller: ['musteri'],
    grup: '',
    bayi: false,
    vade: '',
    odeme: '',
    para: 'TRY',
    risk: '',
    sorumlu: '',
    etiket: '',
    not: '',
    pasif: false,
    yetkililer: [],
    adresler: [],
    fatura: { unvan: '', eposta: '', etiket: '', muhasebeKodu: '', tevkifat: '' },
    bankalar: [],
    teminatlar: [],
    dosyalar: [],
  }
}

/** Yeni cari: boş kart + ayardaki vade, ödeme şekli ve para birimi. */
export function yeniCari(ayar: CariAyari): Cari {
  return { ...bosCari(), vade: ayar.vade, para: ayar.para, odeme: ayar.odeme }
}

/**
 * Yeni (kimliksiz) cari kaydedilirken hangi yoldan açılırsa açılsın (kart, hızlı ekleme, aday, içe aktarma) vade, ödeme ve para
 * verilmemişse ayardan gelir; verilen değer korunur (vade 0 = peşin de korunur). Kimlikli kayda uygulanmaz (çağıranın işi).
 */
export function yeniCariAlanlari(
  k: YeniCariGirdisi,
  ayar: CariAyari,
): { vade: string | number; odeme: string; para: string } {
  return {
    vade: k.vade !== undefined && k.vade !== null && k.vade !== '' ? k.vade : ayar.vade,
    odeme: k.odeme || ayar.odeme,
    para: k.para || ayar.para,
  }
}

const SIPARIS_ACIK = ['acik', 'kismi_sevk', 'sevk_edildi']
const TEKLIF_ACIK = ['gonderildi', 'onay_bekliyor', 'kabul', 'kismi_siparis']
/** Bu belge riske girmez: sonuçlanmış ya da kendiliğinden kapanmış durumlar. */
const BU_BELGE_RISKSIZ = ['siparise_dondu', 'kayip', 'iptal', 'eski_surum', 'suresi_doldu', 'faturalandi', 'kapandi']
/** Tahsil edilmemiş müşteri çek/senedi: tahsil, iade ve karşılıksız riske girmez. */
const EVRAK_RISKTE = ['portfoyde', 'tahsilde', 'teminatta', 'ciro']

const listede = (liste: readonly string[], durum: string | undefined): boolean => durum !== undefined && liste.includes(durum)

/** Belgenin TL karşılığı (kuruş): genel toplam × kur (yabancı parada kur yoksa ya da geçersizse 1). */
const belgeTL = (x: RiskBelgesi): number =>
  Math.round(toplam(x).genel * (x.para && x.para !== 'TRY' ? Number(x.kur) || 1 : 1))

/**
 * Risk kullanımı (kuruş): bakiye + onaylı ama faturası kesilmemiş siparişler + bu belge + tahsil edilmemiş evrak (+ ayar açıksa açık
 * teklifler) cari limitini aşıyor mu. Limit yoksa, cari yoksa ya da kural `yok` ise (`hep` hariç) `null`.
 * Bu belgeye bağlı (ya da bu belgenin bağlı olduğu) belgeler ikinci kez sayılmaz; başka cari ve kendisi sayılmaz.
 */
export function riskKullanimi(g: RiskGirdisi): RiskSonucu | null {
  const b = g.belge
  if (!b.cari) return null
  const lim = riskTL(g.limit)
  if (!lim) return null
  const kural = g.ayar.risk || 'uyar'
  if (kural === 'yok' && !g.hep) return null
  const bagli = (x: RiskBelgesi): boolean =>
    (b.bag || []).some((y) => y.belge === x.id) || (x.bag || []).some((y) => y.belge === b.id)
  const bakiye = g.bakiye || 0
  const siparis = g.belgeler
    .filter((x) => x.tur === 'siparis' && x.cari === b.cari && x.id !== b.id && !bagli(x) && listede(SIPARIS_ACIK, x.durum))
    .reduce((s, x) => s + belgeTL(x), 0)
  const bu =
    (b.tur === 'fatura' && b.durum === 'kesildi') || b.iade || listede(BU_BELGE_RISKSIZ, b.durum) ? 0 : belgeTL(b)
  const evrak = g.evraklar
    .filter((e) => e.cari === b.cari && e.yon === 'alinan' && listede(EVRAK_RISKTE, e.durum))
    .reduce((s, e) => s + (Number(e.tutar) || 0), 0)
  const teklif = g.ayar.riskTeklif
    ? g.belgeler
        .filter(
          (x) =>
            (x.tur || 'teklif') === 'teklif' && x.cari === b.cari && x.id !== b.id && !bagli(x) && listede(TEKLIF_ACIK, x.durum),
        )
        .reduce((s, x) => s + belgeTL(x), 0)
    : 0
  const toplamRisk = bakiye + siparis + bu + evrak + teklif
  const limit = kurus(lim)
  return {
    kural,
    limit,
    bakiye,
    siparis,
    bu,
    evrak,
    teklif,
    toplam: toplamRisk,
    oran: Math.round((toplamRisk / limit) * 100),
    asar: toplamRisk > limit,
  }
}

/** Risk sonucundan karar: aşım yoksa geçer; aşımda kural `engelle` ise engeller, değilse uyarır (işlem yine gider). */
export function riskKarari(s: RiskSonucu | null): RiskKarari {
  if (!s || !s.asar) return 'gec'
  return s.kural === 'engelle' ? 'engelle' : 'uyar'
}
