import type { Database } from '@db/database.types'

/**
 * Katalog vitrin satır tipleri ve kolon izin listeleri (URN-188 D1, yeni site Dalga 1).
 * Cetvel: docs/standards/yeni-site-standard.md Y16; docs/standards/rendering-cache-standard.md §2 (fiyat RSC yükünde
 * taşınmaz); migration `20261208090000_katalog_tablolari_m1.sql` (okuma politikası) ve `20261208120000_katalog_yukle_m2.sql`
 * §11 (iç kolon kilidi).
 *
 * Neden izin listesi: M2 §11'de anon ve authenticated için tablo düzeyi SELECT geri alındı, yalnız iç olmayan kolonlara
 * kolon düzeyi SELECT verildi. Yani `select('*')` 42501 (yetki yok) verir ve `kaynak` ile `*_kaynak` kolonları okunamaz.
 * Her sorgu bu listelerden üretilir; tip de aynı listeden türer (`Pick`), böylece sorgu ile tip ayrışamaz.
 *
 * Bilerek YOKTUR: stok, fiyat listesi ve model fiyatı tablolarının tipi (anon için GRANT'leri de yoktur; fiyatın tek
 * görünür yolu ayrı bir yüzeydir), `kdv_orani` (vergi oranı fiyat yüzeyinin işidir) ve M2 §11 iç kolonları (`kaynak`, `*_kaynak`,
 * `vitrin_ayari.sirket/yasal_deger/satis_kipi`, `uygulama_alani.onay`). Eksen: yeni bir kolon vitrine
 * açılacaksa önce buraya, sonra testteki beklentiye bilinçli olarak eklenir.
 */

type Tablolar = Database['public']['Tables']
type Satir<T extends keyof Tablolar> = Tablolar[T]['Row']
type Kolonlar<T extends keyof Tablolar> = readonly (keyof Satir<T>)[]

export const KATEGORI_KOLONLARI = [
  'id',
  'ust_id',
  'kademe',
  'kod',
  'baslik',
  'slug_tr',
  'slug_en',
  'ad_tr',
  'ad_en',
  'kisa_ad_tr',
  'kisa_ad_en',
  'ikon',
  'gorsel_yol',
  'aciklama_tr',
  'aciklama_en',
  'kart_kolonlari',
  'sira',
] as const satisfies Kolonlar<'katalog_kategori'>

export const MARKA_KOLONLARI = [
  'id',
  'kod',
  'slug',
  'ad',
  'grup',
  'merkez',
  'mensei_tr',
  'mensei_en',
  'kurulus_yili',
  'yetkili_distributor',
  'web_url',
  'logo_yol',
  'foto_yollari',
  'sira',
] as const satisfies Kolonlar<'katalog_marka'>

export const UST_AILE_KOLONLARI = [
  'id',
  'marka_id',
  'kod',
  'ad',
  'slug_tr',
  'slug_en',
  'sira',
] as const satisfies Kolonlar<'katalog_ust_aile'>

/** Üst ailenin sayfa içeriği (KTL-224, URN-333): TEK jsonb kolon, UST_AILE_KOLONLARI'na KATILMAZ (≤ 64 KB). Anon için kolon düzeyi select (icerik) GRANT'i migration'dadır (20261223040000). */
export const UST_AILE_ICERIK_KOLONLARI = ['icerik'] as const satisfies Kolonlar<'katalog_ust_aile'>

/**
 * TEK SERİ okumasının kolonları (seri sayfası; derleme anlık görüntüsünün tek seri birleşimi): `AILE_HAFIF_KOLONLARI` + ağır iki jsonb
 * (`AILE_AGIR_KOLONLARI`). LİSTE okurları bunu KULLANMAZ: `AILE_LISTE_KOLONLARI` (ALT-460; bekçi: `liste-kolonlari.test.ts`).
 */
export const AILE_KOLONLARI = [
  'id',
  'marka_id',
  'kategori_id',
  'ust_aile_id',
  'kod',
  'seri_kodu',
  'ad_tr',
  'ad_en',
  'kisa_ad_tr',
  'kisa_ad_en',
  'slug_tr',
  'slug_en',
  'aciklama_tr',
  'aciklama_en',
  'kapak_gorsel_yol',
  'olcu_cizimi',
  'seri_kaydi',
  'sira',
] as const satisfies Kolonlar<'katalog_aile'>

