/**
 * Hesabım ekranlarının (adres defteri, fatura bilgisi) sözlük anahtarları (STS-27).
 *
 * Bileşenler düz Türkçe sabit YAZMAZ ve tam sözlüğü (~1 MB) içe almaz (INV-YENI-SITE-SOZLUK-3): sayfa (sunucu) dili doğrular,
 * `dilden-metin.ts` ile YALNIZ bu anahtarların değerlerini alır ve `metin` prop'u olarak verir. Eksik ya da boş anahtarda
 * ekranda `⟦anahtar⟧` görünür: çeviri eksikliği sessiz kalmaz, gözle ve testle yakalanır (`hesapMetni`).
 *
 * İki kaynak:
 *  - HAZIR: prototipte karşılığı olan metinler üretilmiş sözlükteki mevcut anahtara bağlıdır (aynı metni ikinci kez yazmak
 *    yok; prototip terimi değişirse ekran onunla değişir). Kural: `i18n/sozluk/site-ek.ts` dosya başı, madde 3.
 *  - EK: prototipte karşılığı olmayan metinler `hesap.*` önekli, `site-ek.ts`'tedir. `hesap.hata.*` hesabım servislerinin
 *    hata kodlarının anahtarlarıdır (`lib/hesap/ortak.ts`), `hesap.fatura.hata.*` form hata anahtarlarıdır
 *    (`lib/hesap/form-dogrulama.ts`). Her ek anahtarın bileşenlerde kullanıldığını `i18n/site-ek.test.ts` ölçer.
 */

/** Prototipin (üretilmiş sözlük) mevcut anahtarlarına bağlı metinler. */
export const HESAP_HAZIR_ANAHTARLAR = [
  // Sayfa ve oturum
  'hs.baslik-giris',
  'hs.giris',
  'ck.r-tekrar',
  'hs.merhaba',
  'hs.merhaba-alt',
  'tx.e_anasayfa',
  'pn.konum',
  // Yan menü ve sekmeler (TSR-199, HT-2..4)
  'hs.menu',
  'hs.genel',
  'hs.tekliflerim',
  'hs.taleplerim',
  'hs.iade-servis',
  'hs.siparislerim',
  'hs.bilgilerim',
  'hs.cikis',
  'hs.teklif-liste',
  'isv.baslik',
  // Teklif listem (HT-9, HT-10)
  'hs.teklif-bos',
  'hs.teklif-bos-ac',
  'hs.gruplara',
  'hs.teklif-gonder',
  'hs.adet',
  'hs.tumu',
  // Gönderdiğim talepler ve Siparişlerim boş durumları (HT-12, HT-17)
  'hs.tal-bos',
  'hs.tal-bos-ac',
  'ds.destek-baslik',
  'hs.sip-bos',
  'hs.sip-bos-ac',
  // Siparişlerim dolu hâli ve "Son siparişiniz" (ALT-392 PR3): sipariş no etiketi, kargo satırı ve bağlantısı, prototipin iki durum adı
  'hs.sipno',
  'hf.son',
  'hf.kargo',
  'hf.kargo-izle',
  'ck.d-odeme',
  'ck.d-hazir',
  // İade ve servis (HT-18..21, HT-25, HT-26)
  'isv.iade-baslat',
  'isv.servis-ac',
  'isv.o-acik-servis',
  'isv.o-bekleyen-iade',
  'isv.o-toplam',
  'isv.o-garantide',
  'isv.ozet-aria',
  'isv.s-hepsi',
  'isv.s-servis',
  'isv.s-iade',
  'isv.s-garanti',
  'isv.liste',
  'isv.gr-liste',
  'isv.gr-n',
  'isv.gr-bos',
  'isv.h-iade',
  'isv.h-servis',
  'isv.liste-aria',
  'isv.bos',
  'isv.kayit-n',
  'isv.f-siparis',
  'isv.f-urun',
  'isv.f-miktar',
  'isv.f-neden',
  'isv.f-aciklama',
  'isv.f-foto',
  'isv.f-sec',
  'isv.n-hasarli',
  'isv.n-yanlis',
  'isv.n-eksik',
  'isv.n-arizali',
  'isv.n-vazgectim',
  'isv.n-diger',
  'isv.gonder',
  'isv.f-cihaz',
  'isv.f-cihaz-elle',
  'isv.f-cihaz-ad',
  'isv.f-seri',
  'isv.f-sorun',
  'isv.f-sorun-ipucu',
  'isv.f-adres',
  'isv.f-adres-elle',
  'isv.f-adres-yaz',
  'isv.f-zaman',
  'isv.z-sabah',
  'isv.z-ogle',
  'isv.z-cumartesi',
  'isv.z-farketmez',
  'pk.gorsel-dugme',
  't.kapat',
  // "Gönderim henüz açık değil": site-ek.ts'te mevcut (geri arama formu); aynı metin ikinci kez yazılmaz.
  'geriarama.kapali',
  // Bayi (cari bağlı) sekmeleri (HB-3..26)
  'hb.hizli',
  'hb.hizli-alt',
  'hb.hizli-alan',
  'hb.hizli-ac',
  'hb.hizli-ekle',
  'hb.tekrar',
  'hb.tekrar-bos',
  'hb.hesap-durumu',
  'hb.hesap-durumu-alt',
  'hb.bakiye',
  'hb.vadesi-gecen',
  'hb.hareketler',
  'hb.hareket-bos',
  'hb.belgelerim',
  'hb.belgelerim-alt',
  'hb.fl',
  'hb.fl-ac',
  'hb.fl-kapsam',
  'hb.fl-tum',
  'hb.fl-pdf',
  'hb.fl-excel',
  'hb.b-fatura',
  'hb.b-irsaliye',
  'hb.b-proforma',
  'hb.belge-bos',
  'hb.kisiler',
  'hb.kisiler-alt',
  'hb.kisi-ekle',
  'hb.kisi-rol',
  'hb.rol-yetkili',
  'hb.rol-onaylayici',
  'hb.rol-satinalma',
  'hb.rol-muhasebe',
  'hb.rol-ac-yetkili',
  'hb.rol-ac-onaylayici',
  'hb.rol-ac-satinalma',
  'hb.rol-ac-muhasebe',
  // Genel bakış (HT-6) ve Bilgilerim
  'hs.ozet-teklif',
  'hs.ozet-sip',
  'hs.ozet-adr',
  'hs.ad',
  'hs.eposta',
  // Son baktıklarınız (HB-13): Genel bakış sonunda, tarayıcıdaki kayıttan
  'hs.son',
  // Ortak eylemler
  'hf.kaydet',
  't.vazgec',
  'hs.duzenle',
  'hs.sil',
  'pn.sil-sor-b',
  'pn.sil-sor-evet',
  'fm.varsayilan',
  'fm.varsayilan-yap',
  // Adres defteri
  'hs.adreslerim',
  'hs.adr-bos',
  'hs.k-adr-ekle',
  'hs.k-adr-ekle-ac',
  'hs.k-adr-ad',
  'hs.k-adr-ad-ph',
  'hs.k-adr-zorunlu',
  'ck.ad',
  'ck.tel',
  'ck.adres-satir',
  'ck.il',
  'ck.ilce',
  // Fatura bilgisi
  'hf.fatura-b',
  'hf.fatura-ac',
  'hf.tur',
  'hf.bireysel',
  'hf.firma',
  'hf.unvan',
  'hf.tckn',
  'hf.vkn',
  'hf.vd',
  'hf.h-tckn',
  'hf.oldu',
] as const

