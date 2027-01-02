import { createHmac, timingSafeEqual } from 'node:crypto'

import { HESAP_TURLERI, type HesapSatiri, type HesapTuru } from './hesap-listesi'
import { isaretAnahtari } from './kurtarma-isareti'

/**
 * `vh-hesap`: hesap seçimi ipucu çerezi (ALT-471; şartname §4). YALNIZ yardımcı ipucudur: yetki kararı çerezden VERİLMEZ. Seçili hesabı
 * hatırlar (ör. seçim sayfasında hangi satırın seçili geleceği, Satış'ın üst bandı); çerez yok, bozuk ya da başka kullanıcıya aitse sonuç
 * `null` olur ve sunucu listenin ilk satırını varsayılan alır. Çerez elle değiştirilirse imza tutmaz; imza tutsa bile hiçbir kapı onu
 * okumaz (panel kapısı `panelKarari`, Hesabım oturum ve RLS ile yürür). Oturum çerezine alan EKLENMEZ.
 *
 * Biçim: `v1.<kimlik>.<tur>.<cari>.<bitisSn>.<imza>`; kimlik base64url, cari base64url ya da `-`. İmza HMAC-SHA256 (alan ayrımı öneki +
 * ilk beş parça), sabit zamanlı karşılaştırma. İmza anahtarı kurtarma işaretiyle AYNI ortam değeridir (`isaretAnahtari`, `AUTH_ISARET_ANAHTARI`;
 * yeni sır adı yok); alan ayrımı öneki farklıdır, bu yüzden bir işaret ipucu, ipucu işaret yerine geçemez. Anahtar yoksa ipucu YAZILMAZ
 * (kapalı değil, sessizce ipuçsuz: ipucu yetki taşımadığı için giriş bundan etkilenmez) ve hiçbir çerez geçerli sayılmaz.
 * Bu modül çerez, istek ya da SDK görmez.
 */

export const HESAP_CEREZ_ADI = 'vh-hesap'
/** Ömür (sn): oturum çerezinden uzun yaşamasın diye gün içi bir süre; süresi dolunca sunucu listenin ilk satırını alır. */
export const HESAP_IPUCU_OMRU_SN = 43_200
/** Çerez özellikleri: HttpOnly, Secure, SameSite=Lax, yol `/` (panel ve Hesabım aynı çerezi okur). */
export const HESAP_CEREZ_SECENEKLERI = { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: HESAP_IPUCU_OMRU_SN } as const

const SURUM = 'v1'
const ALAN_AYRIMI = 'vh-hesap-ipucu-v1'
const CARI_DESENI = /^[A-Za-z0-9_-]{1,64}$/

export interface HesapIpucu {
  readonly tur: HesapTuru
  readonly cari: string | null
}

function imzala(anahtar: Buffer, yuk: string): Buffer {
  return createHmac('sha256', anahtar).update(`${ALAN_AYRIMI}.${yuk}`).digest()
}

export interface IpucuUretimGirdisi {
  readonly kimlikId: string
  readonly tur: HesapTuru
  readonly cari: string | null
  readonly anahtar: Buffer | null
  readonly simdiMs: number
  readonly omurSn?: number
}

/** İpucu üretir; anahtar yoksa, kimlik boşsa ya da cari biçimi bozuksa `null` (çerez yazılmaz). */
export function hesapIpucuUret(girdi: IpucuUretimGirdisi): string | null {
  if (girdi.anahtar === null || girdi.kimlikId === '') return null
  if (!HESAP_TURLERI.includes(girdi.tur)) return null
  if (girdi.cari !== null && !CARI_DESENI.test(girdi.cari)) return null
  const bitisSn = Math.floor(girdi.simdiMs / 1000) + (girdi.omurSn ?? HESAP_IPUCU_OMRU_SN)
  const kimlik = Buffer.from(girdi.kimlikId, 'utf8').toString('base64url')
  const cari = girdi.cari === null ? '-' : Buffer.from(girdi.cari, 'utf8').toString('base64url')
  const yuk = `${SURUM}.${kimlik}.${girdi.tur}.${cari}.${bitisSn}`
  return `${yuk}.${imzala(girdi.anahtar, yuk).toString('base64url')}`
}

