import { describe, expect, it } from 'vitest'

import { devamEngeli, guncelleEngeli, paketiYukle, parcala, yayinPaketi } from '../katalog-m2-canli.mjs'

const paket = [
  { tablo: 'katalog_marka', satirlar: [{ kod: 'a', ad: 'A', logo_yol: null }] },
  { tablo: 'katalog_aile', satirlar: [
    { kod: 's1', marka_id: { $ref: 'katalog_marka', anahtar: ['a'] } },
    { kod: 's2', marka_id: { $ref: 'katalog_marka', anahtar: ['yok'] } },
  ] },
]

function sahte(hataliKod?: string) {
  const yazilan: { tablo: string; satirlar: Record<string, unknown>[] }[] = []
  return {
    yazilan,
    kimlikler: async () => new Map([['a', 'id-a']]),
    yukle: async (tablo: string, satirlar: Record<string, unknown>[], kuru: boolean) => {
      const kotu = satirlar.map((s, i) => (s.kod === hataliKod ? { sira: i + 1, hatalar: ['bozuk'] } : { sira: i + 1 }))
      const hata = kotu.filter((x) => 'hatalar' in x).length
      if (!kuru) yazilan.push({ tablo, satirlar })
      return { satirlar: kotu, ozet: { ekle: satirlar.length - hata, hata } }
    },
  }
}

