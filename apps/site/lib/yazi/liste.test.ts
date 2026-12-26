// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KatalogAile, KatalogModelGorsel, KatalogModelOzet, KatalogRehberAile, KatalogYaziOzeti } from '../services/katalog/tipler'
import { yaziListesi, type YaziListeYukleyicileri } from './liste'

const yazi = (ozellik: Partial<KatalogYaziOzeti>): KatalogYaziOzeti => ({
  id: 'y', kod: 'kod', slug_tr: 'slug', slug_en: null, baslik_tr: 'Başlık', baslik_en: null, kart_ozeti_tr: 'Özet', kart_ozeti_en: null,
  raf: 'verimlilik', okuma_dk: 7, guncelleme_tarihi: '2026-12-01', yayin_tarihi: null, ...ozellik,
})

const A = yazi({ id: 'y-a', kod: 'a-yazi', slug_tr: 'a-yazi-slug', guncelleme_tarihi: '2026-11-01' })
const B = yazi({ id: 'y-b', kod: 'b-yazi', slug_tr: 'b-yazi-slug', guncelleme_tarihi: '2026-12-10', kart_ozeti_tr: '  ' })
const C = yazi({ id: 'y-c', kod: 'c-yazi', slug_tr: 'c-yazi-slug', guncelleme_tarihi: null, okuma_dk: null, raf: null })
const D = yazi({ id: 'y-d', kod: 'd-yazi', slug_tr: 'd-yazi-slug', guncelleme_tarihi: '2026-11-01' })

function yukleyiciler(ozellik: Partial<YaziListeYukleyicileri> = {}): YaziListeYukleyicileri {
  return {
    yaziOzetleri: async () => [A, B, C, D],
    rehberAileBaglari: async () => [],
    yayindakiSeriler: async () => [],
    fotografliModeller: async () => [],
    aileModelleri: async () => [],
    modelGorselleri: async () => [],
    ...ozellik,
  }
}

