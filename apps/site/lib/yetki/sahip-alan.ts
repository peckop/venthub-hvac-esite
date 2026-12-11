/**
 * Bilinmeyen bir değerden YALNIZ kendi alanını okur (prototip zincirinden gelen değer yok sayılır).
 * Nesne değilse, dizi ise ya da alan nesnenin kendisinde yoksa `undefined`.
 * Kimlik taşıyan her değer dış kaynaktan gelir (belirteç yükü): tip daraltması burada tek yerde yapılır.
 */
export function sahipAlan(nesne: unknown, ad: string): unknown {
  if (typeof nesne !== 'object' || nesne === null || Array.isArray(nesne)) return undefined
  return Object.getOwnPropertyDescriptor(nesne, ad)?.value
}
