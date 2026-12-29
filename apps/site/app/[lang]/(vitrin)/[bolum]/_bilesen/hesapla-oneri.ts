'use client'

import React from 'react'
import { secSorguDizgisi, type SecSorgu, type SecYaniti } from '@/lib/hesaplayici/hesapla-sec'

/**
 * Hesapla aracı: fan önerisi istemcisi (TSR-311 dilim 2b; şartname HS2-105). `/api/hesapla-sec` ucunu çağırır; 1.238 modelin listesi tarayıcıya inmez,
 * yalnız sınırlı özet iner. Aynı sorgu (anahtar = sorgu dizgisi) tekrar sorulmaz; yazarken kısa bir bekleme (debounce) vardır.
 * Yeni sorgunun yanıtı gelene dek son başarılı yanıt gösterilmeye devam eder (liste titremez); hata durumu `hata` ile bildirilir ve `tekrar` yeniden dener.
 */
export type OneriDurumu = 'bos' | 'yukleniyor' | 'ok' | 'hata'
export interface OneriYaniti { yanit: SecYaniti; sorgu: SecSorgu }
export interface Oneri {
  durum: OneriDurumu
  /** Gösterilecek yanıt (yeni sorgu bekleniyorsa bir öncekisi); sorgu yoksa null */
  veri: OneriYaniti | null
  tekrar: () => void
}

export const ONERI_BEKLEME_MS = 200
const UC = '/api/hesapla-sec?'

/** `ilk`: sunucunun varsayılan girdi için hesapladığı yanıt (ilk HTML'de öneriler bulunur, HS2-5); aynı sorgu için ağa çıkılmaz. */
export function useFanOneri(sorgu: SecSorgu | null, ilk: OneriYaniti | null = null): Oneri {
  const anahtar = sorgu ? secSorguDizgisi(sorgu) : null
  const [onbellek, setOnbellek] = React.useState<Readonly<Record<string, OneriYaniti>>>(() => (ilk ? { [secSorguDizgisi(ilk.sorgu)]: ilk } : {}))
  const [hataAnahtari, setHataAnahtari] = React.useState<string | null>(null)
  const [deneme, setDeneme] = React.useState(0)
  const [son, setSon] = React.useState<OneriYaniti | null>(ilk)
  const vurus = anahtar ? onbellek[anahtar] : undefined
  const onbelleklendi = vurus !== undefined
  /* Son gösterilen yanıt (yeni yanıt gelene dek ekranda kalır): render sırasında türetilir. */
  if (vurus && son !== vurus) setSon(vurus)
  const sorguRef = React.useRef(sorgu)
  React.useEffect(() => { sorguRef.current = sorgu })

  React.useEffect(() => {
    if (!anahtar || onbelleklendi) return
    const ac = new AbortController()
    const zamanlayici = setTimeout(() => {
      const s = sorguRef.current
      if (!s) return
      fetch(UC + anahtar, { signal: ac.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('http-' + r.status))))
        .then((g: SecYaniti) => {
          if (g.durum !== 'ok') throw new Error('gecersiz-yanit')
          setHataAnahtari(null)
          setOnbellek((o) => ({ ...o, [anahtar]: { yanit: g, sorgu: s } }))
        })
        .catch(() => { if (!ac.signal.aborted) setHataAnahtari(anahtar) })
    }, ONERI_BEKLEME_MS)
    return () => { clearTimeout(zamanlayici); ac.abort() }
  }, [anahtar, onbelleklendi, deneme])

  const tekrar = React.useCallback(() => { setHataAnahtari(null); setDeneme((d) => d + 1) }, [])
  if (!anahtar) return { durum: 'bos', veri: null, tekrar }
  if (vurus) return { durum: 'ok', veri: vurus, tekrar }
  return { durum: hataAnahtari === anahtar ? 'hata' : 'yukleniyor', veri: son, tekrar }
}
