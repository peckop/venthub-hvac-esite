/**
 * Çerez bilgi şeridi ve tercih kaydı (TSR-310, ALT-488). YALNIZ istemcide (localStorage); sunucuya hiçbir şey yazılmaz, ölçüm ya da
 * pazarlama betiği yüklenmez. Bu modül i18n'e dokunmaz (sozluk-sizma kapısı) ve `'use client'` değildir: sunucu yalnız
 * `CEREZ_ANAHTARLARI` listesini okur.
 *
 * İki ayrı kayıt vardır ve karıştırılmaz:
 *  - `vh-cerez-serit` = şeridin görüldüğünü söyleyen BAYRAK (izin DEĞİL). Şerit bir kez kapanınca bir daha çıkmaz; sessizlik İşlevsel'i AÇMAZ.
 *  - `vh-cerez` = kullanıcının tercihi (sürümlü). İşlevsel varsayılan KAPALIdır; yalnız `islevsel === true` izin sayılır.
 *
 * Analitik eklenirse bu şerit yerine izin soran banda geçilir.
 *
 * İşlevsel grubun yazdığı üç kayıt (`ISLEVSEL_ANAHTARLARI`) YALNIZ aşağıdaki geçitten yazılır ve okunur (`islevselYaz`, `islevselOku`,
 * `islevselSil`); başka yerde `localStorage` ile bu anahtarlara dokunulmaz ve izin koşulu yinelenmez.
 */
export const CEREZ_DEPO_ANAHTARI = 'vh-cerez'
/** Şeridin görüldüğünü tutan bayrak (`{"t":ISO,"kaynak":...}`); tercih kaydından ayrıdır. */
export const CEREZ_SERIT_ANAHTARI = 'vh-cerez-serit'
/** Grup kümesi ya da anlamı değişirse artır: eski kayıt geçersiz sayılır (v1'de `islevsel` alanı yoktur, eski "kabul" İşlevsel'e sayılmaz). */
export const CEREZ_SURUMU = 2
export const CEREZ_DEGISTI_OLAYI = 'vh-cerez-degisti'
/** Şeridin kendiliğinden kapanma süresi (ms). */
export const CEREZ_SERIT_SURESI = 15000

/** Şerit kapanınca bayrağa yazılan neden. */
export type CerezSeritKaynagi = 'sure' | 'kapat' | 'tercih' | 'politika'

export interface CerezSecimi {
  islevsel: boolean
}

/** İşlevsel grubun yazdığı kayıtlar: son bakılan ürünler, son aramalar, bir kez gösterilen kaydırma ipucu. */
export const ISLEVSEL_ANAHTARLARI = ['vh-son-gez', 'vh-son-arama', 'vh-ipucu-kaydir'] as const
export type IslevselAnahtar = (typeof ISLEVSEL_ANAHTARLARI)[number]

/** Şeridin ve Tercihler penceresinin okuduğu sözlük anahtarları. */
export const CEREZ_ANAHTARLARI = [
  't.cerez-tercihleri',
  'cz2.baslik',
  'cz2.band',
  'cz2.politika',
  'cz2.kapat',
  'cz2.reddet',
  'cz2.kabul',
  't.secimi-kaydet',
  't.zorunlu',
  'cz2.g-islevsel',
  'cz2.aciklama',
  'cz2.g-zorunlu-ac',
  'cz2.g-islevsel-ac',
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
    const { surum, islevsel } = veri as Record<string, unknown>
    if (surum !== CEREZ_SURUMU || typeof islevsel !== 'boolean') return null
    return { islevsel }
  } catch {
    return null
  }
}

/**
 * İlk boyamadan ÖNCE koşan satır içi betik (ALT-375, ALT-488): şerit bayrağı varsa betiğin ana öğesine `data-cerez-kayitli` yazar;
 * `CEREZ_ON_GIZLE_STILI` şeridi o durumda gizler. Betik YALNIZ okur ve hiçbir şey yüklemez/yazmaz. Depo okunamazsa (gizli kip, engel)
 * sessiz geçer: şerit görünür kalır. Sitenin CSP'sinde `script-src` yoktur (yalnız `frame-ancestors`, `lib/rota/*-basliklari.ts`); başlık gevşetilmedi.
 */
export const CEREZ_ON_GIZLE_BETIGI = `try{if(localStorage.getItem(${JSON.stringify(CEREZ_SERIT_ANAHTARI)})!==null){document.currentScript.parentElement.setAttribute("data-cerez-kayitli","")}}catch(e){}`

/** Şerit kapandıysa (bayrak var) ilk boyamadan önce gizler. */
export const CEREZ_ON_GIZLE_STILI = '[data-cerez-kayitli] [data-kabuk-cerez]{display:none}'

/** Depo erişilemezse (gizli kip, engel) `null`. */
export function hamOku(): string | null {
  try {
    return window.localStorage.getItem(CEREZ_DEPO_ANAHTARI)
  } catch {
    return null
  }
}

