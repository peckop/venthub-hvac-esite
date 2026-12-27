import { kapsamliAnahtar } from '@/components/ds/listing/depo-kapsami-saf'
import { saklananOku, saklananYaz, tarayiciDeposu } from '@/lib/panel/liste/tercih'

/**
 * Teklifler sağ ÖNİZLEME paneli tercihi (STS-141, prototip `vh-tk-onizleme`): açık ya da kapalı. Yalnız `'1'` / `'0'` saklanır; kişisel veri, kayıt kimliği ve arama
 * metni DEĞİL. Anahtar kullanıcı+kiracı kapsamına bağlanır (`kapsamliAnahtar`; kapsam sayfanın `depoKapsami` değeridir, yoksa anahtar kapsamsız kalır, ALT-476).
 * Depo kapalıysa ya da bozuk değer varsa tercih "yok" (`null`) sayılır ve genişlik kuralı (`VARSAYILAN_ACIK_GENISLIK`) belirler.
 */
export const ONIZLEME_ANAHTARI = 'vh-tk-onizleme'

/** Önizleme paneli için liste iç genişliği en az (prototip: süzgeç sütunu 172 + panel 260 + aralık 16 + tablo en az 560 = 1008). Altında panel çizilmez, satır çekmece açar. */
export const ONIZLEME_EN_AZ_GENISLIK = 1008
/** Kayıtlı tercih yokken önizleme bu genişlikte ve üstünde kendiliğinden açıktır (prototip `icW >= 1296`). */
export const VARSAYILAN_ACIK_GENISLIK = 1296

const OLAY = 'vh-tk-onizleme'
const GECERLI = ['0', '1'] as const

/** Kayıtlı tercih: `true` açık, `false` kapalı, `null` kayıt yok (ya da okunamadı). */
export function onizlemeTercihiOku(kapsam: string | null): boolean | null {
  const v = saklananOku(tarayiciDeposu('local'), kapsamliAnahtar(ONIZLEME_ANAHTARI, kapsam), GECERLI)
  return v === null ? null : v === '1'
}

export function onizlemeTercihiYaz(kapsam: string | null, acik: boolean): void {
  saklananYaz(tarayiciDeposu('local'), kapsamliAnahtar(ONIZLEME_ANAHTARI, kapsam), acik ? '1' : '0')
  try {
    window.dispatchEvent(new Event(OLAY))
  } catch {
    // Olay gönderilemiyorsa (pencere yok) tercih yalnız bir sonraki okumada görünür.
  }
}

/** `useSyncExternalStore` aboneliği: aynı sekmedeki yazım (özel olay) ve başka sekmedeki yazım (`storage`). */
export function onizlemeTercihiAbone(f: () => void): () => void {
  window.addEventListener(OLAY, f)
  window.addEventListener('storage', f)
  return () => {
    window.removeEventListener(OLAY, f)
    window.removeEventListener('storage', f)
  }
}

/** Düğmenin basılı hâli: kayıtlı tercih, yoksa genişlik varsayılanı (yer yokken de basılı olabilir; o zaman satır çekmece açar). */
export function onizlemeTercihiEtkin(genislik: number, tercih: boolean | null): boolean {
  return tercih ?? genislik >= VARSAYILAN_ACIK_GENISLIK
}

/** Panelin çizilip çizilmeyeceği: yeterli genişlik VE tercih açık. */
export function onizlemeAcikMi(genislik: number, tercih: boolean | null): boolean {
  return genislik >= ONIZLEME_EN_AZ_GENISLIK && onizlemeTercihiEtkin(genislik, tercih)
}
