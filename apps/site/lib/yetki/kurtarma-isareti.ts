import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Kurtarma (şifre sıfırlama) işareti (ALT-371 aşama 2b; plan §4 "Şifre yenile"). `/auth/callback` kurtarma değişimini
 * (`redirectType === 'recovery'`) başarıyla bitirince kısa ömürlü, imzalı, kullanıcı kimliğine bağlı bir işaret çerezi yazar;
 * şifre-yenile eylemi bu işareti şart koşar. Sıradan (ya da çalınmış) bir oturumla eski şifre sorulmadan şifre değiştirilemez.
 *
 * Biçim: `v1.<kimlik>.<bitisSn>.<nonce>.<imza>`; imza HMAC-SHA256 (alan ayrımı öneki + ilk dört parça), karşılaştırma sabit zamanlı.
 * İmza anahtarı ortam değişkeni `AUTH_ISARET_ANAHTARI` (YALNIZ sunucu; `NEXT_PUBLIC_*` değil). FAIL-CLOSED: anahtar yoksa ya da
 * en az 32 bayt değilse işaret ÜRETİLMEZ ve hiçbir işaret geçerli sayılmaz (şifre-yenile ucu kapalı kalır). Anahtarın değeri hiçbir
 * yere yazılmaz (günlük, hata iletisi, dönüş değeri).
 *
 * Tek kullanımlık: başarılı şifre değişiminde `isaretiTuket` nonce'u işler; aynı işaret bir daha geçerli sayılmaz. Bu kayıt BELLEK
 * İÇİDİR (süreç yeniden başlayınca ve çok örnekte kaybolur; bilinen sınır): asıl sınır ömürdür (10 dk), çerezin tarayıcıdan da silinmesi
 * ve eylemin ayrıca kurtarma oturumunun kullanıcı kimliğini işaretteki kimlikle eşlemesidir. Bu modül çerez, istek ya da SDK görmez.
 */

export const KURTARMA_CEREZ_ADI = 'vh-kurtarma'
/** İşaretin ömrü (sn): plan "10-15 dk" aralığının altı. */
export const KURTARMA_OMRU_SN = 600
/** İmza anahtarı için alt uzunluk (bayt, UTF-8). */
export const ISARET_ANAHTARI_EN_AZ_BAYT = 32

const SURUM = 'v1'
const ALAN_AYRIMI = 'vh-kurtarma-isareti-v1'
/** Tüketilmiş nonce kaydı üst sınırı; dolunca süresi bitenler atılır, hâlâ doluysa en eskiler. */
const TUKETIM_TAVANI = 10_000
/** Saat sapması payı (sn): işaretteki bitiş, ömür + bu pay'dan ileride olamaz. */
const SAPMA_PAYI_SN = 30

export type IsaretDogrulama =
  | { readonly gecerli: true; readonly kullaniciKimligi: string; readonly nonce: string; readonly bitisSn: number }
  | { readonly gecerli: false; readonly neden: 'anahtar' | 'bicim' | 'imza' | 'sure' | 'kullanilmis' }

/** Ortam değerinden imza anahtarı: yoksa ya da 32 bayttan kısaysa `null` (işaret üretilmez, hiçbir işaret geçerli sayılmaz). */
export function isaretAnahtari(ham: string | undefined): Buffer | null {
  if (typeof ham !== 'string') return null
  const anahtar = Buffer.from(ham, 'utf8')
  return anahtar.length >= ISARET_ANAHTARI_EN_AZ_BAYT ? anahtar : null
}

function imzala(anahtar: Buffer, yuk: string): Buffer {
  return createHmac('sha256', anahtar).update(`${ALAN_AYRIMI}.${yuk}`).digest()
}

export interface IsaretUretimGirdisi {
  readonly kullaniciKimligi: string
  readonly anahtar: Buffer | null
  readonly simdiMs: number
  readonly omurSn?: number
  /** Testte sabit nonce için; üretimde rastgele. */
  readonly nonce?: string
}

