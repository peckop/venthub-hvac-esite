import { describe, expect, it, vi, type Mock } from 'vitest'

import { taslakGuncelle, taslakGuncelleGirdisiniDogrula, taslakGuncelleHatasiniEsle, type TaslakGuncelleIstemcisi, taslakSurumuOku } from './taslak-guncelle'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

const T = '99999999-9999-4999-8999-999999999999'
const K = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const P1 = '11111111-1111-4111-8111-111111111111'
const YET = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const IK = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
/** Mikrosaniyeli sürüm: JS Date bunu milisaniyede keserdi. */
const SURUM = '2027-01-01T12:00:00.123456+00:00'
const SURUM2 = '2027-01-01T12:00:05.654321+00:00'

type Yanit = { data: unknown; error: { code?: string | null; message?: string | null } | null }
const TAMAM: Yanit = { data: { teklif_id: T, surum: SURUM2 }, error: null }
const hata = (code: string | null): Yanit => ({ data: null, error: { code, message: 'ham ileti: select * from venthub_quotes where tenant_id = 123' } })

function istemci(...yanitlar: Array<Yanit | 'firlat'>): { c: TaslakGuncelleIstemcisi; rpc: Mock<TaslakGuncelleIstemcisi['rpc']> } {
  let sira = 0
  const rpc = vi.fn<TaslakGuncelleIstemcisi['rpc']>(async () => {
    const y = yanitlar[Math.min(sira, yanitlar.length - 1)]
    sira += 1
    if (y === 'firlat') throw new Error('ag')
    return y ?? TAMAM
  })
  return { c: { rpc }, rpc }
}

const GECERLI = { teklif_id: T, beklenen_surum: SURUM, baslik: { currency: 'EUR' }, kalemler: [{ product_id: P1, qty: 2, unit_price: 100, tax_rate: 20 }] }

describe('taslakGuncelle: başarı ve gövde', () => {
  it('adlandırılmış argümanlarla çağırır; sürüm metin olarak AYNEN gider, sonuçta surum dönen jsonb metnidir', async () => {
    const { c, rpc } = istemci(TAMAM)
    const sonuc = await taslakGuncelle(c, { ...GECERLI, istek_kimligi: IK })
    expect(sonuc).toEqual({ ok: true, id: T, surum: SURUM2 })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('quote_manual_taslak_guncelle', {
      p_teklif: T,
      p_baslik: { currency: 'EUR' },
      p_kalemler: [{ product_id: P1, qty: 2, unit_price: 100, tax_rate: 20 }],
      p_beklenen_surum: SURUM,
      p_istek_kimligi: IK,
    })
  })

  it('mikrosaniyeli sürüm metni RPC çağrısına ve sonuca bayt bayt aynen geçer (Date dönüşümü yok)', async () => {
    const { c, rpc } = istemci({ data: { teklif_id: T, surum: SURUM }, error: null })
    const sonuc = await taslakGuncelle(c, GECERLI)
    expect(rpc.mock.calls[0]?.[1].p_beklenen_surum).toBe(SURUM)
    expect(rpc.mock.calls[0]?.[1].p_beklenen_surum).toHaveLength(SURUM.length)
    expect(sonuc).toEqual({ ok: true, id: T, surum: SURUM })
    expect(SURUM).toContain('.123456')
    expect(new Date(SURUM).toISOString()).not.toContain('.123456')
  })

  it('kalemler null (ya da yok) gövdede null gider (değişmez anlamı); başlık yoksa boş nesne; istek kimliği yoksa hiç yollanmaz', async () => {
    const { c, rpc } = istemci(TAMAM)
    await taslakGuncelle(c, { teklif_id: T, beklenen_surum: SURUM, baslik: { teslim_tarihi: '2027-02-01' }, kalemler: null })
    await taslakGuncelle(c, { teklif_id: T, beklenen_surum: SURUM })
    const ilk = rpc.mock.calls[0]?.[1]
    const ikinci = rpc.mock.calls[1]?.[1]
    expect(ilk).toEqual({ p_teklif: T, p_baslik: { teslim_tarihi: '2027-02-01' }, p_kalemler: null, p_beklenen_surum: SURUM })
    expect(ilk !== undefined && 'p_kalemler' in ilk && ilk.p_kalemler === null).toBe(true)
    expect(ikinci).toEqual({ p_teklif: T, p_baslik: {}, p_kalemler: null, p_beklenen_surum: SURUM })
    expect(ilk !== undefined && 'p_istek_kimligi' in ilk).toBe(false)
  })

  it('başlıkta null anlamı: teslim_tarihi/resimleri_gizle/yetkili/proje/yer null gider; currency ve gecerlilik_gun null hiç yollanmaz', async () => {
    const { c, rpc } = istemci(TAMAM)
    await taslakGuncelle(c, { ...GECERLI, kalemler: null, baslik: { teslim_tarihi: null, resimleri_gizle: null, yetkili_id: null, proje_id: null, yer_id: null, currency: null, gecerlilik_gun: null } })
    expect(rpc.mock.calls[0]?.[1].p_baslik).toEqual({ teslim_tarihi: null, resimleri_gizle: null, yetkili_id: null, proje_id: null, yer_id: null })
  })

  it('izinli başlık alanlarının hepsi geçer; kalemde teslim_tarihi ve group_label yazılır, iskonto 0 ise hiç yollanmaz, boş etiket/not atlanır', async () => {
    const { c, rpc } = istemci(TAMAM)
    await taslakGuncelle(c, {
      teklif_id: T,
      beklenen_surum: SURUM,
      baslik: { currency: 'USD', teslim_tarihi: '2027-03-15', resimleri_gizle: true, yetkili_id: YET, proje_id: P1, yer_id: K, teklif_turu: 'kesif', gecerlilik_gun: 45 },
      kalemler: [{ product_id: P1, qty: 1, teslim_tarihi: '2027-04-01', group_label: ' Salon ', discount_rate: 0, note: '  ' }, { product_id: P1, qty: 3, group_label: '   ' }],
    })
    expect(rpc.mock.calls[0]?.[1]).toEqual({
      p_teklif: T,
      p_baslik: { currency: 'USD', teslim_tarihi: '2027-03-15', resimleri_gizle: true, yetkili_id: YET, proje_id: P1, yer_id: K, teklif_turu: 'kesif', gecerlilik_gun: 45 },
      p_kalemler: [{ product_id: P1, qty: 1, teslim_tarihi: '2027-04-01', group_label: 'Salon' }, { product_id: P1, qty: 3 }],
      p_beklenen_surum: SURUM,
    })
  })
})

