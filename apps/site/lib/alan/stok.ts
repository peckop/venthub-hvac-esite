/**
 * Stok alanı: saf işlevler (ADM-16 dilim 3): miktar (hareketlerden), rezerve, ürün satırı (ayrılan, bekleyen, kullanılabilir),
 * hareket doğrulama ve ters kayıt üretimi.
 *
 * Kaynak tablo stok_hareket (ERP-2, ALT-276); yanında depo, stok_rezervasyon, stok_sayim. Kaynak: prototip _kart/stok.js, ADM-16.
 * Eşlik: `__eslik__/stok.json` (üretici `__eslik__/uret.mjs`, elle koşar); davranış prototiple birebirdir.
 * Bu dosya veri okumaz ve yazmaz: hareket ve rezervasyon listeleri, ayar ve bugünün tarihi girdidir. Stok bir sayaç değil,
 * hareketlerin toplamıdır; hareket silinmez, ters kayıtla düzeltilir. Sayım, belge geçişlerinin stoğa etkisi ve kayıt
 * (kimlik, kod, sayaç) kapsam dışıdır. UI metni yok: hata kodu döner. Tek istisna `tersKayit`ın `not` alanındaki
 * sabit "Ters kayıt: <kod>" metnidir; prototiple aynıdır ve eşlikte kilitlidir. Sözlüğe taşınması ekran dilimine kalır (ADM-17).
 */
import type { Sayisal } from './belge'

export type HareketTuru = 'giris' | 'cikis' | 'transfer'

/** stok_hareket satırı. Hareket silinmez; düzeltme `ters` alanıyla bağlı ters kayıtla yapılır. */
export interface StokHareket {
  id: string
  kod: string
  tarih: string
  tur: HareketTuru
  neden: string
  sku: string
  depo: string
  /** Yalnız transferde: hedef depo. */
  hedef: string
  miktar: number | string
  /** Kaynak belge (`tür:id`). */
  belge: string
  /** Bu hareketi düzelten ters kaydın kimliği (dolu ise düzeltilmiştir); ters kayıtta düzelttiği hareketin kimliği. */
  ters: string
  not: string
}

export type RezervasyonDurumu = 'aktif' | 'dustu' | 'kullanildi'

/** stok_rezervasyon satırı. */
export interface StokRezervasyon {
  id: string
  sku: string
  depo: string
  miktar: number | string
  kaynak: string
  bitis: string
  durum: RezervasyonDurumu
  neden: string
  not: string
}

/** Miktar hesabı için okunan alanlar: bilinmeyen `tur` ve sayı olmayan `miktar` sıfır sayılır. */
export interface HareketOzeti {
  sku: string
  tur: string
  miktar: Sayisal
  depo?: string
  hedef?: string
  tarih?: string
}

export interface RezervasyonOzeti {
  sku: string
  durum: string
  miktar: Sayisal
  depo?: string
}

export interface StokAyari {
  /** Doğruysa stok eksiye düşebilir. */
  eksi?: boolean
}

export interface HareketGirdisi {
  tur: HareketTuru
  sku: string
  depo?: string
  hedef?: string
  miktar?: Sayisal
}

export interface UrunSatiriGirdisi {
  hareketler: readonly HareketOzeti[]
  rezervasyonlar: readonly RezervasyonOzeti[]
  /** Ürün başına kritik stok seviyesi. */
  kritik?: Readonly<Record<string, Sayisal>>
  depo?: string
  /** Bugünün tarihi (YYYY-AA-GG): hareketsiz gün sayısı için. */
  bugun: string
}

export interface UrunSatiri {
  sku: string
  miktar: number
  rezerve: number
  ayrilan: number
  bekleyen: number
  kullanilabilir: number
  kritik: number | null
  altinda: boolean
  sonGiris: string
  sonCikis: string
  hareketsiz: number | null
}

export type HareketSonucu =
  | { ok: true }
  | { ok: false; hata: 'miktar' | 'hedef' }
  | { ok: false; hata: 'eksi'; mevcut: number }

export interface YeniStokHareket {
  tarih: string
  tur: HareketTuru
  neden: string
  sku: string
  depo: string
  hedef: string
  miktar: number | string
  belge: string
  ters: string
  not: string
}

export type TersSonucu = { ok: true; hareket: YeniStokHareket } | { ok: false; hata: 'yok' }

/** Sayıya çevirir; sayı olmayan ya da boş değer 0. */
const sayi = (x: Sayisal): number => Number(x) || 0

/**
 * Ürünün eldeki miktarı. Giriş artırır, çıkış azaltır; `depo` verilirse yalnız o depo. Transfer çıkan depodan düşer, hedef depoya
 * eklenir; depo verilmezse transfer toplamı değiştirmez (net 0). Bilinmeyen hareket türü sayılmaz.
 */
