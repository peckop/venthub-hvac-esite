// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogKategoriSayimi } from '@/lib/services/katalog/tipler'
import { menuGruplari } from './menu'

/**
 * URN-213: mega menü grupları (saf kurucu). Adresler GERÇEK rota tablosundan (tohum) doğrulanır; sahte tablo yok. Sayılar, DB'nin
 * canlı ölçümüyle (Konut 204 = Banyo Fanları 203 + Şömine ve Baca Fanları 1) aynı biçimde kurulur. Beklenen değerler düz yazılmıştır.
 */

function kategori(o: Partial<KategoriDugumu>): KategoriDugumu {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: null,
    sira: 0, cocuklar: [], ...o,
  } as KategoriDugumu
}

const sayim = (kategori_id: string, model_sayisi: number): KatalogKategoriSayimi => ({ kategori_id, model_sayisi })

const BANYO = kategori({
  id: 'k-banyo', ust_id: 'k-konut', kademe: 2, kod: 'bathroom-toilet-fans', slug_tr: 'banyo-fanlari', slug_en: 'bathroom-fans',
  ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', gorsel_yol: 'https://medya.venthub.com.tr/urun/14e6b9ad349e0ba3.webp',
})
const SOMINE = kategori({
  id: 'k-somine', ust_id: 'k-konut', kademe: 2, kod: 'chimney-fans', slug_tr: 'somine-ve-baca-fanlari', slug_en: 'chimney-fans',
  ad_tr: 'Şömine ve Baca Fanları', ad_en: 'Chimney Fans', gorsel_yol: 'https://medya.venthub.com.tr/urun/8fda1d94a555596e.webp',
})
const KONUT = kategori({
  id: 'k-konut', kod: 'konut', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products',
  ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products', cocuklar: [BANYO, SOMINE],
})
const JET = kategori({
  id: 'k-jet', kod: 'jet-fans', slug_tr: 'jet-fanlar', slug_en: 'jet-fans', ad_tr: 'Jet Fanlar', ad_en: 'Jet Fans',
})

const SAYIMLAR = [sayim('k-banyo', 203), sayim('k-somine', 1), sayim('k-jet', 37)]

