'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '../ds/button/Button'
import { CheckboxField } from '../ds/form/CheckboxField'
import { Panel } from '../ds/surface/Panel'
import { CEREZ_DEGISTI_OLAYI, hamOku, kayitCoz, secimYaz, type CerezSecimi } from './cerez-kayit'
import { CEREZ_AC_OLAYI } from './cerez-olayi'
import { useMobil } from './mobil-mi'

/**
 * Sunucu anlık görüntüsü: depo bilinmez, kayıt yok sayılır; bant sunucu HTML'inde GELİR (ALT-375: ilk ekranında görsel olmayan sayfada
 * en büyük öğe olduğu için hidrasyona kadar beklemesi LCP'yi 7,1 sn'ye çıkarıyordu). İlk istemci çıktısı sunucuyla aynıdır; kayıtlı
 * ziyaretçide bant ilk boyamadan önce `cerez-bandi-kok.tsx` betiğiyle gizlenir, hidrasyondan sonra bileşen onu kaldırır.
 */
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

/* Prototip ölçüsü: düğme boyu 44, iki eşit sütun (masaüstü kartta 276'şar), 1 px koyu kenar. Eşit ağırlık korunur. */
const DUGME_BOYU = {
  minHeight: 'var(--hedef-min)',
  height: 'var(--hedef-min)',
  border: 'var(--cizgi-ince) solid hsl(var(--text-strong))',
  color: 'hsl(var(--text-strong))',
  background: 'hsl(var(--surface-card))',
  fontSize: 'var(--size-body)',
  padding: '0 var(--bosluk-16)',
} as const
/** Prototip başlığı: satır yüksekliği 1.3 (16 px yazıda 20,8 px). */
const BASLIK_SATIRI = { lineHeight: 1.3 } as const
const BAGLANTI_GORUNUMU = { color: 'hsl(var(--text-strong))', textDecoration: 'underline', fontSize: 'var(--size-body-small)', fontWeight: 500 } as const
/** Prototip kartı: içerik 560 px + iki yanda 16 px dolgu + kenar. */
/* Köşe her genişlikte 16 px (prototip); `rounded-kart` telefonda 14 px'e iner. */
const KART_ENI = { maxWidth: '594px', borderRadius: 'var(--bosluk-16)' } as const
/** Tercihler penceresi grup satırı (prototip katalog.js çerez penceresi): üstte ince çizgi, 12 px dolgu. */
const GRUP_SATIRI = { borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', padding: 'var(--bosluk-12) 0' } as const

/** Grup adı (yarı kalın) altında kısa açıklama; zorunlu grupta ad yanında "· her zaman açık". */
function GrupMetni({ ad, ek, aciklama }: { ad: string; ek?: string; aciklama: string }) {
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}>
      <span style={{ fontWeight: 600, fontSize: 'var(--size-body)', lineHeight: 1.3, color: 'hsl(var(--text-strong))' }}>{ek ? `${ad} · ${ek}` : ad}</span>
      <span style={{ fontWeight: 400, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{aciklama}</span>
    </span>
  )
}

/**
 * Çerez bandı + "Tercihler" penceresi. Zorunlu grup kapatılamaz; Analitik ve Pazarlama varsayılan KAPALIdır. "Reddet" ve
 * "Kabul et" eşit ağırlıktadır (aynı tür, yan yana). Kendiliğinden görünen bant odak çalmaz; kullanıcı "Çerez
 * tercihleri" ile açınca odak banda taşınır. Bant prototipteki gibi yüzen karttır: masaüstünde sol altta, telefonda alt
 * sekme çubuğunun üstünde iki yandan 8 px içeride.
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
  const goster = yeniden || (!kapatildi && kayit === null)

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
          aria-label={m('cz2.baslik')}
          data-kabuk-cerez=""
          data-cerez-acik={yeniden ? '' : undefined}
          style={KART_ENI}
          className="fixed bottom-bosluk-96 left-bosluk-8 right-bosluk-8 z-50 flex flex-col gap-bosluk-12 border border-border-hairline bg-surface-card p-bosluk-16 shadow-overlay md:bottom-bosluk-24 md:left-bosluk-24 md:right-auto md:w-full"
        >
          <p className="text-body font-semibold text-text-strong" style={BASLIK_SATIRI}>
            {m('cz2.baslik')}
          </p>
          <p className="text-body-small text-text-body">{m('cz2.band')}</p>
          <div data-cerez-eylem="" className="grid grid-cols-2 gap-grid">
            <Button tur="cerceveli" tam style={DUGME_BOYU} onClick={() => sec(BOS_SECIM)}>
              {m('cz2.reddet')}
            </Button>
            <Button tur="cerceveli" tam style={DUGME_BOYU} onClick={() => sec({ analitik: true, pazarlama: true })}>
              {m('t.tumunu-kabul-et')}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-bosluk-16">
            <Button tur="baglanti" style={BAGLANTI_GORUNUMU} onClick={() => setTaslak(kayit ?? BOS_SECIM)}>
              {m('t.tercihleri-yonet')}
            </Button>
            {politikaHref ? (
              <a href={politikaHref} className="inline-flex min-h-hedef items-center text-body-small font-medium text-text-strong underline">
                {m('t.cerez-politikasi')}
              </a>
            ) : null}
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
        <p className="text-body-small text-text-body" style={{ margin: 0, paddingBottom: 'var(--bosluk-12)' }}>{m('cz2.aciklama')}</p>
        <CheckboxField secili disabled style={GRUP_SATIRI}>
          <GrupMetni ad={m('t.zorunlu')} ek={m('cz2.hep-acik')} aciklama={m('cz2.g-zorunlu-ac')} />
        </CheckboxField>
        <CheckboxField
          secili={taslak?.analitik ?? false}
          onDegis={(analitik) => setTaslak((t) => (t ? { ...t, analitik } : t))}
          style={GRUP_SATIRI}
        >
          <GrupMetni ad={m('cz2.g-analitik')} aciklama={m('cz2.g-analitik-ac')} />
        </CheckboxField>
        <CheckboxField
          secili={taslak?.pazarlama ?? false}
          onDegis={(pazarlama) => setTaslak((t) => (t ? { ...t, pazarlama } : t))}
          style={GRUP_SATIRI}
        >
          <GrupMetni ad={m('cz2.g-pazarlama')} aciklama={m('cz2.g-pazarlama-ac')} />
        </CheckboxField>
      </Panel>
    </>
  )
}
