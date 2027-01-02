import type { Rol } from '@/lib/yetki/roller'

import { kayitGirdisi, rpcYazOrtak, type YazmaRpcIstemcisi, yazabilirMi } from '../yazma-ortak/rpc-yazma'
import type { IslemSonucu } from '../yazma-ortak/yazma-tipleri'

/**
 * Panel › Site › İadeler durum geçişi yazma çekirdeği (STS-115; migration 20261225160000_panel_iade_gecis.sql, ALT-444 D3). DI'lı ve çerezsiz.
 *
 * İZİN VERİLEN GEÇİŞLER (işlev dosyasındaki `v_izin` ile aynı; yalnız İLERİ): requested -> approved | rejected | cancelled; approved -> in_transit | cancelled;
 * in_transit -> received | cancelled. Son durumlar: rejected, refunded, cancelled. `received -> refunded` işlevde YOKTUR: para kararı panelden verilmez, hedef olarak
 * gelirse (ya da bilinmeyen bir hedef gelirse) RPC'ye GİDİLMEZ. Haritanın tamamı veritabanındadır; burada yalnız hangi HEDEFLERİN panelden istenebileceği tutulur.
 * Hata kodları (dosyadan): 42501 yetkisiz, P0002 kayıt yok, P0409 eski (iyimser kilit), P0422 yasak geçiş, 22023 geçersiz girdi.
 * Taşıyıcı, takip numarası ve tutar işlevde YOKTUR: bu yoldan yazılmaz.
 */

export const IADE_ACIK_HEDEFLER = ['approved', 'rejected', 'cancelled', 'in_transit', 'received'] as const
export type IadeHedefi = (typeof IADE_ACIK_HEDEFLER)[number]

export const iadeHedefiMi = (x: unknown): x is IadeHedefi => typeof x === 'string' && (IADE_ACIK_HEDEFLER as readonly string[]).includes(x)

export interface IadeGecisIstegi {
  readonly oturumRolu: Rol | null
  readonly iadeId: unknown
  readonly hedef: unknown
  readonly neden: unknown
  readonly beklenen: unknown
}

export async function iadeGecisiYaz(istemci: YazmaRpcIstemcisi, istek: IadeGecisIstegi): Promise<IslemSonucu> {
  if (!yazabilirMi(istek.oturumRolu)) return { ok: false, hata: { kod: 'yetkisiz' } }
  if (!iadeHedefiMi(istek.hedef)) return { ok: false, hata: { kod: 'dogrulama', alanlar: { hedef: 'gecersiz' } } }
  const girdi = kayitGirdisi({ id: istek.iadeId, neden: istek.neden, beklenen: istek.beklenen })
  if (!girdi.ok) return girdi
  return rpcYazOrtak(istemci, 'iade_gecis', { p_id: girdi.id, p_hedef: istek.hedef, p_neden: girdi.neden, p_beklenen_guncelleme: girdi.beklenen })
}
