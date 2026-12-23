import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KatalogModuVerisi } from '@/lib/katalog/icerik/katalog-modu'
import { katalogKipiMetni } from '@/lib/katalog/sayfa/katalog-kipi-metin'
import { KatalogKipi } from './katalog-kipi'

const yukle = vi.hoisted(() => ({ veri: null as KatalogModuVerisi | null }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/katalog/icerik/katalog-modu', async (asil) => {
  const ozgun = await asil<typeof import('@/lib/katalog/icerik/katalog-modu')>()
  return { ...ozgun, katalogModuSayfalari: () => Promise.resolve(yukle.veri) }
})

/**
 * Katalog modu görüntüleyicisi (URN-324, KM-1…KM-11; prototip `Aile.dc.html` `kat/kp`): veri tıklanınca yüklenir, açılış sayfası serinin tablosudur,
 * atlama çipleri yalnız seri sayfasında bulunur, Esc kipi KAPATMAZ (prototip), kapatma "‹ Siteye dön" ile olur ve odak açan düğmeye döner.
 */

const SAYFALAR: KatalogModuVerisi = {
  surum: 't',
  dil: 'tr',
  kaynak: 'test',
  sayfalar: [
    { no: 1, zemin: 'https://medya.example/k/1.jpg', alt: 'Sayfa 1', katman: [] },
    { no: 2, zemin: 'https://medya.example/k/2.jpg', alt: 'Sayfa 2', katman: [] },
    { no: 3, zemin: 'https://medya.example/k/3.jpg', alt: 'Sayfa 3', katman: [] },
  ],
}

const metin = katalogKipiMetni('tr')
const donus = metin['ds.siteye-don'] ?? ''

function ciz(seri = false) {
  return render(
    <KatalogKipi
      dil="tr"
      dugme="Katalog modu"
      hata="Katalog şu an açılamadı"
      baslik="Lineo kataloğu"
      modeller={[]}
      {...(seri ? { seriSayfalari: { tablo: 2, egri: 3, tabloAd: 'Tablo', egriAd: 'Eğri' } } : {})}
      metin={metin}
    />,
  )
}

beforeEach(() => {
  yukle.veri = SAYFALAR
})
afterEach(() => {
  cleanup()
  document.body.style.overflow = ''
})

describe('KatalogKipi', () => {
  it('kapalıyken yalnız giriş düğmesi var; katman çizilmez, veri istenmez', () => {
    ciz()
    expect(screen.getByRole('button', { name: 'Katalog modu' })).not.toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('tıklanınca veri yüklenir ve tam ekran katman açılır; gövde kaydırması kilitlenir', async () => {
    ciz()
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    const katman = await screen.findByRole('dialog', { name: 'Lineo kataloğu' })
    expect(katman.parentElement).toBe(document.body)
    expect(document.body.style.overflow).toBe('hidden')
  })

  it('Esc kipi kapatmaz (prototip); "Siteye dön" kapatır, kaydırma kilidi kalkar ve odak açan düğmeye döner', async () => {
    ciz()
    const dugme = screen.getByRole('button', { name: 'Katalog modu' })
    dugme.focus()
    fireEvent.click(dugme)
    await screen.findByRole('dialog', { name: 'Lineo kataloğu' })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Lineo kataloğu' })).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(donus) }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.body.style.overflow).toBe('')
    await waitFor(() => expect(document.activeElement).toBe(dugme))
  })

  it('seri sayfasında "Tablo" ve "Eğri" atlama çipleri var; ailede yok', async () => {
    ciz(true)
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    await screen.findByRole('dialog', { name: 'Lineo kataloğu' })
    // Çip yazısı sözlükten: "{ad} · s.{n}"; seri sayfasında açılış sayfası tablodur (2), eğri sayfası 3.
    expect(screen.queryAllByRole('button', { name: 'Tablo · s.2' }).length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('button', { name: 'Eğri · s.3' }).length).toBeGreaterThan(0)
    cleanup()
    ciz(false)
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    await screen.findByRole('dialog', { name: 'Lineo kataloğu' })
    expect(screen.queryAllByRole('button', { name: /Eğri · s\./ })).toHaveLength(0)
  })

  it('veri okunamazsa katman açılmaz; düğmenin yanında kısa hata yazısı durur (ham anahtar yok)', async () => {
    yukle.veri = null
    ciz()
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    const durum = await screen.findByRole('status')
    expect(durum.textContent).toBe('Katalog şu an açılamadı')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.textContent).not.toContain('⟦')
  })
})
