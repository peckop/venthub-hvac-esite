import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { AMAC_SIRASI, BULUCU_ISLERI, BULUCU_SORUNLARI } from './grup-bulucu-veri'
import { MODEL_SATIRI_ANAHTARLARI } from './model-satiri-metin'

/**
 * Ürün türü sayfasının sözlük parçası. SUNUCU tarafıdır; istemci uçları yalnız bu parçayı alır (tam sözlük ~1 MB istemciye taşınmaz,
 * kural 4). İki küme: (1) istemci DS bileşenlerinin (`ModelList`, `ModelRow`, `ProductCard`, `ViewToggle`, `Pagination`, `FilterChips`,
 * `CompareTable`, `NextSteps`) kaynağındaki `M('...')` çağrıları; (2) sayfanın kendi başlıkları. Anahtar sözlükten kalkarsa derleme kırmızıdır.
 * Sütun başlıkları `kol.<kod>` (ProductCard ayrıntı satırı ve liste sütunu).
 */
export const TUR_ANAHTARLARI = [
  // DS bileşenleri (model listesi, kart, görünüm anahtarı, sayfalama, süzgeç çipleri, teklif/kıyas düğmeleri)
  'ds.aralik',
  'ds.aralik-temizle',
  'ds.en-az',
  'ds.en-cok',
  'ds.filtrele',
  'ds.filtrele-n',
  'ds.fiyat-icin-teklif',
  'ds.karsilastirmadan-cikar',
  'ds.kaydir-kiyasla',
  'ds.kaydir-kiyastan-cikar',
  'ds.kaydir-listeden-cikar',
  'ds.kaydir-sepetten-cikar',
  'ds.kaydir-teklife',
  'ds.kdv-n',
  'ds.model-sutun',
  'ds.n-model',
  'ds.n-modeli-goster',
  'ds.onceki-sayfa',
  'ds.sayfa-n',
  'ds.secimle-model-yok',
  'ds.sepette',
  'ds.seri-gorseli',
  'ds.sirala-sutun',
  'ds.sonraki-sayfa',
  'ds.teklif-adet-et',
  'ds.teklif-ekle',
  'ds.teklif-listede',
  'ds.teklif-listesinde',
  'ds.tost-cikarildi',
  'ds.tost-eklendi',
  'ds.tost-kiyasa-eklendi',
  'ds.tost-kiyastan-cikti',
  'ds.tost-sepete-eklendi',
  'ds.tost-sepetten-cikarildi',
  'ds.veri-yok',
  'pf.kdv-dahil',
  't.adedi-artir',
  't.adedi-azalt',
  't.fiyat',
  't.gorunum',
  't.karsilastir-2',
  't.kart',
  't.liste',
  't.listeden-cikar',
  't.modeller',
  't.sayfalar',
  't.sepete-ekle',
  't.sepetten-cikar',
  't.teklif-listesine-ekle',
  't.temizle',
  't.tumu',
  // Sütun başlıkları (kart ayrıntı satırı ve liste sütunu)
  'kol.akim',
  'kol.basinc',
  'kol.cap',
  'kol.debi',
  'kol.gerilim',
  'kol.guc',
  'kol.isitma',
  'kol.ses',
  'kol.tank',
  'kol.uyumlu',
] as const satisfies readonly SozlukAnahtari[]

/** Sayfanın kendi başlıkları ve etiketleri (sunucuda çözülür, HTML'de metin olarak durur). */
export const TUR_SAYFA_ANAHTARLARI = {
  seriler: 't.urun-aileleri',
  urunler: 't.seriler',
  modeller: 't.modeller',
  nUrun: 'ds.n-seri',
  nUrunTek: 'tur.n-urun-1',
  nModel: 'ds.n-model',
  nModelTek: 'ds.n-model-1',
  fark: 'ds.tur-seri-fark',
  modelleriGor: 'ds.tur-modelleri-gor',
  modelleriGizle: 'ds.tur-modelleri-gizle',
  sss: 'ds.sss-b',
  seriSayfasi: 't.seri-sayfasi',
  supSeri: 'tx.markaKolS',
  supMarka: 'tx.e_marka',
  supMotor: 't.motor-3',
  supCap: 'tur.kanal-capi-agiz',
  supKoruma: 'js.Koruma sınıfı',
  belirtilmedi: 'tur.belirtilmemis',
  cap: 'js.Çap',
  debi: 'js.Debi',
  basinc: 'ds.basinc',
  ses: 'kol.ses',
  siradaBaslik: 'ss.sirada',
  siradaBasaDon: 'ss.basa-don',
  siradaDurum: 'ss.durum',
  siradaOteki: 'ss.oteki-turler',
  siradaGrup: 'ss.grup-git',
  siradaGrupAlt: 'ss.alt-grup',
  // Tür okunamadığında bilgi durumu (EK-1d): tür-özel mesaj anahtarı yok (ORTAK DOSYA İSTEĞİ: site-ek.ts `ds.tur-yok`, `ds.tur-yok-h1`); genel başlık + çıkış.
  bulunamadi: 'ds.konum-404',
  urunlerAdi: 'tx.e_urunler',
} as const satisfies Record<string, SozlukAnahtari>

