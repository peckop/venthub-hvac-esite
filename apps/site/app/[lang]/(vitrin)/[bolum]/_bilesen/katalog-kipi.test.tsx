import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KatalogModuVerisi } from '@/lib/katalog/icerik/katalog-modu'
import { katalogKipiMetni } from '@/lib/katalog/sayfa/katalog-kipi-metin'
import { katalogKipiniOku } from '@/components/kabuk/geri-kaydi'
import { AileSecimSaglayici } from './aile-secim'
import { KatalogKipiDugmesi, KatalogKipiKabi } from './katalog-kipi'

const yukle = vi.hoisted(() => ({ veri: null as KatalogModuVerisi | null }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/katalog/icerik/katalog-modu', async (asil) => {
  const ozgun = await asil<typeof import('@/lib/katalog/icerik/katalog-modu')>()
  return { ...ozgun, katalogModuSayfalari: () => Promise.resolve(yukle.veri) }
})

/**
 * Katalog modu görüntüleyicisi (URN-324, KM-1…KM-11; prototip `Aile.dc.html` 14-15 `kat/kp` durumu): görüntüleyici kabuğun İÇİNDE, sayfa gövdesinin yerine çizilir
 * (portal ve tam ekran katman yok); veri tıklanınca yüklenir, açılış sayfası serinin tablosudur, atlama çipleri yalnız seri sayfasında bulunur, Esc kipi KAPATMAZ,
 * kapatma "‹ Siteye dön" ile olur ve odak açan düğmeye döner.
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

function ciz(seri: boolean | 'tekEleman' = false) {
  return render(
    <div>
      <header>Üst menü</header>
      <main>
        <KatalogKipiKabi
          dil="tr"
          katalog="lineo"
          hata="Dosya okunamadı."
          baslik="Lineo kataloğu"
          modeller={[]}
          {...(seri === 'tekEleman' ? { seriSayfalari: { tablo: 1, egri: null, sonraki: null, tabloAd: 'Tablo', egriAd: 'Eğri' } } : seri ? { seriSayfalari: { tablo: 2, egri: 3, sonraki: null, tabloAd: 'Tablo', egriAd: 'Eğri' } } : {})}
          metin={metin}
        >
          <KatalogKipiDugmesi dugme="Katalog modu" />
          <p>Sayfa gövdesi</p>
        </KatalogKipiKabi>
      </main>
    </div>,
  )
}

beforeEach(() => {
  yukle.veri = SAYFALAR
  window.scrollTo = vi.fn()
})
afterEach(() => {
  cleanup()
  document.body.style.overflow = ''
})

describe('KatalogKipi', () => {
  it('kapalıyken yalnız giriş düğmesi var; görüntüleyici çizilmez, sayfa gövdesi görünür', () => {
    ciz()
    expect(screen.getByRole('button', { name: 'Katalog modu' })).not.toBeNull()
    expect(screen.queryByRole('region', { name: 'Lineo kataloğu' })).toBeNull()
    expect(document.querySelector<HTMLElement>('[data-katalog-govde]')?.style.display).toBe('contents')
  })

  it('kap dışında düğme hiçbir şey çizmez (zemin eksik ya da veri yok: düğme yok)', () => {
    render(<KatalogKipiDugmesi dugme="Katalog modu" />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('tıklanınca veri yüklenir ve görüntüleyici kabuğun içinde, gövdenin yerine açılır; üst menü kalır, portal/modal/kaydırma kilidi yok', async () => {
    ciz()
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    const kip = await screen.findByRole('region', { name: 'Lineo kataloğu' })
    expect(kip.closest('main')).not.toBeNull()
    expect(screen.getByText('Üst menü')).not.toBeNull()
    expect(document.querySelector<HTMLElement>('[data-katalog-govde]')?.style.display).toBe('none')
    expect(document.querySelector('[aria-modal]')).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('URN-398: kip açılınca kabuğa bildirilir (telefon Geri "Anasayfa" kuralına geçer), "Siteye dön" ile kapanınca geri alınır', async () => {
    ciz()
    expect(katalogKipiniOku()).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    await screen.findByRole('region', { name: 'Lineo kataloğu' })
    // bildirim etki içinde gelir: bölge görününce kip henüz okunmamış olabilir
    await waitFor(() => expect(katalogKipiniOku()).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(donus) }))
    await waitFor(() => expect(katalogKipiniOku()).toBe(false))
  })

  it('Esc kipi kapatmaz (prototip); "Siteye dön" kapatır, gövde geri gelir ve odak açan düğmeye döner', async () => {
    ciz()
    const dugme = screen.getByRole('button', { name: 'Katalog modu' })
    dugme.focus()
    fireEvent.click(dugme)
    await screen.findByRole('region', { name: 'Lineo kataloğu' })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Lineo kataloğu' })).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(donus) }))
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    expect(document.querySelector<HTMLElement>('[data-katalog-govde]')?.style.display).toBe('contents')
    await waitFor(() => expect(document.activeElement).toBe(dugme))
  })

  it('seri sayfasında "Tablo" ve "Eğri" atlama çipleri var; ailede yok', async () => {
    ciz(true)
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    await screen.findByRole('region', { name: 'Lineo kataloğu' })
    // Çip yazısı sözlükten: "{ad} · s.{n}"; seri sayfasında açılış sayfası tablodur (2), eğri sayfası 3.
    expect(screen.queryAllByRole('button', { name: 'Tablo · s.2' }).length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('button', { name: 'Eğri · s.3' }).length).toBeGreaterThan(0)
    cleanup()
    ciz(false)
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    await screen.findByRole('region', { name: 'Lineo kataloğu' })
    expect(screen.queryAllByRole('button', { name: /Eğri · s\./ })).toHaveLength(0)
  })

  it('aile sayfasında kip SEÇİLİ serinin tablo sayfasıyla açılır ve Tablo/Eğri şeridi çizilir; eşlemesi olmayan seçili seride kataloğun ilk sayfası, şeritsiz (Aile.dc.html:127-128)', async () => {
    const aileCiz = (secili: number) =>
      render(
        <AileSecimSaglayici varsayilan={secili}>
          <KatalogKipiKabi
            dil="tr"
            katalog="lineo"
            hata="Dosya okunamadı."
            baslik="Lineo kataloğu"
            modeller={[]}
            seriSecimi={{ sayfalar: [null, { tablo: 2, egri: 3, sonraki: null }], tabloAd: 'Tablo', egriAd: 'Eğri' }}
            metin={metin}
          >
            <KatalogKipiDugmesi dugme="Katalog modu" />
          </KatalogKipiKabi>
        </AileSecimSaglayici>,
      )
    aileCiz(1)
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    await screen.findByRole('region', { name: 'Lineo kataloğu' })
    expect(screen.queryAllByRole('button', { name: 'Tablo · s.2' }).length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('button', { name: 'Eğri · s.3' }).length).toBeGreaterThan(0)
    cleanup()
    aileCiz(0)
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    await screen.findByRole('region', { name: 'Lineo kataloğu' })
    expect(screen.queryAllByRole('button', { name: /(Tablo|Eğri) · s\./ })).toHaveLength(0)
  })

  it('tek elemanlı eşleme ([tablo]): Tablo çipi var; eğri sayfası katman yazısından bulunur, bulunamazsa Eğri çipi çizilmez (sayfa uydurulmaz)', async () => {
    yukle.veri = { ...SAYFALAR, sayfalar: SAYFALAR.sayfalar.map((p) => (p.no === 3 ? { ...p, katman: [[0, 0, 1, 'PERFORMANS EĞRİLERİ', 1, '', 1] as [number, number, number, string, number, string, number]] } : p)) }
    ciz('tekEleman')
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    await screen.findByRole('region', { name: 'Lineo kataloğu' })
    expect(screen.queryAllByRole('button', { name: 'Tablo · s.1' }).length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('button', { name: 'Eğri · s.3' }).length).toBeGreaterThan(0)
    cleanup()
    yukle.veri = SAYFALAR
    ciz('tekEleman')
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    await screen.findByRole('region', { name: 'Lineo kataloğu' })
    expect(screen.queryAllByRole('button', { name: /Eğri · s\./ })).toHaveLength(0)
  })

  it('veri okunamazsa görüntüleyici açılmaz, gövde yerinde kalır; düğmenin yanında kısa hata yazısı durur (ham anahtar yok)', async () => {
    yukle.veri = null
    ciz()
    fireEvent.click(screen.getByRole('button', { name: 'Katalog modu' }))
    const durum = await screen.findByRole('status')
    expect(durum.textContent).toBe('Dosya okunamadı.')
    expect(screen.queryByRole('region')).toBeNull()
    expect(screen.getByText('Sayfa gövdesi')).not.toBeNull()
    expect(document.body.textContent).not.toContain('⟦')
  })
})
