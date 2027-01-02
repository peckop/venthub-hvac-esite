import { cleanup, render, screen, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'

import PanelOlcumOrtakListeler from './page'

/**
 * URN-413 B (OL-23, OL-24): Ortak listeler ÖLÇÜM yolu. Ağ yok: sahte istemci, sabit örnek veri; üretim kapısı ve gerçek istemci içe alınmaz.
 * Dolu hâl: birim kartında prototip BIRIM0'ın 13 birimi (biri pasif, biri 12 kayıtta kullanımda), TRY yerel, yedek kartı firma sahibine; `?bos=1`: birim kartı "Liste boş.".
 */
const durum = vi.hoisted(() => ({ host: 'localhost:3000' as string | null }))
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (ad: string) => (ad === 'host' ? durum.host : null) }),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}))

beforeEach(() => {
  durum.host = 'localhost:3000'
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('VENTHUB_OLCUM_PANEL', '1')
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const ac = async (sorgu: Record<string, string> = {}, lang = 'tr') => render(await coz(await PanelOlcumOrtakListeler({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })))
const birimKarti = (): HTMLElement => document.querySelector('[data-ol-kart="birim"]') as HTMLElement

describe('Ortak listeler ölçüm yolu', () => {
  it('kilitler kapalıyken (üretim, yanlış host) 404; geçersiz dil 404', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    await expect(PanelOlcumOrtakListeler({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    vi.stubEnv('NODE_ENV', 'development')
    durum.host = 'yeni.venthub.com.tr'
    await expect(PanelOlcumOrtakListeler({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    durum.host = 'localhost:3000'
    await expect(PanelOlcumOrtakListeler({ params: Promise.resolve({ lang: 'de' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('dolu hâl: beş kart sırayla, birim kartında BIRIM0 13 birim; biri pasif, biri 12 kayıtta kullanımda; tam sayı işaretleri prototiptekiyle aynı', async () => {
    await ac()
    // Gerçek sayfayla AYNI ortak liste kalıbı (ListeSayfasi): başlık ve kırıntı ölçüm yolunun kökünde.
    expect(document.querySelector('main#icerik h1')?.textContent).toBe('Ortak listeler')
    expect(screen.getByRole('link', { name: /Ana sayfa/ }).getAttribute('href')).toBe('/tr/panel-olcum')
    expect(document.querySelector('nav')).toBeNull()
    expect(Array.from(document.querySelectorAll('[data-ol-kart]')).map((k) => k.getAttribute('data-ol-kart'))).toEqual(['odeme', 'teslim', 'birim', 'para', 'proje'])
    const satirlar = Array.from(birimKarti().querySelectorAll<HTMLElement>('[data-ol-satir]'))
    expect(satirlar).toHaveLength(13)
    expect(satirlar.map((s) => s.getAttribute('data-kod')).sort()).toEqual(['adet', 'goturu', 'gun', 'kg', 'kutu', 'litre', 'm2', 'm3', 'metre', 'paket', 'saat', 'set', 'takim'])
    const pasif = satirlar.filter((s) => (within(s).getByLabelText('Pasif') as HTMLInputElement).checked)
    expect(pasif.map((s) => s.getAttribute('data-kod'))).toEqual(['paket'])
    const tam = satirlar.filter((s) => (within(s).getByLabelText('Tam sayı') as HTMLInputElement).checked).map((s) => s.getAttribute('data-kod'))
    expect(tam.sort()).toEqual(['adet', 'goturu', 'kutu', 'paket', 'set', 'takim'])
    const kullanimda = satirlar.filter((s) => within(s).queryByText('12 kayıtta kullanılıyor') !== null)
    expect(kullanimda.map((s) => s.getAttribute('data-kod'))).toEqual(['adet'])
    expect(within(kullanimda[0] as HTMLElement).queryByRole('button', { name: 'Sil' })).toBeNull()
    const kullanilmayan = satirlar.find((s) => s.getAttribute('data-kod') === 'paket') as HTMLElement
    expect((within(kullanilmayan).getByRole('button', { name: 'Sil' }) as HTMLButtonElement).disabled).toBe(true)
    expect(birimKarti().querySelectorAll('[data-ol-kullanim]')).toHaveLength(13)
    expect(within(birimKarti()).getAllByText('Kullanılmıyor')).toHaveLength(12)
    // ad sözlükteki birim adıdır ve ALAN içindedir
    expect((within(birimKarti().querySelector('[data-kod="m2"]') as HTMLElement).getByLabelText('Ad') as HTMLInputElement).value).toBe('m²')
    expect((within(birimKarti().querySelector('[data-kod="goturu"]') as HTMLElement).getByLabelText('Ad') as HTMLInputElement).value).toBe('götürü')
  })

  it('dolu hâl: TRY yerel rozeti, yedek kartı firma sahibine (yetki metni yok), bütün yazma kontrolleri devre dışı', async () => {
    await ac()
    expect(within(document.querySelector('[data-ol-kart="para"] [data-kod="TRY"]') as HTMLElement).getByText('Yerel para')).toBeTruthy()
    const yedek = document.querySelector('[data-ol-yedek]') as HTMLElement
    expect(yedek).not.toBeNull()
    expect(yedek.querySelector('[data-ol-yd-yetki]')).toBeNull()
    for (const k of Array.from(document.querySelectorAll<HTMLInputElement | HTMLButtonElement>('main#icerik input, main#icerik button'))) expect(k.matches(':disabled') || k.getAttribute('aria-disabled') === 'true', k.outerHTML.slice(0, 120)).toBe(true)
  })

  it('İngilizce: aynı gövde, İngilizce metin', async () => {
    await ac({}, 'en')
    expect(document.querySelector('h1')?.textContent).toBe('Common lists')
    expect((within(birimKarti().querySelector('[data-kod="adet"]') as HTMLElement).getByLabelText('Name') as HTMLInputElement).value).toBe('piece')
    expect(within(birimKarti()).getByText(sozluk('en')['ol.kullanimda-n'].replace('{n}', '12'))).toBeTruthy()
  })

  it('?bos=1: ölçü birimi kartı "Liste boş."; öbür dört kart sabit listelerini çizer; yedek kartı yine var', async () => {
    await ac({ bos: '1' })
    expect(within(birimKarti()).getByText('Liste boş.')).toBeTruthy()
    expect(birimKarti().querySelector('[data-ol-satir]')).toBeNull()
    expect(birimKarti().querySelector('[data-ol-yeni]')).not.toBeNull()
    const sayi = (tur: string): number => document.querySelectorAll(`[data-ol-kart="${tur}"] [data-ol-satir]`).length
    expect([sayi('odeme'), sayi('teslim'), sayi('para'), sayi('proje')]).toEqual([5, 11, 3, 15])
    expect(document.querySelector('[data-ol-yedek]')).not.toBeNull()
  })

  it('yalnız bos=1 boştur: bos=0 ve bos=true örnek veri demektir', async () => {
    for (const bos of ['0', 'true']) {
      await ac({ bos })
      expect(birimKarti().querySelectorAll('[data-ol-satir]')).toHaveLength(13)
      cleanup()
    }
  })
})
