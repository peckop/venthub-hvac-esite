import { describe, expect, it } from 'vitest'

import { teklifCsv, type TeklifCsvMetni } from './csv'
import { teklifDisaAktar } from './disa-aktar'
import type { TeklifKaydi } from './okuma'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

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