/**
 * AĞIR jsonb kolonlar (ALT-460): `olcu_cizimi` (ölçü çizimi ve harf tablosu) ve `seri_kaydi` (bloklar, SSS, kesit, aksesuar, katalog modu). Bütün
 * serilerde ikisi birlikte yanıtın büyük çoğunluğudur (sıkıştırılmış 395-435 KB). Yalnız TEK serinin okumasında gelir (seri sayfası; model sayfası
 * ve karşılaştır için `aileAgirGetir`); liste okuması bunları taşımaz.
 */
export const AILE_AGIR_KOLONLARI = ['olcu_cizimi', 'seri_kaydi'] as const satisfies Kolonlar<'katalog_aile'>

/** Derleme anlık görüntüsünün ağır okuması (`tumAileAgirlari`): kimlik ve ağır iki kolon (liste satırıyla kimlikten birleşir). */
export const AILE_AGIR_SATIR_KOLONLARI = ['id', ...AILE_AGIR_KOLONLARI] as const satisfies Kolonlar<'katalog_aile'>

/** `AILE_KOLONLARI`nın ağır iki kolonsuz hâli (liste okumalarının ham kolonları; kısa ad yedeği ayrı JSON yoluyla gelir, bkz. `AILE_LISTE_KOLONLARI`). */
export const AILE_HAFIF_KOLONLARI = [
  'id',
  'marka_id',
  'kategori_id',
  'ust_aile_id',
  'kod',
  'seri_kodu',
  'ad_tr',
  'ad_en',
  'kisa_ad_tr',
  'kisa_ad_en',
  'slug_tr',
  'slug_en',
  'aciklama_tr',
  'aciklama_en',
  'kapak_gorsel_yol',
  'sira',
] as const satisfies Kolonlar<'katalog_aile'>

/**
 * LİSTE okumalarının seri kolonları (ALT-460): hafif kolonlar + `kisa_ad_kayit:seri_kaydi->kisaAd` JSON yolu (yalnız kısa ad; `kisa_ad_*` boşken
 * ad çözücünün yedeği, `aileKisaAdi` / `seriGorunenAdi`). Ham `olcu_cizimi` ve `seri_kaydi` BURADA YOKTUR (bütün seriler için ~395 KB taşırdı).
 * `satisfies Kolonlar` yok (JSON yolu bir kolon adı değildir); ham ağır kolon yokluğunu `liste-kolonlari.test.ts` ölçer.
 */
export const AILE_LISTE_KOLONLARI = [...AILE_HAFIF_KOLONLARI, 'kisa_ad_kayit:seri_kaydi->kisaAd'] as const

/**
 * Kategori başına model sayımı (URN-213, mega menü): seri başına kategori kimliği, seri kapağı (kategorinin menü fotoğrafı için yedek) ve
 * GÖMÜLÜ yayındaki modellerin kimlikleri. Sayıyı dizi
 * uzunluğu verir (`katalog_model(id)` -> `{ id }[]`). Gömülü `katalog_model(count)` KULLANILAMAZ: canlıda (16 Aralık, anon anahtar) PostgREST'in
 * gömülü sayım sorgusu 401 ve 42501 "permission denied for table katalog_model" verdi. Sayımın kendisi yasak DEĞİLDİR: aynı gün anon rolle düz SQL
 * `select count(*) from katalog_model` 1297 verdi (tablo düzeyi SELECT yok, kolon düzeyi var: `has_table_privilege` false, `has_any_column_privilege`
 * true; M2 §11). Hata yalnız PostgREST'in gömülü `ilişki(count)` biçiminde çıkar. `katalog_model(id)` aynı sorguda 200 verdi (102 seri, 1297
 * model); sayım dizi uzunluğuyla yapılır. Bekçi: `guvenlik.test.ts`.
 * Diğer listelerden farkı: `satisfies Kolonlar` yok (gömülü parça bir kolon adı değildir), sonuç tipi `secim()` dizgisinden türer.
 */
export const AILE_SAYIM_KOLONLARI = [
  'id',
  'kategori_id',
  'kod',
  'ad_tr',
  'ad_en',
  'kisa_ad_tr',
  'kisa_ad_en',
  'kisa_ad_kayit:seri_kaydi->kisaAd',
  'slug_tr',
  'slug_en',
  'kapak_gorsel_yol',
  'tur_sira',
  'katalog_model(id)',
] as const

/**
 * Kategori (tür) sayfasındaki seri okumasının kolonları (KTL-225, URN-337): seri kolonları + `tur_sira` (tür sayfasındaki sıra; 0 = sıra verilmemiş).
 * `AILE_LISTE_KOLONLARI`na KATILMAZ: `sira` üst aile ızgarasının ve aile içi sıranın anlamıdır ve her seri okuması `tur_sira` taşımasın.
 */
