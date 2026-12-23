import { DILLER } from './dil'

/**
 * Bilinmeyen katalog adresi (ALT-375): proxy, rota tablosunda olmayan `/<dil>/<bölüm>/<ad>` adresini tanır (`dil-oneki` kararı `tabloda-yok`)
 * ve isteği bu işaret başlığıyla geçirir; `next.config` `rewrites().beforeFiles` kuralı onu, önbelleğe girmeyen yakalayıcı rotaya
 * (`[...yakala]`, her zaman 404) yazar. Böylece ziyaretçi tasarımlı "sayfa bulunamadı" ekranını görür, 404 yanıtı ISR önbelleğine kayıt olarak
 * girmez. Proxy'nin kendi `NextResponse.rewrite`'ı kullanılmaz (sunucu adresiyle uyuşmazlıkta dış yazım sayılıp 404 verir, bkz. telefon varyantı).
 * Proxy her istekte işareti önce siler; istemcinin gönderdiği değer ulaşmaz.
 * Bu dosya `next.config`'ten yüklenir: `@/` takma adı kullanmaz.
 */
export const BILINMEYEN_ISARET_BASLIGI = 'x-vh-bilinmeyen'

/** Yakalayıcı rotaya giden iç yol (3 parça: `[bolum]/[slug]` ile eşleşmez, `[...yakala]` karşılar). */
export const bilinmeyenHedefi = (dil: string): string => `/${dil}/yok/yok/yok`

export function bilinmeyenAdresKurallari(): { source: string; has: { type: 'header'; key: string; value: string }[]; destination: string }[] {
  // İki biçim: /<dil>/<bölüm>/<ad> ve tek parçalı /<dil>/<ad> (rota tablosunda olmayan kök adı, ör. /tr/rastgele).
  return DILLER.flatMap((dil) =>
    [`/${dil}/:bolum/:slug`, `/${dil}/:ad`].map((source) => ({
      source,
      has: [{ type: 'header' as const, key: BILINMEYEN_ISARET_BASLIGI, value: '1' }],
      destination: bilinmeyenHedefi(dil),
    })),
  )
}
