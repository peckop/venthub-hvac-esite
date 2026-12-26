// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import {
  HESAP_TURLERI,
  hesapAnahtari,
  hesapBul,
  hesapHedefi,
  hesapListesiKur,
  hesapSecAdresi,
  hesapSecYolu,
  varsayilanFirmaSirala,
  type HesapSatiri,
} from './hesap-listesi'

/**
 * Hesap listesi kuralları (ALT-471; şartname §2, §2a, §3). Kimlikler ve değerler SAHTEDİR. `panelKarari` sonucu ve kayıt okuması
 * testten enjekte edilir; beklenen satır kümeleri şartnameden elle çözülmüştür.
 */
const KIMLIK = 'kimlik-ornek-1'

describe('hesapListesiKur', () => {
  it('panel yetkisi YOK: kişisel hesap tek satırdır ve kayıt okuması hiç yapılmaz', async () => {
    const oku = vi.fn(async () => true)
    const s = await hesapListesiKur({ kimlikId: KIMLIK, panel: 'reddet', kisiselKayitVarMi: oku })
    expect(s).toEqual({ tur: 'tamam', hesaplar: [{ tur: 'kisisel', cari: null, anahtar: 'kisisel' }] })
    expect(oku).not.toHaveBeenCalled()
  })

  it('panel yetkisi VAR, kişisel kayıt YOK: yalnız panel satırı (tek hesap)', async () => {
    const s = await hesapListesiKur({ kimlikId: KIMLIK, panel: 'gec', kisiselKayitVarMi: async () => false })
    expect(s).toEqual({ tur: 'tamam', hesaplar: [{ tur: 'panel', cari: null, anahtar: 'panel' }] })
  })

  it('panel yetkisi VAR, kişisel kayıt VAR: kişisel ve panel (çok hesap), kişisel ÖNCE (prototip giris.js:25 unshift)', async () => {
    const oku = vi.fn(async () => true)
    const s = await hesapListesiKur({ kimlikId: KIMLIK, panel: 'gec', kisiselKayitVarMi: oku })
    expect(s).toEqual({
      tur: 'tamam',
      hesaplar: [
        { tur: 'kisisel', cari: null, anahtar: 'kisisel' },
        { tur: 'panel', cari: null, anahtar: 'panel' },
      ],
    })
    expect(oku).toHaveBeenCalledWith(KIMLIK)
  })

  it('kurumsal ve bayi satırı ÜRETİLMEZ (canlıda cari bağı yok): hiçbir girdi kombinasyonunda bu türler çıkmaz', async () => {
    for (const panel of ['gec', 'reddet'] as const) {
      for (const kayit of [true, false]) {
        const s = await hesapListesiKur({ kimlikId: KIMLIK, panel, kisiselKayitVarMi: async () => kayit })
        expect(s.tur).toBe('tamam')
        if (s.tur === 'tamam') for (const h of s.hesaplar) expect(['panel', 'kisisel']).toContain(h.tur)
      }
    }
    // Sözleşmede yerleri durur.
    expect(HESAP_TURLERI).toEqual(['panel', 'kisisel', 'kurumsal', 'bayi'])
  })

  it('kayıt okuması FIRLATIRSA ya da boolean dışı dönerse: liste hata (varsayılan kişisel hesaba düşülmez)', async () => {
    expect(await hesapListesiKur({ kimlikId: KIMLIK, panel: 'gec', kisiselKayitVarMi: async () => Promise.reject(new Error('ag')) })).toEqual({ tur: 'hata' })
    expect(await hesapListesiKur({ kimlikId: KIMLIK, panel: 'gec', kisiselKayitVarMi: async () => 'evet' })).toEqual({ tur: 'hata' })
    expect(await hesapListesiKur({ kimlikId: KIMLIK, panel: 'gec', kisiselKayitVarMi: async () => undefined })).toEqual({ tur: 'hata' })
    expect(await hesapListesiKur({ kimlikId: KIMLIK, panel: 'gec', kisiselKayitVarMi: async () => null })).toEqual({ tur: 'hata' })
  })

  it('boş kimlik: liste kurulmaz', async () => {
    expect(await hesapListesiKur({ kimlikId: '', panel: 'reddet', kisiselKayitVarMi: async () => true })).toEqual({ tur: 'hata' })
  })
})

