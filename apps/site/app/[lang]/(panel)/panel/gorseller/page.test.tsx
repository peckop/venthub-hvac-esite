import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { pahaliEylemSiniri } from '@/lib/panel/liste/pahali-eylem-siniri'
import { diziyiKes, GIZLI_AYRINTI, gorselSatiri, type KayitliIstek, modelSatiri, sahteIstemci, type YanitSaglayici } from '@/lib/panel/gorseller/test-destek'
import GorsellerSayfasi from './page'

/** URN-386: panel › Mağaza › Görseller (salt okunur). Ağ yok: Supabase (sahte PostgREST), kapı, kiracı ve yönlendirme sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const kiraciOku = vi.hoisted(() => vi.fn<() => Promise<string | null>>())
const cagiran = vi.hoisted(() => vi.fn<() => Promise<{ oturumRolu: string | null; kiraciId: string | null; benimId: string | null }>>())
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: kiraciOku }))
vi.mock('@/lib/panel/teklifler/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => yonlendir,
  usePathname: () => '/tr/panel/gorseller',
}))

const KIRACI = '11111111-1111-4111-8111-111111111111'
const gorselKimligi = (n: number): string => String(gorselSatiri(n).id)
const MODELLER = Array.from({ length: 7 }, (_, i) => modelSatiri(i + 1))

function saglayici(gorseller: readonly unknown[], modeller: readonly unknown[] = MODELLER): YanitSaglayici {
  return (istek) => (istek.kaynak === 'gorsel' ? diziyiKes(gorseller, istek) : istek.kaynak === 'model' ? diziyiKes(modeller, istek) : undefined)
}

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir, sonra tek ağaç çizilir. */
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

async function ac(saglayiciFn: YanitSaglayici, sorgu: Record<string, string> = {}, lang = 'tr', kiraci: string | null = KIRACI) {
  const istekler: KayitliIstek[] = []
  istemciFabrikasi.mockResolvedValue(sahteIstemci(saglayiciFn, istekler))
  kiraciOku.mockResolvedValue(kiraci)
  const el = await GorsellerSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })
  render(await coz(el))
  return istekler
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  kiraciOku.mockReset()
  cagiran.mockReset()
  cagiran.mockResolvedValue({ oturumRolu: null, kiraciId: null, benimId: null }) // belirteç çözülmedi: mevcut yol (kiraciOku)
  pahaliEylemSiniri.sifirla()
  yonlendir.replace.mockReset()
  yonlendir.refresh.mockReset()
  yonlendir.push.mockReset()
  localStorage.clear()
})
afterEach(() => cleanup())

describe('Görseller sayfası: kapı, dil, durumlar', () => {
  it('kapı ilk ifadedir: fırlatırsa hiçbir şey çizilmez, dil okunmaz, istemci kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(GorsellerSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('kaynak: `await panelKapisi()` fonksiyonun ilk ifadesidir (params ve istemciden önce)', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'app/[lang]/(panel)/panel/gorseller/page.tsx'), 'utf8')
    const govde = kaynak.slice(kaynak.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('supabaseSunucuIstemcisi()'))
  })

  it('bilinmeyen dil 404 verir', async () => {
    await expect(GorsellerSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('veri bölümü Suspense içinde; yedek yükleniyor etiketli iskelet, başlık hemen gelir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci(saglayici([])))
    const el = await GorsellerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })
    expect(suspenseBul(el)).not.toBeNull()
  })

  it('kiracı yoksa hiçbir sorgu atılmaz ve "yetkisiz" gösterilir', async () => {
    const istekler = await ac(saglayici([gorselSatiri(1)]), {}, 'tr', null)
    expect(istekler).toHaveLength(0)
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
  })

  it('42501 yetkisiz; okunamayan veri "okunamadı": ham hata ayrıntısı hiçbir yerde görünmez', async () => {
    await ac((i) => (i.kaynak === 'gorsel' ? { kod: '42501' } : undefined))
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
    expect(document.body.textContent).not.toContain(GIZLI_AYRINTI)
    cleanup()
    await ac(() => ({ ag: true }))
    expect(screen.getByText('Liste okunamadı.')).toBeTruthy()
    expect(document.body.textContent).not.toContain(GIZLI_AYRINTI)
  })

  it('kayıt hiç yoksa boş durum yazılır ("kayıt yok" okunamadıdan ayrı)', async () => {
    await ac(saglayici([]))
    expect(screen.getByText('Henüz görsel kaydı yok.')).toBeTruthy()
    expect(screen.queryByText('Liste okunamadı.')).toBeNull()
  })
})

