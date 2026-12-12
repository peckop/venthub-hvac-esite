'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '../ds/button/Button'
import { CheckboxField } from '../ds/form/CheckboxField'
import { Panel } from '../ds/surface/Panel'
import { CEREZ_DEGISTI_OLAYI, hamOku, kayitCoz, secimYaz, type CerezSecimi } from './cerez-kayit'
import { CEREZ_AC_OLAYI } from './cerez-olayi'
import { useMobil } from './mobil-mi'

/** Sunucu anlık görüntüsü: sunucuda bant çizilmez, ilk istemci çıktısı sunucuyla aynıdır. */
const SUNUCU = ' sunucu'
const BOS_SECIM: CerezSecimi = { analitik: false, pazarlama: false }

function abone(bildir: () => void): () => void {
  window.addEventListener(CEREZ_DEGISTI_OLAYI, bildir)
  window.addEventListener('storage', bildir)
  return () => {
    window.removeEventListener(CEREZ_DEGISTI_OLAYI, bildir)
    window.removeEventListener('storage', bildir)
  }
}

export interface CerezBandiProps {
  /** `CEREZ_ANAHTARLARI` anahtarı → yazı (sunucudan). */
  metin: Record<string, string>
  /** Çerez politikası sayfasının adresi; verilmezse bağlantı çizilmez. */
  politikaHref?: string
}

/* TSR-106 (OPS Tur 7 ölçüsü): düğme boyu 44, 1180 px ve üstünde her biri 276 (telefonda iki eşit sütun; 1180 altında içerik genişliği, 768-1179 px taşmasın). Eşit ağırlık korunur. */
const DUGME_BOYU = { minHeight: 'var(--hedef-min)', height: 'var(--hedef-min)' } as const
const MASAUSTU_DUGME_ENI = '@media (min-width:1180px){[data-cerez-eylem]{grid-template-columns:repeat(2,276px)}}'

/**
 * Çerez bandı + "Tercihler" penceresi. Zorunlu grup kapatılamaz; Analitik ve Pazarlama varsayılan KAPALIdır. "Reddet" ve
 * "Kabul et" eşit ağırlıktadır (aynı tür, yan yana). Kendiliğinden görünen bant odak çalmaz; kullanıcı "Çerez
 * tercihleri" ile açınca odak banda taşınır. Bant akışta `sticky`dir: sayfa sonunda alt bilgiyi örtmez.
 */
export function CerezBandi({ metin, politikaHref }: CerezBandiProps) {
  const ham = useSyncExternalStore(abone, hamOku, () => SUNUCU)
  const [kapatildi, setKapatildi] = useState(false)
  const [yeniden, setYeniden] = useState(false)
  /** Kullanıcının her "Çerez tercihleri" isteği; 0 = henüz istenmedi. */
  const [istek, setIstek] = useState(0)
  const bantRef = useRef<HTMLElement>(null)
  const [taslak, setTaslak] = useState<CerezSecimi | null>(null)
  const mobil = useMobil()
  const m = (anahtar: string) => metin[anahtar] ?? anahtar

  useEffect(() => {
    const ac = () => {
      setYeniden(true)
      setIstek((n) => n + 1)
    }
    window.addEventListener(CEREZ_AC_OLAYI, ac)
    return () => window.removeEventListener(CEREZ_AC_OLAYI, ac)
  }, [])

  // Efekt sırası: tam ekran menü kapanırken odağı ☰'ya verir (temizlik), sonra burası banda taşır.
  useEffect(() => {
    if (istek > 0) bantRef.current?.focus()
  }, [istek])

  const kayit = ham === SUNUCU ? null : kayitCoz(ham)
  const goster = ham !== SUNUCU && (yeniden || (!kapatildi && kayit === null))

  function sec(secim: CerezSecimi) {
    secimYaz(secim)
    setKapatildi(true)
    setYeniden(false)
    setTaslak(null)
  }

  return (
    <>
      {goster ? (
        <section
          ref={bantRef}
          tabIndex={-1}
          aria-label={m('t.cerez-tercihleri')}
          data-kabuk-cerez=""
          className="sticky bottom-bosluk-96 z-50 border-t border-border-hairline bg-surface-card px-page-mobile py-stack shadow-overlay md:bottom-0 md:px-page"
        >
          <div className="mx-auto flex w-full max-w-icerik flex-col gap-grid md:flex-row md:items-center md:justify-between">
            <p className="text-body-small text-text-body">
              {m('t.site-calismasi-icin-gerekli-kayitlari-tarayicini')}
              {politikaHref ? (
                <>
                  {' '}
                  <a href={politikaHref} className="text-primary-navy underline">
                    {m('t.cerez-politikasi')}
                  </a>
                </>
              ) : null}
            </p>
            <div className="flex shrink-0 flex-col gap-grid md:flex-row md:items-center">
              <Button tur="baglanti" onClick={() => setTaslak(kayit ?? BOS_SECIM)}>
                {m('t.tercihleri-yonet')}
              </Button>
              <div data-cerez-eylem="" className="grid grid-cols-2 gap-grid">
                <Button tur="cerceveli" tam style={DUGME_BOYU} onClick={() => sec(BOS_SECIM)}>
                  {m('bb.reddet')}
                </Button>
                <Button tur="cerceveli" tam style={DUGME_BOYU} onClick={() => sec({ analitik: true, pazarlama: true })}>
                  {m('ge.kabul')}
                </Button>
              </div>
            </div>
            <style>{MASAUSTU_DUGME_ENI}</style>
          </div>
        </section>
      ) : null}
      <Panel
        acik={taslak !== null}
        onKapat={() => setTaslak(null)}
        baslik={m('t.cerez-tercihleri')}
        mobil={mobil}
        sorma
        metin={metin}
        eylemler={{ ana: { ad: m('t.secimi-kaydet'), tur: 'cerceveli', onClick: () => taslak && sec(taslak) } }}
      >
        <CheckboxField secili disabled>
          <b>{m('t.zorunlu')}</b> · {m('cerez.taslak-aciklama')}
        </CheckboxField>
        <CheckboxField
          secili={taslak?.analitik ?? false}
          onDegis={(analitik) => setTaslak((t) => (t ? { ...t, analitik } : t))}
        >
          <b>{m('cerez.analitik')}</b> · {m('cerez.taslak-aciklama')}
        </CheckboxField>
        <CheckboxField
          secili={taslak?.pazarlama ?? false}
          onDegis={(pazarlama) => setTaslak((t) => (t ? { ...t, pazarlama } : t))}
        >
          <b>{m('cerez.pazarlama')}</b> · {m('cerez.taslak-aciklama')}
        </CheckboxField>
      </Panel>
    </>
  )
}