export const AILE_TUR_KOLONLARI = [...AILE_LISTE_KOLONLARI, 'tur_sira'] as const

/**
 * Marka sayfalarının seri okuması (URN-202): liste seri kolonları (`AILE_TUR_KOLONLARI`, ağır jsonb YOK) ve GÖMÜLÜ yayındaki model kimlikleri (sayıyı dizi uzunluğu verir;
 * `(count)` biçimi anon için 42501 verir, bkz. `AILE_SAYIM_KOLONLARI`). Marka listesi "yalnız ürünü olan markalar" kuralını ve marka sayfası
 * serileri aynı okumadan alır. `tur_sira` da gelir: seri ve model sayfalarındaki "öteki seriler" tür sayfası sırasıyla dizilir (URN-359; marka ve ana sayfa sırası `sira`, `kod` kalır). `satisfies Kolonlar` yok: gömülü parça bir kolon adı değildir.
 */
export const MARKA_SERI_KOLONLARI = [...AILE_TUR_KOLONLARI, 'katalog_model(id)'] as const

/**
 * `markaSerileri` çıktısı: bir seri satırı ve YAYINDAKİ model sayısı (hep 1 ya da daha çok: modeli olmayan seri bu okumada yoktur).
 * Yukarıdaki sayım tipinin kardeşi; gömülü model kimlikleri sızmaz, yalnız sayı kalır.
 */
/** `tur_sira`: tür sayfasındaki sıra (`MARKA_SERI_KOLONLARI` ile gelir; 0 ya da yok = sıra verilmemiş). */
export type KatalogMarkaSerisi = KatalogAile & { model_sayisi: number; tur_sira?: number | null }

/**
 * `kategoriModelSayilari` çıktısı: kategorinin KENDİ serilerindeki yayındaki model sayısı (alt kategoriler toplanmamıştır, kurucu toplar) ve
 * kategorinin yayındaki (ve yayında modeli olan) serileri arasında kategori sayfasındaki sırayla (`sira`, `kod`, `id`) İLK dolu `kapak_gorsel_yol` (yoksa `null`). Kapak ham değerdir:
 * adres kuralı (https) kurucudadır (`lib/katalog/menu/menu.ts`).
 */
export interface KatalogKategoriSayimi {
  kategori_id: string
  model_sayisi: number
  kapak_gorsel_yol: string | null
  /**
   * Kategorinin KENDİ yayındaki ve yayında modeli olan serileri, tür sayfasındaki sırayla (URN-244, menünün "Kategoriler" seri kademesi). Servis her
   * kategoride doldurur; alan tipte isteğe bağlıdır ki yalnız sayı ve kapak taşıyan tüketiciler (liste, grup, ana sayfa) ve fikstürleri değişmesin.
   */
  seriler?: readonly KatalogSayimSerisi[]
}

/** `kategoriModelSayilari` içindeki bir seri: menüdeki seri satırının girdisi (ad iki dilde ham gelir, dil seçimi ve adres kurucudadır). */
export interface KatalogSayimSerisi {
  id: string
  kod: string
  ad_tr: string | null
  ad_en: string | null
  kisa_ad_tr: string | null
  kisa_ad_en: string | null
  /** `seri_kaydi.kisaAd` (`{ tr, en }`, ham): kısa ad kolonları boşken yedek; tüm kayıt okunmaz (JSON yolu). Çözücü: `seriGorunenAdi`. */
  kisa_ad_kayit: unknown
  slug_tr: string | null
  slug_en: string | null
  /** Ham kapak (boşluklu olabilir); adres kuralı (https) kurucudadır. */
  kapak_gorsel_yol: string | null
  /** Serinin yayındaki model sayısı (hep 1 ya da daha çok: modeli olmayan seri yoktur). */
  model_sayisi: number
}

/** Yalnız SKU (URN-346: ölçü tablosundaki kardeş model SKU'larının yayın durumu; durum süzgeci sorguda). */
export const MODEL_SKU_KOLONLARI = ['sku'] as const satisfies Kolonlar<'katalog_model'>
/** `teklifModundakiSkular` (sayfalı okuma satır kimliği ister). */
export const MODEL_TEKLIF_SKU_KOLONLARI = ['id', 'sku'] as const satisfies Kolonlar<'katalog_model'>

