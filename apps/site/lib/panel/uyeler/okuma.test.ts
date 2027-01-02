import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'
import { UYE_KOLONLARI, UYE_SAYFA_SINIRI, uyeleriCoz, uyeleriOku } from './okuma'
import { adaGoreSirala, bilinenRolMu, rozetSinifi, sayaclar, suzgecCoz, suzgecUyar } from './gorunum'

/**
 * Panel › Site › Site kullanıcıları okuma katmanı. Ağ yok: gerçek Supabase istemcisi, `fetch`'i sahte PostgREST yanıtına yönlenmiş olarak kurulur.
 * `{ kod }` yanıtı o PostgREST hata koduyla döner; sorgudaki `select=` kaydedilir.
 */
type Yanit = unknown[] | { kod: string }

function istemci(yanit: Yanit, sorgular: URL[] = [], firlat = false) {
  const sahteFetch = async (girdi: RequestInfo | URL): Promise<Response> => {
    if (firlat) throw new Error('ag yok')
    sorgular.push(new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url))
    if (!Array.isArray(yanit)) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

const UYE = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  role: 'user',
  full_name: `Ad ${id}`,
  created_at: `2026-12-${id.padStart(2, '0')}T10:00:00Z`,
  ...ek,
})

describe('seçilen kolonlar', () => {
  it('gösterilmeyen kolon yok, joker yok, dizge sabit', () => {
    for (const yasak of ['*', 'phone', 'organization_id', 'tenant_id', 'updated_at', 'email']) expect(UYE_KOLONLARI.includes(yasak), yasak).toBe(false)
    expect(UYE_KOLONLARI).toBe('id, role, full_name, created_at')
  })

  it('okuma ağa bu dizgeyle gider (joker yok), sınır +1 ve en yeni üstte', async () => {
    const sorgular: URL[] = []
    await uyeleriOku(istemci([UYE('1')], sorgular), KIRACI)
    const u = sorgular[0]
    expect(u?.pathname.endsWith('/user_profiles')).toBe(true)
    expect((u?.searchParams.get('select') ?? '').replace(/\s+/g, '')).toBe(UYE_KOLONLARI.replace(/\s+/g, ''))
    expect(u?.searchParams.get('limit')).toBe(String(UYE_SAYFA_SINIRI + 1))
    expect(u?.searchParams.get('order')).toBe('created_at.desc')
    expect(u?.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`) // STS-124: kiracı süzgeci sorguda AÇIK
  })
})

describe('uyeleriCoz', () => {
  it('alanlar eşlenir; boş ya da boşluk adı null olur, ad kırpılır', () => {
    expect(uyeleriCoz([UYE('1', { full_name: '  Ayşe  ' }), UYE('2', { full_name: ' ' }), UYE('3', { full_name: null })])).toEqual([
      { id: '1', rol: 'user', ad: 'Ayşe', kayit: '2026-12-01T10:00:00Z' },
      { id: '2', rol: 'user', ad: null, kayit: '2026-12-02T10:00:00Z' },
      { id: '3', rol: 'user', ad: null, kayit: '2026-12-03T10:00:00Z' },
    ])
  })

  it('bozuk satır bütün sonucu null yapar', () => {
    expect(uyeleriCoz([UYE('1'), UYE('2', { role: null })])).toBeNull()
    expect(uyeleriCoz([UYE('1', { role: '' })])).toBeNull()
    expect(uyeleriCoz([UYE('1', { id: '' })])).toBeNull()
    expect(uyeleriCoz([UYE('1', { full_name: 5 })])).toBeNull()
    expect(uyeleriCoz([UYE('1', { created_at: null })])).toBeNull()
    expect(uyeleriCoz(null)).toBeNull()
    expect(uyeleriCoz([5])).toBeNull()
  })

  it('kişisel alan taşınmaz: telefon ve kurum kimliği satırda gelse de sonuca girmez', () => {
    const [k] = uyeleriCoz([UYE('1', { phone: '0555', organization_id: 'o', tenant_id: 't' })]) ?? []
    expect(Object.keys(k ?? {}).sort()).toEqual(['ad', 'id', 'kayit', 'rol'])
  })
})

describe('uyeleriOku', () => {
  it('kiracı yoksa (null) hiçbir sorgu atılmaz ve yetkisiz döner (STS-124)', async () => {
    const sorgular: URL[] = []
    expect(await uyeleriOku(istemci([UYE('1')], sorgular), null)).toEqual({ durum: 'yetkisiz' })
    expect(sorgular).toEqual([])
  })

  it('tamam: liste ve kesilmedi', async () => {
    const s = await uyeleriOku(istemci([UYE('1'), UYE('2', { role: 'admin' })]), KIRACI)
    expect(s.durum === 'tamam' && s.uyeler.length === 2 && !s.kesildi).toBe(true)
  })

  it('boş tablo tamam ve boş (olculemedi değil)', async () => {
    expect(await uyeleriOku(istemci([]), KIRACI)).toEqual({ durum: 'tamam', uyeler: [], kesildi: false })
  })

  it('sınırı aşınca kesildi ve en çok sınır kadar üye', async () => {
    const cok = Array.from({ length: UYE_SAYFA_SINIRI + 1 }, (_, i) => UYE(String(i + 1)))
    const s = await uyeleriOku(istemci(cok), KIRACI)
    expect(s.durum === 'tamam' && s.kesildi && s.uyeler.length === UYE_SAYFA_SINIRI).toBe(true)
  })

  it('42501 yetkisiz; başka hata olculemedi', async () => {
    expect(await uyeleriOku(istemci({ kod: '42501' }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await uyeleriOku(istemci({ kod: 'XX000' }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('bozuk satır olculemedi', async () => {
    expect(await uyeleriOku(istemci([UYE('1', { role: 7 })]), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('ağ hatası olculemedi', { timeout: 30_000 }, async () => {
    expect(await uyeleriOku(istemci([], [], true), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})

describe('görünüm kuralları', () => {
  const liste = uyeleriCoz([UYE('1'), UYE('2', { role: 'admin', full_name: 'Zeynep' }), UYE('3', { role: 'viewer', full_name: null }), UYE('4', { role: 'yeni_rol', full_name: 'Çağla' }), UYE('5', { full_name: 'Ali' })]) ?? []

  it('süzgeç: tanınmayan → musteri; sayaçlar; müşteri yalnız user', () => {
    expect(suzgecCoz(undefined)).toBe('musteri')
    expect(suzgecCoz('saçma')).toBe('musteri')
    expect(suzgecCoz(['personel', 'x'])).toBe('personel')
    expect(sayaclar(liste)).toEqual({ musteri: 2, personel: 3, hepsi: 5 })
    expect(suzgecUyar('musteri', 'user') && !suzgecUyar('musteri', 'admin') && suzgecUyar('personel', 'yeni_rol') && !suzgecUyar('personel', 'user') && suzgecUyar('hepsi', 'x')).toBe(true)
  })

  it('sıra ada göre (tr), adsız sonda', () => {
    expect(adaGoreSirala(liste).map((u) => u.id)).toEqual(['1', '5', '4', '2', '3'])
  })

  it('rozet: bilinen personel hüküm, müşteri ve tanınmayan nesnel', () => {
    expect(rozetSinifi('admin')).toBe('hukum')
    expect(rozetSinifi('super_admin')).toBe('hukum')
    expect(rozetSinifi('user')).toBe('nesnel')
    expect(rozetSinifi('yeni_rol')).toBe('nesnel')
    expect(bilinenRolMu('sales') && !bilinenRolMu('constructor') && !bilinenRolMu('yeni_rol')).toBe(true)
  })
})
