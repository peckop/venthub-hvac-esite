import type { Dil } from '@/lib/dil'
import { sayfaAtfiniAyikla } from './sayfa-atfi'

/**
 * Seri kaydı (URN-286): `katalog_aile.seri_kaydi` jsonb alanının SAF ayrıştırıcısı (Katalog yazımı, 2026-12-22; canlıda Lineo Quiet ve In-Line
 * Circular). Metinler `{ tr, en }` çiftidir; çizilen dilin metni yoksa o öğe düşer (kural 7: başka dilden ödünç alınmaz). Bu ayrıştırıcı yalnız
 * prototipin çizdiği bölümleri okur: `bloklar` (Ayrıntılar), `aksesuar` (Aksesuarlar şeridi; bölüm yoksa şerit yok, bloklardan ÜRETİLMEZ), `sss`.
 * `kullanimBicim` ve `kullanimNot` editör notudur, okunmaz. Biçim bozuksa ilgili bölüm boş gelir, sayfa düşmez.
 */

export interface SeriKaydiOgesi {
  b: string
  t: string
}

export interface SeriKaydiBlogu {
  baslik: string
  kaynak?: string
  ogeler: readonly SeriKaydiOgesi[]
  /** Prototip `seriKaydi`: TR başlığı "Yapı" ile başlayan blok (kesit varken seri sayfası bu bloğu çizmez, `Aile.dc.html:144`). Dilden bağımsız, TR başlıktan okunur. */
  yapi?: true
}

export interface SeriKaydiAksesuari {
  kaynak?: string
  ogeler: readonly SeriKaydiOgesi[]
}

export interface SeriKaydiSorusu {
  soru: string
  cevap: string
}

/** "Hangisi bana göre" kartı (prototip `Aile.dc.html:25`): başlık ve kısa açıklama; `seri` başka bir serinin kodudur (kart o serinin sayfasına aittir). */
export interface SeriKaydiSecimi {
  ad: string
  ne: string
  seri?: string
}

export interface SeriKesitIsareti {
  /** Görsel genişliğinin yüzdesi (0–100). */
  x: number
  /** Görsel yüksekliğinin yüzdesi (0–100). */
  y: number
  ad: string
  aciklama?: string
}

/** "Yapısı ve parçaları" kesiti (prototip DS `CutawayView`); işaretsiz ya da görselsiz kesit `null` olur (çizilmez). */
export interface SeriKesidi {
  baslik?: string
  gorsel: string
  alt: string
  isaretler: readonly SeriKesitIsareti[]
}

/** Prototipteki `lineo.<dil>.json` `ozet[seri]` metni: `metin` özet paragrafı, `sinir` "ne zaman uygun değil" cümlesi. */
export interface SeriOzetMetni {
  metin: string
  sinir?: string
}

export interface SeriKaydi {
  bloklar: readonly SeriKaydiBlogu[]
  aksesuar: SeriKaydiAksesuari | null
  sss: readonly SeriKaydiSorusu[]
  hangisi: readonly SeriKaydiSecimi[]
  kesit: SeriKesidi | null
  /** Seri özet paragrafı ve "ne zaman uygun değil" cümlesi (Katalog PR 3274, `seri_kaydi.ozetMetin`); bölüm yoksa `null` (sayfa çizmez). */
  ozetMetin: SeriOzetMetni | null
  /** Kısa seri adı (`seri_kaydi.kisaAd`, örn. "Lineo Quiet"); `katalog_aile.kisa_ad_*` canlıda boş olduğu için yedek kaynak. */
  kisaAd: string | null
  /** Seri kapağı alt başlığı (`seri_kaydi.altBaslik` {tr,en}, SR-21; prototip `aile.iddia` seri içeriğinden); yoksa `null` (kapakta satır çizilmez). */
  altBaslik: string | null
  /**
   * Katalog kaynak satırı (`seri_kaydi.katalogKaynak` {tr,en}, KTL-393; sayfa numarası yok: "Kaynak: Vortice LINEO kataloğu, Mayıs 2026 (193047)"). Model sayfasında
   * Ses bölümünün altında ve "Bu üründeki modeller" notunda çizilir (prototip `Urun.dc.html:27`, `:102`). AYRI alandır: bloklardaki ve aksesuardaki `kaynak`
   * (sayfa numaralı) karışmaz. Anahtar yok, boş ya da çizilen dilde metin yoksa `null` (başka dile düşülmez, satır çizilmez).
   */
  katalogKaynak: string | null
}

