/**
 * Oturum çerezinin SAF okuması (ALT-371 aşama 1; plan: docs/plans/yeni-site-giris-oturum-plani-2026-12-22.md §3).
 * Ağ, istek ya da SDK görmez: `proxy.ts` yenileme kararını bundan verir.
 *
 * Güven sınırı: erişim belirtecinin `exp` alanı imza DENETLENMEDEN okunur. Bu yalnız "yenileme denemeye değer mi" kapısıdır,
 * yetki kararı DEĞİLDİR (yetki `getUser`/`getClaims` ile `oturum.ts`'te). Sahte ya da bozuk çerez en kötü ihtimalle bir
 * yenileme denemesi tetikler; o deneme ayrı oran sınırıyla (`oturum-yenile.ts`) sınırlıdır (plan E1).
 */

/**
 * Proxy'nin yenileme eşiği (sn): erişim belirtecinin kalan ömrü bundan AZSA yenilenir. SDK'nın kendi payı (`EXPIRY_MARGIN_MS`,
 * 90 sn) bundan KÜÇÜK olmak zorundadır: eşik küçük olsaydı SDK Server Component içinde yenilemeyi kendisi başlatır, orada
 * çerez yazılamaz (`sunucu.ts` `setAll` hatayı yutar) ve döndürülen yeni yenileme belirteci kaybolurdu (kullanıcı rastgele
 * çıkış olur). Büyüklüğü `oturum-cerezi.test.ts` SDK'nın sabitine karşı kilitler.
 */
export const YENILEME_ESIGI_SN = 120

/** SDK'nın kendi yenileme payı (sn): `@supabase/auth-js` `EXPIRY_MARGIN_MS` (3 tik × 30 sn). Test gerçek sabitle eşitliği ölçer. */
export const SDK_YENILEME_PAYI_SN = 90

/** Çerez parçası üst sınırı: `anahtar.0`, `anahtar.1`... (SDK ~3180 bayt böler; oturum birkaç parçadır). Döngüyü sınırlar. */
const PARCA_USTSINIRI = 16

/** Çerez değerinin üst uzunluğu: bundan uzun değer çözülmez (bozuk/kötü niyetli girdi bellek harcatmasın). */
const DEGER_UZUNLUK_USTSINIRI = 64 * 1024

const BASE64_ONEKI = 'base64-'

export interface CerezOgesi {
  readonly name: string
  readonly value: string
}

export interface CerezdekiOturum {
  readonly erisimBelirteci: string
  readonly yenilemeBelirteci: string
  /** Oturum nesnesinin `expires_at` alanı (saniye); alan yoksa `undefined`. */
  readonly sdkBitisSn: number | undefined
  /** `expires_at` VAR ama sonlu sayı değil: SDK'nın ne yapacağı belirsiz, yenilemeye değer sayılır. */
  readonly sdkBitisGecersiz: boolean
}

/**
 * SDK'nın varsayılan depolama anahtarı: `sb-<proje-kodu>-auth-token`; proje kodu Supabase adresinin ilk etiketidir
 * (`@supabase/supabase-js` ile aynı kural). Çerez adını kod sabitlemez, adresten türetir; çözülemezse `null`.
 */
export function oturumCerezAnahtari(supabaseUrl: string | undefined): string | null {
  if (!supabaseUrl) return null
  try {
    const kod = new URL(supabaseUrl).hostname.split('.')[0]
    return kod ? `sb-${kod}-auth-token` : null
  } catch {
    return null
  }
}

/** Oturum çerezi adları: tam anahtar ve `anahtar.N` parçaları (silme ve istekten düşürme için). */
export function oturumCerezAdlari(cerezler: readonly CerezOgesi[], anahtar: string): string[] {
  return cerezler.filter((c) => c.name === anahtar || (c.name.startsWith(`${anahtar}.`) && /^\d+$/.test(c.name.slice(anahtar.length + 1)))).map((c) => c.name)
}

