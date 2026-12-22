/**
 * Teklif talebi gönderimi site genelinde açık mı (STS-46/STS-48 canlıya çıkana dek KAPALI). Teklif iste sayfası ve
 * kabuktaki teklif paneli aynı bu değere bakar; böylece biri açılırken öbürü kapalı kalıp sessizce başarısız olmaz.
 * Açarken panelin `onGonder`'i (lib/teklif/teklif-kabugu.tsx) gerçek uca bağlanmalıdır: şimdi hiç çağrılmaz.
 */
export const TALEP_GONDERIMI_ACIK = false
