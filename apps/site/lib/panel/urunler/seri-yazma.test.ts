import { describe, expect, it } from 'vitest'

import { type RpcYaniti, rpcIstemcisi } from './rpc-test-destek'
import { seriHatasiniEsle, seriyiEkle } from './seri-yazma'

/**
 * URN-409: "+ Yeni seri" yazma servisi (`katalog_seri_ekle`). Ağ yok, CANLI VERİTABANI YOK: gerçek Supabase istemcisi, `fetch` sahte PostgREST'e yönlenmiş (`rpc-test-destek.ts`);
 * her RPC çağrısı kaydedilir. Sınanan davranışlar: kiracı yalnız parametreden, beyaz liste, `islem` ekle/var, hata kodu eşlemesi ve sızıntı yok.
 */
const KIRACI = '11111111-1111-4111-8111-111111111111'
const DIGER_KIRACI = '99999999-9999-4999-8999-999999999999'
const TUR = '44444444-4444-4444-8444-444444444444'
const MARKA = '55555555-5555-4555-8555-555555555555'
const SERI = '66666666-6666-4666-8666-666666666666'
const DAMGA = '2026-12-29T10:00:00.123456+00:00'

const istemci = (yanit: RpcYaniti) => rpcIstemcisi(() => yanit)

const GIRDI = { ad_tr: 'Yeni Seri', kategori_id: TUR, marka_id: MARKA }
const donus = (islem: unknown, ek: Record<string, unknown> = {}): RpcYaniti => ({
  data: { id: SERI, kod: 'yeni-seri', ad_tr: 'Yeni Seri', kategori_id: TUR, durum: 'taslak', updated_at: DAMGA, islem, ...ek },
})
const hataYaniti = (code: string, message = 'katalog_seri_ekle: ham sql ayrintisi tenant=' + KIRACI): RpcYaniti => ({ error: { code, message } })

describe('katalog_seri_ekle çağrısı: kiracı yalnız parametreden, beyaz liste', () => {
  it('RPC argümanları tam bunlardır: oturum kiracısı, marka, tür (kategori), ad; açıklama, kapak, ad_en, seri_kodu, üst aile GİTMEZ', async () => {
    const k = istemci(donus('ekle'))
    const s = await seriyiEkle(k.supabase, KIRACI, GIRDI)
    expect(s).toEqual({ ok: true, islem: 'ekle', id: SERI, kod: 'yeni-seri', ad: 'Yeni Seri', kategoriId: TUR, durum: 'taslak', guncelleme: DAMGA, markaId: null, markaIslem: null })
    expect(k.cagrilar).toEqual([{ ad: 'katalog_seri_ekle', arg: { p_tenant_id: KIRACI, p_marka_id: MARKA, p_kategori_id: TUR, p_ad_tr: 'Yeni Seri' } }])
  })

  it('seri adı kırpılır; kiracı kimliği her zaman parametredir', async () => {
    const k = istemci(donus('ekle'))
    await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, ad_tr: '  Yeni Seri  ' })
    expect(k.cagrilar[0]?.arg.p_ad_tr).toBe('Yeni Seri')
    expect(k.cagrilar[0]?.arg.p_tenant_id).toBe(KIRACI)
  })

  it('kiracı belirteçte yoksa (null) hiçbir RPC çağrılmaz: yetkisiz', async () => {
    const k = istemci(donus('ekle'))
    expect(await seriyiEkle(k.supabase, null, GIRDI)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(k.cagrilar).toHaveLength(0)
  })

  for (const alan of ['tenant_id', 'p_tenant_id', 'kiraci_id', 'ad_en', 'seri_kodu', 'ust_aile_id', 'aciklama', 'aciklama_en', 'kapak', 'kapak_gorsel_yol', 'durum', 'kaynak', 'slug_tr', 'kod', 'id']) {
    it(`gövdede ${alan} KABUL EDİLMEZ: RPC çağrılmaz, kod hatası döner (kiracı istemciden gelmez)`, async () => {
      const k = istemci(donus('ekle'))
      const deger = alan === 'p_tenant_id' || alan === 'tenant_id' || alan === 'kiraci_id' ? DIGER_KIRACI : 'x'
      expect(await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, [alan]: deger })).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
      expect(k.cagrilar).toHaveLength(0)
    })
  }
})