/**
 * Girişten ÖNCE var olan oturum çerezlerinden silinecekler (oturum sabitleme savunması). SDK yalnız DEĞİŞEN parçayı yazar; yazılmayan her
 * çerezi silmek, yeni oturum 3+ parçalıyken değeri değişmeyen ORTA parçayı da silip oturumu bozardı. Yeni oturumun biçimi yazılanlardan
 * okunur: tek çerez yazıldıysa eski `.N` parçalarının hepsi, parçalar yazıldıysa eski tek çerez ve yazılan en büyük numaranın ÖTESİNDEKİ
 * parçalar silinir; numarası içeride kalıp yazılmayan parça yeni oturumun değişmeyen parçasıdır ve KALIR. Hiç oturum çerezi
 * yazılmadıysa (beklenmez) eskilerin hepsi silinir.
 * Bilinen sınır (güvenlik incelemesi): yeni oturumun gerçek parça sayısı bilinmez, yazılan en büyük numara esas alınır; DEĞİŞMEYEN parça en sonda
 * ise (`.2` aynı, yalnız `.0`/`.1` yazıldı) o parça silinir ve oturum yarım kalır. Güvenli yöne kırılır (kullanıcı yeniden girer), olasılığı düşüktür.
 */
export function eskiOturumCerezleri(mevcutAdlar: readonly string[], yazilanAdlar: ReadonlySet<string>, anahtar: string): string[] {
  const numara = (ad: string): number | null => (ad.startsWith(`${anahtar}.`) && /^\d+$/.test(ad.slice(anahtar.length + 1)) ? Number(ad.slice(anahtar.length + 1)) : null)
  const yazilanNumaralar = [...yazilanAdlar].flatMap((ad) => {
    const n = numara(ad)
    return n === null ? [] : [n]
  })
  const tekYazildi = yazilanAdlar.has(anahtar)
  if (!tekYazildi && yazilanNumaralar.length === 0) return mevcutAdlar.filter((ad) => !yazilanAdlar.has(ad))
  const enBuyuk = Math.max(...yazilanNumaralar, -1)
  return mevcutAdlar.filter((ad) => {
    if (yazilanAdlar.has(ad)) return false
    if (ad === anahtar) return true
    const n = numara(ad)
    return n !== null && (tekYazildi || n > enBuyuk)
  })
}

/** `.0`, `.1`... parçalarını sırayla birleştirir; tek parça (parçasız) çerez de okunur. Eksik parça ⇒ `null` (yarım oturum okunmaz). */
function cerezDegeriniTopla(cerezler: readonly CerezOgesi[], anahtar: string): string | null {
  const bul = (ad: string) => cerezler.find((c) => c.name === ad)?.value
  const tek = bul(anahtar)
  if (tek !== undefined) return tek
  let toplam = ''
  for (let i = 0; i < PARCA_USTSINIRI; i++) {
    const parca = bul(`${anahtar}.${i}`)
    if (parca === undefined) return i === 0 ? null : toplam
    toplam += parca
    if (toplam.length > DEGER_UZUNLUK_USTSINIRI) return null
  }
  return toplam
}

function base64urlCoz(metin: string): string | null {
  try {
    const duz = metin.replace(/-/g, '+').replace(/_/g, '/')
    const ikili = atob(duz + '='.repeat((4 - (duz.length % 4)) % 4))
    // UTF-8: belirteçler ASCII'dir ama oturum nesnesi (kullanıcı alanları) olmayabilir.
    return new TextDecoder().decode(Uint8Array.from(ikili, (k) => k.charCodeAt(0)))
  } catch {
    return null
  }
}

function dizeMi(deger: unknown): deger is string {
  return typeof deger === 'string' && deger.length > 0
}

