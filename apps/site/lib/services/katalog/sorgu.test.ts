// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { KatalogOkumaHatasi } from './hata'
import { YAYINDA, listeSonucu, secim, slugKolonu, tekilSonucu } from './sorgu'
import { VITRIN_SECIMLERI } from './tipler'

describe('secim', () => {
  it('kolonları virgülle, boşluksuz birleştirir', () => {
    expect(secim(['id', 'ad_tr', 'slug_en'] as const)).toBe('id,ad_tr,slug_en')
    expect(secim(['id'] as const)).toBe('id')
  })

  it('her vitrin seçimi yıldızsız ve boşluksuz dizgi üretir ve kolonlara geri bölünür', () => {
    for (const [ad, vitrin] of Object.entries(VITRIN_SECIMLERI)) {
      const dizgi: string = secim(vitrin.kolonlar)
      expect(dizgi, `${ad} yıldız içeriyor`).not.toContain('*')
      expect(dizgi, `${ad} boşluk içeriyor`).not.toMatch(/\s/)
      expect(dizgi.split(','), `${ad} geri bölünemedi`).toEqual([...vitrin.kolonlar])
    }
  })
})

describe('slugKolonu', () => {
  it('dile göre slug kolonunu seçer', () => {
    expect(slugKolonu('tr')).toBe('slug_tr')
    expect(slugKolonu('en')).toBe('slug_en')
  })
})

describe('YAYINDA', () => {
  it('yayın durumunun tek adıdır', () => {
    expect(YAYINDA).toBe('yayinda')
  })
})

describe('listeSonucu', () => {
  it('satırları aynen döndürür', () => {
    expect(listeSonucu('katalog_marka', { data: [{ id: 'a' }, { id: 'b' }], error: null })).toEqual([{ id: 'a' }, { id: 'b' }])
  })

  it('veri boşsa ya da null ise boş dizi verir (hata değildir)', () => {
    expect(listeSonucu('katalog_marka', { data: [], error: null })).toEqual([])
    expect(listeSonucu('katalog_marka', { data: null, error: null })).toEqual([])
  })

  it('hata yutulmaz: tabloyu, kodu ve iletiyi taşıyan tipli hata fırlatır', () => {
    const sonuc = () => listeSonucu('katalog_marka', { data: null, error: { message: 'bağlantı koptu', code: '08006' } })
    expect(sonuc).toThrow(KatalogOkumaHatasi)
    try {
      sonuc()
      expect.unreachable('hata fırlatılmalıydı')
    } catch (hata) {
      expect(hata).toBeInstanceOf(KatalogOkumaHatasi)
      if (!(hata instanceof KatalogOkumaHatasi)) return
      expect(hata.name).toBe('KatalogOkumaHatasi')
      expect(hata.tablo).toBe('katalog_marka')
      expect(hata.kod).toBe('08006')
      expect(hata.message).toContain('katalog_marka')
      expect(hata.message).toContain('bağlantı koptu')
    }
  })

  it('kodsuz hatada kod undefined kalır', () => {
    try {
      listeSonucu('katalog_marka', { data: null, error: { message: 'x' } })
      expect.unreachable('hata fırlatılmalıydı')
    } catch (hata) {
      expect(hata).toBeInstanceOf(KatalogOkumaHatasi)
      expect(hata instanceof KatalogOkumaHatasi ? hata.kod : 'yanlış').toBeUndefined()
    }
  })
})

describe('tekilSonucu', () => {
  it('satırı ya da null verir', () => {
    expect(tekilSonucu('katalog_kategori', { data: { id: 'a' }, error: null })).toEqual({ id: 'a' })
    expect(tekilSonucu('katalog_kategori', { data: null, error: null })).toBeNull()
  })

  it('hata yutulmaz', () => {
    expect(() => tekilSonucu('katalog_kategori', { data: null, error: { message: 'çok satır', code: 'PGRST116' } })).toThrow(
      KatalogOkumaHatasi,
    )
  })
})
