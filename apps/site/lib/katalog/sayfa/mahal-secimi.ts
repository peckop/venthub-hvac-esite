/**
 * Ana sayfa mahal seçiminin adres ve depo sözleşmesi (URN-212 D3). Prototip: `AnaSayfa.dc.html` satır 33 (açılış önceliği), 38 (`mekanAdres`),
 * 53 (`popstate`). TARAYICI tarafıdır (`window`); istemci ucu (`useSyncExternalStore`) bunu abone ve anlık okuma olarak kullanır, sunucu çizimi
 * Genel'dir (sunucu anlığı boş dize). Sayfa statiktir: `searchParams` OKUNMAZ, `?mekan=` yalnız tarayıcıda okunur.
 *
 * Seçim önceliği: adresteki `?mekan=` (paylaşılan bağlantı; boş değer açıkça Genel) > `localStorage['vh-mahal']` (son seçim) > Genel.
 * `?mekan=` ile AÇILIŞ depoyu YAZMAZ (paylaşılan bağlantı ziyaretçinin son seçimini ezmez); tıklama yazar. Tıklama `pushState` yapar (sayfa yeniden
 * yüklenmez, geri tuşu önceki mahale döner), geri tuşunda (`popstate`) depo adresteki mahale eşitlenir. Mahal bir süzgeçtir, ayrı sayfa değil.
 */

/** Son seçimin depo anahtarı (prototipte `vh-mahal`). */
export const MAHAL_ANAHTARI = 'vh-mahal'

/** Aynı sekmedeki seçim değişimini abonelere duyuran olay (`pushState` `popstate` üretmez). */
const DEGISTI_OLAYI = 'vh-mekan-degisti'

/** Adres parametresinin adı: `?mekan=<kod>`. */
const PARAMETRE = 'mekan'

function adresMahali(): string | null {
  return new URLSearchParams(window.location.search).get(PARAMETRE)
}

function depoOku(): string {
  try {
    return window.localStorage.getItem(MAHAL_ANAHTARI) ?? ''
  } catch {
    // Gizli kip ya da erişim engeli: depo yoksa Genel.
    return ''
  }
}

function depoYaz(kod: string): void {
  try {
    window.localStorage.setItem(MAHAL_ANAHTARI, kod)
  } catch {
    // Depo dolu ya da yasak: seçim yine adreste yaşar, yalnız sonraki ziyarete taşınmaz.
  }
}

/**
 * Sekme ve çipin gerçek bağlantısı: `?mekan=<kod>`; Genel için boş sorgu (`?`). Göreli adrestir, bulunulan sayfanın yoluna uygulanır (dil öneki elle
 * yazılmaz). Bağlantı yeni sekmede açılır, kopyalanır ve paylaşılır; `?mekan=` sayfa tarayıcıda yüklenince okunur (yukarıdaki öncelik). JS YOKKEN bağlantı bir
 * şey seçtirmez: sunucu çıktısı her zaman Genel'dir (sayfa statik, `?mekan=` sunucuda okunmaz), tıklama aynı Genel sayfayı getirir.
 */
export function mahalAdresi(kod: string): string {
  return kod === '' ? '?' : `?${new URLSearchParams({ [PARAMETRE]: kod }).toString()}`
}

/** Anlık seçim: `?mekan=` (boş dize dahil) > depo > Genel. Doğrulama yok (bilinen kod denetimi `gecerliMahal`). */
export function mahalOku(): string {
  if (typeof window === 'undefined') return ''
  return adresMahali() ?? depoOku()
}

/** Seçimi adrese iter (`pushState`, aynıysa itmez), depoya yazar ve abonelere haber verir. Boş kod Genel'dir: `?mekan=` kalkar. */
export function mahalSec(kod: string): void {
  if (typeof window === 'undefined') return
  depoYaz(kod)
  if ((adresMahali() ?? '') !== kod) {
    const parametreler = new URLSearchParams(window.location.search)
    if (kod === '') parametreler.delete(PARAMETRE)
    else parametreler.set(PARAMETRE, kod)
    const sorgu = parametreler.toString()
    const adres = window.location.pathname + (sorgu === '' ? '' : `?${sorgu}`) + window.location.hash
    window.history.pushState({ vhMekan: kod }, '', adres)
  }
  window.dispatchEvent(new Event(DEGISTI_OLAYI))
}

/**
 * `useSyncExternalStore` abonesi: geri tuşu (`popstate`; depo adresteki mahale eşitlenir) ve aynı sekmedeki seçim değişimi. Dönen işlev aboneliği bırakır.
 */
export function mahalAbone(bildir: () => void): () => void {
  const geri = () => {
    depoYaz(adresMahali() ?? '')
    bildir()
  }
  window.addEventListener('popstate', geri)
  window.addEventListener(DEGISTI_OLAYI, bildir)
  return () => {
    window.removeEventListener('popstate', geri)
    window.removeEventListener(DEGISTI_OLAYI, bildir)
  }
}

/** Bilinen mahal kodu aynen, bilinmeyen ya da boş kod Genel (boş dize). */
export function gecerliMahal(kod: string, bilinen: ReadonlySet<string>): string {
  return bilinen.has(kod) ? kod : ''
}
