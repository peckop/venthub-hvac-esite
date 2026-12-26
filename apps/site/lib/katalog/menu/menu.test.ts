// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogKategoriSayimi, KatalogSayimSerisi } from '@/lib/services/katalog/tipler'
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

const sayim = (kategori_id: string, model_sayisi: number, kapak_gorsel_yol: string | null = null): KatalogKategoriSayimi => ({ kategori_id, model_sayisi, kapak_gorsel_yol })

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

  describe('tür fotoğrafı düşüş zinciri (prototip katalog.js tur(): kategori görseli, sonra serinin görseli; model görseline inilmez)', () => {
    const KAPAK = 'https://medya.venthub.com.tr/seri/kapak.webp'
    const KATEGORI_FOTO = 'https://medya.venthub.com.tr/urun/kategori.webp'
    const banyoTuru = (gorsel_yol: string | null, kapak: string | null) =>
      menuGruplari([kategori({ ...KONUT, cocuklar: [kategori({ ...BANYO, gorsel_yol })] })], [sayim('k-banyo', 1, kapak)], 'tr')[0]?.turler[0]

    it('kategori görseli doluysa o kullanılır; serinin kapağı kullanılmaz', () => {
      expect(banyoTuru(KATEGORI_FOTO, KAPAK)).toMatchObject({ foto: KATEGORI_FOTO })
    })

    it('kategori görseli boşsa serinin kapağı fotoğraf olur (boş, boşluk ve null kategori görseli aynıdır)', () => {
      for (const bos of [null, '', '   ']) expect(banyoTuru(bos, KAPAK), String(bos)).toMatchObject({ foto: KAPAK })
      expect(banyoTuru(null, `  ${KAPAK}  `)).toMatchObject({ foto: KAPAK })
    })

    it('ikisi de boşsa foto alanı yoktur (model görseline inilmez)', () => {
      for (const bos of [null, '', '   ']) expect(banyoTuru(null, bos), String(bos)).not.toHaveProperty('foto')
    })

    it('serinin kapağı da yalnız https kuralından geçer; geçersiz kapak foto olmaz, geçersiz kategori görseli de kapağa düşer', () => {
      for (const gecersiz of ['http://medya.venthub.com.tr/k.webp', 'seri/k.webp', '/seri/k.webp', 'javascript:alert(1)', 'https://a b.com/x', 'data:image/png;base64,AAAA']) {
        expect(banyoTuru(null, gecersiz), gecersiz).not.toHaveProperty('foto')
        expect(banyoTuru(gecersiz, KAPAK), gecersiz).toMatchObject({ foto: KAPAK })
        expect(banyoTuru(gecersiz, gecersiz), gecersiz).not.toHaveProperty('foto')
      }
    })

    it('alt kategorisi olmayan kök (grup-tür) de aynı zinciri izler', () => {
      expect(menuGruplari([JET], [sayim('k-jet', 37, KAPAK)], 'tr')[0]?.turler[0]).toMatchObject({ foto: KAPAK })
      expect(menuGruplari([kategori({ ...JET, gorsel_yol: KATEGORI_FOTO })], [sayim('k-jet', 37, KAPAK)], 'tr')[0]?.turler[0]).toMatchObject({ foto: KATEGORI_FOTO })
      expect(menuGruplari([JET], [sayim('k-jet', 37)], 'tr')[0]?.turler[0]).not.toHaveProperty('foto')
    })

    it('hem kendi serisi hem alt kategorisi olan kökte kendi serileri son türdür ve foto kendi serilerinindir; alt kategorinin kapağı karışmaz', () => {
      const kok = kategori({ ...KONUT, gorsel_yol: null, cocuklar: [kategori({ ...BANYO, gorsel_yol: null })] })
      const [grup] = menuGruplari([kok], [sayim('k-banyo', 5, 'https://medya.venthub.com.tr/seri/banyo.webp'), sayim('k-konut', 2, KAPAK)], 'tr')
      expect(grup?.turler).toHaveLength(2)
      expect(grup?.turler[0]).toMatchObject({ id: 'bathroom-toilet-fans', foto: 'https://medya.venthub.com.tr/seri/banyo.webp' })
      expect(grup?.turler[1]).toMatchObject({ id: 'konut', foto: KAPAK })
      // Kök kendi serilerinden kapak almıyorsa alt kategorinin kapağını ÖDÜNÇ almaz.
      const [bos] = menuGruplari([kok], [sayim('k-banyo', 5, 'https://medya.venthub.com.tr/seri/banyo.webp'), sayim('k-konut', 2)], 'tr')
      expect(bos?.turler[1]).not.toHaveProperty('foto')
    })

    it('üçüncü kademe: türün kendi kapağı yoksa torunlarından ağaç sırasındaki ilk kapak alınır; kendi kapağı varsa o kullanılır', () => {
      const torun1 = kategori({ id: 'k-torun1', ust_id: 'k-banyo', kademe: 3, kod: 'torun1', ad_tr: 'Torun 1', ad_en: 'Grandchild 1' })
      const torun2 = kategori({ id: 'k-torun2', ust_id: 'k-banyo', kademe: 3, kod: 'torun2', ad_tr: 'Torun 2', ad_en: 'Grandchild 2' })
      const banyo = kategori({ ...BANYO, gorsel_yol: null, cocuklar: [torun1, torun2] })
      const agac = [kategori({ ...KONUT, cocuklar: [banyo] })]
      const torunKapagi = 'https://medya.venthub.com.tr/seri/torun2.webp'
      expect(menuGruplari(agac, [sayim('k-torun1', 1), sayim('k-torun2', 1, torunKapagi)], 'tr')[0]?.turler[0]).toMatchObject({ foto: torunKapagi })
      expect(menuGruplari(agac, [sayim('k-banyo', 1, KAPAK), sayim('k-torun2', 1, torunKapagi)], 'tr')[0]?.turler[0]).toMatchObject({ foto: KAPAK })
    })

    it('aynı kategori iki kez gelirse ilk kayıt (sayısı ve kapağı) geçerlidir', () => {
      const [grup] = menuGruplari([KONUT], [sayim('k-somine', 1), sayim('k-banyo', 203, null), sayim('k-banyo', 500, KAPAK)], 'tr')
      expect(grup?.turler[0]).toMatchObject({ model: 203, foto: BANYO.gorsel_yol })
      const gorselsiz = kategori({ ...KONUT, cocuklar: [kategori({ ...BANYO, gorsel_yol: null })] })
      expect(menuGruplari([gorselsiz], [sayim('k-banyo', 203), sayim('k-banyo', 500, KAPAK)], 'tr')[0]?.turler[0]).not.toHaveProperty('foto')
    })
  })

  describe('seri kademesi (URN-244: MegaMenuTur.seriler, yalnız 2+ serili türde)', () => {
    const KAPAK_1 = 'https://medya.venthub.com.tr/seri/lineo-quiet.webp'
    const KAPAK_2 = 'https://medya.venthub.com.tr/seri/lineo.webp'
    const seri = (o: Partial<KatalogSayimSerisi>): KatalogSayimSerisi => ({
      id: 'a-x', kod: 'x', ad_tr: 'Seri X', ad_en: 'Series X', kisa_ad_tr: null, kisa_ad_en: null, kisa_ad_kayit: null, slug_tr: null, slug_en: null, kapak_gorsel_yol: null, model_sayisi: 1, ...o,
    })
    const QUIET = seri({
      id: 'a-q', kod: 'lineo-quiet', ad_tr: 'Vortice Lineo Quiet', ad_en: 'Vortice Lineo Quiet', kisa_ad_tr: 'Lineo Quiet', kisa_ad_en: 'Lineo Quiet EN',
      slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans', kapak_gorsel_yol: KAPAK_1, model_sayisi: 6,
    })
    const LINEO = seri({
      id: 'a-l', kod: 'lineo', ad_tr: 'Vortice Lineo', ad_en: 'Vortice Lineo Series', slug_tr: 'vortice-lineo-kanal-fanlari', slug_en: 'vortice-lineo-inline-duct-fans', kapak_gorsel_yol: KAPAK_2, model_sayisi: 4,
    })
    const sayimSeri = (kategori_id: string, seriler: KatalogSayimSerisi[]): KatalogKategoriSayimi => ({
      kategori_id, model_sayisi: seriler.reduce((t, s) => t + s.model_sayisi, 0), kapak_gorsel_yol: null, seriler,
    })
    const banyoTuru = (seriler: KatalogSayimSerisi[], dil: 'tr' | 'en' = 'tr') => menuGruplari([KONUT], [sayimSeri('k-banyo', seriler)], dil)[0]?.turler[0]

    it('2 ya da daha çok seri: ad (kısa ad), kod, model, adres ve kapak verilir; sıra servisin sırasıdır; marka alanı yoktur', () => {
      const tur = banyoTuru([QUIET, LINEO])
      expect(tur?.seriler).toEqual([
        { id: 'lineo-quiet', ad: 'Lineo Quiet', model: 6, href: '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari', foto: KAPAK_1 },
        { id: 'lineo', ad: 'Vortice Lineo', model: 4, href: '/tr/urunler/vortice-lineo-kanal-fanlari', foto: KAPAK_2 },
      ])
      expect(banyoTuru([LINEO, QUIET])?.seriler?.map((s) => s.id)).toEqual(['lineo', 'lineo-quiet'])
      for (const s of tur?.seriler ?? []) expect(s).not.toHaveProperty('marka')
      // Tür sayısı ve öteki alanlar seri kademesinden etkilenmez.
      expect(tur).toMatchObject({ id: 'bathroom-toilet-fans', model: 10, href: '/tr/urunler/banyo-fanlari' })
    })

    it('kısa ad kolonları boşsa seri_kaydi.kisaAd (seri sayfasıyla aynı çözücü), o da yoksa ad; kolon kısa adı kayıttan önce gelir', () => {
      const markali = seri({ id: 'a-a', kod: 'ariett', ad_tr: 'Vortice Ariett', ad_en: 'Vortice Ariett', kisa_ad_kayit: { tr: 'ARIETT', en: 'ARIETT EN' }, slug_tr: 'vortice-ariett-x', model_sayisi: 5 })
      const kayitsiz = seri({ id: 'a-k', kod: 'k', ad_tr: 'Vortice K', ad_en: 'Vortice K', kisa_ad_kayit: null, model_sayisi: 2 })
      const ikisi = seri({ id: 'a-i', kod: 'ikisi', ad_tr: 'Vortice İki', ad_en: 'Vortice Two', kisa_ad_tr: 'İki', kisa_ad_en: 'Two', kisa_ad_kayit: { tr: 'KAYIT', en: 'RECORD' }, model_sayisi: 2 })
      const bozuk = seri({ id: 'a-b', kod: 'bozuk', ad_tr: 'Vortice Bozuk', ad_en: 'Vortice Bozuk', kisa_ad_kayit: { tr: ' ', en: 7 }, model_sayisi: 2 })
      expect(banyoTuru([markali, kayitsiz, ikisi, bozuk], 'tr')?.seriler?.map((s) => s.ad)).toEqual(['ARIETT', 'Vortice K', 'İki', 'Vortice Bozuk'])
      expect(banyoTuru([markali, kayitsiz, ikisi, bozuk], 'en')?.seriler?.map((s) => s.ad)).toEqual(['ARIETT EN', 'Vortice K', 'Two', 'Vortice Bozuk'])
    })

    it('tek seri ya da hiç seri: seriler alanı YOKTUR (tür açılmaz, çıktı seri bilgisi olmayan sayımla aynıdır)', () => {
      expect(banyoTuru([QUIET])).not.toHaveProperty('seriler')
      expect(banyoTuru([])).toBeUndefined()
      expect(menuGruplari([KONUT], [sayim('k-banyo', 10)], 'tr')[0]?.turler[0]).not.toHaveProperty('seriler')
      const seriliyle = menuGruplari([KONUT], [sayimSeri('k-banyo', [QUIET])], 'tr')
      const serisiz = menuGruplari([KONUT], [{ kategori_id: 'k-banyo', model_sayisi: 6, kapak_gorsel_yol: null }], 'tr')
      expect(seriliyle).toEqual(serisiz)
    })

    it('kasa serisi (prototip kart:false) yan ağaçta satır olmaz ama modelleri türün sayısında kalır; geriye 2 seri kalmazsa alan verilmez (URN-377 B3)', () => {
      const kasa = seri({ id: 'a-qeb', kod: 'avens-qe-b-kasa', ad_tr: 'AVENS QE-B Kasa', ad_en: 'AVENS QE-B Housing', model_sayisi: 3 })
      const tur = banyoTuru([QUIET, kasa, LINEO])
      expect(tur?.seriler?.map((s) => s.id)).toEqual(['lineo-quiet', 'lineo'])
      expect(tur).toMatchObject({ model: 13 })
      expect(banyoTuru([QUIET, kasa])).not.toHaveProperty('seriler')
    })

    it('modeli 0 (ya da sayı olmayan) seri elenir; geriye 2 seri kalmazsa alan verilmez', () => {
      const sifir = seri({ id: 'a-0', kod: 'sifir', model_sayisi: 0 })
      const bozuk = seri({ id: 'a-n', kod: 'bozuk', model_sayisi: Number.NaN })
      // Kategori sayısı serilerden bağımsız verilir (NaN toplamı kategoriyi düşürürdü).
      const sayimlar = (seriler: KatalogSayimSerisi[]): KatalogKategoriSayimi[] => [{ kategori_id: 'k-banyo', model_sayisi: 10, kapak_gorsel_yol: null, seriler }]
      const tur = (seriler: KatalogSayimSerisi[]) => menuGruplari([KONUT], sayimlar(seriler), 'tr')[0]?.turler[0]
      expect(tur([QUIET, sifir, LINEO, bozuk])?.seriler?.map((s) => s.id)).toEqual(['lineo-quiet', 'lineo'])
      expect(tur([QUIET, sifir, bozuk])).not.toHaveProperty('seriler')
    })

    it('o dilde adı (kısa ad da, ad da) boş seri düşer; ödünç ad yok', () => {
      const enAdsiz = seri({ id: 'a-e', kod: 'en-adsiz', ad_tr: 'Yalnız Türkçe', ad_en: ' ', kisa_ad_en: null, model_sayisi: 2 })
      expect(banyoTuru([QUIET, LINEO, enAdsiz], 'tr')?.seriler?.map((s) => s.id)).toEqual(['lineo-quiet', 'lineo', 'en-adsiz'])
      expect(banyoTuru([QUIET, LINEO, enAdsiz], 'en')?.seriler?.map((s) => s.id)).toEqual(['lineo-quiet', 'lineo'])
    })

    it('İngilizce: ad İngilizce kısa ad, yoksa İngilizce ad; adres İngilizce bölümde ve İngilizce slug ile kurulur', () => {
      expect(banyoTuru([QUIET, LINEO], 'en')?.seriler).toEqual([
        { id: 'lineo-quiet', ad: 'Lineo Quiet EN', model: 6, href: '/en/products/vortice-lineo-quiet-inline-duct-fans', foto: KAPAK_1 },
        { id: 'lineo', ad: 'Vortice Lineo Series', model: 4, href: '/en/products/vortice-lineo-inline-duct-fans', foto: KAPAK_2 },
      ])
    })

    it('adres rota tablosunda seri (aile) olarak çözülmüyorsa href yok; kapak https değilse foto yok; seri yine listelenir', () => {
      const tablosuz = seri({ id: 'a-t', kod: 'tablosuz', slug_tr: 'olmayan-seri-xyz', kapak_gorsel_yol: 'http://medya.venthub.com.tr/k.webp', model_sayisi: 3 })
      const kategoriSlug = seri({ id: 'a-k', kod: 'kategori-slug', slug_tr: 'banyo-fanlari', kapak_gorsel_yol: '  ', model_sayisi: 2 })
      const [a, b] = banyoTuru([tablosuz, kategoriSlug])?.seriler ?? []
      expect(a).toEqual({ id: 'tablosuz', ad: 'Seri X', model: 3 })
      // Kategori adresi seri sayfası değildir: seri türüne çözülmediği için bağlantı verilmez.
      expect(b).toEqual({ id: 'kategori-slug', ad: 'Seri X', model: 2 })
    })

    it('kod boşsa seri kimliği kimliğe düşer', () => {
      expect(banyoTuru([seri({ id: 'a-1', kod: ' ' }), seri({ id: 'a-2', kod: 'iki' })])?.seriler?.map((s) => s.id)).toEqual(['a-1', 'iki'])
    })

    it('üçüncü kademe: türün serileri = kendi serileri, ardından torunların serileri (ağaç sırası); torun tek başına tek seri olsa da türde toplanır', () => {
      const torun = kategori({ id: 'k-torun', ust_id: 'k-banyo', kademe: 3, kod: 'torun', ad_tr: 'Torun', ad_en: 'Grandchild' })
      const banyo = kategori({ ...BANYO, cocuklar: [torun] })
      const agac = [kategori({ ...KONUT, cocuklar: [banyo] })]
      const turu = menuGruplari(agac, [sayimSeri('k-banyo', [QUIET]), sayimSeri('k-torun', [LINEO])], 'tr')[0]?.turler[0]
      expect(turu?.seriler?.map((s) => s.id)).toEqual(['lineo-quiet', 'lineo'])
      expect(turu?.model).toBe(10)
      // Sayısı 0 olan torunun serisi (elle kurulmuş) türe karışmaz.
      const sifirTorun = menuGruplari(agac, [sayimSeri('k-banyo', [QUIET, LINEO]), { kategori_id: 'k-torun', model_sayisi: 0, kapak_gorsel_yol: null, seriler: [seri({ kod: 'hayalet', model_sayisi: 5 })] }], 'tr')[0]?.turler[0]
      expect(sifirTorun?.seriler?.map((s) => s.id)).toEqual(['lineo-quiet', 'lineo'])
    })

    it('hem kendi serisi hem alt kategorisi olan kökte: kendi serileri son türün serileridir, alt kategorinin serileri karışmaz', () => {
      const kok = kategori({ ...KONUT, cocuklar: [BANYO] })
      const grup = menuGruplari([kok], [sayimSeri('k-banyo', [QUIET, LINEO]), sayimSeri('k-konut', [seri({ id: 'a-k1', kod: 'k1' }), seri({ id: 'a-k2', kod: 'k2' })])], 'tr')[0]
      expect(grup?.turler[0]?.seriler?.map((s) => s.id)).toEqual(['lineo-quiet', 'lineo'])
      expect(grup?.turler[1]).toMatchObject({ id: 'konut' })
      expect(grup?.turler[1]?.seriler?.map((s) => s.id)).toEqual(['k1', 'k2'])
    })

    it('alt kategorisi olmayan kök (grup-tür) kendi serilerini taşır; grup nesnesinde seriler yoktur', () => {
      const [jet] = menuGruplari([JET], [sayimSeri('k-jet', [QUIET, LINEO])], 'tr')
      expect(jet?.turler[0]?.seriler?.map((s) => s.id)).toEqual(['lineo-quiet', 'lineo'])
      expect(jet).not.toHaveProperty('seriler')
    })

    it('girdi değişmez ve aynı girdi aynı çıktıyı verir', () => {
      const sayimlar = [sayimSeri('k-banyo', [QUIET, LINEO])]
      const once = JSON.stringify([KONUT, sayimlar])
      const ilk = menuGruplari([KONUT], sayimlar, 'tr')
      expect(JSON.stringify([KONUT, sayimlar])).toBe(once)
      expect(menuGruplari([KONUT], sayimlar, 'tr')).toEqual(ilk)
      // Çıktıdaki seri dizisi girdiyle paylaşılmaz: sonradan değişse girdiyi bozmaz.
      ilk[0]?.turler[0]?.seriler?.pop()
      expect(sayimlar[0]?.seriler).toHaveLength(2)
    })
  })

  describe('kart görseli kuralı (URN-269): kendi görseli, yoksa ilk serinin kapağı; sıra sabit', () => {
    const KAPAK_A = 'https://medya.venthub.com.tr/seri/a.webp'
    const KAPAK_B = 'https://medya.venthub.com.tr/seri/b.webp'
    const KATEGORI_FOTO = 'https://medya.venthub.com.tr/urun/kategori.webp'
    const torunlu = (kategoriGorsel: string | null, banyoKapak: string | null, torun1Kapak: string | null, torun2Kapak: string | null) => {
      const t1 = kategori({ id: 'k-t1', ust_id: 'k-banyo', kademe: 3, kod: 't1', ad_tr: 'T1', ad_en: 'T1' })
      const t2 = kategori({ id: 'k-t2', ust_id: 'k-banyo', kademe: 3, kod: 't2', ad_tr: 'T2', ad_en: 'T2' })
      const banyo = kategori({ ...BANYO, gorsel_yol: kategoriGorsel, cocuklar: [t1, t2] })
      return menuGruplari([kategori({ ...KONUT, cocuklar: [banyo] })], [sayim('k-banyo', 1, banyoKapak), sayim('k-t1', 1, torun1Kapak), sayim('k-t2', 1, torun2Kapak)], 'tr')[0]?.turler[0]
    }

    it('sıra: kategori görseli, türün KENDİ serisinin kapağı, ağaç sırasındaki ilk torun serisinin kapağı', () => {
      expect(torunlu(KATEGORI_FOTO, KAPAK_A, KAPAK_B, KAPAK_B)).toMatchObject({ foto: KATEGORI_FOTO })
      expect(torunlu(null, KAPAK_A, KAPAK_B, KAPAK_B)).toMatchObject({ foto: KAPAK_A })
      expect(torunlu(null, null, KAPAK_B, KAPAK_A)).toMatchObject({ foto: KAPAK_B })
      expect(torunlu(null, null, null, KAPAK_A)).toMatchObject({ foto: KAPAK_A })
      expect(torunlu(null, null, null, null)).not.toHaveProperty('foto')
    })

    it('geçersiz (https olmayan) aday atlanır: sıradaki geçerli aday kazanır', () => {
      expect(torunlu('http://x.com/a.webp', 'seri/a.webp', null, KAPAK_B)).toMatchObject({ foto: KAPAK_B })
      expect(torunlu('javascript:alert(1)', '  ', KAPAK_A, KAPAK_B)).toMatchObject({ foto: KAPAK_A })
    })

    it('kuralın son basamağı (ilk modelin görseli) menüde YOKTUR: seri kapağı da yoksa foto alanı yok (model görseline inilmez)', () => {
      expect(menuGruplari([KONUT], [sayim('k-banyo', 5)], 'tr')[0]?.turler[0]).toMatchObject({ foto: BANYO.gorsel_yol })
      const gorselsiz = kategori({ ...KONUT, cocuklar: [kategori({ ...BANYO, gorsel_yol: null })] })
      expect(menuGruplari([gorselsiz], [sayim('k-banyo', 5)], 'tr')[0]?.turler[0]).not.toHaveProperty('foto')
    })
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

describe('menuGruplari: ara kademe (URN-410; prototip kademe[]: Aksesuarlar › Elektrik / Mekanik)', () => {
  const tur = (kod: string, ad: string, sira: number) => kategori({ id: 'k-' + kod, ust_id: 'k-kontrol', kademe: 2, kod, ad_tr: ad, ad_en: ad + ' EN', sira })
  const KONTROL = (turler: KategoriDugumu[]) => kategori({ id: 'k-kontrol', kod: 'kontrol', ad_tr: 'Aksesuarlar', ad_en: 'Accessories', cocuklar: turler })
  const DORT = [tur('frequency-converters', 'Frekans', 1), tur('speed-controllers', 'Hız', 2), tur('spare-parts-sensors', 'Yedek', 3), tur('mekanik-aksesuar', 'Mekanik', 4)]
  const SAYI = [sayim('k-frequency-converters', 5), sayim('k-speed-controllers', 3), sayim('k-spare-parts-sensors', 2), sayim('k-mekanik-aksesuar', 4)]

  it('Aksesuarlar dört türü iki kademede toplar; kademe sayısı türlerinin toplamıdır, ad dile göredir', () => {
    const [grup] = menuGruplari([KONTROL(DORT)], SAYI, 'tr')
    expect(grup?.kademe).toEqual([
      { id: 'kademe-frequency-converters', ad: 'Elektrik Aksesuarları', model: 10, turIds: ['frequency-converters', 'speed-controllers', 'spare-parts-sensors'] },
      { id: 'kademe-mekanik-aksesuar', ad: 'Mekanik Aksesuarlar', model: 4, turIds: ['mekanik-aksesuar'] },
    ])
    expect(menuGruplari([KONTROL(DORT)], SAYI, 'en')[0]?.kademe?.map((k) => k.ad)).toEqual(['Electrical Accessories', 'Mechanical Accessories'])
  })

  it('kayıt grubun görünen türlerinin hepsini kapsamıyorsa kademe VERİLMEZ (tür kaybı olmaz); öteki gruplar kademesizdir', () => {
    const fazla = [...DORT, tur('yeni-tur', 'Yeni', 5)]
    expect(menuGruplari([KONTROL(fazla)], [...SAYI, sayim('k-yeni-tur', 1)], 'tr')[0]?.kademe).toBeUndefined()
    expect(menuGruplari([KONUT], SAYIMLAR, 'tr')[0]?.kademe).toBeUndefined()
  })

  it('modeli olmayan tür kademeden düşer, türü kalmayan kademe çizilmez', () => {
    const [grup] = menuGruplari([KONTROL(DORT)], [sayim('k-frequency-converters', 5), sayim('k-speed-controllers', 3), sayim('k-spare-parts-sensors', 2)], 'tr')
    expect(grup?.kademe?.map((k) => k.ad)).toEqual(['Elektrik Aksesuarları'])
  })
})
