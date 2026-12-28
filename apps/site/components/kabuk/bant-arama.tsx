'use client'

import { usePathname } from 'next/navigation'
import { useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ScanSheet } from '../ds/navigation/ScanSheet'
import { SearchBox, type SearchBoxGrup } from '../ds/navigation/SearchBox'
import { sonAramaKaydet, sonAramalariOku, sonAramalariTemizle, sonBakilanSatirlari, useAramaOneri, yerTutucuDoldur } from './arama-oneri'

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
  /** Telefonda ⌕ yerine geniş kutu (prototipte yalnız ana sayfa). */
  genisKutu?: boolean
  /** Boş kutuda çip olarak gösterilen ürün grupları. */
  gruplar?: ReadonlyArray<{ ad: string; href?: string }>
  /** Yazarken öneri listesi (veri ucu URN-203 ile gelecek). Verilmezse liste açılmaz, "sonuç yok" da denmez. */
  oneriler?: SearchBoxGrup[]
  git?: (adres: string) => void
}

/**
 * Başlık araması (TSR-133): DS `SearchBox` (masaüstü 44 px kutu + sesle ara + tara; telefonda 44x44 düğme) ve DS
 * `ScanSheet`. Boş kutuda ürün grubu çipleri açılır; telefonda DS tam ekran arama penceresi. Sonuç verisi henüz
 * kabukta olmadığından (`veriYok`) "sonuç yok" denmez; masaüstünde yazmaya başlayınca panel kapanır. Enter, ses ve
 * tarama arama sayfasına gider.
 */
export function BantArama({ adres, metin, dil, mobil = false, genisKutu = false, gruplar = [], oneriler, git = (a) => window.location.assign(a) }: BantAramaProps) {
  // Arama sayfasında kutu sorgu parametresiyle başlar (prototip). Adres çubuğundan okunur (sunucuda ve hidrasyonda boş;
  // `useSyncExternalStore`: efekt içinde durum yazılmaz), başka sayfada boş kalır. Kullanıcı yazınca yazdığı değer geçerlidir.
  const sayfaYolu = usePathname()
  const adresSorgusu = useSyncExternalStore(
    aboneYok,
    () => (sayfaYolu === adres ? (new URLSearchParams(window.location.search).get('q') ?? '') : ''),
    () => '',
  )
  const [yazilan, setSorgu] = useState<string | null>(null)
  const sorgu = yazilan ?? adresSorgusu
  const [acik, setAcik] = useState(false)
  // "Temizle" depoyu boşaltır ama kutu zaten boşsa durum değişmez; sürüm sayacı yeniden çizdirir ve liste yeniden okunur.
  const [, setSonSurum] = useState(0)
  // Öneriler (URN-268): verilmediyse uçtan okunur (gecikmeli, iptal edilebilir, hata sessiz). YALNIZ kutu açıkken: arama
  // sayfası `?q=` ile dolu açılınca kimse yazmadan uç çağrılmaz (iki örnek kurulu olsa da; OPS #3182).
  const okunan = useAramaOneri(sorgu, dil, metin, oneriler === undefined && acik)
  const gorunenOneriler = oneriler ?? okunan.gruplar ?? undefined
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
    if (temiz) {
      sonAramaKaydet(temiz)
      git(`${adres}?q=${encodeURIComponent(temiz)}`)
    }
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
      <div ref={kutu} data-kabuk-arama={mobil ? 'telefon' : 'masaustu'} className="flex w-full min-w-0 items-center" style={mobil ? undefined : { maxWidth: 620 } /* GR-5 (TSR-154): prototip arama kabı en çok 620; sütun 640 kalır */}>
        <SearchBox
          mobil={mobil}
          metin={metin}
          dil={dil}
          yerTutucu={mobil ? (metin['ds.arama-ph-kisa'] ?? metin['tx.aramaIpucu']) : metin['tx.aramaIpucu']} /* URN-422 (6): 375'te 404 px yer tutucu 311 px kutuya sığmıyordu; telefonda kısa */
          gecikme={0}
          deger={sorgu}
          onDeger={setSorgu}
          genisKutu={genisKutu}
          veriYok={!gorunenOneriler}
          gruplar={gorunenOneriler}
          {...(oneriler === undefined && okunan.dogrudan ? { dogrudan: okunan.dogrudan } : {})}
          ornekler={['ds.arama-ornek-1', 'ds.arama-ornek-2', 'ds.arama-ornek-3'].map((k, i) => (mobil ? metin[`ds.arama-ornek-kisa-${i + 1}`] : undefined) ?? metin[k] ?? '')} /* URN-422: telefonda kısa örnek (en çok 18 karakter); masaüstü prototipteki uzun "Örn. …" */
          acik={mobil || gorunenOneriler ? acik : acik && !sorgu.trim()}
          onAcik={setAcik}
          bos={{
            gruplar: gruplar.map((g) => ({
              ad: g.ad,
              onClick: () => {
                if (g.href) git(g.href)
              },
            })),
          }}
          // Prototip (aramaKur): doğrudan eşleşmede "tüm sonuçlar" satırı yok; yazım düzeltmesi ve gevşetme notu öneri kutusunda.
          {...(oneriler === undefined && sorgu.trim().length >= 2 && !okunan.dogrudan ? { tumSonuc: { metin: yerTutucuDoldur(metin['ds.arama-tum'] ?? '', { q: sorgu.trim() }), href: `${adres}?q=${encodeURIComponent(sorgu.trim())}`, onClick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button === 1) return; e.preventDefault(); ara(sorgu) } } } : {})}
          {...(oneriler === undefined && okunan.bunuMu ? { bunuMu: { metin: yerTutucuDoldur(metin['ds.arama-bunu-mu'] ?? '', { ad: okunan.bunuMu.ad }), onClick: () => setSorgu(okunan.bunuMu?.q ?? '') } } : {})}
          {...(oneriler === undefined && okunan.uyari ? { uyari: yerTutucuDoldur(metin['ds.arama-gevsek'] ?? '', { q: okunan.uyari.q, q2: okunan.uyari.q2 }) } : {})}
          // Boş kutuda: son aramalar (8, bu cihazda) ve son baktıklarınız (3). Yalnız kutu açıkken okunur (sunucu çıktısı depoya dokunmaz).
          {...(acik ? { sonAramalar: { liste: sorgu.trim() ? [] : sonAramalariOku(), onKaydet: sonAramaKaydet, onTemizle: () => { sonAramalariTemizle(); setSonSurum((v) => v + 1) } } } : {})}
          {...(acik && !sorgu.trim() ? { sonBakilan: sonBakilanSatirlari(dil) } : {})}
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