/** SKU ve iki dilin adı (seri ölçü tablosunda başka seride duran kardeş modelin sütun başlığı; prototip kodu değil adı yazar). */
export const MODEL_AD_KOLONLARI = ['sku', 'ad_tr', 'ad_en'] as const satisfies Kolonlar<'katalog_model'>

/** Liste ve kart görünümü: teknik özellikler (kart kolonları için) var, ağır eğriler (hız profili, ısı eğrisi) yok. */
export const MODEL_OZET_KOLONLARI = [
  'id',
  'aile_id',
  'sku',
  'model_kodu',
  'ad_tr',
  'ad_en',
  'kisa_aciklama_tr',
  'kisa_aciklama_en',
  'slug_tr',
  'slug_en',
  'teknik',
  'teklif_modu',
] as const satisfies Kolonlar<'katalog_model'>

/**
 * Seri sayfasının model sırası (URN-286, SR-45): `katalog_model.sira` (Katalog yazar; 1'den başlayan tam sayı, `null` = sıra yok; migration Altyapı'da).
 * Özet kolonlarına KATILMAZ (sıra yalnız seri sayfasının okumasıdır); okuyan `aileModelSiralari` geçersiz değeri sıra saymaz. `satisfies Kolonlar` yok: kolon veri tabanı tiplerine tip PR'ı ile girer.
 */
export const MODEL_SIRA_KOLONLARI = ['id', 'sira'] as const

/** Ürün sayfası: özetin üst kümesi. Eğri kaynakları (`*_kaynak`) iç kolondur ve yoktur. */
export const MODEL_KOLONLARI = [
  ...MODEL_OZET_KOLONLARI,
  'ekstra',
  'kontrol',
  'hiz_profili',
  'isi_egrisi',
] as const satisfies Kolonlar<'katalog_model'>

/** Site haritası: yalnız adresi kuran kolonlar (SKU ve iki dilin slug'ı; kart ALT-385). Ağır eğri ve teknik yok; `updated_at` anon için okunamaz. */
export const MODEL_ADRES_KOLONLARI = ['id', 'sku', 'slug_tr', 'slug_en'] as const satisfies Kolonlar<'katalog_model'>

export const MODEL_GORSEL_KOLONLARI = [
  'id',
  'model_id',
  'yol',
  'foto_turu',
  'sira',
  'alt_tr',
  'alt_en',
] as const satisfies Kolonlar<'katalog_model_gorsel'>

export const OZELLIK_GRUP_KOLONLARI = [
  'id',
  'kod',
  'etiket_tr',
  'etiket_en',
  'sira',
] as const satisfies Kolonlar<'katalog_ozellik_grup'>

export const OZELLIK_KOLONLARI = [
  'id',
  'anahtar',
  'etiket_tr',
  'etiket_en',
  'grup',
  'birim',
  'bicim',
  'sira',
] as const satisfies Kolonlar<'katalog_ozellik'>

export const OZELLIK_DEGER_KOLONLARI = [
  'id',
  'ozellik_id',
  'kod',
  'etiket_tr',
  'etiket_en',
  'sira',
] as const satisfies Kolonlar<'katalog_ozellik_deger'>

export const AILE_UYGULAMA_KOLONLARI = [
  'id',
  'aile_id',
  'alan_id',
] as const satisfies Kolonlar<'katalog_aile_uygulama'>

/** `onay` iç kolondur (M2 §11), vitrine çıkmaz. */
export const UYGULAMA_ALANI_KOLONLARI = [
  'id',
  'kume_id',
  'kod',
  'sira',
  'ad_tr',
  'ad_en',
  'adres_tr',
  'adres_en',
] as const satisfies Kolonlar<'uygulama_alani'>

/**
 * Mahal (bina ve mekân; URN-212 D3, ana sayfa mekân seçimi; URN-233 mahal sayfaları). `kaynak` iç kolondur ve yoktur. Site içi adres kolonları
 * (`adres_*`) YOKTUR: adres yalnız rota tablosundan gelir (kural 7; DB kolonu eski öneri adresleri taşıyabilir, UA-143). `hikaye_*` (üst satır, başlık, metin,
 * görsel, tam sayfa bayrağı) mahal sayfasının `SpaceStory` hikâyesidir (UA-70…UA-84); başlık ve metin birlikte dolu ya da birlikte boştur (tablo kısıtı).
 * `hikaye_metin_*` ana sayfada `alt_*` boşken kapak alt yazısının yedeğidir (prototip: `secM.alt || secM.hikaye.metin`).
 */
