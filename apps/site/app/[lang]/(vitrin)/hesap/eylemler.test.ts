// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bosAdresAlanlari, bosFaturaProfiliAlanlari } from '@/lib/hesap/form-dogrulama'
import { TUR_AD_KISITI } from '@/lib/hesap/ortak'
import { basari, bul, dbHatasi, kisitYaniti, sahteVeritabani, sirali } from '@/lib/hesap/test-destek'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import * as eylemler from './eylemler'

/**
 * Hesabım sunucu eylemleri (STS-27): ince kabuk. Kimlik OTURUMDAN gelir (sunucu istemcisi çerezden kurulur), girdi `unknown` gibi
 * doğrulanır (form-islemleri.test.ts), her çağrı kendi istemcisini kurar (modül düzeyinde istemci yok, kural 2). Bu dosya yalnız
 * bağı sınar: doğru işleve gider, oturum kullanıcısıyla yazar, doğrulama geçmezse ağa çıkmaz, 'use server' kuralına uyar.
 */

vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: vi.fn() }))
// Ölçüm kapısı `Host` başlığına bakar; istek kapsamı yok, başlık sahtedir.
const hostBasligi = vi.hoisted(() => ({ deger: 'localhost:3000' as string | null }))
vi.mock('next/headers', () => ({ headers: async () => ({ get: (ad: string) => (ad === 'host' ? hostBasligi.deger : null) }) }))

const BU_DIZIN = path.dirname(fileURLToPath(import.meta.url))
const istemciFabrikasi = vi.mocked(supabaseSunucuIstemcisi)

// Kimlikler UUID biçiminde olmalı (güvenlik incelemesi #2970 c: sunucu eylemi KIMLIK'i `z.string().uuid()` ile doğrular).
const ADRES_ID = '3f2b8c1e-5d4a-4b6f-9a1c-7e8d9f0a1b2c'
const ADRES_ID_2 = '7a1d2c3e-8f90-4a1b-b2c3-d4e5f6071829'
const PROFIL_ID = 'c9d8e7f6-a5b4-4c3d-8e2f-1a0b9c8d7e6f'
const SIPARIS_ID = '11111111-2222-4333-8444-555555555555'
const KALEM_ID = '66666666-7777-4888-8999-aaaaaaaaaaaa'

const adres = { ...bosAdresAlanlari(), full_name: 'Ayşe Kaya', phone: '05320000000', address_line: 'Gül Sk. 1', city: 'İstanbul', district: 'Kadıköy' }
const profil = { ...bosFaturaProfiliAlanlari(), first_name: 'Ayşe', last_name: 'Kaya', tax_number: '11111111111' }

beforeEach(() => {
  istemciFabrikasi.mockReset()
})

describe("'use server' kuralları", () => {
  it('dosya use server ile başlar ve yalnız async işlev dışa açar', () => {
    const kaynak = readFileSync(path.join(BU_DIZIN, 'eylemler.ts'), 'utf8').replace(/^﻿/, '')
    expect(/^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*'use server'/.test(kaynak)).toBe(true)
    const adlar = Object.keys(eylemler)
    expect(adlar.sort()).toEqual(
      [
        'adresKaydetEylemi',
        'adresSilEylemi',
        'adresVarsayilanYapEylemi',
        'faturaProfiliKaydetEylemi',
        'faturaProfiliSilEylemi',
        'faturaProfiliVarsayilanYapEylemi',
        'iadeTalebiEylemi',
        'izinGeriAlEylemi',
        'izinVerEylemi',
      ].sort(),
    )
    for (const ad of adlar) expect(Reflect.get(eylemler, ad).constructor.name, ad).toBe('AsyncFunction')
  })

  it('modül düzeyinde istemci yok: istemci fabrikası içe alma anında çağrılmadı', () => {
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })
})

