import { cleanup, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PanelDuzeni from '@/app/[lang]/(panel)/panel/layout'
import { PanelGezinmeKabugu } from '@/components/panel/panel-gezinme-kabugu'
import VitrinDuzeni from '@/app/[lang]/(vitrin)/layout'
import { kabukMetniDilden, kabukMetniParametreden } from './dilden-metin'
import { KABUK_ANAHTARLARI, PanelShell, SiteShell, type KabukMetni } from './index'
import { PANEL_MODUL_ANAHTARLARI } from './metin'

/**
 * Kabuk metni sözlükten gelir (ALT-261 Dalga 0, TSR-104). Önceki hâl: düzenler kabuğa `metin` vermiyordu, ekranda
 * anahtarın kendisi ('kabuk.icerigeAtla' gibi) görünüyordu; şimdi beş terim prototipin mevcut anahtarına bağlı
 * (`pn.icerige-gec` "İçeriğe geç", `tx.e_konumN` "Konum" gibi), ikisi site-ek'te. Bu dosya GERÇEK düzenleri ve GERÇEK
 * sözlüğü çizer (kabuk.test.tsx kabuğun mantığını elle verilen sözlükle sınar; burada sözlük bağlantısı sınanır).
 * Panel düzeninin oturum kapısı DI dışı Supabase istemcisi kurar; bu testte kapı sahtelenir (kapının kendi testi
 * lib/yetki/*.test.ts). Sahte kapı çağrıldığı için düzenin kapıyı hâlâ ÇAĞIRDIĞI da ölçülür; ayrıca kapının `params`
 * okunmadan ÖNCE çağrıldığı (düzenin ilk işi olduğu) sıra kaydıyla ölçülür.
 */
const kapi = vi.hoisted(() => ({ panelKapisi: vi.fn(async (): Promise<void> => undefined) }))
vi.mock('@/lib/yetki', () => kapi)
/** Panel düzeni avatar için oturumdaki kullanıcıyı da okur (TSR-268); testte oturum ve sunucu istemcisi yok. */
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: async () => ({}) }))
vi.mock('@/lib/panel/kullanici', () => ({ panelKullanicisi: async () => ({ harf: 'OR', ad: 'ornek.kisi@venthub.test' }) }))
/** Panel düzeni artık istemci gezinme kabuğunu (usePathname, useRouter) çizer; testte uygulama yönlendiricisi yok. */
vi.mock('next/navigation', async (gercek) => ({
  ...(await gercek<Record<string, unknown>>()),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/tr/panel',
}))

/** Olay sırası kaydı: kapı çağrısı ve `params`'ın beklenmesi. */
const sira: string[] = []