describe('taslakGuncelle: geçersiz girdi RPC\'ye GİTMEZ', () => {
  const git = async (girdi: unknown) => {
    const { c, rpc } = istemci(TAMAM)
    const sonuc = await taslakGuncelle(c, girdi)
    return { sonuc, cagri: rpc.mock.calls.length }
  }

  it('beklenen_surum: Date, sayı, boş, boşluk, yok, çok uzun → dogrulama', async () => {
    for (const kotu of [new Date(SURUM), Date.parse(SURUM), 1735732800000, '', '   ', undefined, null, {}, ['x'], 'x'.repeat(65)]) {
      const { sonuc, cagri } = await git({ ...GECERLI, beklenen_surum: kotu })
      expect(sonuc, String(kotu)).toEqual({ ok: false, kod: 'dogrulama' })
      expect(cagri).toBe(0)
    }
  })

  it('yasak başlık anahtarları (cari_id, sorumlu_id, contact_name, contact_email, contact_phone, status, bilinmeyen) → dogrulama', async () => {
    for (const anahtar of ['cari_id', 'sorumlu_id', 'contact_name', 'contact_email', 'contact_phone', 'status', 'tenant_id', 'toplam', 'kiraci']) {
      const { sonuc, cagri } = await git({ ...GECERLI, baslik: { currency: 'TRY', [anahtar]: K } })
      expect(sonuc, anahtar).toEqual({ ok: false, kod: 'dogrulama' })
      expect(cagri).toBe(0)
    }
  })

  it('başlık değerleri: para, tür, gün, tarih, bayrak, kimlik sınırları', async () => {
    for (const kotu of [{ currency: 'GBP' }, { currency: 5 }, { teklif_turu: 'baska' }, { teklif_turu: null }, { gecerlilik_gun: 0 }, { gecerlilik_gun: 366 }, { gecerlilik_gun: 1.5 }, { gecerlilik_gun: '30' },
      { teslim_tarihi: '2027-02-30' }, { teslim_tarihi: '1999-12-31' }, { teslim_tarihi: '01.02.2027' }, { teslim_tarihi: '2027-02-01T10:00:00Z' }, { teslim_tarihi: 20270201 }, { teslim_tarihi: '' },
      { resimleri_gizle: 'true' }, { resimleri_gizle: 1 }, { yetkili_id: 'x' }, { proje_id: '' }, { yer_id: 7 }]) {
      const { sonuc, cagri } = await git({ ...GECERLI, baslik: kotu })
      expect(sonuc, JSON.stringify(kotu)).toEqual({ ok: false, kod: 'dogrulama' })
      expect(cagri).toBe(0)
    }
    for (const kotu of ['x', 5, true, [], [{ currency: 'TRY' }]]) {
      expect((await git({ ...GECERLI, baslik: kotu })).sonuc, JSON.stringify(kotu)).toEqual({ ok: false, kod: 'dogrulama' })
    }
  })

  it('teklif kimliği ve istek kimliği UUID olmalı; girdi nesne olmalı', async () => {
    for (const kotu of [{ teklif_id: 'x' }, { teklif_id: undefined }, { teklif_id: 5 }, { istek_kimligi: 'x' }, { istek_kimligi: 7 }]) {
      const { sonuc, cagri } = await git({ ...GECERLI, ...kotu })
      expect(sonuc, JSON.stringify(kotu)).toEqual({ ok: false, kod: 'dogrulama' })
      expect(cagri).toBe(0)
    }
    for (const kotu of [null, undefined, 'x', 5, []]) expect((await git(kotu)).cagri).toBe(0)
  })

  it('kalemler: 0 ve 51 satır, dizi olmayan, iskonto 0 değil, group_label 101 karakter ya da denetim karakteri, geçersiz tarih/adet/fiyat/KDV/not', async () => {
    const k = (ek: Record<string, unknown>) => ({ ...GECERLI, kalemler: [{ product_id: P1, qty: 1, ...ek }] })
    expect((await git({ ...GECERLI, kalemler: [] })).cagri).toBe(0)
    expect((await git({ ...GECERLI, kalemler: Array.from({ length: 51 }, () => ({ product_id: P1, qty: 1 })) })).cagri).toBe(0)
    expect((await git({ ...GECERLI, kalemler: 'x' })).cagri).toBe(0)
    expect((await git({ ...GECERLI, kalemler: [null] })).cagri).toBe(0)
    for (const kotu of [{ discount_rate: 5 }, { discount_rate: 0.01 }, { discount_rate: '0' }, { group_label: 'x'.repeat(101) }, { group_label: 'a\nb' }, { group_label: 'a\u0000b' }, { group_label: 'a\u007fb' }, { group_label: 'a\u0085b' }, { group_label: 5 },
      { teslim_tarihi: '2027-13-01' }, { teslim_tarihi: 'yarin' }, { qty: 0 }, { qty: 10000 }, { qty: 1.5 }, { unit_price: -1 }, { unit_price: 1.234 }, { tax_rate: 101 }, { note: 'x'.repeat(501) }, { product_id: 'abc' }]) {
      const { sonuc, cagri } = await git(k(kotu))
      expect(sonuc, JSON.stringify(kotu)).toEqual({ ok: false, kod: 'dogrulama' })
      expect(cagri).toBe(0)
    }
    expect((await git(k({ group_label: 'x'.repeat(100) }))).cagri).toBe(1)
    expect((await git({ ...GECERLI, kalemler: Array.from({ length: 50 }, () => ({ product_id: P1, qty: 1 })) })).cagri).toBe(1)
  })

  it('not ve group_label: NUL ve eşsiz vekil (yarım emoji) RPC\'ye GİTMEZ; tam emoji geçer', async () => {
    const k = (ek: Record<string, unknown>) => ({ ...GECERLI, kalemler: [{ product_id: P1, qty: 1, ...ek }] })
    for (const kotu of [{ note: 'a\u0000b' }, { note: 'a\ud800b' }, { note: 'a\udc00' }, { note: '\ud83d' }, { group_label: 'a\ud800b' }, { group_label: '\udc00' }]) {
      const { sonuc, cagri } = await git(k(kotu))
      expect(sonuc, JSON.stringify(kotu)).toEqual({ ok: false, kod: 'dogrulama' })
      expect(cagri).toBe(0)
    }
    expect((await git(k({ note: 'tam \ud83d\ude00 emoji' }))).cagri).toBe(1)
  })

  it('doğrulayıcı geçerli girdide yalnız bilinen alanları çıkarır (kalemde bilinmeyen anahtar düşer)', () => {
    const d = taslakGuncelleGirdisiniDogrula({ ...GECERLI, kalemler: [{ product_id: P1, qty: 1, line_total: 5, cost: 3 }] })
    expect(d?.p_kalemler).toEqual([{ product_id: P1, qty: 1 }])
  })
})

