/**
 * Tazeleme modülü girişi (ALT-261 Dalga 0 parça H). Önbellekli okuma yazan taraf yalnız `etiket` kurucularını ve türlerini
 * içe aktarır; imza, olay tüketimi ve eşleme tazeleme ucunun (`app/api/webhook/supabase/route.ts`) iç işidir.
 */
export { ETIKET_ALANLARI, LISTE_TURLERI, etiket, etiketCoz, etiketUret, nextProfili } from './etiket'
export type { EtiketAlani, ListeTuru, TazelemeProfili } from './etiket'