describe('girdi doğrulama: alan adları istemcinin kendi dilinde (seri_ad, tur, marka)', () => {
  it('eksik alanlar tek turda zorunlu; RPC çağrılmaz', async () => {
    const k = istemci(donus('ekle'))
    expect(await seriyiEkle(k.supabase, KIRACI, {})).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { seri_ad: 'zorunlu', tur: 'zorunlu', marka: 'zorunlu' } } })
    expect(await seriyiEkle(k.supabase, KIRACI, { ad_tr: '   ', kategori_id: TUR, marka_id: MARKA })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { seri_ad: 'zorunlu' } } })
    expect(k.cagrilar).toHaveLength(0)
  })

  it('kimlik biçimi bozuk ya da ad 200 karakteri aşıyorsa gecersiz; NUL karakteri reddedilir; 200 tam sınırda geçer', async () => {
    const k = istemci(donus('ekle'))
    expect(await seriyiEkle(k.supabase, KIRACI, { ad_tr: 'x', kategori_id: 'tur-degil', marka_id: 'marka-degil' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { tur: 'gecersiz', marka: 'gecersiz' } } })
    expect(await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, ad_tr: 'a'.repeat(201) })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { seri_ad: 'gecersiz' } } })
    expect(await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, ad_tr: `ab${String.fromCharCode(0)}c` })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { seri_ad: 'gecersiz' } } })
    expect(k.cagrilar).toHaveLength(0)
    expect(await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, ad_tr: 'a'.repeat(200) })).toMatchObject({ ok: true })
  })

  it('gövde nesne değilse kod hatası', async () => {
    const k = istemci(donus('ekle'))
    for (const ham of [null, undefined, 'x', 5, [GIRDI]]) expect(await seriyiEkle(k.supabase, KIRACI, ham), String(ham)).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(k.cagrilar).toHaveLength(0)
  })
})

