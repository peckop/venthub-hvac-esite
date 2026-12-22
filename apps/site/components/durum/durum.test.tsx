import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import PanelYukleniyor from '@/app/[lang]/(panel)/panel/loading'
import VitrinHatasi from '@/app/[lang]/(vitrin)/error'
import HesapYukleniyor from '@/app/[lang]/(vitrin)/hesap/loading'
import DilHatasi from '@/app/[lang]/error'
import KokHatasi from '@/app/global-error'

import { DurumMetniSaglayici } from './durum-metni'
import { durumMetniDilden } from './durum-metni-dilden'
import { HataGovdesi } from './hata-govdesi'
import { HATA_KODU_YER_TUTUCU, YEDEK_METIN } from './yedek-metin'
import { YukleniyorGovdesi } from './yukleniyor-govdesi'

const rota = vi.hoisted(() => ({ lang: 'tr' as string | undefined }))
vi.mock('next/navigation', () => ({
  useParams: () => (rota.lang === undefined ? null : { lang: rota.lang }),
  usePathname: () => `/${rota.lang ?? 'tr'}/x`,
  useRouter: () => ({ push: vi.fn() }),
}))

function saglayiciyla(dil: 'tr' | 'en', ic: ReactElement) {
  return render(<DurumMetniSaglayici metin={durumMetniDilden(dil)}>{ic}</DurumMetniSaglayici>)
}

describe('hata sayfası (DR-14..DR-18)', () => {
  beforeEach(() => {
    rota.lang = 'tr'
  })
  afterEach(cleanup)

  it('role=alert özet kutusu: başındaki "✗ " silinmiş başlık ve gövde; h1 yok', () => {
    const { container } = saglayiciyla('tr', <HataGovdesi reset={() => {}} />)
    const uyari = screen.getByRole('alert')
    expect(uyari.textContent).toContain('Sayfa şu an yüklenemedi')
    expect(uyari.textContent).not.toContain('✗')
    expect(uyari.textContent).toContain('Sunucudan cevap gelmedi')
    expect(container.querySelector('h1')).toBeNull()
    expect(container.textContent).not.toContain('⟦')
  })

  it('"Yeniden dene": retry verilmişse retry çağrılır (reset değil); yoksa reset', () => {
    const reset = vi.fn()
    const retry = vi.fn()
    const { unmount } = saglayiciyla('tr', <HataGovdesi reset={reset} retry={retry} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    expect(retry).toHaveBeenCalledTimes(1)
    expect(reset).not.toHaveBeenCalled()
    unmount()
  })

  it('"Yeniden dene" Next reset işlevini çağırır', () => {
    const reset = vi.fn()
    saglayiciyla('tr', <HataGovdesi reset={reset} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('"Sorunu bildir" destek sayfasına bağlanır (rota tablosundan)', () => {
    saglayiciyla('tr', <HataGovdesi reset={() => {}} />)
    expect(screen.getByRole('link', { name: 'Sorunu bildir' }).getAttribute('href')).toBe(durumMetniDilden('tr').destekAdresi)
    expect(durumMetniDilden('tr').destekAdresi).toMatch(/^\/tr\//)
  })

  it('hata kodu: digest varsa o, yoksa VH-ERR-0000 yer tutucusu; ileti ve yığın ekrana basılmaz', () => {
    const hata = Object.assign(new Error('SIR-IC-IPUCU: tablo adi'), { digest: '4182735' })
    const { container, unmount } = saglayiciyla('tr', <VitrinHatasi error={hata} reset={() => {}} />)
    expect(container.querySelector('[data-hata-kodu]')?.textContent).toBe('Hata kodu 4182735')
    expect(container.textContent).not.toContain('SIR-IC-IPUCU')
    expect(container.textContent).not.toContain('Error:')
    unmount()
    const { container: bos } = saglayiciyla('tr', <VitrinHatasi error={new Error('x')} reset={() => {}} />)
    expect(bos.querySelector('[data-hata-kodu]')?.textContent).toBe(`Hata kodu ${HATA_KODU_YER_TUTUCU}`)
  })

  it('İngilizce: EN metin, EN destek adresi, Türkçe kalıntı yok', () => {
    rota.lang = 'en'
    const { container } = saglayiciyla('en', <DilHatasi error={new Error('x')} reset={() => {}} />)
    expect(screen.getByRole('alert').textContent).toContain('This page could not be loaded')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Report the problem' }).getAttribute('href')).toMatch(/^\/en\//)
    expect(container.textContent).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)
    expect(container.querySelector('[lang="en"]')).not.toBeNull()
  })

  it('bağlam yokken (kök düzen çöktü) yedek tabloyla çizilir: global-error kendi html ve body’sini taşır, destek bağlantısı yok', () => {
    rota.lang = undefined
    const { container } = render(<KokHatasi error={new Error('x')} reset={() => {}} />)
    expect(screen.getByRole('alert').textContent).toContain('Sayfa şu an yüklenemedi')
    expect(screen.getByRole('button', { name: 'Yeniden dene' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Sorunu bildir' })).toBeNull()
    expect(container.textContent).toContain(HATA_KODU_YER_TUTUCU)
  })
})

describe('yükleniyor (DR-11..DR-13)', () => {
  beforeEach(() => {
    rota.lang = 'tr'
  })
  afterEach(cleanup)

  it('aria-busy kap, role=status durum yazısı ve 6 kartlı iskelet', () => {
    const { container } = saglayiciyla('tr', <YukleniyorGovdesi />)
    expect(container.querySelector('section[aria-busy="true"]')).not.toBeNull()
    const durumlar = screen.getAllByRole('status')
    expect(durumlar.some((d) => d.textContent === 'Modeller yükleniyor…')).toBe(true)
    const iskelet = container.querySelector('[data-vh-iskelet]')
    expect(iskelet?.getAttribute('aria-busy')).toBe('true')
    expect(iskelet?.querySelectorAll(':scope > div > div')).toHaveLength(6)
    expect(container.querySelector('h1')).toBeNull()
  })

  it('İngilizce metin', () => {
    rota.lang = 'en'
    saglayiciyla('en', <YukleniyorGovdesi />)
    expect(screen.getAllByRole('status').some((d) => d.textContent === 'Loading models…')).toBe(true)
  })

  it('hesap ve panel loading.tsx dosyaları aynı gövdeyi çizer', () => {
    const { container } = saglayiciyla('tr', <HesapYukleniyor />)
    expect(container.querySelector('main[data-tur="yukleniyor"]')).not.toBeNull()
    cleanup()
    const { container: panel } = saglayiciyla('tr', <PanelYukleniyor />)
    expect(panel.querySelector('main[data-tur="yukleniyor"]')).not.toBeNull()
  })
})

describe('yedek tablo sözlükle eş', () => {
  it.each(['tr', 'en'] as const)('%s: sözlükten gelen değerler yedek tabloyla birebir (destek adresi ve şerit sözcükleri hariç)', (dil) => {
    const s = durumMetniDilden(dil)
    expect({ ...s, destekAdresi: null, serit: {} }).toEqual(YEDEK_METIN[dil])
    expect(s.hataBaslik.startsWith('✗')).toBe(false)
    for (const v of Object.values(s.serit)) expect(v).not.toBe('')
    expect(Object.keys(s.serit)).toHaveLength(4)
  })
})
