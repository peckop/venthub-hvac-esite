import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa from '@/app/[lang]/(vitrin)/[bolum]/page'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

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
/**
 * Katalog ucu (`/api/arama/oneri`) sahte (ALT-488): modelin adı ve seri kodu İşlevsel izne bağlı "son baktıklarınız"dan DEĞİL katalogdan gelir.
 * Bu testlerde İşlevsel izin KAPALIDIR (öntanım). `seriKodu === undefined`: uç bu kodla eşleşen satır dönmez.
 */
const katalogUc = (seriKodu?: string) => {
  const ag = vi.fn(async (adres: string) => {
    const dil = new URL(adres, 'http://x').searchParams.get('lang')
    const modeller = seriKodu === undefined ? [] : [{ ad: dil === 'en' ? 'Lineo 100 Quiet EN' : 'Lineo 100 Quiet', kod: SKU, seriAd: 'Lineo', adres: null, seriKodu }]
    return { ok: true, json: async () => ({ durum: 'ok', modeller }) }
  })
  vi.stubGlobal('fetch', ag)
  return ag
}
/** Sahte yanıtın işlenmesi için bir tur bekler (kart "çizilmez" beklentisi yanıt gelmeden boşuna geçmesin). */
const yanitiBekle = async (ag: ReturnType<typeof vi.fn>) => {
  await vi.waitFor(() => expect(ag).toHaveBeenCalled())
  await new Promise((r) => setTimeout(r, 0))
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
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe.each([
  ['masaüstü (1366)', false],
  ['telefon (375)', true],
] as const)('destek belge kipi: %s', (_ad, mobil) => {
  it('konu Belge talebi + ?model= + serisi çözülür: "{ad} · belgeler" altında kataloğun PDF bağlantısı, eksik türler tek cümlede', async () => {
    sahte.sorgu.deger = `konu=belge&model=${SKU}`
    const ag = katalogUc('vortice-lineo-quiet')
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
    // İşlevsel KAPALIYKEN görünür; iki kutu (bağlam ve belge) tek istek paylaşır.
    expect(ag).toHaveBeenCalledTimes(1)
  })

  it('serisinin kataloğu dizinde yoksa bağlantı yok, "Kataloglar" eksik türlerin başında', async () => {
    sahte.sorgu.deger = `konu=belge&model=${SKU}`
    katalogUc('seri-yok-x')
    await ciz('tr', mobil)
    const k = await vi.waitFor(() => {
      const e = kutu()
      if (e === null) throw new Error('belge kipi kartı henüz yok')
      return e
    })
    expect(k.querySelector('a')).toBeNull()
    expect(k.querySelector('[data-destek="belge-yok"]')?.textContent).toContain('Sitede henüz olmayan: Kataloglar, Teknik föyler, CAD çizimleri')
  })

  it('kart çizilmez: konu belge değil; ?model= yok (istek de yok); modelin serisi çözülemedi (uç eşleşen satır dönmez, hata verir ya da ağ yok); PDF kökü yoksa bağlantı uydurulmaz', async () => {
    const hata = () => vi.fn(async () => ({ ok: false, json: async () => ({ durum: 'hata' }) }))
    const agYok = () => vi.fn(async () => Promise.reject(new Error('ag yok')))
    const durumlar: { sorgu: string; uc: () => ReturnType<typeof vi.fn>; istekVar: boolean }[] = [
      { sorgu: `konu=siparis&model=${SKU}`, uc: () => katalogUc('vortice-lineo-quiet'), istekVar: true },
      { sorgu: 'konu=belge', uc: () => katalogUc('vortice-lineo-quiet'), istekVar: false },
      { sorgu: `konu=belge&model=${SKU}`, uc: () => katalogUc(), istekVar: true },
      { sorgu: `konu=belge&model=${SKU}`, uc: hata, istekVar: true },
      { sorgu: `konu=belge&model=${SKU}`, uc: agYok, istekVar: true },
    ]
    for (const d of durumlar) {
      localStorage.clear()
      const ag = d.uc()
      vi.stubGlobal('fetch', ag)
      sahte.sorgu.deger = d.sorgu
      await ciz('tr', mobil)
      if (d.istekVar) await yanitiBekle(ag)
      else await new Promise((r) => setTimeout(r, 0))
      expect(kutu(), d.sorgu).toBeNull()
      expect(ag.mock.calls.length > 0, `${d.sorgu}: istek`).toBe(d.istekVar)
      cleanup()
    }
    // PDF kökü yapılandırılmamışsa katalog bağlantısı uydurulmaz: kart yine çizilir ama "Kataloglar" eksik türlerdedir (bağlantı yok).
    vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', '')
    katalogUc('vortice-lineo-quiet')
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
    katalogUc('vortice-lineo-quiet')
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
