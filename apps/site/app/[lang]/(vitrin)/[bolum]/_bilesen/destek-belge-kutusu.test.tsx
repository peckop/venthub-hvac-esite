import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa from '@/app/[lang]/(vitrin)/[bolum]/page'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { secimYaz } from '@/components/kabuk/cerez-kayit'

/**
 * URN-352 Görev 2: destek belge kipi (prototip `Destek.dc.html:32` ve `:103`). Gerçek sayfa çağrılır; `useSearchParams` sahtedir, "son baktıklarınız"
 * (`vh-son-gez`) jsdom `localStorage`ına yazılır, PDF kökü ortam değişkenidir. Beklenen metinler prototipin düz yazısıdır.
 */
const sahte = vi.hoisted(() => ({ katalogHazirMi: vi.fn(), sorgu: { deger: '' } }))
vi.mock('@/lib/katalog/sayfa/hazirlik', () => ({ katalogHazirMi: sahte.katalogHazirMi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(sahte.sorgu.deger),
}))

const SKU = 'VRT-17160'
const PDF = 'https://katalog.venthub.com.tr/vortice/Doc_Pubblicita_Lineo_Range_193047.pdf'
const kutu = () => document.querySelector<HTMLElement>('[data-destek="belge-kipi"]')
// İşlevsel izin açık (ALT-488): izin yokken vh-son-gez okunmaz.
const sonGez = (seriSlug?: string) => {
  secimYaz({ islevsel: true })
  localStorage.setItem('vh-son-gez', JSON.stringify([{ sku: SKU, adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' }, adresler: { tr: '/tr/x', en: '/en/x' }, ...(seriSlug === undefined ? {} : { seriSlug }) }]))
}

async function ciz(dil: 'tr' | 'en', mobil = false) {
  const govde = await Sayfa({ params: Promise.resolve({ lang: dil, bolum: 'destek' }) })
  return render(<OlcuBaglam.Provider value={mobil}>{govde}</OlcuBaglam.Provider>)
}

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(false)
  sahte.sorgu.deger = ''
  localStorage.clear()
  vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', 'https://katalog.venthub.com.tr')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe.each([
  ['masaüstü (1366)', false],
  ['telefon (375)', true],
] as const)('destek belge kipi: %s', (_ad, mobil) => {
  it('konu Belge talebi + ?model= + serisi çözülür: "{ad} · belgeler" altında kataloğun PDF bağlantısı, eksik türler tek cümlede', async () => {
    sahte.sorgu.deger = `konu=belge&model=${SKU}`
    sonGez('vortice-lineo-quiet')
    const acilan = vi.spyOn(window, 'open').mockReturnValue(null)
    await ciz('tr', mobil)
    const k = await vi.waitFor(() => {
      const e = kutu()
      if (e === null) throw new Error('belge kipi kartı henüz yok')
      return e
    })
    expect(k.textContent).toContain('Lineo 100 Quiet · belgeler')
    expect(k.textContent).toContain('Önce buradan bakın; bulamadığınızı aşağıdan isteyin.')
    const bag = k.querySelector('a')
    expect(bag?.getAttribute('href')).toBe(PDF)
    expect(bag?.textContent).toContain('Kataloglar')
    expect(bag?.textContent).toContain('Lineo')
    expect(k.querySelector('[data-destek="belge-yok"]')?.textContent).toBe('Sitede henüz olmayan: Teknik föyler, CAD çizimleri, Uygunluk beyanları, Kurulum kılavuzları. Hangisini istediğinizi aşağıya yazın.')
    fireEvent.click(bag as HTMLElement)
    expect(acilan).toHaveBeenCalledWith(PDF, '_blank', 'noopener,noreferrer')
  })

  it('serisinin kataloğu dizinde yoksa bağlantı yok, "Kataloglar" eksik türlerin başında', async () => {
    sahte.sorgu.deger = `konu=belge&model=${SKU}`
    sonGez('seri-yok-x')
    await ciz('tr', mobil)
    const k = await vi.waitFor(() => {
      const e = kutu()
      if (e === null) throw new Error('belge kipi kartı henüz yok')
      return e
    })
    expect(k.querySelector('a')).toBeNull()
    expect(k.querySelector('[data-destek="belge-yok"]')?.textContent).toContain('Sitede henüz olmayan: Kataloglar, Teknik föyler, CAD çizimleri')
  })

  it('kart çizilmez: konu belge değil; ?model= yok; modelin serisi çözülemedi (kayıtta seri yok ya da model kayıtta yok); PDF kökü yoksa bağlantı uydurulmaz', async () => {
    const durumlar: { sorgu: string; kayit: () => void }[] = [
      { sorgu: `konu=siparis&model=${SKU}`, kayit: () => sonGez('vortice-lineo-quiet') },
      { sorgu: 'konu=belge', kayit: () => sonGez('vortice-lineo-quiet') },
      { sorgu: `konu=belge&model=${SKU}`, kayit: () => sonGez() },
      { sorgu: `konu=belge&model=${SKU}`, kayit: () => localStorage.clear() },
    ]
    for (const d of durumlar) {
      localStorage.clear()
      d.kayit()
      sahte.sorgu.deger = d.sorgu
      await ciz('tr', mobil)
      expect(kutu(), d.sorgu).toBeNull()
      cleanup()
    }
    // PDF kökü yapılandırılmamışsa katalog bağlantısı uydurulmaz: kart yine çizilir ama "Kataloglar" eksik türlerdedir (bağlantı yok).
    vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', '')
    sonGez('vortice-lineo-quiet')
    sahte.sorgu.deger = `konu=belge&model=${SKU}`
    await ciz('tr', mobil)
    const k = await vi.waitFor(() => {
      const e = kutu()
      if (e === null) throw new Error('belge kipi kartı henüz yok')
      return e
    })
    expect(k.querySelector('a')).toBeNull()
    expect(k.textContent).toContain('Sitede henüz olmayan: Kataloglar,')
  })

  it('EN: başlık ve cümleler İngilizce sözlükten', async () => {
    sahte.sorgu.deger = `konu=belge&model=${SKU}`
    sonGez('vortice-lineo-quiet')
    await ciz('en', mobil)
    const k = await vi.waitFor(() => {
      const e = kutu()
      if (e === null) throw new Error('belge kipi kartı henüz yok')
      return e
    })
    expect(k.textContent).toContain('Lineo 100 Quiet EN · documents')
    expect(k.textContent).not.toContain('⟦')
    expect(k.querySelector('a')?.getAttribute('href')).toBe(PDF)
  })
})
