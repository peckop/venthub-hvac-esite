import type { PanelMenuOge, PanelModulKaydi } from '@/components/kabuk'

/** `/<dil>[/m]/panel/…` adresinin `/panel` ve sonrası: dil ve mobil varyant önekinden bağımsız karşılaştırma. Sondaki `/` düşer. */
function panelYolu(adres: string): string {
  const sira = adres.indexOf('/panel')
  const yol = sira < 0 ? adres : adres.slice(sira)
  return yol.length > 1 ? yol.replace(/\/+$/, '') : yol
}

function ogeBul(ogeler: readonly PanelMenuOge[], yol: string): string | undefined {
  for (const oge of ogeler) {
    if (oge.href !== undefined && panelYolu(oge.href) === yol) return oge.id
    const alt = oge.alti === undefined ? undefined : ogeBul(oge.alti, yol)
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
  for (const modul of moduller) {
    if (modul.href !== undefined && panelYolu(modul.href) === yol) return modul.id
    const bulunan = modul.menu ? ogeBul(modul.menu, yol) : undefined
    if (bulunan !== undefined) return bulunan
  }
  return undefined
}
