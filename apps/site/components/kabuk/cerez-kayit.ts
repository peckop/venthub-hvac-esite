/**
 * Çerez tercihi kaydı (TSR-105 Dalga 1). YALNIZ istemcide (localStorage, sürümlü); sunucuya hiçbir şey yazılmaz, ölçüm ya
 * da pazarlama betiği yüklenmez. Bu modül i18n'e dokunmaz (sozluk-sizma kapısı) ve `'use client'` değildir: sunucu
 * yalnız `CEREZ_ANAHTARLARI` listesini okur.
 */
export const CEREZ_DEPO_ANAHTARI = 'vh-cerez'
/** Grup kümesi ya da anlamı değişirse artır: eski kayıt geçersiz sayılır ve bant yeniden açılır. */
export const CEREZ_SURUMU = 1
export const CEREZ_DEGISTI_OLAYI = 'vh-cerez-degisti'

export interface CerezSecimi {
  analitik: boolean
  pazarlama: boolean
}

/** Bandın ve Tercihler penceresinin okuduğu sözlük anahtarları. */
export const CEREZ_ANAHTARLARI = [
  't.cerez-tercihleri',
  't.cerez-politikasi',
  't.site-calismasi-icin-gerekli-kayitlari-tarayicini',
  't.tercihleri-yonet',
  'bb.reddet',
  'ge.kabul',
  't.secimi-kaydet',
  't.zorunlu',
  'cerez.analitik',
  'cerez.pazarlama',
  'cerez.taslak-aciklama',
  't.kapat',
  't.vazgec',
  // Panel, telefonda kutu işaretlendikten sonra aşağı çekilince kapatma onayı sorar.
  'pnl.kirli',
  'pnl.kirli-kapat',
  'pnl.kirli-kal',
] as const

/** Depodaki metni seçime çevirir; yoksa, bozuksa ya da sürüm farklıysa `null`. */
export function kayitCoz(ham: string | null): CerezSecimi | null {
  if (ham === null) return null
  try {
    const veri: unknown = JSON.parse(ham)
    if (typeof veri !== 'object' || veri === null) return null
    const { surum, analitik, pazarlama } = veri as Record<string, unknown>
    if (surum !== CEREZ_SURUMU || typeof analitik !== 'boolean' || typeof pazarlama !== 'boolean') return null
    return { analitik, pazarlama }
  } catch {
    return null
  }
}

/** Depo erişilemezse (gizli kip, engel) `null`. */
export function hamOku(): string | null {
  try {
    return window.localStorage.getItem(CEREZ_DEPO_ANAHTARI)
  } catch {
    return null
  }
}

/** Yazamazsa sessiz geçer: seçim yalnız bu oturumda geçerli olur, bant çağıranda kapanır. */
export function secimYaz(secim: CerezSecimi): void {
  try {
    window.localStorage.setItem(CEREZ_DEPO_ANAHTARI, JSON.stringify({ surum: CEREZ_SURUMU, ...secim }))
  } catch {
    return
  }
  window.dispatchEvent(new Event(CEREZ_DEGISTI_OLAYI))
}
