/**
 * Oturum yenileme testlerinin ortak yardımcıları (ALT-371). Yalnız test dosyaları içe aktarır; ürün koduna girmez.
 * Belirteçler SAHTEDİR (imzasız); gerçek anahtar ya da kullanıcı verisi yok.
 */
import type { CerezOgesi } from '../oturum-cerezi'

export const SUPABASE_URL = 'https://abcdefgh.supabase.co'
export const ANAHTAR = 'sb-abcdefgh-auth-token'
export const ANON_ANAHTAR = 'ci-sahte-anon-anahtar'

/** İmzasız sahte JWT: yalnız `exp` (ve `sub`) taşır. */
export function jwt(exp: number): string {
  const kodla = (n: object) => Buffer.from(JSON.stringify(n)).toString('base64url')
  return `${kodla({ alg: 'none', typ: 'JWT' })}.${kodla({ exp, sub: 'kullanici-1', role: 'authenticated' })}.imza`
}

export interface OturumYapisi {
  readonly exp?: number
  readonly erisim?: string
  readonly yenileme?: string
  readonly parcali?: boolean
  /** Oturum nesnesinin `expires_at` alanı: verilmezse `exp`; 'yok' alanı hiç yazmaz; sayı dışı (dize) geçersiz alanı sınar. */
  readonly sdkExp?: number | string
}

/** SDK'nın yazdığı biçimde (`base64-` + base64url JSON) oturum çerezi/çerezleri. */
export function oturumCerezleri(yapi: OturumYapisi): CerezOgesi[] {
  const erisim = yapi.erisim ?? jwt(yapi.exp ?? 0)
  const oturum = {
    access_token: erisim,
    refresh_token: yapi.yenileme ?? 'yenileme-1',
    ...(yapi.sdkExp === 'yok' ? {} : { expires_at: yapi.sdkExp ?? yapi.exp ?? 0 }),
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: 'kullanici-1', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  }
  const deger = `base64-${Buffer.from(JSON.stringify(oturum)).toString('base64url')}`
  if (!yapi.parcali) return [{ name: ANAHTAR, value: deger }]
  const yarim = Math.ceil(deger.length / 2)
  return [
    { name: `${ANAHTAR}.0`, value: deger.slice(0, yarim) },
    { name: `${ANAHTAR}.1`, value: deger.slice(yarim) },
  ]
}

/** Auth sunucusunun yenileme yanıtı: yeni oturum. */
export function yenilemeYaniti(exp: number, yenileme = 'yenileme-2'): Response {
  return Response.json({
    access_token: jwt(exp),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token: yenileme,
    user: { id: 'kullanici-1', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  })
}

/** Auth sunucusunun hata yanıtı. */
export function hataYaniti(durum: number, kod: string): Response {
  return Response.json({ code: durum, error_code: kod, msg: kod }, { status: durum })
}
