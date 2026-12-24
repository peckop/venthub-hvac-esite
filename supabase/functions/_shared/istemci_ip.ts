// supabase/functions/_shared/istemci_ip.ts
// İSTEMCİ IP'Sİ — TEK KAYNAK (STS-59). Hız sınırı sayaç kovası ve ödeme kaydındaki ham IP bu dosyadan gelir.
// Deno'ya bağlı DEĞİL (içe aktarma yok); vitest'ten doğrudan içe aktarılır. `satis-talep-guest/anahtar.ts` bu işlevlerden beslenir.
//
// SIRA: `cf-connecting-ip` -> `x-forwarded-for` SON öğe -> yok. `x-real-ip` OKUNMAZ.
// Gerekçe: `x-forwarded-for` ilk öğesi ve çoğu zaman `x-real-ip` istemci tarafından yazılabilir değerlerdir; sayaç anahtarı
// onlardan türerse her istekte farklı değer göndermek sınırı etkisiz bırakır. Aracı sunucular zinciri SONA ekler, bu yüzden son
// öğe istemcinin elinde değildir.
//
// IP KAYNAĞI — KISMEN ÖLÇÜLDÜ (24 Aralık 2026, Supabase günlüğü, `function_edge_logs`, son 24 saat; yalnız başlığın VAR/YOK ve
// istemciye göre DEĞİŞİP DEĞİŞMEDİĞİ okundu, adres değerleri yazılmadı): 156 istekte `cf-connecting-ip` 156'sında dolu ve `x-real-ip`
// ile eşitti; istemciye göre değişiyordu (tarayıcıdan doğrudan Edge'e giden `admin-update-shipping` çağrılarında 72 farklı değer).
// ÖLÇÜLMEYEN: (a) `iyzico-payment` ve `apply-coupon` o pencerede HİÇ istek almadı, yani bu iki uç için ölçüm yok; (b) araya site
// sunucusu (Coolify) girerek Edge'e ulaşan bir yol ölçülmedi (`satis-talep-guest` 7 istek tek adresten, `quote-request-guest` 2 istek:
// örnek çok küçük, hangi yoldan geldikleri ayırt edilemedi); (c) `x-forwarded-for` günlükte yok, son öğesinin ne olduğu ölçülemedi;
// (d) istemci kendi `cf-connecting-ip` başlığını gönderirse kenarın onu ezip ezmediği ölçülmedi. Sıra, Cloudflare'in yazdığı başlığı önceler.
// Araya sunucu giriyorsa Edge her ziyaretçiyi tek IP görebilir. Başlık yoksa ya da değer IP değilse kova 'bilinmeyen' olur: o kovayı
// başlıksız/bozuk gelen herkes paylaşır (ret yönünde hata; bilinçli). Ödeme ucu gerçek trafik almaya başlayınca (a) yeniden ölçülmelidir.
//
// İKİ İŞLEV: sayaç anahtarı için `istemciIpKova` (IPv6 /64'e indirgenir; tek bir /64 bloğu istemciye verilir ve her istekte ayrı
// adres üretmek sınırı atlatırdı); ödeme sağlayıcısına giden adres için `istemciIpHam` (doğrulanmış, indirgenMEZ; geçersizse '').

/** Ayrıştırılamayan ya da başlıksız istekte kova adı. */
export const BILINMEYEN_KOVA = 'bilinmeyen'

type Ayristirilan = { tur: 'v4'; adres: string } | { tur: 'v6'; n: number[]; temiz: string } | null

/** IP metnini ayrıştırır: IPv4-eşlenmiş IPv6 IPv4 sayılır, `a.b.c.d:port` ve `[v6]:port` portu atılır; ayrıştırılamayan `null`. */
function ipAyristir(ham: string): Ayristirilan {
  let ip = ham.trim().toLowerCase()
  if (ip.startsWith('[') && ip.includes(']')) ip = ip.slice(1, ip.indexOf(']'))
  const bolge = ip.indexOf('%')
  if (bolge >= 0) ip = ip.slice(0, bolge)
  const portlu = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/.exec(ip)
  if (portlu) ip = portlu[1]
  // IPv4 okteti ONDALIK okunur ve normalleşir (`01.2.3.4`, `001.2.3.4` -> `1.2.3.4`); baştaki sıfır sekizlik DEĞİLDİR (`010` = 10).
  // Aksi hâlde aynı adresin farklı yazımları farklı sayaç kovası/kayıt değeri üretirdi.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const o = ip.split('.').map(Number)
    return o.every((x) => x <= 255) ? { tur: 'v4', adres: o.join('.') } : null
  }
  if (!ip.includes(':') || /[^0-9a-f:.]/.test(ip)) return null
  let temiz = ip
  // sondaki noktalı IPv4 kuyruğu iki on altılık gruba çevrilir
  const kuyruk = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (kuyruk) {
    const o = [kuyruk[2], kuyruk[3], kuyruk[4], kuyruk[5]].map(Number)
    if (o.some((x) => x > 255)) return null
    temiz = `${kuyruk[1]}${o.join('.')}`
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
  return { tur: 'v6', n, temiz }
}

/**
 * IP'yi sayaç kovasına indirger. IPv4 aynen; IPv4-eşlenmiş IPv6 (`::ffff:a.b.c.d` ya da `::ffff:c000:0201`) IPv4'e; diğer IPv6
 * /64 önekine (ilk dört grup). Ayrıştırılamayan değer `bilinmeyen`.
 */
export function ipKovasi(ham: string): string {
  const a = ipAyristir(ham)
  if (a === null) return BILINMEYEN_KOVA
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

type Basliklar = Headers | { get(ad: string): string | null }

/** Ham başlık değeri (cf -> x-forwarded-for SON öğe, en çok 64 karakter); yoksa boş. `x-real-ip` bilerek OKUNMAZ. */
function basliktanIp(basliklar: Basliklar): string {
  const cf = (basliklar.get('cf-connecting-ip') ?? '').trim()
  if (cf) return cf.slice(0, 64)
  const zincir = (basliklar.get('x-forwarded-for') ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  if (zincir.length > 0) return zincir[zincir.length - 1].slice(0, 64)
  return ''
}

/** SAYAÇ ANAHTARI için istemci kovası (IPv6 /64, IPv4-eşlenmiş IPv4); başlık yoksa ya da değer IP değilse `bilinmeyen`. */
export function istemciIpKova(basliklar: Basliklar): string {
  const ham = basliktanIp(basliklar)
  return ham === '' ? BILINMEYEN_KOVA : ipKovasi(ham)
}

/** IPv6 /56 kaba kovası; IPv4, başlıksız ya da ayrıştırılamayan istekte `null`. */
export function istemciIpKovaKaba(basliklar: Basliklar): string | null {
  const ham = basliktanIp(basliklar)
  return ham === '' ? null : ipKabaKovasi56(ham)
}

/**
 * DOĞRULANMIŞ HAM adres (İyzico `buyer.ip` ve benzeri): geçerli IPv4/IPv6 ise port ve köşeli parantez atılmış hâli (IPv4-eşlenmiş
 * IPv6 IPv4 olarak); /64'e ÇEVRİLMEZ. Başlık yoksa ya da değer IP değilse boş dize.
 */
export function istemciIpHam(basliklar: Basliklar): string {
  const ham = basliktanIp(basliklar)
  if (ham === '') return ''
  const a = ipAyristir(ham)
  if (a === null) return ''
  return a.tur === 'v4' ? a.adres : a.temiz
}