describe('ölçüm ortamı açıkken (ALT-392): yazım yolu KAPALI', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    hostBasligi.deger = 'localhost:3000'
  })

  const cagrilar: ReadonlyArray<readonly [string, () => Promise<unknown>]> = [
    ['adresKaydetEylemi', () => eylemler.adresKaydetEylemi({ alanlar: adres })],
    ['adresSilEylemi', () => eylemler.adresSilEylemi(ADRES_ID)],
    ['adresVarsayilanYapEylemi', () => eylemler.adresVarsayilanYapEylemi('shipping', ADRES_ID)],
    ['faturaProfiliKaydetEylemi', () => eylemler.faturaProfiliKaydetEylemi({ alanlar: profil })],
    ['faturaProfiliSilEylemi', () => eylemler.faturaProfiliSilEylemi(PROFIL_ID)],
    ['faturaProfiliVarsayilanYapEylemi', () => eylemler.faturaProfiliVarsayilanYapEylemi(PROFIL_ID)],
    ['iadeTalebiEylemi', () => eylemler.iadeTalebiEylemi({ order_id: SIPARIS_ID, kalem_id: KALEM_ID, miktar: 1, reason: 'hasarli' })],
    ['izinVerEylemi', () => eylemler.izinVerEylemi({ tur: 'sepet_hatirlatma', dil: 'tr' })],
    ['izinGeriAlEylemi', () => eylemler.izinGeriAlEylemi({ tur: 'sepet_hatirlatma' })],
  ]

  it.each(cagrilar)('%s: genel hata döner ve gerçek istemci HİÇ kurulmaz', async (_ad, calistir) => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('VENTHUB_OLCUM_HESAP', 'dolu')
    const db = sahteVeritabani({ yanit: () => basari([{ id: ADRES_ID }]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await calistir()).toEqual({ tur: 'hata', kod: 'veri_hatasi', sozlukAnahtari: 'hesap.hata.genel' })
    expect(istemciFabrikasi).not.toHaveBeenCalled()
    expect(db.cagrilar).toEqual([])
  })

  it('ortam değişkeni kapalıyken ya da host yerel değilken eylem normal çalışır', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    const db = sahteVeritabani({ yanit: sirali(basari([{ id: ADRES_ID }])) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.adresSilEylemi(ADRES_ID)).toEqual({ tur: 'tamam' })
    vi.stubEnv('VENTHUB_OLCUM_HESAP', 'dolu')
    hostBasligi.deger = 'yeni.venthub.com.tr'
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: sirali(basari([{ id: ADRES_ID }])) }).istemci)
    expect(await eylemler.adresSilEylemi(ADRES_ID)).toEqual({ tur: 'tamam' })
  })
})

