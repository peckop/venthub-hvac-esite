import type { Dil } from '@/lib/dil'

/**
 * Hakkımızda'da prototipten BİLİNÇLİ fark (URN-208): prototipteki "Temsil ettiğimiz markalar." cümlesi temsilcilik beyanıdır ve
 * kaynağı yoktur; yerine yalnız katalogdan doğrulanabilen cümle yazılır. Temsilcilik belgelenirse sözlük metnine dönülür
 * (`ss.alt-markalar`).
 */
export const MARKALAR_ALT: Readonly<Record<Dil, string>> = {
  tr: 'Katalogdaki markalar.',
  en: 'Brands in our catalog.',
}
