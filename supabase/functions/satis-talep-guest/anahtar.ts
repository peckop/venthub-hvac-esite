// SİTEDEN GELEN TALEP — SAYAÇ ANAHTARLARI, IP ve HMAC (STS-46 PR-B). Deno'ya bağlı DEĞİL (Web Crypto: Deno, Node 20, tarayıcı);
// içe aktarma yok, vitest ve kök testlerden doğrudan içe aktarılır.
//
// NİÇİN HMAC: sayaç tablosu (`rate_limits`) kişisel veri deposu değildir ve depo herkese açıktır. Anahtara HAM e-posta, ham telefon
// ya da DÜZ özet (SHA-256) yazılırsa: ham değer sızar; düz özet ise küçük uzaylı değerlerde (telefon, e-posta sözlüğü) tersine
// çevrilir. Sunucu sırrıyla HMAC-SHA256 sırsız çözülemez. Sır `SATIS_TALEP_HMAC_SIRRI` (Edge sırrı); yoksa uç 503 ile reddeder
// (fail-closed), anahtarsız ya da düz özetli sayaca DÜŞMEZ.
//
// IP KAYNAĞI — DOĞRULANMADI (çağrı yolu ölçülecek): sıra `cf-connecting-ip` → `x-forwarded-for` SON öğe; `x-real-ip` KULLANILMAZ.
// Dayanak: `x-forwarded-for` İLK öğesi istemci tarafından yazılabilir (her istekte farklı değer = sınır yok hükmünde); kenar sunucusu
// zinciri SONA ekler. Ama bu varsayım bu depoda ÖLÇÜLMEDİ: istemci doğrudan Edge'e mi gidiyor, site sunucusu (Coolify) üzerinden mi?
// Sunucu üzerinden gidiyorsa Edge her ziyaretçiyi TEK IP görür ve saatte 10 sınırı bütün siteyi kapatır (plan §3, ALT-333 tarifi).
// IP başlığı hiç yoksa anahtar 'bilinmiyor' olur: o kovayı İSTEK ALAN HERKES paylaşır, yani başlıksız gelen bir saldırgan bütün
// başlıksız meşru ziyaretçilerin kotasını tüketebilir (ret yönünde hata; fail-closed bilinçli). Ölçüm gelene dek bu satır beyandır.

/**
 * IP'yi sayaç kovasına indirger. IPv4 aynen; IPv4-eşlenmiş IPv6 (`::ffff:a.b.c.d` ya da `::ffff:c000:0201`) IPv4'e; diğer IPv6
 * /64 önekine (ilk dört grup): tek bir /64 bloğu istemciye verilir ve her istekte ayrı adres üretmek IP sınırını atlatırdı.
 * Ayrıştırılamayan değer `bilinmiyor`.
 */
export function ipKovasi(ham: string): string {
  let ip = ham.trim().toLowerCase()
  if (ip.startsWith('[') && ip.includes(']')) ip = ip.slice(1, ip.indexOf(']'))
  const bolge = ip.indexOf('%')
  if (bolge >= 0) ip = ip.slice(0, bolge)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return ip.split('.').every((p) => Number(p) <= 255) ? ip : 'bilinmiyor'
  if (!ip.includes(':') || /[^0-9a-f:.]/.test(ip)) return 'bilinmiyor'
  // sondaki noktalı IPv4 kuyruğu iki on altılık gruba çevrilir
  const kuyruk = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (kuyruk) {
    const o = [kuyruk[2], kuyruk[3], kuyruk[4], kuyruk[5]].map(Number)
    if (o.some((x) => x > 255)) return 'bilinmiyor'
    ip = `${kuyruk[1]}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`
  }
  const parcalar = ip.split('::')
  if (parcalar.length > 2) return 'bilinmiyor'
  const bas = parcalar[0] === '' ? [] : parcalar[0].split(':')
  const son = parcalar.length === 2 ? (parcalar[1] === '' ? [] : parcalar[1].split(':')) : []
  let gruplar: string[]
  if (parcalar.length === 2) {
    const eksik = 8 - bas.length - son.length
    if (eksik < 1) return 'bilinmiyor'
    gruplar = [...bas, ...Array<string>(eksik).fill('0'), ...son]
  } else {
    gruplar = bas
  }
  if (gruplar.length !== 8 || gruplar.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return 'bilinmiyor'
  const n = gruplar.map((g) => parseInt(g, 16))
  if (n.slice(0, 5).every((x) => x === 0) && n[5] === 0xffff) return `${n[6] >> 8}.${n[6] & 255}.${n[7] >> 8}.${n[7] & 255}`
  return `${n.slice(0, 4).map((x) => x.toString(16)).join(':')}::/64`
}

/** İstemci IP kovası; başlık yoksa `bilinmiyor`. `x-real-ip` bilerek OKUNMAZ. */
export function istemciIp(basliklar: { get(ad: string): string | null }): string {
  const cf = (basliklar.get('cf-connecting-ip') ?? '').trim()
  if (cf) return ipKovasi(cf.slice(0, 64))
  const zincir = (basliklar.get('x-forwarded-for') ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  if (zincir.length > 0) return ipKovasi(zincir[zincir.length - 1].slice(0, 64))
  return 'bilinmiyor'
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
  ])
}