describe('adres eylemleri', () => {
  it('kaydet: doğrulama geçmezse ağa çıkılmaz (alan hatası), geçerse oturum kullanıcısıyla yazar', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: ADRES_ID })) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.adresKaydetEylemi({ alanlar: bosAdresAlanlari() })).toMatchObject({ tur: 'alan_hatasi' })
    expect(db.cagrilar).toEqual([])
    expect(await eylemler.adresKaydetEylemi({ alanlar: adres })).toEqual({ tur: 'tamam' })
    expect(Reflect.get(bul(db.cagrilar, 'user_addresses', 'insert')?.yuk as object, 'user_id')).toBe('u-1')
  })

  it('kaydet: istemci kimliği yük içinde verse de yok sayılır (katı şema reddeder)', async () => {
    const db = sahteVeritabani()
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const sonuc = await eylemler.adresKaydetEylemi({ alanlar: { ...adres, user_id: 'baskasi' } } as never)
    expect(sonuc).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    expect(db.cagrilar).toEqual([])
  })

  it('sil ve varsayılan yap doğru servise gider', async () => {
    const sil = sahteVeritabani({ yanit: sirali(basari([{ id: ADRES_ID }])) })
    istemciFabrikasi.mockResolvedValueOnce(sil.istemci)
    expect(await eylemler.adresSilEylemi(ADRES_ID)).toEqual({ tur: 'tamam' })
    expect(bul(sil.cagrilar, 'user_addresses', 'delete')).toBeDefined()

    const varsayilan = sahteVeritabani({ yanit: sirali(basari({ id: ADRES_ID }), basari([]), basari({ id: ADRES_ID })) })
    istemciFabrikasi.mockResolvedValueOnce(varsayilan.istemci)
    expect(await eylemler.adresVarsayilanYapEylemi('shipping', ADRES_ID)).toEqual({ tur: 'tamam' })
    expect(varsayilan.cagrilar.filter((k) => k.islem === 'update')).toHaveLength(2)
  })

  it('oturum yoksa oturum_yok döner (sunucu, istemciye değil oturuma bakar)', async () => {
    const db = sahteVeritabani({ kullanici: null })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.adresKaydetEylemi({ alanlar: adres })).toMatchObject({ tur: 'hata', kod: 'oturum_yok' })
    expect(db.cagrilar).toEqual([])
  })

  it('her çağrı kendi istemcisini kurar', async () => {
    const db = sahteVeritabani({ yanit: () => basari([{ id: ADRES_ID }]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await eylemler.adresSilEylemi(ADRES_ID)
    await eylemler.adresSilEylemi(ADRES_ID_2)
    expect(istemciFabrikasi).toHaveBeenCalledTimes(2)
  })

  it('istemci kurulamazsa (ortam eksik) eylem REDDEDİLİR; arayüz bunu ağ metnine çevirir (ham hata sonuca girmez)', async () => {
    istemciFabrikasi.mockRejectedValue(new Error('NEXT_PUBLIC_SUPABASE_URL eksik'))
    await expect(eylemler.adresSilEylemi(ADRES_ID)).rejects.toThrow()
  })
})

describe('fatura profili eylemleri', () => {
  it('kaydet: soyad boşsa (ad soyad tek kelime) ağa çıkılmaz; geçerse oturum kullanıcısıyla yazar', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: PROFIL_ID }), basari({ id: PROFIL_ID }), basari([]), basari({ id: PROFIL_ID, is_default: true })) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.faturaProfiliKaydetEylemi({ alanlar: { ...profil, last_name: '' } })).toEqual({
      tur: 'alan_hatasi',
      alanlar: { last_name: 'hs.k-adr-zorunlu' },
    })
    expect(db.cagrilar).toEqual([])
    expect(await eylemler.faturaProfiliKaydetEylemi({ alanlar: profil })).toEqual({ tur: 'tamam' })
    expect(Reflect.get(bul(db.cagrilar, 'user_invoice_profiles', 'insert')?.yuk as object, 'user_id')).toBe('u-1')
  })

  it('DB CHECK ihlali: tür-ad kısıt adı (23514) tür-ad alan hatası olarak döner, veri_hatasi değil', async () => {
    const db = sahteVeritabani({ yanit: () => kisitYaniti(TUR_AD_KISITI) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.faturaProfiliKaydetEylemi({ alanlar: profil })).toEqual({
      tur: 'alan_hatasi',
      alanlar: { first_name: 'hesap.fatura.hata.tur_ad', last_name: 'hesap.fatura.hata.tur_ad' },
    })
  })

  it('kısıt adı olmayan 23514 alana bağlanmaz: genel gecersiz_girdi (sonuca ham ileti girmez)', async () => {
    const db = sahteVeritabani({ yanit: () => dbHatasi('23514') })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const sonuc = await eylemler.faturaProfiliKaydetEylemi({ alanlar: profil })
    expect(sonuc).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })

  it('sil ve varsayılan yap doğru servise gider', async () => {
    const sil = sahteVeritabani({ yanit: sirali(basari([{ id: PROFIL_ID }])) })
    istemciFabrikasi.mockResolvedValueOnce(sil.istemci)
    expect(await eylemler.faturaProfiliSilEylemi(PROFIL_ID)).toEqual({ tur: 'tamam' })
    expect(bul(sil.cagrilar, 'user_invoice_profiles', 'delete')).toBeDefined()

    const varsayilan = sahteVeritabani({ yanit: sirali(basari({ id: PROFIL_ID }), basari([]), basari({ id: PROFIL_ID })) })
    istemciFabrikasi.mockResolvedValueOnce(varsayilan.istemci)
    expect(await eylemler.faturaProfiliVarsayilanYapEylemi(PROFIL_ID)).toEqual({ tur: 'tamam' })
    expect(varsayilan.cagrilar.filter((k) => k.islem === 'update')).toHaveLength(2)
  })
})