describe('varsayılan firma sıralaması (OPS-581 yer tutucusu)', () => {
  const kisisel: HesapSatiri = { tur: 'kisisel', cari: null, anahtar: 'kisisel' }
  const firmaA: HesapSatiri = { tur: 'kurumsal', cari: 'cari-a', anahtar: hesapAnahtari('kurumsal', 'cari-a') }
  const firmaB: HesapSatiri = { tur: 'bayi', cari: 'cari-b', anahtar: hesapAnahtari('bayi', 'cari-b') }

  it('bugün etkisiz: varsayılan firma yoksa girdi sırası aynen korunur', () => {
    expect(varsayilanFirmaSirala([kisisel, firmaA, firmaB], null)).toEqual([kisisel, firmaA, firmaB])
    expect(varsayilanFirmaSirala([kisisel, firmaA, firmaB], '')).toEqual([kisisel, firmaA, firmaB])
    expect(varsayilanFirmaSirala([kisisel, firmaA, firmaB], 'cari-yok')).toEqual([kisisel, firmaA, firmaB])
  })

  it('varsayılan firma en üste çıkar, kalanların göreli sırası değişmez', () => {
    expect(varsayilanFirmaSirala([kisisel, firmaA, firmaB], 'cari-b')).toEqual([firmaB, kisisel, firmaA])
  })

  it('anahtar biçimi: panel ve kisisel yalın, firma türleri cari ile', () => {
    expect(hesapAnahtari('panel', null)).toBe('panel')
    expect(hesapAnahtari('kisisel', null)).toBe('kisisel')
    expect(firmaA.anahtar).toBe('kurumsal:cari-a')
    expect(firmaB.anahtar).toBe('bayi:cari-b')
  })
})

describe('hesapBul: seçim yalnız listede aranır', () => {
  const liste: readonly HesapSatiri[] = [
    { tur: 'panel', cari: null, anahtar: 'panel' },
    { tur: 'kisisel', cari: null, anahtar: 'kisisel' },
  ]
  it('listede olan anahtar bulunur', () => {
    expect(hesapBul(liste, 'kisisel')?.tur).toBe('kisisel')
    expect(hesapBul(liste, 'panel')?.tur).toBe('panel')
  })
  it.each([
    ['listede olmayan firma', 'bayi:cari-b'],
    ['büyük harf', 'PANEL'],
    ['boşluklu', ' panel'],
    ['boş', ''],
    ['çok uzun', 'p'.repeat(200)],
    ['kısmi', 'pane'],
  ])('reddedilir: %s', (_ad, anahtar) => {
    expect(hesapBul(liste, anahtar)).toBeNull()
  })
  it('anahtar yoksa reddedilir; panel satırı olmayan listede panel seçimi reddedilir', () => {
    expect(hesapBul(liste, null)).toBeNull()
    expect(hesapBul([{ tur: 'kisisel', cari: null, anahtar: 'kisisel' }], 'panel')).toBeNull()
  })
})

describe('hedefler', () => {
  const panel: HesapSatiri = { tur: 'panel', cari: null, anahtar: 'panel' }
  const kisisel: HesapSatiri = { tur: 'kisisel', cari: null, anahtar: 'kisisel' }

  it("panel satırı panele, kişisel Hesabım'a gider (iki dilde)", () => {
    expect(hesapHedefi(panel, 'tr', null)).toBe('/tr/panel')
    expect(hesapHedefi(panel, 'en', null)).toBe('/en/panel')
    expect(hesapHedefi(kisisel, 'tr', null)).toBe('/tr/hesap')
    expect(hesapHedefi(kisisel, 'en', null)).toBe('/en/account')
  })

  it.each([
    ['dış adres', 'https://kotu.example/'],
    ['şemasız çift eğik çizgi', '//kotu.example/x'],
    ['ters eğik çizgi', '/tr/\\kotu'],
    ['dil değişimi', '/en/account'],
    ['izinli olmayan sayfa', '/tr/sepet'],
    ['sorgulu', '/tr/hesap?x=1'],
    ['denetim karakteri', '/tr/hesap\n'],
  ])('`next` %s varsayılana düşer (kişisel hedef)', (_ad, next) => {
    expect(hesapHedefi(kisisel, 'tr', next)).toBe('/tr/hesap')
  })

  it("`next` panel satırında taşınmaz (süzgeç yalnız Hesabım'ı izinli sayar)", () => {
    expect(hesapHedefi(panel, 'tr', '/tr/hesap')).toBe('/tr/panel')
  })

  it('seçim sayfası adresi: iki dilde sabit yol; `next` varsayılandan farklı olmadıkça taşınmaz', () => {
    expect(hesapSecYolu('tr')).toBe('/tr/auth/hesap-sec')
    expect(hesapSecYolu('en')).toBe('/en/auth/hesap-sec')
    expect(hesapSecAdresi('tr', null)).toBe('/tr/auth/hesap-sec')
    expect(hesapSecAdresi('tr', 'https://kotu.example/')).toBe('/tr/auth/hesap-sec')
    expect(hesapSecAdresi('tr', '/tr/hesap')).toBe('/tr/auth/hesap-sec')
  })
})