export function miktar(hareketler: readonly HareketOzeti[], sku: string, depo?: string): number {
  return hareketler.reduce((s, h) => {
    if (h.sku !== sku) return s
    const m = sayi(h.miktar)
    if (h.tur === 'giris') return s + (!depo || h.depo === depo ? m : 0)
    if (h.tur === 'cikis') return s - (!depo || h.depo === depo ? m : 0)
    if (h.tur === 'transfer') return s + (!depo ? 0 : (h.hedef === depo ? m : 0) - (h.depo === depo ? m : 0))
    return s
  }, 0)
}

/** Ürünün aktif rezervasyon toplamı (düşmüş ve kullanılmış sayılmaz); `depo` verilirse yalnız o depo. */
export function rezerve(rezervasyonlar: readonly RezervasyonOzeti[], sku: string, depo?: string): number {
  return rezervasyonlar
    .filter((r) => r.durum === 'aktif' && r.sku === sku && (!depo || r.depo === depo))
    .reduce((s, r) => s + sayi(r.miktar), 0)
}

/**
 * Ürün satırları: hareketi, rezervasyonu ya da kritik seviyesi olan her ürün (sıra: hareketler, rezervasyonlar, kritik).
 * rezerve = ayrılan (eldeki stoktan karşılanan) + bekleyen (stok gelince karşılanacak talep); kullanılabilir = miktar - rezerve.
 * Kritik seviyenin altında: kullanılabilir < kritik. Hareketsiz: bugünden son hareketin tarihine gün sayısı (hareket yoksa null).
 */
export function urunSatirlari(g: UrunSatiriGirdisi): UrunSatiri[] {
  const kritikler = g.kritik || {}
  const skular = new Set<string>([
    ...g.hareketler.map((h) => h.sku),
    ...g.rezervasyonlar.map((r) => r.sku),
    ...Object.keys(kritikler),
  ])
  return [...skular]
    .filter(Boolean)
    .map((sku) => {
      const H = g.hareketler.filter((h) => h.sku === sku)
      const son = (tur: string): string =>
        H.filter((h) => h.tur === tur)
          .map((h) => h.tarih)
          .sort()
          .pop() || ''
      const m = miktar(g.hareketler, sku, g.depo)
      const r = rezerve(g.rezervasyonlar, sku, g.depo)
      const k = sayi(kritikler[sku])
      const ayrilan = Math.max(0, Math.min(r, m))
      const sonTarih = H.map((h) => h.tarih).sort().pop()
      return {
        sku,
        miktar: m,
        rezerve: r,
        ayrilan,
        bekleyen: r - ayrilan,
        kullanilabilir: m - r,
        kritik: k || null,
        altinda: !!k && m - r < k,
        sonGiris: son('giris'),
        sonCikis: son('cikis'),
        hareketsiz: sonTarih ? Math.round((new Date(g.bugun).getTime() - new Date(sonTarih).getTime()) / 864e5) : null,
      }
    })
}

/**
 * Yeni hareket doğrulaması; kontrol sırası: miktar (ürün dolu, miktar sıfırdan büyük) → eksi stok (giriş dışında, ayar izin
 * vermiyorsa eldeki miktar yetmez; `mevcut` eldeki miktardır) → hedef (transferde hedef dolu ve kaynaktan farklı).
 */
export function hareketDogrula(
  h: HareketGirdisi,
  hareketler: readonly HareketOzeti[],
  ayar: StokAyari,
): HareketSonucu {
  if (!h.sku || !(sayi(h.miktar) > 0)) return { ok: false, hata: 'miktar' }
  if (h.tur !== 'giris' && !ayar.eksi) {
    const mevcut = miktar(hareketler, h.sku, h.depo)
    if (mevcut - sayi(h.miktar) < 0) return { ok: false, hata: 'eksi', mevcut }
  }
  if (h.tur === 'transfer' && (!h.hedef || h.hedef === h.depo)) return { ok: false, hata: 'hedef' }
  return { ok: true }
}

/**
 * Ters kayıt: giriş çıkışa, çıkış girişe döner; transferde kaynak ve hedef yer değiştirir; aynı ürün, miktar, neden ve belge.
 * Yeni kayıt asıl hareketin kimliğine bağlanır (`ters`). Hareket yoksa ya da zaten düzeltilmişse `yok`. `tarih` bugündür.
 * Asıl hareketin `ters` alanını yeni kaydın kimliğiyle doldurmak (geri bağ) kaydeden katmanın işidir.
 */
export function tersKayit(h: StokHareket | null | undefined, tarih: string): TersSonucu {
  if (!h || h.ters) return { ok: false, hata: 'yok' }
  const tur: HareketTuru = h.tur === 'giris' ? 'cikis' : h.tur === 'cikis' ? 'giris' : 'transfer'
  return {
    ok: true,
    hareket: {
      tarih,
      tur,
      neden: h.neden,
      sku: h.sku,
      depo: h.tur === 'transfer' ? h.hedef : h.depo,
      hedef: h.tur === 'transfer' ? h.depo : '',
      miktar: h.miktar,
      belge: h.belge,
      ters: h.id,
      not: 'Ters kayıt: ' + h.kod,
    },
  }
}