export const MAHAL_KOLONLARI = [
  'id',
  'kod',
  'tip',
  'ad_tr',
  'ad_en',
  'mekanlar',
  'baslik_tr',
  'baslik_en',
  'alt_tr',
  'alt_en',
  'hikaye_metin_tr',
  'hikaye_metin_en',
  'hikaye_ust_tr',
  'hikaye_ust_en',
  'hikaye_baslik_tr',
  'hikaye_baslik_en',
  'hikaye_gorsel',
  'hikaye_tam',
] as const satisfies Kolonlar<'uygulama_mahal'>

/** Mahalin parçaları: hangi bölüm hangi sırada. `kaynak` iç kolondur ve yoktur. */
export const MAHAL_PARCA_KOLONLARI = [
  'id',
  'mahal_id',
  'bolum_id',
  'sira',
] as const satisfies Kolonlar<'uygulama_mahal_parca'>

/**
 * Uygulama bölümü: seri kuralı (`kural_etiket` = alan kodu, `kural_tur` = kategori kodları). `kaynak` iç kolondur ve yoktur. `ana_sayfa`
 * (anon'a açık) prototipin "Uygulama alanlarından" bloğunun işaretidir; o bloktaki seriler öne çıkan banttan (şeritlerden dışlanan modeller) düşer (URN-245).
 */
export const UYGULAMA_BOLUMU_KOLONLARI = [
  'id',
  'alan_id',
  'kod',
  'sira',
  'ad_tr',
  'ad_en',
  'kural_etiket',
  'kural_tur',
  'ana_sayfa',
] as const satisfies Kolonlar<'uygulama_bolumu'>

/** Bölümün elle eklenen ya da çıkarılan serisi (`haric`). `kaynak` ve `kosul_kaynak` iç kolondur ve yoktur; koşul metinleri ana sayfada kullanılmaz. */
export const BOLUM_KALEMI_KOLONLARI = [
  'id',
  'bolum_id',
  'aile_id',
  'sira',
  'haric',
] as const satisfies Kolonlar<'uygulama_bolum_kalemi'>

/**
 * Hız kademesi başına ses ve eğri verisi (URN-195). `kaynak` (jsonb, zorunlu) iç kolondur ve yoktur. `kalite` da bilerek YOKTUR:
 * eğri veri aktarımının güvence derecesidir (aktarım betiğinde `egriBilgi.kalite`, ör. 'B'), vitrinde gösterim kararı yazılı
 * değildir; gösterilecekse önce buraya, sonra testteki beklentiye bilinçli eklenir.
 */
export const KADEME_KOLONLARI = [
  'id',
  'model_id',
  'kademe_no',
  'etiket_tr',
  'etiket_en',
  'guc_w',
  'akim_a',
  'devir_dk',
  'debi_m3h',
  'basinc_pa',
  'ses_lp_dba',
  'ses_lp_mesafe_m',
  'egri_pq',
  'egri_pw',
  'ses_lw',
  'ses_lp',
  'basinc_turu',
] as const satisfies Kolonlar<'katalog_model_kademe'>

/**
 * Seri sayfasının ses tablosu için toplu kademe okuması (URN-260): yalnız model, sıra, iki dilin etiketi, Lp ve Lp'nin ölçüm mesafesi (eğri ve güç yok).
 * `ses_lp_mesafe_m` (URN-341): vitrin mesafeyi sabit "3 m" yazmaz, kademe satırından okur (`null` = bilinmiyor, mesafe yazılmaz).
 * `ses_lp` (URN-377, KTL-314): "Aynı çap" bölümü emiş Lp'yi `ses_lp.emis`ten okur (sayı değilse `ses_lp_dba`). Tipte İSTEĞE BAĞLIDIR (`KatalogSesKademesi`): okuma getirir, tüketici yokluğu `ses_lp_dba` ile karşılar.
 */
export const SES_KADEME_KOLONLARI = ['model_id', 'kademe_no', 'etiket_tr', 'etiket_en', 'ses_lp_dba', 'ses_lp_mesafe_m', 'ses_lp'] as const satisfies Kolonlar<'katalog_model_kademe'>

/** Seri sayfasının "Fan performansı" bölümü için toplu kademe okuması (URN-278): yalnız model, sıra, iki dilin etiketi ve P-Q eğrisi (ses ve güç yok). */
export const EGRI_KADEME_KOLONLARI = ['model_id', 'kademe_no', 'etiket_tr', 'etiket_en', 'egri_pq'] as const satisfies Kolonlar<'katalog_model_kademe'>

