import { describe, expect, it } from 'vitest'
import { adresiOku } from '@/lib/panel/liste/adres'
import { urunSorgusu, urunSuzgecVar } from './esleme'

const UUID = '3f2b8c1e-6a4d-4e7b-9c10-2d5e8f7a1b34'

describe('urunSorgusu (UL-48..UL-55)', () => {
  it('boş adres: varsayılanlar (ad artan, sayfa 1, boyut 50), süzgeçsiz', () => {
    const p = urunSorgusu(adresiOku(''))
    expect(p).toEqual({ p_ara: null, p_durum: null, p_kaynak: null, p_aile_id: null, p_fotosuz: null, p_teklif_modu: null, p_grup: null, p_tur: null, p_marka: null, p_stok: null, p_sirala: 'ad', p_yon: 'asc', p_sayfa: 1, p_boyut: 50 })
    expect(urunSuzgecVar(p)).toBe(false)
  })

  it('durum süzgeci: taslak/yayinda/arsiv p_durum olur', () => {
    for (const d of ['taslak', 'yayinda', 'arsiv']) {
      const p = urunSorgusu(adresiOku(`lk-s-durum=${d}`))
      expect(p.p_durum).toBe(d)
      expect(p.p_fotosuz).toBeNull()
    }
  })

  it('fotosuz: p_fotosuz = true ve p_durum boş', () => {
    const p = urunSorgusu(adresiOku('lk-s-durum=fotosuz'))
    expect(p.p_fotosuz).toBe(true)
    expect(p.p_durum).toBeNull()
  })

  it('bozuk durum, bozuk seri ve bilinmeyen sütun RPC\'ye gitmez (22023 olmaz)', () => {
    const p = urunSorgusu(adresiOku('lk-s-durum=gizli&lk-s-seri=abc&lk-s-marka=x&lk-o=stok:azalan'))
    expect(p.p_durum).toBeNull()
    expect(p.p_aile_id).toBeNull()
    expect(p.p_sirala).toBe('ad')
    expect(p.p_yon).toBe('asc')
    expect(urunSuzgecVar(p)).toBe(false)
  })

  it('seri: yalnız UUID biçiminde p_aile_id olur', () => {
    expect(urunSorgusu(adresiOku(`lk-s-seri=${UUID}`)).p_aile_id).toBe(UUID)
  })

  it('arama kırpılır, 100 karakterle sınırlanır; boş arama null', () => {
    expect(urunSorgusu(adresiOku('lk-q=%20%20lineo%20')).p_ara).toBe('lineo')
    expect(urunSorgusu(adresiOku(`lk-q=${'a'.repeat(300)}`)).p_ara).toHaveLength(100)
    expect(urunSorgusu(adresiOku('lk-q=%20%20')).p_ara).toBeNull()
  })

  it('sıralama yönü ve sayfa: ad azalan → desc; sayfa 1-100000 arası', () => {
    const p = urunSorgusu(adresiOku('lk-o=ad:azalan&lk-p=3'))
    expect(p.p_yon).toBe('desc')
    expect(p.p_sayfa).toBe(3)
    expect(urunSorgusu(adresiOku('lk-p=999999999')).p_sayfa).toBe(100000)
    expect(urunSorgusu(adresiOku('lk-p=-4')).p_sayfa).toBe(1)
  })

  it('kaynak ve teklif modu hiçbir zaman süzgeç olmaz', () => {
    const p = urunSorgusu(adresiOku('lk-s-kaynak=panel&lk-s-teklif=1'))
    expect(p.p_kaynak).toBeNull()
    expect(p.p_teklif_modu).toBeNull()
  })
})
