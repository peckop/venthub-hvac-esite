// supabase/functions/_shared/istemci_ip.ts
// İSTEMCİ IP'Sİ — TEK KAYNAK (STS-59). Hız sınırı anahtarı ve ödeme kaydındaki IP bu fonksiyondan gelir.
// Deno'ya bağlı DEĞİL (içe aktarma yok); vitest'ten doğrudan içe aktarılır.
//
// SIRA: `cf-connecting-ip` -> `x-forwarded-for` SON öğe -> 'bilinmeyen'. `x-real-ip` OKUNMAZ.
// Gerekçe (emsal: satis-talep-guest/anahtar.ts): `x-forwarded-for` ilk öğesi ve çoğu zaman `x-real-ip` istemci tarafından
// yazılabilir değerlerdir; sayaç anahtarı onlardan türerse her istekte farklı değer göndermek sınırı etkisiz bırakır.
// Aracı sunucular zinciri SONA ekler, bu yüzden son öğe istemcinin elinde değildir.
//
// VARSAYIM — kenar başlığı canlıda ÖLÇÜLMEDİ: bu sıra, Cloudflare'in yazdığı başlığı önceler; hangi başlığı hangi katmanın
// yazdığı (istemci doğrudan Edge'e mi gidiyor, araya site sunucusu mu giriyor) bu depoda doğrulanmadı. Araya sunucu giriyorsa
// Edge her ziyaretçiyi tek IP görebilir; ölçüm gelene dek bu satır beyandır.
// Başlık hiç yoksa 'bilinmeyen' döner ve o kovayı başlıksız gelen herkes paylaşır.

/** Ham istemci IP'si (en çok 64 karakter); başlık yoksa 'bilinmeyen'. */
export function istemciIp(basliklar: Headers | { get(ad: string): string | null }): string {
  const cf = (basliklar.get('cf-connecting-ip') ?? '').trim()
  if (cf) return cf.slice(0, 64)
  const zincir = (basliklar.get('x-forwarded-for') ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  if (zincir.length > 0) return zincir[zincir.length - 1].slice(0, 64)
  return 'bilinmeyen'
}
