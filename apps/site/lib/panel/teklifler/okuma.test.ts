import { describe, expect, it } from 'vitest'

import { kdvDahilGenel, KALEM_KOLONLARI, type TeklifKaydi, TEKLIF_KOLONLARI, TEKLIF_SAYFA_SINIRI, teklifleriCoz, teklifleriOku, yetkiyeGoreSuz } from './okuma'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

const kalem = (ad: string, adet: number, tutar: number | null, kdv: number | null = 20): Record<string, unknown> => ({ product_name: ad, qty: adet, line_total: tutar, tax_rate: kdv })

const SATIR = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`,
  quote_no: null,
  revision_no: 1,
  status: 'draft',
  source: 'pdp',
  contact_name: ' Ayşe Örnek ',
  currency: 'TRY',
  total_amount: null,
  valid_until: null,
  sent_at: null,
  created_at: '2026-12-20T10:00:00Z',
  converted_order_id: null,
  sales_project_id: null,
  venthub_quote_items: [],
  ...ek,
})

describe('kdvDahilGenel (tutar, OPS kararı 1)', () => {
  it('KDV dahil genel toplam: 1000 (%20) + 500 (%10) = 1750; beklenen değer elle hesaplanmış sabittir', () => {
    expect(kdvDahilGenel([{ ad: 'a', adet: 1, tutar: 1000 }, { ad: 'b', adet: 1, tutar: 500 }], [20, 10])).toBe(1750)
  })

  it('satır bazında yuvarlama belge ekranıyla aynıdır: 100,10 (%20) -> 120,12', () => {
    expect(kdvDahilGenel([{ ad: 'a', adet: 1, tutar: 100.1 }], [20])).toBe(120.12)
  })

  it('oran %0 olabilir (vergisiz kalem): 250 -> 250', () => {
    expect(kdvDahilGenel([{ ad: 'a', adet: 1, tutar: 250 }], [0])).toBe(250)
  })

  it('bir kalemde fiyat ya da oran yoksa ya da kalem hiç yoksa tutar yok (null, "—")', () => {
    expect(kdvDahilGenel([{ ad: 'a', adet: 1, tutar: null }], [20])).toBeNull()
    expect(kdvDahilGenel([{ ad: 'a', adet: 1, tutar: 100 }], [null])).toBeNull()
    expect(kdvDahilGenel([{ ad: 'a', adet: 1, tutar: 100 }, { ad: 'b', adet: 1, tutar: null }], [20, 20])).toBeNull()
    expect(kdvDahilGenel([], [])).toBeNull()
  })
})

describe('teklifleriCoz: son güncelleme (Pano "en eski n gün" için salt okuma)', () => {
  it('updated_at seçilen kolonlardadır ve `guncelleme` olarak çözülür; yoksa alan hiç verilmez', () => {
    expect(TEKLIF_KOLONLARI).toContain('updated_at')
    const [var_, yok] = teklifleriCoz([SATIR(1, { updated_at: '2026-12-21T08:00:00Z' }), SATIR(2)]) ?? []
    expect(var_?.guncelleme).toBe('2026-12-21T08:00:00Z')
    expect(yok !== undefined && 'guncelleme' in yok).toBe(false)
  })
})

describe('teklifleriCoz', () => {
  it('satırı çözer: müşteri adı kırpılır, KDV dahil tutar kalemlerden, KDV hariç total_amount, revizyon, bağlar', () => {
    const [t] = teklifleriCoz([
      SATIR(1, {
        status: 'accepted',
        quote_no: 'TK-20261220-0001',
        revision_no: 3,
        total_amount: 1500,
        valid_until: '2027-01-05T00:00:00+00:00',
        converted_order_id: 'x',
        sales_project_id: 'p',
        venthub_quote_items: [kalem('Fan', 2, 1000), kalem('Hizmet', 1, 500, 10)],
      }),
    ]) ?? []
    expect(t).toMatchObject({ no: 'TK-20261220-0001', revizyon: 3, durum: 'kabul', musteri: 'Ayşe Örnek', para: 'TRY', vergisiz: 1500, genel: 1750, gecerlilik: '2027-01-05', siparisBagli: true, projeBagli: true })
    expect(t?.kalemler).toEqual([{ ad: 'Fan', adet: 2, tutar: 1000 }, { ad: 'Hizmet', adet: 1, tutar: 500 }])
  })

  it('sayı metni kabul edilir, boş quote_no ve currency null olur, taslakta tutar null', () => {
    const [t] = teklifleriCoz([SATIR(1, { quote_no: '', currency: '', total_amount: '1250.50' })]) ?? []
    expect(t).toMatchObject({ no: null, para: null, vergisiz: 1250.5, genel: null, durum: 'taslak', siparisBagli: false, projeBagli: false })
  })

  it('boş, boşluk ya da null kalem adı listeyi düşürmez: satır okunur, kalem adı "—" olur', () => {
    const sonuc = teklifleriCoz([SATIR(1, { venthub_quote_items: [kalem('', 1, 100), kalem('   ', 1, 100), { product_name: null, qty: 1, line_total: 100, tax_rate: 20 }] })])
    expect(sonuc).not.toBeNull()
    expect(sonuc?.[0]?.kalemler.map((k) => k.ad)).toEqual(['—', '—', '—'])
  })

  it('kalem adı metin değilse (sayı) satır bozuk sayılır', () => {
    expect(teklifleriCoz([SATIR(1, { venthub_quote_items: [{ product_name: 5, qty: 1, line_total: 100, tax_rate: 20 }] })])).toBeNull()
  })

  it('bozuk satır bütün sonucu null yapar: tanınmayan durum, sayı olmayan tutar, kalem bozuk, dizi değil', () => {
    expect(teklifleriCoz([SATIR(1, { status: 'onay_bekliyor' })])).toBeNull()
    expect(teklifleriCoz([SATIR(1, { total_amount: 'abc' })])).toBeNull()
    expect(teklifleriCoz([SATIR(1, { venthub_quote_items: [{ product_name: 'x', qty: 1, line_total: 'x', tax_rate: 20 }] })])).toBeNull()
    expect(teklifleriCoz([SATIR(1, { venthub_quote_items: null })])).toBeNull()
    expect(teklifleriCoz([SATIR(1), 'x'])).toBeNull()
    expect(teklifleriCoz({})).toBeNull()
  })
})

describe('kolon listesi (KVKK)', () => {
  it('e-posta ve telefon HİÇ seçilmez; yalnız ekranın gösterdikleri istenir', () => {
    expect(TEKLIF_KOLONLARI).not.toMatch(/contact_email|contact_phone|accept_ip|user_id|\*/)
    expect(TEKLIF_KOLONLARI).toContain('contact_name')
    expect(TEKLIF_KOLONLARI).toContain(`venthub_quote_items(${KALEM_KOLONLARI})`)
  })
})

describe('teklifleriOku', () => {
  it('kiracı yoksa sorgu ATILMAZ ve yetkisiz döner', async () => {
    const istekler: KayitliIstek[] = []
    expect(await teklifleriOku(sahteIstemci({ venthub_quotes: [SATIR(1)] }, istekler), null)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('kiracı süzgeci, eski sürüm elemesi, sıra ve sınır sorguda açıkça yazılır; veri çözülür', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await teklifleriOku(sahteIstemci({ venthub_quotes: [SATIR(1), SATIR(2, { status: 'quoted' })] }, istekler), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.teklifler.map((t) => t.durum)).toEqual(['taslak', 'gonderildi'])
    expect(sonuc.kesildi).toBe(false)
    const q = istekler[0]?.sorgu.searchParams
    expect(q?.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(q?.get('status')).toBe('neq.superseded')
    expect(q?.get('order')).toBe('created_at.desc')
    expect(q?.get('limit')).toBe(String(TEKLIF_SAYFA_SINIRI + 1))
    expect(q?.get('select')).toBe(TEKLIF_KOLONLARI.replace(/\s/g, ''))
    expect(istekler.every((i) => i.yontem === 'GET')).toBe(true)
  })

  it('"kayıt yok" ayrı durumdur: boş liste tamam ve kesilmedi', async () => {
    expect(await teklifleriOku(sahteIstemci({ venthub_quotes: [] }), KIRACI)).toEqual({ durum: 'tamam', teklifler: [], kesildi: false, maliyetYetkisi: false })
  })

  it('sınırın bir fazlası gelirse kesildi işaretlenir ve en çok sınır kadar satır döner', async () => {
    const satirlar = Array.from({ length: TEKLIF_SAYFA_SINIRI + 1 }, (_, i) => SATIR((i % 90) + 1, { id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}` }))
    const sonuc = await teklifleriOku(sahteIstemci({ venthub_quotes: satirlar }), KIRACI)
    expect(sonuc.durum === 'tamam' && sonuc.kesildi && sonuc.teklifler.length === TEKLIF_SAYFA_SINIRI).toBe(true)
  })

  it('42501 yetkisiz, başka hata ve ağ hatası olculemedi, bozuk yanıt olculemedi (boş liste gibi gösterilmez)', async () => {
    expect(await teklifleriOku(sahteIstemci({ venthub_quotes: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await teklifleriOku(sahteIstemci({ venthub_quotes: { kod: '57014', durum: 500 } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await teklifleriOku(sahteIstemci({}, [], true), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await teklifleriOku(sahteIstemci({ venthub_quotes: [SATIR(1, { status: 'bilinmeyen' })] }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})

describe('sorumlu okuması (STS-154): atama tablosu + profil adı, hata yolunda liste düşmez', () => {
  const BEN = 'a1111111-0000-4000-8000-000000000001'
  const BASKA = 'a2222222-0000-4000-8000-000000000002'
  const BOS_AD = 'a3333333-0000-4000-8000-000000000003'
  const T1 = SATIR(1)
  const T2 = SATIR(2)
  const T3 = SATIR(3)
  const T4 = SATIR(4)
  const atamalar = [
    { quote_id: T1.id, user_id: BEN },
    { quote_id: T2.id, user_id: BASKA },
    { quote_id: T3.id, user_id: BOS_AD },
    { quote_id: T4.id, user_id: null },
  ]
  const profiller = [
    { id: BEN, full_name: ' Ayşe Demir ' },
    { id: BASKA, full_name: 'Mehmet Kaya' },
    { id: BOS_AD, full_name: '' },
  ]
  const sorumlular = (sonuc: Awaited<ReturnType<typeof teklifleriOku>>) => (sonuc.durum === 'tamam' ? sonuc.teklifler.map((t) => t.sorumlu) : null)

  it('atanan ad (kırpılmış) ve ben bayrağı kimlik eşleşmesinden gelir; boş ad "–", atamasız ya da sütunu NULL kayıt null', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await teklifleriOku(
      sahteIstemci({ venthub_quotes: [T1, T2, T3, T4, SATIR(5)], venthub_quote_assignments: atamalar, user_profiles: profiller }, istekler),
      KIRACI,
      false,
      BEN,
    )
    expect(sorumlular(sonuc)).toEqual([{ ad: 'Ayşe Demir', ben: true }, { ad: 'Mehmet Kaya', ben: false }, { ad: '–', ben: false }, null, null])
  })

  it('iki ek sorgu da kiracıyı AÇIKÇA süzer, yalnız sayfadaki teklifleri ve gerekli kullanıcıları ister; e-posta HİÇ seçilmez; hepsi GET', async () => {
    const istekler: KayitliIstek[] = []
    await teklifleriOku(sahteIstemci({ venthub_quotes: [T1, T2], venthub_quote_assignments: atamalar.slice(0, 2), user_profiles: profiller }, istekler), KIRACI, false, BEN)
    const atama = istekler.find((i) => i.yol === 'venthub_quote_assignments')?.sorgu.searchParams
    const profil = istekler.find((i) => i.yol === 'user_profiles')?.sorgu.searchParams
    expect(atama?.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(atama?.get('quote_id')).toBe(`in.(${String(T1.id)},${String(T2.id)})`)
    expect(atama?.get('select')).toBe('quote_id,user_id')
    expect(profil?.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(profil?.get('id')).toBe(`in.(${BEN},${BASKA})`)
    expect(profil?.get('select')).toBe('id,full_name')
    expect(istekler.every((i) => i.yontem === 'GET')).toBe(true)
  })

  it('oturum kimliği yoksa sorumlu OKUNMAZ: ek sorgu atılmaz, sorumlu null (varsayılan çağrı eskisi gibi)', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1], venthub_quote_assignments: atamalar, user_profiles: profiller }, istekler), KIRACI)
    expect(sorumlular(sonuc)).toEqual([null])
    expect(istekler.map((i) => i.yol)).toEqual(['venthub_quotes'])
  })

  it('atama okuması düşerse (yetki, sunucu hatası) liste YİNE gelir, sorumlu null', async () => {
    for (const hata of [{ kod: '42501' }, { kod: '57014', durum: 500 }]) {
      const sonuc = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1, T2], venthub_quote_assignments: hata, user_profiles: profiller }), KIRACI, false, BEN)
      expect(sonuc.durum).toBe('tamam')
      expect(sorumlular(sonuc)).toEqual([null, null])
      expect(sonuc.durum === 'tamam' && sonuc.sorumluOkunamadi).toBe(true)
    }
  })

  it('okuma düşmediyse okunamadı işareti HİÇ yoktur (atama yok ≠ okunamadı)', async () => {
    const hic = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1], venthub_quote_assignments: [], user_profiles: [], erp_yetki_alan_k: true }), KIRACI, false, BEN)
    expect(hic.durum === 'tamam' && 'sorumluOkunamadi' in hic).toBe(false)
    const dolu = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1], venthub_quote_assignments: atamalar, user_profiles: profiller }), KIRACI, false, BEN)
    expect(dolu.durum === 'tamam' && 'sorumluOkunamadi' in dolu).toBe(false)
  })

  it("atama satırı HİÇ dönmediyse yetki sorulur: teklif alanında gor YOKSA (RLS sessiz 0 satır) ya da yetki sorgusu düşerse okunamadı; gor VARSA gerçekten 'atama yok'", async () => {
    const istekler: KayitliIstek[] = []
    const yok = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1], venthub_quote_assignments: [], erp_yetki_alan_k: false }, istekler), KIRACI, false, BEN)
    expect(sorumlular(yok)).toEqual([null])
    expect(yok.durum === 'tamam' && yok.sorumluOkunamadi).toBe(true)
    const rpc = istekler.find((i) => i.yol === 'erp_yetki_alan_k')
    expect(rpc?.govde).toEqual({ p_alan: 'teklif', p_eylem: 'gor' })
    const dusen = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1], venthub_quote_assignments: [], erp_yetki_alan_k: { kod: '42501' } }), KIRACI, false, BEN)
    expect(dusen.durum === 'tamam' && dusen.sorumluOkunamadi).toBe(true)
    const var_ = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1], venthub_quote_assignments: [], erp_yetki_alan_k: true }), KIRACI, false, BEN)
    expect(var_.durum === 'tamam' && 'sorumluOkunamadi' in var_).toBe(false)
    // Atama satırı dönerse yetki sorusu HİÇ atılmaz (ek istek yok).
    const dolu: KayitliIstek[] = []
    await teklifleriOku(sahteIstemci({ venthub_quotes: [T1], venthub_quote_assignments: atamalar, user_profiles: profiller, erp_yetki_alan_k: false }, dolu), KIRACI, false, BEN)
    expect(dolu.some((i) => i.yol === 'erp_yetki_alan_k')).toBe(false)
  })

  it("kimlik listeleri 100'lük parçalara bölünür: 150 teklif = 2 atama isteği, hiçbiri 100 kimliği aşmaz; sonuçlar birleşir", async () => {
    const satirlar = Array.from({ length: 150 }, (_, i) => SATIR((i % 90) + 1, { id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}` }))
    const istekler: KayitliIstek[] = []
    const sonuc = await teklifleriOku(
      sahteIstemci({ venthub_quotes: satirlar, venthub_quote_assignments: [{ quote_id: satirlar[0]?.id, user_id: BEN }], user_profiles: [profiller[0]] }, istekler),
      KIRACI,
      false,
      BEN,
    )
    const atamaIstekleri = istekler.filter((i) => i.yol === 'venthub_quote_assignments')
    expect(atamaIstekleri).toHaveLength(2)
    expect(atamaIstekleri.map((i) => (i.sorgu.searchParams.get('quote_id') ?? '').split(',').length)).toEqual([100, 50])
    expect(sonuc.durum === 'tamam' && sonuc.teklifler.length).toBe(150)
  })

  it('ad okuması düşerse liste YİNE gelir ve yarım bilgi gösterilmez (hepsi null)', async () => {
    const sonuc = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1, T2], venthub_quote_assignments: atamalar, user_profiles: { kod: '42501' } }), KIRACI, false, BEN)
    expect(sonuc.durum).toBe('tamam')
    expect(sorumlular(sonuc)).toEqual([null, null])
    expect(sonuc.durum === 'tamam' && sonuc.sorumluOkunamadi).toBe(true)
  })

  it('profili olmayan (silinmiş ya da başka kiracı) kullanıcıya uydurma ad verilmez: o kayıt null', async () => {
    const sonuc = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1, T2], venthub_quote_assignments: atamalar, user_profiles: [profiller[1]] }), KIRACI, false, BEN)
    expect(sorumlular(sonuc)).toEqual([null, { ad: 'Mehmet Kaya', ben: false }])
  })

  it('bozuk atama satırı (kimlik yok) sorumlu bilgisini bütünüyle düşürür; liste yine gelir', async () => {
    const sonuc = await teklifleriOku(sahteIstemci({ venthub_quotes: [T1], venthub_quote_assignments: [{ user_id: BEN }], user_profiles: profiller }), KIRACI, false, BEN)
    expect(sonuc.durum).toBe('tamam')
    expect(sorumlular(sonuc)).toEqual([null])
  })

  it('ağ hatasında (ikinci sorgu fırlatır) liste okuması zaten olculemedi döner; ek sorgu hatası ayrıca liste durumunu bozmaz', async () => {
    expect(await teklifleriOku(sahteIstemci({}, [], true), KIRACI, false, BEN)).toEqual({ durum: 'olculemedi' })
  })
})

describe('yetki süzgeci: kâr değeri yetkisiz role HİÇ gitmez (sunucuda)', () => {
  const kayit = (kar: number | null): TeklifKaydi => ({
    id: 'a', no: null, revizyon: 1, durum: 'taslak', kaynak: 'pdp', musteri: 'M', para: 'TRY', vergisiz: 100, genel: 120, gecerlilik: null, gonderim: null,
    olusturma: '2026-12-20T10:00:00Z', siparisBagli: false, projeBagli: false, kalemler: [], maliyet: kar === null ? null : { tutar: 9876, kar }, sorumlu: null,
  })

  it('yetkisizde maliyet nesnesi BÜTÜN OLARAK silinir (null), serileştirilmiş sonuçta ne kâr ne maliyet değeri ne de alan adı geçer; yetkilide korunur', () => {
    const yetkisiz = yetkiyeGoreSuz([kayit(25), kayit(null)], false)
    expect(yetkisiz.map((t) => t.maliyet)).toEqual([null, null])
    const json = JSON.stringify(yetkisiz)
    expect(json).not.toContain('25')
    expect(json).not.toContain('9876')
    expect(json).not.toMatch(/"(tutar|kar)"/)
    expect(yetkiyeGoreSuz([kayit(25)], true).map((t) => t.maliyet)).toEqual([{ tutar: 9876, kar: 25 }])
  })

  it('okuma: yetkili rolde maliyet nesnesi vardır ve alanları null (kolon yok); yetkisizde nesne yoktur', async () => {
    const yetkili = await teklifleriOku(sahteIstemci({ venthub_quotes: [SATIR(1)] }), KIRACI, true)
    const yetkisiz = await teklifleriOku(sahteIstemci({ venthub_quotes: [SATIR(1)] }), KIRACI, false)
    expect(yetkili.durum === 'tamam' && yetkili.teklifler[0]?.maliyet).toEqual({ tutar: null, kar: null })
    expect(yetkisiz.durum === 'tamam' && yetkisiz.teklifler[0]?.maliyet).toBeNull()
  })

  it('teklifleriOku maliyetYetkisi bayrağını sonuca yazar (varsayılan false)', async () => {
    const yetkili = await teklifleriOku(sahteIstemci({ venthub_quotes: [SATIR(1)] }), KIRACI, true)
    const varsayilan = await teklifleriOku(sahteIstemci({ venthub_quotes: [SATIR(1)] }), KIRACI)
    expect(yetkili.durum === 'tamam' && yetkili.maliyetYetkisi).toBe(true)
    expect(varsayilan.durum === 'tamam' && varsayilan.maliyetYetkisi).toBe(false)
  })
})