/**
 * İpucunu doğrular: biçim, imza (sabit zamanlı), süre ve BEKLENEN KULLANICIYA bağlılık. Başka kullanıcının (ya da oturumsuz) ipucu `null` olur:
 * paylaşılan tarayıcıda önceki kullanıcının seçimi sonrakine geçmez. Anahtar yoksa HER ipucu geçersizdir.
 */
export function hesapIpucuDogrula(deger: string | undefined, anahtar: Buffer | null, beklenenKimlikId: string, simdiMs: number): HesapIpucu | null {
  if (anahtar === null || beklenenKimlikId === '') return null
  if (typeof deger !== 'string' || deger.length === 0 || deger.length > 512) return null
  const parcalar = deger.split('.')
  const [surum, kimlikB64, tur, cariB64, bitisHam, imzaB64] = parcalar
  if (parcalar.length !== 6 || surum !== SURUM || !kimlikB64 || !tur || !cariB64 || !bitisHam || !imzaB64) return null

  // İmza ÖNCE: biçimi doğru ama imzası tutmayan hiçbir alan kararı etkilemez.
  const beklenen = imzala(anahtar, `${surum}.${kimlikB64}.${tur}.${cariB64}.${bitisHam}`)
  const gelen = Buffer.from(imzaB64, 'base64url')
  if (gelen.length !== beklenen.length || !timingSafeEqual(gelen, beklenen)) return null
  // Kanonik yazım: son base64url karakterinin kullanılmayan bitleri değişince çözülen bayt aynı kalır; tek geçerli yazım kabul edilir.
  if (gelen.toString('base64url') !== imzaB64) return null

  if (!/^\d{1,12}$/.test(bitisHam)) return null
  if (Number(bitisHam) <= Math.floor(simdiMs / 1000)) return null
  const turDegeri = HESAP_TURLERI.find((t) => t === tur)
  if (turDegeri === undefined) return null
  if (Buffer.from(kimlikB64, 'base64url').toString('utf8') !== beklenenKimlikId) return null
  const cari = cariB64 === '-' ? null : Buffer.from(cariB64, 'base64url').toString('utf8')
  if (cari !== null && !CARI_DESENI.test(cari)) return null
  return { tur: turDegeri, cari }
}

/** Çerez deposunun kullandığımız kesiti (`next/headers` `cookies()` bunu karşılar). */
export interface HesapCerezYazici {
  set(ad: string, deger: string, secenek: typeof HESAP_CEREZ_SECENEKLERI): unknown
  delete(ad: string): unknown
}

/**
 * İpucunu çereze yazar; `hesap` null ise siler. Anahtar yoksa (ya da cari biçimi bozuksa) ipucu YAZILMAZ ve varsa eski çerez silinir:
 * ipucu yetki taşımadığı için giriş ve gezinme bundan etkilenmez. Kabuk (eylemler) bu işlevi çağırır; imza ve çerez özellikleri tek yerdedir.
 */
export function hesapIpucuCerezeYaz(
  cerezler: HesapCerezYazici,
  anahtarHam: string | undefined,
  kimlikId: string,
  hesap: HesapSatiri | null,
  simdiMs: number,
): void {
  const deger =
    hesap === null ? null : hesapIpucuUret({ kimlikId, tur: hesap.tur, cari: hesap.cari, anahtar: isaretAnahtari(anahtarHam), simdiMs })
  if (deger === null) cerezler.delete(HESAP_CEREZ_ADI)
  else cerezler.set(HESAP_CEREZ_ADI, deger, HESAP_CEREZ_SECENEKLERI)
}
