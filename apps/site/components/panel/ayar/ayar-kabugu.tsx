'use client'

import type { CSSProperties, ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'

import { useDarEkran } from '../liste/dar-ekran'
import { TELEFON_BASLIK } from '../plan-sayfa-kabi'
import type { FirmaMetni } from './firma-metin'

/**
 * Ayar sayfası kabuğu (TSR-288; prototip PanelShell `kalip="ayar"`): başlık satırı `PageTitle` (jeton `--sayfa-baslik-*`, 700 ağırlık) ve ALTTA yapışık kayıt çubuğu.
 * Başlığın üstünde kırıntı ve sağında Kaydet / Vazgeç YOKTUR (prototipte da yok: kırıntıyı kabuk verir, düğmeler çubuktadır).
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

export interface AyarKabuguProps {
  baslik: string
  alt: string
  /** `data-sayfa` değeri (ölçüm ve test seçicisi). */
  sayfa: string
  metin: FirmaMetni
  kayit?: AyarKayitBaglantisi
  children: ReactNode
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

export function AyarKabugu({ baslik, alt, sayfa, metin, kayit, children }: AyarKabuguProps): ReactNode {
  const dar = useDarEkran()
  const M = (k: string): string => metin[k] ?? ''
  const cubukVar = kayit !== undefined && (kayit.kirli || kayit.kaydediliyor || kayit.hata !== null)
  return (
    <main
      id="icerik"
      data-sayfa={sayfa}
      data-gf-kabuk=""
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', padding: dar ? '0 var(--bosluk-16) var(--bosluk-40)' : '0 var(--bosluk-24) var(--bosluk-40)' }}
    >
      <style>{TELEFON_BASLIK}</style>
      <div data-panel-sayfa-ust="">
        <PageTitle baslik={baslik} alt={alt} mobil={dar} />
      </div>
      {children}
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
