import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { alanMetni, coz, type SahteSecenek, sahteIstemci, suspenseBul } from '../_magaza/sayfa-test-yardimcisi'
import YasalSayfasi from './page'

/** TSR-263: panel › Mağaza › Yasal ve arama motoru (salt okunur). Ağ yok: Supabase, kapı ve yönlendirme sahte. */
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
  const el = await YasalSayfasi({ params: Promise.resolve({ lang }) })
  render(await coz(el))
  return { from, rpc }
}

const magaza = (deger: Record<string, unknown>) => ({ sonuc: { data: [{ alan: 'magaza', deger }] } })

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(() => cleanup())

describe('yasal sayfası: iskelet', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz (INV-YENI-SITE-PANEL-KAPI-1)', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(YasalSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ sonuc: { data: [] } }, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde, iskelet başlığı "Yükleniyor"; henüz sorgu yok', async () => {
    const { istemci, from } = sahteIstemci({ sonuc: { data: [] } })
    istemciFabrikasi.mockResolvedValue(istemci)
    const el = await YasalSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    const sinir = suspenseBul(el)
    expect(sinir).not.toBeNull()
    render(<>{sinir?.props.fallback}</>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yükleniyor')
    expect(from).not.toHaveBeenCalled()
  })
})

describe('yasal sayfası: içerik', () => {
  it('kayıt yok: başlık ve alanlar "Tanımlı değil", sayaç yok; yasal metin bağlantıları yine çizilir', async () => {
    await ac({ sonuc: { data: [] } })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yasal ve arama motoru')
    expect(document.body.textContent).toContain('Sitenin yasal metinleri ve arama motoru bilgileri.')
    expect(document.querySelector('[data-sayfa="ayar-yasal"]')).not.toBeNull()
    expect(alanMetni('site_basligi')).toBe('Tanımlı değil')
    expect(alanMetni('arama_aciklamasi')).toBe('Tanımlı değil')
    // Sabit ipucu ("150–160 karakter") sayaç değildir; çıkarılınca hiçbir "N karakter" sayacı kalmaz.
    expect((document.body.textContent ?? '').replace('150–160 karakter', '')).not.toMatch(/\d+ karakter/)
    expect(document.querySelectorAll('[data-yasal-baglanti]')).toHaveLength(3)
  })

  it('dolu kayıt: değerler ve karakter sayıları; arama açıklaması ipucu da yazar', async () => {
    await ac(magaza({ site_basligi: 'Örnek Site Başlığı', arama_aciklamasi: 'Örnek arama açıklaması metni.' }))
    expect(alanMetni('site_basligi')).toBe('Örnek Site Başlığı')
    expect(alanMetni('arama_aciklamasi')).toBe('Örnek arama açıklaması metni.')
    expect(document.body.textContent).toContain('18 karakter')
    expect(document.body.textContent).toContain('29 karakter')
    expect(document.body.textContent).toContain('150–160 karakter')
    expect(document.querySelectorAll('input, textarea, select')).toHaveLength(0)
  })

  it('karakter sayısı kod noktasıyla sayılır (UTF-16 birimiyle değil)', async () => {
    await ac(magaza({ site_basligi: 'Ab\u{1F600}' }))
    expect(document.body.textContent).toContain('3 karakter')
  })

  it('yasal metin bağlantıları rota tablosundan üretilir, yeni sekmede açılır ve güvenlidir (TR)', async () => {
    await ac({ sonuc: { data: [] } })
    const kvkk = document.querySelector('[data-yasal-baglanti="kvkk"]')
    const mesafeli = document.querySelector('[data-yasal-baglanti="mesafeli"]')
    const iade = document.querySelector('[data-yasal-baglanti="iade"]')
    expect(kvkk?.getAttribute('href')).toBe('/tr/yasal/kvkk')
    expect(mesafeli?.getAttribute('href')).toBe('/tr/yasal/mesafeli-satis')
    expect(iade?.getAttribute('href')).toBe('/tr/yasal/iade')
    for (const a of [kvkk, mesafeli, iade]) {
      expect(a?.getAttribute('target')).toBe('_blank')
      expect(a?.getAttribute('rel')).toBe('noopener noreferrer')
      expect(a?.textContent).toBe('Sitede gör ↗')
    }
    expect(screen.getByText('KVKK aydınlatma metni')).toBeTruthy()
    expect(screen.getByText('Mesafeli satış sözleşmesi')).toBeTruthy()
    expect(screen.getByText('İade ve değişim koşulları')).toBeTruthy()
    expect(kvkk?.getAttribute('aria-label')).toBe('Sitede gör: KVKK aydınlatma metni')
  })

  it('İngilizce: metinler ve adresler İngilizce sayfaya gider', async () => {
    await ac(magaza({ site_basligi: 'Sample title' }), 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Legal and search engine')
    expect(document.body.textContent).toContain('12 characters')
    const kvkk = document.querySelector('[data-yasal-baglanti="kvkk"]')
    expect(kvkk?.getAttribute('href')).toMatch(/^\/en\//)
    expect(kvkk?.textContent).toBe('View on site ↗')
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

describe('yasal sayfası: okunamadı ve yetkisiz ayrı durumlar', () => {
  it('okunamadı: hata kartı ve Yeniden dene; alanlar "Tanımlı değil" gibi çizilmez', async () => {
    await ac({ sonuc: { error: { code: '57014' } } })
    expect(screen.getByRole('alert').textContent).toContain('Tanımlı değil demek değil')
    expect(screen.getByRole('button', { name: 'Yeniden dene' })).toBeTruthy()
    expect(document.querySelector('[data-magaza-ekrani]')).toBeNull()
    expect(document.querySelector('[data-yasal-baglanti]')).toBeNull()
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

  it('bu sayfa satış durumu RPC\'sini çağırmaz', async () => {
    const { rpc } = await ac({ sonuc: { data: [] } })
    expect(rpc).not.toHaveBeenCalled()
  })
})