describe('yeni marka ve seri açıklaması (URN-409 eki, Katalog 20261229170000)', () => {
  it('zorunlu dört argüman (p_tenant_id, p_kategori_id, p_ad_tr, p_marka_id) HER çağrıda gider: seçili marka, yeni marka; marka yoksa RPC hiç çağrılmaz (PGRST202 koruması)', async () => {
    const k = istemci(donus('ekle'))
    await seriyiEkle(k.supabase, KIRACI, GIRDI)
    await seriyiEkle(k.supabase, KIRACI, { ad_tr: 'Yeni Seri', kategori_id: TUR, marka_ad: 'Yeni Marka' })
    const yok = await seriyiEkle(k.supabase, KIRACI, { ad_tr: 'Yeni Seri', kategori_id: TUR })
    expect(yok).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { marka: 'zorunlu' } } })
    expect(k.cagrilar).toHaveLength(2)
    for (const c of k.cagrilar) for (const a of ['p_tenant_id', 'p_kategori_id', 'p_ad_tr', 'p_marka_id']) expect(Object.hasOwn(c.arg, a), a).toBe(true)
    expect(k.cagrilar[0]?.arg.p_marka_id).toBe(MARKA)
    expect(k.cagrilar[1]?.arg.p_marka_id).toBeNull()
  })

  it('yeni marka: p_marka_ad gider, p_marka_id AÇIKÇA null gider (işlevde varsayılan yok; null "verilmedi" sayılır, 22023 yalnız ikisi doluysa)', async () => {
    const k = istemci(donus('ekle', { marka_id: MARKA, marka_islem: 'ekle' }))
    const s = await seriyiEkle(k.supabase, KIRACI, { ad_tr: 'Yeni Seri', kategori_id: TUR, marka_id: null, marka_ad: '  Yeni   Marka ' })
    expect(k.cagrilar).toHaveLength(1)
    const arg = k.cagrilar[0]?.arg ?? {}
    expect(arg).toEqual({ p_tenant_id: KIRACI, p_kategori_id: TUR, p_ad_tr: 'Yeni Seri', p_marka_id: null, p_marka_ad: 'Yeni   Marka' })
    expect(Object.hasOwn(arg, 'p_marka_id')).toBe(true)
    expect(s).toMatchObject({ ok: true, islem: 'ekle', markaId: MARKA, markaIslem: 'ekle' })
  })

  it('marka_id ile marka_ad birlikte gelirse RPC çağrılmaz: marka gecersiz', async () => {
    const k = istemci(donus('ekle'))
    expect(await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, marka_ad: 'Başka' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { marka: 'gecersiz' } } })
    expect(k.cagrilar).toHaveLength(0)
  })

  it('marka_id da marka_ad da yoksa (boş ya da null) marka zorunlu; RPC çağrılmaz', async () => {
    const k = istemci(donus('ekle'))
    for (const g of [{ ad_tr: 'x', kategori_id: TUR }, { ad_tr: 'x', kategori_id: TUR, marka_id: null, marka_ad: null }, { ad_tr: 'x', kategori_id: TUR, marka_id: '', marka_ad: '   ' }]) {
      expect(await seriyiEkle(k.supabase, KIRACI, g)).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { marka: 'zorunlu' } } })
    }
    expect(k.cagrilar).toHaveLength(0)
  })

  it('marka adı 120 karakterde geçer, 121 ve NUL gecersiz (marka_ad alanı)', async () => {
    const k = istemci(donus('ekle'))
    expect((await seriyiEkle(k.supabase, KIRACI, { ad_tr: 'x', kategori_id: TUR, marka_ad: 'm'.repeat(120) })).ok).toBe(true)
    for (const kotu of ['m'.repeat(121), `a${String.fromCharCode(0)}b`]) {
      expect(await seriyiEkle(k.supabase, KIRACI, { ad_tr: 'x', kategori_id: TUR, marka_ad: kotu })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { marka_ad: 'gecersiz' } } })
    }
  })

  it('seri açıklaması p_aciklama_tr olarak gider (kırpılır); boşsa hiç gitmez; 4000 geçer, 4001 gecersiz (seri_aciklama)', async () => {
    const k = istemci(donus('ekle'))
    await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, aciklama_tr: '  Sessiz seri.  ' })
    expect(k.cagrilar[0]?.arg).toEqual({ p_tenant_id: KIRACI, p_marka_id: MARKA, p_kategori_id: TUR, p_ad_tr: 'Yeni Seri', p_aciklama_tr: 'Sessiz seri.' })
    await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, aciklama_tr: '   ' })
    expect(Object.hasOwn(k.cagrilar[1]?.arg ?? {}, 'p_aciklama_tr')).toBe(false)
    expect((await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, aciklama_tr: 'a'.repeat(4000) })).ok).toBe(true)
    expect(await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, aciklama_tr: 'a'.repeat(4001) })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { seri_aciklama: 'gecersiz' } } })
  })

  it('kapak ve İngilizce açıklama RPC\'ye ULAŞMAZ (kapak şimdilik kapalı): bilinmeyen alan kod hatası', async () => {
    const k = istemci(donus('ekle'))
    for (const alan of ['kapak_gorsel_yol', 'aciklama_en', 'p_kapak_gorsel_yol']) {
      expect(await seriyiEkle(k.supabase, KIRACI, { ...GIRDI, [alan]: 'https://medya.venthub.com.tr/x.jpg' })).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    }
    expect(k.cagrilar).toHaveLength(0)
  })

  it('marka_islem: secili, var, ekle okunur; yoksa (eski işlev) null; tanınmayan değer null (başarı yine geçerli)', async () => {
    for (const islem of ['secili', 'var', 'ekle']) {
      const s = await seriyiEkle(istemci(donus('ekle', { marka_id: MARKA, marka_islem: islem })).supabase, KIRACI, GIRDI)
      expect(s, islem).toMatchObject({ ok: true, markaIslem: islem, markaId: MARKA })
    }
    expect(await seriyiEkle(istemci(donus('ekle')).supabase, KIRACI, GIRDI)).toMatchObject({ ok: true, markaIslem: null, markaId: null })
    expect(await seriyiEkle(istemci(donus('ekle', { marka_islem: 'garip' })).supabase, KIRACI, GIRDI)).toMatchObject({ ok: true, markaIslem: null })
  })
})

