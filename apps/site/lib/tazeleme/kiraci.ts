/**
 * Vitrinin tek kiracısı (plan §2.10: vitrin sabit `DEFAULT_TENANT_ID` ile çizilir, Faz 2 park). `tenant_id` taşımayan
 * `site_settings` olayı (satış kipi anahtarı) bu kiracının vitrinini tazeler; başka hiçbir olay bu sabiti kullanmaz,
 * katalog tabloları kendi `tenant_id` alanını taşır.
 *
 * Değer `src/utils/tenantConstants.ts` `DEFAULT_TENANT_ID` ile aynıdır (ölçüldü 11 Aralık 2026; kod o ağaçtan içe
 * aktaramaz: `apps/site` kök `src`'yi tanımaz). Eşitliği ölçen otomatik kapı YOKTUR: yeni sitenin kiracı sabiti Dalga 1'de
 * tek yerde tanımlanınca bu dosya ona bağlanmalıdır. O güne kadar iki sabit ayrışırsa satış kipi değişimi yanlış kiracının
 * etiketini tazeler ve vitrin sessizce bayatlar.
 */
export const VITRIN_KIRACI_ID = 'd3b07384-d113-495f-a558-8c38634e0000'
