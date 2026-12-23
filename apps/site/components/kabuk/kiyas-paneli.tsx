'use client'

import { lazy, Suspense } from 'react'
import { Panel } from '../ds/surface/Panel'
import type { BantAyari } from './bant-menu'

/**
 * Kıyas paneli (URN-327, KP-8…KP-17): kıyas tepsisindeki "Kıyasla" sayfanın ÜSTÜNDE sağdan kayan paneli açar, adres değişmez. Çerçeve DS `Panel`dir
 * (perde, Esc, ✕, Tab tuzağı, kapanınca açan düğmeye dönüş); içerik kıyas sayfasının aynı gövdesidir (`kiyas-paneli-icerik.tsx`) ve ancak panel
 * açılınca yüklenir (`lazy`): kapalıyken sayfanın JS yüküne girmez. Suspense sınırı yalnız bu uçtadır, sayfayı sarmaz (kural 5).
 *
 * Genişlik (KP-9): boşken 560; 2+ modelde 48 + 160 + model × 220 (2 → 648, 3 → 868, 4 → 1088). Telefonda `Panel` alttan açılır; 2+ modelde alt çubuk
 * "Temizle" + "Kapat" (KP-19). Açılışta odak panelin ilk odaklanabilir öğesine geçer (KP-16; `Panel.ilkOgeyeOdak`).
 */
const Icerik = lazy(() => import('./kiyas-paneli-icerik'))

export interface KiyasPaneliProps {
  bant: BantAyari
  mobil: boolean
  /** Kıyas listesindeki model sayısı: başlık ve genişlik buradan (liste ve tepsi aynı depodan). */
  adet: number
  /** Esc, perde, ✕ ve alt çubuk "Kapat". Kıyas listesi ve tepsi KORUNUR (KP-17). */
  onKapat: () => void
  /** Listeyi boşaltır ve paneli kapatır (alt çubuk "Temizle"). */
  onTemizle: () => void
}

export const kiyasPaneliGenisligi = (adet: number): number => (adet >= 2 ? 48 + 160 + adet * 220 : 560)

export function KiyasPaneli({ bant, mobil, adet, onKapat, onTemizle }: KiyasPaneliProps) {
  const m = bant.metin
  const baslik = adet >= 2 ? (m['ds.kars-n-model'] ?? '').split('{n}').join(String(adet)) : (m['t.karsilastirma'] ?? '')
  return (
    <Panel
      acik
      ilkOgeyeOdak
      mobil={mobil}
      genislik={kiyasPaneliGenisligi(adet)}
      baslik={baslik}
      alt={m['t.en-cok-4-model-ayni-kategoriden'] ?? ''}
      metin={m}
      onKapat={onKapat}
      {...(mobil && adet >= 2
        ? { eylemler: { ikincil: { ad: m['js.Temizle'] ?? '', onClick: onTemizle }, ana: { ad: m['js.Kapat'] ?? '', onClick: onKapat, tur: 'cerceveli' as const } } }
        : {})}
    >
      <Suspense
        fallback={
          <span role="status" style={{ fontSize: 'var(--size-body-small)' }}>
            {m['js.Yükleniyor'] ?? ''}
          </span>
        }
      >
        <Icerik bant={bant} mobil={mobil} onKapat={onKapat} />
      </Suspense>
    </Panel>
  )
}
