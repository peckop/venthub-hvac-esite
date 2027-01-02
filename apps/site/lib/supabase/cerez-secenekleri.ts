/**
 * Oturum çerezi bayrakları: sunucu istemcisi (`sunucu.ts`) ve proxy yenilemesi (`lib/yetki/oturum-yenile.ts`) AYNI nesneyi
 * kullanır; biri farklı yazarsa çerez bayrakları sayfadan sayfaya değişir (ALT-371 plan §3.1).
 *
 * `secure`: derlenmiş (canlı ve önizleme) sitede zorunlu; yerel geliştirmede (`next dev`, http) kapalıdır. `sameSite` ve
 * `path` SDK varsayılanıdır (`lax`, `/`). `httpOnly` BİLEREK yok: eski sitenin tarayıcı istemcisi aynı alan adında bu çerezi JS
 * ile okur, alan adı geçişine kadar `httpOnly` onu bozar; geçişten sonra `httpOnly: true` (plan K7). Çerez adı SDK
 * varsayılanıdır, burada `name` verilmez (verilirse SDK depolama anahtarını değiştirir).
 */
export const CEREZ_SECENEKLERI: { readonly secure: boolean } = {
  secure: process.env.NODE_ENV === 'production',
}
