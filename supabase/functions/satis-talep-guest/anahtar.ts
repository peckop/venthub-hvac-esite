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
type Ayristirilan = { tur: 'v4'; adres: string } | { tur: 'v6'; n: number[] } | null

/** IP metnini ayrıştırır: IPv4-eşlenmiş IPv6 IPv4 sayılır; ayrıştırılamayan `null`. */
function ipAyristir(ham: string): Ayristirilan {
  let ip = ham.trim().toLowerCase()
  if (ip.startsWith('[') && ip.includes(']')) ip = ip.slice(1, ip.indexOf(']'))
  const bolge = ip.indexOf('%')
  if (bolge >= 0) ip = ip.slice(0, bolge)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return ip.split('.').every((p) => Number(p) <= 255) ? { tur: 'v4', adres: ip } : null
  if (!ip.includes(':') || /[^0-9a-f:.]/.test(ip)) return null
  // sondaki noktalı IPv4 kuyruğu iki on altılık gruba çevrilir
  const kuyruk = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (kuyruk) {
    const o = [kuyruk[2], kuyruk[3], kuyruk[4], kuyruk[5]].map(Number)
    if (o.some((x) => x > 255)) return null
    ip = `${kuyruk[1]}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`
  }
  const parcalar = ip.split('::')
  if (parcalar.length > 2) return null
  const bas = parcalar[0] === '' ? [] : parcalar[0].split(':')
  const son = parcalar.length === 2 ? (parcalar[1] === '' ? [] : parcalar[1].split(':')) : []
  let gruplar: string[]
  if (parcalar.length === 2) {
    const eksik = 8 - bas.length - son.length
    if (eksik < 1) return null
    gruplar = [...bas, ...Array<string>(eksik).fill('0'), ...son]
  } else {
    gruplar = bas
  }
  if (gruplar.length !== 8 || gruplar.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null
  const n = gruplar.map((g) => parseInt(g, 16))
  if (n.slice(0, 5).every((x) => x === 0) && n[5] === 0xffff) {
    return { tur: 'v4', adres: `${n[6] >> 8}.${n[6] & 255}.${n[7] >> 8}.${n[7] & 255}` }
  }
  return { tur: 'v6', n }
}

export function ipKovasi(ham: string): string {
  const a = ipAyristir(ham)
  if (a === null) return 'bilinmiyor'
  if (a.tur === 'v4') return a.adres
  return `${a.n.slice(0, 4).map((x) => x.toString(16)).join(':')}::/64`
}

/**
 * KABA kova: yalnız IPv6 için /56 (ilk üç grup + dördüncü grubun üst baytı); IPv4 ve ayrıştırılamayan değer için `null`
 * (kaba kova yok). Bir /56 bloğu 256 ayrı /64 içerir: her /64'ü ayrı kova sayan saldırgan, /64 sınırını bloğun içinde dönerek aşar.
 */
export function ipKabaKovasi56(ham: string): string | null {
  const a = ipAyristir(ham)
  if (a === null || a.tur === 'v4') return null
  return `${a.n.slice(0, 3).map((x) => x.toString(16)).join(':')}:${(a.n[3] & 0xff00).toString(16)}::/56`
}

/** Ham istemci IP'si (cf → x-forwarded-for SON öğe); yoksa boş. `x-real-ip` bilerek OKUNMAZ. */
function hamIstemciIp(basliklar: { get(ad: string): string | null }): string {
  const cf = (basliklar.get('cf-connecting-ip') ?? '').trim()
  if (cf) return cf.slice(0, 64)
  const zincir = (basliklar.get('x-forwarded-for') ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  if (zincir.length > 0) return zincir[zincir.length - 1].slice(0, 64)
  return ''
}

/** İstemci IP kovası; başlık yoksa `bilinmiyor`. `x-real-ip` bilerek OKUNMAZ. */
export function istemciIp(basliklar: { get(ad: string): string | null }): string {
  const ham = hamIstemciIp(basliklar)
  return ham === '' ? 'bilinmiyor' : ipKovasi(ham)
}

/** İstemci IPv6 /56 kaba kovası; IPv4, başlıksız ya da ayrıştırılamayan istekte `null`. */
export function istemciIp56(basliklar: { get(ad: string): string | null }): string | null {
  const ham = hamIstemciIp(basliklar)
  return ham === '' ? null : ipKabaKovasi56(ham)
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
    pazarlamaIzni?: boolean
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
