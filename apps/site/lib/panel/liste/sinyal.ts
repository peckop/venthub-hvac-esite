/**
 * İptal sinyalini Supabase sorgu zincirine bağlar (URN-439). Sinyal verilmediyse zincire DOKUNMAZ (sinyalsiz çağrılar ve sahte istemciler eskisi gibi çalışır);
 * verildiyse `.abortSignal(sinyal)` eklenir: süre dolunca bekleyen HTTP isteği iptal edilir. Sorgu kurucusu kendini (`this`) döndürdüğü için zincir tipi korunur.
 */
export function sinyalle<B extends { abortSignal(sinyal: AbortSignal): B }>(sorgu: B, sinyal: AbortSignal | undefined): B {
  return sinyal === undefined ? sorgu : sorgu.abortSignal(sinyal)
}
