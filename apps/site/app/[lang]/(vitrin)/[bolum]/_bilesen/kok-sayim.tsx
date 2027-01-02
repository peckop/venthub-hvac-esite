'use client'

import React from 'react'

/**
 * Ürünler kökü başlık altındaki "N grup · M model" satırı ve marka süzgeci (URN-317, prototip `Urunler.dc.html:53-60`): `#marka=` varken grup ve
 * model sayıları süzülmüş serilerden yeniden hesaplanır, boş kalan grup sayılmaz. Başlık sunucuda çizilir (varsayılan sayım, süzgeçsiz); süzgeç
 * sayımı istemcide ağır veri gelince oluşur. Bu yüzden sayım ortak bir bağlamdadır: `KokBulucu` yazar, `KokAltSatir` okur. Bağlam yoksa
 * (tek başına çizilen bulucu) yazma sessizce atlanır, sunucu satırı kalır. Sayım yokken hep sunucunun yazdığı varsayılan metin görünür.
 */

export interface KokSayimi {
  grup: number
  model: number
}

interface KokSayimBaglami {
  sayim: KokSayimi | null
  koy: (s: KokSayimi | null) => void
}

const KokSayimBaglam = React.createContext<KokSayimBaglami | null>(null)

export function KokSayimSaglayici({ children }: { children: React.ReactNode }) {
  const [sayim, koy] = React.useState<KokSayimi | null>(null)
  const deger = React.useMemo(() => ({ sayim, koy }), [sayim])
  return <KokSayimBaglam.Provider value={deger}>{children}</KokSayimBaglam.Provider>
}

/** Süzgeç sayımını yayar; sayım `null` ise varsayılana döner. Bileşen kalkarken de temizler. */
export function useKokSayimYay(sayim: KokSayimi | null): void {
  const baglam = React.useContext(KokSayimBaglam)
  const koy = baglam?.koy
  const grup = sayim?.grup
  const model = sayim?.model
  React.useEffect(() => {
    if (koy === undefined) return undefined
    koy(grup === undefined || model === undefined ? null : { grup, model })
    return () => koy(null)
  }, [koy, grup, model])
}

function doldur(sablon: string, d: Record<string, string>): string {
  return Object.entries(d).reduce((m, [a, v]) => m.split(`{${a}}`).join(v), sablon)
}

/** Başlık altı satırı: süzgeç sayımı varsa onu, yoksa sunucunun yazdığı varsayılan metni gösterir. */
export function KokAltSatir({ varsayilan, sablon, yerel }: { varsayilan: string; sablon: string; yerel: string }) {
  const sayim = React.useContext(KokSayimBaglam)?.sayim ?? null
  if (sayim === null) return <>{varsayilan}</>
  return <>{doldur(sablon, { g: sayim.grup.toLocaleString(yerel), n: sayim.model.toLocaleString(yerel) })}</>
}
