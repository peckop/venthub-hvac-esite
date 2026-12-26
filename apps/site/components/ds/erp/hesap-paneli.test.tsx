import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ModuleShell } from './ModuleShell'

/**
 * Hesap paneli (STS-143, prototip `hSatirA`/`hKart`/`hBaslik`/`hGovde`): kullanıcı kartı, grup başlıkları, simgeli satırlar, ayrı Çıkış.
 * Kişi ve adresler UYDURMADIR. jsdom Tailwind/CSS değişkeni çözmez: ölçüler satır içi stil dizgisi olarak sınanır.
 */
const METIN: Record<string, string> = {
  'pn.hesap-menu': 'Hesap menüsü', 'pn.yakinda': 'Yakında', 'pn.moduller': 'Modüller', 'pn.belgeler': 'Açık belgeler', 'pn.sekme-yok': 'Açık kayıt yok',
  'pn.hg-hesap': 'Hesap', 'pn.hg-gorunum': 'Görünüm', 'pn.hg-yardim': 'Yardım', 'pn.hg-oturum': 'Oturum', 't.kapat': 'Kapat', 't.vazgec': 'Vazgeç',
}
const MODULLER = [{ id: 'masa', ad: 'Masa', ana: true }, { id: 'satis', ad: 'Satış', menu: [{ id: 'teklifler', ad: 'Teklifler' }] }]

type Satir = NonNullable<NonNullable<React.ComponentProps<typeof ModuleShell>['hesap']>['satirlar']>[number]
const IC = 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E'
const SATIRLAR: Satir[] = [
  { id: 'ayarlar', ad: 'Ayarlar', grup: 'hesap', simge: IC, href: '/ayar' },
  { id: 'abonelik', ad: 'Abonelik', grup: 'hesap', simge: IC, yakinda: true },
  { id: 'tablo', ad: 'Tablolar: ferah', grup: 'gorunum', simge: IC, onClick: vi.fn() },
  { id: 'kisayol', ad: 'Klavye kısayolları', grup: 'yardim', simge: IC },
  { id: 'yardim', ad: 'Yardım', grup: 'yardim', simge: IC },
  { id: 'site', ad: 'Siteyi gör', grup: 'oturum', simge: IC, href: 'https://ornek.test' },
  { id: 'cikis', ad: 'Çıkış yap', grup: 'oturum', simge: IC },
]

function ac(satirlar: Satir[] = SATIRLAR, ek: { alt?: string; ad?: string; harf?: string } = {}) {
  render(
    <ModuleShell yeniGorunum moduller={MODULLER} secili="teklifler" metin={METIN} kullaniciHarf={ek.harf ?? 'AY'} kullaniciAd={ek.ad ?? 'Ayşe Yılmaz'} hesap={{ baslik: 'Hesap', alt: ek.alt, satirlar }}>
      {null}
    </ModuleShell>,
  )
  fireEvent.click(screen.getByRole('button', { name: /AY|ÖK/ }))
  return screen.getByRole('dialog')
}
afterEach(cleanup)

