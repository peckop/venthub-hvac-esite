import { describe, expect, it } from 'vitest'
import { sunucuSayfaSayisi, sunucuSorgusu, type SunucuEsleme } from './sunucu'
import { gorunumAnahtari, gorunumOku, gorunumYaz, saklananOku, saklananYaz, siraKaydiAnahtari, siraKaydiOku, siraKaydiYaz, type DepoBenzeri } from './tercih'
import { BOS_DURUM } from './tipler'

function depo(baslangic: Record<string, string> = {}): DepoBenzeri & { veri: Record<string, string> } {
  const veri = { ...baslangic }
  return {
    veri,
    getItem: (k) => (Object.hasOwn(veri, k) ? (veri[k] ?? null) : null),
    setItem: (k, v) => {
      veri[k] = v
    },
    removeItem: (k) => {
      delete veri[k]
    },
  }
}
const bozuk: DepoBenzeri = {
  getItem: () => {
    throw new Error('kapalı')
  },
  setItem: () => {
    throw new Error('dolu')
  },
  removeItem: () => {
    throw new Error('kapalı')
  },
}

describe('tercihler (D-1, LK-2, LK-13)', () => {
  it('görünüm: yaz → oku; bozuk, boş ve geçersiz değer ve erişilemeyen depo varsayılana (tablo) düşer', () => {
    const d = depo()
    expect(gorunumOku(d, 'talepler')).toBe('tablo')
    gorunumYaz(d, 'talepler', 'kart')
    expect(d.veri[gorunumAnahtari('talepler')]).toBe('kart')
    expect(gorunumOku(d, 'talepler')).toBe('kart')
    expect(gorunumOku(depo({ [gorunumAnahtari('x')]: 'pano' }), 'x')).toBe('tablo')
    expect(gorunumOku(depo({ [gorunumAnahtari('x')]: '' }), 'x')).toBe('tablo')
    expect(gorunumOku(bozuk, 'x')).toBe('tablo')
    expect(gorunumOku(null, 'x')).toBe('tablo')
    expect(() => gorunumYaz(bozuk, 'x', 'kart')).not.toThrow()
    expect(() => gorunumYaz(null, 'x', 'kart')).not.toThrow()
  })

  it('anahtar öneki vh-liste-; liste adı anahtara güvenli girer', () => {
    expect(gorunumAnahtari('talepler')).toBe('vh-liste-gor-talepler')
    expect(siraKaydiAnahtari('cari')).toBe('vh-liste-sira-cari')
    expect(gorunumAnahtari('a b/c')).toBe('vh-liste-gor-a-b-c')
  })

  it('saklanan süzgeç kodu: geçerli küme dışı yok sayılır; null/boş silinir; bozuk depo hata vermez', () => {
    const d = depo({ k: 'alindi' })
    expect(saklananOku(d, 'k', ['alindi', 'kapandi'])).toBe('alindi')
    expect(saklananOku(d, 'k', ['kapandi'])).toBeNull()
    expect(saklananOku(d, 'k')).toBe('alindi')
    expect(saklananOku(d, 'yok')).toBeNull()
    saklananYaz(d, 'k', null)
    expect(d.veri.k).toBeUndefined()
    saklananYaz(d, 'k', 'x')
    expect(d.veri.k).toBe('x')
    expect(saklananOku(bozuk, 'k')).toBeNull()
    expect(() => saklananYaz(bozuk, 'k', 'x')).not.toThrow()
  })

  it('sıra kaydı: kimlik listesi gidiş dönüş; bozuk JSON ve dizi olmayan değer null', () => {
    const d = depo()
    siraKaydiYaz(d, 'urun', ['a', 'b'], 'k.u')
    expect(siraKaydiOku(d, 'urun', 'k.u')).toEqual(['a', 'b'])
    expect(siraKaydiOku(depo({ [siraKaydiAnahtari('x', 'k.u')]: '{bozuk' }), 'x', 'k.u')).toBeNull()
    expect(siraKaydiOku(depo({ [siraKaydiAnahtari('x', 'k.u')]: '{"a":1}' }), 'x', 'k.u')).toBeNull()
    expect(siraKaydiOku(depo({ [siraKaydiAnahtari('x', 'k.u')]: '[1,2]' }), 'x', 'k.u')).toBeNull()
    expect(siraKaydiOku(bozuk, 'x', 'k.u')).toBeNull()
    expect(() => siraKaydiYaz(bozuk, 'x', ['a'], 'k.u')).not.toThrow()
  })

  it('kapsam (TSR-299): kapsamsız sıra kaydı yazılmaz ve okunmaz; başka kapsamın kaydı görünmez; görünüş anahtarı kapsamlanır', () => {
    const d = depo()
    siraKaydiYaz(d, 'urun', ['a'], null)
    expect(d.veri).toEqual({})
    siraKaydiYaz(d, 'urun', ['a'], 'k1.u1')
    expect(siraKaydiOku(d, 'urun', null)).toBeNull()
    // Eski (kapsamsız) anahtarda kalmış kayıt da kapsam yokken okunmaz.
    expect(siraKaydiOku(depo({ [siraKaydiAnahtari('urun')]: '["a"]' }), 'urun', null)).toBeNull()
    expect(siraKaydiOku(d, 'urun', 'k1.u2')).toBeNull()
    expect(siraKaydiOku(d, 'urun', 'k1.u1')).toEqual(['a'])
    expect(gorunumAnahtari('talepler', 'k1.u1')).toBe('vh-liste-gor-talepler@k1.u1')
    expect(siraKaydiAnahtari('cari', 'k1.u1')).toBe('vh-liste-sira-cari@k1.u1')
    gorunumYaz(d, 'talepler', 'kart', 'k1.u1')
    expect(gorunumOku(d, 'talepler', 'k1.u2')).toBe('tablo')
    expect(gorunumOku(d, 'talepler', 'k1.u1')).toBe('kart')
  })
})

