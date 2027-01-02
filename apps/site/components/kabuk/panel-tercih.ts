/**
 * Panel kabuğunun tarayıcıda saklanan iki kullanıcı tercihi (TSR-268). Anahtar adları prototipinkiyle aynıdır
 * (`templates/_kart/moduller.js`: `vh-uygulama` 73. satır, `vh-tablo-yogun` 85. satır). Depo erişilemez ya da bozuksa varsayılana düşülür,
 * hiçbir hata dışarı çıkmaz. Yalnız kod saklanır (`erp` | `magaza`, `sik` | `ferah`), kişisel veri yok.
 */

export type UygulamaKimligi = 'erp' | 'magaza'
export type TabloYogunlugu = 'sik' | 'ferah'

export const UYGULAMA_ANAHTARI = 'vh-uygulama'
export const TABLO_YOGUNLUK_ANAHTARI = 'vh-tablo-yogun'

/** Aynı sekmedeki değişiklikleri abonelere duyurur (`storage` olayı yalnız öteki sekmelerde gelir). */
const TERCIH_OLAYI = 'vh-panel-tercih'

type Depo = Pick<Storage, 'getItem' | 'setItem'>

function depo(): Depo | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function uygulamaTercihiOku(d: Depo | null = depo()): UygulamaKimligi | undefined {
  try {
    const v = d?.getItem(UYGULAMA_ANAHTARI)
    return v === 'erp' || v === 'magaza' ? v : undefined
  } catch {
    return undefined
  }
}

export function tabloYogunluguOku(d: Depo | null = depo()): TabloYogunlugu {
  try {
    return d?.getItem(TABLO_YOGUNLUK_ANAHTARI) === 'ferah' ? 'ferah' : 'sik'
  } catch {
    return 'sik'
  }
}

function yaz(anahtar: string, deger: string, d: Depo | null): void {
  try {
    d?.setItem(anahtar, deger)
  } catch {
    // Depolama kapalı ya da dolu: seçim yalnız bu oturumda geçerli kalır.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(TERCIH_OLAYI))
}

export function uygulamaTercihiYaz(uyg: UygulamaKimligi, d: Depo | null = depo()): void {
  yaz(UYGULAMA_ANAHTARI, uyg, d)
}

export function tabloYogunluguYaz(kip: TabloYogunlugu, d: Depo | null = depo()): void {
  yaz(TABLO_YOGUNLUK_ANAHTARI, kip, d)
}

/**
 * Tablo yoğunluğunu `<html data-tablo>` üstüne yazar: `tokens/panel.css` `html[data-tablo="ferah"]` satır yüksekliği jetonlarını
 * (`--tablo-satir-sik` 40, `--tablo-satir` 44) yalnız panel kökünde (`[data-olcu="panel"]`) değiştirir. `sik` varsayılandır: öznitelik kalkar.
 */
export function tabloYogunluguUygula(kip: TabloYogunlugu, kok: HTMLElement = document.documentElement): void {
  if (kip === 'ferah') kok.dataset.tablo = 'ferah'
  else delete kok.dataset.tablo
}

/** `useSyncExternalStore` aboneliği: aynı sekmede kendi olayı, öteki sekmelerde `storage`. */
export function tercihAbone(bildir: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(TERCIH_OLAYI, bildir)
  window.addEventListener('storage', bildir)
  return () => {
    window.removeEventListener(TERCIH_OLAYI, bildir)
    window.removeEventListener('storage', bildir)
  }
}