/** Kategori soru-cevapları (yayında iki dil de dolu, CHECK). `kaynak` iç kolondur ve yoktur. */
export const SSS_KOLONLARI = [
  'id',
  'kategori_id',
  'sira',
  'soru_tr',
  'soru_en',
  'cevap_tr',
  'cevap_en',
] as const satisfies Kolonlar<'katalog_kategori_sss'>

/**
 * Kiracı başına tek satır vitrin ayarı. `sirket`, `yasal_deger` ve `satis_kipi` M2 §11'de iç kolondur (anon ve authenticated için
 * kolon düzeyinde kapalı: listeye girerse sorgu 42501 verir); `satis_kipi` ayrıca yer tutucudur, tek kaynak `site_settings`tir
 * (OPS hükmü, M2 yorumu). Stok SAYISI burada yoktur: `stok_gosterimi` yalnız gösterim kipidir (sor, goster, gizle) ve vitrin
 * "stokta yok" kuralı bu değerden bağımsızdır (yeni-site-standard.md Y23).
 */
export const VITRIN_AYARI_KOLONLARI = [
  'id',
  'garanti_yil',
  'stok_gosterimi',
  'sosyal',
] as const satisfies Kolonlar<'vitrin_ayari'>

/**
 * Bilgi Merkezi yazı kartı (URN-212 D4, `icerik_yazi`): başlık, kart özeti, konu (`raf`) ve adres. Gövde, SSS, `kaynak` iç kolonu yoktur;
 * yazı tarihi vitrinde gösterilmez (`tarih_gizli`) ve okunmaz.
 */
export const REHBER_KOLONLARI = [
  'id',
  'kod',
  'slug_tr',
  'slug_en',
  'baslik_tr',
  'baslik_en',
  'kart_ozeti_tr',
  'kart_ozeti_en',
  'raf',
] as const satisfies Kolonlar<'icerik_yazi'>

/**
 * Bilgi Merkezi sayfaları için yazı özeti (URN-204, BM-205/211): kart alanları + tek okuma süresi kaynağı (`okuma_dk`, OPS hükmü 2) + liste sırası ve
 * site haritası `lastmod` girdisi (`guncelleme_tarihi`, hükmü 6). Gövde YOK: toplu okuma ağır gövdeyi taşımaz. Tarih okura gösterilmez.
 */
export const YAZI_OZET_KOLONLARI = [...REHBER_KOLONLARI, 'okuma_dk', 'guncelleme_tarihi', 'yayin_tarihi'] as const satisfies Kolonlar<'icerik_yazi'>

/**
 * Tek yazı sayfası (URN-204): özet + `ozet_tr` (meta açıklaması, kart özetinden AYRI, KTL-161) + `govde` (jsonb dizi, Markdown tek blok). `sss`, `vurgu` ve `kaynaklar` kolonları BİLEREK okunmaz: canlıda 0/18 dolu,
 * gövdedeki Markdown bölümleri tek kaynaktır (OPS hükmü 16). `kaynak` iç kolondur ve yoktur.
 */
export const YAZI_KOLONLARI = [...YAZI_OZET_KOLONLARI, 'ozet_tr', 'govde'] as const satisfies Kolonlar<'icerik_yazi'>

/** Yazı ↔ seri bağı (kart fotoğrafı yazının kendi serisinden). `kaynak` iç kolondur ve yoktur. */
export const REHBER_AILE_KOLONLARI = ['id', 'yazi_id', 'aile_id', 'sira'] as const satisfies Kolonlar<'icerik_yazi_aile'>

/**
 * Yasal metin (URN-197, `icerik_yasal`): iki dilin başlığı ve gövdesi olduğu gibi döner (TR/EN bölünmesi çizen tarafın işidir), `surum` ve
 * `yururluk` sürüm seçiminin girdisidir ve çizen tarafın "sürüm, yürürlük tarihi" satırıdır. `kaynak` (M2 §11) iç kolondur ve yoktur.
 * `tenant_id` (kiracıyı RLS kapsar), `durum` (yalnız süzgeç), `created_at` ve `updated_at` da yoktur.
 */
export const YASAL_KOLONLARI = [
  'id',
  'kod',
  'baslik_tr',
  'baslik_en',
  'govde_tr',
  'govde_en',
  'surum',
  'yururluk',
] as const satisfies Kolonlar<'icerik_yasal'>

/** Liste ve harita görünümü (kod, başlık, sürüm, yürürlük): ağır gövde yoktur (model özeti ile aynı ayrım). */
export const YASAL_OZET_KOLONLARI = [
  'id',
  'kod',
  'baslik_tr',
  'baslik_en',
  'surum',
  'yururluk',
] as const satisfies Kolonlar<'icerik_yasal'>

