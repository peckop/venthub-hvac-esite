import { LISTE_ANAHTARLARI, LISTE_ONEKLERI } from '@/components/panel/liste/metin'

/**
 * Panel › Ürünler istemci metni (TSR-259). Bu dosya `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4):
 * sayfanın sunucu bileşeni bu anahtarları sözlükten seçip `metin` olarak verir.
 * `pu.henuz-acik-degil` ve `pu.d-arsiv` Satış PR'ı #3720 ile sözlüğe girer; birleşene dek sunucudan boş gelir.
 */
export const URUN_ANAHTARLARI = [
  // başlık, sütunlar, süzgeç
  'pu.baslik', 'pu.alt-katalog', 'pn.urunler', 'pu.model', 'pu.seri', 'pu.tur', 'pu.durum', 'pu.c-marka', 'pu.c-fiyat-kd', 'pu.c-fiyat-kisa', 'pu.c-stok',
  'tu.c-birim', 'lc.barkod', 'st.c-kritik', 'lc.kdv', 'lc.teslim-gun', 'pu.marka', 'pu.grup', 'pu.f-fiyat', 'pu.f-stok', 'pu.seviye',
  // rozetler, durum adları
  'pu.fotosuz', 't.yalniz-teklif', 'pu.d-gorunur', 'pu.d-gizli', 'pu.d-arsiv', 'pu.sitede',
  // arama, boş hâl
  'pu.ara-model', 'pu.temizle', 'pu.bos',
  // bakış ve eylemler
  'pk.fiyat', 'pk.stok', 'pu.teklife', 'pn.ac', 'pu.ekle', 'pu.ice', 'pu.disa', 'pu.sitede-gizle', 'pu.sitede-goster',
  // kayıt çubuğu
  'ma.kayitli', 'ma.kaydet', 'tm.vazgec',
  // kalıbın sol blokları (Grupla, Özet tablo, İndir)
  't.grupla', 'liste.ozet-tablo', 'ds.belge-indir',
  // arka ucu olmayan her öğe için tek anahtar
  'pu.henuz-acik-degil',
] as const

export const URUN_ONEKLERI = [...LISTE_ONEKLERI] as const
export const URUN_TUM_ANAHTARLAR: readonly string[] = [...LISTE_ANAHTARLARI, ...URUN_ANAHTARLARI]

export type UrunMetni = Readonly<Record<string, string>>
