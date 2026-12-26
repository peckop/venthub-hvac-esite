import { describe, expect, it } from 'vitest'

import { KAPALI_ALANLAR, MATRIS_SATIRLARI, firmaKapsami, firmaRolleri, gecerliRol, izinHaritasi, maliyetGorenSayisi, matrisHucresi, rolSayilari } from './roller-gorunum'
import { YETKI_ALANLARI, type IzinKaydi, type RolKaydi, type RolVerisi } from './roller-okuma'

/** Roller ve yetki matrisi görünüm kuralları (STS-135 PR-B). Beklenen değerler elle yazılmış değişmezlerdir (koddan türetilmez). */
const SISTEM = (id: string, kod: string, eylemler: string[] = ['gor']): RolKaydi => ({ id, kod, ad: kod, sistem: true, moduller: ['satis'], eylemler })
const FIRMA = (id: string, ad: string, eylemler: string[] = ['gor']): RolKaydi => ({ id, kod: `f_${id}`, ad, sistem: false, moduller: [], eylemler })
const IZIN = (rolId: string, alan: string, g: boolean, e = false, d = false, s = false): IzinKaydi => ({ rolId, alan, g, e, d, s })
const ROLLER = [SISTEM('r-sa', 'super_admin', ['gor', 'maliyet', 'kullanici']), SISTEM('r-ad', 'admin', ['gor', 'maliyet']), SISTEM('r-sl', 'sales'), SISTEM('r-us', 'user', []), FIRMA('f1', 'Teknisyen'), FIRMA('f2', 'Altı')]

describe('matris satırları', () => {
  it('17 satır: önce 14 veritabanı alanı, sonra içerik, kullanıcı, denetim (kapalı)', () => {
    expect(MATRIS_SATIRLARI.map((s) => s.alan)).toEqual(['siparis', 'lojistik', 'iade', 'servis', 'teklif', 'kupon', 'urun', 'kategori', 'stok', 'stok-ayar', 'fiyat', 'satinalma', 'fatura', 'site-ayar', 'icerik', 'kullanici', 'denetim'])
    expect(MATRIS_SATIRLARI.filter((s) => !s.acik).map((s) => s.alan)).toEqual(['icerik', 'kullanici', 'denetim'])
    expect([...KAPALI_ALANLAR]).toEqual(['icerik', 'kullanici', 'denetim'])
    // Kapalı üç satırın hiçbiri veritabanı alan listesinde değildir (yoksa "açık gibi" görünürdü).
    for (const k of KAPALI_ALANLAR) expect(YETKI_ALANLARI as readonly string[]).not.toContain(k)
  })
})

describe('matrisHucresi', () => {
  it('satır yok ya da bayrak yok → yok; yalnız g → okur; dördü → yazar; diğerleri bayrak listesiyle', () => {
    expect(matrisHucresi(undefined)).toEqual({ tur: 'yok' })
    expect(matrisHucresi(IZIN('r', 'siparis', false))).toEqual({ tur: 'yok' })
    expect(matrisHucresi(IZIN('r', 'siparis', true))).toEqual({ tur: 'okur' })
    expect(matrisHucresi(IZIN('r', 'siparis', true, true, true, true))).toEqual({ tur: 'yazar' })
    expect(matrisHucresi(IZIN('r', 'siparis', true, true, false, true))).toEqual({ tur: 'ozel', bayraklar: ['g', 'e', 's'] })
    // g kapalı ama e açık: veri gizlenmez (prototip "–" derdi).
    expect(matrisHucresi(IZIN('r', 'siparis', false, true))).toEqual({ tur: 'ozel', bayraklar: ['e'] })
  })
})

