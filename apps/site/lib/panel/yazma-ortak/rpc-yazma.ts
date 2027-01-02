import { PANEL_ROLLERI, type Rol } from '@/lib/yetki/roller'

import { rpcHatasiniEsle } from './hata-esle'
import { nedenDogrula } from './neden'
import type { YazmaHatasi } from './yazma-tipleri'

/**
 * Panel yazma işlevlerinin ortak çağrı katmanı (STS-115): kupon, sipariş ve iade eylemleri bu parçada buluşur.
 *
 * TİP NOTU: yeni işlevler (`kupon_olustur` vb.) canlı tip dosyasına henüz girmedi (Altyapı'nın sıradaki PR'ı). Bu yüzden eylem, oturumlu istemciyi
 * `yazmaIstemcisi` ile DOĞRULAYARAK dar bir arayüze çevirir (ham `as` yok); tipler gelince bu dosya değişmeden çalışır.
 *
 * SIZINTI KURALI: RPC `message` alanı hiçbir yerde okunmaz ve kopyalanmaz; sonuçta yalnız hata KODU vardır. Başarıda denetim satırını İŞLEV yazar, burada ayrıca yazılmaz.
 */

export type YazmaRpcAdi =
  | 'kupon_olustur'
  | 'kupon_durdur'
  | 'kupon_guncelle'
  | 'siparis_hazirlaniyor'
  | 'siparis_teslim_edildi'
  | 'siparis_iptal_odenmemis'
  | 'iade_gecis'

export interface YazmaRpcIstemcisi {
  rpc(ad: YazmaRpcAdi, bagimsiz: Readonly<Record<string, unknown>>): PromiseLike<{ data: unknown; error: { code?: string | null; message?: string | null } | null }>
}

/** Oturumlu istemcinin yazma arayüzünü taşıdığını DOĞRULAR (tip koruyucu, ham `as` yok); `rpc` yöntemi yoksa eylem `kayit-yapilamadi` döner. */
export function yazmaIstemcisiMi(istemci: unknown): istemci is YazmaRpcIstemcisi {
  return typeof istemci === 'object' && istemci !== null && 'rpc' in istemci && typeof istemci.rpc === 'function'
}

/** Yazma yetkisi: yalnız panele giren roller (`PANEL_ROLLERI`, doğrulanmış belirteçten). Başka rol ve `null` RPC'ye HİÇ gitmez. */
export function yazabilirMi(rol: Rol | null): boolean {
  return rol !== null && PANEL_ROLLERI.includes(rol)
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISO_DAMGA = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/
const DAMGA_EN_UZUN = 40

export const uuidMi = (x: unknown): x is string => typeof x === 'string' && UUID.test(x)
export const damgaMi = (x: unknown): x is string => typeof x === 'string' && x.length <= DAMGA_EN_UZUN && ISO_DAMGA.test(x)

export type KayitGirdisi = { ok: true; id: string; neden: string; beklenen: string } | { ok: false; hata: YazmaHatasi }

/** Her yazmanın ortak girdisi: kayıt kimliği, ZORUNLU neden (kırpılmış tek satır) ve ekranın okuduğu `updated_at` HAM metni (iyimser kilit). */
export function kayitGirdisi(istek: { id: unknown; neden: unknown; beklenen: unknown }): KayitGirdisi {
  const neden = nedenDogrula(istek.neden, { zorunlu: true })
  if (!neden.ok) return { ok: false, hata: { kod: 'dogrulama', alanlar: { neden: neden.hata } } }
  if (neden.neden === null) return { ok: false, hata: { kod: 'dogrulama', alanlar: { neden: 'zorunlu' } } }
  if (!uuidMi(istek.id) || !damgaMi(istek.beklenen)) return { ok: false, hata: { kod: 'kayit-yapilamadi' } }
  return { ok: true, id: istek.id, neden: neden.neden, beklenen: istek.beklenen }
}

export type YazmaSonucu<H extends { kod: string }> = { ok: true; guncelleme: string } | { ok: false; hata: H }

/** İşlevin döndürdüğü jsonb'den yeni `updated_at` ham metni; yoksa ya da biçimsizse `null`. */
export function guncellemeOku(veri: unknown): string | null {
  if (typeof veri !== 'object' || veri === null || Array.isArray(veri) || !('updated_at' in veri)) return null
  return damgaMi(veri.updated_at) ? veri.updated_at : null
}

/**
 * Tek RPC çağrısı. İstemci hatası kodla eşlenir (`esle`), fırlatma ve biçimsiz dönüş geçici hata (`ag`) sayılır: yazma işlemede kesinleşmiş olabilir,
 * kullanıcı aynı beklenen damgayla yeniden denerse `eski` görür ve sayfayı yeniler.
 */
export async function rpcYaz<H extends { kod: string }>(
  istemci: YazmaRpcIstemcisi,
  ad: YazmaRpcAdi,
  bagimsiz: Readonly<Record<string, unknown>>,
  esle: (hata: { code?: string | null; message?: string | null } | null) => H,
  ag: H,
): Promise<YazmaSonucu<H>> {
  try {
    const yanit = await istemci.rpc(ad, bagimsiz)
    if (yanit.error) return { ok: false, hata: esle(yanit.error) }
    const guncelleme = guncellemeOku(yanit.data)
    return guncelleme === null ? { ok: false, hata: ag } : { ok: true, guncelleme }
  } catch {
    return { ok: false, hata: ag }
  }
}

/** Ortak hata eşlemesiyle çağrı (sipariş ve iade). */
export function rpcYazOrtak(istemci: YazmaRpcIstemcisi, ad: YazmaRpcAdi, bagimsiz: Readonly<Record<string, unknown>>): Promise<YazmaSonucu<YazmaHatasi>> {
  return rpcYaz<YazmaHatasi>(istemci, ad, bagimsiz, rpcHatasiniEsle, { kod: 'ag' })
}
