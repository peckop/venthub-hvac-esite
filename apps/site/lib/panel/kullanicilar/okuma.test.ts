import { describe, expect, it } from 'vitest'

import { EPOSTA_RPC, KULLANICI_SAYFA_SINIRI, PROFIL_KOLONLARI, kullanicilariCoz, kullanicilariOku, profilRolleriOku } from './okuma'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

/** Kullanıcılar okuma katmanı. Ağ yok (sahte fetch). Canlı veritabanı ölçülmedi. */
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const PROFIL = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ id, role: 'sales', full_name: `Ad ${id}`, created_at: `2026-12-${id.padStart(2, '0')}T10:00:00Z`, ...ek })
const EPOSTA = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ id, email: `kisi${id}@example.com`, full_name: 'Adı', phone: '+905550000000', role: 'sales', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', ...ek })

describe('kullanicilariOku', () => {
  it('kiracı yoksa sorgu ATILMAZ ve yetkisiz döner', async () => {
    const istekler: KayitliIstek[] = []
    expect(await kullanicilariOku(sahteIstemci({}, istekler), null)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('profil sorgusu AÇIK tenant_id süzgeci taşır, yalnız personel rollerini ister ve seçilen kolonlar sabittir', async () => {
    const istekler: KayitliIstek[] = []
    await kullanicilariOku(sahteIstemci({ user_profiles: [PROFIL('1')], [EPOSTA_RPC]: [EPOSTA('1')] }, istekler), KIRACI)
    const q = istekler.find((i) => i.yol === 'user_profiles')?.sorgu
    expect(q?.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(q?.searchParams.get('select')).toBe(PROFIL_KOLONLARI.replaceAll(' ', ''))
    expect(q?.searchParams.get('role')).toBe('in.(super_admin,admin,moderator,warehouse,sales,viewer)')
    expect(q?.searchParams.get('limit')).toBe(String(KULLANICI_SAYFA_SINIRI + 1))
  })

  it('e-posta YALNIZ RPC yanıtından gelir; telefon ve profil dışı alanlar sonuca girmez', async () => {
    const s = await kullanicilariOku(sahteIstemci({ user_profiles: [PROFIL('1'), PROFIL('2')], [EPOSTA_RPC]: [EPOSTA('1')] }), KIRACI)
    expect(s.durum).toBe('tamam')
    if (s.durum !== 'tamam') return
    expect(s.kullanicilar.map((k) => [k.id, k.eposta])).toEqual([['1', 'kisi1@example.com'], ['2', null]])
    expect(JSON.stringify(s)).not.toContain('905550000000')
    // Listelenen personelden birinin e-postası haritada yok (tavan ya da bozuk yanıt): liste "tam" sayılmaz, CSV verilmez.
    expect(s.epostaOkunamadi).toBe(true)
  })

  it('e-posta RPC çağrısı yalnız id ve email ister ve yalnız personel rolleriyle süzülür (müşteri satırları ve telefon sunucuya gelmez)', async () => {
    const istekler: KayitliIstek[] = []
    const s = await kullanicilariOku(sahteIstemci({ user_profiles: [PROFIL('1')], [EPOSTA_RPC]: [EPOSTA('1')] }, istekler), KIRACI)
    expect(s).toMatchObject({ durum: 'tamam', epostaOkunamadi: false })
    const q = istekler.find((i) => i.yol === EPOSTA_RPC)?.sorgu
    expect(q?.searchParams.get('select')).toBe('id,email')
    expect(q?.searchParams.get('role')).toBe('in.(super_admin,admin,moderator,warehouse,sales,viewer)')
  })

  it('RPC düşerse liste yine gelir ve epostaOkunamadi işaretlenir', async () => {
    const s = await kullanicilariOku(sahteIstemci({ user_profiles: [PROFIL('1')], [EPOSTA_RPC]: { kod: 'P0001' } }), KIRACI)
    expect(s).toMatchObject({ durum: 'tamam', epostaOkunamadi: true })
  })

  it('200 sınırı: 201 satır gelirse kesildi bayrağı ve 200 satır', async () => {
    const satirlar = Array.from({ length: KULLANICI_SAYFA_SINIRI + 1 }, (_, i) => PROFIL(String(i + 1)))
    const s = await kullanicilariOku(sahteIstemci({ user_profiles: satirlar, [EPOSTA_RPC]: [] }), KIRACI)
    expect(s).toMatchObject({ durum: 'tamam', kesildi: true })
    if (s.durum === 'tamam') expect(s.kullanicilar).toHaveLength(KULLANICI_SAYFA_SINIRI)
  })

  it('42501 yetkisiz; başka hata, ağ yok ve bozuk satır olculemedi', async () => {
    expect(await kullanicilariOku(sahteIstemci({ user_profiles: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await kullanicilariOku(sahteIstemci({ user_profiles: { kod: 'XX000' } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await kullanicilariOku(sahteIstemci({}, [], true), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await kullanicilariOku(sahteIstemci({ user_profiles: [PROFIL('1', { role: null })], [EPOSTA_RPC]: [] }), KIRACI)).toEqual({ durum: 'olculemedi' })
    // Ağ hatası dalı istemcinin yeniden deneme beklemesini içerebilir; CI'da 5 sn varsayılanı yetmedi (25 Aralık), süre açık verilir.
  }, 30_000)

  it('çözücü tanınmayan rol kodunu ham taşır; boş ad null olur', () => {
    expect(kullanicilariCoz([PROFIL('1', { role: 'yeni_rol', full_name: '  ' })])).toEqual([{ id: '1', rol: 'yeni_rol', ad: null, eposta: null, kayit: '2026-12-01T10:00:00Z' }])
  })

  it('müşteri (user) ve tanınmayan rol satırı sorgu süzgecini aşsa bile LİSTEYE GİRMEZ', async () => {
    const s = await kullanicilariOku(sahteIstemci({ user_profiles: [PROFIL('1'), PROFIL('2', { role: 'user' }), PROFIL('3', { role: 'yeni_rol' })], [EPOSTA_RPC]: [] }), KIRACI)
    expect(s.durum === 'tamam' && s.kullanicilar.map((k) => k.id)).toEqual(['1'])
  })
})

describe('profilRolleriOku', () => {
  it('kiracı yoksa sorgu atılmaz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await profilRolleriOku(sahteIstemci({}, istekler), null, ['a'])).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('boş kimlik listesi sorgu atmaz', async () => {
    const istekler: KayitliIstek[] = []
    const s = await profilRolleriOku(sahteIstemci({}, istekler), KIRACI, [])
    expect(s).toMatchObject({ durum: 'tamam' })
    expect(istekler).toHaveLength(0)
  })

  it('tenant_id süzgeci ve kimlik listesiyle sorar; id→rol haritası döner', async () => {
    const istekler: KayitliIstek[] = []
    const s = await profilRolleriOku(sahteIstemci({ user_profiles: [{ id: 'a', role: 'admin' }] }, istekler), KIRACI, ['a', 'b'])
    expect(istekler[0]?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(istekler[0]?.sorgu.searchParams.get('id')).toBe('in.(a,b)')
    expect(s.durum === 'tamam' && s.roller.get('a')).toBe('admin')
    expect(s.durum === 'tamam' && s.roller.has('b')).toBe(false)
  })

  it('hata kodları: 42501 yetkisiz, diğeri olculemedi', async () => {
    expect(await profilRolleriOku(sahteIstemci({ user_profiles: { kod: '42501' } }), KIRACI, ['a'])).toEqual({ durum: 'yetkisiz' })
    expect(await profilRolleriOku(sahteIstemci({ user_profiles: { kod: 'XX000' } }), KIRACI, ['a'])).toEqual({ durum: 'olculemedi' })
  })
})
