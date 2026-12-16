'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ScanSheet } from '../ds/navigation/ScanSheet'
import { SearchBox } from '../ds/navigation/SearchBox'

interface Tanima {
  lang: string
  onresult: (e: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void
  onerror: (e?: { error?: string }) => void
  start: () => void
}
type SesPencere = Window & { SpeechRecognition?: new () => Tanima; webkitSpeechRecognition?: new () => Tanima }

const sesTanima = () => (window as SesPencere).SpeechRecognition ?? (window as SesPencere).webkitSpeechRecognition
const aboneYok = () => () => {}

const SIMGE = { stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const MIKROFON = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true" style={SIMGE}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
)
const TARA = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true" style={SIMGE}>
    <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M7 12h10" />
  </svg>
)

export interface BantAramaProps {
  /** Arama sayfasının adresi; sorgu `?q=` ile eklenir. Adres yoksa bu bileşen çizilmez (çağıran karar verir). */
  adres: string
  metin: Record<string, string>
  dil: 'TR' | 'EN'
  mobil?: boolean
  git?: (adres: string) => void
}

/**
 * Başlık araması (TSR-133): DS `SearchBox` (masaüstü 44 px kutu + sesle ara + tara; telefonda 44x44 düğme) ve DS
 * `ScanSheet`. Sonuç verisi henüz kabukta olmadığından açılır sonuç listesi kapalı tutulur (`acik={false}`): aksi halde
 * her sorgu "sonuç yok" derdi. Enter, ses ve tarama arama sayfasına gider.
 */
export function BantArama({ adres, metin, dil, mobil = false, git = (a) => window.location.assign(a) }: BantAramaProps) {
  const [sorgu, setSorgu] = useState('')
  /**
   * Tara penceresinin çizileceği yer (null: kapalı). Kabuk kökü: başlık sarmalı kaydırınca `transform` alır ve içindeki
   * `position: fixed` pencerenin kapsayan kutusu olur (pencere ekran dışına kayar); kök ölçü jetonlarını korur (`data-olcu`).
   */
  const [taraKoku, setTaraKoku] = useState<Element | null>(null)
  const kutu = useRef<HTMLDivElement>(null)
  const taraAc = () => setTaraKoku(kutu.current?.closest('[data-kabuk]') ?? document.body)
  const taraKapat = () => setTaraKoku(null)
  const [uyari, setUyari] = useState('')
  const sesVar = useSyncExternalStore(aboneYok, () => !!sesTanima(), () => false)
  const ara = (q: string) => {
    const temiz = q.trim()
    if (temiz) git(`${adres}?q=${encodeURIComponent(temiz)}`)
  }
  const sesle = () => {
    setUyari('')
    try {
      const Tani = sesTanima()
      if (!Tani) return
      const t = new Tani()
      t.lang = dil === 'EN' ? 'en-GB' : 'tr-TR'
      t.onresult = (e) => ara(e.results?.[0]?.[0]?.transcript ?? '')
      t.onerror = (e) => setUyari(metin[e?.error === 'not-allowed' ? 'ds.sesle-izin' : 'ds.sesle-duyulmadi'] ?? '')
      t.start()
    } catch {
      setUyari(metin['ds.sesle-yok'] ?? '')
    }
  }

  return (
    <>
      <div ref={kutu} data-kabuk-arama={mobil ? 'telefon' : 'masaustu'}className="flex w-full min-w-0 items-center">
        <SearchBox
          mobil={mobil}
          metin={metin}
          dil={dil}
          yerTutucu={metin['tx.aramaIpucu']}
          gecikme={0}
          deger={sorgu}
          onDeger={setSorgu}
          acik={false}
          onAcik={(a) => {
            if (a && mobil) git(adres)
          }}
          tumSonuc={{ metin: '', onClick: () => ara(sorgu) }}
          eylemler={[
            ...(sesVar ? [{ ad: metin['ds.sesle'] ?? '', onClick: sesle, simge: MIKROFON }] : []),
            { ad: metin['ds.tara'] ?? '', onClick: taraAc, simge: TARA },
          ]}
        />
      </div>
      <span role="status" className="sr-only">
        {uyari}
      </span>
      {taraKoku
        ? createPortal(
            <ScanSheet
              metin={metin}
              onKapat={taraKapat}
              onBul={(kod) => {
                taraKapat()
                ara(kod)
              }}
            />,
            taraKoku,
          )
        : null}
    </>
  )
}
