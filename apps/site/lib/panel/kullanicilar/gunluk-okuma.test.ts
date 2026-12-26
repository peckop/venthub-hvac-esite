import { describe, expect, it } from 'vitest'

import { GUNLUK_ALANLARI, GUNLUK_KOLONLARI, GUNLUK_SINIRI, KISISEL_ALANLAR, degisimleriCikar, gunluguCoz, gunluguOku } from './gunluk-okuma'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

/** İşlem günlüğü okuma katmanı (STS-135 PR-B). Ağ yok (sahte fetch). Canlı veritabanı ölçülmedi. */
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const SATIR = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `g${n}`,
  at: `2026-12-${String(n % 28 + 1).padStart(2, '0')}T10:00:00Z`,
  actor: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  table_name: 'user_profiles',
  row_pk: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  action: 'UPDATE',
  ...ek,
})

describe('gunluguOku', () => {
  it('kiracı yoksa HİÇ sorgu atılmaz ve yetkisiz döner', async () => {
    const istekler: KayitliIstek[] = []
    expect(await gunluguOku(sahteIstemci({}, istekler), null)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('sorgu AÇIK tenant_id süzgeci taşır, en yeni önce ve sınırdan bir fazla ister', async () => {
    const istekler: KayitliIstek[] = []
    await gunluguOku(sahteIstemci({ admin_audit_log: [] }, istekler), KIRACI)
    const q = istekler.find((i) => i.yol === 'admin_audit_log')?.sorgu
    expect(q?.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(q?.searchParams.get('order')).toBe('at.desc')
    expect(q?.searchParams.get('limit')).toBe(String(GUNLUK_SINIRI + 1))
    expect(q?.searchParams.get('select')).toBe(GUNLUK_KOLONLARI.replaceAll(' ', ''))
  })

  it('KİŞİSEL VERİ: seçilen kolonlar ham before/after İSTEMEZ, yalnız izinli alan yollarını ister; kişisel alan yolu yok', () => {
    const parcalar = GUNLUK_KOLONLARI.split(',').map((p) => p.trim())
    expect(parcalar).not.toContain('before')
    expect(parcalar).not.toContain('after')
    expect(parcalar).not.toContain('*')
    const yollar = parcalar.filter((p) => p.includes('->>'))
    expect(yollar).toHaveLength(GUNLUK_ALANLARI.length * 2)
    for (const yol of yollar) {
      const anahtar = yol.split('->>')[1] ?? ''
      expect(GUNLUK_ALANLARI as readonly string[]).toContain(anahtar)
      expect(KISISEL_ALANLAR as readonly string[]).not.toContain(anahtar)
    }
    expect((GUNLUK_ALANLARI as readonly string[]).filter((a) => (KISISEL_ALANLAR as readonly string[]).includes(a))).toEqual([])
  })

  it('KİŞİSEL VERİ: yanıtta kişisel alan sızsa bile sonuca girmez (yalnız izinli alias okunur)', async () => {
    const sizinti = SATIR(1, { e_role: 'viewer', y_role: 'sales', e_email: 'ali@example.com', y_email: 'veli@example.com', y_full_name: 'Veli Yılmaz', e_phone: '+905550000000', y_ip: '203.0.113.7', before: { email: 'ali@example.com' }, after: { full_name: 'Veli' } })
    const s = await gunluguOku(sahteIstemci({ admin_audit_log: [sizinti] }), KIRACI)
    expect(s.durum).toBe('tamam')
    const metin = JSON.stringify(s)
    for (const sir of ['ali@example.com', 'veli@example.com', 'Veli', 'Yılmaz', '905550000000', '203.0.113.7']) expect(metin).not.toContain(sir)
    if (s.durum === 'tamam') expect(s.kayitlar[0]?.degisimler).toEqual([{ alan: 'role', eski: 'viewer', yeni: 'sales' }])
  })

  it('son 30 gün SORGUDA süzülür: at >= şimdi - 30 gün, kiracı süzgecinin yanında; sınır 200', async () => {
    const istekler: KayitliIstek[] = []
    await gunluguOku(sahteIstemci({ admin_audit_log: [] }, istekler), KIRACI, new Date('2026-12-30T12:00:00Z'))
    const q = istekler.find((i) => i.yol === 'admin_audit_log')?.sorgu
    expect(q?.searchParams.get('at')).toBe('gte.2026-11-30T12:00:00.000Z')
    expect(q?.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(GUNLUK_SINIRI).toBe(200)
    expect(q?.searchParams.get('limit')).toBe('201')
  })

  it('sınır: bir fazla satır gelirse kesildi bayrağı ve sınır kadar satır', async () => {
    const satirlar = Array.from({ length: GUNLUK_SINIRI + 1 }, (_, i) => SATIR(i))
    const s = await gunluguOku(sahteIstemci({ admin_audit_log: satirlar }), KIRACI)
    expect(s).toMatchObject({ durum: 'tamam', kesildi: true })
    if (s.durum === 'tamam') expect(s.kayitlar).toHaveLength(GUNLUK_SINIRI)
  })

  it('boş sonuç tamam ve kayıt yok (kesildi değil)', async () => {
    expect(await gunluguOku(sahteIstemci({ admin_audit_log: [] }), KIRACI)).toEqual({ durum: 'tamam', kayitlar: [], kesildi: false })
  })

  it('42501 yetkisiz; başka hata, ağ yok ve bozuk satır olculemedi (boş sonuçtan AYRI)', async () => {
    expect(await gunluguOku(sahteIstemci({ admin_audit_log: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await gunluguOku(sahteIstemci({ admin_audit_log: { kod: 'XX000', durum: 500 } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await gunluguOku(sahteIstemci({}, [], true), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('TEK bozuk satır günlüğü düşürmez: bir bozuk + iki sağlam satır → üç satır, bozuk olan "—" alanlarla görünür, ekran açık kalır', async () => {
    const yanit = await gunluguOku(sahteIstemci({ admin_audit_log: [SATIR(1), { id: 'x' }, SATIR(3)] }), KIRACI)
    expect(yanit.durum).toBe('tamam')
    if (yanit.durum !== 'tamam') return
    expect(yanit.kayitlar).toHaveLength(3)
    expect(yanit.kayitlar[1]).toMatchObject({ id: 'x', at: '', actor: null, tablo: null, eylem: null, satir: null })
    expect(yanit.kayitlar[0]?.tablo).toBe('user_profiles')
    expect(yanit.kayitlar[2]?.tablo).toBe('user_profiles')
  })
})

describe('degisimleriCikar ve gunluguCoz', () => {
  it('eski ve yeni değer; INSERT yalnız yeni, DELETE yalnız eski, eşit değer düşer', () => {
    const U = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    expect(degisimleriCikar({ e_role: 'viewer', y_role: 'sales', e_g: 'true', y_g: 'true' }, 'user_profiles')).toEqual([{ alan: 'role', eski: 'viewer', yeni: 'sales' }])
    expect(degisimleriCikar({ y_alan: 'siparis', y_g: 'true', y_e: 'false' }, 'role_permissions')).toEqual([
      { alan: 'alan', eski: null, yeni: 'siparis' },
      { alan: 'g', eski: null, yeni: 'true' },
      { alan: 'e', eski: null, yeni: 'false' },
    ])
    expect(degisimleriCikar({ e_rol_id: U, y_rol_id: null }, 'kullanici_rol')).toEqual([{ alan: 'rol_id', eski: U, yeni: null }])
    expect(degisimleriCikar({}, 'tenant_roles')).toEqual([])
  })

  it('ALAN BAŞINA değer kümesi: serbest metin ve başka alanın değeri "gizli" olur, ham değer taşınmaz', () => {
    for (const kotu of ['ali@example.com', 'Veli Yılmaz', 'Mehmet', '05550000000', '203.0.113.7', '+905550000000', 'a'.repeat(41), '', '{"role":"x"}']) {
      for (const alan of ['role', 'rol', 'rol_id', 'alan', 'g', 'e', 'd', 's']) {
        const s = degisimleriCikar({ [`y_${alan}`]: kotu }, 'user_profiles')
        expect(s, `${alan}:${kotu}`).toEqual([{ alan, eski: null, yeni: { gizli: true } }])
        expect(JSON.stringify(s)).not.toContain(kotu === '' ? 'zzz' : kotu)
      }
    }
    // Kümeler birbirine geçmez: rol kodu biçimli değer g alanında, "true" rol alanında geçerli kodtur ama alan adı değildir.
    expect(degisimleriCikar({ y_g: 'sales' }, 'user_profiles')).toEqual([{ alan: 'g', eski: null, yeni: { gizli: true } }])
    expect(degisimleriCikar({ y_alan: 'sales' }, 'user_profiles')).toEqual([{ alan: 'alan', eski: null, yeni: { gizli: true } }])
    expect(degisimleriCikar({ y_rol_id: 'sales' }, 'user_profiles')).toEqual([{ alan: 'rol_id', eski: null, yeni: { gizli: true } }])
    expect(degisimleriCikar({ y_role: 'Sales' }, 'user_profiles')).toEqual([{ alan: 'role', eski: null, yeni: { gizli: true } }])
    // Gizlenen iki değer "aynı" sayılmaz.
    expect(degisimleriCikar({ e_role: 'a@b.co', y_role: 'c@d.co' }, 'user_profiles')).toEqual([{ alan: 'role', eski: { gizli: true }, yeni: { gizli: true } }])
    expect(degisimleriCikar({ y_alan: 'icerik', y_role: 'sales' }, 'user_profiles').map((d) => d.alan)).toEqual(['role', 'alan'])
  })

  it('değişim yalnız yetki tablolarında çıkarılır; başka tabloda ya da geçersiz tablo adında []', () => {
    const r = { e_role: 'viewer', y_role: 'sales' }
    for (const t of ['user_profiles', 'role_permissions', 'kullanici_rol', 'tenant_roles']) expect(degisimleriCikar(r, t)).toHaveLength(1)
    for (const t of ['products', 'venthub_orders', 'USER_PROFILES', null]) expect(degisimleriCikar(r, t)).toEqual([])
  })

  it('tablo ve eylem adı teknik ad desenine uymazsa null; satır kimliği yalnız UUID ise taşınır', () => {
    const [k] = gunluguCoz([SATIR(1, { table_name: 'a b;c', action: 'x@y.z', row_pk: 'Mehmet' })]) ?? []
    expect(k).toMatchObject({ tablo: null, eylem: null, satir: null, satirVar: true, degisimler: [] })
    const [u] = gunluguCoz([SATIR(2, { table_name: 'user_profiles', action: 'role_insert_service_role', row_pk: null })]) ?? []
    expect(u).toMatchObject({ tablo: 'user_profiles', eylem: 'role_insert_service_role', satir: null, satirVar: false })
  })

  it('gunluguCoz: actor ve row_pk null olabilir; bozuk alan satırı düşürmez, "—" (null / boş zaman) olur; yalnız dizi olmayan yanıt null', () => {
    expect(gunluguCoz([SATIR(1, { actor: null, row_pk: null })])).toEqual([expect.objectContaining({ actor: null, satir: null, tablo: 'user_profiles', eylem: 'UPDATE' })])
    expect(gunluguCoz([SATIR(1, { actor: 5 })])).toEqual([expect.objectContaining({ actor: null })])
    expect(gunluguCoz([SATIR(1, { action: '' })])).toEqual([expect.objectContaining({ eylem: null, tablo: 'user_profiles' })])
    expect(gunluguCoz([SATIR(1, { table_name: '' })])).toEqual([expect.objectContaining({ tablo: null, degisimler: [] })])
    expect(gunluguCoz([SATIR(1, { at: 5 })])).toEqual([expect.objectContaining({ at: '' })])
    expect(gunluguCoz([5, null, SATIR(2)])).toEqual([expect.objectContaining({ id: 'bozuk-1', at: '', tablo: null }), expect.objectContaining({ id: 'bozuk-2' }), expect.objectContaining({ tablo: 'user_profiles' })])
    expect(gunluguCoz('x')).toBeNull()
  })
})
