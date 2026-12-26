'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { type OturumGorunumu, oturumGorunumuHesapla } from './oturum-gorunumu'

/** Çıkış ya da giriş aynı sayfada olursa (sayfa yenilenmeden) bandı uyandıran olay; `window.dispatchEvent(new Event(...))`. */
export const OTURUM_DEGISTI_OLAYI = 'vh-oturum-degisti'

function abone(haber: () => void): () => void {
  // Çerezin kendi olayı yoktur: çıkış sayfa yeniden yüklenerek gelir; geri/ileri önbelleğinden dönüş (`pageshow`), sekmeye dönüş
  // (`visibilitychange`, `focus`) ve başka sekmedeki oturum değişimi bu olaylardan sonra okunur.
  window.addEventListener('pageshow', haber)
  window.addEventListener('focus', haber)
  window.addEventListener(OTURUM_DEGISTI_OLAYI, haber)
  document.addEventListener('visibilitychange', haber)
  return () => {
    window.removeEventListener('pageshow', haber)
    window.removeEventListener('focus', haber)
    window.removeEventListener(OTURUM_DEGISTI_OLAYI, haber)
    document.removeEventListener('visibilitychange', haber)
  }
}

const cerezOku = (): string => document.cookie

/**
 * Hesap simgesinin görünümü. Sunucu çıktısı ve ilk istemci çizimi `null`'dır (insan simgesi, yer kayması yok: simge kutusu aynı ölçüdedir);
 * bağlanınca çerez okunur ve gerekiyorsa yerinde baş harfe döner. `anahtar` yoksa her zaman `null`. Yetki vermez (`oturum-gorunumu.ts`).
 */
export function useOturumGorunumu(anahtar: string | undefined): OturumGorunumu | null {
  const cerez = useSyncExternalStore(abone, cerezOku, () => '')
  return useMemo(() => oturumGorunumuHesapla(cerez, anahtar), [cerez, anahtar])
}
