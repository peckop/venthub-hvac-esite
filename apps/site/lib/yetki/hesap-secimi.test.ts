// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import type { HesapSatiri } from './hesap-listesi'
import type { HesapOkumaSonucu } from './hesap-okuma'
import { hesapSecHataAdresi, hesapSecimiYap, type HesapSecimiBagimliliklari } from './hesap-secimi'

/** Hesap seçimi kararı (ALT-471; şartname §2 madde 2, §3, §4). Liste testten enjekte edilir; değerler SAHTEDİR. */
const KIMLIK = 'kimlik-ornek-1'
const PANEL: HesapSatiri = { tur: 'panel', cari: null, anahtar: 'panel' }
const KISISEL: HesapSatiri = { tur: 'kisisel', cari: null, anahtar: 'kisisel' }
const IKI: HesapOkumaSonucu = { tur: 'tamam', kimlikId: KIMLIK, eposta: null, hesaplar: [PANEL, KISISEL] }
const SADECE_KISISEL: HesapOkumaSonucu = { tur: 'tamam', kimlikId: KIMLIK, eposta: null, hesaplar: [KISISEL] }

function kur(liste: HesapOkumaSonucu | (() => Promise<HesapOkumaSonucu>), dil: 'tr' | 'en' = 'tr') {
  const ipucuYaz = vi.fn<HesapSecimiBagimliliklari['ipucuYaz']>()
  const bag: HesapSecimiBagimliliklari = { listeOku: typeof liste === 'function' ? liste : async () => liste, ipucuYaz, dil }
  return { bag, ipucuYaz }
}

describe('hesapSecimiYap', () => {
  it('panel seçimi: panele yönlenir ve ipucu yazılır', async () => {
    const { bag, ipucuYaz } = kur(IKI)
    expect(await hesapSecimiYap('panel', null, bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/panel' })
    expect(ipucuYaz).toHaveBeenCalledWith(KIMLIK, PANEL)
  })

  it("kişisel seçimi: Hesabım'a yönlenir (EN adresiyle de) ve ipucu yazılır", async () => {
    const tr = kur(IKI)
    expect(await hesapSecimiYap('kisisel', null, tr.bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/hesap' })
    expect(tr.ipucuYaz).toHaveBeenCalledWith(KIMLIK, KISISEL)
    expect(await hesapSecimiYap('kisisel', null, kur(IKI, 'en').bag)).toEqual({ tur: 'yonlendir', hedef: '/en/account' })
  })

  it('listede OLMAYAN seçim reddedilir ve ipucu YAZILMAZ (panel yetkisi olmayan kullanıcı `panel` gönderirse)', async () => {
    const { bag, ipucuYaz } = kur(SADECE_KISISEL)
    expect(await hesapSecimiYap('panel', null, bag)).toEqual({ tur: 'gecersiz' })
    expect(ipucuYaz).not.toHaveBeenCalled()
  })

  it.each([
    ['boş', ''],
    ['bilinmeyen firma', 'bayi:cari-x'],
    ['büyük harf', 'PANEL'],
    ['dış adres', 'https://kotu.example/'],
    ['SQL benzeri', "panel' or '1'='1"],
  ])('geçersiz anahtar reddedilir: %s', async (_ad, anahtar) => {
    const { bag, ipucuYaz } = kur(IKI)
    expect(await hesapSecimiYap(anahtar, null, bag)).toEqual({ tur: 'gecersiz' })
    expect(ipucuYaz).not.toHaveBeenCalled()
  })

  it('seçim hiç gönderilmediyse (null) reddedilir', async () => {
    expect(await hesapSecimiYap(null, null, kur(IKI).bag)).toEqual({ tur: 'gecersiz' })
  })

  it('liste her istekte yeniden okunur: seçim anındaki liste esastır (bayat ekran yetki vermez)', async () => {
    const oku = vi.fn<() => Promise<HesapOkumaSonucu>>()
    oku.mockResolvedValueOnce(IKI).mockResolvedValueOnce(SADECE_KISISEL)
    const { bag } = kur(oku)
    expect((await hesapSecimiYap('panel', null, bag)).tur).toBe('yonlendir')
    expect(await hesapSecimiYap('panel', null, bag)).toEqual({ tur: 'gecersiz' })
    expect(oku).toHaveBeenCalledTimes(2)
  })

  it('oturum yok: oturumsuz (eylem girişe yönlendirir), hiçbir şey yazılmaz', async () => {
    const { bag, ipucuYaz } = kur({ tur: 'oturumsuz' })
    expect(await hesapSecimiYap('kisisel', null, bag)).toEqual({ tur: 'oturumsuz' })
    expect(ipucuYaz).not.toHaveBeenCalled()
  })

  it("liste okunamıyorsa (hata, fırlatma, boş liste): sunucu hatası; Hesabım'a DÜŞÜLMEZ, ipucu yazılmaz", async () => {
    for (const liste of [
      kur({ tur: 'hata' }),
      kur(async () => Promise.reject(new Error('ag'))),
      kur({ tur: 'tamam', kimlikId: KIMLIK, eposta: null, hesaplar: [] }),
    ]) {
      expect(await hesapSecimiYap('kisisel', null, liste.bag)).toEqual({ tur: 'sunucu' })
      expect(liste.ipucuYaz).not.toHaveBeenCalled()
    }
  })

  it.each([
    ['dış adres', 'https://kotu.example/'],
    ['çift eğik çizgi', '//kotu.example'],
    ['ters eğik çizgi', '/tr/\\kotu'],
    ['dil değişimi', '/en/account'],
  ])('`next` %s kişisel hesapta varsayılana düşer', async (_ad, next) => {
    expect(await hesapSecimiYap('kisisel', next, kur(IKI).bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/hesap' })
  })

  it('geçerli `next` (Hesabım) kişisel seçimde korunur; panel seçiminde taşınmaz', async () => {
    expect(await hesapSecimiYap('kisisel', '/tr/hesap', kur(IKI).bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/hesap' })
    expect(await hesapSecimiYap('panel', '/tr/hesap', kur(IKI).bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/panel' })
  })
})

describe('hesapSecHataAdresi', () => {
  it('sabit hata kodu; yol iki dilde sabit', () => {
    expect(hesapSecHataAdresi('tr', null, 'gecersiz')).toBe('/tr/auth/hesap-sec?hata=gecersiz')
    expect(hesapSecHataAdresi('en', null, 'sunucu')).toBe('/en/auth/hesap-sec?hata=sunucu')
  })
  it('güvensiz `next` hata adresine taşınmaz', () => {
    expect(hesapSecHataAdresi('tr', 'https://kotu.example/', 'sunucu')).toBe('/tr/auth/hesap-sec?hata=sunucu')
  })
})
