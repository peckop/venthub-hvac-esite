import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TeklifOnayDuzeni from './layout'

/**
 * STS-92 (FARK 2): müşteri teklif onay sayfası KENDİ rota grubunda; sitenin üst bandı, menüsü ve alt bilgisi (`SiteShell`) YOK, çerez
 * bandı KALIR (prototip yalnız `MusteriPortalBaslik` taşır). Rota grubu adresi değiştirmez: adres şablonu `[lang]/teklif/[no]` aynıdır.
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  usePathname: () => '/tr/teklif/TK-1',
  useRouter: () => ({ push: () => undefined }),
}))

afterEach(cleanup)

const CocukMetni = 'teklif-gövdesi'
async function ciz(lang: string) {
  return render(await TeklifOnayDuzeni({ children: <main id="icerik">{CocukMetni}</main>, params: Promise.resolve({ lang }) }))
}

describe('teklif onay düzeni: kabuksuz, çerez bandı var', () => {
  it('gövde çizilir; site kabuğu (üst bant, menü, alt bilgi, atla bağlantısı) YOK', async () => {
    await ciz('tr')
    expect(screen.getByText(CocukMetni)).toBeTruthy()
    expect(document.querySelector('[data-kabuk="vitrin"]')).toBeNull()
    expect(document.querySelector('[data-kabuk-baslik]')).toBeNull()
    expect(document.querySelector('header')).toBeNull()
    expect(document.querySelector('footer')).toBeNull()
    expect(document.querySelector('nav')).toBeNull()
  })

  it.each(['tr', 'en'] as const)('%s: çerez bandı ÇİZİLİR (tercih kaydı yokken) ve çerez politikasına bağlanır', async (lang) => {
    await ciz(lang)
    const bant = await screen.findByRole('region', { name: lang === 'tr' ? /çerez/i : /cookie/i })
    expect(bant.hasAttribute('data-kabuk-cerez')).toBe(true)
    expect(bant.querySelector('a')?.getAttribute('href')).toMatch(new RegExp(`^/${lang}/`))
  })

  it('geçersiz dilde 404 (kök düzenle aynı karar)', async () => {
    await expect(ciz('xx')).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('adres değişmez: rota grubu URL parçası değildir', () => {
  const burasi = path.dirname(fileURLToPath(import.meta.url))
  it('teklif sayfası bu grubun altında ve (vitrin) altında DEĞİL; grup adı atılınca şablon [lang]/teklif/[no]', () => {
    expect(readdirSync(path.join(burasi, 'teklif', '[no]'))).toContain('page.tsx')
    expect(() => readdirSync(path.join(burasi, '..', '(vitrin)', 'teklif'))).toThrow()
    const yol = path.relative(path.join(burasi, '..', '..'), path.join(burasi, 'teklif', '[no]')).split(path.sep).join('/')
    expect(yol.split('/').filter((p) => !(p.startsWith('(') && p.endsWith(')'))).join('/')).toBe('[lang]/teklif/[no]')
  })
})
