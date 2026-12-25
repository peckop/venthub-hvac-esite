import { RAF_ANAHTARLARI } from '@/lib/katalog/sayfa/anasayfa-metin'
import { ANA_SAYFA_BOLUMLERI } from '@/lib/panel/katalog-icerigi/bolumler'

/**
 * Panel › Katalog içeriği (Ana sayfa ve Bilgi Merkezi; URN-379) metin anahtarları. Bu dosya yalnız SUNUCU bileşenlerince okunur (istemciye gitmez): sayfalar sunucu bileşenidir,
 * `metin-dilden.ts` bu anahtarları sözlükten seçip `metin` olarak verir (tam sözlük taşınmaz, kural 4). Konu adı anahtarları sitenin tek kaynağından (`RAF_ANAHTARLARI`) alınır.
 * Sözlükte OLMAYAN anahtar boş metin verir; boş metinli bölüm satırı çizilmez (boş başlıklı satır olmaz). Eksik olanlar `EKSIK_ANAHTARLAR`'da ve raporda listelidir
 * (ekleme sözlük sahibinin işi); sayfa testi bu listeyi gerçek sözlükle karşılaştırır.
 */
const BOLUM_ANAHTARLARI = ANA_SAYFA_BOLUMLERI.flatMap((b) => [b.ad, b.alt])

export const KATALOG_ICERIGI_ANAHTARLARI = [
  // sayfa başlıkları, kayıt çubuğu (Kaydet ve Vazgeç devre dışı; durum satırı yok)
  'pn.anasayfa', 'pn.rehberler', 'kt.alt-anasayfa', 'kt.alt-rehberler', 'ma.kaydet', 'tm.vazgec', 'pu.henuz-acik-degil', 'pu.yukleniyor',
  // durumlar: kayıt yok, okunamadı, yetkisiz (üçü ayrı)
  'liste.okunamadi', 'liste.yetkisiz', 'liste.bos-deger',
  // Bölümler (KI-3)
  'pn.as-baslik', 'pn.as-baslik-alt', 'kt.goster', 'kt.yukari', 'kt.asagi', ...BOLUM_ANAHTARLARI,
  // Duyuru ve açılış (KI-4)
  'pn.as-duyuru', 'ma.duyuru', 'ma.duyuru-ac', 'ma.acilis', 'ma.acilis-bir', 'ma.acilis-kapali',
  // Öne çıkan seriler (KI-5)
  'kt.one-baslik', 'kt.one-alt', 'kt.one-bos-tablo',
  // Sekmeler (KI-6)
  'kt.sekmeler', 'kt.sekmeler-alt',
  // Bilgi Merkezi yazıları (KI-7): konu adları
  'kt.rehber', 'kt.rehber-alt', ...Object.values(RAF_ANAHTARLARI),
] as const

/** Sözlükte bugün bulunmayan, bu ekranların istediği anahtarlar (ölçüldü: i18n/sozluk/{tr,en,site-ek}.ts). Test bunu doğrular; sözlüğe girince test kırılır ve satır silinir. */
export const EKSIK_ANAHTARLAR: readonly string[] = ['pn.as-grup', 'pn.as-grup-alt']

export type KatalogIcerigiMetni = Readonly<Record<string, string>>
