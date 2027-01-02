import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { alanMetni, coz, type SahteSecenek, sahteIstemci, suspenseBul } from '../_magaza/sayfa-test-yardimcisi'
import SiteBilgileriSayfasi from './page'

/** TSR-263: panel › Mağaza › Site bilgileri (salt okunur). Ağ yok: Supabase, kapı ve yönlendirme sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ refresh: vi.fn() }),
}))

async function ac(o: SahteSecenek, lang = 'tr') {
  const { istemci, from, rpc } = sahteIstemci(o)
  istemciFabrikasi.mockResolvedValue(istemci)
  const el = await SiteBilgileriSayfasi({ params: Promise.resolve({ lang }) })
  render(await coz(el))
  return { from, rpc }
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(() => cleanup())

describe('site bilgileri sayfası: iskelet', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz (INV-YENI-SITE-PANEL-KAPI-1)', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(SiteBilgileriSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ sonuc: { data: [] } }, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde, iskelet başlığı "Yükleniyor"; henüz sorgu yok', async () => {
    const { istemci, from } = sahteIstemci({ sonuc: { data: [] } })
    istemciFabrikasi.mockResolvedValue(istemci)
    const el = await SiteBilgileriSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    const sinir = suspenseBul(el)
    expect(sinir).not.toBeNull()
    render(<>{sinir?.props.fallback}</>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yükleniyor')
    expect(from).not.toHaveBeenCalled()
  })
})

describe('site bilgileri sayfası: içerik', () => {
  it('kayıt yok: kısa tanıtım "Tanımlı değil"; başlık, alt satır, pasif görünüm satırı ve katalog bağlantısı yine çizilir', async () => {
    await ac({ sonuc: { data: [] } })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Site bilgileri')
    expect(document.body.textContent).toContain('Sitede görünen tanıtım yazısı ve katalog ayarı.')
    expect(document.querySelector('[data-sayfa="ayar-site-bilgileri"]')).not.toBeNull()
    expect(alanMetni('kisa_tanitim')).toBe('Tanımlı değil')
    expect(document.querySelector('[data-durum="olculemedi"], [data-durum="yetkisiz"]')).toBeNull()
  })

  it('dolu kayıt: kısa tanıtım düz metin, input yok', async () => {
    await ac({ sonuc: { data: [{ alan: 'magaza', deger: { kisa_tanitim: 'Örnek kısa tanıtım yazısı.' } }] } })
    expect(alanMetni('kisa_tanitim')).toBe('Örnek kısa tanıtım yazısı.')
    // OPS-988: tek yazılabilir öğe "yeni seri açarken marka zorunlu" anahtarıdır (role switch); başka input/textarea/select yok.
    expect([...document.querySelectorAll('input, textarea, select')].map((e) => e.getAttribute('role'))).toEqual(['switch'])
  })

  it('"Site görünümü" satırı pasiftir: bağlantı değil, "Henüz açık değil" yazar ama gizlenmez', async () => {
    await ac({ sonuc: { data: [] } })
    expect(screen.getByText('Site görünümü')).toBeTruthy()
    expect(screen.getByText('Renk, yazı tipi, köşe ve logo')).toBeTruthy()
    const pasif = document.querySelector('[data-pasif="gorunum"]')
    expect(pasif?.textContent).toBe('Henüz açık değil')
    expect(pasif?.closest('a')).toBeNull()
  })

  it('"Katalog ve içerik" Ürünler listesine gerçek bağlantıdır (panel adresi, dil önekli)', async () => {
    await ac({ sonuc: { data: [] } })
    const baglanti = screen.getByRole('link', { name: /Katalog ve içerik/ })
    expect(baglanti.getAttribute('href')).toBe('/tr/panel/urunler')
    expect(document.body.textContent).toContain('Göster/gizle, öne çıkanlar')
  })

  it('İngilizce: metinler ve panel adresi İngilizce', async () => {
    await ac({ sonuc: { data: [] } }, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Site details')
    expect(screen.getByRole('link', { name: /Catalogue and content/ }).getAttribute('href')).toBe('/en/panel/urunler')
    expect(alanMetni('kisa_tanitim')).toBe('Not set')
  })

  it('TSR-288: okuma ekranında Kaydet ve Vazgeç çizilmez, kayıt çubuğu yok; içerik 880 sınırlı', async () => {
    await ac({ sonuc: { data: [] } })
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Değişiklikleri geri al' })).toBeNull()
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    // Prototipte Mağaza sekmelerinde kırıntı ve geri oku yok (yalnız Firma bilgileri kırıntılı).
    expect(screen.queryByRole('link', { name: /^Geri/ })).toBeNull()
    expect(screen.queryByText('Ana sayfa /')).toBeNull()
    expect((document.querySelector('[data-magaza-ekrani]') as HTMLElement).style.maxWidth).toBe('var(--ayar-sayfa, none)')
  })
})

describe('site bilgileri sayfası: okunamadı ve yetkisiz ayrı durumlar', () => {
  it('okunamadı: hata kartı ve Yeniden dene; "Tanımlı değil" çizilmez', async () => {
    await ac({ sonuc: { error: { code: '57014' } } })
    expect(screen.getByRole('alert').textContent).toContain('Tanımlı değil demek değil')
    expect(screen.getByRole('button', { name: 'Yeniden dene' })).toBeTruthy()
    expect(document.querySelector('[data-magaza-ekrani]')).toBeNull()
    expect(document.querySelector('[data-alan]')).toBeNull()
  })

  it('ağ kopması okunamadı', async () => {
    await ac({ sonuc: { firlat: true } })
    expect(document.querySelector('[data-durum="olculemedi"]')).not.toBeNull()
  })

  it('yetkisiz (42501): yetki metni, yeniden deneme yok', async () => {
    await ac({ sonuc: { error: { code: '42501' } } })
    expect(screen.getByRole('alert').textContent).toBe('Mağaza ayarlarını görme yetkiniz yok.')
    expect(screen.queryByRole('button', { name: 'Yeniden dene' })).toBeNull()
  })

  it('belirteçte kiracı yoksa sorgu atılmaz, yetkisiz', async () => {
    const { from } = await ac({ sonuc: { data: [] }, kiraci: null })
    expect(from).not.toHaveBeenCalled()
    expect(document.querySelector('[data-durum="yetkisiz"]')).not.toBeNull()
  })

  it("bu sayfa satış durumu RPC'sini çağırmaz", async () => {
    const { rpc } = await ac({ sonuc: { data: [] } })
    expect(rpc).not.toHaveBeenCalled()
  })
})
