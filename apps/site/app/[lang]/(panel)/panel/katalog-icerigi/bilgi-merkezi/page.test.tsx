import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { coz, type KayitliIstek, sahteIstemci, type SahteYanitlar, suspenseleriBul, yaziSatiri } from '@/lib/panel/katalog-icerigi/test-destek'
import BilgiMerkeziIcerigiSayfasi from './page'
import { YaziVerisi } from './yazilar'

/**
 * URN-379: panel › Katalog içeriği › Bilgi Merkezi (okuma). Ağ yok: gerçek Supabase istemcisi + sahte PostgREST (lib/panel/katalog-icerigi/test-destek.ts); kapı sahte.
 * Oturumlu ölçüm yapılmadı (#3733).
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
/** URN-397: kiracı doğrulanmış belirteçten gelir; bu testte oturum sahte (kiracı var). */
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: async () => '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

const dolu = (): SahteYanitlar => ({
  yazi: {
    veri: [
      yaziSatiri('a-yazi', 'Fan seçiminde dikkat edilecekler', { raf: 'verimlilik', yayin_tarihi: '2026-11-03' }),
      yaziSatiri('b-yazi', 'Yangın güvenliği', { raf: 'guvenlik', yayin_tarihi: null }),
      yaziSatiri('c-yazi', 'Konu bilinmeyen yazı', { raf: 'bilinmeyen-konu', yayin_tarihi: '2026-10-01' }),
      yaziSatiri('d-yazi', 'Kodsuz konu', { raf: null, yayin_tarihi: null }),
      yaziSatiri('e-yazi', 'Taslak görünümlü', { durum: 'taslak' }),
    ],
  },
})

async function ac(yanitlar: SahteYanitlar, lang = 'tr', istekler: KayitliIstek[] = []) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(yanitlar, istekler))
  render(await coz(await BilgiMerkeziIcerigiSayfasi({ params: Promise.resolve({ lang }) })))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(() => cleanup())

describe('bilgi merkezi içeriği: kapı, dil, yükleniyor', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(BilgiMerkeziIcerigiSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac(dolu(), 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: tek Suspense, yalnız yazı verisini sarar; başlık hemen gelir, istemci okumaz', async () => {
    const istekler: KayitliIstek[] = []
    istemciFabrikasi.mockResolvedValue(sahteIstemci(dolu(), istekler))
    const el = await BilgiMerkeziIcerigiSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    const sinirlar = suspenseleriBul(el)
    expect(sinirlar).toHaveLength(1)
    const ic = sinirlar[0]?.props.children
    expect(ic !== null && typeof ic === 'object' && 'type' in ic && ic.type === YaziVerisi).toBe(true)
    render(<>{sinirlar[0]?.props.fallback}</>)
    expect(screen.getByLabelText('Katalog yükleniyor…')).toBeTruthy()
    expect(istekler).toHaveLength(0)
  })
})

describe('bilgi merkezi içeriği: dolu (TR)', () => {
  it('başlık, alt metin, bölüm başlığı; Kaydet ve Vazgeç devre dışı, durum satırı yok', async () => {
    await ac(dolu())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bilgi Merkezi')
    expect(screen.getByText('Sitede görünen rehber yazıları.')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Rehber yazıları')
    expect(screen.getByText("Gizlenen yazı Bilgi Merkezi'nde listelenmez.")).toBeTruthy()
    for (const ad of ['Kaydet', 'Değişiklikleri geri al']) {
      const d = screen.getByRole('button', { name: ad }) as HTMLButtonElement
      expect(d.disabled, ad).toBe(true)
      expect(d.getAttribute('title')).toBe('Henüz açık değil')
    }
    expect(document.body.textContent).not.toMatch(/Kayıtlı|Kaydedilmemiş|Kaydedildi/)
  })

  it('her yazı: ad, "konu · tarih"; bilinmeyen konu ve kodsuz konu yazılmaz (ham kod yok); "Göster" kutusu durumdan ve devre dışı', async () => {
    await ac(dolu())
    const liste = screen.getByRole('list', { name: 'Rehber yazıları' })
    const satirlar = within(liste).getAllByRole('listitem')
    expect(satirlar.map((s) => s.textContent?.split('Göster')[0])).toEqual([
      'Fan seçiminde dikkat edileceklerVerimlilik · 3 Kas 2026',
      'Yangın güvenliğiGüvenlik',
      'Konu bilinmeyen yazı1 Eki 2026',
      'Kodsuz konu',
      'Taslak görünümlüKonfor · 3 Kas 2026',
    ])
    expect(liste.textContent).not.toContain('bilinmeyen-konu')
    const kutular = within(liste).getAllByRole('checkbox') as HTMLInputElement[]
    expect(kutular.map((k) => k.checked)).toEqual([true, true, true, true, false])
    expect(kutular.every((k) => k.disabled)).toBe(true)
  })

  it('yalnız GET: tek tablo (icerik_yazi) okunur, yazma çağrılmaz', async () => {
    const istekler: KayitliIstek[] = []
    await ac(dolu(), 'tr', istekler)
    expect(istekler.length).toBeGreaterThan(0)
    expect(istekler.every((i) => i.yontem === 'GET' && i.kaynak === 'yazi')).toBe(true)
  })
})

describe('bilgi merkezi içeriği: EN', () => {
  it('başlıklar, konu adı ve tarih İngilizce; yazı adı sitenin yazı adıdır (Türkçe)', async () => {
    await ac(dolu(), 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Knowledge Centre')
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Guide articles')
    const ilk = within(screen.getByRole('list', { name: 'Guide articles' })).getAllByRole('listitem')[0]
    expect(ilk?.textContent?.split('Show')[0]).toBe('Fan seçiminde dikkat edilecekler' + 'Energy efficiency · 3 Nov 2026')
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
  })
})

describe('bilgi merkezi içeriği: boş, okunamadı ve yetkisiz ayrı durumlardır', () => {
  it('okunamadı ve yetkisiz ayrı uyarıdır; başlık yine çizilir', async () => {
    await ac({ yazi: { kod: 'XX000' } })
    expect(screen.getByRole('alert').textContent).toBe('Liste okunamadı.')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bilgi Merkezi')
    cleanup()
    await ac({ yazi: { kod: '42501' } })
    expect(screen.getByRole('alert').textContent).toBe('Bu listeyi görme yetkiniz yok.')
  })

  it('yazı yok: uyarı değil, boş durum metni', async () => {
    await ac({ yazi: { veri: [] } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Boş')).toBeTruthy()
  })

  it('bozuk satır yarım liste göstermez: okunamadı', async () => {
    await ac({ yazi: { veri: [yaziSatiri('a', 'Geçerli'), { id: 'x', kod: 'y' }] } })
    expect(screen.getByRole('alert').textContent).toBe('Liste okunamadı.')
    expect(screen.queryByText('Geçerli')).toBeNull()
  })
})
