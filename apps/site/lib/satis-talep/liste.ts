import type { Json } from '@db/database.types'
import { adresiOku, adresiYaz } from '@/lib/panel/liste/adres'
import { ROL_ANAHTARLARI } from '@/lib/teklif/form/veri'
import { talepReferansi } from './okuma'
import type { TalepSatiri } from './tipler'

/**
 * Talepler listesinin saf yardımcıları (STS-47): satır → istemci kaydı, süzgeç, arama, sıralama, sayfalama, etiket anahtarları.
 * Ağ yok, saat yok, log yok. Kişisel veri YALNIZ ekrana gider.
 * Küme değerleri DB CHECK'lerindendir (satis_talep_tur_ck / kaynak_ck / durum_ck / red_nedeni_ck).
 */

export const TALEP_DURUMLARI = ['alindi', 'teklif_hazirlaniyor', 'teklif_gonderildi', 'reddedildi', 'kapandi'] as const
export const TALEP_KAYNAKLARI = ['site', 'eposta', 'telefon', 'whatsapp', 'fuar'] as const
export const TALEP_TURLERI = ['teklif', 'geri-arama'] as const
export const SAYFA_BOYUTU = 50

export interface TalepUrunu {
  ad: string
  sku: string
  adet: number
}

export interface TalepTeknik {
  debi: string | null
  basinc: string | null
  ses: string | null
}

/**
 * İstemciye giden dar kayıt: kiracı, KVKK onay/saklama alanları, bildirim durumu ve ham jsonb GİTMEZ.
 * Gösterilmeyen alan istemci paketine de girmez (veri en azı).
 */
export interface TalepKaydi {
  id: string
  no: string
  tur: string
  kaynak: string
  durum: string
  ad: string
  eposta: string | null
  telefon: string | null
  firma: string | null
  rol: string | null
  kanallar: readonly string[]
  il: string | null
  projeDurumu: string | null
  zaman: string | null
  projeAdi: string | null
  not: string | null
  ihtiyac: string | null
  teknik: TalepTeknik | null
  redNedeni: string | null
  olusturma: string
  urunler: readonly TalepUrunu[]
}

const nesneMi = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const metinli = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : null)

/** `urunler` jsonb dizisi: bozuk eleman düşer, satır düşmez. Ad yoksa SKU görünür. */
export function urunKalemleri(urunler: Json): readonly TalepUrunu[] {
  if (!Array.isArray(urunler)) return []
  const sonuc: TalepUrunu[] = []
  for (const oge of urunler) {
    if (!nesneMi(oge)) continue
    const sku = metinli(oge.sku) ?? ''
    const ad = metinli(oge.ad) ?? sku
    if (ad === '' && sku === '') continue
    const adet = typeof oge.adet === 'number' && Number.isFinite(oge.adet) ? oge.adet : 1
    sonuc.push({ ad, sku, adet })
  }
  return sonuc
}

function teknikOku(teknik: Json | null): TalepTeknik | null {
  if (!nesneMi(teknik)) return null
  const t = { debi: metinli(teknik.debi), basinc: metinli(teknik.basinc), ses: metinli(teknik.ses) }
  return t.debi === null && t.basinc === null && t.ses === null ? null : t
}

export function talepKaydi(s: TalepSatiri): TalepKaydi {
  return {
    id: s.id,
    no: talepReferansi(s.id),
    tur: s.tur,
    kaynak: s.kaynak,
    durum: s.durum,
    ad: s.ad,
    eposta: s.eposta,
    telefon: s.telefon,
    firma: s.firma,
    rol: s.rol,
    kanallar: s.donus_kanallari,
    il: s.il,
    projeDurumu: s.proje_durumu,
    zaman: s.zaman,
    projeAdi: s.proje_adi,
    not: s.ek_not,
    ihtiyac: s.ihtiyac,
    teknik: teknikOku(s.teknik),
    redNedeni: s.red_nedeni,
    olusturma: s.created_at,
    urunler: urunKalemleri(s.urunler),
  }
}

