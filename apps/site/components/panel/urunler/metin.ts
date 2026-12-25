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
  // dışa aktarma kimliği, maliyet sütunu, sol blok başlıkları, yükleniyor
  'st.c-urun-kod', 'tt.maliyet', 'lt.gorunum-kaydet', 'lk.acilis', 'pu.yukleniyor',
  // boş katalog başlangıç kartları (prototip UR-15; sözlükte henüz yok: Satış ekler)
  'bk.urun-baslik', 'bk.alt', 'bk.k-urun-yeni', 'bk.k-urun-yeni-m', 'tk.hizli', 'bk.k-aktar-stok', 'bk.k-aktar-stok-m', 'pu.ice', 'bk.k-fiyatlar', 'bk.k-fiyatlar-m', 'bk.k-fiyatlar-d',
  // Seri seviyesi (URN-380): başlık, arama yer tutucusu, model sayısı sütunu, "Modelleri" eylemi, Taslak ve Yayında durum adları (süzgeç)
  'pn.seriler', 'pu.seri-yok', 'pu.ara-seri', 'pu.model-n', 'pu.modelleri', 'ic.d-taslak', 'ic.d-yayinda',
  // Site kipi (URN-384, `?kip=site`): başlık, alt başlık, satır menüsü "Gizle" / "Göster"
  'pn.site-urunler', 'pu.alt-site', 'pu.gizle', 'pu.goster',
  // Grup, Tür, Marka ve Stok süzgeç blokları (ALT-442 A2/A3, URN-388): "Hepsi" satırları ve Stok seçenekleri (sözlükte TR ve EN dolu)
  'pu.tum-gruplar', 'pu.tum-turler', 'pu.tum-markalar', 'pu.f-stok-hep', 'pu.f-stok-var', 'pu.f-stok-yok',
  // Alt yapışkan durum şeridi özeti (URN-392)
  'pu.ozet-model',
] as const

/**
 * Bu ekranın istediği ama sözlükte BUGÜN bulunmayan anahtarlar (ekleme sözlük sahibinin işi; `site-ek.ts`'e bu işte dokunulmaz).
 * Kullanan yer boş değere düşmeden önce yedeğini yazar: `pu.seri-yok` → `pu.bos`. Test bu listeyi doğrular: sözlüğe girince test kırmızı olur ve satır silinir.
 * `pu.seri-yok` sözlüğe girdi (site-ek.ts, TSR-264); liste şu an boştur.
 */
export const EKSIK_ANAHTARLAR: readonly string[] = []

export const URUN_ONEKLERI = [...LISTE_ONEKLERI] as const
export const URUN_TUM_ANAHTARLAR: readonly string[] = [...LISTE_ANAHTARLARI, ...URUN_ANAHTARLARI, ...EKSIK_ANAHTARLAR]

export type UrunMetni = Readonly<Record<string, string>>
