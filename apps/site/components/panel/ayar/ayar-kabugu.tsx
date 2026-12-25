import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'

import type { FirmaMetni } from './firma-metin'

/**
 * Ayar sayfası kabuğu (TSR-256; MA-1): kırıntı (Ayarlar › sayfa), başlık, alt satır, durum satırı ve Kaydet / Vazgeç.
 * `kayit` verilmezse (okuma sayfası) iki düğme de yerinde DEVRE DIŞIDIR ve "Henüz açık değil" açıklaması taşır (gizlenmez); durum her zaman "Kayıtlı".
 * `kayit` verilince düğmeler gerçektir: Kaydet yalnız kirliyken ve kaydedilmiyorken açıktır, Vazgeç değişiklikleri geri alır. K5: sayfanın tek dolu düğmesi Kaydet.
 * Durum bileşeni değildir (durum çağıranda); hata bandı `role="alert"` ile durum satırının altında çizilir.
 * Panel layout'u zaten `<main>` sarmaz: gövde `id="icerik"` ana bölgesidir (atlama bağlantısı hedefi).
 */
export interface AyarKayitBaglantisi {
  /** Kaydedilmemiş değişiklik var mı. */
  kirli: boolean
  kaydediliyor: boolean
  /** Durum satırının sözlük anahtarı (`ma.kayitli`, `ma.degisti`, `pk.kaydediliyor`, …). */
  durum: string
  /** Kırmızı hata bandı: sözlük anahtarı + isteğe bağlı eylem (örn. Yenile). */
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

export function AyarKabugu({ baslik, alt, sayfa, metin, kayit, children }: AyarKabuguProps): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const kaydetKapali = kayit === undefined || !kayit.kirli || kayit.kaydediliyor
  const vazgecKapali = kayit === undefined || (!kayit.kirli && kayit.hata === null) || kayit.kaydediliyor
  return (
    <main id="icerik" data-sayfa={sayfa} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <nav aria-label={M('pn.konum')}>
        <ol style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none', fontSize: 'var(--size-body-small)' }}>
          <li>{M('pn.ayarlar')}</li>
          <li aria-current="page">
            <span aria-hidden="true">{'› '}</span>
            {baslik}
          </li>
        </ol>
      </nav>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, overflowWrap: 'anywhere' }}>{baslik}</h1>
          <p style={{ margin: 0 }}>{alt}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <span role="status" data-durum-satiri={kayit?.durum ?? 'ma.kayitli'}>
            {M(kayit?.durum ?? 'ma.kayitli')}
          </span>
          <Button tur="ana" disabled={kaydetKapali} aria-disabled={kaydetKapali ? 'true' : undefined} title={kayit === undefined ? HAD : undefined} onClick={kayit?.onKaydet}>
            {M('ma.kaydet')}
          </Button>
          <Button tur="cerceveli" disabled={vazgecKapali} aria-disabled={vazgecKapali ? 'true' : undefined} title={kayit === undefined ? HAD : undefined} onClick={kayit?.onVazgec}>
            {M('tm.vazgec')}
          </Button>
        </div>
      </header>
      {kayit?.hata == null ? null : (
        <div role="alert" data-hata={kayit.hata.anahtar} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
          <p style={{ margin: 0, fontWeight: 600, color: 'hsl(var(--status-danger))' }}>{M(kayit.hata.anahtar)}</p>
          {kayit.hata.eylem === undefined ? null : (
            <Button tur="cerceveli" onClick={kayit.hata.eylem.onClick}>
              {kayit.hata.eylem.ad}
            </Button>
          )}
        </div>
      )}
      {children}
    </main>
  )
}
