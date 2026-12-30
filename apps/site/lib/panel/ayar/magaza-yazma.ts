import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { type FirmaYazmaHatasi, jsonCevir, satirOku, satirYaz } from './firma-yazma'

/**
 * Panel › Ayarlar › Mağaza › Site bilgileri: "Yeni seri açarken marka zorunlu" anahtarı yazma katmanı (OPS-988). Servis kalıbı `firma-yazma.ts` ile aynıdır:
 * ilk parametre oturumlu istemci (kural 2), kiracı yalnız oturum belirtecinden gelir (çağıran verir; null ise hiçbir sorgu atılmaz), hata ayrıntısı ve kiracı
 * kimliği sonuca girmez, yazma doğrudan `firma_ayar` tablosuna yapılır (RLS: yalnız `erp_eylem_k('firma_ayar')` yöneticisi; asıl kapı veritabanıdır).
 *
 * KAPSAM: YALNIZ `seri_marka_zorunlu` anahtarı yazılır. `magaza` satırındaki öbür anahtarlar (satış, ödeme, kargo, tanıtım…) okunur ve OLDUĞU GİBİ geri yazılır
 * (TSR-287'ye kadar o alanların kaydı kapalıdır). Anahtar yoksa satır eklenir; veritabanı kısıtı (`firma_ayar_bicim_gecerli`) anahtarı mantıksal ister.
 * İyimser kilit: istemcinin okuduğu `updated_at` ham metni (`beklenen`; satır yoktu → null) bugünküyle aynı değilse `eski` döner, sessiz üzerine yazma yoktur.
 */

export type MagazaYazmaSonucu = { ok: true; guncelleme: string } | { ok: false; hata: FirmaYazmaHatasi }

/** Sunucu eyleminin istemciye verdiği imza (sayfa verir; testte sahtesi verilir). */
export type MagazaKaydetEylemi = (beklenen: string | null, zorunlu: boolean) => Promise<MagazaYazmaSonucu>

const hata = (h: FirmaYazmaHatasi): MagazaYazmaSonucu => ({ ok: false, hata: h })

/** `seri_marka_zorunlu` değerini kaydeder. Değer aynıysa yazma yapılmaz ve mevcut damga döner (satır yoksa ve değer varsayılansa bile satır yazılır: açık kayıt). */
export async function seriMarkaZorunluYaz(supabase: SupabaseClient<Database>, kiraciId: string | null, beklenen: string | null, zorunlu: unknown): Promise<MagazaYazmaSonucu> {
  if (kiraciId === null) return hata({ kod: 'yetkisiz' })
  if (typeof zorunlu !== 'boolean') return hata({ kod: 'dogrulama', alanlar: { seri_marka_zorunlu: 'gecersiz' } })
  if (beklenen !== null && (typeof beklenen !== 'string' || beklenen === '' || beklenen.length > 40)) return hata({ kod: 'kayit-yapilamadi' })

  const okuma = await satirOku(supabase, kiraciId, 'magaza')
  if (okuma.durum === 'hata') return hata(okuma.hata)
  const mevcut = okuma.satir
  if ((mevcut?.damga ?? null) !== beklenen) return hata({ kod: 'eski' })
  if (mevcut !== null && mevcut.deger.seri_marka_zorunlu === zorunlu) return { ok: true, guncelleme: mevcut.damga }

  const yeni = jsonCevir({ ...(mevcut?.deger ?? {}), seri_marka_zorunlu: zorunlu })
  const yazildi = await satirYaz(supabase, kiraciId, 'magaza', yeni as Record<string, unknown>, mevcut)
  return yazildi.ok ? { ok: true, guncelleme: yazildi.damga } : hata(yazildi.hata)
}