describe('katalog M2 canlı yükleme (KTL-148)', () => {
  it('bayraksız koşu hiçbir satır yazmaz', async () => {
    const kapi = sahte()
    const s = await paketiYukle(paket, kapi)
    expect(kapi.yazilan).toEqual([])
    expect(s.hatalar).toHaveLength(1)
  })

  it('izinli hata aşılınca o tablo yazılmadan durur', async () => {
    const kapi = sahte()
    const s = await paketiYukle(paket, kapi, { yaz: true })
    expect(kapi.yazilan.map((y) => y.tablo)).toEqual(['katalog_marka'])
    expect(s.durdu).toContain('katalog_aile')
  })

  it('izinli hata içinde temiz satırlar yazılır, atıf çözülür, null alan gönderilmez', async () => {
    const kapi = sahte()
    const s = await paketiYukle(paket, kapi, { yaz: true, izinliHata: 1 })
    expect(s.durdu).toBeNull()
    expect(kapi.yazilan).toEqual([
      { tablo: 'katalog_marka', satirlar: [{ kod: 'a', ad: 'A' }] },
      { tablo: 'katalog_aile', satirlar: [{ kod: 's1', marka_id: 'id-a' }] },
    ])
  })

  it('önizlemede hatalı satır ayıklanır ve yazılmaz', async () => {
    const kapi = sahte('s1')
    const s = await paketiYukle(paket, kapi, { yaz: true, izinliHata: 2 })
    expect(s.durdu).toBeNull()
    expect(kapi.yazilan.map((y) => y.tablo)).toEqual(['katalog_marka'])
  })

  it('kuru koşu üst kaydı yalnız pakette olan satırı hata saymaz, sınanmadı diye bildirir', async () => {
    const kapi = { ...sahte(), kimlikler: async () => new Map<string, string>() }
    const s = await paketiYukle(paket, kapi)
    expect(s.rapor[1]).toMatchObject({ sinanmadi: 1, atif_yok: 1 })
    expect(s.hatalar).toHaveLength(1)
  })

  it('yazımda çağrı hata fırlatırsa durur ve o ana kadarki sonuç kaydedilir', async () => {
    const kapi = sahte()
    const asil = kapi.yukle
    kapi.yukle = async (tablo, satirlar, kuru) => {
      if (!kuru && tablo === 'katalog_aile') throw new Error('23514')
      return asil(tablo, satirlar, kuru)
    }
    const kayit: unknown[] = []
    const s = await paketiYukle(paket, kapi, { yaz: true, izinliHata: 1, kaydet: (x: unknown) => kayit.push(x) })
    expect(s.durdu).toBe('katalog_aile: 23514')
    expect(kayit).toHaveLength(1)
  })

  it('geçersiz izinli hata değeriyle hiçbir şey yazılmaz', async () => {
    for (const izinliHata of [Number.NaN, -1, 1.5]) {
      const kapi = sahte()
      await expect(paketiYukle(paket, kapi, { yaz: true, izinliHata })).rejects.toThrow('izinli-hata')
      expect(kapi.yazilan).toEqual([])
    }
  })

  it('soru-cevap parçalanırken bir kategori bölünmez', () => {
    const satirlar = ['x', 'x', 'y', 'y', 'y'].map((kategori_id, sira) => ({ kategori_id, sira }))
    const p = parcala('katalog_kategori_sss', satirlar, { tavan: 3 })
    expect(p.map((x) => x.map((s) => s.kategori_id))).toEqual([['x', 'x'], ['y', 'y', 'y']])
  })

  it('varsayılan parça 100 satırdır (15 Aralık: 400 satır canlıda 8 sn sınırını aştı) ve --parca ile değişir', async () => {
    const satirlar = Array.from({ length: 250 }, (_, i) => ({ kod: `S${i}` }))
    expect(parcala('katalog_model', satirlar).map((p) => p.length)).toEqual([100, 100, 50])
    expect(parcala('katalog_model', satirlar, { tavan: 40 }).map((p) => p.length)).toEqual([40, 40, 40, 40, 40, 40, 10])
    const kapi = sahte()
    const sonuc = await paketiYukle([{ tablo: 'katalog_marka', satirlar }], kapi, { yaz: true, parca: 60 })
    expect(sonuc.durdu).toBeNull()
    expect(kapi.yazilan.map((y: { satirlar: unknown[] }) => y.satirlar.length)).toEqual([60, 60, 60, 60, 10])
    await expect(paketiYukle([], kapi, { parca: 0 })).rejects.toThrow('--parca')
    await expect(paketiYukle([], kapi, { parca: 501 })).rejects.toThrow('--parca')
  })

  it('dolu katalogda yazım yalnız --devam ile ve paketin taslak modelleri varken sürer', () => {
    const modeller = [{ tablo: 'katalog_model', satirlar: [{ sku: 'S1' }] }]
    expect(devamEngeli([], modeller, false)).toBeNull()
    expect(devamEngeli([{ sku: 'S1', durum: 'taslak' }], modeller, false)).toContain('--devam')
    expect(devamEngeli([{ sku: 'S1', durum: 'taslak' }], modeller, true)).toBeNull()
    expect(devamEngeli([{ sku: 'S1', durum: 'yayinda' }], modeller, true)).toContain('reddedildi')
    expect(devamEngeli([{ sku: 'S2', durum: 'taslak' }], modeller, true)).toContain('reddedildi')
  })

  describe('yayına alma adımı (yayinPaketi)', () => {
    const r = (tablo: string, ...anahtar: string[]) => ({ $ref: tablo, anahtar })
    const yayin = [
      { tablo: 'katalog_marka', satirlar: [{ kod: 'm' }] },
      { tablo: 'katalog_aile', satirlar: [{ kod: 'etiketli' }, { kod: 'etiketsiz' }, { kod: 'gorselsiz-seri' }] },
      { tablo: 'katalog_model', satirlar: [
        { sku: 'A1', aile_id: r('katalog_aile', 'etiketli') },
        { sku: 'A2', aile_id: r('katalog_aile', 'etiketli') },
        { sku: 'B1', aile_id: r('katalog_aile', 'etiketsiz') },
        { sku: 'C1', aile_id: r('katalog_aile', 'gorselsiz-seri') },
      ] },
      { tablo: 'katalog_model_gorsel', satirlar: [
        { model_id: r('katalog_model', 'A1'), yol: 'u1' }, { model_id: r('katalog_model', 'B1'), yol: 'u2' },
      ] },
      { tablo: 'katalog_model_kademe', satirlar: [
        { model_id: r('katalog_model', 'A1'), kademe_no: 1 }, { model_id: r('katalog_model', 'B1'), kademe_no: 1 },
      ] },
      { tablo: 'katalog_aile_uygulama', satirlar: [
        { aile_id: r('katalog_aile', 'etiketli'), alan_id: r('uygulama_alani', 'x') },
        { aile_id: r('katalog_aile', 'gorselsiz-seri'), alan_id: r('uygulama_alani', 'x') },
      ] },
      { tablo: 'uygulama_bolum_kalemi', satirlar: [
        { aile_id: r('katalog_aile', 'etiketli') }, { aile_id: r('katalog_aile', 'etiketsiz') },
      ] },
    ]

    it('yalnız veritabanı kuralını sağlayan satırlar yayına girer ve durum yayinda olur', () => {
      const { paket: p, elenen } = yayinPaketi(yayin)
      const sat = (ad: string) => p.find((t: { tablo: string }) => t.tablo === ad).satirlar
      expect(sat('katalog_marka')).toEqual([{ kod: 'm', durum: 'yayinda' }])
      // etiket zorunlu değil: etiketsiz seri de görselli modeliyle yayına girer (ürün ağacında görünür, uygulama sayfasında görünmez)
      expect(sat('katalog_aile').map((s: { kod: string }) => s.kod)).toEqual(['etiketli', 'etiketsiz'])
      // A2 ve C1'in görseli yok: modeller içinde A1 ve B1 girer
      expect(sat('katalog_model').map((s: { sku: string }) => s.sku)).toEqual(['A1', 'B1'])
      expect(sat('katalog_model_gorsel')).toHaveLength(2)
      expect(sat('katalog_model_kademe')).toHaveLength(2)
      expect(sat('katalog_aile_uygulama')).toHaveLength(1)
      expect(sat('uygulama_bolum_kalemi')).toHaveLength(2)
      expect(p.every((t: { satirlar: { durum: string }[] }) => t.satirlar.every((s) => s.durum === 'yayinda'))).toBe(true)
      expect(elenen.map((e: { tablo: string; anahtar: string; neden: string }) => `${e.tablo}|${e.anahtar}|${e.neden}`)).toEqual([
        'katalog_aile|gorselsiz-seri|yayına girebilecek modeli yok',
        'katalog_model|A2|görseli yok',
        'katalog_model|C1|görseli yok',
        'katalog_aile_uygulama|gorselsiz-seri|serisi yayına girmiyor',
      ])
    })

    it('paketin kendisini değiştirmez; satır sırası ve tablo sırası korunur', () => {
      const once = JSON.stringify(yayin)
      const { paket: p } = yayinPaketi(yayin)
      expect(JSON.stringify(yayin)).toBe(once)
      expect(p.map((t: { tablo: string }) => t.tablo)).toEqual(yayin.map((t) => t.tablo))
    })

    it('yayına alma yazımı üstten alta gider ve durum alanı çağrıya girer', async () => {
      const kapi = sahte()
      const { paket: p } = yayinPaketi([{ tablo: 'katalog_marka', satirlar: [{ kod: 'a', ad: 'A' }] }])
      const s = await paketiYukle(p, kapi, { yaz: true })
      expect(s.durdu).toBeNull()
      expect(kapi.yazilan).toEqual([{ tablo: 'katalog_marka', satirlar: [{ kod: 'a', ad: 'A', durum: 'yayinda' }] }])
    })

    it('kural migration\'ı yokken (durum panel kolonu) önizleme hata verir ve hiçbir satır yazılmaz', async () => {
      const kapi = sahte()
      const asil = kapi.yukle
      kapi.yukle = async (tablo: string, satirlar: Record<string, unknown>[], kuru: boolean) => {
        if ('durum' in (satirlar[0] ?? {})) return { satirlar: satirlar.map((_, i) => ({ sira: i + 1, hatalar: ['kolon bu kaynağın yazıcı kümesinde değil: durum (panel kolonu)'] })), ozet: { ekle: 0, hata: satirlar.length } }
        return asil(tablo, satirlar, kuru)
      }
      const { paket: p } = yayinPaketi([{ tablo: 'katalog_marka', satirlar: [{ kod: 'a' }] }])
      const s = await paketiYukle(p, kapi, { yaz: true })
      expect(s.durdu).toContain('katalog_marka')
      expect(kapi.yazilan).toEqual([])
    })
  })

  it('KTL-152: model slug\'ı -p-<sku> ile biten paket hiçbir satır yazılmadan reddedilir; yalnız sonekIzni ile geçer', async () => {
    const sonekli = [{ tablo: 'katalog_model', satirlar: [{ sku: 'VRT-1', kod: 'm1', slug_tr: 'ad-p-vrt-1', slug_en: 'name' }] }]
    const kapi = sahte()
    await expect(paketiYukle(sonekli, kapi, { yaz: true })).rejects.toThrow('KTL-152')
    expect(kapi.yazilan).toEqual([])
    const kapi2 = sahte()
    const s = await paketiYukle(sonekli, kapi2, { yaz: true, sonekIzni: true })
    expect(s.durdu).toBeNull()
    expect(kapi2.yazilan).toHaveLength(1)
  })

  it('KTL-152: --yalniz-guncelle dolu katalogda yalnız mevcut modelleri günceller, yeni model eklemeye izin vermez', () => {
    const mevcut = [{ sku: 'A', durum: 'yayinda' }, { sku: 'B', durum: 'taslak' }]
    const paketi = (...skular: string[]) => [{ tablo: 'katalog_model', satirlar: skular.map((sku) => ({ sku })) }, { tablo: 'katalog_marka', satirlar: [{ sku: 'X' }] }]
    expect(guncelleEngeli(mevcut, paketi('A'))).toBeNull()
    expect(guncelleEngeli(mevcut, paketi('A', 'B'))).toBeNull()
    expect(guncelleEngeli(mevcut, paketi('A', 'C'))).toContain('1 model')
    expect(guncelleEngeli([], paketi('A'))).toContain('1 model')
  })

  it('kuru koşu grubu yalnız pakette olan özelliği hata saymaz', async () => {
    const ozellikli = [
      { tablo: 'katalog_ozellik_grup', satirlar: [{ kod: 'g' }] },
      { tablo: 'katalog_ozellik', satirlar: [{ anahtar: 'o', grup: 'g' }] },
      { tablo: 'katalog_ozellik_deger', satirlar: [{ kod: 'd', ozellik_id: { $ref: 'katalog_ozellik', anahtar: ['o'] } }] },
    ]
    const kapi = { ...sahte(), kimlikler: async () => new Map<string, string>() }
    const s = await paketiYukle(ozellikli, kapi)
    expect(s.hatalar).toEqual([])
    expect(s.rapor.map((r) => r.sinanmadi)).toEqual([0, 1, 1])
  })
})
