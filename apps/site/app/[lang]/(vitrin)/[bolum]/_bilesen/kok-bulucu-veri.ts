import type { Dil } from '@/lib/dil'
import { grupIcerigi, type GrupIcerigi } from '@/lib/katalog/sayfa/grup'
import { bulucuHesapla, type BulucuHesabi, type BulucuModeli } from '@/lib/katalog/sayfa/grup-bulucu'
import { bulucuMetni } from '@/lib/katalog/sayfa/grup-metin'
import { GRUP_YUKLEYICILERI } from '@/lib/katalog/sayfa/grup-yukleyiciler'
import { kokGruplari, modelSayisiHaritasi, type KokGrubu } from '@/lib/katalog/sayfa/icerik'
import { kokBulucuPaketi, kokBulucuProps, type KokBulucuPaketi } from '@/lib/katalog/sayfa/kok-bulucu'
import { LISTE_YUKLEYICILERI, MARKA_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { gunluk } from '@/lib/tazeleme/gunluk'

/**
 * Ürünler kökü ürün bulucusunun SUNUCU verisi (URN-314, UK-9). İki parçadır (sayfa ağırlığı):
 *  · HAFİF (`KokBulucuSayfaVerisi`): sayfa HTML'ine gömülür; iş, sorun, koşul tabloları, grup listesi ve seçimsiz çip/kart girdisi (`ilk`).
 *    Model listesi YOKTUR: h1, grup kartları ve çipler sunucuda çizilir.
 *  · AĞIR (`KokBulucuAgirVeri`): bulucunun model kayıtları, ürün kartı verisi ve tür kartları (tüm katalog, yüzlerce KB). Sayfada değil,
 *    `GET /api/urun-bulucu?lang=` ucundadır (dil başına, önbellekli); istemci ilk seçimde ya da adreste `?b=`/`#marka=`/`?ihtD=` varken yükler.
 * Her grubun içeriği (`grupIcerigi`, ürünler kökü ve grup sayfasıyla ortak önbellekli okumalar) tek birleşik pakete toplanır. Bir grubun okuma
 * hatası bütün sayfayı düşürmez: o grup bulucudan düşer ve günlüğe yazılır (bulucu yardımcı yüzeydir); hiçbir grup okunamazsa hata fırlatılır
 * (sayfa önbelleğe girmez). Bulucu paketi kurulamazsa `null` (bölüm çizilmez, yalnız grup kartları kalır).
 */

/** Seçime uyan ürün kartının düz verisi (istemci ucuna gider; `ProductCard` girdisi). */
export interface KokUrunu {
  sku: string
  ad: string
  seri: string
  tur: string
  href?: string
  marka?: string
  /** Marka adres anahtarları (kod, slug; küçük harf): `#marka=<kod>` süzgeci adın yanında bunlarla da eşleşir. */
  markaKodlari?: string[]
  /** Ayrıntılı kart için türün ilk 3 dolu değeri (UK-11a, `ProductCard degerler`; başlık sözlükte `kol.<k>`). */
  degerler: Array<{ k: string; v: string; birim?: string }>
  gorsel?: string
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  /** Teklif iste B yolu önerisi (TK-14): en yüksek debi (m³/h), fan eğrisinin en yüksek basıncı (Pa), ses (dB(A)); alan modelde yoksa yoktur. */
  debi?: number
  basinc?: number
  ses?: number
}

export interface KokTurKarti {
  id: string
  ad: string
  grupId: string
  href?: string
  foto?: string
}

/** Grup kartı verisi (marka süzülürken grup kartları ağır veriden istemcide çizilir). `id` türlerin `grupId`'sidir. */
export interface KokGrupKarti {
  id: string
  ad: string
  href?: string
  foto?: string
}

/** Sayfaya gömülen hafif parça: paketin `modeller` listesi boştur. */
export interface KokBulucuSayfaVerisi {
  bulucu: KokBulucuPaketi
  /** Seçimsiz çip ve kart girdisi (sunucuda hesaplanır; `ProductFinder` ilk çizimi). */
  ilk: BulucuHesabi['props']
  /** Ağır verinin ucu (dil başına). */
  agirUc: string
}

/** Uçtan gelen ağır parça. */
export interface KokBulucuAgirVeri {
  modeller: BulucuModeli[]
  urunler: KokUrunu[]
  turler: KokTurKarti[]
  gruplar: KokGrupKarti[]
}

interface TamVeri {
  bulucu: KokBulucuPaketi
  agir: KokBulucuAgirVeri
  /** Bir ya da daha çok grubun okuması düştü: veri eksiktir, önbelleğe (ISR, CDN) YAZILMAZ. */
  eksik: boolean
}

export const kokBulucuUcu = (dil: Dil): string => `/api/urun-bulucu?lang=${dil}`

/** Ürünler kökü grupları (ağaç, kart, sayım): sayfa ve ağır veri ucu AYNI okumalardan çıkarır (önbellekli yükleyiciler). */
export async function kokGruplariYukle(dil: Dil): Promise<KokGrubu[]> {
  const [agac, sayimlar, seriler, markalar] = await Promise.all([
    LISTE_YUKLEYICILERI.kategoriAgaci(),
    LISTE_YUKLEYICILERI.modelSayilari(),
    MARKA_YUKLEYICILERI.seriler(),
    MARKA_YUKLEYICILERI.markalar(),
  ])
  return kokGruplari(agac, dil, modelSayisiHaritasi(sayimlar), seriler, markalar)
}

/** Fan eğrisinin ([debi, basınç] noktaları) en yüksek basıncı (Pa); eğri yoksa ya da sayı değilse `undefined`. */
export function enYuksekBasinc(egri: ReadonlyArray<readonly [number, number]> | undefined): number | undefined {
  if (egri === undefined || egri.length === 0) return undefined
  const en = egri.reduce((s, [, p]) => (Number.isFinite(p) && p > s ? p : s), 0)
  return en > 0 ? en : undefined
}

function basincAlani(egri: ReadonlyArray<readonly [number, number]> | undefined): { basinc?: number } {
  const p = enYuksekBasinc(egri)
  return p === undefined ? {} : { basinc: p }
}

async function tamVeri(dil: Dil, gruplar: readonly KokGrubu[]): Promise<TamVeri | null> {
  const y = GRUP_YUKLEYICILERI
  const modelli = gruplar.filter((g) => g.modelSayisi > 0)
  const [veri, ...sonuclar] = await Promise.all([
    y.bulucuVerisi(),
    ...modelli.map((g) =>
      grupIcerigi(g.slug, dil, y).then(
        (i) => ({ g, i }),
        (hata: unknown) => ({ g, hata }),
      ),
    ),
  ])
  const okunan = sonuclar.flatMap((s) => ('i' in s && s.i !== null ? [{ g: s.g, i: s.i }] : []))
  const hatalar = sonuclar.flatMap((s) => ('hata' in s ? [s] : []))
  for (const h of hatalar) gunluk('hata', 'kok-bulucu-grup-okunamadi', { grup: h.g.slug, neden: h.hata instanceof Error ? h.hata.message : 'bilinmiyor' })
  // Hiçbir grup okunamadıysa sorun geneldir (sayfa önbelleğe girmesin); biri okunamadıysa yalnız o grup bulucudan düşer.
  if (okunan.length === 0 && hatalar.length > 0) throw hatalar[0]?.hata instanceof Error ? hatalar[0].hata : new Error('kok-bulucu: grup okuması düştü')
  const dolu: GrupIcerigi[] = okunan.map((o) => o.i)
  // Grup içeriği ↔ kök grubu (E4): alt kategorisi olmayan grupta tür kartının adresi yoktur; kart grup sayfasına gider.
  const grupAdresi = new Map(okunan.map((o) => [o.i.id, o.g.href] as const))
  // Süzülemeyen hızlı seçimin hedefi rota tablosundan; çözülemezse ürünler kökü (düğme sessiz kalmaz): grup sayfasıyla aynı kural.
  const yedek = rotaAdresi('kok', 'urunler', dil)
  const bulucu = kokBulucuPaketi(dolu, veri, dil, (tur, kimlik) => rotaAdresi(tur, kimlik, dil) ?? yedek)
  if (bulucu === null) return null
  const urunler = dolu.flatMap((g) =>
    g.modeller.map((m): KokUrunu => ({
      sku: m.sku,
      ad: m.ad,
      seri: m.seri,
      tur: m.tur,
      adlar: m.adlar,
      adresler: m.adresler,
      ...(m.href === undefined ? {} : { href: m.href }),
      ...(m.marka === undefined ? {} : { marka: m.marka }),
      ...(m.markaKodlari === undefined ? {} : { markaKodlari: m.markaKodlari }),
      degerler: g.sutunlar
        .flatMap((k, i) => {
          const v = m.degerler[i]
          return v === undefined || v.v === null ? [] : [{ k, v: String(v.v), ...(v.birim === undefined ? {} : { birim: v.birim }) }]
        })
        .slice(0, 3),
      ...(m.gorsel === undefined ? {} : { gorsel: m.gorsel }),
      ...(m.debi === undefined ? {} : { debi: m.debi }),
      ...basincAlani(m.egri),
      ...(m.ses === undefined ? {} : { ses: m.ses }),
    })),
  )
  const turler = dolu.flatMap((g) =>
    g.turler.map((t): KokTurKarti => {
      const href = t.href ?? grupAdresi.get(g.id)
      return { id: t.id, ad: t.ad, grupId: g.id, ...(href === undefined ? {} : { href }), ...(t.foto === undefined ? {} : { foto: t.foto }) }
    }),
  )
  const grupKartlari = okunan.map((o): KokGrupKarti => ({ id: o.i.id, ad: o.g.ad, ...(o.g.href === undefined ? {} : { href: o.g.href }), ...(o.g.foto === undefined ? {} : { foto: o.g.foto }) }))
  return { bulucu, agir: { modeller: bulucu.paket.modeller, urunler, turler, gruplar: grupKartlari }, eksik: hatalar.length > 0 }
}

/** Sayfanın hafif verisi; bulucu kurulamıyorsa `null`. */
export async function kokBulucuVerisi(dil: Dil, gruplar: readonly KokGrubu[]): Promise<KokBulucuSayfaVerisi | null> {
  const tam = await tamVeri(dil, gruplar)
  if (tam === null) return null
  // Eksik okumayla üretilen sayfa ISR'a yazılmasın (K1): hata yükselir, önceki tam sayfa kalır, yeniden denenir.
  if (tam.eksik) throw new Error('kok-bulucu: bir ya da daha çok grubun okuması düştü')
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const ilk = kokBulucuProps(tam.bulucu, bulucuHesapla(tam.bulucu.paket, {}, bulucuMetni(dil), yerel).props)
  return { bulucu: { ...tam.bulucu, paket: { ...tam.bulucu.paket, modeller: [] } }, ilk, agirUc: kokBulucuUcu(dil) }
}

/** Ağır parça (uç): bulucu kurulamıyorsa `veri` `null`; `eksik` doğruysa yanıt önbelleğe girmez (uç `no-store`). */
export async function kokBulucuAgirVerisi(dil: Dil): Promise<{ veri: KokBulucuAgirVeri | null; eksik: boolean }> {
  const tam = await tamVeri(dil, await kokGruplariYukle(dil))
  return tam === null ? { veri: null, eksik: false } : { veri: tam.agir, eksik: tam.eksik }
}
