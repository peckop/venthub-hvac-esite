import { isValidElement, type ReactElement, Suspense } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { VitrinBulunamadiGovdesi } from '../bulunamadi-sunucu'
import Yakala from './page'

/** TSR-157: yakalayıcı her zaman `notFound()` fırlatır (404 sınırı `(vitrin)/not-found.tsx`). ALT-461: fırlatma `Suspense` içinde, yedek 404 gövdesi. */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useParams: () => ({ lang: 'tr' }),
  usePathname: () => '/tr/yok-boyle-sayfa',
  useRouter: () => ({ push: () => undefined }),
}))
vi.mock('@/lib/katalog/menu', () => ({
  menuGruplariYukle: () => Promise.resolve([{ id: 'fanlar', ad: 'Fanlar', model: 12, href: '/tr/urunler/fanlar', turler: [] }]),
}))

describe('yakalayıcı rota', () => {
  it('çok parçalı bilinmeyen adres 404 fırlatır (Suspense içinde, kabuğu bozmadan)', () => {
    const kok = Yakala() as ReactElement<{ children: ReactElement<object> }>
    expect(kok.type).toBe(Suspense)
    const firlatan = kok.props.children
    expect(isValidElement(firlatan)).toBe(true)
    const cocuk = firlatan.type as () => never
    expect(() => cocuk()).toThrow('NEXT_NOT_FOUND')
  })

  it('Suspense yedeği 404 gövdesidir: sunucu çıktısında h1 ve 404 satırı var (ALT-461, kabuk bozulunca ilk HTML)', async () => {
    const kok = Yakala() as ReactElement<{ fallback: ReactElement<object> }>
    const yedek = kok.props.fallback
    expect(yedek.type).toBe(VitrinBulunamadiGovdesi)
    const html = renderToStaticMarkup(<OlcuBaglam.Provider value={false}>{await VitrinBulunamadiGovdesi()}</OlcuBaglam.Provider>)
    expect(html).toMatch(/<h1[^>]*>Bu adreste bir sayfa yok\.<\/h1>/)
    expect(html).toContain('404 · /tr/yok-boyle-sayfa')
    expect(html).toContain('<main id="icerik"')
  })
})