describe('hesap paneli', () => {
  it('kullanıcı kartı: baş harf yuvarlağı, ad kalın, alt satır adı tekrar etmez; ölçüler prototipteki gibi', () => {
    const pano = ac(SATIRLAR, { alt: 'Ayşe Yılmaz · Yönetici' })
    const kart = pano.querySelector('[data-hesap-kart]') as HTMLElement
    expect(kart).toBeTruthy()
    expect(kart.style.padding).toBe('var(--bosluk-12)')
    expect(kart.style.gap).toBe('var(--bosluk-12)')
    expect(kart.style.borderRadius).toBe('var(--radius-kucuk)')
    expect(kart.style.background).toContain('--primary-navy')
    expect(kart.style.border).toContain('--border-row')
    const [harf, metinler] = Array.from(kart.children) as HTMLElement[]
    expect(harf?.textContent).toBe('AY')
    expect(harf?.style.width).toContain('--kontrol-40')
    expect(harf?.style.borderRadius).toBe('50%')
    expect(harf?.style.fontWeight).toBe('700')
    const [ad, alt] = Array.from(metinler?.children ?? []) as HTMLElement[]
    expect(ad?.textContent).toBe('Ayşe Yılmaz')
    expect(ad?.style.fontWeight).toBe('700')
    expect(alt?.textContent).toBe('Yönetici')
  })

  it('alt satır yalnız adı içeriyorsa hiç çizilmez', () => {
    const pano = ac(SATIRLAR, { alt: 'Ayşe Yılmaz' })
    const kart = pano.querySelector('[data-hesap-kart]') as HTMLElement
    expect(kart.querySelectorAll('span > span')).toHaveLength(1)
    expect(kart.textContent).toBe('AYAyşe Yılmaz')
  })

  it('grup başlıkları HESAP, GÖRÜNÜM, YARDIM, OTURUM sırasında; büyük harf ve harf aralığı stille', () => {
    const pano = ac()
    const basliklar = [...pano.querySelectorAll('[data-hesap-grup]')] as HTMLElement[]
    expect(basliklar.map((b) => b.textContent)).toEqual(['Hesap', 'Görünüm', 'Yardım', 'Oturum'])
    expect(basliklar.map((b) => b.getAttribute('data-hesap-grup'))).toEqual(['hesap', 'gorunum', 'yardim', 'oturum'])
    for (const b of basliklar) {
      expect(b.style.textTransform).toBe('uppercase')
      expect(b.style.letterSpacing).toBe('0.04em')
      expect(b.style.fontWeight).toBe('700')
      expect(b.style.padding).toBe('var(--bosluk-12) var(--bosluk-12) var(--bosluk-4)')
    }
  })

  it('satır sırası: grup içinde verilen sıra, Siteyi gör Çıkış\'tan önce; Çıkış ayrı bölümde', () => {
    const pano = ac()
    const sira = [...pano.querySelectorAll('[data-hesap-satir]')].map((a) => a.getAttribute('data-hesap-satir'))
    expect(sira).toEqual(['ayarlar', 'abonelik', 'tablo', 'kisayol', 'yardim', 'site', 'cikis'])
    expect(sira.indexOf('site')).toBeLessThan(sira.indexOf('cikis'))
  })

  it('her satırda 20 px simge kutusu ve img; img sayısı simgeli satır sayısı kadar', () => {
    const pano = ac()
    expect(pano.querySelectorAll('[data-hesap-satir] img')).toHaveLength(7)
    const ilk = pano.querySelector('[data-hesap-satir="ayarlar"]') as HTMLElement
    const kutu = ilk.firstElementChild as HTMLElement
    expect(kutu.getAttribute('aria-hidden')).toBe('true')
    expect(kutu.style.width).toContain('--simge-20')
    expect(ilk.style.gap).toBe('var(--bosluk-10)')
    expect(ilk.style.fontWeight).toBe('600')
    expect(ilk.style.color).toContain('--text-strong')
    expect(ilk.style.minHeight).toBe('var(--hedef-min)')
  })

  it('simgesiz satır da simge kutusunu ayırır (hizalama), img çizmez', () => {
    const pano = ac([{ id: 'a', ad: 'Düz', grup: 'hesap' }, { id: 'b', ad: 'Simgeli', grup: 'hesap', simge: IC }])
    expect(pano.querySelectorAll('img')).toHaveLength(1)
    expect((pano.querySelector('[data-hesap-satir="a"]') as HTMLElement).firstElementChild?.getAttribute('aria-hidden')).toBe('true')
  })

  it('Çıkış yap: üstte 1 px ayırıcı (marginTop 12, paddingTop 8), tehlike rengi; öteki satırlar tehlike rengi değil', () => {
    const pano = ac()
    const bolum = pano.querySelector('[data-hesap-cikis]') as HTMLElement
    expect(bolum.style.marginTop).toBe('var(--bosluk-12)')
    expect(bolum.style.paddingTop).toBe('var(--bosluk-8)')
    expect(bolum.style.borderTop).toContain('--cizgi-ince')
    expect(bolum.style.borderTop).toContain('--border-row')
    const cikis = bolum.querySelector('[data-hesap-satir="cikis"]') as HTMLElement
    expect(cikis.style.color).toContain('--status-danger')
    for (const id of ['ayarlar', 'site', 'yardim']) expect((pano.querySelector(`[data-hesap-satir="${id}"]`) as HTMLElement).style.color).not.toContain('--status-danger')
    expect(pano.querySelectorAll('[data-hesap-cikis]')).toHaveLength(1)
  })

  it('pasif satır (Abonelik): bağlantı yok, aria-disabled, "Yakında" ve soluk simge; tıklanınca panel kapanmaz', () => {
    const pano = ac()
    const abonelik = pano.querySelector('[data-hesap-satir="abonelik"]') as HTMLElement
    expect(abonelik.getAttribute('aria-disabled')).toBe('true')
    expect(abonelik.hasAttribute('href')).toBe(false)
    expect(within(abonelik).getByText('Yakında')).toBeTruthy()
    expect(abonelik.style.color).toContain('--text-body')
    expect((abonelik.querySelector('img') as HTMLElement).style.opacity).toBe('0.5')
    fireEvent.click(abonelik)
    expect(screen.queryByRole('dialog')).toBeTruthy()
  })

  it('Abonelik (prototip): aria-disabled="true", metin rengi text-body, "Yakında", tıklanınca onClick çağrılmaz ve tost çıkmaz', () => {
    const tikla = vi.fn()
    const pano = ac([{ id: 'abonelik', ad: 'Abonelik', grup: 'hesap', simge: IC, yakinda: true, onClick: tikla }])
    const abonelik = pano.querySelector('[data-hesap-satir="abonelik"]') as HTMLElement
    expect(abonelik.getAttribute('aria-disabled')).toBe('true')
    expect(abonelik.style.color).toContain('--text-body')
    expect(abonelik.style.cursor).toBe('default')
    expect(abonelik.textContent).toContain('Yakında')
    fireEvent.click(abonelik)
    expect(tikla).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeTruthy()
  })

  it('grup yoksa başlık çizilmez: grupsuz satırlar kartın altında düz liste, başlıksız', () => {
    const pano = ac([{ id: 'a', ad: 'Ayarlar', href: '/ayar' }, { id: 'b', ad: 'Abonelik' }, { id: 'c', ad: 'Çıkış yap', yakinda: true }])
    expect(pano.querySelectorAll('[data-hesap-grup]')).toHaveLength(0)
    expect([...pano.querySelectorAll('a')].map((a) => a.textContent?.replace('Yakında', ''))).toEqual(['Ayarlar', 'Abonelik', 'Çıkış yap'])
  })

  it('yalnız dolu gruplar başlık alır (boş grubun başlığı çizilmez)', () => {
    const pano = ac([{ id: 'a', ad: 'Ayarlar', grup: 'hesap' }, { id: 'cikis', ad: 'Çıkış yap', grup: 'oturum' }])
    expect([...pano.querySelectorAll('[data-hesap-grup]')].map((b) => b.textContent)).toEqual(['Hesap'])
  })

  it('satıra basınca onClick çağrılır ve panel kapanır; Escape da kapatır', () => {
    const tikla = vi.fn()
    const pano = ac([{ id: 'tablo', ad: 'Tablolar: ferah', grup: 'gorunum', onClick: tikla }])
    fireEvent.click(pano.querySelector('[data-hesap-satir="tablo"]') as HTMLElement)
    expect(tikla).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /AY/ }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('başlık görünür ad, alt satır Panel; dialog adı adAria (Hesap menüsü); kullanıcı adı yalnız kartta', () => {
    render(
      <ModuleShell yeniGorunum moduller={MODULLER} secili="teklifler" metin={METIN} kullaniciHarf="AY" kullaniciAd="Ayşe Yılmaz" hesap={{ baslik: 'VentHub', adAria: 'Hesap menüsü', alt: 'Panel', satirlar: SATIRLAR }}>
        {null}
      </ModuleShell>,
    )
    fireEvent.click(screen.getByRole('button', { name: /AY|ÖK/ }))
    const pano = screen.getByRole('dialog', { name: 'Hesap menüsü' })
    expect(within(pano).getByText('VentHub').style.fontWeight).toBe('700')
    const ust = within(pano).getByText('VentHub').parentElement as HTMLElement
    expect(ust.textContent).toBe('VentHubPanel')
    expect(pano.textContent?.match(/Ayşe Yılmaz/g)).toHaveLength(1)
    expect((pano.querySelector('[data-hesap-kart]') as HTMLElement).textContent).toContain('Ayşe Yılmaz')
  })

  it('alt satır "<ad> · Panel": başlık altında tam görünür, kart alt satırı adı süzüp yalnız "Panel" der (prototip hAlt)', () => {
    render(
      <ModuleShell yeniGorunum moduller={MODULLER} secili="teklifler" metin={METIN} kullaniciHarf="AY" kullaniciAd="Ayşe Yılmaz" hesap={{ baslik: 'VentHub', adAria: 'Hesap menüsü', alt: 'Ayşe Yılmaz · Panel', satirlar: SATIRLAR }}>
        {null}
      </ModuleShell>,
    )
    fireEvent.click(screen.getByRole('button', { name: /AY|ÖK/ }))
    const pano = screen.getByRole('dialog', { name: 'Hesap menüsü' })
    const kart = pano.querySelector('[data-hesap-kart]') as HTMLElement
    expect(kart.textContent).toBe('AYAyşe YılmazPanel')
    expect(within(pano).getByText('Ayşe Yılmaz · Panel')).toBeTruthy()
  })

  it('adAria verilmezse dialog adı başlıktır (öteki çağıranlar değişmez)', () => {
    const pano = ac()
    expect(pano.getAttribute('aria-label')).toBe('Hesap')
  })

  it('erişilebilirlik: axe ihlali yok', async () => {
    const pano = ac()
    expect((await axe(pano)).violations).toEqual([])
  })
})
