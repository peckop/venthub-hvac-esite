import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { DILLER, type Dil } from '@/lib/dil'
import { modelAdresParcasi } from '@/lib/katalog/model-adresi'
import { kategoriModelSayilari } from '@/lib/services/katalog/aile'
import { kategoriAgaci, type KategoriDugumu } from '@/lib/services/katalog/kategori'
import { markaListesi } from '@/lib/services/katalog/marka'
import { mahalListesi } from '@/lib/services/katalog/mahal'
import { yayindakiModelAdresleri } from '@/lib/services/katalog/model'
import { yaziOzetleri } from '@/lib/services/katalog/rehber'
import { ustAileListesi } from '@/lib/services/katalog/ust-aile'

/**
 * Site haritasının YAYIN KÜMELERİ (kart ALT-385): veritabanında şu an yayında olan sayfaların adres parçaları. Harita rota tablosunu bu kümelerle
 * KESİŞTİRİR: tablodaki bir adres, ancak sayfasının okuduğu satır yayındaysa haritaya girer (sayfa `[bolum]/[slug]` adresi slug ile okur; slug
 * yayında değilse sayfa 404'tür ve 404'ü haritaya yazmak dizine zarar verir).
 *
 * Düz diziler (Set değil): küme `unstable_cache` içinden JSON'a gidip döner; Set bu yolda kaybolur.
 *
 * OKUMA SAYISI SABİTTİR (satır sayısıyla değil sayfa sayısıyla artar; model başına sorgu yok): kategori ağacı, kategori+seri sayımı, üst aile, marka, mahal
 * ve model adresleri (500'lük sayfalar). Hepsi servis katmanındadır (kural 2: `supabase` ilk parametre) ve hata `KatalogOkumaHatasi` ile yükselir:
 * bir okuma düşerse bütün harita düşer, YARIM KÜME DÖNMEZ.
 *
 * `updated_at` anon için okunamaz (tipler.ts, kolon izinleri); bu yüzden haritada `lastmod` YOKTUR (uydurma tarih yazılmaz).
 */
export interface YayinKumeleri {
  /** Dil başına yayındaki, sayfalı (başlık olmayan) kategorilerin slug'ı. */
  kategori: Readonly<Record<Dil, readonly string[]>>
  /** Dil başına yayında modeli olan serilerin slug'ı. */
  aile: Readonly<Record<Dil, readonly string[]>>
  /** Dil başına yayındaki üst ailelerin (ürün hattı) slug'ı. */
  aileSayfa: Readonly<Record<Dil, readonly string[]>>
  /** Dil başına yayındaki modellerin adres parçası (`<slug>-p-<sku>`). */
  urun: Readonly<Record<Dil, readonly string[]>>
  /** Yayındaki markaların slug'ı (dil bağımsız). */
  marka: readonly string[]
  /** Yayındaki mahallerin kodu (uygulama alanı sayfasının kimliği). */
  uygulama: readonly string[]
  /** Yayındaki rehber yazıları (Bilgi Merkezi): `kod` ve `slug_tr`. Yazı sayfası yalnız TR'dir (EN yazı rotası yok), bu yüzden yalnız TR slug'ı tutulur. */
  yazi: ReadonlyArray<{ readonly kod: string; readonly slugTr: string }>
}

function duzle(dugumler: readonly KategoriDugumu[]): KategoriDugumu[] {
  return dugumler.flatMap((d) => [d, ...duzle(d.cocuklar)])
}

function slugKolonuDeger(slug_tr: string | null, slug_en: string | null, dil: Dil): string | null {
  const deger = dil === 'tr' ? slug_tr : slug_en
  return deger === null || deger.trim() === '' ? null : deger
}

function dilBasina(satirlar: ReadonlyArray<{ slug_tr: string | null; slug_en: string | null }>): Record<Dil, string[]> {
  const cikti: Record<Dil, string[]> = { tr: [], en: [] }
  for (const dil of DILLER) {
    const kume = new Set<string>()
    for (const s of satirlar) {
      const deger = slugKolonuDeger(s.slug_tr, s.slug_en, dil)
      if (deger !== null) kume.add(deger)
    }
    cikti[dil] = [...kume].sort()
  }
  return cikti
}

/** Yayın kümelerini okur. Okuma sırayla yapılır (anon rol, kısa ömürlü bağlantı; eşzamanlı yük model sayfasının statement_timeout payını azaltmasın). */
export async function yayinKumeleriniOku(supabase: SupabaseClient<Database>): Promise<YayinKumeleri> {
  const agac = await kategoriAgaci(supabase)
  const sayimlar = await kategoriModelSayilari(supabase)
  const ustAileler = await ustAileListesi(supabase)
  const markalar = await markaListesi(supabase)
  const mahaller = await mahalListesi(supabase)
  const modeller = await yayindakiModelAdresleri(supabase)
  const yazilar = await yaziOzetleri(supabase)

  // Sayfasız başlık düğümleri (`baslik = true`) kategori sayfası değildir (`kategoriGetir` bulmaz).
  const kategoriler = duzle(agac).filter((k) => !k.baslik)
  const seriler = sayimlar.flatMap((s) => s.seriler ?? [])

  const urun: Record<Dil, string[]> = { tr: [], en: [] }
  for (const dil of DILLER) {
    const kume = new Set<string>()
    for (const m of modeller) {
      const slug = slugKolonuDeger(m.slug_tr, m.slug_en, dil)
      if (slug !== null && m.sku.trim() !== '') kume.add(modelAdresParcasi(slug, m.sku))
    }
    urun[dil] = [...kume].sort()
  }

  return {
    kategori: dilBasina(kategoriler),
    aile: dilBasina(seriler),
    aileSayfa: dilBasina(ustAileler),
    urun,
    marka: [...new Set(markalar.map((m) => m.slug))].sort(),
    uygulama: [...new Set(mahaller.map((m) => m.kod))].sort(),
    yazi: yazilar
      .filter((y) => y.slug_tr.trim() !== '')
      .map((y) => ({ kod: y.kod, slugTr: y.slug_tr }))
      .sort((a, b) => (a.kod < b.kod ? -1 : a.kod > b.kod ? 1 : 0)),
  }
}
