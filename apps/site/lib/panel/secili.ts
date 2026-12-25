import type { PanelMenuOge, PanelModulKaydi } from '@/components/kabuk'

/** `/<dil>[/m]/panel/…` adresinin `/panel` ve sonrası: dil ve mobil varyant önekinden bağımsız karşılaştırma. Sondaki `/` düşer. */
function panelYolu(adres: string): string {
  const sira = adres.indexOf('/panel')
  const yol = sira < 0 ? adres : adres.slice(sira)
  return yol.length > 1 ? yol.replace(/\/+$/, '') : yol
}

/** `onek` açıkken alt sayfa da (`/panel/urunler/AVE-1` → Ürünler) eşleşir; kök `/panel` (Masa) hiçbir alt sayfayı sahiplenmez. */
function eslesir(href: string, yol: string, onek: boolean): boolean {
  const h = panelYolu(href)
  return h === yol || (onek && h !== '/panel' && h !== '/panel-olcum' && yol.startsWith(`${h}/`))
}

function ogeBul(ogeler: readonly PanelMenuOge[], yol: string, onek: boolean): string | undefined {
  for (const oge of ogeler) {
    if (oge.href !== undefined && eslesir(oge.href, yol, onek)) return oge.id
    const alt = oge.alti === undefined ? undefined : ogeBul(oge.alti, yol, onek)
    if (alt !== undefined) return alt
  }
  return undefined
}

/**
 * Geçerli adresin menü kimliği (`ModuleShell` `secili`): Masa, bir menü sayfası ya da hiçbiri (`undefined`; kabuk ilk modülü açar).
 * Düzen sunucuda adresi bilmez; istemci sarmalayıcı `usePathname` ile bunu çağırır.
 */
export function seciliKimlik(adres: string | null | undefined, moduller: readonly PanelModulKaydi[]): string | undefined {
  if (typeof adres !== 'string') return undefined
  const yol = panelYolu(adres)
  // Önce birebir adres; yoksa alt sayfa (ürün kartı gibi) üst menü satırını seçili gösterir.
  for (const onek of [false, true]) {
    for (const modul of moduller) {
      if (modul.href !== undefined && eslesir(modul.href, yol, onek)) return modul.id
      const bulunan = modul.menu ? ogeBul(modul.menu, yol, onek) : undefined
      if (bulunan !== undefined) return bulunan
    }
  }
  return undefined
}
