'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { Button } from '../ds/button/Button'
import { CheckboxField } from '../ds/form/CheckboxField'
import { Panel } from '../ds/surface/Panel'
import { ALT_SEKME_YUKSEKLIGI } from './alt-yigin'
import {
  CEREZ_DEGISTI_OLAYI,
  CEREZ_SERIT_SURESI,
  hamOku,
  kayitCoz,
  secimYaz,
  seritHamOku,
  seritKapat,
  type CerezSecimi,
  type CerezSeritKaynagi,
} from './cerez-kayit'
import { CEREZ_AC_OLAYI } from './cerez-olayi'
import { useMobil } from './mobil-mi'

/**
 * Sunucu anlık görüntüsü: depo bilinmez, şerit kapanmamış sayılır; şerit sunucu HTML'inde GELİR (ALT-375: ilk ekranında görsel olmayan
 * sayfada en büyük öğe olduğu için hidrasyona kadar beklemesi LCP'yi 7,1 sn'ye çıkarıyordu). İlk istemci çıktısı sunucuyla aynıdır; şeridi
 * görmüş ziyaretçide şerit ilk boyamadan önce `cerez-bandi-kok.tsx` betiğiyle gizlenir, hidrasyondan sonra bileşen onu kaldırır.
 */
const SUNUCU = ' sunucu'
const VARSAYILAN_SECIM: CerezSecimi = { islevsel: false }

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

