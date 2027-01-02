'use client'

import { useEffect } from 'react'
import type { CSSProperties, ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'

import { useDarEkran } from '../liste/dar-ekran'
import type { FirmaMetni } from './firma-metin'

/**
 * Ayar sayfası kabuğu (TSR-288; prototip PanelShell `kalip="ayar"`): başlık satırı (kırıntı + `PageTitle`, jeton `--sayfa-baslik-*`: 22 px, 700, satır 1.3) ve ALTTA yapışık kayıt çubuğu.
 * Başlık satırı Ürünler listesiyle (`ListeSayfasi`) aynı kalıptır (prototip PanelShell kırıntılı başlık, bundle.js 48781-48935): masaüstünde başlıkla AYNI satırda "Ana sayfa /",
 * telefonda 44x44 ‹ geri oku; alt satır başlık satırının ALTINDA, soldan (prototip `altAyri`, 68ch). Başlığın sağında Kaydet / Vazgeç YOKTUR (düğmeler çubuktadır).
 * `main`'de `data-gf-kabuk` YOKTUR: `tokens/panel.css` 107 o işaretle başlığı `--size-h2`'ye (20 px) indirir; prototipte ayar başlığı 22 px'tir (`--sayfa-baslik-boy`, `panel-gorunum.css` 53).
 * Kayıt çubuğu prototipteki gibi yalnız `kayit` verilmişse ve değişiklik (ya da kayıt sürüyor / hata) varken çizilir; boştayken HİÇBİR ŞEY çizilmez. Çubuk lacivert şerittir:
 * sol yanda `role="status"` durum yazısı, sağda Vazgeç (sade, koyu zemin) ve Kaydet (ana; sayfanın tek dolu düğmesi). Hata `role="alert"` ile çubuğun içinde, danger zeminli
 * etiket olarak çizilir. `kayit` verilmezse (okuma sayfası) çubuk yoktur. Durum bileşeni değildir (durum çağıranda).
 * Panel layout'u zaten `<main>` sarmaz: gövde `id="icerik"` ana bölgesidir (atlama bağlantısı hedefi).
 */
export interface AyarKayitBaglantisi {
  /** Kaydedilmemiş değişiklik var mı. */
  kirli: boolean
  kaydediliyor: boolean
  /** Durum yazısının sözlük anahtarı (`ma.degisti`, `pk.kaydediliyor`, …). */
  durum: string
  /** Kırmızı hata etiketi: sözlük anahtarı + isteğe bağlı eylem (örn. Yenile). */
  hata: { anahtar: string; eylem?: { ad: string; onClick: () => void } } | null
  onKaydet: () => void
  onVazgec: () => void
}

/** Ana sayfa kırıntısı ve telefon geri oku (`ListeKirintisi` ile aynı üç alan; metinler çağıranın sözlükten verdiği dizgilerdir). */
export interface AyarKirintisi {
  /** "Ana sayfa": masaüstünde başlığın solunda "Ana sayfa /". */
  ad: string
  /** Panel ana sayfası adresi (üretimde `/<dil>/panel`, ölçüm yolunda `/<dil>/panel-olcum`). */
  adres: string
  /** Telefondaki ‹ okunun erişilebilir adı ("Geri: Ana sayfa"). */
  geriAd: string
}

export interface AyarKabuguProps {
  baslik: string
  alt: string
  /** Verilmezse kırıntı ve geri oku çizilmez (başlık tek başına). */
  kirinti?: AyarKirintisi
  /** `data-sayfa` değeri (ölçüm ve test seçicisi). */
  sayfa: string
  metin: FirmaMetni
  kayit?: AyarKayitBaglantisi
  children: ReactNode
}

/** Kırıntı yazısı başlıkla aynı yazıdır (prototip: "kırıntı başlıkla aynı boyda"); letter-spacing yok. */
const KIRINTI_YAZISI: CSSProperties = {
  fontFamily: 'var(--font-baslik)',
  fontSize: 'var(--sayfa-baslik-boy, var(--size-h1))',
  fontWeight: 'var(--sayfa-baslik-agirlik, var(--weight-h1))',
  letterSpacing: 'normal',
  lineHeight: 'var(--sayfa-baslik-satir, 1.1)',
}

/** Prototip kayıt çubuğu (bundle.js PanelShell `data-panel-kayit`): masaüstünde kabuk altından 16 yukarıda yapışık, telefonda güvenli alanla 12. */
const CUBUK_STILI: CSSProperties = {
  position: 'sticky',
  zIndex: 30,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'var(--bosluk-8) var(--bosluk-12)',
  padding: 'var(--bosluk-10) var(--bosluk-12) var(--bosluk-10) var(--bosluk-20)',
  background: 'hsl(var(--primary-navy))',
  color: 'hsl(var(--text-on-dark))',
  borderRadius: 'var(--radius-kart)',
}

/** Telefonda kayıt çubuğu açıkken alt gezinme iner, çubuk onun yerine geçer (prototip PanelShell: html[data-vh-kayit]); yoksa çubuk alt menünün arkasında kalıp Kaydet'e dokunulamaz. */
const ALT_GEZINME_INER = 'html[data-vh-kayit] [data-erp-alt-nav]{transform:translateY(calc(100% + var(--bosluk-24) + env(safe-area-inset-bottom,0px)));visibility:hidden;pointer-events:none}'

export function AyarKabugu({ baslik, alt, kirinti, sayfa, metin, kayit, children }: AyarKabuguProps): ReactNode {
  const dar = useDarEkran()
  const M = (k: string): string => metin[k] ?? ''
  const cubukVar = kayit !== undefined && (kayit.kirli || kayit.kaydediliyor || kayit.hata !== null)
  const altGezinmeIner = dar && cubukVar
  useEffect(() => {
    if (!altGezinmeIner) return undefined
    const kok = document.documentElement
    kok.setAttribute('data-vh-kayit', '')
    return () => kok.removeAttribute('data-vh-kayit')
  }, [altGezinmeIner])
  return (
    <main
      id="icerik"
      data-sayfa={sayfa}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', padding: dar ? '0 var(--bosluk-16) var(--bosluk-40)' : '0 var(--bosluk-24) var(--bosluk-40)' }}
    >
      <div data-panel-sayfa-ust="" style={{ paddingTop: dar ? 'var(--bosluk-10)' : 'var(--bosluk-12)', marginBottom: 'var(--bosluk-8)' }}>
        <div data-ayar-baslik="" style={{ display: 'flex', alignItems: dar ? 'center' : 'baseline', minWidth: 0 }}>
          {kirinti === undefined ? null : dar ? (
            <a
              href={kirinti.adres}
              aria-label={kirinti.geriAd}
              style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 'var(--hedef-dokunma, 44px)', height: 'var(--hedef-dokunma, 44px)', marginInlineStart: 'calc(-1 * var(--bosluk-10))', marginInlineEnd: 'var(--bosluk-4)', marginBlockEnd: 'var(--bosluk-4)' /* prototip: ok blok merkezinden 2 px yukarıda (y133,1) */, fontSize: 'var(--bosluk-28, 28px)', lineHeight: 1, borderRadius: 'var(--radius-kucuk)', color: 'hsl(var(--primary-navy))', textDecoration: 'none' }}
            >
              <span aria-hidden="true">‹</span>
            </a>
          ) : (
            <a href={kirinti.adres} aria-label={kirinti.geriAd} style={{ ...KIRINTI_YAZISI, flex: 'none', marginInlineEnd: 'var(--bosluk-6)', borderRadius: 'var(--radius-kucuk)', color: 'hsl(var(--text-strong))', textDecoration: 'none', whiteSpace: 'nowrap' }}>
              {kirinti.ad}
              <span aria-hidden="true"> /</span>
            </a>
          )}
          {/* Telefonda alt yazı okla AYNI blokta, başlığın altındadır (prototip: ok x6, blok x54, `items-center`); masaüstünde başlık satırının altında soldan başlar. */}
          <div style={{ flex: '1 1 0', minWidth: 0 }}>
            <PageTitle baslik={baslik} mobil={dar} />
            {/* Telefonda alt yazı başlıkla arasında 2 px (prototip: h1 y118,8 → alt y152); `PageTitle`'ın alt yazısı 6 px bırakır ve Ürünler de onu kullanır, o yüzden burada kendi paragrafı. */}
            {dar && alt !== '' ? (
              <p style={{ margin: 0, marginTop: 'var(--bosluk-2)', maxWidth: '68ch', fontSize: 'var(--size-body)', lineHeight: 1.55, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{alt}</p>
            ) : null}
          </div>
        </div>
        {dar || alt === '' ? null : (
          <p style={{ margin: 0, marginTop: 'var(--bosluk-6)', maxWidth: '68ch', fontSize: 'var(--size-body)', lineHeight: 1.55, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{alt}</p>
        )}
      </div>
      {children}
      {altGezinmeIner ? <style>{ALT_GEZINME_INER}</style> : null}
      {kayit === undefined || !cubukVar ? null : (
        <div
          role="region"
          aria-label={M('pn.kayit')}
          data-panel-kayit=""
          style={{ ...CUBUK_STILI, bottom: dar ? 'calc(var(--bosluk-12) + env(safe-area-inset-bottom, 0px))' : 'calc(var(--kabuk-alt, 0px) + var(--bosluk-16))' }}
        >
          <span role="status" data-durum-satiri={kayit.durum} style={{ flex: '1 1 200px', minWidth: 0, fontSize: 'var(--size-body-small)', fontWeight: 600 }}>
            {M(kayit.durum)}
          </span>
          {kayit.hata === null ? null : (
            <span
              role="alert"
              data-hata={kayit.hata.anahtar}
              style={{ display: 'inline-flex', alignItems: 'center', minHeight: 'var(--kontrol-32)', padding: '0 var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--status-danger))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-body-small)', fontWeight: 600, textWrap: 'pretty' }}
            >
              {M(kayit.hata.anahtar)}
            </span>
          )}
          {kayit.hata?.eylem === undefined ? null : (
            <Button tur="sade" koyuZemin onClick={kayit.hata.eylem.onClick}>
              {kayit.hata.eylem.ad}
            </Button>
          )}
          <Button tur="sade" koyuZemin disabled={kayit.kaydediliyor} onClick={kayit.onVazgec}>
            {M('tm.vazgec')}
          </Button>
          <Button tur="ana" disabled={kayit.kaydediliyor || !kayit.kirli} onClick={kayit.onKaydet} title={M('ks.ipucu-kaydet')}>
            {M('ma.kaydet')}
          </Button>
        </div>
      )}
    </main>
  )
}
