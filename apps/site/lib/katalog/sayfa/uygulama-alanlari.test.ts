// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type {
  KatalogAileUygulama,
  KatalogBolumKalemi,
  KatalogMahal,
  KatalogMahalParcasi,
  KatalogMarka,
  KatalogMarkaSerisi,
  KatalogUygulamaAlani,
  KatalogUygulamaBolumu,
} from '@/lib/services/katalog/tipler'
import { uygulamaAdresi, uygulamaListeVerisi, uygulamaSayfaVerisi, type UygulamaAlanlariYukleyicileri } from './uygulama-alanlari'

/**
 * URN-233/234: uygulama alanları liste ve mahal sayfası VERİSİ. Rota tablosu GERÇEKTİR (adresler tohumdan), DB satırları SABİT SENTETİK fikstürdür:
 * canlı sayımlar (Otopark 4, Endüstriyel tesis 46...) teste gömülmez, yayında OPS ölçer. Her kural iyi ve kötü girdiyle sınanır.
 */

const kategori = (id: string, kod: string, ad_tr: string, ad_en: string): KategoriDugumu =>
  ({ id, ust_id: null, kademe: 1, kod, baslik: false, slug_tr: null, slug_en: null, ad_tr, ad_en, kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 0, cocuklar: [] }) as KategoriDugumu
const AGAC: KategoriDugumu[] = [
  kategori('k-jet', 'jet-fans', 'Jet Fanlar', 'Jet Fans'),
  kategori('k-kanal', 'duct-fans', 'Kanal Fanları', 'Duct Fans'),
]

const seri = (id: string, kategoriId: string, n: number, o: Partial<KatalogMarkaSerisi> = {}): KatalogMarkaSerisi =>
  ({ id, marka_id: 'mk-1', kategori_id: kategoriId, ust_aile_id: null, kod: id, seri_kodu: null, ad_tr: `Seri ${id}`, ad_en: `Series ${id}`, kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0, model_sayisi: n, ...o }) as KatalogMarkaSerisi
