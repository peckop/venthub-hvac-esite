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
/** URN-397: kiracı doğrulanmış belirteçten gelir; bu testte oturum sahte (kiracı var). */
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: async () => '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

interface Yanit {
  data: unknown
  error: { code?: string } | null
}

const istekler = vi.hoisted(() => ({ araliklar: [] as string[] }))

/** `yanit.data` dizi ise range'e göre dilimlenir (sayfalı tarama); hata varsa her sayfa o hatayı alır. */
function sahteIstemci(yanit: Yanit) {
  return {
    from: (tablo: string) => ({
      select: (kolonlar: string) => {
        secilenKolonlar.deger = `${tablo}:${kolonlar}`
        return {
          eq: () => ({
            order: () => ({
              range: async (bas: number, son: number) => {
                istekler.araliklar.push(`${bas}-${son}`)
                if (yanit.error !== null || !Array.isArray(yanit.data)) return yanit
                return { data: yanit.data.slice(bas, son + 1), error: null }
              },
            }),
          }),
        }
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
  istekler.araliklar = []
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
    // Prototip: sayfa alt metni, iki bölüm başlığı (h2) ve alt metinleri; ayrı bir üst not satırı yok (URN-400).
    expect(screen.getByText('Bilgi Merkezi yazılarını panelde yazın ya da sitedeki bir yazıyı panele alıp düzenleyin.')).toBeTruthy()
    expect(document.querySelector('[data-yalniz-yayinda]')).toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Panelde yazılanlar', 'Sitedeki yazılar'])
    expect(screen.getByText('Taslak ve yayındaki yazılar')).toBeTruthy()
    expect(screen.getByText(/Düzenlemek için seçin/)).toBeTruthy()
    const panelde = document.querySelector('[data-panelde-yazilanlar]')
    expect(panelde?.textContent).toContain('Panelde yazılanlar')
    expect(panelde?.textContent).toContain('yalnız yayındaki yazılar')
    expect(panelde?.textContent).not.toMatch(/\b0\b|yok/i)
    expect(secilenKolonlar.deger).toContain('icerik_yazi:')
    expect(secilenKolonlar.deger).not.toContain('kaynak')
    const alfa = document.querySelector('[data-yazi="a-yazi"]')
    expect(alfa?.textContent).toContain('Alfa')
    // Prototip satır biçimi: ad + alt satır "durum · kod · güncellendi gg.aa.yyyy · dil", sağda ›; tek bağlantı (çerçeveli kart ve durum düğmesi yok).
    expect(alfa?.textContent).toContain('Yayında · a-yazi · güncellendi 04.03.2026 · TR · EN')
    expect(alfa?.querySelectorAll('a')).toHaveLength(1)
    expect(alfa?.textContent).toContain('›')
    expect(alfa?.querySelector('button')).toBeNull()
    const beta = document.querySelector('[data-yazi="b-yazi"]')
    expect(beta?.textContent).toContain('Yayında · b-yazi · güncellendi 02.01.2026 · EN eksik')
  })

  it('sıra: tarihe göre yeniden eskiye', async () => {
    await ac({ data: [Y('eski', 'Eski', { guncelleme_tarihi: '2025-01-01' }), Y('yeni', 'Yeni', { guncelleme_tarihi: '2026-05-05' })], error: null })
    const kodlar = Array.from(document.querySelectorAll('[data-yazi]')).map((e) => e.getAttribute('data-yazi'))
    expect(kodlar).toEqual(['yeni', 'eski'])
  })

  it('Yeni yazı etkin ana düğme (prototip); yazma arka ucu yok: basılınca "Henüz açık değil", satıra basınca da; Kaydet çubuğu yok (liste kipi)', async () => {
    await ac({ data: [Y('a-yazi', 'Alfa')], error: null })
    const d = screen.getByRole('button', { name: 'Yeni yazı' }) as HTMLButtonElement
    expect(d.disabled).toBe(false)
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(d)
    expect(screen.getByRole('status').textContent).toBe('Henüz açık değil')
    cleanup()
    await ac({ data: [Y('a-yazi', 'Alfa')], error: null })
    fireEvent.click(document.querySelector('[data-yazi="a-yazi"] a') as HTMLElement)
    expect(screen.getByRole('status').textContent).toBe('Henüz açık değil')
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
  })

  it('arama kutusunun etiketi görünür ("Ara"), yer tutucusu "Başlık ya da kod"', async () => {
    await ac({ data: [Y('a-yazi', 'Alfa')], error: null })
    const kutu = screen.getByLabelText(/^Ara/) as HTMLInputElement /* FieldLabel görünmez ":" ayracını (aria-hidden) etiket metnine ekler */
    expect(kutu.placeholder).toBe('Başlık ya da kod')
    expect(screen.getByText('Ara')).toBeTruthy()
  })

  it('arama ad, kod ve konu adı üzerinde süzer; eşleşme yoksa boş metin', async () => {
    await ac({ data: [Y('a-yazi', 'Alfa'), Y('b-yazi', 'Beta', { raf: 'guvenlik' })], error: null })
    const kutu = screen.getByLabelText(/^Ara/)
    fireEvent.change(kutu, { target: { value: 'b-yazi' } })
    expect(document.querySelectorAll('[data-yazi]')).toHaveLength(1)
    fireEvent.change(kutu, { target: { value: 'güvenlik' } })
    expect(document.querySelector('[data-yazi="b-yazi"]')).not.toBeNull()
    fireEvent.change(kutu, { target: { value: 'yok-boyle-bir-sey' } })
    expect(screen.getByText('Aramanıza uyan yazı yok.')).toBeTruthy()
  })

  it('sayfalı tarama: 500\'den çok yazı eksiksiz gelir (1000 satır sessiz kesme yok)', async () => {
    const hepsi = Array.from({ length: 1203 }, (_, i) => Y(`yazi-${String(i).padStart(4, '0')}`, `Yazı ${i}`))
    await ac({ data: hepsi, error: null })
    expect(istekler.araliklar).toEqual(['0-499', '500-999', '1000-1499'])
    expect(document.querySelectorAll('[data-yazi]')).toHaveLength(1203)
  }, 30000)

  it('tam 500 satır: sonraki sayfa boş gelince biter, satır kaybı yok', async () => {
    await ac({ data: Array.from({ length: 500 }, (_, i) => Y(`yazi-${i}`, `Yazı ${i}`)), error: null })
    expect(istekler.araliklar).toEqual(['0-499', '500-999'])
    expect(document.querySelectorAll('[data-yazi]')).toHaveLength(500)
  })

  it('bir sayfa hata verirse yarım liste çizilmez: liste okunamadı', async () => {
    istemciFabrikasi.mockResolvedValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            order: () => ({
              range: async (bas: number) => (bas === 0 ? { data: Array.from({ length: 500 }, (_, i) => Y(`y-${i}`, `Y ${i}`)), error: null } : { data: null, error: { code: 'XX000' } }),
            }),
          }),
        }),
      }),
    })
    render(await coz(await YazilarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })))
    expect(screen.getByRole('alert').textContent).toBe('Liste okunamadı.')
    expect(document.querySelector('[data-yazi]')).toBeNull()
  })

  it('hiç yazı yoksa ayrı metin; arama sonuçsuzsa farklı metin', async () => {
    await ac({ data: [], error: null })
    expect(screen.getByText('Yayında yazı yok.')).toBeTruthy()
    expect(screen.queryByText('Aramanıza uyan yazı yok.')).toBeNull()
    cleanup()
    await ac({ data: [Y('a-yazi', 'Alfa')], error: null })
    fireEvent.change(screen.getByLabelText(/^Ara/),{ target: { value: 'zzz' } })
    expect(screen.getByText('Aramanıza uyan yazı yok.')).toBeTruthy()
    expect(screen.queryByText('Yayında yazı yok.')).toBeNull()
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
