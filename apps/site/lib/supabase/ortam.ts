/**
 * Supabase ortam değişkenlerinin doğrulaması (ALT-261 Dalga 0 parça G). Eski sitenin "yoksa placeholder" kalıbı
 * KOPYALANMADI: eksik değişken sessizce sahte adrese gitmez, açık hata verir.
 *
 * Yalnız halka açık anahtar (anon / publishable) kullanılır. Yeni sitede `service_role` yoktur: o anahtar
 * `NEXT_PUBLIC_*` adına yanlışlıkla konursa tarayıcı paketine girer; bu yüzden böyle bir anahtar reddedilir.
 *
 * `process.env.NEXT_PUBLIC_*` okumaları çağıran dosyada DOĞRUDAN yazılır (Next bunları derlemede yalnız bu
 * biçimde satır içine alır); bu işlev ham değeri parametre olarak alır.
 */
export interface SupabaseOrtami {
  readonly url: string
  readonly anahtar: string
}

export interface HamOrtam {
  readonly url: string | undefined
  readonly anahtar: string | undefined
}

const URL_ADI = 'NEXT_PUBLIC_SUPABASE_URL'
const ANAHTAR_ADI = 'NEXT_PUBLIC_SUPABASE_ANON_KEY'
const GIZLI_ANAHTAR_ONEKI = 'sb_secret_'
const GIZLI_ROL = 'service_role'

function bosMu(deger: string | undefined): deger is undefined {
  return deger === undefined || deger.trim() === ''
}

/** Eski biçim anahtar (JWT) ise yük kısmındaki `role` alanı; çözülemezse `null`. */
function jwtRolu(anahtar: string): string | null {
  const parcalar = anahtar.split('.')
  const yuk = parcalar[1]
  if (parcalar.length !== 3 || yuk === undefined) return null
  try {
    const metin = atob(yuk.replace(/-/g, '+').replace(/_/g, '/'))
    const nesne: unknown = JSON.parse(metin)
    const rol = typeof nesne === 'object' && nesne !== null ? Object.getOwnPropertyDescriptor(nesne, 'role')?.value : null
    return typeof rol === 'string' ? rol : null
  } catch {
    return null
  }
}

export function ortamiOku(ham: HamOrtam): SupabaseOrtami {
  if (bosMu(ham.url)) throw new Error(`Supabase ortam değişkeni eksik: ${URL_ADI}`)
  if (bosMu(ham.anahtar)) throw new Error(`Supabase ortam değişkeni eksik: ${ANAHTAR_ADI}`)
  const url = ham.url.trim()
  const anahtar = ham.anahtar.trim()

  try {
    const cozulen = new URL(url)
    if (cozulen.protocol !== 'https:' && cozulen.protocol !== 'http:') throw new Error('protokol')
  } catch {
    throw new Error(`Supabase ortam değişkeni geçersiz (http ya da https adresi bekleniyor): ${URL_ADI}`)
  }

  // Değer hata iletisine YAZILMAZ (günlüklere sızar).
  if (anahtar.startsWith(GIZLI_ANAHTAR_ONEKI) || jwtRolu(anahtar) === GIZLI_ROL) {
    throw new Error(`${ANAHTAR_ADI} gizli (sunucu) anahtar taşıyor; yeni sitede yalnız halka açık anahtar kullanılır`)
  }
  return { url, anahtar }
}
