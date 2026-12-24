import type { Dil } from '@/lib/dil'
import { KATALOG_ADI } from '@/lib/katalog/icerik/katalog-modu'

/**
 * Seri ailesi (üst aile) editoryal içeriği (URN-312 / KTL-224, OPS-825): `katalog_ust_aile.icerik jsonb` (nesne, en çok 64 KB, çoğu ailede `null`).
 * Katalog paketi yazar; biçimi `seri_kaydi` kalıbıdır: her metin `{ tr, en }`. Okuyucu YALNIZ bu dosyadaki çözümleyiciyi kullanır: bozuk ya da eksik
 * alan atlanır (o bölüm çizilmez), hata fırlatılmaz; içerik uydurulmaz. `null` içerik = aile sayfasında içeriğe bağlı bölümlerin hiçbiri çizilmez
 * (iddia, seri makaleleri, kaynak, SSS, fan performansı, katalog modu).
 * Katalog modunun sayfa katmanları (17 sayfa görsel ve tablo) bu alana girmez (64 KB sınırı); bu parça yalnız başlık, sayfa aralıkları ve metinleri taşır.
 */

export interface AileMetni {
  tr: string
  en: string
}

export interface AileSeriOzeti {
  /** Seri makalesinin tek cümlelik özeti; yoksa `null` (makale metinsiz çizilir, örn. Lineo ES). */
  metin: AileMetni | null
  /** "Ne zaman uygun değil" sınırı; aile kipinde çizilmez (AL-28) ama veri korunur. */
  sinir: AileMetni | null
}

export interface AileSorusu {
  s: AileMetni
  c: AileMetni
}

export interface AileKatalogGirisi {
  no: number
  baslik: AileMetni
  metin: { tr: string[]; en: string[] }
  kaynakSayfa: AileMetni
}

export interface AileKatalogModu {
  /** Katalog adı = veri dosyası `katalog-modu/<katalog>.<dil>.json`; alan yoksa `null` (bkz. `katalogDosyasiAdi`: yalnız üst aile kodu `lineo` iken Lineo sayılır). */
  katalog: string | null
  baslik: AileMetni
  toplam: number
  /** Seri koduna göre katalog sayfaları [tablo, eğri]; eğri sayfası eşlemede yoksa `null` (görüntüleyici katman metninden arar). */
  sayfa: Record<string, [number, number | null]>
  giris: AileKatalogGirisi | null
  tabloBaslik: AileMetni | null
  tabloMetin: AileMetni | null
  sutunlar: { tr: string[]; en: string[] } | null
  egriBaslik: AileMetni | null
  egriMetin: AileMetni | null
}

export interface AileIcerik {
  iddia: AileMetni | null
  kaynak: AileMetni | null
  /** Anahtar: seri kodu (`katalog_aile.kod`). Anahtarı olmayan seri için makale metinsiz çizilir. */
  ozet: Record<string, AileSeriOzeti>
  sss: AileSorusu[]
  sesNot: AileMetni | null
  katalogModu: AileKatalogModu | null
}

type Kayit = Record<string, unknown>

const kayitMi = (v: unknown): v is Kayit => v !== null && typeof v === 'object' && !Array.isArray(v)
const dolu = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** `{ tr, en }` metni: iki dilden biri bile boşsa `null` (yarım çeviri yüzeye çıkmaz). */
function metinCoz(v: unknown): AileMetni | null {
  if (!kayitMi(v)) return null
  const tr = v['tr']
  const en = v['en']
  if (!dolu(tr) || !dolu(en)) return null
  return { tr: tr.trim(), en: en.trim() }
}

function paragraflar(v: unknown): string[] {
  return Array.isArray(v) ? v.filter(dolu).map((p) => p.trim()) : []
}

function sutunlar(v: unknown): { tr: string[]; en: string[] } | null {
  if (!kayitMi(v)) return null
  const tr = paragraflar(v['tr'])
  const en = paragraflar(v['en'])
  return tr.length === 0 || en.length === 0 ? null : { tr, en }
}

