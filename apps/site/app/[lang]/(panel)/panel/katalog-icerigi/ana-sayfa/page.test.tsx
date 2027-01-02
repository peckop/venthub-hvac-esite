import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { coz, type KayitliIstek, mahalSatiri, sahteIstemci, type SahteYanitlar, suspenseleriBul } from '@/lib/panel/katalog-icerigi/test-destek'
import AnaSayfaIcerigiSayfasi from './page'
import { SekmeVerisi } from './bolumler'

/**
 * URN-379: panel › Katalog içeriği › Ana sayfa (okuma). Ağ yok: gerçek Supabase istemcisi + sahte PostgREST (lib/panel/katalog-icerigi/test-destek.ts); kapı sahte.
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
  mahal: {
    veri: [
      mahalSatiri('ofis-ticari', 'bina', 'Ofis ve ticari', 'Office and commercial'),
      mahalSatiri('konut', 'bina', 'Konut', 'Residential'),
      mahalSatiri('mutfak', 'mekan', 'Mutfak', 'Kitchen'),
      mahalSatiri('spor-spa', 'bina', 'Spor ve spa'),
    ],
  },
})

async function ac(yanitlar: SahteYanitlar, lang = 'tr', istekler: KayitliIstek[] = []) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(yanitlar, istekler))
  render(await coz(await AnaSayfaIcerigiSayfasi({ params: Promise.resolve({ lang }) })))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(() => cleanup())

const bolum = (ad: string): HTMLElement => {
  const baslik = screen.getByRole('heading', { level: 2, name: ad })
  const kap = baslik.closest('section')
  if (kap === null) throw new Error(`bölüm bulunamadı: ${ad}`)
  return kap
}

describe('ana sayfa içeriği: kapı, dil, yükleniyor', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(AnaSayfaIcerigiSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac(dolu(), 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: tek Suspense, yalnız sekme verisini sarar; başlık ve diğer bölümler sınırın dışındadır', async () => {
    const istekler: KayitliIstek[] = []
    istemciFabrikasi.mockResolvedValue(sahteIstemci(dolu(), istekler))
    const el = await AnaSayfaIcerigiSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    const sinirlar = suspenseleriBul(el)
    expect(sinirlar).toHaveLength(1)
    const ic = sinirlar[0]?.props.children
    expect(ic !== null && typeof ic === 'object' && 'type' in ic && ic.type === SekmeVerisi).toBe(true)
    render(<>{sinirlar[0]?.props.fallback}</>)
    expect(screen.getByLabelText('Katalog yükleniyor…')).toBeTruthy()
    expect(istekler).toHaveLength(0)
  })
})

describe('ana sayfa içeriği: dolu (TR)', () => {
  it('başlık, alt metin ve dört bölüm; Kaydet ve Vazgeç devre dışı, durum satırı yok', async () => {
    await ac(dolu())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ana sayfa')
    expect(screen.getByText('Ana sayfadaki bölümlerin sırası, duyuru, öne çıkan seriler ve bina sekmeleri.')).toBeTruthy()
    const basliklar = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(basliklar).toEqual(['Bölümler', 'Duyuru ve açılış', 'Öne çıkan seriler', 'Ana sayfa bina sekmeleri'])
    for (const ad of ['Kaydet', 'Değişiklikleri geri al']) {
      const d = screen.getByRole('button', { name: ad }) as HTMLButtonElement
      expect(d.disabled, ad).toBe(true)
      expect(d.getAttribute('title')).toBe('Henüz açık değil')
    }
    // Kaydedilmiş bir ayar yok: ne "Kayıtlı" ne "Kaydedilmemiş" yazılır.
    expect(document.body.textContent).not.toMatch(/Kayıtlı|Kaydedilmemiş|Kaydedildi/)
  })

  it('Bölümler: sitenin bölümleri sitedeki sırayla, anahtar işaretli ve devre dışı; ↑ ↓ devre dışı; sözlükte adı olmayan bölüm çizilmez', async () => {
    await ac(dolu())
    const kap = bolum('Bölümler')
    expect(within(kap).getByText('Ana sayfadaki sıra. Gizlenen bölüm sitede çıkmaz.')).toBeTruthy()
    const satirlar = within(kap).getAllByRole('listitem')
    expect(satirlar.map((s) => s.textContent?.replace(/[↑↓]/g, '').split('Göster')[0])).toEqual([
      '1Son baktıklarınızZiyaretçinin geçmişi varsa çıkar.',
      '2Siz kimsiniz?Ziyaretçi bina türünü seçer, sayfa ona göre değişir.',
      '3Öne çıkan serilerAşağıdaki listeden.',
      '4Uygulama alanlarıBina sekmeleri ve alanlar.',
      '5Nasıl çalışır?Teklif ya da satış adımları.',
      '6MarkalarMarkalar sayfasında görünenler.',
      '7RehberdenBilgi Merkezi\'nde görünen yazılar.',
    ])
    const kutular = within(kap).getAllByRole('checkbox') as HTMLInputElement[]
    expect(kutular).toHaveLength(7)
    expect(kutular.every((k) => k.disabled && k.checked)).toBe(true)
    for (const ad of ['Yukarı', 'Aşağı']) {
      const dugmeler = within(kap).getAllByRole('button', { name: ad }) as HTMLButtonElement[]
      expect(dugmeler).toHaveLength(7)
      expect(dugmeler.every((d) => d.disabled && d.getAttribute('title') === 'Henüz açık değil')).toBe(true)
    }
  })

  it('Duyuru ve açılış: alan boş ve devre dışı, hiçbir açılış seçeneği seçili değil', async () => {
    await ac(dolu())
    const kap = bolum('Duyuru ve açılış')
    const alan = within(kap).getByRole('textbox', { name: /Duyuru şeridi/ }) as HTMLInputElement
    expect(alan.value).toBe('')
    expect(alan.disabled).toBe(true)
    expect(within(kap).getByText('Sitenin en üstündeki tek satır. Boş bırakılırsa çizilmez.')).toBeTruthy()
    const secenekler = within(kap).getAllByRole('radio')
    expect(secenekler.map((s) => s.textContent)).toEqual(['Oturumda bir kez', 'Kapalı'])
    expect(secenekler.every((s) => s.getAttribute('aria-checked') === 'false' && s.matches(':disabled'))).toBe(true)
  })

  it('Öne çıkan seriler: kayıt olmadığı için boş metin; sayaç, sıra ve Kaldır düğmesi yok', async () => {
    await ac(dolu())
    const kap = bolum('Öne çıkan seriler')
    expect(within(kap).getByText('Ana sayfada başa gelir, en çok 10. Boş kalırsa site kendisi seçer.')).toBeTruthy()
    expect(within(kap).getByText('Öne çıkan seri yok. Ürünler tablosunda seri seçip "Öne çıkar" deyin.')).toBeTruthy()
    expect(kap.textContent).not.toMatch(/\d\s*\/\s*10/)
    expect(within(kap).queryAllByRole('button')).toHaveLength(0)
  })

  it('Sekmeler: yalnız binalar, sitenin bina sırasıyla; mekân çıkar; çipler seçili ve devre dışı', async () => {
    await ac(dolu())
    const kap = bolum('Ana sayfa bina sekmeleri')
    expect(within(kap).getByText('Gizlenen sekme ana sayfada çıkmaz.')).toBeTruthy()
    const cipler = within(kap).getAllByRole('button') as HTMLButtonElement[]
    expect(cipler.map((c) => c.textContent?.replace('✓', '').trim())).toEqual(['Konut', 'Ofis ve ticari', 'Spor ve spa'])
    expect(cipler.every((c) => c.disabled && c.getAttribute('aria-pressed') === 'true' && c.getAttribute('title') === 'Henüz açık değil')).toBe(true)
    expect(screen.queryByText('Mutfak')).toBeNull()
  })

  it('yalnız GET: tek tablo (uygulama_mahal) okunur, yazma çağrılmaz', async () => {
    const istekler: KayitliIstek[] = []
    await ac(dolu(), 'tr', istekler)
    expect(istekler.length).toBeGreaterThan(0)
    expect(istekler.every((i) => i.yontem === 'GET' && i.kaynak === 'mahal')).toBe(true)
  })
})

describe('ana sayfa içeriği: EN', () => {
  it('başlıklar İngilizce; İngilizce adı olmayan sekme çizilmez (ödünç yok)', async () => {
    await ac(dolu(), 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Home page')
    expect(screen.getAllByRole('heading', { level: 2 })[0]?.textContent).toBe('Sections')
    const kap = bolum('Home page building tabs')
    const cipler = within(kap).getAllByRole('button').map((c) => c.textContent?.replace('✓', '').trim())
    expect(cipler).toEqual(['Residential', 'Office and commercial'])
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
  })
})

describe('ana sayfa içeriği: boş, okunamadı ve yetkisiz ayrı durumlardır', () => {
  it('okunamadı ve yetkisiz ayrı uyarıdır; sayfanın geri kalanı yine çizilir', async () => {
    await ac({ mahal: { kod: 'XX000' } })
    expect(screen.getByRole('alert').textContent).toBe('Liste okunamadı.')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ana sayfa')
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0)
    cleanup()
    await ac({ mahal: { kod: '42501' } })
    expect(screen.getByRole('alert').textContent).toBe('Bu listeyi görme yetkiniz yok.')
  })

  it('bina yok: uyarı değil, boş durum metni', async () => {
    await ac({ mahal: { veri: [mahalSatiri('mutfak', 'mekan', 'Mutfak')] } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Boş')).toBeTruthy()
  })
})
