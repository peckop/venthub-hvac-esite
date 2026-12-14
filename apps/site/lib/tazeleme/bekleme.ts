import type { EtiketAlani } from './etiket'

/**
 * TÜKETEN OKUMA BEKLEME LİSTESİ (plan §2.11; rendering-cache-standard.md satır ~141).
 *
 * `revalidateTag` yalnız o etiketi taşıyan ÖNBELLEKLİ bir okuma varsa iş görür; yoksa çağrı sessiz bir no-op'tur (eski
 * sitede `familyTag` böyle yıllarca ölü kaldı). Dalga 0'da yeni sitede önbellekli okuma yoktu; URN-193 ile katalog
 * yükleyicileri (`lib/services/katalog/yukleyici.ts`) `sayfa`, `liste`, `gorsel` ve `ozellik` etiketlerini tüketir ve bu
 * dört alan listeden çıktı. Aşağıdaki alanlar tazeleme ucundan çıkar ama onları tüketen okuma yazılmadı. `fiyat` oturuma
 * bağlı olduğu için önbelleğe GİRMEZ (INV-FIYAT-SIZINTI-3); etiketi emniyet olarak çekilir ve alan bu yüzden listede durur.
 * `satis-kipi`'nin tüketicisi URN-193'te yazılmadı; önbelleğe girip girmeyeceği ayrı karardır. Liste bu durumu açık tutar:
 *
 *  - Bir alanın tüketicisi (`etiket.<kurucu>(…)` çağrısı, `lib/tazeleme` ve testler dışında) yazılınca alan BURADAN SİLİNİR;
 *    silinmezse `esleme.eslik.test.ts` kırmızıdır ("tüketen var, listede duruyor").
 *  - Tüketicisi olmayan alan burada DEĞİLSE test yine kırmızıdır: listeyi boşaltmak etiketi kanıtsız bırakmaz.
 *  - Eşik, atlama ve susturma yoktur; liste yalnız kaynak koddaki gerçek çağrılarla uyuşunca yeşildir.
 *
 * Dalga numaraları plan §4 sayfa bölüşümünden: katalog okuma servisleri ve RSC yükleyicileri Dalga 1 (Ürün), yasal metin
 * sayfaları Dalga 3, site haritası Dalga 4.
 */
export const TUKETEN_OKUMA_BEKLEYEN = {
  fiyat: { dalga: 1, tuketen: 'vitrin_fiyat okuma servisi (PDP, JSON-LD Offer)' },
  stok: { dalga: 1, tuketen: 'katalog okuma servisleri (stokta bilgisi)' },
  kademe: { dalga: 1, tuketen: 'katalog okuma servisleri (hız kademesi, ses ve eğri)' },
  sss: { dalga: 1, tuketen: 'katalog okuma servisleri (kategori SSS)' },
  'vitrin-ayari': { dalga: 1, tuketen: 'katalog okuma servisleri (garanti, stok gösterimi, şirket)' },
  'satis-kipi': { dalga: 1, tuketen: 'satış kipi okuması (`site_settings`, karar 412)' },
  yasal: { dalga: 3, tuketen: 'yasal metin sayfaları (Ürün, Dalga 3)' },
  sitemap: { dalga: 4, tuketen: 'sayfalı site haritası (Ürün, Dalga 4)' },
} as const satisfies Partial<Record<EtiketAlani, { dalga: number; tuketen: string }>>

export type BeklemeAlani = keyof typeof TUKETEN_OKUMA_BEKLEYEN
