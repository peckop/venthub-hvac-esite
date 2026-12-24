import { describe, expect, it } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogMarkaSerisi } from '@/lib/services/katalog/tipler'
import { kokGruplari, type KokGrubu } from './icerik'
import { kategoriSeviyesi } from './kategori-seviye'

const GRUPLAR: KokGrubu[] = [
  {
    slug: 'konut',
    ad: 'Konut',
    href: '/tr/urunler/konut-havalandirma-urunleri',
    modelSayisi: 3,
    turler: [
      { slug: 'banyo', ad: 'Banyo Fanları', href: '/tr/urunler/banyo-fanlari', modelSayisi: 3, seriler: [] },
      { slug: 'adressiz', ad: 'Adressiz', modelSayisi: 0, seriler: [] },
    ],
  },
  { slug: 'adressiz-grup', ad: 'Adressiz grup', modelSayisi: 0, turler: [] },
]

describe('kategoriSeviyesi: grup mu, tür mü', () => {
  it('grup adresi grup, tür adresi tür', () => {
    expect(kategoriSeviyesi(GRUPLAR, '/tr/urunler/konut-havalandirma-urunleri')).toBe('grup')
    expect(kategoriSeviyesi(GRUPLAR, '/tr/urunler/banyo-fanlari')).toBe('tur')
  })

  describe('URN-339: yaprak kök (alt kategorisi yok, tek sentetik tür grubun kendi adresinde) tür görünümü açar', () => {
    const yaprak = (slug: string, href: string): KokGrubu => ({
      slug,
      ad: slug,
      href,
      modelSayisi: 5,
      turler: [{ slug, ad: slug, href, modelSayisi: 5, seriler: [] }],
    })
    // Canlıdaki beş yaprak kök (kademe 1, alt kategori yok): kural SLUG listesine değil veriye bakar.
    const BES = [
      '/tr/urunler/jet-fanlar',
      '/tr/urunler/korozyona-ve-aside-dayanikli-fanlar',
      '/tr/urunler/duman-egzoz-fanlari',
      '/tr/urunler/ex-proof-fanlar',
      '/tr/urunler/nem-alma-cihazlari',
    ]

    it.each(BES)('%s: tek tür ve tür adresi == grup adresi -> tur', (adres) => {
      expect(kategoriSeviyesi([yaprak('x', adres)], adres)).toBe('tur')
    })

    it('aynı veri başka bir adreste de tur (slug listesi yok)', () => {
      expect(kategoriSeviyesi([yaprak('baska', '/en/products/baska')], '/en/products/baska')).toBe('tur')
    })

    it('köke alt kategori eklenince (tür sayısı > 1) grup görünümü kendiliğinden döner', () => {
      const adres = '/tr/urunler/jet-fanlar'
      const ikiTur: KokGrubu = {
        ...yaprak('jet', adres),
        turler: [
          { slug: 'jet', ad: 'Jet', href: adres, modelSayisi: 3, seriler: [] },
          { slug: 'yeni', ad: 'Yeni Tür', href: '/tr/urunler/yeni-tur', modelSayisi: 2, seriler: [] },
        ],
      }
      expect(kategoriSeviyesi([ikiTur], adres)).toBe('grup')
      expect(kategoriSeviyesi([ikiTur], '/tr/urunler/yeni-tur')).toBe('tur')
    })

    it('tek tür ama tür adresi grup adresinden farklıysa (gerçek alt kategori) grup kalır', () => {
      const adres = '/tr/urunler/konut'
      const g: KokGrubu = {
        slug: 'konut',
        ad: 'Konut',
        href: adres,
        modelSayisi: 3,
        turler: [{ slug: 'banyo', ad: 'Banyo', href: '/tr/urunler/banyo-fanlari', modelSayisi: 3, seriler: [] }],
      }
      expect(kategoriSeviyesi([g], adres)).toBe('grup')
      expect(kategoriSeviyesi([g], '/tr/urunler/banyo-fanlari')).toBe('tur')
    })

    it('gerçek kokGruplari çıktısı + gerçek rota tablosu: beş yaprak kök tur; aynı köke alt kategori eklenince grup (adres, sitemap ve menü değişmez)', () => {
      const KOKLER = [
        ['jet', 'jet-fanlar'],
        ['asit', 'korozyona-ve-aside-dayanikli-fanlar'],
        ['duman', 'duman-egzoz-fanlari'],
        ['atex', 'ex-proof-fanlar'],
        ['nem', 'nem-alma-cihazlari'],
      ] as const
      const kok = (id: string, slug: string, cocuklar: KategoriDugumu[] = []): KategoriDugumu => ({
        id, ust_id: null, kademe: 1, kod: id, baslik: false, slug_tr: slug, slug_en: slug, ad_tr: id, ad_en: id, kisa_ad_tr: null, kisa_ad_en: null,
        ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 0, cocuklar,
      })
      const aile = (id: string, kategoriId: string): KatalogMarkaSerisi => ({
        id, marka_id: 'm', kategori_id: kategoriId, ust_aile_id: null, olcu_cizimi: null, seri_kaydi: null, kod: id, seri_kodu: null, ad_tr: id, ad_en: id,
        kisa_ad_tr: null, kisa_ad_en: null, slug_tr: id, slug_en: id, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0, model_sayisi: 2,
      })
      const seriler = KOKLER.map(([id]) => aile(`s-${id}`, id))
      const gruplar = kokGruplari(KOKLER.map(([id, slug]) => kok(id, slug)), 'tr', new Map(), seriler, [])
      const adresler = gruplar.map((g) => g.href ?? '')
      expect(adresler).toHaveLength(5)
      expect(adresler.every((a) => a.startsWith('/tr/urunler/'))).toBe(true)
      for (const adres of adresler) expect(kategoriSeviyesi(gruplar, adres)).toBe('tur')
      // Köke alt kategori eklendi: tür sayısı 2 olur, grup görünümü kendiliğinden döner.
      const cocuk: KategoriDugumu = { ...kok('jet-alt', 'jet-alt-turu'), ust_id: 'jet', kademe: 2 }
      const yeni = kokGruplari([kok('jet', 'jet-fanlar', [cocuk])], 'tr', new Map(), [...seriler, aile('s-alt', 'jet-alt')], [])
      expect(kategoriSeviyesi(yeni, '/tr/urunler/jet-fanlar')).toBe('grup')
    })

    it('tek tür adressizse (href yok) grup kalır', () => {
      const g: KokGrubu = { slug: 'a', ad: 'A', href: '/tr/urunler/a', modelSayisi: 1, turler: [{ slug: 'a', ad: 'A', modelSayisi: 1, seriler: [] }] }
      expect(kategoriSeviyesi([g], '/tr/urunler/a')).toBe('grup')
    })
  })

  it('ağaçta olmayan adres ve adressiz düğüm null (genel gövdeye düşülür)', () => {
    expect(kategoriSeviyesi(GRUPLAR, '/tr/urunler/yok')).toBeNull()
    expect(kategoriSeviyesi(GRUPLAR, '')).toBeNull()
    expect(kategoriSeviyesi([], '/tr/urunler/banyo-fanlari')).toBeNull()
  })
})
