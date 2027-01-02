// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KatalogAile, KatalogMarka, KatalogMarkaSerisi, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { kasaBolumleri, type KasaYukleyicileri } from './kasa-bolumu'

/** KTL-391: kasa bölümü kasa serisinin markasını okur; markasız kasa serisi bölümü düşürmez, ürün adından marka kırpılmaz, marka uydurulmaz. */

const UST = { id: 'a-ust', kod: 'vortice-vort-quadro-evo', ad_tr: 'Quadro Evo', ad_en: 'Quadro Evo' } as KatalogAile
const MARKALAR = [{ id: 'm-avens', ad: ' AVenS ' }] as KatalogMarka[]
const MODEL = { id: 'mo-1', aile_id: 'a-kasa', sku: 'AVE-11560', model_kodu: null, ad_tr: 'AVenS QE-B K90', ad_en: 'AVenS QE-B K90', kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: 'qe-b-k90', slug_en: 'qe-b-k90', teknik: {}, teklif_modu: false } as KatalogModelOzet

function kasa(markaId: string | null): KatalogMarkaSerisi {
  return { id: 'a-kasa', marka_id: markaId, kod: 'avens-qe-b-kasa', ad_tr: 'AVenS QE-B Kasa Serisi', ad_en: 'AVenS QE-B Housing Series', model_sayisi: 1 } as KatalogMarkaSerisi
}

const Y: KasaYukleyicileri = {
  aileModelleri: async () => [MODEL],
  fotografliModeller: async () => [],
  modelGorselleri: async () => [],
  seriGorselYollari: async () => [],
}

describe('kasaBolumleri', () => {
  it('markalı kasa serisi: ürün adının başındaki marka adı düşer', async () => {
    const [b] = await kasaBolumleri({ aile: UST, seriler: [kasa('m-avens')], markalar: MARKALAR, dil: 'tr', y: Y })
    expect(b?.alt).toBe('AVenS QE-B Kasa Serisi')
    expect(b?.urunler.map((u) => u.ad)).toEqual(['QE-B K90'])
  })

  it('KTL-391: markasız kasa serisi (marka_id boş) bölümü düşürmez; ürün adı aynen kalır, marka uydurulmaz', async () => {
    const [b] = await kasaBolumleri({ aile: UST, seriler: [kasa(null)], markalar: MARKALAR, dil: 'tr', y: Y })
    expect(b?.alt).toBe('AVenS QE-B Kasa Serisi')
    expect(b?.urunler.map((u) => u.ad)).toEqual(['AVenS QE-B K90'])
  })
  it('URN-448: foto = model türü fotoğraf, yoksa dosya adı SKU olan seri fotoğrafı; başka seri fotoğrafı ya da kapak kullanılmaz (foto yok)', async () => {
    const calis = async (y: Partial<KasaYukleyicileri>) => (await kasaBolumleri({ aile: UST, seriler: [kasa('m-avens')], markalar: MARKALAR, dil: 'tr', y: { ...Y, ...y } }))[0]?.urunler[0]?.foto
    const modelFoto = { id: 'g', model_id: 'mo-1', yol: ' https://m/model.webp ', foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null } as const
    // model fotoğrafı her zaman önce (SKU adlı seri fotoğrafı olsa da)
    expect(await calis({ fotografliModeller: async () => ['mo-1'], modelGorselleri: async () => [modelFoto], seriGorselYollari: async () => [{ model_id: 'mo-1', yol: 'https://m/AVE-11560.webp' }] })).toBe('https://m/model.webp')
    // model fotoğrafı yok, SKU adlı seri fotoğrafı var
    expect(await calis({ seriGorselYollari: async () => [{ model_id: 'mo-1', yol: 'https://m/s/ave-11560.WEBP?v=2' }] })).toBe('https://m/s/ave-11560.WEBP?v=2')
    // başka modelin SKU adlı dosyası ve SKU adı tutmayan seri fotoğrafı bu modelin fotoğrafı değildir
    expect(await calis({ seriGorselYollari: async () => [{ model_id: 'mo-1', yol: 'https://m/s/baska.webp' }, { model_id: 'mo-2', yol: 'https://m/s/AVE-11560.webp' }] })).toBeUndefined()
  })
})
