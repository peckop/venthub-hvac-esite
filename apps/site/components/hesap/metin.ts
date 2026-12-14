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
  'hesap.hata.sinir_asildi',
  'hesap.form.duzelt',
  'hesap.form.uzun',
  'hesap.adres.duzenle',
  'hesap.adres.varsayilan_teslimat',
  'hesap.adres.varsayilan_fatura',
  'hesap.adres.teslimat_yap',
  'hesap.adres.fatura_yap',
  'hesap.adres.kaydedildi',
  'hesap.adres.silindi',
  'hesap.adres.varsayilan_oldu',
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