describe('taslakGuncelle: hata eşlemesi (yalnız sabit kod, ham ileti sızmaz)', () => {
  const kodlar: ReadonlyArray<readonly [string | null, string]> = [
    ['42501', 'yetkisiz'],
    ['22023', 'dogrulama'],
    ['22007', 'dogrulama'],
    ['P0002', 'bulunamadi'],
    ['55000', 'kilitli'],
    ['PT409', 'surum-eski'],
    ['PT422', 'iskonto'],
    [null, 'ag'],
    ['', 'ag'],
    ['57014', 'ag'],
    ['55P03', 'ag'],
    ['54000', 'ag'],
    ['P0001', 'kayit-yapilamadi'],
    ['XX000', 'kayit-yapilamadi'],
    ['23505', 'kayit-yapilamadi'],
  ]

  it.each(kodlar)('error.code %s → %s; sonuçta ileti yok', async (code, beklenen) => {
    const { c, rpc } = istemci(hata(code))
    const sonuc = await taslakGuncelle(c, GECERLI)
    expect(sonuc).toEqual({ ok: false, kod: beklenen })
    expect(JSON.stringify(sonuc)).not.toMatch(/ham ileti|select|venthub_quotes|tenant_id/)
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('kodsuz hata nesnesi (code alanı yok) ağ sayılır', async () => {
    const { c } = istemci({ data: null, error: { message: 'x' } })
    expect(await taslakGuncelle(c, GECERLI)).toEqual({ ok: false, kod: 'ag' })
  })

  it('PT409\'da yeniden DENEME YOK: tek çağrı, surum-eski', async () => {
    const { c, rpc } = istemci(hata('PT409'), TAMAM)
    expect(await taslakGuncelle(c, GECERLI)).toEqual({ ok: false, kod: 'surum-eski' })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('RPC fırlatırsa ag (ayrıntı yok), yeniden deneme yok', async () => {
    const { c, rpc } = istemci('firlat')
    expect(await taslakGuncelle(c, GECERLI)).toEqual({ ok: false, kod: 'ag' })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('başarılı yanıt ama surum yok/boş/metin değil/nesne değil → kayit-yapilamadi', async () => {
    for (const veri of [{ teklif_id: T }, { teklif_id: T, surum: '' }, { teklif_id: T, surum: 1735732800000 }, { teklif_id: T, surum: null }, null, 'x', [], undefined]) {
      const { c } = istemci({ data: veri, error: null })
      expect(await taslakGuncelle(c, GECERLI), JSON.stringify(veri)).toEqual({ ok: false, kod: 'kayit-yapilamadi' })
    }
  })
})

describe('taslakGuncelle: 40P01 (deadlock) tam bir yeniden deneme', () => {
  it('ilk 40P01, ikinci başarı: AYNI argümanlarla tam iki çağrı, sonuç başarı', async () => {
    const { c, rpc } = istemci(hata('40P01'), TAMAM)
    expect(await taslakGuncelle(c, GECERLI)).toEqual({ ok: true, id: T, surum: SURUM2 })
    expect(rpc).toHaveBeenCalledTimes(2)
    expect(rpc.mock.calls[1]).toEqual(rpc.mock.calls[0])
    expect(rpc.mock.calls[1]?.[1].p_beklenen_surum).toBe(SURUM)
  })

  it('ikinci deneme de 40P01 ise surum-eski (ag DEĞİL) ve üçüncü çağrı yok', async () => {
    const { c, rpc } = istemci(hata('40P01'), hata('40P01'), TAMAM)
    expect(await taslakGuncelle(c, GECERLI)).toEqual({ ok: false, kod: 'surum-eski' })
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('ikinci deneme PT409 ise surum-eski, üçüncü çağrı yok', async () => {
    const { c, rpc } = istemci(hata('40P01'), hata('PT409'), TAMAM)
    expect(await taslakGuncelle(c, GECERLI)).toEqual({ ok: false, kod: 'surum-eski' })
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('ikinci deneme başka hata verirse o hatanın kodu (ör. 55000 → kilitli, PT422 → iskonto)', async () => {
    for (const [kod, beklenen] of [['55000', 'kilitli'], ['PT422', 'iskonto'], ['42501', 'yetkisiz']] as const) {
      const { c, rpc } = istemci(hata('40P01'), hata(kod))
      expect(await taslakGuncelle(c, GECERLI)).toEqual({ ok: false, kod: beklenen })
      expect(rpc).toHaveBeenCalledTimes(2)
    }
  })

  it('ikinci deneme fırlatırsa ag; yeniden deneme tam bir kezdir', async () => {
    const { c, rpc } = istemci(hata('40P01'), 'firlat')
    expect(await taslakGuncelle(c, GECERLI)).toEqual({ ok: false, kod: 'ag' })
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('eşleme işlevi: 40P01 tek başına surum-eski (deneme tükendikten sonra)', () => {
    expect(taslakGuncelleHatasiniEsle({ code: '40P01' })).toBe('surum-eski')
    expect(taslakGuncelleHatasiniEsle(null)).toBe('ag')
  })
})

describe('taslakSurumuOku', () => {
  const VERI = { venthub_quotes: [{ updated_at: SURUM }] }

  it('PostgREST\'in verdiği mikrosaniyeli ISO metnini AYNEN döndürür; sorgu kiracı ve teklifle süzülür, yalnız updated_at seçilir', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await taslakSurumuOku(sahteIstemci(VERI, istekler), K, T)
    expect(sonuc).toEqual({ ok: true, surum: SURUM })
    expect(sonuc.ok && sonuc.surum === SURUM && sonuc.surum.length === SURUM.length).toBe(true)
    expect(istekler).toHaveLength(1)
    const sorgu = istekler[0]?.sorgu
    expect(istekler[0]?.yol).toBe('venthub_quotes')
    expect(sorgu?.searchParams.get('select')).toBe('updated_at')
    expect(sorgu?.searchParams.get('tenant_id')).toBe(`eq.${K}`)
    expect(sorgu?.searchParams.get('id')).toBe(`eq.${T}`)
  })

  it('başka kiracıdaki ya da olmayan teklif (RLS/süzgeç boş döner) → bulunamadi', async () => {
    expect(await taslakSurumuOku(sahteIstemci({ venthub_quotes: [] }), K, T)).toEqual({ ok: false, kod: 'bulunamadi' })
  })

  it('geçersiz kiracı → yetkisiz; geçersiz teklif kimliği → dogrulama; ikisinde de ağa çıkılmaz', async () => {
    const istekler: KayitliIstek[] = []
    const c = sahteIstemci(VERI, istekler)
    expect(await taslakSurumuOku(c, null, T)).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await taslakSurumuOku(c, 'x', T)).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await taslakSurumuOku(c, K, 'x')).toEqual({ ok: false, kod: 'dogrulama' })
    expect(await taslakSurumuOku(c, K, undefined)).toEqual({ ok: false, kod: 'dogrulama' })
    expect(istekler).toHaveLength(0)
  })

  it('okuma hatası sabit kod: 42501 → yetkisiz, başka → okunamadi, ağ → ag; ham ileti yok', async () => {
    const yetkisiz = await taslakSurumuOku(sahteIstemci({ venthub_quotes: { kod: '42501' } }), K, T)
    expect(yetkisiz).toEqual({ ok: false, kod: 'yetkisiz' })
    const baska = await taslakSurumuOku(sahteIstemci({ venthub_quotes: { kod: 'XX000', durum: 500 } }), K, T)
    expect(baska).toEqual({ ok: false, kod: 'okunamadi' })
    expect(JSON.stringify(baska)).not.toMatch(/XX000/)
    expect(await taslakSurumuOku(sahteIstemci(VERI, [], true), K, T)).toEqual({ ok: false, kod: 'ag' })
  })

  it('sürüm metni yoksa, boşsa ya da birden çok satır dönerse okunamadi (tahmin edilmez)', async () => {
    for (const satirlar of [[{ updated_at: null }], [{ updated_at: '' }], [{}], [{ updated_at: SURUM }, { updated_at: SURUM2 }]]) {
      expect(await taslakSurumuOku(sahteIstemci({ venthub_quotes: satirlar }), K, T), JSON.stringify(satirlar)).toEqual({ ok: false, kod: 'okunamadi' })
    }
  })
})
