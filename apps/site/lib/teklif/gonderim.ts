/**
 * Teklif talebi gönderimi site genelinde açık mı (STS-46/STS-48 canlıya çıkana dek KAPALI). Teklif iste sayfası ve
 * kabuktaki teklif paneli aynı bu değere bakar; böylece biri açılırken öbürü kapalı kalıp sessizce başarısız olmaz.
 * Form gönderimi `satis-talep-guest` ucuna bağlıdır (STS-79, lib/teklif/misafir-talep.ts); kapı kapalıyken HİÇ ağ çağrısı yapılmaz
 * (yalnız boolean `true` açar). Açarken panelin `onGonder`'i (lib/teklif/teklif-kabugu.tsx) de gerçek uca bağlanmalıdır: şimdi hiç
 * çağrılmaz. Açmanın öncülleri: uç yayında ve sırları tanımlı (Recep kapısı), STS-48 KVKK kapanışı bitmiş.
 */
export const TALEP_GONDERIMI_ACIK = false

/**
 * Müşteri teklif onay ekranının sunucu uçları açık mı (STS-52, TSR-200): kod gönderme/doğrulama, kabul kaydı, değişiklik isteği,
 * ret ve imzalı dosya yükleme. Bu uçlar yeni sitede YOK (ödeme/KVKK/yetki alanı, ayrı kart ve ayrı güvenlik incelemesi); bayrak
 * kapalıyken ekran düğmeleri "Gönderim henüz açık değil" der ve hiçbir ağ çağrısı yapılmaz. `TALEP_GONDERIMI_ACIK`tan AYRIDIR:
 * talep gönderimi (müşterinin teklif istemesi) ile onay uçları ayrı canlıya çıkar. Açarken `components/teklif-onay/karar-sutunu.tsx`
 * `eylemler` prop'u gerçek uçlara bağlanmalıdır: şimdi hiç verilmez.
 */
export const ONAY_UCLARI_ACIK = false
