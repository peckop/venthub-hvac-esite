import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * Katalog modu görüntüleyicisinin sözlük parçası (URN-324, KM-11). SUNUCU tarafıdır; istemci bileşeni (`katalog-kipi.tsx`) tam sözlüğü almaz, yalnız
 * DS `CatalogMode` ve `Panel` kaynağındaki `M('...')` anahtarlarını alır (INV-YENI-SITE-SOZLUK-3). Anahtar sözlükten kalkarsa bu dosya derlenmez.
 */
const ANAHTARLAR = [
  'ds.bolumler',
  'ds.bu-sayfadaki-modeller',
  'ds.dogrudan-git',
  'ds.kat-ara',
  'ds.kat-ara-ipucu',
  'ds.kat-kapat',
  'ds.kat-kiyasta',
  'ds.kat-sayfa',
  'ds.kat-sonuc',
  'ds.kat-sonuc-yok',
  'ds.kat-urun',
  'ds.kat-uygun-n',
  'ds.katalog-atlama',
  'ds.katalog-sayfa-ust',
  'ds.katalog-sira',
  'ds.onceki-katalog-sayfasi',
  'ds.siteye-don',
  'ds.sonraki-katalog-sayfasi',
  'pnl.kirli',
  'pnl.kirli-kal',
  'pnl.kirli-kapat',
  'ss.kiyasla',
  't.kapat',
  't.listede',
  't.teklif-listesine-ekle',
  't.vazgec',
] as const satisfies readonly SozlukAnahtari[]

/** DS `CatalogMode` arayüz sözcükleri (sözlük anahtarı → yazı). */
export function katalogKipiMetni(dil: Dil): Record<string, string> {
  const s = sozluk(dil)
  return Object.fromEntries(ANAHTARLAR.map((a) => [a, s[a]]))
}

/** Düğme, hata yazısı ve atlama çipi adları. */
export function katalogKipiEtiketleri(dil: Dil): { dugme: string; hata: string; tablo: string; egri: string } {
  const s = sozluk(dil)
  // Hata yazısı: katalog sayfa dosyası okunamadı. `hp.oner-veri` ("Model verisi okunamadı; öneri yok.") model önerisi içindir, buraya uymaz;
  // `ds.kat-sonuc-yok` ("Bu katalogda bulunamadı") arama sonucu içindir. Genel "Dosya okunamadı." (`gk.h-okuma`) doğru ve yeterlidir; ayrı anahtar sözlük hattından istenir.
  return { dugme: s['ds.katalog-modu'], hata: s['gk.h-okuma'], tablo: s['ds.tablo'], egri: s['t.egri'] }
}
