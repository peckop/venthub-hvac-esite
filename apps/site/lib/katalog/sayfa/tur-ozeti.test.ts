import { describe, expect, it } from 'vitest'
import type { KatalogAile, KatalogMarkaSerisi } from '@/lib/services/katalog/tipler'
import { turOzeti } from './tur-ozeti'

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
