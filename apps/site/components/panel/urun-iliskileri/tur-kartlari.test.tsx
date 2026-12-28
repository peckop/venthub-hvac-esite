import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'
import { ILISKI_ANAHTARLARI } from '@/lib/panel/urun-iliskileri/metin'
import { iliskiSayimlari } from '@/lib/panel/urun-iliskileri/sorgu'
import type { IliskiSatiri } from '@/lib/panel/urun-iliskileri/tipler'

import { TurKartlari } from './tur-kartlari'

/** URN-413 ÜI-3: beş tür kartı, prototip ızgarası, sayı ve etki satırı; veri yoksa sayı yerine "Henüz açık değil". */
afterEach(cleanup)

function metin(): Record<string, string> {
  const s: Readonly<Record<string, string>> = sozluk('tr')
  const m: Record<string, string> = {}
  for (const k of ILISKI_ANAHTARLARI) m[k] = s[k] ?? ''
  return m
}

const satir = (tur: IliskiSatiri['tur']): IliskiSatiri => ({ id: `a:b:${tur}`, kaynakKodu: 'A', kaynakAdTr: null, kaynakAdEn: null, hedefKodu: 'B', hedefAdTr: null, hedefAdEn: null, tur, sira: 0 })

describe('TurKartlari (ÜI-3)', () => {
  it('ızgara prototiptekidir: auto-fill, min(100%, 220px) (telefonda 220 px sabit taşmaz), boşluk token', () => {
    render(<TurKartlari sayimlar={iliskiSayimlari([])} metin={metin()} />)
    const izgara = document.querySelector('[data-iliski-turler] > div') as HTMLElement
    expect(izgara.style.gridTemplateColumns).toBe('repeat(auto-fill, minmax(min(100%, 220px), 1fr))')
    expect(izgara.style.gap).toBe('var(--bosluk-12)')
  })

  it('kart içi prototiptir (yan yana ölçüm): iç boşluk 6, etki satırı 1.5 satır aralığı ve gövde rengi, sayı gövde rengi ve tabular', () => {
    render(<TurKartlari sayimlar={iliskiSayimlari([])} metin={metin()} />)
    const kart = document.querySelector('[data-iliski-tur]') as HTMLElement
    expect(kart.style.gap).toBe('var(--bosluk-6)')
    const etki = kart.querySelector('p') as HTMLElement
    expect(etki.style.lineHeight).toBe('1.5')
    expect(etki.style.color).toBe('hsl(var(--text-body))')
    const sayi = kart.querySelector('[data-iliski-sayi]') as HTMLElement
    expect(sayi.style.color).toBe('hsl(var(--text-body))')
    expect(sayi.style.fontVariantNumeric).toBe('tabular-nums')
  })

  it('beş kart sırayla: aksesuar, zorunlu, alternatif, yedek, uyumsuz; her kartta sayı ("{n} ilişki") ve etki satırı', () => {
    render(<TurKartlari sayimlar={iliskiSayimlari([satir('aksesuar'), satir('aksesuar'), satir('uyumsuz')])} metin={metin()} />)
    const kartlar = Array.from(document.querySelectorAll('[data-iliski-tur]'))
    expect(kartlar.map((k) => k.getAttribute('data-iliski-tur'))).toEqual(['aksesuar', 'zorunlu', 'alternatif', 'yedek', 'uyumsuz'])
    expect(kartlar.map((k) => k.querySelector('[data-iliski-sayi]')?.textContent)).toEqual(['2 ilişki', '0 ilişki', '0 ilişki', '0 ilişki', '1 ilişki'])
    for (const k of kartlar) expect((k.querySelector('p')?.textContent ?? '').length).toBeGreaterThan(0)
  })

  it('sayım yokken (okunamadı ya da yetkisiz) sayı yerine "Henüz açık değil"; 0 çizilmez', () => {
    render(<TurKartlari sayimlar={null} metin={metin()} />)
    const sayilar = Array.from(document.querySelectorAll('[data-iliski-sayi]')).map((e) => e.textContent)
    expect(sayilar).toEqual(Array<string>(5).fill('Henüz açık değil'))
    expect(screen.queryByText('0 ilişki')).toBeNull()
  })
})