/** `await` edildiğinde sıra kaydına 'params' yazan gerçek bir Promise alt sınıfı (kapı ile okuma sırasını ölçer). */
class IzlenenParametre extends Promise<{ lang: string }> {
  override then<A = { lang: string }, B = never>(
    cozulunce?: ((deger: { lang: string }) => A | PromiseLike<A>) | null,
    reddedilince?: ((neden: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    sira.push('params')
    return super.then(cozulunce, reddedilince)
  }
}

afterEach(() => {
  cleanup()
  kapi.panelKapisi.mockReset()
  kapi.panelKapisi.mockImplementation(async () => undefined)
  sira.length = 0
})

const SAYFA = <main id="icerik">Sayfa gövdesi</main>
const parametre = (lang: string) => Promise.resolve({ lang })
const ANAHTAR_DEGERLERI = Object.values(KABUK_ANAHTARLARI)

/** Çizilen DOM'da anahtarın kendisi yok: görünen metinde de erişilebilir adlarda da. */
function anahtarGorunmez(kap: HTMLElement) {
  for (const anahtar of ANAHTAR_DEGERLERI) {
    expect(kap.textContent ?? '', anahtar).not.toContain(anahtar)
    for (const oge of kap.querySelectorAll('[aria-label]')) {
      expect(oge.getAttribute('aria-label') ?? '', anahtar).not.toContain(anahtar)
    }
  }
}

describe('düzenler: kabuk metni sözlükten gelir', () => {
  it('vitrin düzeni TR: "İçeriğe geç" görünür, "pn.icerige-gec" görünmez', async () => {
    const { container } = render(await VitrinDuzeni({ children: SAYFA, params: parametre('tr') }))
    expect(screen.getByText('İçeriğe geç')).toBeTruthy()
    expect(screen.queryByText(KABUK_ANAHTARLARI.icerigeAtla)).toBeNull()
    expect(screen.getByText('Sayfa gövdesi')).toBeTruthy()
    anahtarGorunmez(container)
  })

  it('vitrin düzeni EN: "Skip to content" görünür', async () => {
    const { container } = render(await VitrinDuzeni({ children: SAYFA, params: parametre('en') }))
    expect(screen.getByText('Skip to content')).toBeTruthy()
    expect(screen.queryByText('İçeriğe geç')).toBeNull()
    anahtarGorunmez(container)
  })

  it('panel düzeni TR ve EN: kapı çağrılır, atla bağlantısı dile göre görünür', async () => {
    const tr = render(await PanelDuzeni({ children: SAYFA, params: parametre('tr') }))
    expect(screen.getByText('İçeriğe geç')).toBeTruthy()
    expect(screen.queryByText(KABUK_ANAHTARLARI.icerigeAtla)).toBeNull()
    anahtarGorunmez(tr.container)
    cleanup()
    const en = render(await PanelDuzeni({ children: SAYFA, params: parametre('en') }))
    expect(screen.getByText('Skip to content')).toBeTruthy()
    anahtarGorunmez(en.container)
    expect(kapi.panelKapisi).toHaveBeenCalledTimes(2)
  })

  it('geçersiz dil 404 verir; kabuk çizilmez (vitrin ve panel)', async () => {
    const notFound = { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' }
    await expect(VitrinDuzeni({ children: SAYFA, params: parametre('de') })).rejects.toMatchObject(notFound)
    await expect(PanelDuzeni({ children: SAYFA, params: parametre('de') })).rejects.toMatchObject(notFound)
    await expect(kabukMetniParametreden(parametre(''))).rejects.toMatchObject(notFound)
  })

  it('kabuğa YALNIZ kabuk anahtarları gider: yedi dizgi, tam sözlük değil (kural 4)', async () => {
    // Vitrin düzeni kabuğu istemci sağlayıcılarıyla sarabilir (STS-40 teklif listesi); SiteShell'e kadar soyulur.
    let vitrin = (await VitrinDuzeni({ children: SAYFA, params: parametre('tr') })) as ReactElement<{ metin?: KabukMetni; children?: ReactElement }>
    while (vitrin.type !== SiteShell && vitrin.props.children) vitrin = vitrin.props.children as typeof vitrin
    const panel = (await PanelDuzeni({ children: SAYFA, params: parametre('en') })) as ReactElement<{
      metin: KabukMetni
      modul: { moduller: unknown; metin: Record<string, string> }
    }>
    for (const eleman of [vitrin, panel]) {
      expect(Object.keys(eleman.props.metin ?? {}).sort()).toEqual([...ANAHTAR_DEGERLERI].sort())
      expect(Object.values(eleman.props.metin ?? {}).every((deger) => typeof deger === 'string' && deger !== '')).toBe(true)
    }
    expect(vitrin.type).toBe(SiteShell)
    expect(panel.type).toBe(PanelGezinmeKabugu)
    // Modül menüsü yuvası menü verisi, modül metni ve avatar/hesap menüsü alanları (kullaniciHarf, kullaniciAd, siteHref; TSR-268) ve simge adresleri (simgeler; sunucuda kurulur, istemci SVG içe almaz) taşır; modül metni tam sözlük değil, PANEL_MODUL_ANAHTARLARI (+ pn.kapat) kadardır.
    expect(Object.keys(panel.props.modul).sort()).toEqual(['kullaniciAd', 'kullaniciHarf', 'metin', 'moduller', 'simgeler', 'siteHref', 'yardimGetir'])
    expect(Object.keys(panel.props.modul.metin).sort()).toEqual([...new Set([...PANEL_MODUL_ANAHTARLARI, 'pn.kapat'])].sort())
  })
})

describe('panel düzeni: kapı ilk iştir (kabuğa ve dile hiçbir şey ulaşmadan)', () => {
  it('kapı reddederse params HİÇ okunmaz ve kabuk çizilmez', async () => {
    kapi.panelKapisi.mockImplementationOnce(async () => {
      sira.push('kapi')
      throw new Error('NEXT_NOT_FOUND')
    })
    await expect(PanelDuzeni({ children: SAYFA, params: IzlenenParametre.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(sira).toEqual(['kapi'])
  })

  it('kapı geçince sıra: önce kapı, sonra params', async () => {
    kapi.panelKapisi.mockImplementationOnce(async () => {
      sira.push('kapi')
    })
    await PanelDuzeni({ children: SAYFA, params: IzlenenParametre.resolve({ lang: 'en' }) })
    expect(sira).toEqual(['kapi', 'params'])
  })

  it('negatif çapa: izleyici gerçekten kaydeder (params beklenince sıraya düşer)', async () => {
    await IzlenenParametre.resolve({ lang: 'tr' })
    expect(sira).toEqual(['params'])
  })
})

describe('kabuk metni: dolu yuvalarla gerçek sözlük', () => {
  it('SiteShell, bütün yuvalar doluyken TR adları taşır; anahtar görünmez', () => {
    const { container } = render(
      <SiteShell metin={kabukMetniDilden('tr')} marka={<span>M</span>} menu={<ul><li>Ü</li></ul>} dilSecici={<span>EN</span>}>
        {SAYFA}
      </SiteShell>,
    )
    expect(screen.getByRole('navigation', { name: 'Ana gezinme' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Dil' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Menü' })).toBeTruthy()
    anahtarGorunmez(container)
  })

  it('SiteShell EN adları: Main navigation, Language, Menu', () => {
    const { container } = render(
      <SiteShell metin={kabukMetniDilden('en')} marka={<span>M</span>} menu={<ul><li>Ü</li></ul>} dilSecici={<span>TR</span>}>
        {SAYFA}
      </SiteShell>,
    )
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Language' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Menu' })).toBeTruthy()
    anahtarGorunmez(container)
  })

  it('PanelShell TR ve EN adları: panel menüsü, kırıntı, araçlar', () => {
    const yuvalar = { marka: <span>P</span>, menu: <ul><li>T</li></ul>, araclar: <button type="button">B</button>, kirinti: <ol><li>P</li></ol> }
    const tr = render(<PanelShell metin={kabukMetniDilden('tr')} {...yuvalar}>{SAYFA}</PanelShell>)
    expect(screen.getByRole('navigation', { name: 'Panel menüsü' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Konum' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Araçlar' })).toBeTruthy()
    anahtarGorunmez(tr.container)
    cleanup()
    const en = render(<PanelShell metin={kabukMetniDilden('en')} {...yuvalar}>{SAYFA}</PanelShell>)
    expect(screen.getByRole('navigation', { name: 'Panel menu' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Tools' })).toBeTruthy()
    anahtarGorunmez(en.container)
  })

  it('negatif çapa: metin verilmezse anahtarın kendisi görünür (dedektör gerçekten çalışıyor)', () => {
    const { container } = render(<SiteShell>{SAYFA}</SiteShell>)
    expect(screen.getByText(KABUK_ANAHTARLARI.icerigeAtla)).toBeTruthy()
    expect(() => anahtarGorunmez(container)).toThrow()
  })
})