/** Servislerin okuduğu tek tablo ve kolon haritası; sorgu ve test buradan beslenir. */
export const VITRIN_SECIMLERI = {
  kategori: { tablo: 'katalog_kategori', kolonlar: KATEGORI_KOLONLARI },
  marka: { tablo: 'katalog_marka', kolonlar: MARKA_KOLONLARI },
  ustAile: { tablo: 'katalog_ust_aile', kolonlar: UST_AILE_KOLONLARI },
  aile: { tablo: 'katalog_aile', kolonlar: AILE_KOLONLARI },
  modelOzet: { tablo: 'katalog_model', kolonlar: MODEL_OZET_KOLONLARI },
  modelAdres: { tablo: 'katalog_model', kolonlar: MODEL_ADRES_KOLONLARI },
  model: { tablo: 'katalog_model', kolonlar: MODEL_KOLONLARI },
  modelGorsel: { tablo: 'katalog_model_gorsel', kolonlar: MODEL_GORSEL_KOLONLARI },
  ozellikGrup: { tablo: 'katalog_ozellik_grup', kolonlar: OZELLIK_GRUP_KOLONLARI },
  ozellik: { tablo: 'katalog_ozellik', kolonlar: OZELLIK_KOLONLARI },
  ozellikDeger: { tablo: 'katalog_ozellik_deger', kolonlar: OZELLIK_DEGER_KOLONLARI },
  aileUygulama: { tablo: 'katalog_aile_uygulama', kolonlar: AILE_UYGULAMA_KOLONLARI },
  uygulamaAlani: { tablo: 'uygulama_alani', kolonlar: UYGULAMA_ALANI_KOLONLARI },
  mahal: { tablo: 'uygulama_mahal', kolonlar: MAHAL_KOLONLARI },
  mahalParca: { tablo: 'uygulama_mahal_parca', kolonlar: MAHAL_PARCA_KOLONLARI },
  uygulamaBolumu: { tablo: 'uygulama_bolumu', kolonlar: UYGULAMA_BOLUMU_KOLONLARI },
  bolumKalemi: { tablo: 'uygulama_bolum_kalemi', kolonlar: BOLUM_KALEMI_KOLONLARI },
  kademe: { tablo: 'katalog_model_kademe', kolonlar: KADEME_KOLONLARI },
  sss: { tablo: 'katalog_kategori_sss', kolonlar: SSS_KOLONLARI },
  vitrinAyari: { tablo: 'vitrin_ayari', kolonlar: VITRIN_AYARI_KOLONLARI },
  yasal: { tablo: 'icerik_yasal', kolonlar: YASAL_KOLONLARI },
  yasalOzet: { tablo: 'icerik_yasal', kolonlar: YASAL_OZET_KOLONLARI },
  rehber: { tablo: 'icerik_yazi', kolonlar: REHBER_KOLONLARI },
  rehberAile: { tablo: 'icerik_yazi_aile', kolonlar: REHBER_AILE_KOLONLARI },
} as const

export type KatalogYaziOzeti = Pick<Satir<'icerik_yazi'>, (typeof YAZI_OZET_KOLONLARI)[number]>
export type KatalogYazi = Pick<Satir<'icerik_yazi'>, (typeof YAZI_KOLONLARI)[number]>
export type KatalogRehber = Pick<Satir<'icerik_yazi'>, (typeof REHBER_KOLONLARI)[number]>
export type KatalogRehberAile = Pick<Satir<'icerik_yazi_aile'>, (typeof REHBER_AILE_KOLONLARI)[number]>

export type KatalogKategori = Pick<Satir<'katalog_kategori'>, (typeof KATEGORI_KOLONLARI)[number]>
export type KatalogMarka = Pick<Satir<'katalog_marka'>, (typeof MARKA_KOLONLARI)[number]>
export type KatalogModelAdi = Pick<Satir<'katalog_model'>, (typeof MODEL_AD_KOLONLARI)[number]>
export type KatalogUstAile = Pick<Satir<'katalog_ust_aile'>, (typeof UST_AILE_KOLONLARI)[number]>
/**
 * LİSTE satırı (ALT-460): ağır jsonb kolonları (`olcu_cizimi`, `seri_kaydi`) TAŞIMAZ; yalnız kısa ad yedeği (`kisa_ad_kayit` = `seri_kaydi.kisaAd`, ham `{ tr, en }` ya da null).
 * Her liste okuması (`AILE_LISTE_KOLONLARI`, `AILE_TUR_KOLONLARI`, `MARKA_SERI_KOLONLARI`) bunu döndürür; ağır alan gereken yer `KatalogAileTam` / `KatalogAileAgir` ister.
 */
