/** Alt bilgi/menü "Çerez tercihleri" bağlantısı ile çerez bandı arasındaki tek olay (ikisi de istemcide okur). */
export const CEREZ_AC_OLAYI = 'vh-cerez-ac'

export function cerezBandiniAc(): void {
  window.dispatchEvent(new Event(CEREZ_AC_OLAYI))
}