describe('iade talebi eylemi (ALT-409)', () => {
  const IADE_SATIRI = { id: 'aaaaaaaa-bbbb-4ccc-8ddd-0123456789ab', order_id: SIPARIS_ID, reason: 'hasarli', description: 'Ürün: Fan × 2', status: 'requested', created_at: '2026-12-24T09:00:00Z' }
  const GIRDI = { order_id: SIPARIS_ID, kalem_id: KALEM_ID, miktar: 2, reason: 'hasarli' }

  it('durum, tutar, yönetici notu, kullanıcı, tenant ya da ürün adı yollanırsa katı şema reddeder ve ağa çıkılmaz', async () => {
    const db = sahteVeritabani()
    istemciFabrikasi.mockResolvedValue(db.istemci)
    for (const ek of [{ status: 'refunded' }, { refund_amount: 5 }, { admin_notes: 'x' }, { user_id: 'baskasi' }, { tenant_id: 't' }, { urun_adi: 'Sahte' }]) {
      expect(await eylemler.iadeTalebiEylemi({ ...GIRDI, ...ek }), JSON.stringify(ek)).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    }
    for (const kotu of [{ ...GIRDI, miktar: 0 }, { ...GIRDI, miktar: 1.5 }, { ...GIRDI, miktar: '2' }, { ...GIRDI, reason: 'Hasarlı geldi' }, { ...GIRDI, order_id: 'o-1' }, null]) {
      expect(await eylemler.iadeTalebiEylemi(kotu), JSON.stringify(kotu)).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    }
    expect(db.cagrilar).toEqual([])
  })

  it('geçerli girdi: yük yalnız user_id, order_id, reason, description, order_item_id, quantity; durum yazılmaz; sonuç kimlik ve gösterim numarası', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: SIPARIS_ID }), basari({ id: KALEM_ID, order_id: SIPARIS_ID, product_name: 'Fan', quantity: 3 }), basari([]), basari(IADE_SATIRI)) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.iadeTalebiEylemi({ ...GIRDI, description: 'Kanat kırık' })).toEqual({ tur: 'tamam', id: IADE_SATIRI.id, no: 'TL20266789AB' })
    const yuk = bul(db.cagrilar, 'venthub_returns', 'insert')?.yuk as Record<string, unknown>
    expect(Object.keys(yuk).sort()).toEqual(['description', 'order_id', 'order_item_id', 'quantity', 'reason', 'user_id'])
    expect(yuk.order_item_id).toBe(KALEM_ID)
    expect(yuk.quantity).toBe(2)
    expect(yuk).not.toHaveProperty('status')
    expect(yuk.description).toBe('Ürün: Fan × 2\n\nKanat kırık')
  })

  it('aynı sipariş ve ürün için açık talep varsa ayrı sonuç döner ve INSERT yapılmaz', async () => {
    const mevcut = { ...IADE_SATIRI, id: 'bbbbbbbb-0000-4000-8000-000000abcdef', description: 'Ürün: Fan × 1', status: 'approved' }
    const db = sahteVeritabani({ yanit: sirali(basari({ id: SIPARIS_ID }), basari({ id: KALEM_ID, order_id: SIPARIS_ID, product_name: 'Fan', quantity: 3 }), basari([mevcut])) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.iadeTalebiEylemi(GIRDI)).toEqual({ tur: 'acik_talep_var', no: 'TL2026ABCDEF' })
    expect(bul(db.cagrilar, 'venthub_returns', 'insert')).toBeUndefined()
  })

  it('oturum yok → oturum_yok ve tabloya dokunulmaz', async () => {
    const db = sahteVeritabani({ kullanici: null })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.iadeTalebiEylemi(GIRDI)).toMatchObject({ tur: 'hata', kod: 'oturum_yok' })
    expect(db.cagrilar).toEqual([])
  })
})

