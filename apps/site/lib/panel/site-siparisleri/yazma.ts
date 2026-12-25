import type { Rol } from '@/lib/yetki/roller'

import { kayitGirdisi, rpcYazOrtak, type YazmaRpcAdi, type YazmaRpcIstemcisi, yazabilirMi } from '../yazma-ortak/rpc-yazma'
import type { IslemSonucu } from '../yazma-ortak/yazma-tipleri'

/**
 * Panel › Site siparişleri durum geçişi yazma çekirdeği (STS-115; migration 20261225150000_panel_siparis_yazma.sql, ALT-444 D2). DI'lı ve çerezsiz:
 * ilk parametre dar RPC arayüzü (kural 2), yönetici anahtarı yok.
 *
 * AÇIK GEÇİŞLER (yalnız bu üçü): `processing` (siparis_hazirlaniyor), `delivered` (siparis_teslim_edildi), `cancelled` (siparis_iptal_odenmemis, yalnız ÖDENMEMİŞ sipariş).
 * KAPALI: `confirmed` (elle Ödendi), `shipped` (kargoya verildi), ödenmiş siparişin iptali: bunlar hedef olarak gelirse RPC'ye GİDİLMEZ.
 * Hata kodları (dosyadan): 42501 yetkisiz, P0002 kayıt yok, P0409 eski (iyimser kilit), P0422 geçersiz geçiş/ön koşul, 22023 geçersiz girdi.
 * Başarıda denetim satırını İŞLEV yazar (tabloda tetik yok); burada ayrıca yazılmaz.
 */

export const SIPARIS_ACIK_GECISLER = ['processing', 'delivered', 'cancelled'] as const
export type SiparisHedefi = (typeof SIPARIS_ACIK_GECISLER)[number]

/** Hedef durum → işlev adı. Yalnız açık geçişler. */
const ISLEV: Readonly<Record<SiparisHedefi, YazmaRpcAdi>> = {
  processing: 'siparis_hazirlaniyor',
  delivered: 'siparis_teslim_edildi',
  cancelled: 'siparis_iptal_odenmemis',
}

export const siparisHedefiMi = (x: unknown): x is SiparisHedefi => typeof x === 'string' && Object.hasOwn(ISLEV, x)

export interface SiparisGecisIstegi {
  /** Çağıranın doğrulanmış oturum rolü (belirteçten); okunamadıysa null. */
  readonly oturumRolu: Rol | null
  readonly siparisId: unknown
  readonly hedef: unknown
  readonly neden: unknown
  /** Ekranın okuduğu `updated_at` HAM metni. */
  readonly beklenen: unknown
}

export async function siparisGecisiYaz(istemci: YazmaRpcIstemcisi, istek: SiparisGecisIstegi): Promise<IslemSonucu> {
  if (!yazabilirMi(istek.oturumRolu)) return { ok: false, hata: { kod: 'yetkisiz' } }
  if (!siparisHedefiMi(istek.hedef)) return { ok: false, hata: { kod: 'dogrulama', alanlar: { hedef: 'gecersiz' } } }
  const girdi = kayitGirdisi({ id: istek.siparisId, neden: istek.neden, beklenen: istek.beklenen })
  if (!girdi.ok) return girdi
  return rpcYazOrtak(istemci, ISLEV[istek.hedef], { p_order_id: girdi.id, p_neden: girdi.neden, p_beklenen_guncelleme: girdi.beklenen })
}
