import { describe, expect, it } from 'vitest'

import type { GunlukCsvMetni } from './gunluk-csv'
import { GUNLUK_IZ_ACIKLAMASI, gunlukDisaAktar } from './gunluk-disa-aktar'
import { GUNLUK_SINIRI } from './gunluk-okuma'
import { type KayitliIstek, type YanitUretici, sahteIstemci } from './test-istemcisi'

/** İşlem günlüğü CSV dışa aktarımı (STS-138): rol kapısı, iz-önce-dosya sırası, kiracı süzgeci, kişisel veri sınırı. Ağ yok; canlı veritabanı ölçülmedi. */
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const BEN = '11111111-1111-4111-8111-111111111111'
const ALI = '33333333-3333-4333-8333-333333333333'
const SATIR = '44444444-4444-4444-8444-444444444444'
const SIMDI = new Date('2026-12-26T12:00:00Z')
const METIN: GunlukCsvMetni = {
  tarih: 'Tarih',
  kim: 'Kim',
  kayit: 'Kayıt',
  islem: 'İşlem',
  degisim: 'Eski → yeni',
  bilinmiyor: 'Bilinmiyor',
  gizlendi: 'gizlendi',
  islemAdi: (e) => (e === null ? '—' : e.toLowerCase() === 'update' ? 'Değiştirdi' : 'Diğer'),
  tabloAdi: (t) => (t === 'user_profiles' ? 'Kullanıcılar' : (t ?? '—')),
  turAdi: () => null,
  rolAdi: (k) => k,
  alanAdi: (a) => a,
}
const temel = { oturumRolu: 'super_admin' as const, kiraciId: KIRACI, aktorId: BEN, metin: METIN, dil: 'tr' as const, simdi: SIMDI }
const HAM = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ id: `g${n}`, at: '2026-12-05T10:07:00Z', actor: ALI, table_name: 'user_profiles', row_pk: SATIR, action: 'UPDATE', e_role: 'viewer', y_role: 'sales', ...ek })
const ROLLER = [{ id: 'rol-super_admin', kod: 'super_admin', ad: 'super_admin', sistem: true, moduller: [], eylemler: ['gor'] }]

/** `admin_audit_log` GET (günlük okuma) ve POST (iz yazımı) aynı yoldan geçer: gövdesiz istek okumadır. */
function kur(opts: { gunluk?: YanitUretici; iz?: YanitUretici; roller?: YanitUretici } = {}, istekler: KayitliIstek[] = []) {
  const gunluk = opts.gunluk ?? [HAM(1), HAM(2, { actor: null })]
  const iz = opts.iz ?? []
  return {
    istemci: sahteIstemci(
      {
        admin_audit_log: (govde, sira) => {
          const y = govde === undefined ? gunluk : iz
          return typeof y === 'function' ? y(govde, sira) : y
        },
        tenant_roles: opts.roller ?? ROLLER,
        kullanici_rol: [],
        role_permissions: [],
        // Kişi adı kaynağı: bu işlev ona HİÇ dokunmamalı (aşağıda istek listesi sınanır).
        user_profiles: [{ id: ALI, role: 'sales', full_name: 'Ali Veli', created_at: '2026-12-01T10:00:00Z' }],
      },
      istekler,
    ),
    istekler,
  }
}
const izler = (i: KayitliIstek[]) => i.filter((x) => x.yol === 'admin_audit_log' && x.yontem === 'POST')
const okumalar = (i: KayitliIstek[]) => i.filter((x) => x.yol === 'admin_audit_log' && x.yontem === 'GET')