describe('iletişim izni eylemleri (ALT-399)', () => {
  const satir = (verildi: boolean) => [{ tur: 'sepet_hatirlatma', verildi, zaman: '2026-12-24T07:00:00Z', metin_surumu: 'x', kaynak: 'hesap' }]

  it('ver: RPC argümanlarında kullanıcı kimliği ve zaman YOK; kaynak sabit hesap; sürüm ve özet SUNUCUDA sözlükten hesaplanır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(satir(true))) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.izinVerEylemi({ tur: 'sepet_hatirlatma', dil: 'en' })).toEqual({ tur: 'tamam' })
    const rpc = bul(db.cagrilar, 'riza_ver', 'rpc')
    expect(Object.keys(rpc?.yuk as object).sort()).toEqual(['p_kaynak', 'p_metin_hash', 'p_metin_surumu', 'p_tur'])
    expect(rpc?.yuk).toMatchObject({ p_tur: 'sepet_hatirlatma', p_kaynak: 'hesap', p_metin_surumu: 'sepet-hatirlatma-taslak-1.en' })
    expect(Reflect.get(rpc?.yuk as object, 'p_metin_hash')).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(rpc?.yuk)).not.toContain('u-1')
  })

  it('ver: istemci sürüm, özet, kaynak, kimlik ya da zaman yollarsa katı şema reddeder ve ağa çıkılmaz; tanınmayan tür ve dil de', async () => {
    const db = sahteVeritabani()
    istemciFabrikasi.mockResolvedValue(db.istemci)
    for (const girdi of [
      { tur: 'sepet_hatirlatma', dil: 'tr', metinOzeti: 'a'.repeat(64) },
      { tur: 'sepet_hatirlatma', dil: 'tr', kullanici_id: 'baskasi' },
      { tur: 'sepet_hatirlatma', dil: 'tr', kaynak: 'odeme' },
      { tur: 'sepet_hatirlatma', dil: 'tr', zaman: '2020-01-01' },
      { tur: 'odeme_rizasi', dil: 'tr' }, // ödeme adımı ayrı tür DEĞİL: kapalı tür listesinde yok
      { tur: 'sepet_hatirlatma', dil: 'de' },
      { tur: 'sepet_hatirlatma' },
      null,
    ]) {
      expect(await eylemler.izinVerEylemi(girdi as never), JSON.stringify(girdi)).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    }
    expect(db.cagrilar).toEqual([])
  })

  it('geri al: yalnız tür gider; fazladan alan reddedilir; oturum yoksa oturum_yok ve RPC çağrılmaz', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(satir(false))) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.izinGeriAlEylemi({ tur: 'sepet_hatirlatma' })).toEqual({ tur: 'tamam' })
    expect(bul(db.cagrilar, 'riza_geri_al', 'rpc')?.yuk).toEqual({ p_tur: 'sepet_hatirlatma' })
    expect(await eylemler.izinGeriAlEylemi({ tur: 'sepet_hatirlatma', kullanici_id: 'x' } as never)).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    const oturumsuz = sahteVeritabani({ kullanici: null })
    istemciFabrikasi.mockResolvedValue(oturumsuz.istemci)
    expect(await eylemler.izinGeriAlEylemi({ tur: 'sepet_hatirlatma' })).toMatchObject({ tur: 'hata', kod: 'oturum_yok' })
    expect(await eylemler.izinVerEylemi({ tur: 'sepet_hatirlatma', dil: 'tr' })).toMatchObject({ tur: 'hata', kod: 'oturum_yok' })
    expect(oturumsuz.cagrilar).toEqual([])
  })
})