/** Satırın ikinci satırı: firma ya da proje adı. */
export const firmaVeyaProje = (k: TalepKaydi): string | null => k.firma ?? k.projeAdi

/** Küçük harf biçimi iki yanda da aynı (Türkçe yerel), büyük-küçük harf duyarsız arama için. */
const kucuk = (v: string): string => v.toLocaleLowerCase('tr')

/** Aranabilir metin: talep no, ad, e-posta, firma, proje adı, ürün adları ve SKU'lar. */
export function aramaMetni(k: TalepKaydi): string {
  return kucuk(
    [k.no, k.ad, k.eposta, k.firma, k.projeAdi, ...k.urunler.flatMap((u) => [u.ad, u.sku])].filter((p): p is string => p !== null && p !== '').join(' '),
  )
}

export interface TalepSuzgeci {
  durum: string | null
  kaynak: string | null
  tur: string | null
  arama: string
}

export const BOS_SUZGEC: TalepSuzgeci = { durum: null, kaynak: null, tur: null, arama: '' }

export function suz(kayitlar: readonly TalepKaydi[], f: TalepSuzgeci, durumuAtla = false): TalepKaydi[] {
  const ara = kucuk(f.arama.trim())
  return kayitlar.filter(
    (k) =>
      (durumuAtla || f.durum === null || k.durum === f.durum) &&
      (f.kaynak === null || k.kaynak === f.kaynak) &&
      (f.tur === null || k.tur === f.tur) &&
      (ara === '' || aramaMetni(k).includes(ara)),
  )
}

/** Süzgeç sütunu sayıları: her kümenin sayısı, KENDİ süzgeci hariç öteki süzgeçler uygulanmış kayıtlar üzerinden. */
export function sayilar(kayitlar: readonly TalepKaydi[], f: TalepSuzgeci): { durum: Record<string, number>; kaynak: Record<string, number>; tur: Record<string, number>; toplam: number } {
  const say = (liste: readonly TalepKaydi[], alan: 'durum' | 'kaynak' | 'tur'): Record<string, number> => {
    const o: Record<string, number> = {}
    for (const k of liste) o[k[alan]] = (o[k[alan]] ?? 0) + 1
    return o
  }
  const durumKumesi = suz(kayitlar, f, true)
  return {
    durum: say(durumKumesi, 'durum'),
    kaynak: say(suz(kayitlar, { ...f, kaynak: null }), 'kaynak'),
    tur: say(suz(kayitlar, { ...f, tur: null }), 'tur'),
    toplam: durumKumesi.length,
  }
}

export type SiraAlani = 'tarih' | 'urun'
export interface Sira {
  id: SiraAlani
  yon: 'artan' | 'azalan'
}
export const VARSAYILAN_SIRA: Sira = { id: 'tarih', yon: 'azalan' }

/** Başlığa basınca: aynı alan yönü çevirir; yeni alan azalanla başlar. */
export const siraDegistir = (mevcut: Sira, id: SiraAlani): Sira =>
  mevcut.id === id ? { id, yon: mevcut.yon === 'azalan' ? 'artan' : 'azalan' } : { id, yon: 'azalan' }

const zaman = (k: TalepKaydi): number => {
  const ms = Date.parse(k.olusturma)
  return Number.isNaN(ms) ? 0 : ms
}

