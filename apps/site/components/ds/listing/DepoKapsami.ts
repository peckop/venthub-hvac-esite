import { createContext } from 'react'

/**
 * Liste tercihlerinin tarayıcı deposu KAPSAMI (ALT-476, TSR-299). Aynı tarayıcıyı kullanan iki kişinin (ya da aynı kişinin iki firmasının) liste ayarı birbirine
 * karışmasın diye depo anahtarlarının sonuna `@<kapsam>` eklenir; kapsam = kullanıcı + kiracı kimliğidir ve YALNIZ sunucunun doğrulanmış oturumundan gelir
 * (liste kalıbı kimliği kendisi çözmez, uydurmaz, istemciden okumaz). Bağlam `ListeSayfasi`'nda kurulur; bağlam yoksa kapsam `null`dur.
 *
 * `null` kapsam kuralı (kimlik bilinmiyorsa gizli şeyi saklama): kayıt kimliği listesi (LK-13 sıra kaydı) hiç yazılmaz; yalnız kimlik taşımayan görünüş tercihleri
 * (tablo/kart, sütun düzeni, ray genişliği, süzgeç kodu) eski anahtarlarıyla kalır. Arama metni hiçbir koşulda depoya yazılmaz (bkz. `aramaParametreleri`).
 */
export const DepoKapsamiBaglam = createContext<string | null>(null)

/** Depo anahtarında kapsamın izin verilen karakterleri; kimlikte olmaması gereken her şey `-` olur (anahtar ayırıcıları `@` ve `:` karışmasın). */
const kapsamTemizle = (k: string): string => k.replace(/[^\p{L}\p{N}_-]+/gu, '-')

/** Kullanıcı ve kiracı kimliğinden kapsam; ikisinden biri boşsa `null` (kimlik eksikken kapsamsız anahtar kurulmaz). */
export function depoKapsami(kimlik: { readonly kullaniciId?: string | null; readonly kiraciId?: string | null }): string | null {
  const kullanici = kimlik.kullaniciId?.trim() ?? ''
  const kiraci = kimlik.kiraciId?.trim() ?? ''
  if (kullanici === '' || kiraci === '') return null
  return `${kapsamTemizle(kiraci)}.${kapsamTemizle(kullanici)}`
}

/** Anahtarı kapsama bağlar; kapsam yoksa anahtar aynen döner. */
export function kapsamliAnahtar(anahtar: string, kapsam: string | null): string {
  return kapsam === null ? anahtar : `${anahtar}@${kapsam}`
}

/**
 * Arama metnini taşıyan adres parametreleri (`lib/panel/liste/adres.ts` `lk-q`): kayıtlı görünüme, depoya ya da başka kalıcı kayda GİRMEZ. Arama kişisel veri
 * içerebilir (ad, e-posta, telefon); adreste yalnız o anki gezinmenin parçasıdır.
 */
export const ARAMA_PARAMETRELERI: readonly string[] = ['lk-q']

/** `?a=1&lk-q=x` biçimindeki sorgudan arama parametrelerini çıkarır; başında `?` varsa korunur, boşalırsa boş dizgi döner. */
export function aramasizSorgu(sorgu: string): string {
  const basta = sorgu.startsWith('?')
  const q = new URLSearchParams(basta ? sorgu.slice(1) : sorgu)
  for (const p of ARAMA_PARAMETRELERI) q.delete(p)
  const s = q.toString()
  return s === '' ? '' : basta ? `?${s}` : s
}