export type KatalogAile = Pick<Satir<'katalog_aile'>, (typeof AILE_HAFIF_KOLONLARI)[number]> & { kisa_ad_kayit: unknown }
/** TEK SERİ satırı (seri sayfası): liste kolonları ve ağır iki jsonb (`AILE_KOLONLARI`). `kisa_ad_kayit` yoktur: kısa ad ham `seri_kaydi`dan okunur. */
export type KatalogAileTam = Pick<Satir<'katalog_aile'>, (typeof AILE_KOLONLARI)[number]>
/** Serinin yalnız ağır alanları (model ve karşılaştır sayfaları: kimlikle TEK okuma, `aileAgirGetir`). */
export type KatalogAileAgir = Pick<Satir<'katalog_aile'>, (typeof AILE_AGIR_KOLONLARI)[number]>
/** Ağır alanlar ve kimlik (derleme anlık görüntüsünün sayfalı ağır okuması). */
export type KatalogAileAgirSatiri = Pick<Satir<'katalog_aile'>, (typeof AILE_AGIR_SATIR_KOLONLARI)[number]>
export type KatalogModelOzet = Pick<Satir<'katalog_model'>, (typeof MODEL_OZET_KOLONLARI)[number]>
export type KatalogModelAdresi = Pick<Satir<'katalog_model'>, (typeof MODEL_ADRES_KOLONLARI)[number]>
export type KatalogModel = Pick<Satir<'katalog_model'>, (typeof MODEL_KOLONLARI)[number]>
export type KatalogModelGorsel = Pick<Satir<'katalog_model_gorsel'>, (typeof MODEL_GORSEL_KOLONLARI)[number]>
export type KatalogOzellikGrup = Pick<Satir<'katalog_ozellik_grup'>, (typeof OZELLIK_GRUP_KOLONLARI)[number]>
export type KatalogOzellik = Pick<Satir<'katalog_ozellik'>, (typeof OZELLIK_KOLONLARI)[number]>
export type KatalogOzellikDeger = Pick<Satir<'katalog_ozellik_deger'>, (typeof OZELLIK_DEGER_KOLONLARI)[number]>
export type KatalogAileUygulama = Pick<Satir<'katalog_aile_uygulama'>, (typeof AILE_UYGULAMA_KOLONLARI)[number]>
export type KatalogUygulamaAlani = Pick<Satir<'uygulama_alani'>, (typeof UYGULAMA_ALANI_KOLONLARI)[number]>
export type KatalogMahal = Pick<Satir<'uygulama_mahal'>, (typeof MAHAL_KOLONLARI)[number]>
export type KatalogMahalParcasi = Pick<Satir<'uygulama_mahal_parca'>, (typeof MAHAL_PARCA_KOLONLARI)[number]>
export type KatalogUygulamaBolumu = Pick<Satir<'uygulama_bolumu'>, (typeof UYGULAMA_BOLUMU_KOLONLARI)[number]>
export type KatalogBolumKalemi = Pick<Satir<'uygulama_bolum_kalemi'>, (typeof BOLUM_KALEMI_KOLONLARI)[number]>
export type KatalogModelKademe = Pick<Satir<'katalog_model_kademe'>, (typeof KADEME_KOLONLARI)[number]>
export type KatalogSesKademesi = Pick<Satir<'katalog_model_kademe'>, Exclude<(typeof SES_KADEME_KOLONLARI)[number], 'ses_lp'>> &
  Partial<Pick<Satir<'katalog_model_kademe'>, 'ses_lp'>>
export type KatalogEgriKademesi = Pick<Satir<'katalog_model_kademe'>, (typeof EGRI_KADEME_KOLONLARI)[number]>
export type KatalogKategoriSss = Pick<Satir<'katalog_kategori_sss'>, (typeof SSS_KOLONLARI)[number]>
export type KatalogVitrinAyari = Pick<Satir<'vitrin_ayari'>, (typeof VITRIN_AYARI_KOLONLARI)[number]>
export type KatalogYasalMetin = Pick<Satir<'icerik_yasal'>, (typeof YASAL_KOLONLARI)[number]>
export type KatalogYasalOzet = Pick<Satir<'icerik_yasal'>, (typeof YASAL_OZET_KOLONLARI)[number]>
