import { rpcHatasiniEsle } from '../yazma-ortak/hata-esle'

/**
 * "Yeni teklif" ekranındaki "+ yeni cari" yazma çekirdeği (STS-169 ikinci tur; #4171). Yazma YALNIZ canlı işlevledir:
 * `cari_yetkili_ile_olustur(p_cari jsonb, p_yetkili jsonb) returns jsonb {cari_id, kod, yetkili_id}` (yalnız authenticated; kapı işlevin içinde:
 * `erp_yetki_k('cari','ekle')`, kiracı canlı profilden; cari ve isteğe bağlı birincil yetkili TEK işlemde). Doğrudan INSERT YOKTUR.
 * Bu çekirdek girdiyi işlevle AYNI sınırlarda doğrular (geçersiz girdi RPC'ye gitmez) ve yanıtı sabit koda çevirir. DI'lı ve çerezsiz (kural 2).
 *
 * TİP NOTU: işlev canlı tip dosyasına henüz girmedi (ALTYAPI tazelemesi). Bu yüzden eylem oturumlu istemciyi `cariIstemcisiMi` ile DOĞRULAYARAK dar arayüze çevirir (ham `as` yok).
 * SIZINTI KURALI: RPC `message` okunmaz; istemciye yalnız kod gider. 42501 → `yetkisiz`, 22023 → `dogrulama`, ağ → `ag`, başka → `kayit-yapilamadi`.
 */

export const CARI_SINIRLARI = { unvanEnCok: 200, vergiDairesiEnCok: 200, epostaEnCok: 254, telEnCok: 40, telEnAzRakam: 10 } as const
export const CARI_PARALARI = ['TRY', 'USD', 'EUR'] as const
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EPOSTA = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const TEL = /^[0-9\s()+-]+$/
const KONTROL = /[\u0000-\u001f\u007f]/

export type CariHataKodu = 'yetkisiz' | 'dogrulama' | 'ag' | 'kayit-yapilamadi'
export type CariSonucu = { readonly ok: true; readonly cariId: string; readonly kod: string; readonly yetkiliId: string | null } | { readonly ok: false; readonly kod: CariHataKodu }

export interface CariIstemcisi {
  rpc(ad: 'cari_yetkili_ile_olustur', bagimsiz: { p_cari: Record<string, string>; p_yetkili: Record<string, string> | null }): PromiseLike<{ data: unknown; error: { code?: string | null; message?: string | null } | null }>
}

/** Oturumlu istemcinin `rpc` taşıdığını DOĞRULAR (tip koruyucu, ham `as` yok). */
export function cariIstemcisiMi(istemci: unknown): istemci is CariIstemcisi {
  return typeof istemci === 'object' && istemci !== null && 'rpc' in istemci && typeof istemci.rpc === 'function'
}

const uuidMi = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

/** İsteğe bağlı metin: yok/boş → atlanır (null); metin değilse ya da sınır dışıysa `false`. */
function istegeBagli(v: unknown, enCok: number): string | null | false {
  if (v === undefined || v === null) return null
  if (typeof v !== 'string') return false
  const t = v.trim()
  if (t === '') return null
  return t.length > enCok || KONTROL.test(t) ? false : t
}

type Hazir = { p_cari: Record<string, string>; p_yetkili: Record<string, string> | null }

/** İşlevle AYNI sınırlar: ünvan 1..200 (zorunlu), vergi no 10/11 rakam, e-postalar biçimli ≤254, para üç değerden biri, tür tuzel/sahis, yetkili için ad/tel/e-postadan en az biri. */
export function cariGirdisiniDogrula(girdi: unknown): Hazir | null {
  if (typeof girdi !== 'object' || girdi === null) return null
  const g = girdi as Record<string, unknown>
  const unvan = istegeBagli(g.unvan, CARI_SINIRLARI.unvanEnCok)
  if (unvan === null || unvan === false) return null
  const cari: Record<string, string> = { unvan }
  if (g.tur !== undefined && g.tur !== null && g.tur !== '') {
    if (g.tur !== 'tuzel' && g.tur !== 'sahis') return null
    cari.tur = g.tur
  }
  const vd = istegeBagli(g.vergi_dairesi, CARI_SINIRLARI.vergiDairesiEnCok)
  if (vd === false) return null
  if (vd !== null) cari.vergi_dairesi = vd
  const vno = istegeBagli(g.vergi_no, 11)
  if (vno === false || (vno !== null && !/^[0-9]{10,11}$/.test(vno))) return null
  if (vno !== null) cari.vergi_no = vno
  const fe = istegeBagli(g.fatura_eposta, CARI_SINIRLARI.epostaEnCok)
  if (fe === false || (fe !== null && !EPOSTA.test(fe))) return null
  if (fe !== null) cari.fatura_eposta = fe
  if (g.para !== undefined && g.para !== null && g.para !== '') {
    if (typeof g.para !== 'string' || !(CARI_PARALARI as readonly string[]).includes(g.para)) return null
    cari.para = g.para
  }
  let yetkili: Record<string, string> | null = null
  if (g.yetkili !== undefined && g.yetkili !== null) {
    const y = yetkiliAlanlari(g.yetkili)
    if (y.durum === 'gecersiz') return null
    if (y.durum === 'tamam') yetkili = y.alan
  }
  return { p_cari: cari, p_yetkili: yetkili }
}