/** İstemci DS bileşenlerine giden metin (yalnız `TUR_ANAHTARLARI`). */
export function turMetniDilden(dil: Dil): Record<string, string> {
  const kaynak = sozluk(dil)
  return Object.fromEntries([...TUR_ANAHTARLARI, ...MODEL_SATIRI_ANAHTARLARI].map((anahtar) => [anahtar, kaynak[anahtar]]))
}

/** Sayfanın başlıkları: anahtar adı -> o dilin metni. */
export function turSayfaMetni(dil: Dil): Record<keyof typeof TUR_SAYFA_ANAHTARLARI, string> {
  const kaynak = sozluk(dil)
  const sonuc = {} as Record<keyof typeof TUR_SAYFA_ANAHTARLARI, string>
  for (const ad of Object.keys(TUR_SAYFA_ANAHTARLARI) as Array<keyof typeof TUR_SAYFA_ANAHTARLARI>) sonuc[ad] = kaynak[TUR_SAYFA_ANAHTARLARI[ad]]
  return sonuc
}

/**
 * "Seçiminiz" paneli (URN-259, TR-32…TR-46) için sözlük parçası: panel başlığı ("Seçiminiz"), koşullar etiketi ("Koşullar") ve çip
 * etiketleri (`ds.bul-<soru>-<değer>`; "ds.bul-cap" yoktur: çap "Ø100 mm" biçiminde sayıdan yazılır). `tur-bulucu.ts` sorularıyla birebir.
 */
export const TUR_BULUCU_ANAHTARLARI = [
  'ds.kosul-secim',
  'ds.kosul-ince',
  'ds.kosul-don',
  'ds.bul-kaldir',
  'ds.bul-q-faz',
  'ds.bul-q-motor',
  'ds.bul-q-cap',
  'ds.bul-q-ses',
  'ds.bul-q-kontrol',
  'ds.bul-q-atex',
  'ds.bul-q-kimya',
  'ds.bul-q-sicak',
  'ds.bul-q-isitici',
  'ds.bul-q-cihaz',
  'ds.bul-q-ip',
  'ds.bul-faz-1',
  'ds.bul-faz-3',
  'ds.bul-motor-AC',
  'ds.bul-motor-EC',
  'ds.bul-ses-a',
  'ds.bul-ses-b',
  'ds.bul-ses-c',
  'ds.bul-kontrol-nem',
  'ds.bul-kontrol-zaman',
  'ds.bul-kontrol-sade',
  'ds.bul-atex-var',
  'ds.bul-atex-yok',
  'ds.bul-sicak-var',
  'ds.bul-sicak-yok',
  'ds.bul-ip-dis',
  'ds.bul-ip-ic',
  'ds.bul-uygun',
] as const satisfies readonly SozlukAnahtari[]

/**
 * Panel başlığının yanındaki seçim özeti için seçilen işin/sorunun/ihtiyacın adı (URN-328, TR-32; prototip `isOzet`): anahtar `ozet.<ön parça>`
 * (`ozet.is.banyo`, `ozet.sorun.nem`, `ozet.ihtiyac.egzoz`). İş ve sorun adları bulucu verisindedir (grup-bulucu-veri, dile göre), ihtiyaç adı sözlükte.
 */
export function turBulucuOzetAdlari(dil: Dil): Record<string, string> {
  const kaynak = sozluk(dil)
  return {
    ...Object.fromEntries(BULUCU_ISLERI.map((i) => [`ozet.is.${i.id}`, dil === 'en' ? i.en : i.tr])),
    ...Object.fromEntries(BULUCU_SORUNLARI.map((s) => [`ozet.sorun.${s.id}`, dil === 'en' ? s.en : s.tr])),
    ...Object.fromEntries(AMAC_SIRASI.map((a) => [`ozet.ihtiyac.${a}`, kaynak[`ds.bul-ihtiyac-${a}`]])),
  }
}

export function turBulucuMetni(dil: Dil): Record<string, string> {
  const kaynak = sozluk(dil)
  return { ...Object.fromEntries(TUR_BULUCU_ANAHTARLARI.map((anahtar) => [anahtar, kaynak[anahtar]])), ...turBulucuOzetAdlari(dil) }
}
