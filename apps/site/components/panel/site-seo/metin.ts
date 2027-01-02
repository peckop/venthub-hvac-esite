/**
 * Panel › Arama motoru ve Yönlendirmeler metin anahtarları (URN-390). Bu dosya `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4): sayfanın
 * sunucu bileşeni (`app/[lang]/(panel)/panel/arama-motoru/metin-dilden.ts`) bu anahtarları sözlükten seçip `metin` olarak verir.
 *
 * Sözlükte OLMAYAN anahtar için `YEDEK_METIN` kullanılır: `seo.*` ve `yon.*` anahtarları sitenin sözlüğünde yoktur (`i18n/sozluk/**` Tasarım'ındır, bu iş dokunmaz).
 * Anahtar adları prototip sözlüğüyle BİREBİR aynıdır; metinleri de prototipten alınmıştır. Sözlük bir anahtarı kazanınca onun değeri geçer, yedek devre dışı kalır
 * (anahtar eklenince bu dosyadaki satır silinebilir; kalsa da zararsızdır). Prototipte OLMAYAN yeni anahtarlar `YENI_ANAHTARLAR`'dadır ve Tasarım listesinde ayrıca işaretlidir.
 * Tasarım'a verilecek tam liste: `docs` dışı, iş raporuna eklidir (URN-390-tasarim-sozluk-listesi).
 */

/** Ekranın kendi kullandığı anahtarlar (başlık, durumlar, tablo, süzgeç, devre dışı eylemler). */
export const SEO_ANAHTARLARI = [
  // başlık, durum satırı, bölüm notları
  'pn.site-seo', 'pn.site-yonlendirme', 'seo.alt-okunur', 'yon.alt-okunur', 'seo.durum', 'yon.durum', 'seo.salt-okunur', 'yon.salt-okunur',
  'pu.henuz-acik-degil', 'pu.yukleniyor', 'liste.okunamadi', 'liste.yetkisiz',
  // arama motoru tablosu, süzgeçleri, hızlı bakış
  'seo.c-sayfa', 'seo.c-adres', 'seo.c-baslik', 'seo.c-durum', 'seo.c-tur',
  'seo.t-grup', 'seo.t-tur', 'seo.t-seri', 'seo.t-rehber', 'seo.t-sabit',
  'seo.d-varsayilan', 'seo.d-uzun', 'seo.en-yok', 'seo.aciklama-yok',
  'seo.duzenle', 'seo.f-baslik', 'seo.f-aciklama', 'seo.bos', 'seo.bos-ara', 'seo.ara-ipucu',
  // yönlendirmeler tablosu
  'yon.c-kaynak', 'yon.c-hedef', 'yon.c-tur', 'yon.t-308', 'yon.t-410', 'yon.ekle', 'yon.kaldir', 'yon.bos', 'yon.bos-ara', 'yon.ara-ipucu',
] as const

export type SeoAnahtari = (typeof SEO_ANAHTARLARI)[number]

/** DataTable (`dt.*`), ListToolbar (`lt.*`) ve Panel (`pnl.*`) sözlüklerini bütün olarak ister. */
export const SEO_ONEKLERI = ['dt.', 'lt.', 'pnl.'] as const

export type SeoMetni = Readonly<Record<string, string>>

/** Prototipte olmayan, bu ekran için yazılan anahtarlar (Tasarım listesinde "yeni" diye işaretli). */
export const YENI_ANAHTARLAR: readonly SeoAnahtari[] = ['seo.alt-okunur', 'yon.alt-okunur', 'seo.salt-okunur', 'yon.salt-okunur', 'seo.aciklama-yok', 'yon.t-308', 'yon.t-410']