const SERILER: KatalogMarkaSerisi[] = [
  seri('jet-az', 'k-jet', 3),
  seri('jet-cok', 'k-jet', 7, { kapak_gorsel_yol: ' https://medya.venthub.com.tr/seri/jet-cok.webp ' }),
  seri('kanal-etiketli', 'k-kanal', 5, { slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans' }),
  seri('kanal-etiketsiz', 'k-kanal', 2),
]

const MARKA = { id: 'mk-1', kod: 'vortice', slug: 'vortice', ad: ' Vortice ', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null, yetkili_distributor: false, web_url: null, logo_yol: null, foto_yollari: [], sira: 1 } as KatalogMarka

const mahal = (kod: string, tip: 'bina' | 'mekan', o: Partial<KatalogMahal> = {}): KatalogMahal =>
  ({ id: `h-${kod}`, kod, tip, ad_tr: `TR ${kod}`, ad_en: `EN ${kod}`, mekanlar: [], baslik_tr: null, baslik_en: null, alt_tr: null, alt_en: null, hikaye_metin_tr: null, hikaye_metin_en: null, hikaye_ust_tr: null, hikaye_ust_en: null, hikaye_baslik_tr: null, hikaye_baslik_en: null, hikaye_gorsel: null, hikaye_tam: false, ...o }) as KatalogMahal
const MAHALLER: KatalogMahal[] = [
  // Bilerek karışık sıra: sayfa sırası prototip sırasıdır (bina önce, sonra mekân), girdi sırası değil.
  mahal('otopark', 'mekan', { ad_tr: 'Otopark', ad_en: 'Car park' }),
  mahal('siginak', 'mekan', { ad_tr: 'Sığınak', ad_en: 'Shelter' }),
  mahal('banyo-tuvalet', 'mekan', { ad_tr: 'Banyo', ad_en: 'Bathroom', baslik_tr: 'Banyoda nemi çözün.', baslik_en: 'Solve bathroom humidity.' }),
  mahal('konut', 'bina', {
    ad_tr: 'Konut',
    ad_en: 'Residential',
    mekanlar: ['banyo-tuvalet', 'olmayan-mahal', 'siginak', 'otopark'],
    hikaye_ust_tr: 'Ev',
    hikaye_ust_en: 'Home',
    hikaye_baslik_tr: 'Evde temiz hava.',
    hikaye_baslik_en: 'Clean air at home.',
    hikaye_metin_tr: 'Metin TR',
    hikaye_metin_en: 'Metin EN',
    hikaye_gorsel: 'https://medya.venthub.com.tr/mekan/konut.webp',
    hikaye_tam: true,
  }),
  mahal('magaza-avm', 'bina', { ad_tr: 'Mağaza ve AVM', ad_en: null }),
]

const bolum = (id: string, alanId: string, kod: string, sira: number, o: Partial<KatalogUygulamaBolumu> = {}): KatalogUygulamaBolumu =>
  ({ id, alan_id: alanId, kod, sira, ad_tr: `Bölüm ${kod}`, ad_en: `Section ${kod}`, kural_etiket: null, kural_tur: [], ana_sayfa: false, ...o }) as KatalogUygulamaBolumu
const BOLUMLER: KatalogUygulamaBolumu[] = [
  // Otopark: iki bölüm, İKİSİ DE etiketsiz ama kural_tur dolu: türün TÜM serileri girer (UA-105); aynı seriler iki kez.
  bolum('b-oto-1', 'u-oto', 'havalandirma', 0, { ad_tr: 'Otopark havalandırması', ad_en: 'Car-park ventilation', kural_tur: ['jet-fans'] }),
  bolum('b-oto-2', 'u-oto', 'duman-tahliyesi', 1, { ad_tr: 'Yangında duman tahliyesi', ad_en: 'Smoke extraction in fire', kural_tur: ['jet-fans'] }),
  // Konut: etiket + tür kesişimi (yalnız etiketli kanal serisi).
  bolum('b-konut-kanal', 'u-konut', 'kanal', 0, { ad_tr: 'Kanal havalandırması', ad_en: 'Duct ventilation', kural_etiket: 'konut-havalandirmasi', kural_tur: ['duct-fans'] }),
  // Hiçbir kuralı olmayan bölüm: seri vermez, çizilmez.
  bolum('b-konut-bos', 'u-konut', 'bos', 1, { ad_tr: 'Boş bölüm', ad_en: 'Empty section' }),
]
const ALANLAR: KatalogUygulamaAlani[] = [
  { id: 'u-oto', kume_id: 'ku', kod: 'otopark', sira: 0, ad_tr: 'Otopark', ad_en: 'Car park', adres_tr: null, adres_en: null },
  { id: 'u-konut', kume_id: 'ku', kod: 'konut-havalandirmasi', sira: 1, ad_tr: 'Konut', ad_en: 'Residential', adres_tr: null, adres_en: null },
]
const parca = (mahalKod: string, bolumId: string, sira: number): KatalogMahalParcasi => ({ id: `p-${mahalKod}-${bolumId}`, mahal_id: `h-${mahalKod}`, bolum_id: bolumId, sira })
const PARCALAR: KatalogMahalParcasi[] = [
  parca('otopark', 'b-oto-1', 0),
  parca('otopark', 'b-oto-2', 1),
  // Yaşam gibi ilk parçası boş bölüm olan mahalde simge yine ilk parçanın alanındandır; konut: boş bölüm önce, kanal sonra.
  parca('konut', 'b-konut-bos', 0),
  parca('konut', 'b-konut-kanal', 1),
  parca('banyo-tuvalet', 'b-konut-kanal', 0),
]
const ETIKETLER: KatalogAileUygulama[] = [{ id: 'e-1', aile_id: 'kanal-etiketli', alan_id: 'u-konut' }]
const KALEMLER: KatalogBolumKalemi[] = []

function yukleyiciler(o: Partial<UygulamaAlanlariYukleyicileri> = {}) {
  const y = {
    kategoriAgaci: vi.fn(async () => AGAC),
    mahalListesi: vi.fn(async () => MAHALLER),
    mahalParcalari: vi.fn(async () => PARCALAR),
    uygulamaBolumleri: vi.fn(async () => BOLUMLER),
    bolumKalemleri: vi.fn(async () => KALEMLER),
    uygulamaAlanlari: vi.fn(async () => ALANLAR),
    aileUygulamaEtiketleri: vi.fn(async () => ETIKETLER),
    seriler: vi.fn(async () => SERILER),
    markaListesi: vi.fn(async () => [MARKA]),
    ...o,
  } satisfies UygulamaAlanlariYukleyicileri
  return y
}

describe('liste verisi (UA-29, UA-36, UA-44…UA-59)', () => {
  it('karo sırası prototip sırasıdır: önce bina, sonra mekân; girdi sırası ve DB sırası etkilemez; görünen ad DB adıdır', async () => {
    const karolar = await uygulamaListeVerisi('tr', yukleyiciler())
    // Sığınak da listede (karo çizilir, bağlantısı doğrudan ürün grubuna gider).
    expect(karolar.map((k) => k.kimlik)).toEqual(['konut', 'magaza-avm', 'banyo-tuvalet', 'siginak', 'otopark'])
    expect(karolar.map((k) => k.ad)).toEqual(['Konut', 'Mağaza ve AVM', 'Banyo', 'Sığınak', 'Otopark'])
  })

  it('UA-105: kural_etiket BOŞ ama kural_tur DOLU bölümde etiket şartı aranmaz, türün TÜM serileri girer; aynı seri iki bölümde tekrar etse sayım TEKİLDİR', async () => {
    const karolar = await uygulamaListeVerisi('tr', yukleyiciler())
    const otopark = karolar.find((k) => k.kimlik === 'otopark')
    // jet-az (3) + jet-cok (7): iki bölümde de çıkar ama bir kez sayılır (3+7=10, 20 değil).
    expect(otopark).toMatchObject({ seriSayisi: 2, modelSayisi: 10, bolumler: ['Otopark havalandırması', 'Yangında duman tahliyesi'], simgeKimligi: 'otopark' })
  })

  it('kural_etiket DOLU ise etiket ve tür kesişir: etiketsiz seri girmez; kuralsız bölüm adı alt satıra girmez; simge ilk parçanın alanındandır', async () => {
    const konut = (await uygulamaListeVerisi('tr', yukleyiciler())).find((k) => k.kimlik === 'konut')
    expect(konut).toMatchObject({ seriSayisi: 1, modelSayisi: 5, bolumler: ['Kanal havalandırması'], simgeKimligi: 'konut-havalandirmasi' })
  })

  it('parçası olmayan mahal listede kalır; sayı 0 ve 0, simge yok (çizen sayı satırını çizmez)', async () => {
    const siginak = (await uygulamaListeVerisi('tr', yukleyiciler())).find((k) => k.kimlik === 'siginak')
    expect(siginak).toMatchObject({ seriSayisi: 0, modelSayisi: 0, bolumler: [], simgeKimligi: null })
  })

  it('Sığınak bağlantısı doğrudan ürün grubuna gider (301 sıçraması yok, UA-148); diğer mahal rota tablosundaki sayfaya', async () => {
    const trKarolar = await uygulamaListeVerisi('tr', yukleyiciler())
    expect(trKarolar.find((k) => k.kimlik === 'siginak')?.href).toBe('/tr/urunler/siginak-havalandirma')
    expect(trKarolar.find((k) => k.kimlik === 'otopark')?.href).toBe('/tr/uygulama-alanlari/otopark-havalandirmasi')
    const enKarolar = await uygulamaListeVerisi('en', yukleyiciler())
    expect(enKarolar.find((k) => k.kimlik === 'siginak')?.href).toBe('/en/products/shelter-ventilation')
    expect(enKarolar.find((k) => k.kimlik === 'otopark')?.href).toBe('/en/applications/car-park-ventilation')
  })

  it('EN: adı bu dilde olmayan mahal listeye girmez (TR adı ödünç alınmaz); bölüm adları EN okunur', async () => {
    const karolar = await uygulamaListeVerisi('en', yukleyiciler())
    expect(karolar.map((k) => k.kimlik)).not.toContain('magaza-avm')
    expect(karolar.find((k) => k.kimlik === 'otopark')).toMatchObject({ ad: 'Car park', bolumler: ['Car-park ventilation', 'Smoke extraction in fire'] })
  })

  it('rota tablosunda adresi olmayan mahal listeye girmez (bağlantısız kart yok)', async () => {
    const y = yukleyiciler({ mahalListesi: vi.fn(async () => [...MAHALLER, mahal('tabloda-yok', 'mekan')]) })
    expect((await uygulamaListeVerisi('tr', y)).map((k) => k.kimlik)).not.toContain('tabloda-yok')
  })

  it('TOPLU OKUMA: her yükleyici bir kez çağrılır; mahal sayısı ne olursa olsun mekân başına sorgu yoktur', async () => {
    const y = yukleyiciler()
    await uygulamaListeVerisi('tr', y)
    for (const f of Object.values(y)) expect(f).toHaveBeenCalledTimes(1)
    const cok = yukleyiciler({ mahalListesi: vi.fn(async () => [...MAHALLER, ...Array.from({ length: 40 }, (_, i) => mahal(`ek-${i}`, 'mekan'))]) })
    await uygulamaListeVerisi('tr', cok)
    for (const f of Object.values(cok)) expect(f).toHaveBeenCalledTimes(1)
  })

  it('okuma hatası yutulmaz (boş liste ya da 404\'e çevrilmez)', async () => {
    await expect(uygulamaListeVerisi('tr', yukleyiciler({ seriler: vi.fn(async () => { throw new Error('seri koptu') }) }))).rejects.toThrow('seri koptu')
    await expect(uygulamaListeVerisi('tr', yukleyiciler({ mahalListesi: vi.fn(async () => { throw new Error('mahal koptu') }) }))).rejects.toThrow('mahal koptu')
  })

  it('girdiler DEĞİŞMEZ', async () => {
    const once = JSON.stringify([MAHALLER, SERILER, BOLUMLER, PARCALAR])
    await uygulamaListeVerisi('tr', yukleyiciler())
    await uygulamaSayfaVerisi('tr', 'otopark', yukleyiciler())
    expect(JSON.stringify([MAHALLER, SERILER, BOLUMLER, PARCALAR])).toBe(once)
  })
})

describe('mekân sayfası verisi (UA-98…UA-108)', () => {
  it('bölümler parça sırasıyla; aynı seri iki bölümde TEKRAR çizilir; seri sırası model sayısına göre azalan; bölüm kimliği alan-bölüm', async () => {
    const veri = await uygulamaSayfaVerisi('tr', 'otopark', yukleyiciler())
    expect(veri?.tur).toBe('mekan')
    expect(veri?.bolumler.map((b) => b.id)).toEqual(['otopark-havalandirma', 'otopark-duman-tahliyesi'])
    for (const b of veri?.bolumler ?? []) {
      expect(b.seriler.map((s) => s.slug)).toEqual(['jet-cok', 'jet-az'])
      expect(b.seriler.map((s) => s.modelSayisi)).toEqual([7, 3])
    }
    expect(veri?.bolumler[0]?.turler).toEqual(['Jet Fanlar'])
  })

  it('seri kartı: marka adı kırpılmış, kapak fotoğrafı kırpılmış, bağlantı yalnız rota tablosunda çözülen slug için', async () => {
    const jet = (await uygulamaSayfaVerisi('tr', 'otopark', yukleyiciler()))?.bolumler[0]?.seriler[0]
    expect(jet).toMatchObject({ ad: 'Seri jet-cok', marka: 'Vortice', foto: 'https://medya.venthub.com.tr/seri/jet-cok.webp' })
    // jet-cok'un slug'ı yok (kod yedeği): tablo çözmez, bağlantı yok.
    expect(jet).not.toHaveProperty('href')
    const banyo = await uygulamaSayfaVerisi('tr', 'banyo-tuvalet', yukleyiciler())
    expect(banyo?.bolumler[0]?.seriler[0]).toMatchObject({ slug: 'vortice-lineo-quiet-sessiz-kanal-fanlari', href: '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari' })
    const banyoEn = await uygulamaSayfaVerisi('en', 'banyo-tuvalet', yukleyiciler())
    expect(banyoEn?.bolumler[0]?.seriler[0]).toMatchObject({ ad: 'Series kanal-etiketli', href: '/en/products/vortice-lineo-quiet-inline-duct-fans' })
  })

  it('URN-276: veritabanı seri adı markayla başlıyorsa kart adından marka atılır (DS kart markayı kendisi başa koyar: "Vortice Vortice Vort…" olmaz)', async () => {
    const y = yukleyiciler({
      seriler: vi.fn(async () => [
        seri('jet-az', 'k-jet', 3, { ad_tr: 'Vortice Vort JET-A F400', ad_en: 'Vortice Vort JET-A F400' }),
        seri('jet-cok', 'k-jet', 7, { ad_tr: 'Vorticello Jet', ad_en: 'Vorticello Jet' }),
      ]),
    })
    const kartlar = (await uygulamaSayfaVerisi('tr', 'otopark', y))?.bolumler[0]?.seriler ?? []
    expect(kartlar.map((k) => [k.ad, k.marka])).toEqual(expect.arrayContaining([['Vort JET-A F400', 'Vortice'], ['Vorticello Jet', 'Vortice']]))
    for (const k of kartlar) expect([k.marka, k.ad].join(' ')).not.toMatch(/Vortice Vortice\b/)
  })

  it('serisi olmayan bölüm yoktur (boş kutu çizilmez); bölüm adı o dilde yoksa bölüm çizilmez', async () => {
    const bos = await uygulamaSayfaVerisi('tr', 'konut', yukleyiciler())
    expect(bos?.bolumler).toEqual([])
    const adsiz = yukleyiciler({ uygulamaBolumleri: vi.fn(async () => [bolum('b-oto-1', 'u-oto', 'havalandirma', 0, { ad_tr: 'Otopark havalandırması', ad_en: null, kural_tur: ['jet-fans'] }), BOLUMLER[1] as KatalogUygulamaBolumu, ...BOLUMLER.slice(2)]) })
    expect((await uygulamaSayfaVerisi('en', 'otopark', adsiz))?.bolumler.map((b) => b.id)).toEqual(['otopark-duman-tahliyesi'])
  })

  it('bilinmeyen kod, adı bu dilde olmayan mahal: null (404); ürün verisi okuma hatası yutulmaz', async () => {
    expect(await uygulamaSayfaVerisi('tr', 'yok', yukleyiciler())).toBeNull()
    expect(await uygulamaSayfaVerisi('en', 'magaza-avm', yukleyiciler())).toBeNull()
    await expect(uygulamaSayfaVerisi('tr', 'otopark', yukleyiciler({ aileUygulamaEtiketleri: vi.fn(async () => { throw new Error('etiket koptu') }) }))).rejects.toThrow('etiket koptu')
  })

  it('mekânda hikâye yoksa null (veri sebebidir, kod koşulu değil); mekân kartı ve bölüm yalnız mekânda/binada dolu', async () => {
    const otopark = await uygulamaSayfaVerisi('tr', 'otopark', yukleyiciler())
    expect(otopark).toMatchObject({ hikaye: null, mekanKartlari: [] })
  })
})

describe('bina sayfası verisi (UA-85…UA-97)', () => {
  it('hikâye: üst, başlık, metin, görsel ve tam bayrağı DB kolonlarından; dile göre', async () => {
    const tr = await uygulamaSayfaVerisi('tr', 'konut', yukleyiciler())
    expect(tr?.hikaye).toEqual({ ust: 'Ev', baslik: 'Evde temiz hava.', metin: 'Metin TR', gorsel: 'https://medya.venthub.com.tr/mekan/konut.webp', tam: true })
    const en = await uygulamaSayfaVerisi('en', 'konut', yukleyiciler())
    expect(en?.hikaye).toMatchObject({ ust: 'Home', baslik: 'Clean air at home.', metin: 'Metin EN' })
  })

  it('hikâye görseli boşsa null (yer tutucu çizilir); başlık bu dilde yoksa hikâye yok (ödünç yok)', async () => {
    const bosGorsel = yukleyiciler({ mahalListesi: vi.fn(async () => MAHALLER.map((m) => (m.kod === 'konut' ? { ...m, hikaye_gorsel: '  ' } : m))) })
    expect((await uygulamaSayfaVerisi('tr', 'konut', bosGorsel))?.hikaye?.gorsel).toBeNull()
    const enBaslikYok = yukleyiciler({ mahalListesi: vi.fn(async () => MAHALLER.map((m) => (m.kod === 'konut' ? { ...m, hikaye_baslik_en: null } : m))) })
    expect((await uygulamaSayfaVerisi('en', 'konut', enBaslikYok))?.hikaye).toBeNull()
  })

  it('mekân kartları `mekanlar` sırasıyla; tabloda/listede olmayan mahal düşer; alt satır mahalin kısa cümlesi; Sığınak doğrudan ürün grubuna', async () => {
    const veri = await uygulamaSayfaVerisi('tr', 'konut', yukleyiciler())
    expect(veri?.tur).toBe('bina')
    expect(veri?.mekanKartlari).toEqual([
      { kimlik: 'banyo-tuvalet', ad: 'Banyo', alt: 'Banyoda nemi çözün.', href: '/tr/uygulama-alanlari/banyo-havalandirmasi' },
      { kimlik: 'siginak', ad: 'Sığınak', href: '/tr/urunler/siginak-havalandirma' },
      { kimlik: 'otopark', ad: 'Otopark', href: '/tr/uygulama-alanlari/otopark-havalandirmasi' },
    ])
    expect(veri?.bolumler).toEqual([])
  })
})

describe('uygulamaAdresi', () => {
  it('rota tablosundan; sayfası olmayan dil ve tabloda olmayan kod null', () => {
    expect(uygulamaAdresi('konut', 'tr')).toBe('/tr/uygulama-alanlari/konut-havalandirmasi')
    expect(uygulamaAdresi('konut', 'en')).toBe('/en/applications/residential-ventilation')
    expect(uygulamaAdresi('olmayan-kod', 'tr')).toBeNull()
  })
})