/** İşaret üretir; anahtar yoksa ya da kimlik boşsa `null` (fail-closed). */
export function kurtarmaIsaretiUret(girdi: IsaretUretimGirdisi): string | null {
  if (girdi.anahtar === null || girdi.kullaniciKimligi === '') return null
  const bitisSn = Math.floor(girdi.simdiMs / 1000) + (girdi.omurSn ?? KURTARMA_OMRU_SN)
  const kimlik = Buffer.from(girdi.kullaniciKimligi, 'utf8').toString('base64url')
  const nonce = girdi.nonce ?? randomBytes(16).toString('base64url')
  const yuk = `${SURUM}.${kimlik}.${bitisSn}.${nonce}`
  return `${yuk}.${imzala(girdi.anahtar, yuk).toString('base64url')}`
}

const tuketilen = new Map<string, number>()

function tuketimiSupur(simdiSn: number): void {
  for (const [nonce, bitis] of tuketilen) if (bitis <= simdiSn) tuketilen.delete(nonce)
  // Hâlâ doluysa ekleme sırasının başındaki (en eski) girdiler atılır.
  while (tuketilen.size >= TUKETIM_TAVANI) {
    const ilk = tuketilen.keys().next()
    if (ilk.done) break
    tuketilen.delete(ilk.value)
  }
}

/** Başarılı kullanımdan sonra işareti geçersiz kılar (bellek içi; süre bitince kayıt silinir). */
export function isaretiTuket(nonce: string, bitisSn: number, simdiMs: number): void {
  const simdiSn = Math.floor(simdiMs / 1000)
  if (tuketilen.size >= TUKETIM_TAVANI) tuketimiSupur(simdiSn)
  tuketilen.set(nonce, bitisSn)
}

/** Yalnız testler için: tüketim kaydını boşaltır. */
export function isaretTuketiminiSifirla(): void {
  tuketilen.clear()
}

/** İşareti doğrular: biçim, imza (sabit zamanlı), süre ve tüketilmemiş olma. Anahtar yoksa HER işaret geçersizdir. */
export function kurtarmaIsaretiDogrula(deger: string | undefined, anahtar: Buffer | null, simdiMs: number): IsaretDogrulama {
  if (anahtar === null) return { gecerli: false, neden: 'anahtar' }
  if (typeof deger !== 'string' || deger.length === 0 || deger.length > 512) return { gecerli: false, neden: 'bicim' }
  const parcalar = deger.split('.')
  const [surum, kimlikB64, bitisHam, nonce, imzaB64] = parcalar
  if (parcalar.length !== 5 || surum !== SURUM || !kimlikB64 || !bitisHam || !nonce || !imzaB64) return { gecerli: false, neden: 'bicim' }

  // İmza ÖNCE: biçimi doğru ama imzası tutmayan hiçbir alan (süre dahil) kararı etkilemez.
  const beklenen = imzala(anahtar, `${surum}.${kimlikB64}.${bitisHam}.${nonce}`)
  const gelen = Buffer.from(imzaB64, 'base64url')
  if (gelen.length !== beklenen.length || !timingSafeEqual(gelen, beklenen)) return { gecerli: false, neden: 'imza' }
  // KANONİK YAZIM: 32 bayt base64url'de 43 karakterdir ve son karakterin alt 2 biti kullanılmaz; o karakter değişince çözülen bayt aynı kalır ve
  // yukarıdaki karşılaştırma geçer. Çözülen imzayı yeniden yazıp gelen metinle birebir aynı değilse imza sayılmaz (tek geçerli yazım).
  if (gelen.toString('base64url') !== imzaB64) return { gecerli: false, neden: 'imza' }

  if (!/^\d{1,12}$/.test(bitisHam)) return { gecerli: false, neden: 'bicim' }
  const bitisSn = Number(bitisHam)
  const simdiSn = Math.floor(simdiMs / 1000)
  if (bitisSn <= simdiSn || bitisSn > simdiSn + KURTARMA_OMRU_SN + SAPMA_PAYI_SN) return { gecerli: false, neden: 'sure' }
  if (tuketilen.has(nonce)) return { gecerli: false, neden: 'kullanilmis' }

  const kullaniciKimligi = Buffer.from(kimlikB64, 'base64url').toString('utf8')
  if (kullaniciKimligi === '') return { gecerli: false, neden: 'bicim' }
  return { gecerli: true, kullaniciKimligi, nonce, bitisSn }
}
