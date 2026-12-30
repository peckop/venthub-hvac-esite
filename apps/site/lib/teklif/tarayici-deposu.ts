/**
 * Tarayıcı deposuna dayanan küçük kayıt hücresi (STS-40): teklif listesi ve kıyas listesi bunun üstünde durur.
 *
 * DEPO KAPALIYSA SAYFA BOZULMAZ: `localStorage`a erişmek bile hata atabilir (engelli depo), yazmak kota dolunca atar.
 * Bu durumda kayıt yalnız bellekte tutulur: liste o sayfa boyunca çalışır, yenilemede boşalır.
 */
export type Depolama = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function tarayiciDepolamasi(): Depolama | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export interface DepoHucresi {
  oku: () => string | null
  yaz: (deger: string | null) => void
  /**
   * Kalıcı yazım KATI (STS-168, HS3-188): depo yazılamıyorsa (kapalı, engelli, kota dolu) `false` döner; bellek ve dinleyicilere DOKUNULMAZ.
   * Yazılabildiyse bellek güncellenir, dinleyiciler bir kez haberdar olur ve `true` döner. `yaz` gibi belleğe sessizce düşmez.
   */
  yazKati: (deger: string) => boolean
  /** Dönüş: aboneliği kaldırır. Aynı sekmedeki yazımları da, başka sekmenin yazımını da bildirir. */
  abone: (dinleyen: () => void) => () => void
}

export function depoHucresi(anahtar: string, depolama: () => Depolama | null): DepoHucresi {
  const dinleyenler = new Set<() => void>()
  let bellek: string | null = null
  let yazilamadi = false
  return {
    oku() {
      if (!yazilamadi) {
        try {
          const depo = depolama()
          if (depo) return depo.getItem(anahtar)
        } catch {
          /* okunamayan depo: bellekteki değer */
        }
      }
      return bellek
    },
    yaz(deger) {
      bellek = deger
      try {
        const depo = depolama()
        if (!depo) yazilamadi = true
        else {
          if (deger === null) depo.removeItem(anahtar)
          else depo.setItem(anahtar, deger)
          yazilamadi = false
        }
      } catch {
        yazilamadi = true
      }
      dinleyenler.forEach((dinleyen) => dinleyen())
    },
    yazKati(deger) {
      try {
        const depo = depolama()
        if (!depo) return false
        depo.setItem(anahtar, deger)
      } catch {
        return false
      }
      bellek = deger
      yazilamadi = false
      dinleyenler.forEach((dinleyen) => dinleyen())
      return true
    },
    abone(dinleyen) {
      dinleyenler.add(dinleyen)
      /* `storage` olayı yalnız BAŞKA sekmenin yazımında gelir; bu sekmeninkini `yaz` bildirir. */
      const digerSekme = (olay: StorageEvent) => {
        if (olay.key === anahtar || olay.key === null) dinleyen()
      }
      if (typeof window !== 'undefined') window.addEventListener('storage', digerSekme)
      return () => {
        dinleyenler.delete(dinleyen)
        if (typeof window !== 'undefined') window.removeEventListener('storage', digerSekme)
      }
    },
  }
}
