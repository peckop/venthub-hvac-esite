import { describe, expect, it } from 'vitest'

import { ATAMA_KOLONLARI, IZIN_KOLONLARI, ROL_KOLONLARI, ROL_TAVANI, YETKI_ALANLARI, atamalariCoz, izinleriCoz, rolVerisiniOku, rolleriCoz } from './roller-okuma'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

/** Roller ve yetki matrisi okuma katmanı (STS-135 PR-B). Ağ yok (sahte fetch). Canlı veritabanı ölçülmedi. */
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const ROL = (id: string, kod: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ id, kod, ad: kod, sistem: true, moduller: ['satis'], eylemler: ['gor'], ...ek })
const IZIN = (rol_id: string, alan: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ rol_id, alan, g: true, e: false, d: false, s: false, ...ek })
const SEKIZ = ['super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer', 'user', 'muhasebe'].map((k, i) => ROL(`r${i}`, k))

describe('rolVerisiniOku', () => {
  it('kiracı yoksa HİÇ sorgu atılmaz ve yetkisiz döner', async () => {
    const istekler: KayitliIstek[] = []
    expect(await rolVerisiniOku(sahteIstemci({}, istekler), null)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('üç sorgunun HEPSİ açık tenant_id süzgeci taşır ve kolonlar sabittir (select * yok)', async () => {
    const istekler: KayitliIstek[] = []
    await rolVerisiniOku(sahteIstemci({ tenant_roles: SEKIZ, kullanici_rol: [], role_permissions: [] }, istekler), KIRACI)
    const kolon: Record<string, string> = { tenant_roles: ROL_KOLONLARI, kullanici_rol: ATAMA_KOLONLARI, role_permissions: IZIN_KOLONLARI }
    expect(istekler.map((i) => i.yol).sort()).toEqual(['kullanici_rol', 'role_permissions', 'tenant_roles'])
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
      expect(i.sorgu.searchParams.get('select')).toBe(kolon[i.yol]?.replaceAll(' ', ''))
    }
  })

  it('canlı durum: sekiz sistem rolü, atama ve yetki satırı yok → tamam, boş izin okunamadı DEĞİL', async () => {
    const s = await rolVerisiniOku(sahteIstemci({ tenant_roles: SEKIZ, kullanici_rol: [], role_permissions: [] }), KIRACI)
    expect(s).toMatchObject({ durum: 'tamam', atamaOkunamadi: false, izinOkunamadi: false })
    if (s.durum !== 'tamam') return
    expect(s.roller).toHaveLength(8)
    expect(s.atamalar.size).toBe(0)
    expect(s.izinler).toEqual([])
  })

  it('rol listesi BOŞ dönerse (sessiz RLS reddi) "veri yok" değil yetkisiz der', async () => {
    expect(await rolVerisiniOku(sahteIstemci({ tenant_roles: [], kullanici_rol: [], role_permissions: [] }), KIRACI)).toEqual({ durum: 'yetkisiz' })
  })

  it('42501 yetkisiz; başka hata, ağ yok ve bozuk satır olculemedi', async () => {
    expect(await rolVerisiniOku(sahteIstemci({ tenant_roles: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await rolVerisiniOku(sahteIstemci({ tenant_roles: { kod: 'XX000', durum: 500 } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await rolVerisiniOku(sahteIstemci({}, [], true), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await rolVerisiniOku(sahteIstemci({ tenant_roles: [{ id: 'r', kod: 'x' }] }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('atama ya da yetki okuması düşerse roller yine gelir, yalnız o parça okunamadı olur (boş sayılmaz)', async () => {
    const s = await rolVerisiniOku(sahteIstemci({ tenant_roles: SEKIZ, kullanici_rol: { kod: 'XX000', durum: 500 }, role_permissions: { kod: '42501' } }), KIRACI)
    expect(s).toMatchObject({ durum: 'tamam', atamaOkunamadi: true, izinOkunamadi: true })
    if (s.durum === 'tamam') expect(s.roller).toHaveLength(8)
  })

  it('satır tavanı aşılırsa (eksik veri) atama ve izin okunamadı sayılır', async () => {
    const fazla = Array.from({ length: ROL_TAVANI + 1 }, (_, i) => IZIN('r1', `a${i}`))
    const atamalar = Array.from({ length: ROL_TAVANI + 1 }, (_, i) => ({ kullanici_id: `k${i}`, rol_id: 'r1' }))
    const s = await rolVerisiniOku(sahteIstemci({ tenant_roles: SEKIZ, kullanici_rol: atamalar, role_permissions: fazla }), KIRACI)
    expect(s).toMatchObject({ durum: 'tamam', atamaOkunamadi: true, izinOkunamadi: true })
  })

  it('yetki satırları ve atamalar çözülür', async () => {
    const s = await rolVerisiniOku(sahteIstemci({ tenant_roles: SEKIZ, kullanici_rol: [{ kullanici_id: 'k1', rol_id: 'r7' }], role_permissions: [IZIN('r9', 'siparis', { e: true })] }), KIRACI)
    if (s.durum !== 'tamam') throw new Error('tamam beklenirdi')
    expect([...s.atamalar]).toEqual([['k1', 'r7']])
    expect(s.izinler).toEqual([{ rolId: 'r9', alan: 'siparis', g: true, e: true, d: false, s: false }])
  })
})

describe('çözücüler', () => {
  it('rolleriCoz: tür bozuk satır bütün sonucu null yapar', () => {
    expect(rolleriCoz([ROL('1', 'a')])).toHaveLength(1)
    expect(rolleriCoz([ROL('1', 'a', { sistem: 'evet' })])).toBeNull()
    expect(rolleriCoz([ROL('1', 'a', { moduller: 'satis' })])).toBeNull()
    expect(rolleriCoz([ROL('1', 'a', { eylemler: [1] })])).toBeNull()
    expect(rolleriCoz([ROL('', 'a')])).toBeNull()
    expect(rolleriCoz('x')).toBeNull()
  })
  it('atamalariCoz ve izinleriCoz bozuk satırı reddeder', () => {
    expect(atamalariCoz([{ kullanici_id: 'k', rol_id: '' }])).toBeNull()
    expect(izinleriCoz([IZIN('r', 'siparis', { g: 'true' })])).toBeNull()
    expect(izinleriCoz([IZIN('r', '')])).toBeNull()
    expect(izinleriCoz(null)).toBeNull()
  })
  it('DB alan_ck değerleri: 14 alan, tekrarsız (kaynak: 20261214083243 role_permissions_alan_ck)', () => {
    expect(YETKI_ALANLARI).toHaveLength(14)
    expect(new Set(YETKI_ALANLARI).size).toBe(14)
  })
})