describe('menuGruplari', () => {
  it('grup = kök kategori, tür = alt kategori; grup sayısı alt kategorilerin toplamıdır (Konut 204 = 203 + 1)', () => {
    const [konut] = menuGruplari([KONUT, JET], SAYIMLAR, 'tr')
    expect(konut).toEqual({
      id: 'konut',
      ad: 'Konut Havalandırma Ürünleri',
      model: 204,
      href: '/tr/urunler/konut-havalandirma-urunleri',
      turler: [
        { id: 'bathroom-toilet-fans', ad: 'Banyo Fanları', model: 203, href: '/tr/urunler/banyo-fanlari', foto: 'https://medya.venthub.com.tr/urun/14e6b9ad349e0ba3.webp' },
        { id: 'chimney-fans', ad: 'Şömine ve Baca Fanları', model: 1, href: '/tr/urunler/somine-ve-baca-fanlari', foto: 'https://medya.venthub.com.tr/urun/8fda1d94a555596e.webp' },
      ],
    })
  })

  it('ad ve adres dile göredir; İngilizce adres İngilizce bölümde ve İngilizce slug ile kurulur', () => {
    const [konut] = menuGruplari([KONUT, JET], SAYIMLAR, 'en')
    expect(konut).toMatchObject({
      ad: 'Residential Ventilation Products',
      href: '/en/products/residential-ventilation-products',
      turler: [
        { ad: 'Bathroom Fans', href: '/en/products/bathroom-fans' },
        { ad: 'Chimney Fans', href: '/en/products/chimney-fans' },
      ],
    })
  })

  it('sıra ağaçtaki sıradır (kökler ve türler olduğu gibi)', () => {
    expect(menuGruplari([JET, KONUT], SAYIMLAR, 'tr').map((g) => g.id)).toEqual(['jet-fans', 'konut'])
    const ters = kategori({ ...KONUT, cocuklar: [SOMINE, BANYO] })
    expect(menuGruplari([ters], SAYIMLAR, 'tr')[0]?.turler.map((t) => t.id)).toEqual(['chimney-fans', 'bathroom-toilet-fans'])
  })

  it('alt kategorisi olmayan kök kendi serilerinden tek türdür (grup-tür): Jet Fanlar 37 model, tür grubun kendisi', () => {
    const jet = menuGruplari([JET], SAYIMLAR, 'tr')[0]
    expect(jet).toEqual({
      id: 'jet-fans',
      ad: 'Jet Fanlar',
      model: 37,
      href: '/tr/urunler/jet-fanlar',
      turler: [{ id: 'jet-fans', ad: 'Jet Fanlar', model: 37, href: '/tr/urunler/jet-fanlar' }],
    })
  })

  it('serileri hem köke hem alt kategoriye bağlıysa ikisi toplanır ve her sayı bir kez girer; kendi serileri son türdür', () => {
    const karisik = kategori({ ...KONUT, cocuklar: [BANYO] })
    const [grup] = menuGruplari([karisik], [sayim('k-konut', 5), sayim('k-banyo', 7)], 'tr')
    expect(grup?.model).toBe(12)
    expect(grup?.turler.map((t) => [t.id, t.model])).toEqual([['bathroom-toilet-fans', 7], ['konut', 5]])
    // Grup sayısı, görünen türlerin toplamıdır: menüden ulaşılamayan model yoktur.
    expect(grup?.turler.reduce((toplam, t) => toplam + t.model, 0)).toBe(grup?.model)
  })

  it('sayısı 0 olan ya da hiç sayımı olmayan tür ve grup menüde yoktur', () => {
    const bosCocuk = kategori({ id: 'k-bos', ust_id: 'k-konut', kod: 'bos', ad_tr: 'Boş Tür', ad_en: 'Empty', slug_tr: 'bos' })
    const bosKok = kategori({ id: 'k-bos-kok', kod: 'bos-kok', ad_tr: 'Boş Grup', ad_en: 'Empty Group' })
    const gruplar = menuGruplari([kategori({ ...KONUT, cocuklar: [BANYO, bosCocuk] }), bosKok, JET], [sayim('k-banyo', 3), sayim('k-bos', 0), sayim('k-jet', 37)], 'tr')
    expect(gruplar.map((g) => g.id)).toEqual(['konut', 'jet-fans'])
    expect(gruplar[0]?.turler.map((t) => t.id)).toEqual(['bathroom-toilet-fans'])
    expect(gruplar[0]?.model).toBe(3)
  })

  it('o dilde adı boş olan düğüm girmez: kök ise grup, alt ise tür ve SAYISI da toplamdan düşer (ödünç ad yok)', () => {
    const adsiz = kategori({ ...SOMINE, ad_en: '  ' })
    const adsizKok = kategori({
      id: 'k-adsiz', kod: 'adsiz', ad_tr: 'Yalnız Türkçe', ad_en: '', slug_tr: 'yalniz-turkce',
      cocuklar: [kategori({ id: 'k-alt', ust_id: 'k-adsiz', kod: 'alt', ad_tr: '', ad_en: 'Sub' })],
    })
    const agac = [kategori({ ...KONUT, cocuklar: [BANYO, adsiz] }), adsizKok]
    const sayilar = [...SAYIMLAR, sayim('k-alt', 9), sayim('k-adsiz', 4)]
    const en = menuGruplari(agac, sayilar, 'en')
    expect(en.map((g) => g.id)).toEqual(['konut'])
    expect(en[0]?.turler.map((t) => t.ad)).toEqual(['Bathroom Fans'])
    expect(en[0]?.model).toBe(203)
    const tr = menuGruplari(agac, sayilar, 'tr')
    expect(tr.map((g) => g.id)).toEqual(['konut', 'adsiz'])
    expect(tr[0]?.model).toBe(204)
    // Türkçede kök adı dolu ama alt kategorinin Türkçe adı yok: alt (ve 9 modeli) girmez, kökün KENDİ serileri tek türdür.
    expect(tr[1]).toMatchObject({ id: 'adsiz', model: 4, turler: [{ id: 'adsiz', model: 4 }] })
  })

  it('adres yalnız rota tablosunda aynı dilde ve kategori olarak çözülüyorsa verilir; çözülmüyorsa href alanı yoktur', () => {
    const yanlisDil = kategori({ id: 'k-d', ust_id: 'k-t', kod: 'yanlis-dil', slug_tr: 'residential-ventilation-products', ad_tr: 'Yanlış Dil', ad_en: 'x' })
    const tablosuz = kategori({ id: 'k-t', kod: 'tablosuz', slug_tr: 'olmayan-kategori-xyz', slug_en: null, ad_tr: 'Tablosuz', ad_en: 'No Table', cocuklar: [yanlisDil] })
    const [tr] = menuGruplari([tablosuz], [sayim('k-d', 2)], 'tr')
    expect(tr).not.toHaveProperty('href')
    expect(tr?.turler[0]).not.toHaveProperty('href')
    // EN'de kök slug'ı yok: yine adres yok, ama düğümün adı olduğu için menüye girer.
    const [en] = menuGruplari([tablosuz], [sayim('k-d', 2)], 'en')
    expect(en).toMatchObject({ id: 'tablosuz', ad: 'No Table' })
    expect(en).not.toHaveProperty('href')
  })

  it('foto yalnız gorsel_yol https adresiyse verilir; boş, boşluklu, http, göreli ya da şemalı (javascript:) değerde alan yoktur', () => {
    const turu = (gorsel_yol: string | null) =>
      menuGruplari([kategori({ ...KONUT, cocuklar: [kategori({ ...BANYO, gorsel_yol })] })], [sayim('k-banyo', 1)], 'tr')[0]?.turler[0]
    expect(turu('  https://medya.venthub.com.tr/a.webp  ')).toMatchObject({ foto: 'https://medya.venthub.com.tr/a.webp' })
    for (const gecersiz of [null, '', '   ', 'http://medya.venthub.com.tr/a.webp', 'urun/a.webp', '/urun/a.webp', 'javascript:alert(1)', 'https://a b.com/x', 'data:image/png;base64,AAAA']) {
      expect(turu(gecersiz), String(gecersiz)).not.toHaveProperty('foto')
    }
  })

  it('ikon üretilmez (DB ikon kolonu boş, kabukta simge kimlikten eşlenir): hiçbir grupta ikon alanı yoktur', () => {
    for (const g of menuGruplari([kategori({ ...KONUT, ikon: 'fan' }), JET], SAYIMLAR, 'tr')) expect(g).not.toHaveProperty('ikon')
  })

  it('üçüncü kademe, ait olduğu türe toplanır; adı boş torun toplamdan düşer', () => {
    const torun = kategori({ id: 'k-torun', ust_id: 'k-banyo', kademe: 3, kod: 'torun', ad_tr: 'Torun', ad_en: 'Grandchild', slug_tr: 'torun' })
    const adsizTorun = kategori({ id: 'k-torun2', ust_id: 'k-banyo', kademe: 3, kod: 'torun2', ad_tr: ' ', ad_en: 'Grandchild 2' })
    const banyo = kategori({ ...BANYO, cocuklar: [torun, adsizTorun] })
    const [grup] = menuGruplari([kategori({ ...KONUT, cocuklar: [banyo] })], [sayim('k-banyo', 10), sayim('k-torun', 5), sayim('k-torun2', 100)], 'tr')
    expect(grup?.turler).toHaveLength(1)
    expect(grup?.turler[0]).toMatchObject({ id: 'bathroom-toilet-fans', model: 15 })
    expect(grup?.model).toBe(15)
  })

  it('ağaçta olmayan kategorinin sayımı yok sayılır; aynı kategori iki kez gelirse ilk kayıt geçerlidir (iki kez sayılmaz)', () => {
    const [grup] = menuGruplari([KONUT], [sayim('k-banyo', 203), sayim('k-banyo', 500), sayim('k-somine', 1), sayim('k-yok', 999)], 'tr')
    expect(grup?.model).toBe(204)
  })

  it('boş ağaç ve boş sayım boş liste verir; girdiler değişmez', () => {
    expect(menuGruplari([], SAYIMLAR, 'tr')).toEqual([])
    expect(menuGruplari([KONUT], [], 'tr')).toEqual([])
    const agac = [KONUT, JET]
    const once = JSON.stringify([agac, SAYIMLAR])
    menuGruplari(agac, SAYIMLAR, 'tr')
    menuGruplari(agac, SAYIMLAR, 'en')
    expect(JSON.stringify([agac, SAYIMLAR])).toBe(once)
  })
})
