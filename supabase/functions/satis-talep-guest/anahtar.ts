// SİTEDEN GELEN TALEP — SAYAÇ ANAHTARLARI, IP ve HMAC (STS-46 PR-B). Deno'ya bağlı DEĞİL (Web Crypto: Deno, Node 20, tarayıcı);
// tek içe aktarma `../_shared/istemci_ip.ts` (o da bağımsız); vitest ve kök testlerden doğrudan içe aktarılır.
//
// NİÇİN HMAC: sayaç tablosu (`rate_limits`) kişisel veri deposu değildir ve depo herkese açıktır. Anahtara HAM e-posta, ham telefon
// ya da DÜZ özet (SHA-256) yazılırsa: ham değer sızar; düz özet ise küçük uzaylı değerlerde (telefon, e-posta sözlüğü) tersine
// çevrilir. Sunucu sırrıyla HMAC-SHA256 sırsız çözülemez. Sır `SATIS_TALEP_HMAC_SIRRI` (Edge sırrı); yoksa uç 503 ile reddeder
// (fail-closed), anahtarsız ya da düz özetli sayaca DÜŞMEZ.
//
// IP KAYNAĞI — KISMEN ÖLÇÜLDÜ (24 Aralık 2026; ölçüm kapsamı ve boşlukları `_shared/istemci_ip.ts` başlığında): ayrıştırma, kova ve başlık sırası (cf-connecting-ip → x-forwarded-for SON öğe;
// x-real-ip KULLANILMAZ) artık `_shared/istemci_ip.ts` içindedir (STS-59); bu dosya yalnız ince sarmalayıcı bırakır. Gerekçe ve ölçülmemiş
// varsayım orada. IP başlığı hiç yoksa anahtar 'bilinmiyor' olur: o kovayı İSTEK ALAN HERKES paylaşır (ret yönünde hata; fail-closed bilinçli).

import { BILINMEYEN_KOVA, ipKabaKovasi56 as ortakIpKabaKovasi56, ipKovasi as ortakIpKovasi, istemciIpKova, istemciIpKovaKaba } from '../_shared/istemci_ip.ts'

/** Ortak işlevin 'bilinmeyen' kovası bu uçta 'bilinmiyor' adıyla yazılır (mevcut sayaç anahtarları ve testler değişmez). */
const bilinmiyor = (kova: string): string => (kova === BILINMEYEN_KOVA ? 'bilinmiyor' : kova)

/** IP'yi sayaç kovasına indirger (IPv6 /64, IPv4-eşlenmiş IPv4); ayrıştırılamayan değer `bilinmiyor`. */
export function ipKovasi(ham: string): string {
  return bilinmiyor(ortakIpKovasi(ham))
}

/** KABA kova: yalnız IPv6 için /56; IPv4 ve ayrıştırılamayan değer için `null`. */
export function ipKabaKovasi56(ham: string): string | null {
  return ortakIpKabaKovasi56(ham)
}

/** İstemci IP kovası (cf → x-forwarded-for SON öğe); başlık yoksa `bilinmiyor`. `x-real-ip` bilerek OKUNMAZ. */
export function istemciIp(basliklar: { get(ad: string): string | null }): string {
  return bilinmiyor(istemciIpKova(basliklar))
}

/** İstemci IPv6 /56 kaba kovası; IPv4, başlıksız ya da ayrıştırılamayan istekte `null`. */
export function istemciIp56(basliklar: { get(ad: string): string | null }): string | null {
  return istemciIpKovaKaba(basliklar)
}

/** HMAC-SHA256, onaltılık (64 hane). */
export async function hmacHex(sir: string, girdi: string): Promise<string> {
  const kodla = new TextEncoder()
  const anahtar = await crypto.subtle.importKey('raw', kodla.encode(sir), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const imza = await crypto.subtle.sign('HMAC', anahtar, kodla.encode(girdi))
  return Array.from(new Uint8Array(imza))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * Sayaç anahtarı: `<önek>:<HMAC(sır, önek|değer) ilk 32 hane>`. Önek alan ayrımı (domain separation) yapar: aynı değer iki
 * farklı sayaçta aynı özeti vermez. Değer anahtarda GÖRÜNMEZ.
 */
export async function sayacAnahtari(sir: string, onek: string, deger: string): Promise<string> {
  const ozet = await hmacHex(sir, `${onek}|${deger}`)
  return `${onek}:${ozet.slice(0, 32)}`
}

/** Gövde imzası (10 dakikalık mükerrer koruması): normalleştirilmiş talebin kararlı seri hâli; ham girdiyle ilgisi yoktur. */
export function govdeImzasi(
  tenantId: string,
  v: {
    tur: string
    yol: string | null
    ad: string
    eposta: string | null
    telefonOzu: string | null
    firma: string | null
    rol: string | null
    donusKanallari: readonly string[]
    il: string | null
    sektorler: readonly string[]
    projeDurumu: string | null
    zaman: string | null
    projeAdi: string | null
    ekNot: string | null
    muadil: string | null
    montaj: string | null
    siklik: string | null
    ihtiyac: string | null
    teknik: unknown
    urunler: ReadonlyArray<{ sku: string; adet: number; not: string | null }>
    /** Ticari ileti izni (STS-81): imzaya GİRER; izinsiz gönderilmiş talebin 10 dakika içinde izinli yeniden gönderimi 409 almaz. */
    pazarlamaIzni: boolean
  },
): string {
  const urunler = v.urunler
    .map((u) => `${u.sku}:${u.adet}:${u.not ?? ''}`)
    .sort()
  return JSON.stringify([
    tenantId,
    v.tur,
    v.yol,
    v.ad.toLowerCase(),
    v.eposta === null ? null : v.eposta.toLowerCase(),
    v.telefonOzu,
    v.firma,
    v.rol,
    [...v.donusKanallari].sort(),
    v.il,
    [...v.sektorler].sort(),
    v.projeDurumu,
    v.zaman,
    v.projeAdi,
    v.ekNot,
    v.muadil,
    v.montaj,
    v.siklik,
    v.ihtiyac,
    v.teknik,
    urunler,
    v.pazarlamaIzni === true,
  ])
}