/** Eşitlikte yeni tarih önce, sonra kimlik: sıra kararlıdır (sayfalama atlamaz). */
export function sirala(kayitlar: readonly TalepKaydi[], sira: Sira): TalepKaydi[] {
  const yon = sira.yon === 'azalan' ? -1 : 1
  return [...kayitlar].sort((a, b) => {
    const fark = sira.id === 'urun' ? a.urunler.length - b.urunler.length : zaman(a) - zaman(b)
    if (fark !== 0) return fark * yon
    return zaman(b) - zaman(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  })
}

/** 1 tabanlı sayfa; taşan sayfa sınırlanır. */
export function sayfala<T>(liste: readonly T[], sayfa: number, boyut: number = SAYFA_BOYUTU): { sayfa: number; satirlar: T[] } {
  const n = Math.max(1, Math.ceil(liste.length / boyut))
  const s = Math.min(n, Math.max(1, Math.trunc(sayfa) || 1))
  return { sayfa: s, satirlar: liste.slice((s - 1) * boyut, s * boyut) }
}

/* ───────── Etiket anahtarları (sözlük anahtarı döner; kod bilinmiyorsa null: ham değer gösterilir) ───────── */

export const DURUM_ANAHTARLARI: Record<string, string> = {
  alindi: 'tl.d-alindi',
  teklif_hazirlaniyor: 'tl.d-teklif_hazirlaniyor',
  teklif_gonderildi: 'tl.d-teklif_gonderildi',
  reddedildi: 'tl.d-reddedildi',
  kapandi: 'bl.d-kapandi',
}
export const KAYNAK_ANAHTARLARI: Record<string, string> = {
  site: 'tl.k-site',
  eposta: 'tl.k-eposta',
  telefon: 'tl.k-telefon',
  whatsapp: 'tl.k-whatsapp',
  fuar: 'tl.k-fuar',
}
export const TUR_ANAHTARLARI: Record<string, string> = { teklif: 'tl.t-teklif', 'geri-arama': 'talep.t-geri-arama' }
export const RED_ANAHTARLARI: Record<string, string> = {
  'stok-yok': 'tl.r-stok-yok',
  'kapsam-disi': 'tl.r-kapsam-disi',
  fiyat: 'tl.r-fiyat',
  mukerrer: 'tl.r-mukerrer',
  'cevap-yok': 'tl.r-cevap-yok',
  diger: 'tl.r-diger',
}
export const ZAMAN_ANAHTARLARI: Record<string, string> = {
  hemen: 'tf.zaman-hemen',
  '1ay': 'tf.zaman-1ay',
  '3ay': 'tf.zaman-3ay',
  belirsiz: 'tf.zaman-belirsiz',
}
export const PROJE_DURUMU_ANAHTARLARI: Record<string, string> = {
  var: 'ds.teklif-evet-proje-var',
  degisiklik: 'ds.teklif-mevcut-binada-degisiklik',
  yok: 'ds.teklif-henuz-proje-yok',
}
export const SES_ANAHTARLARI: Record<string, string> = {
  'cok-sessiz': 'ds.teklif-cok-sessiz-olmali',
  normal: 'ds.teklif-normal',
  onemsiz: 'ds.teklif-onemli-degil',
  bilmiyorum: 'ds.teklif-bilmiyorum',
}
export const KANAL_ANAHTARLARI: Record<string, string> = { eposta: 'tf.kanal-eposta', telefon: 'tf.kanal-tel', whatsapp: 'tf.kanal-wa' }
export { ROL_ANAHTARLARI }

/** Talepler açılışında seçili durum: "Yeni" (prototip PanelTalepler.dc.html:40 `durum: 'alindi'`). */
export const VARSAYILAN_DURUM = 'alindi'

/**
 * Liste sorgusuna açılış durum süzgecini TOHUMLAR (STS-128): sorguda durum süzgeci zaten varsa (adres her şeyden önce gelir) sorgu AYNEN döner; yoksa
 * `kod` durumu yazılır. `kod` çağıranın seçtiği öncelik sonucudur (kayıtlı tercih, yoksa `VARSAYILAN_DURUM`). Adres anahtarı kalıbın kendi okuma/yazma işlevlerinden gelir.
 */
export function durumTohumla(sorgu: string, kod: string): string {
  const durum = adresiOku(sorgu)
  if (durum.suzgec.durum !== undefined) return sorgu
  return adresiYaz(sorgu, { ...durum, suzgec: { ...durum.suzgec, durum: kod } })
}