/** Sözlükte bulunmayan anahtarların yedek metni (TR, EN). */
export const YEDEK_METIN: Readonly<Partial<Record<SeoAnahtari, Readonly<{ tr: string; en: string }>>>> = {
  'seo.alt-okunur': {
    tr: 'Her sayfanın arama sonuçlarında bugün görünen başlığı ve açıklaması. Özel başlık ve açıklama kaydı henüz yok; liste sitenin ürettiği değerleri gösterir.',
    en: "The title and description each page shows in search results today. Custom titles and descriptions are not available yet; the list shows the values the site generates.",
  },
  'yon.alt-okunur': {
    tr: 'Sitenin eski adreslerini yeni adrese gönderir (308 kalıcı) ya da kalkmış adresi 410 ile yanıtlar. Liste sitenin kullandığı tablodur.',
    en: 'Sends the site\'s old addresses to the new address (308 permanent) or answers removed addresses with 410. The list is the table the site uses.',
  },
  'seo.salt-okunur': {
    tr: 'Başlık ve açıklamalar sayfanın bugün ürettiği değerlerdir. Sayfa başına özel başlık kaydı henüz açık değil.',
    en: 'Titles and descriptions are the values each page generates today. Per-page custom titles are not available yet.',
  },
  'yon.salt-okunur': {
    tr: 'Bu liste yalnız okunur: yönlendirme ekleme ve kaldırma henüz açık değil.',
    en: 'This list is read-only: adding and removing redirects is not available yet.',
  },
  'seo.aciklama-yok': { tr: 'Sayfa açıklama üretmiyor', en: 'The page generates no description' },
  'yon.t-308': { tr: '308 · kalıcı', en: '308 · permanent' },
  'yon.t-410': { tr: '410 · kaldırıldı', en: '410 · removed' },
  'seo.durum': { tr: '{n} sayfa · {o} özel', en: '{n} pages · {o} custom' },
  'yon.durum': { tr: '{n} yönlendirme', en: '{n} redirects' },
  'seo.c-sayfa': { tr: 'Sayfa', en: 'Page' },
  'seo.c-adres': { tr: 'Adres', en: 'Address' },
  'seo.c-baslik': { tr: 'Arama başlığı', en: 'Search title' },
  'seo.c-durum': { tr: 'Durum', en: 'Status' },
  'seo.c-tur': { tr: 'Sayfa türü', en: 'Page type' },
  'seo.t-grup': { tr: 'Ürün grubu', en: 'Product group' },
  'seo.t-tur': { tr: 'Ürün türü', en: 'Product type' },
  'seo.t-seri': { tr: 'Seri', en: 'Series' },
  'seo.t-rehber': { tr: 'Bilgi Merkezi', en: 'Knowledge Centre' },
  'seo.t-sabit': { tr: 'Sabit sayfa', en: 'Fixed page' },
  'seo.d-varsayilan': { tr: 'Varsayılan', en: 'Default' },
  'seo.d-uzun': { tr: 'Uzun', en: 'Long' },
  'seo.en-yok': { tr: 'EN sayfa yok', en: 'No EN page' },
  'seo.duzenle': { tr: 'Başlık ve açıklamayı düzenle', en: 'Edit title and description' },
  'seo.f-baslik': { tr: 'Arama başlığı', en: 'Search title' },
  'seo.f-aciklama': { tr: 'Arama açıklaması', en: 'Search description' },
  'seo.bos': { tr: 'Listelenecek sayfa yok.', en: 'No pages to list.' },
  'seo.bos-ara': { tr: 'Bu arama ya da süzgeçle sayfa bulunamadı.', en: 'No page matches this search or filter.' },
  'seo.ara-ipucu': { tr: 'Sayfa adı, adres ya da başlık', en: 'Page name, address or title' },
  'yon.c-kaynak': { tr: 'Eski adres', en: 'Old address' },
  'yon.c-hedef': { tr: 'Yeni adres', en: 'New address' },
  'yon.c-tur': { tr: 'Tür', en: 'Type' },
  'yon.ekle': { tr: 'Yönlendirme ekle', en: 'Add redirect' },
  'yon.kaldir': { tr: 'Kaldır', en: 'Remove' },
  'yon.bos': { tr: 'Listelenecek yönlendirme yok.', en: 'No redirects to list.' },
  'yon.bos-ara': { tr: 'Bu arama ya da süzgeçle yönlendirme bulunamadı.', en: 'No redirect matches this search or filter.' },
  'yon.ara-ipucu': { tr: 'Eski ya da yeni adres', en: 'Old or new address' },
}