describe('yaziListesi', () => {
  it('TR: güncelleme tarihine göre yeniden eskiye; eşitte kod sırası; tarihsiz yazı sonda', async () => {
    const liste = await yaziListesi('tr', yukleyiciler())
    expect(liste.map((k) => k.kimlik)).toEqual(['b-yazi', 'a-yazi', 'd-yazi', 'c-yazi'])
  })

  it('URN-406: aynı güncelleme gününde yayın tarihi azalan (prototip BilgiMerkezi tz + tarih); güncelleme yoksa yayın tarihi ilk anahtar; ikisi de yoksa sonda; tam eşitte kod; girdi değişmez', async () => {
    const g = '2026-11-26'
    const girdi = [
      yazi({ id: '1', kod: 'e-cati', slug_tr: 'e', guncelleme_tarihi: g, yayin_tarihi: '2026-11-08' }),
      yazi({ id: '2', kod: 'd-demir', slug_tr: 'd', guncelleme_tarihi: g, yayin_tarihi: '2026-11-23' }),
      yazi({ id: '3', kod: 'a-hucre', slug_tr: 'a', guncelleme_tarihi: g, yayin_tarihi: '2026-11-08' }),
      yazi({ id: '4', kod: 'f-yeni', slug_tr: 'f', guncelleme_tarihi: '2026-11-29', yayin_tarihi: '2026-10-11' }),
      yazi({ id: '5', kod: 'g-sadece-yayin', slug_tr: 'g', guncelleme_tarihi: null, yayin_tarihi: '2026-11-27' }),
      yazi({ id: '6', kod: 'h-tarihsiz', slug_tr: 'h', guncelleme_tarihi: null, yayin_tarihi: null }),
    ]
    const once = JSON.stringify(girdi)
    const liste = await yaziListesi('tr', yukleyiciler({ yaziOzetleri: async () => girdi }))
    expect(liste.map((k) => k.kimlik)).toEqual(['f-yeni', 'g-sadece-yayin', 'd-demir', 'a-hucre', 'e-cati', 'h-tarihsiz'])
    expect(JSON.stringify(girdi)).toBe(once)
  })

  it('kart alanları: başlık, kırpılmış özet (boşsa yok), konu kodu, okuma süresi (tek kaynak okuma_dk), adres rota kuralından', async () => {
    const liste = await yaziListesi('tr', yukleyiciler())
    const b = liste.find((k) => k.kimlik === 'b-yazi')
    const c = liste.find((k) => k.kimlik === 'c-yazi')
    expect(b).toMatchObject({ ad: 'Başlık', konu: 'verimlilik', okumaDk: 7, href: '/tr/bilgi-merkezi/b-yazi-slug' })
    expect(b).not.toHaveProperty('ozet')
    expect(c).not.toHaveProperty('okumaDk')
    expect(c?.konu).toBe('')
  })

  it('EN: yazı rotası yok, liste boş (kök sayfa boş durumla açılır) ve hiç sorgu atılmaz', async () => {
    const ozetler = vi.fn(async () => [A])
    expect(await yaziListesi('en', yukleyiciler({ yaziOzetleri: ozetler }))).toEqual([])
    expect(ozetler).not.toHaveBeenCalled()
  })

  it('veri yoksa boş liste; okuma hatası yutulmaz', async () => {
    expect(await yaziListesi('tr', yukleyiciler({ yaziOzetleri: async () => [] }))).toEqual([])
    await expect(yaziListesi('tr', yukleyiciler({ yaziOzetleri: async () => { throw new Error('ağ yok') } }))).rejects.toThrow('ağ yok')
  })

  describe('kart fotoğrafı (yazının kendi serisinden; veri yoksa fotoğrafsız)', () => {
    const seri = (id: string, kapak: string | null): KatalogAile => ({ id, kapak_gorsel_yol: kapak } as KatalogAile)
    const bag = (yazi_id: string, aile_id: string, sira = 0): KatalogRehberAile => ({ id: `${yazi_id}-${aile_id}`, yazi_id, aile_id, sira })

    it('seri kapağı kullanılır; ilk yazının aldığı fotoğraf ikinci yazıda kullanılmamış ilk fotoğrafa kayar; serisi olmayan yazı fotoğrafsız', async () => {
      const liste = await yaziListesi('tr', yukleyiciler({
        yaziOzetleri: async () => [B, A, C],
        yayindakiSeriler: async () => [seri('s1', '/foto/s1.webp'), seri('s2', '/foto/s2.webp')],
        rehberAileBaglari: async () => [bag('y-b', 's1'), bag('y-a', 's1', 0), bag('y-a', 's2', 1)],
      }))
      expect(liste.map((k) => [k.kimlik, k.gorsel])).toEqual([['b-yazi', '/foto/s1.webp'], ['a-yazi', '/foto/s2.webp'], ['c-yazi', undefined]])
    })

    it('kapağı olmayan seri model fotoğrafına düşer; fotoğraf bulunamazsa uydurulmaz', async () => {
      const model = { id: 'm1' } as KatalogModelOzet
      const gorsel = { yol: ' /foto/m1.webp ' } as KatalogModelGorsel
      const liste = await yaziListesi('tr', yukleyiciler({
        yaziOzetleri: async () => [A, D],
        yayindakiSeriler: async () => [seri('s1', null), seri('s2', null)],
        rehberAileBaglari: async () => [bag('y-a', 's1'), bag('y-d', 's2')],
        fotografliModeller: async () => ['m1'],
        aileModelleri: async (id) => (id === 's1' ? [model] : []),
        modelGorselleri: async () => [gorsel],
      }))
      expect(liste.find((k) => k.kimlik === 'a-yazi')?.gorsel).toBe('/foto/m1.webp')
      expect(liste.find((k) => k.kimlik === 'd-yazi')).not.toHaveProperty('gorsel')
    })
  })
})
