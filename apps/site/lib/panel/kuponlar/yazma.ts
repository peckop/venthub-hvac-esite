import type { Rol } from '@/lib/yetki/roller'

import { rpcHatasiniEsle } from '../yazma-ortak/hata-esle'
import { nedenDogrula } from '../yazma-ortak/neden'
import { kayitGirdisi, rpcYaz, type YazmaRpcIstemcisi, yazabilirMi } from '../yazma-ortak/rpc-yazma'
import type { IslemSonucu, YazmaHatasi } from '../yazma-ortak/yazma-tipleri'
import { baslangicDamgasi, bitisDamgasi, type KuponFormu, kuponGuncelleDogrula, kuponOlusturDogrula } from './kupon-girdi'

/**
 * Panel › Site › Kuponlar yazma çekirdeği (STS-115; migration 20261225140000_panel_kupon_yazma.sql, ALT-444 D1). DI'lı ve çerezsiz: ilk parametre dar RPC arayüzü.
 *
 * İŞLEVLER: `kupon_olustur` (adlı çağrı), `kupon_durdur` (silme YOK), `kupon_guncelle` (yalnız valid_from, valid_until, usage_limit, minimum_order_amount; kod, tür, değer DEĞİŞMEZ).
 * Hata kodları (dosyadan): 42501 yetkisiz, P0002 kayıt yok, P0409 eski (iyimser kilit), 22023 geçersiz girdi, 23505 kod zaten var (yalnız oluşturma).
 * `22023` ortak eşlemede "kod hatası"dır; kuponda girdiyi biz de doğruladığımız için kalan 22023 (ör. kullanım sınırı < kullanılan adet) kullanıcının düzeltebileceği
 * bir değerdir ve genel `dogrulama` olarak döner. Başarıda denetim satırını İŞLEV yazar (coupons'ta tetik yok); burada ayrıca yazılmaz.
 */

export type KuponHatasi = YazmaHatasi | { kod: 'kod-var' }
export type KuponSonucu = { ok: true; guncelleme: string } | { ok: false; hata: KuponHatasi }

const AG: YazmaHatasi = { kod: 'ag' }

type RpcHatasi = { code?: string | null; message?: string | null } | null

/** Durdur ve güncelle: ortak eşleme + kalan 22023 (kullanıcının düzeltebileceği değer) genel `dogrulama`. */
function duzenHatasiniEsle(hata: RpcHatasi): YazmaHatasi {
  return hata?.code === '22023' ? { kod: 'dogrulama', alanlar: {} } : rpcHatasiniEsle(hata)
}

/** Oluştur: ayrıca 23505 (kod zaten var) `kod-var`. */
function olusturHatasiniEsle(hata: RpcHatasi): KuponHatasi {
  return hata?.code === '23505' ? { kod: 'kod-var' } : duzenHatasiniEsle(hata)
}

const yok = (hata: KuponHatasi): KuponSonucu => ({ ok: false, hata })
const yokOrtak = (hata: YazmaHatasi): IslemSonucu => ({ ok: false, hata })
const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

export interface KuponOlusturIstegi {
  readonly oturumRolu: Rol | null
  /** Ham form değerleri (istemciden): doğrulama burada yeniden koşar. */
  readonly form: unknown
  readonly neden: unknown
}

export async function kuponOlusturYaz(istemci: YazmaRpcIstemcisi, istek: KuponOlusturIstegi): Promise<KuponSonucu> {
  if (!yazabilirMi(istek.oturumRolu)) return yok({ kod: 'yetkisiz' })
  const neden = nedenDogrula(istek.neden, { zorunlu: true })
  if (!neden.ok || neden.neden === null) return yok({ kod: 'dogrulama', alanlar: { neden: neden.ok ? 'zorunlu' : neden.hata } })
  const f = istek.form
  if (!nesneMi(f)) return yok({ kod: 'dogrulama', alanlar: {} })
  const alan = (a: keyof KuponFormu): string => {
    const v = f[a]
    return typeof v === 'string' ? v : ''
  }
  const dogru = kuponOlusturDogrula({ kod: alan('kod'), tur: alan('tur'), deger: alan('deger'), baslangic: alan('baslangic'), bitis: alan('bitis'), sinir: alan('sinir'), enaz: alan('enaz') })
  if (!dogru.ok) return yok({ kod: 'dogrulama', alanlar: dogru.alanlar })
  const v = dogru.veri
  return rpcYaz<KuponHatasi>(
    istemci,
    'kupon_olustur',
    {
      p_kod: v.kod,
      p_tur: v.tur,
      p_deger: v.deger,
      p_neden: neden.neden,
      p_baslangic: v.baslangic === null ? null : baslangicDamgasi(v.baslangic),
      p_bitis: v.bitis === null ? null : bitisDamgasi(v.bitis),
      p_sinir: v.sinir,
      p_enaz: v.enaz,
    },
    olusturHatasiniEsle,
    AG,
  )
}

export interface KuponDurdurIstegi {
  readonly oturumRolu: Rol | null
  readonly kuponId: unknown
  /** `true` = etkinleştir, `false` = durdur. */
  readonly etkin: unknown
  readonly neden: unknown
  readonly beklenen: unknown
}

export async function kuponDurdurYaz(istemci: YazmaRpcIstemcisi, istek: KuponDurdurIstegi): Promise<IslemSonucu> {
  if (!yazabilirMi(istek.oturumRolu)) return yokOrtak({ kod: 'yetkisiz' })
  if (typeof istek.etkin !== 'boolean') return yokOrtak({ kod: 'dogrulama', alanlar: { etkin: 'gecersiz' } })
  const girdi = kayitGirdisi({ id: istek.kuponId, neden: istek.neden, beklenen: istek.beklenen })
  if (!girdi.ok) return yokOrtak(girdi.hata)
  return rpcYaz<YazmaHatasi>(
    istemci,
    'kupon_durdur',
    { p_id: girdi.id, p_etkin: istek.etkin, p_neden: girdi.neden, p_beklenen_guncelleme: girdi.beklenen },
    duzenHatasiniEsle,
    AG,
  )
}

export interface KuponGuncelleIstegi {
  readonly oturumRolu: Rol | null
  readonly kuponId: unknown
  /** Yalnız DEĞİŞEN alanların ham form değerleri (baslangic, bitis, sinir, enaz). */
  readonly alanlar: unknown
  readonly neden: unknown
  readonly beklenen: unknown
}

export async function kuponGuncelleYaz(istemci: YazmaRpcIstemcisi, istek: KuponGuncelleIstegi): Promise<IslemSonucu> {
  if (!yazabilirMi(istek.oturumRolu)) return yokOrtak({ kod: 'yetkisiz' })
  const girdi = kayitGirdisi({ id: istek.kuponId, neden: istek.neden, beklenen: istek.beklenen })
  if (!girdi.ok) return yokOrtak(girdi.hata)
  if (!nesneMi(istek.alanlar)) return yokOrtak({ kod: 'dogrulama', alanlar: {} })
  const dogru = kuponGuncelleDogrula(istek.alanlar)
  if (!dogru.ok) return yokOrtak({ kod: 'dogrulama', alanlar: dogru.alanlar })
  return rpcYaz<YazmaHatasi>(
    istemci,
    'kupon_guncelle',
    { p_id: girdi.id, p_alanlar: dogru.alanlar, p_neden: girdi.neden, p_beklenen_guncelleme: girdi.beklenen },
    duzenHatasiniEsle,
    AG,
  )
}