describe('firma rolleri ve kapsam', () => {
  it('matris sütunları yalnız firma rolleridir, ada göre', () => {
    expect(firmaRolleri(ROLLER).map((r) => r.ad)).toEqual(['Altı', 'Teknisyen'])
  })
  it('kapsam: yazan alanlar (e/d/s) ve yalnız okuyanlar; bilinmeyen alan ve başka rolün satırı atılır; sıra DB alan sırasıdır', () => {
    const izinler = [IZIN('f1', 'stok', true), IZIN('f1', 'siparis', true, true), IZIN('f1', 'bilinmeyen', true, true), IZIN('f2', 'urun', true), IZIN('f1', 'iade', false)]
    expect(firmaKapsami('f1', izinler)).toEqual({ yazar: ['siparis'], okur: ['stok'] })
    expect(firmaKapsami('f2', izinler)).toEqual({ yazar: [], okur: ['urun'] })
    expect(firmaKapsami('yok', izinler)).toEqual({ yazar: [], okur: [] })
  })
  it('izinHaritasi rol ve alana göre', () => {
    const h = izinHaritasi([IZIN('f1', 'stok', true), IZIN('f2', 'stok', false)])
    expect(h.get('f1')?.get('stok')?.g).toBe(true)
    expect(h.get('f2')?.get('stok')?.g).toBe(false)
    expect(h.get('f3')).toBeUndefined()
  })
})

describe('kişi sayıları (geçerli rol: atanmış rol, yoksa profil rolü kodlu sistem rolü)', () => {
  const KUL = [
    { id: 'u1', rol: 'super_admin' },
    { id: 'u2', rol: 'sales' },
    { id: 'u3', rol: 'sales' },
    { id: 'u4', rol: 'viewer' },
  ]
  it('atama yokken profil rolü sayılır (canlı: kullanici_rol 0 satır)', () => {
    const s = rolSayilari(ROLLER, KUL, new Map(), false)
    expect(s.get('r-sa')).toBe(1)
    expect(s.get('r-sl')).toBe(2)
    expect(s.get('r-ad')).toBe(0)
    expect(s.get('f1')).toBe(0)
    // viewer rolü bu kümede yok (çözülemez): sayı kaybolur, başka role yazılmaz.
    expect([...s.values()].reduce<number>((t, v) => t + (v ?? 0), 0)).toBe(3)
  })
  it('atanmış rol profil rolünü ezer ve firma rolü sayılır', () => {
    const s = rolSayilari(ROLLER, KUL, new Map([['u2', 'f1']]), false)
    expect(s.get('r-sl')).toBe(1)
    expect(s.get('f1')).toBe(1)
  })
  it('müşteri rolü user haritada yoktur', () => {
    expect(rolSayilari(ROLLER, KUL, new Map(), false).has('r-us')).toBe(false)
  })
  it('atamalar okunamadıysa hiçbir sayı verilmez (null), 0 da değil', () => {
    const s = rolSayilari(ROLLER, KUL, new Map(), true)
    expect([...s.values()].every((v) => v === null)).toBe(true)
  })
  it('gecerliRol: atanan rol bulunamazsa profil rolüne DÜŞMEZ (erp_yetki_ic ile aynı)', () => {
    expect(gecerliRol({ id: 'u1', rol: 'super_admin' }, ROLLER, new Map([['u1', 'silinmis']]))).toBeNull()
    expect(gecerliRol({ id: 'u1', rol: 'super_admin' }, ROLLER, new Map())?.id).toBe('r-sa')
  })
})

describe('maliyetGorenSayisi (OPS kararı: yalnız yetki verisi varsa)', () => {
  const KUL = [
    { id: 'u1', rol: 'super_admin' },
    { id: 'u2', rol: 'admin' },
    { id: 'u3', rol: 'sales' },
  ]
  const veri = (ek: Partial<Extract<RolVerisi, { durum: 'tamam' }>>): Extract<RolVerisi, { durum: 'tamam' }> => ({ durum: 'tamam', roller: ROLLER, atamalar: new Map(), atamaOkunamadi: false, izinler: [IZIN('f1', 'stok', true)], izinOkunamadi: false, ...ek })
  it('yetki satırı varken maliyet eylemi olan rollerdeki personel sayılır', () => {
    expect(maliyetGorenSayisi(veri({}), KUL)).toBe(2)
  })
  it('yetki satırı yok → null (Henüz açık değil); canlı durum', () => {
    expect(maliyetGorenSayisi(veri({ izinler: [] }), KUL)).toBeNull()
  })
  it('yetki ya da atama okunamadıysa null', () => {
    expect(maliyetGorenSayisi(veri({ izinOkunamadi: true }), KUL)).toBeNull()
    expect(maliyetGorenSayisi(veri({ atamaOkunamadi: true }), KUL)).toBeNull()
  })
})
