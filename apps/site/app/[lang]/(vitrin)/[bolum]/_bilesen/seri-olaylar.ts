/** Seri sayfası içi kapak → liste iletişimi (SR-29). Sayfa durumu paylaşılmadığı için pencere olayı kullanılır; dinleyen yoksa etkisizdir. */
export const MODELLER_AC_OLAYI = 'vh-seri-modeller-ac'

/** Modeller listesini açtırır ve açılmış yüksekliğe inmek için bir çizim sonra `devam`ı çağırır (prototip `modelGor`: önce setState, sonra kaydır). */
export function modelleriAcVeGit(devam: () => void): void {
  window.dispatchEvent(new Event(MODELLER_AC_OLAYI))
  window.requestAnimationFrame(devam)
}