const kayit = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** `{ tr, en }` çiftinden bu dilin kırpılmış metni; yoksa ya da boşsa `null`. */
function metin(v: unknown, dil: Dil): string | null {
  if (!kayit(v)) return null
  const m = v[dil]
  if (typeof m !== 'string') return null
  const t = m.trim()
  return t === '' ? null : t
}

/** `seri_kaydi.kisaAd` (`{ tr, en }`) değerinin bu dildeki kırpılmış metni; tüm kaydı ayrıştırmadan (menü, site haritası, yazı seri bağlantıları). */
export function seriKisaAdMetni(kisaAd: unknown, dil: Dil): string | null {
  return metin(kisaAd, dil)
}

/** Ham `seri_kaydi` değerinden yalnız `kisaAd` alanı; kayıt nesne değilse `null`. */
export function seriKaydindanKisaAd(ham: unknown): unknown {
  return kayit(ham) ? (ham.kisaAd ?? null) : null
}

function ogeler(v: unknown, dil: Dil): SeriKaydiOgesi[] {
  if (!Array.isArray(v)) return []
  const sonuc: SeriKaydiOgesi[] = []
  for (const o of v) {
    if (!kayit(o)) continue
    const b = metin(o.b, dil)
    const t = metin(o.t, dil)
    if (b !== null && t !== null) sonuc.push({ b, t })
  }
  return sonuc
}

/**
 * Yedek okuma (SR-80/81, KTL-211): bazı seri kayıtlarında aksesuar listesi üst anahtar `aksesuar` yerine `bloklar` içinde başlığı "Aksesuarlar"
 * (EN "Accessories") olan bloktur. Üst anahtar yoksa o blok aksesuar bölümüne de alınır; prototip gibi Ayrıntılar'da da kalır
 * (blok listesinden çıkarılmaz). Üst anahtar varsa o kazanır.
 */
// Prototip kuralı (Aile.dc.html:173): başlıkta "aksesuar" ya da "accessor" geçen ilk blok (örn. "Kumanda ve aksesuarlar"); tam başlık eşlemesi değil.
const AKSESUAR_BASLIGI = /aksesuar|accessor/i
const aksesuarBasligiMi = (b: Record<string, unknown>): boolean => (['tr', 'en'] as const).some((d) => AKSESUAR_BASLIGI.test(metin(b.baslik, d) ?? ''))

export function seriKaydiOku(ham: unknown, dil: Dil): SeriKaydi | null {
  if (!kayit(ham)) return null
  const bloklar: SeriKaydiBlogu[] = []
  const ustAksesuarVar = kayit(ham.aksesuar) && ogeler(ham.aksesuar.ogeler, dil).length > 0
  let yedekAksesuar: SeriKaydiAksesuari | null = null
  if (Array.isArray(ham.bloklar)) {
    for (const b of ham.bloklar) {
      if (!kayit(b)) continue
      const baslik = metin(b.baslik, dil)
      const liste = ogeler(b.ogeler, dil)
      if (baslik === null || liste.length === 0) continue
      const kaynak = metin(b.kaynak, dil)
      // Prototip (Aile.dc.html:173 + :147 `bloklar` süzmesi yalnız kesit): şeride alınan blok Ayrıntılar'da da KALIR (OPS 24 Aralık; blok listesinden çıkarılmaz).
      if (!ustAksesuarVar && yedekAksesuar === null && aksesuarBasligiMi(b)) yedekAksesuar = { ogeler: liste, ...(kaynak === null ? {} : { kaynak }) }
      bloklar.push({ baslik, ogeler: liste, ...(kaynak === null ? {} : { kaynak }), ...(/^Yapı/.test(metin(b.baslik, 'tr') ?? '') ? { yapi: true as const } : {}) })
    }
  }
  let aksesuar: SeriKaydiAksesuari | null = yedekAksesuar
  if (kayit(ham.aksesuar)) {
    const liste = ogeler(ham.aksesuar.ogeler, dil)
    if (liste.length > 0) {
      const kaynak = metin(ham.aksesuar.kaynak, dil)
      aksesuar = { ogeler: liste, ...(kaynak === null ? {} : { kaynak }) }
    }
  }
  const sss: SeriKaydiSorusu[] = []
  if (Array.isArray(ham.sss)) {
    for (const q of ham.sss) {
      if (!kayit(q)) continue
      const soru = metin(q.s, dil)
      const cevap = metin(q.c, dil)
      if (soru === null || cevap === null) continue
      sss.push({ soru, cevap })
    }
  }
  const hangisi: SeriKaydiSecimi[] = []
  if (Array.isArray(ham.hangisi)) {
    for (const h of ham.hangisi) {
      if (!kayit(h)) continue
      const ad = metin(h.ad, dil)
      const ne = metin(h.ne, dil)
      if (ad === null || ne === null) continue
      hangisi.push({ ad, ne, ...(typeof h.seri === 'string' && h.seri.trim() !== '' ? { seri: h.seri.trim() } : {}) })
    }
  }
  const kesit = kesitOku(ham.kesit, dil)
  let ozetMetin: SeriOzetMetni | null = null
  if (kayit(ham.ozetMetin)) {
    const m = metin(ham.ozetMetin.metin, dil)
    const sinir = metin(ham.ozetMetin.sinir, dil)
    if (m !== null) ozetMetin = { metin: m, ...(sinir === null ? {} : { sinir }) }
  }
  const kisaAd = metin(ham.kisaAd, dil)
  const altBaslik = metin(ham.altBaslik, dil)
  const katalogKaynak = metin(ham.katalogKaynak, dil)
  if (bloklar.length === 0 && aksesuar === null && sss.length === 0 && hangisi.length === 0 && kesit === null && ozetMetin === null && kisaAd === null && altBaslik === null && katalogKaynak === null) return null
  return { bloklar, aksesuar, sss, hangisi, kesit, ozetMetin, kisaAd, altBaslik, katalogKaynak }
}