/** Şerit bayrağının ham metni; depo erişilemezse `null`. */
export function seritHamOku(): string | null {
  try {
    return window.localStorage.getItem(CEREZ_SERIT_ANAHTARI)
  } catch {
    return null
  }
}

/** Şerit daha önce kapandı mı (bayrak var mı). */
export function seritKapali(): boolean {
  return seritHamOku() !== null
}

/** Şeridi tamamlanmış sayar: bayrağı yazar (ilk neden korunur) ve dinleyenleri uyandırır. Yazamazsa sessiz geçer; çağıran yerel durumla kapatır. */
export function seritKapat(kaynak: CerezSeritKaynagi): void {
  try {
    if (window.localStorage.getItem(CEREZ_SERIT_ANAHTARI) === null) {
      window.localStorage.setItem(CEREZ_SERIT_ANAHTARI, JSON.stringify({ t: new Date().toISOString(), kaynak }))
    }
  } catch {
    return
  }
  window.dispatchEvent(new Event(CEREZ_DEGISTI_OLAYI))
}

/** İşlevsel izni açık mı: yalnız kayıtlı ve güncel sürümde `islevsel === true`. Şeridin kapanması izin vermez. */
function islevselIzniVar(): boolean {
  return kayitCoz(hamOku())?.islevsel === true
}

function islevselAnahtariMi(anahtar: string): anahtar is IslevselAnahtar {
  return (ISLEVSEL_ANAHTARLARI as readonly string[]).includes(anahtar)
}

/** TEK GEÇİT (yazma): İşlevsel kapalıysa ya da anahtar üç anahtardan biri değilse yazmaz. Yazdıysa `true`. */
export function islevselYaz(anahtar: IslevselAnahtar, deger: string): boolean {
  if (!islevselAnahtariMi(anahtar) || !islevselIzniVar()) return false
  try {
    window.localStorage.setItem(anahtar, deger)
    return true
  } catch {
    return false
  }
}

/** TEK GEÇİT (okuma): İşlevsel kapalıysa (ya da depo yoksa) varsayılanı döner. */
export function islevselOku(anahtar: IslevselAnahtar, varsayilan: string | null): string | null {
  if (!islevselAnahtariMi(anahtar) || !islevselIzniVar()) return varsayilan
  try {
    return window.localStorage.getItem(anahtar) ?? varsayilan
  } catch {
    return varsayilan
  }
}

/** TEK GEÇİT (silme): üç anahtarın hepsini siler. Silmek her zaman serbesttir (izin aranmaz). */
export function islevselSil(): void {
  for (const anahtar of ISLEVSEL_ANAHTARLARI) {
    try {
      window.localStorage.removeItem(anahtar)
    } catch {
      /* depo kapalı: silinecek kayıt da yoktur */
    }
  }
}

/** Tek anahtarı siler (örn. "Temizle"); silmek serbesttir, yalnız üç anahtar. */
export function islevselKaldir(anahtar: IslevselAnahtar): void {
  if (!islevselAnahtariMi(anahtar)) return
  try {
    window.localStorage.removeItem(anahtar)
  } catch {
    /* depo kapalı */
  }
}

/** Depo arayüzü isteyen kod (hücre, son aramalar) için aynı geçidin sarmalayıcısı; kendi koşulu YOKTUR, her çağrı yukarıdaki geçide gider. */
export interface IslevselDepolama {
  getItem(anahtar: string): string | null
  setItem(anahtar: string, deger: string): void
  removeItem(anahtar: string): void
}

export function islevselDepolamasi(): IslevselDepolama | null {
  if (typeof window === 'undefined') return null
  return {
    getItem: (anahtar) => (islevselAnahtariMi(anahtar) ? islevselOku(anahtar, null) : null),
    setItem: (anahtar, deger) => {
      if (islevselAnahtariMi(anahtar)) islevselYaz(anahtar, deger)
    },
    removeItem: (anahtar) => {
      if (islevselAnahtariMi(anahtar)) islevselKaldir(anahtar)
    },
  }
}

/**
 * Seçimi kaydeder (`{zorunlu:true, islevsel}`). İşlevsel kapalıysa (rıza geri çekme) ÖNCE üç işlevsel kayıt silinir (kota da açılır), sonra
 * yazılır; yazma patlarsa eski `islevsel:true` kaydı da silinir, yani geri çekme hiçbir yolda açık kalmaz. Olay her yolda yayılır.
 */
export function secimYaz(secim: CerezSecimi): void {
  const islevsel = secim.islevsel === true
  if (!islevsel) islevselSil()
  try {
    window.localStorage.setItem(CEREZ_DEPO_ANAHTARI, JSON.stringify({ surum: CEREZ_SURUMU, zorunlu: true, islevsel }))
  } catch {
    if (!islevsel) {
      try {
        window.localStorage.removeItem(CEREZ_DEPO_ANAHTARI)
      } catch {
        /* depo tümüyle kapalı: silinecek kayıt da okunamaz */
      }
    }
  }
  window.dispatchEvent(new Event(CEREZ_DEGISTI_OLAYI))
}
