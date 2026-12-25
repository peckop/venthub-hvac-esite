import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import YazilarSayfasi from './page'

/** TSR-262: panel › Yazılar (okuma). Ağ yok: Supabase ve kapı sahte. Oturumlu çizim ölçümü yapılmadı (#3733 ölçüm yolu). */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const secilenKolonlar = vi.hoisted(() => ({ deger: '' }))
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

interface Yanit {
  data: unknown
  error: { code?: string } | null
}

function sahteIstemci(yanit: Yanit) {
  return {
    from: (tablo: string) => ({
      select: (kolonlar: string) => {
        secilenKolonlar.deger = `${tablo}:${kolonlar}`
        return { order: async () => yanit }
      },
    }),
  }
}

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir. */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseBul(dugum: ReactNode): ReactElement<{ fallback?: ReactNode }> | null {
  if (!isValidElement(dugum)) return null
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) return el
  for (const c of Children.toArray(el.props.children)) {
    const r = suspenseBul(c)
    if (r !== null) return r
  }
  return null
}

const Y = (kod: string, baslik: string, ek: Record<string, unknown> = {}) => ({
  id: `id-${kod}`,
  kod,
  baslik_tr: baslik,
  baslik_en: `${baslik} EN`,
  slug_en: `${kod}-en`,
  durum: 'yayinda',
  raf: 'verimlilik',
  guncelleme_tarihi: '2026-03-04',
  yayin_tarihi: null,
  ...ek,
})

async function ac(yanit: Yanit, lang = 'tr') {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(yanit))
  render(await coz(await YazilarSayfasi({ params: Promise.resolve({ lang }) })))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  secilenKolonlar.deger = ''
})
afterEach(() => cleanup())

describe('yazılar sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(YazilarSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ data: [], error: null }, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde; başlık ve not hemen gelir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci({ data: [], error: null }))
    const el = await YazilarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    const sinir = suspenseBul(el)
    expect(sinir).not.toBeNull()
    render(<>{sinir?.props.fallback}</>)
    expect(screen.getByLabelText('Katalog yükleniyor…')).toBeTruthy()
  })

  it('dolu: başlık, not, satır alanları (ad, durum, konu, tarih, dil durumu, kod); kaynak kolonu seçilmez', async () => {
    await ac({ data: [Y('a-yazi', 'Alfa'), Y('b-yazi', 'Beta', { baslik_en: null, raf: 'konfor', guncelleme_tarihi: null, yayin_tarihi: '2026-01-02' })], error: null })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yazılar')
    expect(document.querySelector('[data-yalniz-yayinda]')?.textContent).toContain('yalnız yayındaki yazılar')
    const panelde = document.querySelector('[data-panelde-yazilanlar]')
    expect(panelde?.textContent).toContain('Panelde yazılanlar')
    expect(panelde?.textContent).toContain('Henüz açık değil')
    expect(panelde?.textContent).not.toMatch(/\b0\b|yok/i)
    expect(secilenKolonlar.deger).toContain('icerik_yazi:')
    expect(secilenKolonlar.deger).not.toContain('kaynak')
    const alfa = document.querySelector('[data-yazi="a-yazi"]')
    expect(alfa?.textContent).toContain('Alfa')
    expect(alfa?.textContent).toContain('Yayında')
    expect(alfa?.textContent).toContain('güncellendi 04.03.2026')
    expect(alfa?.textContent).toContain('TR · EN')
    const beta = document.querySelector('[data-yazi="b-yazi"]')
    expect(beta?.textContent).toContain('güncellendi 02.01.2026')
    expect(beta?.textContent).toContain('EN eksik')
    expect(beta?.querySelector('[data-dil-durumu]')?.getAttribute('data-dil-durumu')).toBe('eksik')
  })

  it('sıra: tarihe göre yeniden eskiye', async () => {
    await ac({ data: [Y('eski', 'Eski', { guncelleme_tarihi: '2025-01-01' }), Y('yeni', 'Yeni', { guncelleme_tarihi: '2026-05-05' })], error: null })
    const kodlar = Array.from(document.querySelectorAll('[data-yazi]')).map((e) => e.getAttribute('data-yazi'))
    expect(kodlar).toEqual(['yeni', 'eski'])
  })

  it('Yeni yazı devre dışı ve "Henüz açık değil"; Kaydet çubuğu yok (liste kipi)', async () => {
    await ac({ data: [Y('a-yazi', 'Alfa')], error: null })
    const d = screen.getByRole('button', { name: 'Yeni yazı' }) as HTMLButtonElement
    expect(d.disabled).toBe(true)
    expect(d.getAttribute('title')).toBe('Henüz açık değil')
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
  })

  it('arama ad, kod ve konu adı üzerinde süzer; eşleşme yoksa boş metin', async () => {
    await ac({ data: [Y('a-yazi', 'Alfa'), Y('b-yazi', 'Beta', { raf: 'guvenlik' })], error: null })
    const kutu = screen.getByLabelText('Başlık ya da kod')
    fireEvent.change(kutu, { target: { value: 'b-yazi' } })
    expect(document.querySelectorAll('[data-yazi]')).toHaveLength(1)
    fireEvent.change(kutu, { target: { value: 'güvenlik' } })
    expect(document.querySelector('[data-yazi="b-yazi"]')).not.toBeNull()
    fireEvent.change(kutu, { target: { value: 'yok-boyle-bir-sey' } })
    expect(screen.getByText('Aramanıza uyan yazı yok.')).toBeTruthy()
  })

  it('EN: başlık, durum ve konu adı İngilizce', async () => {
    await ac({ data: [Y('a-yazi', 'Alfa', { durum: 'arsiv' })], error: null }, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Articles')
    expect(document.querySelector('[data-yazi="a-yazi"]')?.textContent).toContain('Archived')
  })

  it('okunamadı ve yetkisiz ayrı uyarıdır; ayrıştırılamayan satır bütün listeyi okunamadı yapar', async () => {
    await ac({ data: null, error: { code: 'XX000' } })
    expect(screen.getByRole('alert').textContent).toBe('Liste okunamadı.')
    cleanup()
    await ac({ data: null, error: { code: '42501' } })
    expect(screen.getByRole('alert').textContent).toBe('Bu listeyi görme yetkiniz yok.')
    cleanup()
    await ac({ data: [Y('a-yazi', 'Alfa'), { id: 'x', kod: 'bozuk' }], error: null })
    expect(screen.getByRole('alert').textContent).toBe('Liste okunamadı.')
    expect(document.querySelector('[data-yazi]')).toBeNull()
  })
})