/* Pencere düğmeleri: düğme boyu 44, iki eşit sütun, 1 px koyu kenar. Eşit ağırlık korunur. */
const DUGME_BOYU = {
  minHeight: 'var(--hedef-min)',
  height: 'var(--hedef-min)',
  border: 'var(--cizgi-ince) solid hsl(var(--text-strong))',
  color: 'hsl(var(--text-strong))',
  background: 'hsl(var(--surface-card))',
  fontSize: 'var(--size-body)',
  padding: '0 var(--bosluk-16)',
} as const
/** Tercihler penceresi grup satırı (prototip katalog.js çerez penceresi): üstte ince çizgi, 12 px dolgu. */
const GRUP_SATIRI = { borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', padding: 'var(--bosluk-12) 0' } as const

/** Şerit metni: prototip 15 px / 21 px (satır 1,4), ağırlık 400. */
const SERIT_METNI: CSSProperties = { margin: 0, flex: '1 1 auto', minWidth: 0, lineHeight: 1.4 }
const POLITIKA_BAGLANTISI: CSSProperties = { color: 'hsl(var(--text-strong))', fontWeight: 600, textDecoration: 'underline', whiteSpace: 'nowrap' }

/** Köşe her genişlikte 16 px (prototip); iç boşluk 8 / 8 / 8 / 16. */
const SERIT_GOVDESI: CSSProperties = {
  boxSizing: 'border-box',
  borderRadius: 'var(--bosluk-16)',
  paddingTop: 'var(--bosluk-8)',
  paddingRight: 'var(--bosluk-8)',
  paddingBottom: 'var(--bosluk-8)',
  paddingLeft: 'var(--bosluk-16)',
  maxWidth: '820px',
}
const SERIT_MASAUSTU: CSSProperties = { ...SERIT_GOVDESI, left: 'var(--bosluk-24)', bottom: 'var(--bosluk-24)' }
/**
 * Telefon: iki yandan 8 px; alt sekme çubuğunun (ve varsa kıyas tepsisinin) üstünde, kabuğun `--alt-yigin` ölçüsü (içinde zaten 10 px nefes var; prototip çubuğun üst kenarı + 8 px koyar, 2 px fark sayılmaz). Değişken kabuk
 * bağlanınca yazılır; ondan önce (sunucu HTML'i) alt sekme çubuğu yüksekliği varsayılır, yani şerit yerinden oynamaz (CLS 0).
 */
const SERIT_TELEFON: CSSProperties = { ...SERIT_GOVDESI, left: 'var(--bosluk-8)', right: 'var(--bosluk-8)', bottom: `var(--alt-yigin, ${ALT_SEKME_YUKSEKLIGI}px)` }

/** Şerit açıkken sayfa sonunda içerik örtülmesin: gövde alt dolgusuna şerit yüksekliği + 16 px eklenir, kapanınca geri alınır. */
const GOVDE_PAYI = 16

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
 * Çerez bilgi şeridi + "Tercihler" penceresi (ALT-488, OPS-989). Şerit yalnız bilgi verir: tek cümle + politika bağlantısı + × (kabul, reddet,
 * tamam düğmesi yok). 15 sn sonra kendiliğinden kapanır; üstüne gelince, odaktayken ve sekme gizliyken sayaç durur. Kapanınca (süre, ×,
 * politika, tercih) bayrak yazılır ve şerit bir daha çıkmaz; sessizlik İşlevsel'i AÇMAZ. Tercih penceresi (altbilgideki "Çerez tercihleri")
 * yalnız Zorunlu (kilitli) ve İşlevsel (varsayılan kapalı) gruplarını gösterir; "Reddet" ve "Kabul" eşit ağırlıktadır.
 * Analitik eklenirse bu şerit yerine izin soran banda geçilir.
 */
export function CerezBandi({ metin, politikaHref }: CerezBandiProps) {
  const seritHam = useSyncExternalStore(abone, seritHamOku, () => SUNUCU)
  /** Bayrak yazılamasa (gizli kip) bile şerit bu sayfa ömrü boyunca bir daha çizilmez. */
  const [kapatildi, setKapatildi] = useState(false)
  const [taslak, setTaslak] = useState<CerezSecimi | null>(null)
  const seritRef = useRef<HTMLElement>(null)
  const mobil = useMobil()
  const m = (anahtar: string) => metin[anahtar] ?? anahtar

  const goster = !kapatildi && (seritHam === SUNUCU || seritHam === null)

  function kapat(kaynak: CerezSeritKaynagi) {
    setKapatildi(true)
    seritKapat(kaynak)
  }

  // Altbilgideki "Çerez tercihleri": şerit tamamlanmış sayılır, tercih penceresi açılır (şerit geri GELMEZ).
  useEffect(() => {
    const ac = () => {
      setKapatildi(true)
      seritKapat('tercih')
      setTaslak(kayitCoz(hamOku()) ?? VARSAYILAN_SECIM)
    }
    window.addEventListener(CEREZ_AC_OLAYI, ac)
    return () => window.removeEventListener(CEREZ_AC_OLAYI, ac)
  }, [])

  // Kendiliğinden kapanma: üstüne gelince, odakta ve sekme gizliyken durur; ayrılınca kalan süreyle (en az 1 sn) sürer.
  useEffect(() => {
    const oge = seritRef.current
    if (!goster || oge === null) return
    let kalan = CEREZ_SERIT_SURESI
    let basladi = 0
    let zaman: number | null = null
    let ustunde = false
    let odakta = false
    const dur = () => {
      if (zaman === null) return
      window.clearTimeout(zaman)
      zaman = null
      kalan = Math.max(1000, kalan - (Date.now() - basladi))
    }
    const basla = () => {
      if (zaman !== null) return
      basladi = Date.now()
      zaman = window.setTimeout(() => {
        zaman = null
        setKapatildi(true)
        seritKapat('sure')
      }, kalan)
    }
    const degerlendir = () => (ustunde || odakta || document.hidden ? dur() : basla())
    // Dokunmatikte sahte mouseenter (dokunuşun ardından) sayacı sonsuza dek durdurmasın: üstüne gelme yalnız gerçek fare (hover) olan cihazda sayılır.
    const fareVar = typeof window.matchMedia !== 'function' || window.matchMedia('(hover: hover)').matches
    const girdi = () => {
      if (!fareVar) return
      ustunde = true
      degerlendir()
    }
    const cikti = () => {
      ustunde = false
      degerlendir()
    }
    const odaga = () => {
      odakta = true
      degerlendir()
    }
    const odaktan = (olay: FocusEvent) => {
      odakta = olay.relatedTarget instanceof Node && oge.contains(olay.relatedTarget)
      degerlendir()
    }
    oge.addEventListener('mouseenter', girdi)
    oge.addEventListener('mouseleave', cikti)
    oge.addEventListener('focusin', odaga)
    oge.addEventListener('focusout', odaktan)
    document.addEventListener('visibilitychange', degerlendir)
    degerlendir()
    return () => {
      if (zaman !== null) window.clearTimeout(zaman)
      oge.removeEventListener('mouseenter', girdi)
      oge.removeEventListener('mouseleave', cikti)
      oge.removeEventListener('focusin', odaga)
      oge.removeEventListener('focusout', odaktan)
      document.removeEventListener('visibilitychange', degerlendir)
    }
  }, [goster])

  // Sayfa sonunda içerik örtülmesin: şerit açıkken gövde alt dolgusu şerit yüksekliği + 16 px artar, kapanınca özgün değere döner.
  useEffect(() => {
    const oge = seritRef.current
    if (!goster || oge === null) return
    const govde = document.body
    const ozgun = govde.style.paddingBottom
    const ilk = Number.parseFloat(window.getComputedStyle(govde).paddingBottom) || 0
    const yerlestir = () => {
      govde.style.paddingBottom = `${ilk + Math.ceil(oge.getBoundingClientRect().height) + GOVDE_PAYI}px`
    }
    yerlestir()
    window.addEventListener('resize', yerlestir)
    return () => {
      window.removeEventListener('resize', yerlestir)
      govde.style.paddingBottom = ozgun
    }
  }, [goster, mobil])

  function sec(secim: CerezSecimi) {
    secimYaz(secim)
    setTaslak(null)
  }

  return (
    <>
      {goster ? (
        <section
          ref={seritRef}
          aria-label={m('cz2.baslik')}
          data-kabuk-cerez=""
          style={mobil ? SERIT_TELEFON : SERIT_MASAUSTU}
          className="fixed z-50 flex items-center gap-bosluk-12 border border-border-hairline bg-surface-card shadow-overlay"
        >
          <p className="text-body-small text-text-body" style={SERIT_METNI}>
            {m('cz2.band')}{' '}
            {politikaHref ? (
              <a href={politikaHref} data-cerez-eylem="politika" style={POLITIKA_BAGLANTISI} onClick={() => kapat('politika')}>
                {m('cz2.politika')}
              </a>
            ) : null}
          </p>
          <Button tur="kapat" data-cerez-eylem="kapat" onClick={() => kapat('kapat')}>
            {m('cz2.kapat')}
          </Button>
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
        <CheckboxField secili={taslak?.islevsel ?? false} onDegis={(islevsel) => setTaslak((t) => (t ? { ...t, islevsel } : t))} style={GRUP_SATIRI}>
          <GrupMetni ad={m('cz2.g-islevsel')} aciklama={m('cz2.g-islevsel-ac')} />
        </CheckboxField>
        <div data-cerez-eylem="" className="grid grid-cols-2 gap-grid" style={{ paddingTop: 'var(--bosluk-12)' }}>
          <Button tur="cerceveli" tam style={DUGME_BOYU} onClick={() => sec({ islevsel: false })}>
            {m('cz2.reddet')}
          </Button>
          <Button tur="cerceveli" tam style={DUGME_BOYU} onClick={() => sec({ islevsel: true })}>
            {m('cz2.kabul')}
          </Button>
        </div>
      </Panel>
    </>
  )
}