describe('gunlukDisaAktar: rol kapısı (sorgusuz)', () => {
  it.each([['admin'], ['moderator'], ['warehouse'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s: yetkisiz, HİÇBİR istek yok', async (rol) => {
    const { istemci, istekler } = kur()
    expect(await gunlukDisaAktar(istemci, { ...temel, oturumRolu: rol })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it('kiracı ya da kişi kimliği yoksa yetkisiz ve istek yok', async () => {
    const { istemci, istekler } = kur()
    expect(await gunlukDisaAktar(istemci, { ...temel, kiraciId: null })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(await gunlukDisaAktar(istemci, { ...temel, aktorId: null })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })
})

describe('gunlukDisaAktar: iz önce, dosya sonra', () => {
  it('başarı: önce günlük okunur, SONRA tek iz satırı yazılır; iz yalnız kim/kaç satır/biçim taşır; dosya verilir', async () => {
    const { istemci, istekler } = kur()
    const s = await gunlukDisaAktar(istemci, temel)
    expect(s).toMatchObject({ ok: true, dosyaAdi: 'islem-gunlugu.csv', satir: 2, kesildi: false })
    const sirali = istekler.filter((i) => i.yol === 'admin_audit_log').map((i) => i.yontem)
    expect(sirali).toEqual(['GET', 'POST'])
    const iz = izler(istekler)
    expect(iz).toHaveLength(1)
    expect(iz[0]?.govde).toEqual({ actor: BEN, tenant_id: KIRACI, table_name: 'admin_audit_log', row_pk: null, action: 'CUSTOM', after: { satir: 2, bicim: 'gunluk-csv', kesildi: false }, comment: GUNLUK_IZ_ACIKLAMASI })
    expect(GUNLUK_IZ_ACIKLAMASI).toMatch(/^[\x20-\x7E]+$/)
    if (!s.ok) throw new Error('beklenmedik')
    expect(s.icerik.replace(/^\uFEFF/, '').split('\r\n').filter((x) => x !== '')).toHaveLength(3)
  })

  it('İZ YAZILAMAZSA DOSYA VERİLMEZ (RLS/yetki reddi ve sunucu hatası)', async () => {
    for (const iz of [{ kod: '42501' }, { kod: 'XX000', durum: 500 }] as const) {
      const { istemci, istekler } = kur({ iz })
      const s = await gunlukDisaAktar(istemci, temel)
      expect(s).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
      expect('icerik' in s).toBe(false)
      expect(izler(istekler)).toHaveLength(1)
    }
  })

  it('iz yazımı fırlatırsa dosya verilmez', async () => {
    const { istemci } = kur()
    const asil = istemci.from.bind(istemci)
    let okundu = false
    const sarili = new Proxy(istemci, {
      get(hedef, ad) {
        if (ad === 'from') {
          return (tablo: string) => {
            // İlk admin_audit_log çağrısı günlük okumasıdır; ikincisi iz yazımıdır.
            if (tablo === 'admin_audit_log') {
              if (okundu) throw new Error('ag koptu')
              okundu = true
            }
            return asil(tablo as 'user_profiles')
          }
        }
        return Reflect.get(hedef, ad) as unknown
      },
    })
    const s = await gunlukDisaAktar(sarili, temel)
    expect(s).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
    expect('icerik' in s).toBe(false)
  })

  it('tek bozuk satır dışa aktarımı düşürmez: satır "—" alanlarla dosyaya girer, iz yazılır', async () => {
    const { istemci, istekler } = kur({ gunluk: [{ id: 'g1' }] })
    const s = await gunlukDisaAktar(istemci, temel)
    expect(s.ok).toBe(true)
    expect(izler(istekler)).toHaveLength(1)
  })

  it('günlük okunamazsa (sunucu hatası, dizi olmayan yanıt) iz YAZILMAZ ve dosya yok', async () => {
    const bozuklar: YanitUretici[] = [{ kod: 'XX000', durum: 500 }, true]
    for (const gunluk of bozuklar) {
      const { istemci, istekler } = kur({ gunluk })
      const s = await gunlukDisaAktar(istemci, temel)
      expect(s).toEqual({ ok: false, hata: { kod: 'okunamadi' } })
      expect(izler(istekler)).toHaveLength(0)
    }
  })

  it('günlük okuması yetkisiz (42501) dönerse yetkisiz; iz yazılmaz', async () => {
    const { istemci, istekler } = kur({ gunluk: { kod: '42501' } })
    expect(await gunlukDisaAktar(istemci, temel)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(izler(istekler)).toHaveLength(0)
  })
})

describe('gunlukDisaAktar: boş günlük ve sessiz RLS reddi ekrandaki gibi ayrılır', () => {
  it('günlük boş + rol verisi sağlam: gerçekten boş ("bos"); iz ve dosya yok', async () => {
    const { istemci, istekler } = kur({ gunluk: [] })
    expect(await gunlukDisaAktar(istemci, temel)).toEqual({ ok: false, hata: { kod: 'bos' } })
    expect(izler(istekler)).toHaveLength(0)
  })

  it('günlük boş + rol verisi yetkisiz (sessiz RLS reddi): yetkisiz, "bos" DEĞİL', async () => {
    const { istemci, istekler } = kur({ gunluk: [], roller: [] })
    expect(await gunlukDisaAktar(istemci, temel)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(izler(istekler)).toHaveLength(0)
  })

  it('günlük boş + rol verisi de okunamadı: ayırt edilemez, "okunamadi"', async () => {
    const { istemci, istekler } = kur({ gunluk: [], roller: { kod: 'XX000', durum: 500 } })
    expect(await gunlukDisaAktar(istemci, temel)).toEqual({ ok: false, hata: { kod: 'okunamadi' } })
    expect(izler(istekler)).toHaveLength(0)
  })

  it('dolu günlükte rol tablosuna HİÇ sorgu atılmaz', async () => {
    const { istemci, istekler } = kur()
    await gunlukDisaAktar(istemci, temel)
    expect(istekler.some((i) => i.yol === 'tenant_roles')).toBe(false)
  })
})

describe('gunlukDisaAktar: kiracı süzgeci (kural 12) ve kapsam', () => {
  it('günlük sorgusu AÇIK tenant_id süzgeci ve son 30 gün süzgeci taşır; iz kiracısı belirteç kiracısıdır', async () => {
    const { istemci, istekler } = kur()
    await gunlukDisaAktar(istemci, temel)
    const q = okumalar(istekler)[0]?.sorgu
    expect(q?.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(q?.searchParams.get('at')).toBe(`gte.${new Date(SIMDI.getTime() - 30 * 86_400_000).toISOString()}`)
    expect(q?.searchParams.get('limit')).toBe(String(GUNLUK_SINIRI + 1))
    expect((izler(istekler)[0]?.govde as { tenant_id: string }).tenant_id).toBe(KIRACI)
  })

  it('sınırdan fazla kayıt: dosya en çok sınır kadar satır, kesildi bayrağı ve iz sayısı aynı', async () => {
    const satirlar = Array.from({ length: GUNLUK_SINIRI + 1 }, (_, i) => HAM(i + 1))
    const { istemci, istekler } = kur({ gunluk: satirlar })
    const s = await gunlukDisaAktar(istemci, temel)
    expect(s).toMatchObject({ ok: true, kesildi: true, satir: GUNLUK_SINIRI })
    expect((izler(istekler)[0]?.govde as { after: { satir: number } }).after.satir).toBe(GUNLUK_SINIRI)
  })

  it('kişi adı ve e-posta kaynaklarına HİÇ dokunulmaz (user_profiles, e-posta işlevi, auth)', async () => {
    const { istemci, istekler } = kur()
    await gunlukDisaAktar(istemci, temel)
    expect(istekler.map((i) => i.yol).filter((y) => y !== 'admin_audit_log')).toEqual([])
  })
})

describe('gunlukDisaAktar: KİŞİSEL VERİ (dosya ve iz)', () => {
  it('ad, e-posta, telefon, IP ve tam UUID dosyada yok; aktör yalnız kısa kimlik; iz gövdesinde de yok', async () => {
    const gunluk = [HAM(1, { e_email: 'gizli@example.com', y_full_name: 'Ali Veli', y_phone: '+905551112233', y_ip: '198.51.100.9', e_role: 'ali@example.com' }), HAM(2, { actor: BEN })]
    const { istemci, istekler } = kur({ gunluk })
    const s = await gunlukDisaAktar(istemci, temel)
    if (!s.ok) throw new Error('beklenmedik')
    for (const sir of ['gizli@example.com', 'Ali Veli', 'Ali', '905551112233', '198.51.100.9', 'ali@example.com', ALI, BEN, SATIR]) expect(s.icerik).not.toContain(sir)
    expect(s.icerik).toContain('33333333…')
    expect(s.icerik).toContain('11111111…')
    const iz = JSON.stringify(izler(istekler)[0]?.govde)
    for (const sir of ['gizli@example.com', 'Ali', '905551112233', ALI, SATIR, 'Değiştirdi']) expect(iz).not.toContain(sir)
  })
})
