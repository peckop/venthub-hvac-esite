import { describe, expect, it, vi } from 'vitest'
import type { MegaMenuGrup, MegaMenuTur } from '../ds/shell/MegaMenu'
import { urunAgaci, yoldakiDugum } from './urun-agaci'

/** TSR-136: tür altındaki seri kademesi (prototip `VHKatalog.agac`: yalnız 2+ serili türde). */
const tikla = vi.fn()
const kok = { ad: 'Ürünler', href: '/urunler' }

function turDugumu(seriler: MegaMenuTur['seriler']) {
  const gruplar: MegaMenuGrup[] = [{ id: 'fanlar', ad: 'Fanlar', turler: [{ id: 'kanal', ad: 'Kanal Fanları', model: 7, seriler }] }]
  const agac = urunAgaci(gruplar, kok, tikla)
  return agac?.[0]?.cocuklar?.[0]?.cocuklar?.[0]
}

describe('urunAgaci: seri kademesi', () => {
  it('2+ serili türde serileri tür altına, verilen sırayla ve önekli kimlikle koyar', () => {
    const tur = turDugumu([
      { id: 'lineo', ad: 'Lineo', marka: 'Vortice', model: 4, href: '/urun/lineo', foto: '/lineo.webp' },
      { id: 'ca-md', ad: 'CA MD', model: 3 },
    ])
    expect(tur?.cocuklar).toEqual([
      { id: 's:lineo', ad: 'Lineo', seviye: 'seri', marka: 'Vortice', n: 4, href: '/urun/lineo', foto: '/lineo.webp', onClick: tikla },
      { id: 's:ca-md', ad: 'CA MD', seviye: 'seri', n: 3, onClick: tikla },
    ])
  })

  it('modeli olmayan seri çizilmez', () => {
    const tur = turDugumu([
      { id: 'a', ad: 'A', model: 2 },
      { id: 'bos', ad: 'Boş', model: 0 },
      { id: 'b', ad: 'B', model: 1 },
    ])
    expect(tur?.cocuklar?.map((s) => s.id)).toEqual(['s:a', 's:b'])
  })

  it.each([
    ['seri verisi yok', undefined],
    ['boş liste', []],
    ['tek seri', [{ id: 'a', ad: 'A', model: 7 }]],
    ['modeli olan tek seri', [{ id: 'a', ad: 'A', model: 7 }, { id: 'bos', ad: 'Boş', model: 0 }]],
  ])('%s: tür açılmaz', (_durum, seriler) => {
    const tur = turDugumu(seriler)
    expect(tur?.id).toBe('t:kanal')
    expect(tur?.cocuklar).toBeUndefined()
  })

  it('bulunulan seri adresi seri düğümünü işaretler', () => {
    const agac = urunAgaci(
      [{ id: 'fanlar', ad: 'Fanlar', turler: [{ id: 'kanal', ad: 'Kanal Fanları', model: 7, seriler: [{ id: 'a', ad: 'A', model: 4, href: '/urun/a' }, { id: 'b', ad: 'B', model: 3 }] }] }],
      kok,
      tikla,
    )
    expect(yoldakiDugum(agac ?? [], '/urun/a')).toBe('s:a')
  })
})
