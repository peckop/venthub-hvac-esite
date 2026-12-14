// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bosAdresAlanlari, bosFaturaProfiliAlanlari } from '@/lib/hesap/form-dogrulama'
import { basari, bul, dbHatasi, sahteVeritabani, sirali } from '@/lib/hesap/test-destek'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import * as eylemler from './eylemler'

/**
 * Hesabım sunucu eylemleri (STS-27): ince kabuk. Kimlik OTURUMDAN gelir (sunucu istemcisi çerezden kurulur), girdi `unknown` gibi
 * doğrulanır (form-islemleri.test.ts), her çağrı kendi istemcisini kurar (modül düzeyinde istemci yok, kural 2). Bu dosya yalnız
 * bağı sınar: doğru işleve gider, oturum kullanıcısıyla yazar, doğrulama geçmezse ağa çıkmaz, 'use server' kuralına uyar.
 */

vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: vi.fn() }))

const BU_DIZIN = path.dirname(fileURLToPath(import.meta.url))
const istemciFabrikasi = vi.mocked(supabaseSunucuIstemcisi)

const adres = { ...bosAdresAlanlari(), address_line: 'Gül Sk. 1', city: 'İstanbul', district: 'Kadıköy' }
const profil = { ...bosFaturaProfiliAlanlari(), first_name: 'Ayşe', last_name: 'Kaya', tax_number: '11111111111', city: 'İstanbul', district: 'Kadıköy', address_line: 'Gül Sk. 1' }

beforeEach(() => {
  istemciFabrikasi.mockReset()
})

describe("'use server' kuralları", () => {
  it('dosya use server ile başlar ve yalnız async işlev dışa açar', () => {
    const kaynak = readFileSync(path.join(BU_DIZIN, 'eylemler.ts'), 'utf8').replace(/^﻿/, '')
    expect(/^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*'use server'/.test(kaynak)).toBe(true)
    const adlar = Object.keys(eylemler)
    expect(adlar.sort()).toEqual(
      ['adresKaydetEylemi', 'adresSilEylemi', 'adresVarsayilanYapEylemi', 'faturaProfiliKaydetEylemi', 'faturaProfiliSilEylemi', 'faturaProfiliVarsayilanYapEylemi'].sort(),
    )
    for (const ad of adlar) expect(Reflect.get(eylemler, ad).constructor.name, ad).toBe('AsyncFunction')
  })

  it('modül düzeyinde istemci yok: istemci fabrikası içe alma anında çağrılmadı', () => {
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })
})

describe('adres eylemleri', () => {
  it('kaydet: doğrulama geçmezse ağa çıkılmaz (alan hatası), geçerse oturum kullanıcısıyla yazar', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'a-1' })) })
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
    const sil = sahteVeritabani({ yanit: sirali(basari([{ id: 'a-1' }])) })
    istemciFabrikasi.mockResolvedValueOnce(sil.istemci)
    expect(await eylemler.adresSilEylemi('a-1')).toEqual({ tur: 'tamam' })
    expect(bul(sil.cagrilar, 'user_addresses', 'delete')).toBeDefined()

    const varsayilan = sahteVeritabani({ yanit: sirali(basari({ id: 'a-1' }), basari([]), basari({ id: 'a-1' })) })
    istemciFabrikasi.mockResolvedValueOnce(varsayilan.istemci)
    expect(await eylemler.adresVarsayilanYapEylemi('shipping', 'a-1')).toEqual({ tur: 'tamam' })
    expect(varsayilan.cagrilar.filter((k) => k.islem === 'update')).toHaveLength(2)
  })

  it('oturum yoksa oturum_yok döner (sunucu, istemciye değil oturuma bakar)', async () => {
    const db = sahteVeritabani({ kullanici: null })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.adresKaydetEylemi({ alanlar: adres })).toMatchObject({ tur: 'hata', kod: 'oturum_yok' })
    expect(db.cagrilar).toEqual([])
  })

  it('her çağrı kendi istemcisini kurar', async () => {
    const db = sahteVeritabani({ yanit: () => basari([{ id: 'a-1' }]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await eylemler.adresSilEylemi('a-1')
    await eylemler.adresSilEylemi('a-2')
    expect(istemciFabrikasi).toHaveBeenCalledTimes(2)
  })

  it('istemci kurulamazsa (ortam eksik) eylem REDDEDİLİR; arayüz bunu ağ metnine çevirir (ham hata sonuca girmez)', async () => {
    istemciFabrikasi.mockRejectedValue(new Error('NEXT_PUBLIC_SUPABASE_URL eksik'))
    await expect(eylemler.adresSilEylemi('a-1')).rejects.toThrow()
  })
})

describe('fatura profili eylemleri', () => {
  it('kaydet: ülke bozuksa ağa çıkılmaz; geçerse oturum kullanıcısıyla yazar', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'p-1' })) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.faturaProfiliKaydetEylemi({ alanlar: { ...profil, country: 'tr' } })).toEqual({
      tur: 'alan_hatasi',
      alanlar: { country: 'hesap.fatura.hata.ulke' },
    })
    expect(db.cagrilar).toEqual([])
    expect(await eylemler.faturaProfiliKaydetEylemi({ alanlar: profil })).toEqual({ tur: 'tamam' })
    expect(Reflect.get(bul(db.cagrilar, 'user_invoice_profiles', 'insert')?.yuk as object, 'user_id')).toBe('u-1')
  })

  it('DB CHECK ihlali (23514) tür-ad alan hatası olarak döner, veri_hatasi değil', async () => {
    const db = sahteVeritabani({ yanit: () => dbHatasi('23514') })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    expect(await eylemler.faturaProfiliKaydetEylemi({ alanlar: profil })).toEqual({
      tur: 'alan_hatasi',
      alanlar: { first_name: 'hesap.fatura.hata.tur_ad', last_name: 'hesap.fatura.hata.tur_ad' },
    })
  })

  it('sil ve varsayılan yap doğru servise gider', async () => {
    const sil = sahteVeritabani({ yanit: sirali(basari([{ id: 'p-1' }])) })
    istemciFabrikasi.mockResolvedValueOnce(sil.istemci)
    expect(await eylemler.faturaProfiliSilEylemi('p-1')).toEqual({ tur: 'tamam' })
    expect(bul(sil.cagrilar, 'user_invoice_profiles', 'delete')).toBeDefined()

    const varsayilan = sahteVeritabani({ yanit: sirali(basari({ id: 'p-1' }), basari([]), basari({ id: 'p-1' })) })
    istemciFabrikasi.mockResolvedValueOnce(varsayilan.istemci)
    expect(await eylemler.faturaProfiliVarsayilanYapEylemi('p-1')).toEqual({ tur: 'tamam' })
    expect(varsayilan.cagrilar.filter((k) => k.islem === 'update')).toHaveLength(2)
  })
})