/** Çerezlerden oturumun iki belirtecini okur; yoksa/bozuksa `null` (ağ çağrısı yapılmaz). */
export function cerezdekiOturum(cerezler: readonly CerezOgesi[], anahtar: string): CerezdekiOturum | null {
  const ham = cerezDegeriniTopla(cerezler, anahtar)
  if (ham === null || ham.length > DEGER_UZUNLUK_USTSINIRI) return null
  const metin = ham.startsWith(BASE64_ONEKI) ? base64urlCoz(ham.slice(BASE64_ONEKI.length)) : ham
  if (metin === null) return null
  let nesne: unknown
  try {
    nesne = JSON.parse(metin)
  } catch {
    return null
  }
  if (typeof nesne !== 'object' || nesne === null) return null
  const erisim: unknown = Object.getOwnPropertyDescriptor(nesne, 'access_token')?.value
  const yenileme: unknown = Object.getOwnPropertyDescriptor(nesne, 'refresh_token')?.value
  if (!dizeMi(erisim) || !dizeMi(yenileme)) return null
  // Oturum nesnesinin kendi `expires_at` alanı: SDK yenileme kararını BUNA göre verir (JWT `exp`'e değil). İkisi çelişirse
  // (ör. `exp` ileride, `expires_at` geçmişte) yalnız JWT'ye bakmak sahte çerezin proxy'deki oran sınırını atlayıp SDK'nın
  // yenilemesini Server Component'te sınırsız tetiklemesine yol açardı; bu yüzden ikisinin ERKENİ alınır.
  const bitisHam: unknown = Object.getOwnPropertyDescriptor(nesne, 'expires_at')?.value
  const sdkBitisSn = typeof bitisHam === 'number' && Number.isFinite(bitisHam) ? bitisHam : undefined
  const sdkBitisGecersiz = bitisHam !== undefined && sdkBitisSn === undefined
  return { erisimBelirteci: erisim, yenilemeBelirteci: yenileme, sdkBitisSn, sdkBitisGecersiz }
}

/** JWT `exp` (saniye, epoch); imza DENETLENMEZ (dosya başlığına bak). Okunamazsa `null`. */
export function belirtecBitisSn(erisimBelirteci: string): number | null {
  const parcalar = erisimBelirteci.split('.')
  const yuk = parcalar[1]
  if (parcalar.length !== 3 || yuk === undefined) return null
  const metin = base64urlCoz(yuk)
  if (metin === null) return null
  try {
    const nesne: unknown = JSON.parse(metin)
    if (typeof nesne !== 'object' || nesne === null) return null
    const exp: unknown = Object.getOwnPropertyDescriptor(nesne, 'exp')?.value
    return typeof exp === 'number' && Number.isFinite(exp) ? exp : null
  } catch {
    return null
  }
}

export type YenilemeKarari =
  /** Oturum çerezi yok ya da okunamıyor: hiçbir şey yapılmaz, ağ çağrısı YOK. */
  | { readonly tur: 'yok' }
  /** Belirteç yeterince taze: dokunulmaz. */
  | { readonly tur: 'taze' }
  /** Kalan ömür eşikten az: yenilenir. `sdkYenilerdi` kalan ömür SDK payının içindeyse doğrudur (`getSession` yeter). */
  | { readonly tur: 'yenile'; readonly yenilemeBelirteci: string; readonly kalanSn: number; readonly sdkYenilerdi: boolean }

/**
 * Yenileme kararı. `simdiSn` epoch saniyesi (testte sabit). `exp` okunamıyorsa yenilemeye DEĞER sayılır (bozuk oturum
 * düzeltilmek ya da kesin retle temizlenmek ister); sınırlamayı oran sınırı yapar.
 */
export function yenilemeKarari(cerezler: readonly CerezOgesi[], anahtar: string, simdiSn: number): YenilemeKarari {
  const oturum = cerezdekiOturum(cerezler, anahtar)
  if (oturum === null) return { tur: 'yok' }
  const jwtBitis = belirtecBitisSn(oturum.erisimBelirteci)
  // İkisinin erkeni (üst yorum): SDK `expires_at`'a, biz her ikisine bakarız; okunamayan/geçersiz her değer yenilemeye değer.
  const bitis = jwtBitis === null || oturum.sdkBitisGecersiz ? null : Math.min(jwtBitis, oturum.sdkBitisSn ?? jwtBitis)
  const kalanSn = bitis === null ? 0 : bitis - simdiSn
  if (bitis !== null && kalanSn >= YENILEME_ESIGI_SN) return { tur: 'taze' }
  return { tur: 'yenile', yenilemeBelirteci: oturum.yenilemeBelirteci, kalanSn, sdkYenilerdi: kalanSn <= SDK_YENILEME_PAYI_SN }
}