describe('sunucu kipi sorgu eşlemesi (D-2; katalog_panel_model_liste imzası)', () => {
  const esleme: SunucuEsleme = {
    suzgec: { durum: 'p_durum', kaynak: 'p_kaynak' },
    sira: { ad: 'ad', guncelleme: 'guncelleme' },
    varsayilanSira: { id: 'ad', yon: 'artan' },
  }

  it('boş durum: p_ara null, süzgeçler null, varsayılan sıra asc, sayfa 1, boyut 50', () => {
    expect(sunucuSorgusu(BOS_DURUM, esleme)).toEqual({ p_durum: null, p_kaynak: null, p_ara: null, p_sirala: 'ad', p_yon: 'asc', p_sayfa: 1, p_boyut: 50 })
  })

  it('dolu durum parametrelere eşlenir; azalan → desc', () => {
    const s = sunucuSorgusu({ ...BOS_DURUM, arama: '  fan ', suzgec: { durum: 'yayinda', kaynak: 'panel' }, sira: { id: 'guncelleme', yon: 'azalan' }, sayfa: 3 }, esleme)
    expect(s).toEqual({ p_durum: 'yayinda', p_kaynak: 'panel', p_ara: 'fan', p_sirala: 'guncelleme', p_yon: 'desc', p_sayfa: 3, p_boyut: 50 })
  })

  it('beyaz liste: bilinmeyen süzgeç ve sıralama sütunu sorguya girmez; arama 100 ile sınırlı; boyut 1-200', () => {
    const s = sunucuSorgusu({ ...BOS_DURUM, suzgec: { sql: "x'; drop", durum: 'taslak' }, sira: { id: 'tehlikeli', yon: 'azalan' }, arama: 'a'.repeat(150) }, esleme)
    expect(Object.keys(s).sort()).toEqual(['p_ara', 'p_boyut', 'p_durum', 'p_kaynak', 'p_sayfa', 'p_sirala', 'p_yon'])
    expect(s.p_sirala).toBe('ad')
    expect(s.p_yon).toBe('asc')
    expect(String(s.p_ara)).toHaveLength(100)
    expect(sunucuSorgusu(BOS_DURUM, { ...esleme, boyut: 9999 }).p_boyut).toBe(200)
    expect(sunucuSorgusu(BOS_DURUM, { ...esleme, boyut: 0 }).p_boyut).toBe(1)
    expect(sunucuSorgusu({ ...BOS_DURUM, sira: { id: 'constructor', yon: 'artan' } }, esleme).p_sirala).toBe('ad')
  })

  it('sayfa sayısı', () => {
    expect(sunucuSayfaSayisi(0, 50)).toBe(1)
    expect(sunucuSayfaSayisi(101, 50)).toBe(3)
  })
})
