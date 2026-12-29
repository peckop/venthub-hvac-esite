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
  'cz2.baslik',
  'cz2.band',
  't.tercihleri-yonet',
  'cz2.reddet',
  't.tumunu-kabul-et',
  't.secimi-kaydet',
  't.zorunlu',
  'cz2.g-analitik',
  'cz2.g-pazarlama',
  'cz2.aciklama',
  'cz2.g-zorunlu-ac',
  'cz2.g-analitik-ac',
  'cz2.g-pazarlama-ac',
  'cz2.hep-acik',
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

/**
 * İlk boyamadan ÖNCE koşan satır içi betik (ALT-375): geçerli (`kayitCoz` ile aynı koşul) bir kayıt varsa betiğin ana öğesine
 * `data-cerez-kayitli` yazar; `CEREZ_ON_GIZLE_STILI` bandı o durumda gizler. Betik YALNIZ okur ve hiçbir şey yüklemez/yazmaz;
 * ölçüm betiğinin yüklenmesi hâlâ seçime bağlıdır. Depo okunamazsa (gizli kip, engel) sessiz geçer: bant görünür kalır.
 * Sitenin CSP'sinde `script-src` yoktur (yalnız `frame-ancestors`, `lib/rota/*-basliklari.ts`); başlık gevşetilmedi.
 */
export const CEREZ_ON_GIZLE_BETIGI = `try{var h=localStorage.getItem(${JSON.stringify(CEREZ_DEPO_ANAHTARI)});if(h){var v=JSON.parse(h);if(v&&typeof v==="object"&&v.surum===${CEREZ_SURUMU}&&typeof v.analitik==="boolean"&&typeof v.pazarlama==="boolean"){document.currentScript.parentElement.setAttribute("data-cerez-kayitli","")}}}catch(e){}`

/** Kayıtlı ziyaretçide bandı ilk boyamadan önce gizler; kullanıcı "Çerez tercihleri" ile açınca (`data-cerez-acik`) görünür. */
export const CEREZ_ON_GIZLE_STILI = '[data-cerez-kayitli] [data-kabuk-cerez]:not([data-cerez-acik]){display:none}'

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