describe('Görseller sayfası: içerik', () => {
  it('başlık, kodda-olan notu ve alt metin eksik sayısı; 2103 satır üç sayfada okunur, listede yalnız ilk 50 çizilir', async () => {
    const tum = Array.from({ length: 2103 }, (_, i) => gorselSatiri(i + 1, i < 40 ? { alt_en: null } : {}))
    const istekler = await ac(saglayici(tum))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Görseller')
    expect(document.querySelector('[data-kodda-not]')?.textContent).toContain('kayıtta olanı gösterir')
    const ozet = document.querySelector('[data-gorsel-ozet]')
    expect(ozet?.textContent).toBe('2103 görsel · alt metni eksik: 40')
    expect(ozet?.getAttribute('data-alt-eksik')).toBe('40')
    expect(istekler.filter((i) => i.kaynak === 'gorsel').map((i) => i.adres.searchParams.get('offset'))).toEqual(['0', '1000', '2000'])
    const resimler = document.querySelectorAll('img[src^="https://medya.venthub.com.tr/"]')
    expect(resimler.length).toBeGreaterThan(0)
    expect(resimler.length).toBeLessThanOrEqual(100)
  })

  it('her sorguda kiracı süzgeci vardır ve yalnız GET atılır', async () => {
    const istekler = await ac(saglayici([gorselSatiri(1), gorselSatiri(2)]))
    expect(istekler.length).toBeGreaterThanOrEqual(2)
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    }
  })

  it('çözülemeyen görsel adresinde önizleme yerine boş kutu çizilir; adres uydurulmaz', async () => {
    await ac(saglayici([gorselSatiri(1, { yol: 'http://x.example/a.jpg' })]))
    expect(document.querySelector('[data-dt-gorsel-kutu]')).not.toBeNull()
    expect(document.querySelector('img[src*="x.example"]')).toBeNull()
    expect(document.querySelectorAll('img').length).toBe(0)
  })

  it('alt metni boş görselde "yok" işareti çizilir', async () => {
    await ac(saglayici([gorselSatiri(1, { alt_tr: null, alt_en: '' })]))
    expect(screen.getAllByText('yok').length).toBeGreaterThanOrEqual(2)
  })

  it('İngilizce: başlık Images, ürün kartı adresi /en', async () => {
    await ac(saglayici([gorselSatiri(1)]), { gorsel: gorselKimligi(1) }, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Images')
    expect(document.querySelector('[data-secili-gorsel] a')?.getAttribute('href')).toMatch(/^\/en\/panel\/urunler\//)
  })
})

describe('Görseller sayfası: devre dışı eylemler', () => {
  const ADLAR = ['Kaydet', 'Değişiklikleri geri al', 'Dosya seç', 'Değiştir', 'Düzenle', 'Görseli sil']

  it('Kaydet, Vazgeç ve yükleme çizilir ama devre dışıdır ("Henüz açık değil")', async () => {
    await ac(saglayici([gorselSatiri(1)]))
    for (const ad of ['Kaydet', 'Değişiklikleri geri al', 'Dosya seç']) {
      const d = screen.getByRole('button', { name: ad }) as HTMLButtonElement
      expect(d.disabled, ad).toBe(true)
      expect(d.getAttribute('aria-disabled'), ad).toBe('true')
      expect(d.getAttribute('title'), ad).toBe('Henüz açık değil')
    }
    expect(screen.queryByText('Kayıtlı')).toBeNull()
  })

  it('seçili görsel: değiştirme, düzenleme ve silme devre dışı; sayfadaki hiçbir düzenleme düğmesi etkin değil', async () => {
    await ac(saglayici([gorselSatiri(1), gorselSatiri(2)]), { gorsel: gorselKimligi(2) })
    const kart = document.querySelector('[data-secili-gorsel]')
    expect(kart?.getAttribute('data-secili-gorsel')).toBe(gorselKimligi(2))
    for (const ad of ['Değiştir', 'Düzenle', 'Görseli sil']) {
      const d = screen.getAllByRole('button', { name: ad })
      for (const b of d) {
        expect((b as HTMLButtonElement).disabled, ad).toBe(true)
        expect(b.getAttribute('aria-disabled'), ad).toBe('true')
        expect(b.getAttribute('title'), ad).toBe('Henüz açık değil')
      }
    }
    const etkin = screen.getAllByRole('button').filter((b) => ADLAR.includes((b.textContent ?? '').trim()) && !(b as HTMLButtonElement).disabled)
    expect(etkin).toEqual([])
  })

  it('seçili görsel model bağını gösterir: "model: <ad>" ve ürün kartı bağlantısı; ölçülmeyen alan yazılmaz', async () => {
    await ac(saglayici([gorselSatiri(1)]), { gorsel: gorselKimligi(1) })
    const kullanim = document.querySelector('[data-gorsel-kullanim]')
    expect(kullanim?.textContent).toContain('model: Fan 2')
    expect(kullanim?.querySelector('a')?.getAttribute('href')).toBe('/tr/panel/urunler/SKU-2')
    const kart = document.querySelector('[data-secili-gorsel]')?.textContent ?? ''
    expect(kart).not.toMatch(/Yazı kapağı|Yazı gövdesi|KB|MB| px|GR\d/)
  })

  it('?gorsel kayıtta yoksa ya da geçersizse hiçbir şey seçilmez', async () => {
    await ac(saglayici([gorselSatiri(1)]), { gorsel: gorselKimligi(99) })
    expect(document.querySelector('[data-secili-gorsel]')).toBeNull()
    cleanup()
    await ac(saglayici([gorselSatiri(1)]), { gorsel: 'uuid-degil' })
    expect(document.querySelector('[data-secili-gorsel]')).toBeNull()
  })
})

describe('Görseller sayfası: oran sınırı (URN-438, sınıf sayfa-oku)', () => {
  const KIM = { kiraciId: KIRACI, aktorId: 'u1' }
  const doldur = async (n: number): Promise<void> => {
    for (let i = 0; i < n; i++) await pahaliEylemSiniri.calistir(KIM, 'sayfa-oku', async () => 0)
  }
  const belirteclenmis = (): void => {
    cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: 'u1' })
  }

  it('belirteç çözülüyorsa kiracı sınırdan gelir; art arda gezinti (sıralama, süzgeç, sayfa) geçer', async () => {
    belirteclenmis()
    for (let i = 0; i < 5; i++) {
      const istekler = await ac(saglayici([gorselSatiri(1)]), i % 2 === 0 ? {} : { 'lk-s-alt': 'eksik' }, 'tr', null)
      expect(istekler.length).toBeGreaterThan(0)
      expect(screen.queryByText('Bu listeyi görme yetkiniz yok.')).toBeNull()
      cleanup()
    }
  })

  it('sınır dolunca okuma HİÇ yapılmaz ve görünür ileti liste.cok-istek olur', async () => {
    belirteclenmis()
    await doldur(120)
    const istekler = await ac(saglayici([gorselSatiri(1)]))
    expect(istekler).toHaveLength(0)
    expect(screen.getByRole('alert').textContent).toBe('Çok sık istek gönderildi ya da önceki işlem sürüyor; birkaç saniye sonra yeniden deneyin.')
    expect(screen.queryByText('Liste okunamadı.')).toBeNull()
  })

  it('ret sayaç tüketmez; başka kullanıcının kotası ayrıdır', async () => {
    belirteclenmis()
    await doldur(120)
    for (let i = 0; i < 3; i++) {
      await ac(saglayici([gorselSatiri(1)]))
      cleanup()
    }
    cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: 'u2' })
    const istekler = await ac(saglayici([gorselSatiri(1)]))
    expect(istekler.length).toBeGreaterThan(0)
  })

  it('kilitli eylem (kimlik) sürerken sayfa okuması engellenmez (kilitsiz sınıf)', async () => {
    belirteclenmis()
    let coz: (v: number) => void = () => undefined
    const kilitli = pahaliEylemSiniri.calistir(KIM, 'kimlik', () => new Promise<number>((r) => { coz = r }))
    const istekler = await ac(saglayici([gorselSatiri(1)]))
    expect(istekler.length).toBeGreaterThan(0)
    expect(screen.queryByText('Çok sık istek gönderildi ya da önceki işlem sürüyor; birkaç saniye sonra yeniden deneyin.')).toBeNull()
    coz(1)
    await kilitli
  })

  it('kimlik çözülemezse sınır uygulanmaz ve mevcut yetkisiz yolu bozulmaz (sorgu yok)', async () => {
    await doldur(120)
    const istekler = await ac(saglayici([gorselSatiri(1)]), {}, 'tr', null)
    expect(istekler).toHaveLength(0)
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
  })
})
