import type { Rol } from '@/lib/yetki/roller'

import type { SorumluAday } from './sorumlu-yazma'

/**
 * Yeni teklifte SORUMLU kuralı (STS-169; karar OPS 12-31): yönetici (oturum rolü `super_admin` ya da `admin`) başkasını seçebilir, diğer roller YALNIZ kendini.
 * Rol yalnız doğrulanmış belirteçten gelir (kural 12); istemcinin yolladığı `sorumlu_id` yönetici değilse SUNUCUDA ezilir (ekran seçicisi yalnız görünürlüktür,
 * asıl kural sunucu eyleminde). SAF: ekran (seçenek listesi) ve sunucu eylemi (zorlama) aynı işlevleri kullanır, iki ayrı kural yazılmaz.
 */
export const SORUMLU_YONETICI_ROLLERI: readonly Rol[] = ['super_admin', 'admin']

export const yoneticiMi = (rol: Rol | null): boolean => rol !== null && SORUMLU_YONETICI_ROLLERI.includes(rol)

/** Seçici seçenekleri: yönetici tüm adayları görür; yönetici olmayan YALNIZ kendini (aday listesinde yoksa verilen ad ile). Kimliği olmayan çağıranda boş liste. */
export function sorumluSecenekleri(adaylar: readonly SorumluAday[], yonetici: boolean, benimId: string | null, benimAd: string): readonly SorumluAday[] {
  if (yonetici) return adaylar
  if (benimId === null) return []
  return [adaylar.find((a) => a.id === benimId) ?? { id: benimId, ad: benimAd }]
}

/** Sunucu eylemi: yönetici değilse istekteki `sorumlu_id` çağıranın kendi kimliğiyle DEĞİŞTİRİLİR; yönetici ya da nesne olmayan girdi aynen geçer. */
export function sorumluyuZorla(girdi: unknown, kim: { readonly oturumRolu: Rol | null; readonly benimId: string | null }): unknown {
  if (typeof girdi !== 'object' || girdi === null || Array.isArray(girdi)) return girdi
  if (yoneticiMi(kim.oturumRolu) || kim.benimId === null) return girdi
  return { ...(girdi as Record<string, unknown>), sorumlu_id: kim.benimId }
}