/** Yalnız yeni sitenin metinleri (`i18n/sozluk/site-ek.ts`, `hesap.*`). */
export const HESAP_EK_ANAHTARLAR = [
  'hesap.hata.oturum_yok',
  'hesap.hata.yetki_yok',
  'hesap.hata.ag',
  'hesap.hata.genel',
  'hesap.hata.gecersiz_girdi',
  'hesap.hata.bulunamadi',
  'hesap.form.duzelt',
  'hesap.form.uzun',
  'hesap.adres.silindi',
  'hesap.fatura.bos',
  'hesap.fatura.ekle',
  'hesap.fatura.duzenle',
  'hesap.fatura.ad',
  'hesap.fatura.soyad',
  'hesap.fatura.ulke',
  'hesap.fatura.ulke_ipucu',
  'hesap.fatura.hata.ulke',
  'hesap.fatura.hata.tur_ad',
  'hesap.fatura.hata.vkn',
  'hesap.fatura.varsayilan',
  'hesap.fatura.silindi',
  'hesap.fatura.varsayilan_oldu',
  'hesap.sayi.okunamadi',
  'hesap.liste.okunamadi',
  'hesap.cikis.kullanilamaz',
  'hesap.cikis.hata',
  'hesap.cikis.giris',
] as const

export const HESAP_ANAHTARLARI = [...HESAP_HAZIR_ANAHTARLAR, ...HESAP_EK_ANAHTARLAR] as const

export type HesapAnahtari = (typeof HESAP_ANAHTARLARI)[number]

/** Sözlük parçası: anahtar → çeviri. Sunucu doldurur, istemci yalnız okur. */
export type HesapMetni = Readonly<Record<string, string>>

/** Anahtarın çevirisi; yoksa ya da boşsa `⟦anahtar⟧` (eksik çeviri ekranda görünür). */
export function hesapMetni(metin: HesapMetni, anahtar: string): string {
  const deger = metin[anahtar]
  return deger !== undefined && deger.trim() !== '' ? deger : `⟦${anahtar}⟧`
}
