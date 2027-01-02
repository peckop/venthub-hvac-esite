import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dil } from '@/lib/dil'
import type { MegaMenuGrup } from '@/components/ds/shell/MegaMenu'
import TeklifOnayDuzeni from './layout'

/**
 * STS-148 (TO3-3, OPS kararı 6): müşteri teklif onay sayfası vitrin kabuğunun (`SiteShell`: üst bant, menü, alt bilgi, çerez bandı) içindedir.
 * Eski kabuksuz kurgu (STS-92/132) kalktı. Rota grubu adresi değiştirmez: adres şablonu `[lang]/teklif/[no]` aynıdır.
 * Menü grupları katalog okumasıdır; yükleyici sahte (kendi testleri lib/katalog/menu altında).
 */
const yukle = vi.hoisted(() => vi.fn<(dil: Dil) => Promise<MegaMenuGrup[]>>())
vi.mock('@/lib/katalog/menu', () => ({ menuGruplariYukle: yukle }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  usePathname: () => '/tr/teklif/TK-1',
  useRouter: () => ({ push: () => undefined }),
}))

/** jsdom Tailwind yüklemez: `md` kırılımının görünürlük sınıfları stil olarak yazılır (menu-bagla.test.tsx ile aynı). */
function ekran(mobil: boolean) {
  document.getElementById('kirilim')?.remove()
  const stil = document.createElement('style')
  stil.id = 'kirilim'
  stil.textContent = mobil ? '.hidden{display:none}' : '.md\\:hidden{display:none}.hidden{display:none}.hidden.md\\:block{display:block}'
  document.head.appendChild(stil)
  vi.stubGlobal('matchMedia', (sorgu: string) => ({
    matches: sorgu.includes('max-width') ? mobil : sorgu.includes('min-width') ? !mobil : false,
    media: sorgu,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

beforeEach(() => {
  yukle.mockReset()
  yukle.mockResolvedValue([])
  ekran(false)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const CocukMetni = 'teklif-gövdesi'
async function ciz(lang: string) {
  return render(await TeklifOnayDuzeni({ children: <main id="icerik">{CocukMetni}</main>, params: Promise.resolve({ lang }) }))
}

describe('teklif onay düzeni: vitrin kabuğunun içinde', () => {
  it.each(['tr', 'en'] as const)('%s: gövde çizilir; site kabuğu (üst bant, alt bilgi) VAR; eski zemin sarmalayıcısı ve md:hidden alt bilgi YOK', async (lang) => {
    await ciz(lang)
    expect(screen.getByText(CocukMetni)).toBeTruthy()
    expect(document.querySelector('header')).not.toBeNull()
    expect(document.querySelectorAll('footer').length).toBeGreaterThanOrEqual(1)
    expect(document.querySelector('[data-teklif-onay-zemin]')).toBeNull()
    expect(document.querySelector('[data-teklif-onay-alt]')).toBeNull()
    expect(yukle).toHaveBeenCalledWith(lang)
  })

  it.each(['tr', 'en'] as const)('%s: çerez bandı ÇİZİLİR (tercih kaydı yokken) ve çerez politikasına bağlanır', async (lang) => {
    await ciz(lang)
    const bant = await screen.findByRole('region', { name: lang === 'tr' ? /çerez/i : /cookie/i })
    expect(bant.hasAttribute('data-kabuk-cerez')).toBe(true)
    expect(bant.querySelector('a')?.getAttribute('href')).toMatch(new RegExp(`^/${lang}/`))
  })

  it('geçersiz dilde 404 (kök düzenle aynı karar); menü yükleyicisi çağrılmaz', async () => {
    await expect(ciz('xx')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(yukle).not.toHaveBeenCalled()
  })

  it('HATA YOLU: menü okuması düşerse müşteri teklifinden edilmez: gövde ve kabuk boş menüyle çizilir, hata ayrıntısı günlüğe yazılmaz', async () => {
    yukle.mockRejectedValue(new Error('menu-okuma-hatasi?k=gizli-belirtec'))
    await ciz('tr')
    expect(screen.getByText(CocukMetni)).toBeTruthy()
    expect(document.querySelector('header')).not.toBeNull()
    expect(document.querySelectorAll('footer').length).toBeGreaterThanOrEqual(1)
    expect(document.body.textContent).not.toContain('gizli-belirtec')
  })

  it('kaynakta günlük çağrısı yok: düzen hata ayrıntısını yazmaz', () => {
    const kaynak = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'layout.tsx'), 'utf8')
    expect(kaynak).not.toMatch(/console\./)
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
