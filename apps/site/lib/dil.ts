/**
 * Yeni sitenin dilleri (ALT-261, Dalga 0). Rota öneki ve sözlük seçimi bu listeden üretilir;
 * elle `/tr/` yazmak yasak (CLAUDE.md kural 7). Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.7-2.8.
 */
export const DILLER = ['tr', 'en'] as const

export type Dil = (typeof DILLER)[number]

export const VARSAYILAN_DIL: Dil = 'tr'

export function dilMi(deger: string): deger is Dil {
  return (DILLER as readonly string[]).includes(deger)
}

/**
 * Telefon varyantı (ALT-375). İlk çizimin telefon düzeniyle gelmesi için proxy, telefon isteğini İÇERİDE `tr` yerine `trm`,
 * `en` yerine `enm` dil parçasına yeniden yazar (görünen adres, canonical, hreflang değişmez); sayfa HTML'i iki varyant için ayrı
 * önbelleğe girer (ISR). Varyantlı parça YALNIZ rota parametresinde yaşar: sayfalar `dilParams` ile gerçek dile çevirir,
 * veri okuması, sözlük, adres üretimi hep gerçek dili görür. `/trm` ve `/enm` dışarıdan istenirse proxy 404 verir.
 */
export const MOBIL_VARYANT_EKI = 'm'

export interface DilCozumu {
  readonly dil: Dil
  /** Rota parametresi telefon varyantı mı (sunucunun telefon düzeniyle çizdiği ilk çıktı). */
  readonly mobil: boolean
}

/** `tr`, `en`, `trm`, `enm` → {dil, mobil}; başka her değer `null`. */
export function dilCoz(param: string): DilCozumu | null {
  if (dilMi(param)) return { dil: param, mobil: false }
  if (param.endsWith(MOBIL_VARYANT_EKI)) {
    const dil = param.slice(0, -MOBIL_VARYANT_EKI.length)
    if (dilMi(dil)) return { dil, mobil: true }
  }
  return null
}

/** Dil parçası telefon varyantı (`trm`, `enm`) mi? Dışarıdan istenen varyantı 404'e çeviren kapı bunu kullanır. */
export function mobilVaryantParcasiMi(parca: string): boolean {
  return dilCoz(parca)?.mobil === true
}

/** Gerçek dil + telefon bilgisinden rota parametresi. */
export function varyantParcasi(dil: Dil, mobil: boolean): string {
  return mobil ? `${dil}${MOBIL_VARYANT_EKI}` : dil
}

/**
 * `params` sözünü açar ve `lang`ı GERÇEK dile çevirir (varyantlıysa `mobil: true` ekler); tanınmayan değer olduğu gibi kalır
 * (çağıranın `dilMi` doğrulaması 404 verir). Sayfa ve düzenlerde `await params` yerine kullanılır.
 */
export async function dilParams<T extends { lang: string }>(params: Promise<T>): Promise<T & { mobil: boolean }> {
  const p = await params
  const cozum = dilCoz(p.lang)
  return cozum === null ? { ...p, mobil: false } : { ...p, lang: cozum.dil, mobil: cozum.mobil }
}