const oran = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? v : null)

/** Kesit: yalnız https görsel ve en az bir geçerli işaret (konum 0–100, çizilen dilde ad) varsa; aksi halde `null`. */
function kesitOku(ham: unknown, dil: Dil): SeriKesidi | null {
  if (!kayit(ham)) return null
  const gorsel = typeof ham.gorsel === 'string' ? ham.gorsel.trim() : ''
  if (!gorsel.startsWith('https://') || !Array.isArray(ham.isaretler)) return null
  const isaretler: SeriKesitIsareti[] = []
  for (const i of ham.isaretler) {
    if (!kayit(i)) continue
    const x = oran(i.x)
    const y = oran(i.y)
    const ad = metin(i.ad, dil)
    if (x === null || y === null || ad === null) continue
    const aciklama = metin(i.aciklama, dil)
    isaretler.push({ x, y, ad, ...(aciklama === null ? {} : { aciklama }) })
  }
  if (isaretler.length === 0) return null
  const baslik = metin(ham.baslik, dil)
  return { gorsel, alt: metin(ham.alt, dil) ?? '', isaretler, ...(baslik === null ? {} : { baslik }) }
}


/**
 * "Ürün hakkında" metni (prototip `Urun.dc.html`: `kyOge(/^(Kullanım yeri|Use|Application|Where)/i)`): seri kaydındaki ilk "Kullanım yeri"
 * öğesinin metni; sayfa atfı ("(s.10)") gösterimde ayıklanır. Öğe yoksa `null` (metin uydurulmaz).
 */
export function kullanimYeriMetni(kayit: SeriKaydi | null): string | null {
  if (kayit === null) return null
  for (const blok of kayit.bloklar) {
    for (const oge of blok.ogeler) {
      if (/^(Kullanım yeri|Use|Application|Where)/i.test(oge.b)) {
        const t = sayfaAtfiniAyikla(oge.t)
        if (t !== '') return t
      }
    }
  }
  return null
}

/**
 * Prototip `Urun.dc.html:142`: başka çapın örneği bu sayfada çizilmez. Cümleler ayrılır; "Ø100–150" gibi aralıklar çıkarıldıktan sonra kalan
 * "Ø<sayı>" çaplarının hepsi modelin çapına eşit değilse cümle düşer. Çapı olmayan cümle kalır. Hiç cümle kalmazsa `null`.
 */
export function ozetMetniniCapaGore(metin: string, cap: number | null): string | null {
  const cumleler = metin.split(/(?<=\.)\s+/)
  if (cap === null) return metin.trim() === '' ? null : metin.trim()
  const kalan = cumleler.filter((c) => {
    const caplar = [...c.replace(/Ø?\d+\s*[–-]\s*Ø?\d+/g, '').matchAll(/Ø(\d+)/g)].map((m) => m[1])
    return caplar.length === 0 || caplar.every((x) => x === String(cap))
  })
  const t = kalan.join(' ').trim()
  return t === '' ? null : t
}
