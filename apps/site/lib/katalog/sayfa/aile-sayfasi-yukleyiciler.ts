import { markaListesiYukle, ustAileSerileriYukle, ustAileYukle } from '@/lib/services/katalog/yukleyici'
import type { AileYukleyicileri } from './aile-sayfasi'
import { seriSayfasi } from './seri-sayfasi'
import { SERI_YUKLEYICILERI } from './seri-sayfasi-yukleyiciler'

/**
 * Seri ailesi sayfasının gerçek bağlamaları: ürünler kökü, kategori, seri ve model sayfalarıyla AYNI önbellekli, çerezsiz yükleyiciler
 * (`React.cache` + etiketli kalıcı önbellek); yeni okuma yok. Alt seri sayfası `seriSayfasi` ile okunur (aile ve seri aynı sayıyı gösterir);
 * süzgeç ve hız etiketleri yalnız seri gövdesinin çizdiği alanlar içindir, aile okuyucusu onları kullanmaz.
 */
export const AILE_YUKLEYICILERI: AileYukleyicileri = {
  ustAile: (slug, dil) => ustAileYukle(slug, dil),
  ustAileSerileri: (id) => ustAileSerileriYukle(id),
  markalar: () => markaListesiYukle(),
  seri: (slug, adres, dil) => seriSayfasi(slug, adres, dil, SERI_YUKLEYICILERI, { cap: '', koruma: '', hiz: (n) => String(n) }),
  // `katalog_ust_aile.icerik` kolonu migration'la gelir (OPS-825, Katalog KTL-224); kolonu sorguya ekleyen satır migration birleşince AYRI küçük PR'dır.
  // O zamana dek içerik yoktur: içeriğe bağlı bölümler çizilmez.
  icerik: () => Promise.resolve(null),
}
