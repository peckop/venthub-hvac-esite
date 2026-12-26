import { GENEL_SERI_SIRASI, MEKAN_SERI_SIRASI, siraNo } from '@/lib/katalog/prototip-sira'

/**
 * URN-417: tür sayfası, arama ve marka sayfasının TEK sıra kuralı (prototip `KT.modeller`, katalog.js:372 ve seri listeleri). Eşitlik hiçbir yerde SKU ya da okuma
 * sırasıyla bozulmaz: önce prototipin mekân (`dal.<tür>.aile`) seri sırası (`MEKAN_SERI_SIRASI`, seri kodu ile), listede olmayan seri sonda ve ilk görüldüğü sırada,
 * sonra girdinin kendi sırası (seri tablosu satır sırası; kararlı sıralama).
 */

export interface TurSiraOgesi {
  /** Serinin kimliği (aynı seriye ait modeller aynı anahtarı taşır). */
  seri: string
  /** Serinin kararlı kodu (`katalog_aile.kod`); bilinmiyorsa `undefined` (seri listede olmayan sayılır). */
  kod: string | undefined
  /** Değeri (debi/ses) dolu olan sütun sayısı. */
  dolu: number
}

/**
 * Tür bloğunun model sırası: önce değeri tam olanlar (dolu sayısı çoktan aza), eşitlikte serinin mekân sırası, sonra girdi sırası. Girdi sırası serinin kendi
 * model sırasıdır (çağıran seri içi sırayı önceden verir); SKU ile sıralama YOK.
 */
export function turModelleriniSirala<T>(modeller: readonly T[], oku: (m: T) => TurSiraOgesi): T[] {
  const ilkGorulme = new Map<string, number>()
  const kayitlar = modeller.map((m, i) => {
    const o = oku(m)
    if (!ilkGorulme.has(o.seri)) ilkGorulme.set(o.seri, ilkGorulme.size)
    return { m, i, dolu: o.dolu, yer: siraNo(MEKAN_SERI_SIRASI, o.kod ?? ''), gorulme: ilkGorulme.get(o.seri) ?? 0 }
  })
  return kayitlar.sort((a, b) => b.dolu - a.dolu || a.yer - b.yer || a.gorulme - b.gorulme || a.i - b.i).map((x) => x.m)
}

/**
 * Seri listesi sırası: model sayısı çoktan aza; eşitlikte serinin prototip sırası, sonra girdi sırası. Sıra tablosu çağıranın seçimidir: marka sayfası prototipte
 * `Object.keys(kt.aile)` yani GENEL sırayı kullanır (Marka.dc.html:54-61); tür sayfası ve arama MEKAN sırasını (varsayılan).
 */
export function serileriSirala<T>(
  seriler: readonly T[],
  oku: (s: T) => { kod: string | undefined; modelSayisi: number },
  sira: ReadonlyMap<string, number> = MEKAN_SERI_SIRASI,
): T[] {
  return seriler
    .map((s, i) => ({ s, i, ...oku(s) }))
    .map((x) => ({ ...x, yer: siraNo(sira, x.kod ?? '') }))
    .sort((a, b) => b.modelSayisi - a.modelSayisi || a.yer - b.yer || a.i - b.i)
    .map((x) => x.s)
}

/** Marka sayfasının seri sırası: `serileriSirala` + GENEL sıra (prototip marka sayfası). */
export const markaSerileriniSirala = <T>(seriler: readonly T[], oku: (s: T) => { kod: string | undefined; modelSayisi: number }): T[] =>
  serileriSirala(seriler, oku, GENEL_SERI_SIRASI)
