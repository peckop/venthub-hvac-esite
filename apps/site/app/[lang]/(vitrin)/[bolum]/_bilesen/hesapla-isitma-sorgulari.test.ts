import { describe, expect, it } from 'vitest'
import { secGirdisiOku, secSorguDizgisi } from '@/lib/hesaplayici/hesapla-sec'
import { BAS, fanSorgusu, mekanDegistir } from './hesapla-durum'
import { acilisIsitmaSorgulari } from './hesapla-isitma-sorgulari'

describe('açılış ısıtma sorguları (URN-441): sayfanın kendi varsayılanından', () => {
  it('ilk sorgu sunucunun ilk HTML için hesapladığı varsayılan durumdur (BAS), çap standart çapdır', () => {
    const sorgu = fanSorgusu(BAS, 'tr')
    expect(sorgu).not.toBeNull()
    expect(acilisIsitmaSorgulari('tr')[0]).toBe(`/api/hesapla-sec?${secSorguDizgisi(sorgu!)}`)
    expect(sorgu!.cap).toBe(200)
  })

  it('her sorgu ucun kendi doğrulamasından geçer, dil sorguda yazılıdır, yinelenen yok', () => {
    for (const dil of ['tr', 'en'] as const) {
      const liste = acilisIsitmaSorgulari(dil)
      expect(liste.length).toBeGreaterThan(1)
      expect(new Set(liste).size).toBe(liste.length)
      for (const s of liste) {
        const sp = new URL(`http://x${s}`).searchParams
        expect(sp.get('lang')).toBe(dil)
        expect(secGirdisiOku(sp).tamam).toBe(true)
      }
    }
  })

  it('ziyaretçinin ilk tıklayacağı mekânlar da var (banyo, mutfak); alan sorulan mekân (ev, depo) sorgu üretmez', () => {
    const liste = acilisIsitmaSorgulari('tr')
    for (const m of ['banyo', 'mutfak'] as const) {
      const sorgu = fanSorgusu(mekanDegistir(BAS, m), 'tr')
      expect(sorgu).not.toBeNull()
      expect(liste).toContain(`/api/hesapla-sec?${secSorguDizgisi(sorgu!)}`)
    }
    for (const m of ['ev', 'depo'] as const) expect(fanSorgusu(mekanDegistir(BAS, m), 'tr')).toBeNull()
  })

  it('varsayılan durum değişirse ısıtma sorgusu da değişir (elle liste yok)', () => {
    const yeniTaban = { ...BAS, alan: '40' }
    const once = acilisIsitmaSorgulari('tr')
    const sonra = acilisIsitmaSorgulari('tr', yeniTaban)
    expect(sonra[0]).not.toBe(once[0])
    expect(sonra[0]).toBe(`/api/hesapla-sec?${secSorguDizgisi(fanSorgusu(yeniTaban, 'tr')!)}`)
  })
})