export type YetkiliAlanlari = { readonly durum: 'gecersiz' } | { readonly durum: 'bos' } | { readonly durum: 'tamam'; readonly alan: Record<string, string> }

/**
 * Yetkili alanlarının TEK doğrulayıcısı (cari + ilk yetkili ve mevcut cariye yetkili ekleme AYNI kuralı kullanır): ad, unvan, tel, e-posta; hepsi isteğe bağlı ama
 * ad/tel/e-postadan en az biri dolu olmalı. Hepsi boşsa `bos` (cari formunda "yetkili yok" demektir, yetkili ekleme formunda geçersizdir). Yalnız unvan yetmez: `gecersiz`.
 */
export function yetkiliAlanlari(girdi: unknown): YetkiliAlanlari {
  if (typeof girdi !== 'object' || girdi === null) return { durum: 'gecersiz' }
  const y = girdi as Record<string, unknown>
  const ad = istegeBagli(y.ad, CARI_SINIRLARI.unvanEnCok)
  const unvan = istegeBagli(y.unvan, CARI_SINIRLARI.unvanEnCok)
  const tel = istegeBagli(y.tel, CARI_SINIRLARI.telEnCok)
  const eposta = istegeBagli(y.eposta, CARI_SINIRLARI.epostaEnCok)
  if (ad === false || unvan === false || tel === false || eposta === false) return { durum: 'gecersiz' }
  if (tel !== null && (!TEL.test(tel) || tel.replace(/\D/g, '').length < CARI_SINIRLARI.telEnAzRakam)) return { durum: 'gecersiz' }
  if (eposta !== null && !EPOSTA.test(eposta)) return { durum: 'gecersiz' }
  if (ad === null && tel === null && eposta === null) return unvan === null ? { durum: 'bos' } : { durum: 'gecersiz' }
  const alan: Record<string, string> = {}
  if (ad !== null) alan.ad = ad
  if (unvan !== null) alan.unvan = unvan
  if (tel !== null) alan.tel = tel
  if (eposta !== null) alan.eposta = eposta
  return { durum: 'tamam', alan }
}

export function cariHatasiniEsle(hata: { code?: string | null; message?: string | null } | null): CariHataKodu {
  if (hata?.code === '42501') return 'yetkisiz'
  if (hata?.code === '22023') return 'dogrulama'
  return rpcHatasiniEsle(hata).kod === 'ag' ? 'ag' : 'kayit-yapilamadi'
}

/** Cari (+ isteğe bağlı birincil yetkili) açar. Geçersiz girdi RPC'ye GİTMEZ (`dogrulama`); dönüş sabit şekil. */
export async function cariOlustur(supabase: CariIstemcisi, girdi: unknown): Promise<CariSonucu> {
  const d = cariGirdisiniDogrula(girdi)
  if (d === null) return { ok: false, kod: 'dogrulama' }
  try {
    const yanit = await supabase.rpc('cari_yetkili_ile_olustur', d)
    if (yanit.error) return { ok: false, kod: cariHatasiniEsle(yanit.error) }
    const v = yanit.data
    // Biçimsiz BAŞARI yanıtı: yazma kesinleşmiş olabilir; "kaydedilemedi" denmez, "doğrulanamadı, listeyi kontrol edin" (ag) anlamı döner.
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return { ok: false, kod: 'ag' }
    const cariId = 'cari_id' in v ? v.cari_id : undefined
    const kod = 'kod' in v ? v.kod : undefined
    const yetkiliId = 'yetkili_id' in v ? v.yetkili_id : null
    if (!uuidMi(cariId) || typeof kod !== 'string') return { ok: false, kod: 'ag' }
    return { ok: true, cariId, kod, yetkiliId: uuidMi(yetkiliId) ? yetkiliId : null }
  } catch {
    return { ok: false, kod: 'ag' }
  }
}
