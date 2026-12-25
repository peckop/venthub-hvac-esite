import { LISTE_ANAHTARLARI, LISTE_ONEKLERI } from '@/components/panel/liste'

/**
 * Panel › Fiyatlar metin anahtarları (URN-376). Bu dosya `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4): sayfanın
 * sunucu bileşeni (`metin-dilden.ts`) bu anahtarları sözlükten seçip `metin` olarak verir.
 * Sözlükte OLMAYAN anahtar boş metin verir ve çizilirken atlanır; eksik olanlar `EKSIK_ANAHTARLAR`'da ve raporda listelidir (ekleme sözlük sahibinin işi).
 */
export const FIYAT_ANAHTARLARI = [
  // başlık, kayıt çubuğu
  'pn.fiyatlar', 'pf.alt', 'ma.kayitli', 'ma.kaydet', 'tm.vazgec', 'pu.henuz-acik-degil', 'pu.yukleniyor',
  // durumlar: kayıt yok, okunamadı, yetkisiz (üçü ayrı)
  'pf.g-bos', 'liste.okunamadi', 'liste.yetkisiz', 'pf.r-yok',
  // sitede fiyat gösterimi + kur kartı
  'pf.kurallar', 'pf.yuvarla', 'pf.y-yok', 'pf.y-tam', 'pf.y-90', 'pf.y-99', 'pf.kur', 'tk.kur-tarih', 'pf.tcmb', 'pf.elle', 'pf.pay', 'pf.kur-kaynak', 'pf.kur-git', 'mua.git', 'pf.kur-bayat',
  // fiyat listeleri
  'hb.fl', 'ds.kod', 'ca.grup', 'pf.para', 'tk.a-gecerlilik', 'pu.durum', 'st.c-kaynak', 'se.bitis-yok', 'st.r-aktif', 'ca.pasif', 'ic.d-yayinda', 'ic.d-taslak',
  // müşteri grupları
  'pf.gruplar', 'pf.grup-alt', 'pf.grup-ekle',
  // model tablosu
  'pf.modeller', 'pu.model', 'pf.fiyat', 'pf.sitede', 'pf.kdv-dahil', 'lc.kdv', 'tk.kb-alis', 'tt.maliyet', 'pk.o-marj', 'pu.d-gorunur', 'pu.d-gizli', 'pu.d-arsiv', 'pu.seri',
  'pu.ara-model', 'pu.temizle', 'pu.bos', 'pn.ac', 'pf.duzenle', 'pf.kampanya', 't.yalniz-teklif', 'pu.model-n-yazi',
  // süzgeç blokları (arka ucu olmayanlar "Henüz açık değil")
  'pf.gorunurluk', 'pf.guncel', 'pu.grup', 'pu.tur', 'pu.marka', 'lt.gorunum-kaydet', 'lk.acilis',
  // geçmiş
  'pf.gecmis', 'pf.gecmis-alt', 'pf.geri-al',
] as const

/** Sözlükte bugün bulunmayan, bu ekranın istediği anahtarlar (ölçüldü: i18n/sozluk/{tr,en,site-ek}.ts). Test bunu doğrular; sözlüğe girince test kırılır ve satır silinir. */
export const EKSIK_ANAHTARLAR = ['pf.kur-bayat'] as const

export const FIYAT_ONEKLERI = [...LISTE_ONEKLERI] as const
export const FIYAT_TUM_ANAHTARLAR: readonly string[] = [...LISTE_ANAHTARLARI, ...FIYAT_ANAHTARLARI]

export type FiyatMetni = Readonly<Record<string, string>>
