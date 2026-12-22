import { describe, expect, it } from 'vitest'
import type { KokGrubu } from './icerik'
import { kategoriSeviyesi } from './kategori-seviye'

const GRUPLAR: KokGrubu[] = [
  {
    slug: 'konut',
    ad: 'Konut',
    href: '/tr/urunler/konut-havalandirma-urunleri',
    modelSayisi: 3,
    turler: [
      { slug: 'banyo', ad: 'Banyo Fanları', href: '/tr/urunler/banyo-fanlari', modelSayisi: 3, seriler: [] },
      { slug: 'adressiz', ad: 'Adressiz', modelSayisi: 0, seriler: [] },
    ],
  },
  { slug: 'adressiz-grup', ad: 'Adressiz grup', modelSayisi: 0, turler: [] },
]

describe('kategoriSeviyesi: grup mu, tür mü', () => {
  it('grup adresi grup, tür adresi tür', () => {
    expect(kategoriSeviyesi(GRUPLAR, '/tr/urunler/konut-havalandirma-urunleri')).toBe('grup')
    expect(kategoriSeviyesi(GRUPLAR, '/tr/urunler/banyo-fanlari')).toBe('tur')
  })

  it('ağaçta olmayan adres ve adressiz düğüm null (genel gövdeye düşülür)', () => {
    expect(kategoriSeviyesi(GRUPLAR, '/tr/urunler/yok')).toBeNull()
    expect(kategoriSeviyesi(GRUPLAR, '')).toBeNull()
    expect(kategoriSeviyesi([], '/tr/urunler/banyo-fanlari')).toBeNull()
  })
})
