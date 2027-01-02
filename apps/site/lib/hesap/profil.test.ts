// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { PROFIL_OKUNAN_KOLONLAR, profilAdiniKimlikleOku, profilAdiniOku } from './profil'
import { agYaniti, basari, dbHatasi, sahteVeritabani } from './test-destek'

/**
 * Hesabım görünen ad kaynağı (STS-58, HT-2, HB-40): oturumdaki kullanıcının profil adı. Beklenen davranış elle yazılmıştır:
 * yalnız `full_name` seçilir, satır `id = oturum kullanıcısı` süzgeciyle okunur, "ad yok" hata değildir, "okunamadı" hatadır.
 */

describe('profilAdiniKimlikleOku (STS-146)', () => {
  it('verilen kimlikle okur, getUser çağırmaz; yalnız full_name seçilir', async () => {
    const db = sahteVeritabani({ yanit: () => basari({ full_name: 'Ayşe Kaya' }) })
    expect(await profilAdiniKimlikleOku(db.istemci, 'u-7')).toEqual({ tur: 'tamam', ad: 'Ayşe Kaya' })
    expect(db.oturum.cagri).toBe(0)
    expect(db.cagrilar[0]?.suzgecler).toContainEqual({ tur: 'eq', kolon: 'id', deger: 'u-7' })
    expect(db.cagrilar[0]?.secim).toBe(PROFIL_OKUNAN_KOLONLAR.join(','))
  })
})

describe('profilAdiniOku', () => {
  it('adı döner; yalnız full_name seçilir ve satır oturum kullanıcısıyla süzülür', async () => {
    const db = sahteVeritabani({ yanit: () => basari({ full_name: '  Ayşe Kaya ' }) })
    const sonuc = await profilAdiniOku(db.istemci)
    expect(sonuc).toEqual({ tur: 'tamam', ad: 'Ayşe Kaya' })
    expect(db.cagrilar).toHaveLength(1)
    expect(db.cagrilar[0]?.tablo).toBe('user_profiles')
    expect(db.cagrilar[0]?.secim).toBe(PROFIL_OKUNAN_KOLONLAR.join(','))
    expect(db.cagrilar[0]?.suzgecler).toContainEqual({ tur: 'eq', kolon: 'id', deger: 'u-1' })
    expect(db.cagrilar[0]?.tekil).toBe('maybeSingle')
  })

  it.each([
    ['satır yok', null],
    ['ad null', { full_name: null }],
    ['ad boşluk', { full_name: '   ' }],
  ])('%s: hata değil, ad null (ekran e-postaya düşer)', async (_ad, veri) => {
    const db = sahteVeritabani({ yanit: () => basari(veri) })
    expect(await profilAdiniOku(db.istemci)).toEqual({ tur: 'tamam', ad: null })
  })

  it('oturum yoksa ağa çıkmaz ve oturum_yok döner', async () => {
    const db = sahteVeritabani({ kullanici: null })
    const sonuc = await profilAdiniOku(db.istemci)
    expect(sonuc).toMatchObject({ tur: 'hata', kod: 'oturum_yok' })
    expect(db.cagrilar).toEqual([])
  })

  it.each([
    ['yetki yok (RLS)', dbHatasi('42501', 403), 'yetki_yok'],
    ['veri hatası', dbHatasi('XX000', 500), 'veri_hatasi'],
    ['ağ yok', agYaniti(), 'ag_hatasi'],
  ])('okuma hatası "ad yok" gibi gösterilmez: %s', async (_ad, yanit, kod) => {
    const db = sahteVeritabani({ yanit: () => yanit })
    const sonuc = await profilAdiniOku(db.istemci)
    expect(sonuc).toMatchObject({ tur: 'hata', kod })
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })
})
