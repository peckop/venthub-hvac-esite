/**
 * Teklif iste formunun gönderim durumu metinlerinin sözlük anahtarları (STS-45). Metinler prototipte olmayan, yeni sitenin
 * kendi metinleridir (`i18n/sozluk/site-ek.ts`, önek `teklifIste.`). Sayfa (`teklif-iste/page.tsx`) bu önekle başlayan her anahtarı
 * forma geçirir; liste burada tek yerde yazılıdır ki sahiplik ve kullanım ölçümü (`site-ek.test.ts`) bu dosyadan okunabilsin.
 * Hangi gönderim sonucunun hangi anahtara indiği `GONDERIM_HATA_ANAHTARLARI`'dır (sunucu kodu → anahtar).
 */
export const GONDERIM_ANAHTARLARI = [
  'teklifIste.gonderiliyor',
  'teklifIste.hata-genel',
  'teklifIste.hata-ag',
  'teklifIste.hata-tekrar',
  'teklifIste.hata-cok-istek',
  'teklifIste.hata-iletisim',
  'teklifIste.hata-kapali',
  'teklifIste.dosya-yok',
  'teklifIste.hata-liste-buyuk',
  'teklifIste.hata-adet-fazla',
  'teklifIste.hata-kalici',
  'teklifIste.uyari-sku',
  'teklifIste.hata-not-uzun',
  'teklifIste.hata-proje-adi-uzun',
  'teklifIste.hata-proje-notu-uzun',
  'teklifIste.hata-ihtiyac-uzun',
] as const

export type GonderimAnahtari = (typeof GONDERIM_ANAHTARLARI)[number]

/** Sunucu ucunun hata kodu (`MISAFIR_TEKLIF_HATA_ANAHTARLARI` anahtarı) → kullanıcıya gösterilecek metin anahtarı. */
export const GONDERIM_HATA_ANAHTARLARI: Readonly<Record<string, GonderimAnahtari>> = {
  ag_hatasi: 'teklifIste.hata-ag',
  ayni_talep_yeni_gonderildi: 'teklifIste.hata-tekrar',
  cok_fazla_istek: 'teklifIste.hata-cok-istek',
  iletisim_bilgisi_eksik: 'teklifIste.hata-iletisim',
}
