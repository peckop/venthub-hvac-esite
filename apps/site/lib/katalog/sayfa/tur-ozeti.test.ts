import { describe, expect, it } from 'vitest'
import type { KatalogAile, KatalogMarkaSerisi } from '@/lib/services/katalog/tipler'
import type { KokGrubu, KokTuru } from './icerik'
import { grubunOtekiTurleri, turOzeti } from './tur-ozeti'

const kokTur = (slug: string, href: string | undefined, modelSayisi: number, ek: Partial<KokTuru> = {}): KokTuru => ({ slug, ad: slug.toUpperCase(), ...(href === undefined ? {} : { href }), modelSayisi, seriler: [], ...ek })

describe('grubunOtekiTurleri (URN-410, prototip katalog.js sonraki(model) tl: türde öteki seri yoksa grubun öteki türleri)', () => {
  const grup = (ad: string, turler: KokTuru[]): KokGrubu => ({ slug: ad, ad, modelSayisi: 1, turler })
  const gruplar = [
    grup('Kanal Isıtıcıları', [kokTur('a', '/tr/a', 4), kokTur('b', '/tr/b', 2, { foto: 'f.webp' }), kokTur('c', '/tr/c', 0), kokTur('d', undefined, 5), kokTur('e', '/tr/e', 1), kokTur('f', '/tr/f', 1), kokTur('g', '/tr/g', 1)]),
    grup('Öteki', [kokTur('z', '/tr/z', 9)]),
  ]

  it('kendi türü, modeli olmayan ve adresi olmayan tür düşer; en çok 4; grup adı döner', () => {
    const r = grubunOtekiTurleri(gruplar, '/tr/a')
    expect(r?.grup).toBe('Kanal Isıtıcıları')
    expect(r?.turler.map((t) => t.slug)).toEqual(['b', 'e', 'f', 'g'])
  })

  it('tür hiçbir grupta yoksa ya da başka tür kalmadıysa null (boş başlık çizilmez)', () => {
    expect(grubunOtekiTurleri(gruplar, '/tr/yok')).toBeNull()
    expect(grubunOtekiTurleri(gruplar, '/tr/z')).toBeNull()
  })
})

function seri(id: string, ad: string, sira: number, turSira: number, modelSayisi = 3): KatalogMarkaSerisi {
  return Object.assign(
    {
      id, marka_id: 'm', kategori_id: 'k', ust_aile_id: null, kod: id, seri_kodu: null, ad_tr: ad, ad_en: ad, kisa_ad_tr: null, kisa_ad_en: null,
      slug_tr: id, slug_en: id, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira,
    } as KatalogAile,
    { model_sayisi: modelSayisi, tur_sira: turSira },
  )
}

describe('turOzeti: öteki seriler tür sayfası sırasıyla (tur_sira), sira değil', () => {
  const seriler = [seri('a', 'A', 0, 30), seri('b', 'B', 1, 10), seri('c', 'C', 2, 20), seri('d', 'D', 3, 0), seri('e', 'E', 4, 40)]
  const ozet = (benId: string) => turOzeti({ tur: { ad: 'Tür' }, kategoriId: 'k', seriler, benId, dil: 'tr' })

  it('tur_sira küçük olan önce, 0 (sıra verilmemiş) sonda; kendisi hariç', () => {
    expect(ozet('a')?.otekiler.map((o) => o.ad)).toEqual(['B', 'C', 'E', 'D'])
  })

  it('modeli olmayan seri yok sayılır, sıra bozulmaz', () => {
    const o = turOzeti({ tur: { ad: 'Tür' }, kategoriId: 'k', seriler: [...seriler, seri('f', 'F', 5, 5, 0)], benId: 'a', dil: 'tr' })
    expect(o?.otekiler.map((x) => x.ad)).toEqual(['B', 'C', 'E', 'D'])
  })
})