describe('islem: ekle ve var (Katalog davranışı 1)', () => {
  it('var: mevcut serinin kimliği, kodu, kategorisi ve durumu döner; çağıran "zaten var" görür', async () => {
    const k = istemci(donus('var', { durum: 'yayinda', kod: 'eski-kod' }))
    expect(await seriyiEkle(k.supabase, KIRACI, GIRDI)).toEqual({ ok: true, islem: 'var', id: SERI, kod: 'eski-kod', ad: 'Yeni Seri', kategoriId: TUR, durum: 'yayinda', guncelleme: DAMGA, markaId: null, markaIslem: null })
  })

  it('bilinmeyen islem, eksik kimlik ya da eksik damga: şekil bozuk = ag (başarı uydurulmaz)', async () => {
    const bozuklar: RpcYaniti[] = [donus('guncelle'), donus(undefined), donus('ekle', { id: '' }), donus('ekle', { id: 5 }), donus('ekle', { updated_at: '' }), donus('ekle', { kategori_id: null }), { data: null }, { data: 'x' }]
    for (const bozuk of bozuklar) {
      const k = istemci(bozuk)
      expect(await seriyiEkle(k.supabase, KIRACI, GIRDI), JSON.stringify(bozuk)).toEqual({ ok: false, hata: { kod: 'ag' } })
    }
  })
})

describe('hata kodu → sabit kod + alan adı eşlemesi; ham metin sızmaz', () => {
  it('22023 geçersiz değer → seri_ad gecersiz', () => expect(seriHatasiniEsle('22023')).toEqual({ kod: 'dogrulama', alanlar: { seri_ad: 'gecersiz' } }))
  it('22004 zorunlu boş → genel doğrulama (hangi alan olduğu bilinmiyor)', () => expect(seriHatasiniEsle('22004')).toEqual({ kod: 'dogrulama', alanlar: {} }))
  it('P0002 marka/tür yok ya da başka kiracı → marka ve tür gecersiz', () => expect(seriHatasiniEsle('P0002')).toEqual({ kod: 'dogrulama', alanlar: { tur: 'gecersiz', marka: 'gecersiz' } }))
  it('23505 kod/adres çakışması ya da arşivdeki aynı ad → seri_ad var', () => expect(seriHatasiniEsle('23505')).toEqual({ kod: 'dogrulama', alanlar: { seri_ad: 'var' } }))
  it('23514 yaprak olmayan kategori → tür gecersiz', () => expect(seriHatasiniEsle('23514')).toEqual({ kod: 'dogrulama', alanlar: { tur: 'gecersiz' } }))

  it('42501 yetkisiz; boş kod (ağ kopması), 57014, 55P03, 54000 ag; bilinmeyen kod kayit-yapilamadi', () => {
    expect(seriHatasiniEsle('42501')).toEqual({ kod: 'yetkisiz' })
    for (const kod of ['', '57014', '55P03', '54000']) expect(seriHatasiniEsle(kod), kod).toEqual({ kod: 'ag' })
    for (const kod of ['XX000', '23503', 'PGRST202']) expect(seriHatasiniEsle(kod), kod).toEqual({ kod: 'kayit-yapilamadi' })
    expect(seriHatasiniEsle(undefined)).toEqual({ kod: 'ag' })
  })

  it('RPC hatası uçtan uca: sonuçta ham mesaj, SQL ve kiracı kimliği YOK', async () => {
    const beklenen: Record<string, string> = { '22023': 'dogrulama', '22004': 'dogrulama', P0002: 'dogrulama', '23505': 'dogrulama', '23514': 'dogrulama', '42501': 'yetkisiz', XX000: 'kayit-yapilamadi' }
    for (const [kod, hataKodu] of Object.entries(beklenen)) {
      const k = istemci(hataYaniti(kod))
      const s = await seriyiEkle(k.supabase, KIRACI, GIRDI)
      expect(s, kod).toMatchObject({ ok: false, hata: { kod: hataKodu } })
      const metin = JSON.stringify(s)
      expect(metin, kod).not.toContain(KIRACI)
      expect(metin, kod).not.toContain('ayrintisi')
      expect(metin, kod).not.toContain('katalog_seri_ekle')
    }
  })

  it('ağ kopması (fetch fırlatır): ag döner, fırlatmaz; sızıntı yok', async () => {
    const k = istemci({ ag: true })
    const s = await seriyiEkle(k.supabase, KIRACI, GIRDI)
    expect(s).toEqual({ ok: false, hata: { kod: 'ag' } })
  })
})