function katalogModuCoz(v: unknown): AileKatalogModu | null {
  if (!kayitMi(v)) return null
  const baslik = metinCoz(v['baslik'])
  const toplam = v['toplam']
  if (baslik === null || typeof toplam !== 'number' || !Number.isFinite(toplam) || toplam <= 0) return null
  const sayfa: Record<string, [number, number | null]> = {}
  const ham = v['sayfa']
  if (kayitMi(ham)) {
    for (const [kod, aralik] of Object.entries(ham)) {
      // Prototip (Aile.dc.html:127): `KS[s][0]` tablo, `KS[s][1] != null` ise eğri; tek elemanlı eşleme ([tablo]) geçerlidir, eğri sayfası katman metninden bulunur.
      if (!Array.isArray(aralik) || (aralik.length !== 1 && aralik.length !== 2) || typeof aralik[0] !== 'number') continue
      const son = aralik[1]
      sayfa[kod] = [aralik[0], typeof son === 'number' ? son : null]
    }
  }
  let giris: AileKatalogGirisi | null = null
  const g = v['giris']
  if (kayitMi(g)) {
    const gBaslik = metinCoz(g['baslik'])
    const gKaynak = metinCoz(g['kaynakSayfa'])
    const gMetin = kayitMi(g['metin']) ? { tr: paragraflar(g['metin']['tr']), en: paragraflar(g['metin']['en']) } : null
    const no = g['no']
    if (gBaslik !== null && gKaynak !== null && gMetin !== null && typeof no === 'number') giris = { no, baslik: gBaslik, metin: gMetin, kaynakSayfa: gKaynak }
  }
  const ad = v['katalog']
  const katalog = ad === undefined ? null : typeof ad === 'string' && KATALOG_ADI.test(ad.trim()) ? ad.trim() : undefined
  if (katalog === undefined) return null
  return {
    katalog,
    baslik,
    toplam,
    sayfa,
    giris,
    tabloBaslik: metinCoz(v['tabloBaslik']),
    tabloMetin: metinCoz(v['tabloMetin']),
    sutunlar: sutunlar(v['sutunlar']),
    egriBaslik: metinCoz(v['egriBaslik']),
    egriMetin: metinCoz(v['egriMetin']),
  }
}

/** Ham `icerik` değerini çözer: nesne değilse ya da hiçbir alanı dolu değilse `null`. */
export function aileIcerigiCoz(ham: unknown): AileIcerik | null {
  if (!kayitMi(ham)) return null
  const ozet: Record<string, AileSeriOzeti> = {}
  const ozetHam = ham['ozet']
  if (kayitMi(ozetHam)) {
    for (const [kod, o] of Object.entries(ozetHam)) {
      if (!kayitMi(o)) continue
      ozet[kod] = { metin: metinCoz(o['metin']), sinir: metinCoz(o['sinir']) }
    }
  }
  const sss: AileSorusu[] = []
  if (Array.isArray(ham['sss'])) {
    for (const q of ham['sss']) {
      if (!kayitMi(q)) continue
      const s = metinCoz(q['s'])
      const c = metinCoz(q['c'])
      if (s !== null && c !== null) sss.push({ s, c })
    }
  }
  const sonuc: AileIcerik = {
    iddia: metinCoz(ham['iddia']),
    kaynak: metinCoz(ham['kaynak']),
    ozet,
    sss,
    sesNot: metinCoz(ham['sesNot']),
    katalogModu: katalogModuCoz(ham['katalogModu']),
  }
  const bos = sonuc.iddia === null && sonuc.kaynak === null && Object.keys(ozet).length === 0 && sss.length === 0 && sonuc.sesNot === null && sonuc.katalogModu === null
  return bos ? null : sonuc
}

/**
 * Katalog modunun veri dosyası adı. Alan yazılıysa o; yoksa YALNIZ üst aile kodu `lineo` iken `lineo` (DB'deki ilk Lineo içeriği alanı taşımıyor). Başka her yerde `null`
 * (düğme çizilmez): alanı unutulmuş kayıt başka serinin sayfasında Lineo kataloğunu açmaz (OPS 24 Aralık).
 */
export function katalogDosyasiAdi(km: AileKatalogModu, ustAileKodu: string | null): string | null {
  return km.katalog ?? (ustAileKodu === 'lineo' ? 'lineo' : null)
}

/**
 * Üst ailesi olmayan tek serinin katalog modu (OPS kararı 24 Aralık): `katalog_aile.seri_kaydi.katalogModu`, biçimi `katalog_ust_aile.icerik.katalogModu` ile
 * BİREBİR aynı ve aynı çözümleyiciden geçer. Bozuk ya da eksik ise `null` (düğme çizilmez).
 */
export function seriKaydiKatalogModu(seriKaydi: unknown): AileKatalogModu | null {
  return kayitMi(seriKaydi) ? katalogModuCoz(seriKaydi['katalogModu']) : null
}

/**
 * Aile sayfasında seri anlatımı tek cümledir (prototip Aile.dc.html:151: `search(/[.!?](\s|$)/)`; sınır ve ayrıntı seri sayfasında).
 * İlk cümle sonu yoksa ya da metnin başındaysa metin olduğu gibi döner.
 */
export function ilkCumle(metin: string): string {
  const n = metin.search(/[.!?](\s|$)/)
  return n > 0 ? metin.slice(0, n + 1) : metin
}

/** Dile göre metin. */
export const aileMetni = (m: AileMetni | null | undefined, dil: Dil): string | null => (m === null || m === undefined ? null : dil === 'tr' ? m.tr : m.en)
