import { describe, expect, it } from 'vitest'

import { teklifCsv, type TeklifCsvMetni } from './csv'
import { teklifDisaAktar } from './disa-aktar'
import type { TeklifKaydi } from './okuma'
import { type KayitliIstek, type SahteYanit, sahteIstemci } from './test-istemcisi'

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const AKTOR = '00000000-0000-4000-8000-000000000801'
const NOT = 'KVKK: müşteri adı kişisel veridir.'

const METIN: TeklifCsvMetni = {
  no: 'No',
  revizyon: 'Revizyon',
  musteri: 'Müşteri',
  durum: 'Durum',
  genel: 'Tutar',
  vergisiz: 'Vergisiz',
  para: 'Para',
  gecerlilik: 'Geçerlilik',
  tarih: 'Tarih',
  kvkkNotu: NOT,
  durumAdi: (d) => `D:${d}`,
}

const SATIR = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`,
  quote_no: `TK-2026122${n}-000${n}`,
  revision_no: 1,
  status: 'quoted',
  source: 'pdp',
  contact_name: `Müşteri ${n}`,
  currency: 'TRY',
  total_amount: 1000,
  valid_until: '2027-01-05',
  sent_at: null,
  created_at: '2026-12-20T10:00:00Z',
  converted_order_id: null,
  sales_project_id: null,
  venthub_quote_items: [{ product_name: 'Fan', qty: 1, line_total: 1000, tax_rate: 20 }],
  ...ek,
})

const KAYIT: TeklifKaydi = {
  id: 'a',
  no: 'TK-1',
  revizyon: 2,
  durum: 'gonderildi',
  kaynak: 'pdp',
  musteri: 'Örnek A.Ş.',
  para: 'TRY',
  vergisiz: 1000,
  genel: 1200,
  gecerlilik: '2027-01-05',
  gonderim: null,
  olusturma: '2026-12-20T10:00:00Z',
  siparisBagli: false,
  projeBagli: false,
  kalemler: [],
  maliyet: null,
  sorumlu: null,
}

describe('teklifCsv', () => {
  it('sabit sütunlar, UTF-8 BOM, ; ayracı, CRLF; tutar sayı olarak; sonda kişisel veri notu', () => {
    const csv = teklifCsv([KAYIT], METIN, 'tr')
    expect(csv.startsWith('\uFEFF"No";"Revizyon";"Müşteri";"Durum";"Tutar";"Vergisiz";"Para";"Geçerlilik";"Tarih"\r\n')).toBe(true)
    const satirlar = csv.split('\r\n')
    expect(satirlar[1]).toBe('"TK-1";"R2";"Örnek A.Ş.";"D:gonderildi";"1.200,00";"1.000,00";"TRY";"05.01.2027";"20.12.2026"')
    expect(satirlar[2]).toBe(`"${NOT}"`)
    expect(satirlar[3]).toBe('')
  })

  it('tutarı olmayan teklifte tutar hücresi boş (— yazılmaz); numarasız taslakta numara boş', () => {
    const satir = teklifCsv([{ ...KAYIT, no: null, genel: null, vergisiz: null, gecerlilik: null, para: null }], METIN, 'tr').split('\r\n')[1]
    expect(satir).toBe('"";"R2";"Örnek A.Ş.";"D:gonderildi";"";"";"";"";"20.12.2026"')
  })

  it('formül enjeksiyonu: = + - @ ile başlayan müşteri adı tek tırnakla korunur, tırnak çiftlenir', () => {
    const csv = teklifCsv([{ ...KAYIT, musteri: '=HYPERLINK("http://x")' }, { ...KAYIT, musteri: '@toplam' }, { ...KAYIT, musteri: '-1+1' }, { ...KAYIT, musteri: '+5' }], METIN, 'tr')
    expect(csv).toContain('"\'=HYPERLINK(""http://x"")"')
    expect(csv).toContain('"\'@toplam"')
    expect(csv).toContain('"\'-1+1"')
    expect(csv).toContain('"\'+5"')
  })

  it('İngilizce: sayı biçimi noktalı; dosyada e-posta ve telefon sütunu yoktur', () => {
    const csv = teklifCsv([KAYIT], METIN, 'en')
    expect(csv).toContain('"1,200.00"')
    expect(csv).not.toMatch(/posta|mail|telefon|phone/i)
  })
})

describe('teklifDisaAktar (iz önce, dosya sonra)', () => {
  const ISTEK = { oturumRolu: 'super_admin', kiraciId: KIRACI, aktorId: AKTOR, metin: METIN, dil: 'tr' } as const

  it('sıra: önce liste okunur, sonra denetim izi YAZILIR, ancak sonra dosya döner; iz kim, kaç satır ve eylem taşır, müşteri adı taşımaz', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await teklifDisaAktar(sahteIstemci({ venthub_quotes: [SATIR(1), SATIR(2)] }, istekler), ISTEK)
    expect(istekler.map((i) => `${i.yontem} ${i.yol}`)).toEqual(['GET venthub_quotes', 'POST admin_audit_log'])
    expect(sonuc.ok).toBe(true)
    if (!sonuc.ok) return
    expect(sonuc.satir).toBe(2)
    expect(sonuc.dosyaAdi).toMatch(/^teklifler.*\.csv$/)
    expect(sonuc.icerik).toContain('Müşteri 1')
    expect(istekler[1]?.govde).toMatchObject({ actor: AKTOR, tenant_id: KIRACI, table_name: 'venthub_quotes', action: 'CUSTOM', after: { satir: 2, kesildi: false } })
    expect(JSON.stringify(istekler[1]?.govde)).not.toContain('Müşteri')
  })

  it('liste sınırda kesilmişse iz kesildi: true taşır', async () => {
    const istekler: KayitliIstek[] = []
    const satirlar = Array.from({ length: 201 }, (_, i) => SATIR(i + 1))
    const sonuc = await teklifDisaAktar(sahteIstemci({ venthub_quotes: satirlar }, istekler), ISTEK)
    expect(sonuc.ok && sonuc.kesildi).toBe(true)
    expect(istekler[1]?.govde).toMatchObject({ after: { satir: 200, kesildi: true } })
  })

  it('iz yazılamazsa DOSYA VERİLMEZ (iz-yazilamadi)', async () => {
    const istek = sahteIstemci({ venthub_quotes: [SATIR(1)], admin_audit_log: { kod: '42501' } })
    expect(await teklifDisaAktar(istek, ISTEK)).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
  })

  it('okuma başarısızsa ne iz ne dosya: okunamadi / yetkisiz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await teklifDisaAktar(sahteIstemci({ venthub_quotes: { kod: '57014', durum: 500 } }, istekler), ISTEK)).toEqual({ ok: false, hata: { kod: 'okunamadi' } })
    expect(await teklifDisaAktar(sahteIstemci({ venthub_quotes: { kod: '42501' } }, istekler), ISTEK)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler.some((i) => i.yol === 'admin_audit_log')).toBe(false)
  })

  it.each([
    ['rol yok', { oturumRolu: null }],
    ['müşteri rolü', { oturumRolu: 'user' }],
    ['yetkisiz personel rolü', { oturumRolu: 'sales' }],
    ['kiracı yok', { kiraciId: null }],
    ['kimlik yok', { aktorId: null }],
  ] as const)('%s: hiçbir sorgu atılmaz, yetkisiz', async (_ad, degisim) => {
    const istekler: KayitliIstek[] = []
    expect(await teklifDisaAktar(sahteIstemci({ venthub_quotes: [SATIR(1)] }, istekler), { ...ISTEK, ...degisim })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it('yönetici de indirebilir; ağ hatası okunamadi (iz yok)', async () => {
    expect((await teklifDisaAktar(sahteIstemci({ venthub_quotes: [SATIR(1)] }), { ...ISTEK, oturumRolu: 'admin' })).ok).toBe(true)
    const istekler: KayitliIstek[] = []
    expect(await teklifDisaAktar(sahteIstemci({}, istekler, true), ISTEK)).toEqual({ ok: false, hata: { kod: 'okunamadi' } })
  })
})

describe('teklifDisaAktar: ekrandaki süzgeçle dışa aktarma', () => {
  const SIMDI = new Date('2026-12-27T09:00:00Z')
  const ISTEK = { oturumRolu: 'super_admin', kiraciId: KIRACI, aktorId: AKTOR, metin: METIN, dil: 'tr', simdi: SIMDI } as const
  // A: gönderildi, site, 7 gün önce · B: taslak, site değil, 87 gün önce · C: kabul, site, 2 gün önce
  const VERI = {
    venthub_quotes: [
      SATIR(1, { contact_name: 'Gizli Alfa Müşteri', status: 'quoted', source: 'pdp', created_at: '2026-12-20T10:00:00Z' }),
      SATIR(2, { contact_name: 'Beta Ltd', status: 'draft', source: 'manual', created_at: '2026-10-01T10:00:00Z', quote_no: null }),
      SATIR(3, { contact_name: 'Gama AŞ', status: 'accepted', source: 'cart', created_at: '2026-12-25T10:00:00Z' }),
    ],
  }
  /** CSV'deki veri satırı sayısı: başlık, KVKK notu ve sondaki boş parça çıkarılır. */
  const csvSatirSayisi = (icerik: string): number => icerik.split('\r\n').length - 3
  const calistir = async (suzgec: unknown, ek: Record<string, SahteYanit> = VERI) => {
    const istekler: KayitliIstek[] = []
    const sonuc = await teklifDisaAktar(sahteIstemci(ek, istekler), { ...ISTEK, suzgec })
    return { sonuc, istekler, iz: istekler.find((i) => i.yol === 'admin_audit_log' && i.yontem === 'POST') }
  }

  it.each([
    ['kaynak: yalnız site kaynakları', { site: true }, ['Gizli Alfa Müşteri', 'Gama AŞ'], { kaynak: 'site' }],
    ['tarih: son 30 gün', { tarih: '30' }, ['Gizli Alfa Müşteri', 'Gama AŞ'], { tarih: '30' }],
    ['durum: yalnız taslak', { durum: 'taslak' }, ['Beta Ltd'], { durum: 'taslak' }],
    ['hızlı görünüm: kazanılan', { hizli: 'kazanilan' }, ['Gama AŞ'], { hizli: 'kazanilan' }],
    ['arama: müşteri adı parçası', { q: 'alfa' }, ['Gizli Alfa Müşteri'], { arama: true }],
    ['birleşik: tarih + durum', { tarih: '30', durum: 'gonderildi' }, ['Gizli Alfa Müşteri'], { tarih: '30', durum: 'gonderildi' }],
  ] as const)('%s: dosya yalnız süzülen satırları taşır; iz sayısı = dosya sayısı', async (_ad, suzgec, beklenen, izSuzgec) => {
    const { sonuc, iz } = await calistir(suzgec)
    expect(sonuc.ok).toBe(true)
    if (!sonuc.ok) return
    for (const m of ['Gizli Alfa Müşteri', 'Beta Ltd', 'Gama AŞ']) {
      if ((beklenen as readonly string[]).includes(m)) expect(sonuc.icerik).toContain(m)
      else expect(sonuc.icerik).not.toContain(m)
    }
    expect(sonuc.satir).toBe(beklenen.length)
    expect(csvSatirSayisi(sonuc.icerik)).toBe(beklenen.length)
    expect(iz?.govde).toMatchObject({ after: { satir: beklenen.length, suzgec: izSuzgec } })
  })

  it('süzgeç yok (undefined, null, boş nesne, boş değerler): tüm liste; iz satırında suzgec anahtarı yoktur', async () => {
    for (const bos of [undefined, null, {}, { hizli: '', tarih: '', site: false, durum: '', q: '' }, { q: '   ' }]) {
      const { sonuc, iz } = await calistir(bos)
      expect(sonuc).toMatchObject({ ok: true, satir: 3 })
      expect(JSON.stringify(iz?.govde)).not.toContain('suzgec')
    }
  })

  it('arama metni (müşteri adı) iz satırında, adreste ve hiçbir istekte GEÇMEZ; yalnız "arama: true" işareti vardır', async () => {
    const { sonuc, istekler, iz } = await calistir({ q: 'Gizli Alfa Müşteri' })
    expect(sonuc).toMatchObject({ ok: true, satir: 1 })
    expect(iz?.govde).toMatchObject({ after: { suzgec: { arama: true } } })
    const hepsi = JSON.stringify(istekler.map((i) => [i.yontem, i.yol, i.sorgu.href, i.govde])).toLowerCase()
    for (const parca of ['gizli', 'alfa', 'müşteri']) expect(hepsi).not.toContain(parca)
    const govde = JSON.stringify(iz?.govde)
    expect(govde).not.toContain('Gizli')
    expect(JSON.stringify(Object.keys((iz?.govde as { after: { suzgec: object } }).after.suzgec))).toBe('["arama"]')
  })

  it('iz satırındaki sayı SÜZGEÇTEN SONRAKİ sayıdır (tüm liste sayısı değil)', async () => {
    const { sonuc, iz } = await calistir({ durum: 'taslak' })
    expect(sonuc).toMatchObject({ ok: true, satir: 1 })
    expect(iz?.govde).toMatchObject({ after: { satir: 1 } })
    expect(iz?.govde).not.toMatchObject({ after: { satir: 3 } })
  })

  it.each([
    ['bilinmeyen hızlı görünüm', { hizli: 'hepsi-gizli' }],
    ['tarih listede yok', { tarih: '14' }],
    ['tarih sayı', { tarih: 7 }],
    ['durum listede yok (eski sürüm listede çizilmez)', { durum: 'eski_surum' }],
    ['durum canlı kodu (UI kodu değil)', { durum: 'quoted' }],
    ['site metin', { site: 'true' }],
    ['arama sayı', { q: 5 }],
    ['arama nesne', { q: { $ne: '' } }],
    ['arama sınırı aşıyor', { q: 'a'.repeat(201) }],
    ['bilinmeyen anahtar', { hizli: '', tenant_id: 'baska-kiraci' }],
    ['süzgeç metin', 'site'],
    ['süzgeç sayı', 5],
    ['süzgeç dizi', [{ site: true }]],
    ['düz olmayan nesne: Map', new Map()],
    ['düz olmayan nesne: Set', new Set()],
    ['düz olmayan nesne: Date', new Date()],
    ['düz olmayan nesne: sınıf örneği', new (class Suzgec {})()],
  ])('geçersiz süzgeç (%s): REDDEDİLİR, ne sorgu ne iz, süzgeçsiz tüm liste verilmez', async (_ad, suzgec) => {
    const { sonuc, istekler } = await calistir(suzgec)
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'gecersiz-suzgec' } })
    expect(istekler).toHaveLength(0)
  })

  it('yetki süzgeçten önce sorulur: yetkisiz rol + geçersiz süzgeç = yetkisiz, hiçbir sorgu yok', async () => {
    const istekler: KayitliIstek[] = []
    expect(await teklifDisaAktar(sahteIstemci(VERI, istekler), { ...ISTEK, oturumRolu: 'sales', suzgec: 'kotu' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it('kiracı süzgeci aynen kalır: okuma sorgusu tenant_id eşitliği taşır', async () => {
    const { istekler } = await calistir({ site: true })
    const oku = istekler.find((i) => i.yol === 'venthub_quotes')
    expect(oku?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
  })

  it('"Benim" süzgeci (STS-154): sorumlusu aktör olan teklifler dosyaya girer; sorumlu okuması yalnız bu süzgeçte yapılır', async () => {
    const BASKA = 'a2222222-0000-4000-8000-000000000002'
    const sorumlulu = {
      ...VERI,
      venthub_quote_assignments: [{ quote_id: VERI.venthub_quotes[0]?.id, user_id: AKTOR }, { quote_id: VERI.venthub_quotes[2]?.id, user_id: BASKA }],
      user_profiles: [{ id: AKTOR, full_name: 'Ben Kişi' }, { id: BASKA, full_name: 'Başka Kişi' }],
    }
    const { sonuc, istekler } = await calistir({ hizli: 'benim' }, sorumlulu)
    expect(sonuc.ok && csvSatirSayisi(sonuc.icerik)).toBe(1)
    expect(sonuc.ok && sonuc.icerik).toContain('Gizli Alfa Müşteri')
    expect(sonuc.ok && sonuc.icerik).not.toContain('Gama AŞ')
    expect(istekler.map((i) => `${i.yontem} ${i.yol}`)).toEqual(['GET venthub_quotes', 'GET venthub_quote_assignments', 'GET user_profiles', 'POST admin_audit_log'])
    // Öteki süzgeçlerde sorumlu okunmaz (CSV sorumlu sütunu taşımaz).
    expect((await calistir({ site: true }, sorumlulu)).istekler.map((i) => i.yol)).toEqual(['venthub_quotes', 'admin_audit_log'])
  })

  it('"Benim" süzgecinde sorumlu okuması düşerse dosya VERİLMEZ ve iz YAZILMAZ (okunamadi; "0 satır" yalanı yok); öteki süzgeçler etkilenmez', async () => {
    const dusmus: Record<string, SahteYanit> = { ...VERI, venthub_quote_assignments: { kod: '57014', durum: 500 } }
    const { sonuc, istekler } = await calistir({ hizli: 'benim' }, dusmus)
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'okunamadi' } })
    expect(istekler.some((i) => i.yontem === 'POST')).toBe(false)
    expect((await calistir({ site: true }, dusmus)).sonuc.ok).toBe(true)
  })

  it('iz yazılamazsa süzgeçli dosya da VERİLMEZ', async () => {
    const istek = sahteIstemci({ ...VERI, admin_audit_log: { kod: '42501' } })
    expect(await teklifDisaAktar(istek, { ...ISTEK, suzgec: { site: true } })).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
  })

  it('sıra bozulmaz: liste okunur, sonra iz, ancak sonra dosya (süzgeçli çağrıda da)', async () => {
    const { istekler } = await calistir({ site: true })
    expect(istekler.map((i) => `${i.yontem} ${i.yol}`)).toEqual(['GET venthub_quotes', 'POST admin_audit_log'])
  })

  it('liste sınırda kesilmişse: süzgeçli dosyada da kesildi: true döner ve iz kesildi işaretini taşır', async () => {
    const satirlar = Array.from({ length: 201 }, (_, i) => SATIR((i % 90) + 1, { id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, source: i % 2 === 0 ? 'pdp' : 'manual' }))
    const { sonuc, iz } = await calistir({ site: true }, { venthub_quotes: satirlar })
    expect(sonuc.ok && sonuc.kesildi).toBe(true)
    if (!sonuc.ok) return
    expect(sonuc.satir).toBe(100)
    expect(iz?.govde).toMatchObject({ after: { satir: 100, kesildi: true, suzgec: { kaynak: 'site' } } })
  })
})

// STS-156: CSV, ekranla AYNI görünen durumu taşır (gönderilmiş + geçerliliği geçmiş = "Süresi doldu"); kayıtlı durum değişmez, yalnız dosyadaki ad türer.
describe('teklifDisaAktar: türetilmiş "Süresi doldu" (STS-156)', () => {
  const ISTEK = { oturumRolu: 'super_admin', kiraciId: KIRACI, aktorId: AKTOR, metin: METIN, dil: 'tr' } as const
  const BUGUN_SABAH = new Date('2026-12-27T09:00:00Z') // İstanbul 27 Aralık
  const VERI = {
    venthub_quotes: [
      SATIR(1, { contact_name: 'Dün Doldu', status: 'quoted', valid_until: '2026-12-26' }),
      SATIR(2, { contact_name: 'Bugün Doluyor', status: 'quoted', valid_until: '2026-12-27' }),
      SATIR(3, { contact_name: 'Taslak Geçmiş', status: 'draft', valid_until: '2026-12-01' }),
      SATIR(4, { contact_name: 'Gerçek Expired', status: 'expired', valid_until: '2026-12-01' }),
    ],
  }
  const calistir = async (ek: Record<string, unknown> = {}, simdi: Date = BUGUN_SABAH) => {
    const istekler: KayitliIstek[] = []
    const sonuc = await teklifDisaAktar(sahteIstemci(VERI, istekler), { ...ISTEK, simdi, ...ek })
    if (!sonuc.ok) throw new Error('dosya beklenirdi')
    const satirlar = sonuc.icerik.split('\r\n')
    const durumOf = (ad: string): string | undefined => satirlar.find((s) => s.includes(ad))?.split(';')[3]
    return { sonuc, durumOf, istekler }
  }

  it('durum sütunu: dün biten gönderilmiş teklif D:suresi_doldu, bugün biten D:gonderildi, taslak ve gerçek expired kendi durumunda (kayıt yazılmaz: yalnız GET ve iz POST)', async () => {
    const { durumOf, istekler } = await calistir()
    expect([durumOf('Dün Doldu'), durumOf('Bugün Doluyor'), durumOf('Taslak Geçmiş'), durumOf('Gerçek Expired')]).toEqual(['"D:suresi_doldu"', '"D:gonderildi"', '"D:taslak"', '"D:suresi_doldu"'])
    expect(istekler.map((i) => `${i.yontem} ${i.yol}`)).toEqual(['GET venthub_quotes', 'POST admin_audit_log'])
  })

  it('durum süzgeci ve hızlı görünümler türetilmiş durumdan okur: durum=suresi_doldu 2 satır (türetilmiş + gerçek), durum=gonderildi yalnız bugün biten, kaybedilen 2', async () => {
    const dolan = await calistir({ suzgec: { durum: 'suresi_doldu' } })
    expect(dolan.sonuc.satir).toBe(2)
    expect(dolan.sonuc.icerik).toContain('Dün Doldu')
    expect(dolan.sonuc.icerik).not.toContain('Bugün Doluyor')
    const gonderilen = await calistir({ suzgec: { durum: 'gonderildi' } })
    expect(gonderilen.sonuc.satir).toBe(1)
    expect(gonderilen.sonuc.icerik).toContain('Bugün Doluyor')
    const kaybedilen = await calistir({ suzgec: { hizli: 'kaybedilen' } })
    expect(kaybedilen.sonuc.satir).toBe(2)
  })

  it('gün sınırı Europe/Istanbul: geçerlilik 26 Ara, an UTC 26 Ara 20:30 (İstanbul 23:30) dolmamış; UTC 26 Ara 21:30 (İstanbul 27 Ara 00:30) dolmuş', async () => {
    const once = await calistir({}, new Date('2026-12-26T20:30:00Z'))
    expect(once.durumOf('Dün Doldu')).toBe('"D:gonderildi"')
    const sonra = await calistir({}, new Date('2026-12-26T21:30:00Z'))
    expect(sonra.durumOf('Dün Doldu')).toBe('"D:suresi_doldu"')
  })

  it('seçili kayıtların toplu CSV\'sinde de görünen durum "Süresi doldu": seçili 2 (türetilmiş + bugün doluyor) → dosyada 2 satır, durumlar D:suresi_doldu ve D:gonderildi', async () => {
    const { sonuc, durumOf } = await calistir({ secili: ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'] })
    expect(sonuc.satir).toBe(2)
    expect(durumOf('Dün Doldu')).toBe('"D:suresi_doldu"')
    expect(durumOf('Bugün Doluyor')).toBe('"D:gonderildi"')
    expect(sonuc.icerik).not.toContain('Taslak Geçmiş')
  })

  it('seçili verildiyse ekran süzgeci UYGULANMAZ (STS-167): seçili 1 ve 2, durum=suresi_doldu süzgeci açık → ikisi de iner, süzgeç dışındaki de', async () => {
    const { sonuc } = await calistir({ secili: ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'], suzgec: { durum: 'suresi_doldu' } })
    expect(sonuc.satir).toBe(2)
    expect(sonuc.icerik).toContain('Dün Doldu')
    expect(sonuc.icerik).toContain('Bugün Doluyor')
  })

  it('seçili verildiyse geçersiz ekran süzgeci de reddetmez ve izde süzgeç yoktur (süzgeç yok sayılır)', async () => {
    const { sonuc, istekler } = await calistir({ secili: ['00000000-0000-4000-8000-000000000001'], suzgec: { durum: 'olmayan-durum' } })
    expect(sonuc.satir).toBe(1)
    const iz = istekler.find((i) => i.yontem === 'POST' && i.yol === 'admin_audit_log')
    expect(JSON.stringify(iz?.govde)).not.toContain('suzgec')
  })
})

describe('teklifDisaAktar: toplu "Dışa aktar" yalnız seçili kayıtları verir (STS-162)', () => {
  const ISTEK = { oturumRolu: 'super_admin', kiraciId: KIRACI, aktorId: AKTOR, metin: METIN, dil: 'tr' } as const
  const VERI = { venthub_quotes: [SATIR(1), SATIR(2), SATIR(3)] }
  const KIMLIK = (n: number): string => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`
  const SIRALI = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  /** CSV'deki veri satırı sayısı: başlık, KVKK notu ve sondaki boş parça çıkarılır. */
  const csvSatirSayisi = (icerik: string): number => icerik.split('\r\n').length - 3
  const calistir = async (secili: unknown) => {
    const istekler: KayitliIstek[] = []
    const sonuc = await teklifDisaAktar(sahteIstemci(VERI, istekler), { ...ISTEK, secili })
    return { sonuc, istekler, iz: istekler.find((i) => i.yol === 'admin_audit_log' && i.yontem === 'POST') }
  }

  it('seçili 2 → dosyada 2 satır; iz satırı seçili sayısını taşır, müşteri adı taşımaz', async () => {
    const { sonuc, iz } = await calistir([KIMLIK(1), KIMLIK(3)])
    expect(sonuc.ok).toBe(true)
    if (!sonuc.ok) return
    expect(sonuc.satir).toBe(2)
    expect(csvSatirSayisi(sonuc.icerik)).toBe(2)
    expect(sonuc.icerik).toContain('Müşteri 1')
    expect(sonuc.icerik).toContain('Müşteri 3')
    expect(sonuc.icerik).not.toContain('Müşteri 2')
    expect(iz?.govde).toMatchObject({ after: { satir: 2, secili: 2 } })
    expect(JSON.stringify(iz?.govde)).not.toContain('Müşteri')
  })

  it('yinelenen kimlik tek sayılır; büyük harf aynı kayıttır', async () => {
    const { sonuc, iz } = await calistir([KIMLIK(2), KIMLIK(2), KIMLIK(2).toUpperCase()])
    expect(sonuc).toMatchObject({ ok: true, satir: 1 })
    expect(iz?.govde).toMatchObject({ after: { satir: 1, secili: 1 } })
  })

  it('kiracıda olmayan kimlik dosyaya girmez (okuma kiracıya süzülü; seçili yalnız daraltır)', async () => {
    const { sonuc } = await calistir([KIMLIK(1), '11111111-1111-4111-8111-111111111111'])
    expect(sonuc).toMatchObject({ ok: true, satir: 1 })
  })

  it('seçili verilmezse (undefined, null) tüm süzülmüş küme; iz satırında secili anahtarı yoktur', async () => {
    for (const bos of [undefined, null]) {
      const { sonuc, iz } = await calistir(bos)
      expect(sonuc).toMatchObject({ ok: true, satir: 3 })
      expect(JSON.stringify(iz?.govde)).not.toContain('secili')
    }
  })

  it.each([
    ['dizi değil', 'abc'],
    ['boş dizi', []],
    ['kimlik biçimi değil', ['1; drop table']],
    ['metin olmayan öğe', [KIMLIK(1), 7]],
  ])('geçersiz seçim (%s): gecersiz-secim, ne sorgu ne iz', async (_ad, secili) => {
    const { sonuc, istekler } = await calistir(secili)
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'gecersiz-secim' } })
    expect(istekler).toEqual([])
  })

  it("sınır aşılırsa (500'den çok kimlik) cok-secim: ne sorgu ne iz", async () => {
    const { sonuc, istekler } = await calistir(Array.from({ length: 501 }, (_, i) => SIRALI(i + 1)))
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'cok-secim' } })
    expect(istekler).toEqual([])
  })

  it('tam sınırda (500) kabul edilir', async () => {
    const { sonuc } = await calistir(Array.from({ length: 500 }, (_, i) => SIRALI(i + 1)))
    expect(sonuc.ok).toBe(true)
  })

  it('yetki seçimden önce sorulur: yetkisiz rol + geçersiz seçim = yetkisiz', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await teklifDisaAktar(sahteIstemci(VERI, istekler), { ...ISTEK, oturumRolu: null, secili: 'abc' })
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toEqual([])
  })

  it('iz yazılamazsa seçili dosya da VERİLMEZ', async () => {
    const istek = sahteIstemci({ ...VERI, admin_audit_log: { kod: '42501' } })
    expect(await teklifDisaAktar(istek, { ...ISTEK, secili: [KIMLIK(1)] })).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
  })
})
