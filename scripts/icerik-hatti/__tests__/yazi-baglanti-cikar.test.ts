import { describe, expect, it } from 'vitest'
// @ts-expect-error .mjs betik
import { HEDEF, YENI_TARIH, argumanlar, baglantiyiCikar, guncelSatir } from '../yazi-baglanti-cikar.mjs'

const GOVDE = [
  { t: 'md', x: `# Başlık\n\n- [A](vh:aile/a)\n- [VORT yuvarlak](${HEDEF})\n- [B](vh:aile/b)\n\nSon cümle.` },
]

describe('yazi-baglanti-cikar', () => {
  it('yalnız hedef bağ satırını çıkarır, diğer satırlara dokunmaz', () => {
    const yeni = baglantiyiCikar(GOVDE)
    expect(yeni[0].x).toBe('# Başlık\n\n- [A](vh:aile/a)\n- [B](vh:aile/b)\n\nSon cümle.')
    expect(GOVDE[0].x).toContain(HEDEF)
  })

  it('bağ yoksa ya da birden çok yerde geçiyorsa hata verir', () => {
    expect(() => baglantiyiCikar([{ t: 'md', x: 'bağ yok' }])).toThrow(/0 satırda/)
    expect(() => baglantiyiCikar([{ t: 'md', x: `- [x](${HEDEF})\n- [y](${HEDEF})` }])).toThrow(/2 satırda/)
  })

  it('md olmayan blokları olduğu gibi bırakır', () => {
    const blok = { t: 'gorsel', x: 1 }
    expect(baglantiyiCikar([blok, ...GOVDE])[0]).toBe(blok)
  })

  it('guncelSatir yalnız govde ve guncelleme_tarihi değiştirir', () => {
    const satir = { kod: 'k', baslik_tr: 'b', govde: GOVDE, guncelleme_tarihi: '2026-11-29', tarih_gizli: true }
    const yeni = guncelSatir(satir)
    expect(yeni.guncelleme_tarihi).toBe(YENI_TARIH)
    expect({ ...yeni, govde: null, guncelleme_tarihi: null }).toEqual({ ...satir, govde: null, guncelleme_tarihi: null })
  })

  it('argümanlar: kiraci ve cikti zorunlu, yaz ile geri-al birlikte olmaz', () => {
    expect(() => argumanlar(['--cikti', 'd'])).toThrow(/kiraci/)
    expect(() => argumanlar(['--kiraci', 'k'])).toThrow(/cikti/)
    expect(() => argumanlar(['--kiraci', 'k', '--cikti', 'd', '--yaz', '--geri-al', 'y.json'])).toThrow(/birlikte/)
    expect(argumanlar(['--kiraci', 'k', '--cikti', 'd'])).toEqual({ yaz: false, kiraci: 'k', cikti: 'd' })
  })
})
