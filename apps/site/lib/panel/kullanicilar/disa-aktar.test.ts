import { describe, expect, it } from 'vitest'

import { kullaniciCsv, kullaniciExcel } from './csv'
import { type DisaAktarMetni, SUZGEC_KOSULLARI, kullaniciDisaAktar } from './disa-aktar'
import { EPOSTA_RPC, KULLANICI_SAYFA_SINIRI } from './okuma'
import { type KayitliIstek, type YanitUretici, sahteIstemci } from './test-istemcisi'

/** Kullanıcı CSV'si: kolonlar, kişisel veri sınırı ve iz-önce-dosya sırası. Ağ yok. */
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const BEN = '11111111-1111-4111-8111-111111111111'
const METIN: DisaAktarMetni = { ad: 'Ad', eposta: 'E-posta', rol: 'Rol', kayit: 'Kayıt tarihi', rolAdi: (k) => (k === 'sales' ? 'Satış' : k === 'super_admin' ? 'Firma sahibi' : k) }
const temel = { oturumRolu: 'super_admin' as const, kiraciId: KIRACI, aktorId: BEN, metin: METIN, dil: 'tr' as const }
const PROFIL = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ id, role: 'sales', full_name: `Ad ${id}`, created_at: '2026-12-05T10:00:00Z', ...ek })
const EPOSTA = (id: string, e: string): Record<string, unknown> => ({ id, email: e, full_name: 'x', phone: '+905550000000', role: 'sales', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' })

describe('kullaniciCsv', () => {
  const kayit = (ek: Record<string, unknown> = {}) => ({ id: 'a', rol: 'sales', ad: 'Ayşe', eposta: 'a@example.com', kayit: '2026-12-05T10:00:00Z', ...ek })

  it('BOM, ; ayracı, CRLF ve kolon sırası: Ad, E-posta, Rol, Kayıt tarihi', () => {
    const csv = kullaniciCsv([kayit()], METIN, 'tr')
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.split('\r\n')).toEqual(['\uFEFF"Ad";"E-posta";"Rol";"Kayıt tarihi"', '"Ayşe";"a@example.com";"Satış";"05.12.2026"', ''])
  })

  it('telefon, kimlik ve başka hiçbir alan dosyaya girmez (kayıtta fazladan alan olsa bile)', () => {
    const csv = kullaniciCsv([kayit({ telefon: '+905550000000', phone: '+905550000000', tc: '12345678901' })], METIN, 'tr')
    expect(csv).not.toContain('5550000000')
    expect(csv).not.toContain('12345678901')
    expect(csv.split('\r\n')[1]?.split(';')).toHaveLength(4)
  })

  it('formül önek koruması: = + - @ ile başlayan ad ve e-posta tırnak önekli', () => {
    const csv = kullaniciCsv([kayit({ ad: '=HYPERLINK("x")', eposta: '+a@example.com' })], METIN, 'tr')
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csv).toContain(`"'+a@example.com"`)
  })

  it('adı ya da e-postası olmayan kayıt boş hücre verir', () => {
    expect(kullaniciCsv([kayit({ ad: null, eposta: null })], METIN, 'tr').split('\r\n')[1]).toBe('"";"";"Satış";"05.12.2026"')
  })
})

describe('kullaniciDisaAktar', () => {
  const kur = (iz: YanitUretici = [], eposta: YanitUretici = [EPOSTA('a', 'a@example.com')], istekler: KayitliIstek[] = []) => ({
    istemci: sahteIstemci({ user_profiles: [PROFIL('a')], [EPOSTA_RPC]: eposta, admin_audit_log: iz }, istekler),
    istekler,
  })
  const izIstekleri = (i: KayitliIstek[]) => i.filter((x) => x.yol === 'admin_audit_log')

  it.each([['admin'], ['moderator'], ['warehouse'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s: dosya yok, hiçbir istek yok', async (rol) => {
    const { istemci, istekler } = kur()
    expect(await kullaniciDisaAktar(istemci, { ...temel, oturumRolu: rol })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it('kiracı ya da kişi kimliği yoksa yetkisiz ve istek yok', async () => {
    const { istemci, istekler } = kur()
    expect(await kullaniciDisaAktar(istemci, { ...temel, kiraciId: null })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(await kullaniciDisaAktar(istemci, { ...temel, aktorId: null })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it('başarı: tam bir iz satırı yazılır (kim, kaç satır; e-posta ve ad YOK) ve dosya verilir', async () => {
    const { istemci, istekler } = kur()
    const s = await kullaniciDisaAktar(istemci, temel)
    expect(s).toMatchObject({ ok: true, dosyaAdi: 'kullanicilar.csv', satir: 1, kesildi: false })
    const iz = izIstekleri(istekler)
    expect(iz).toHaveLength(1)
    expect(iz[0]?.govde).toMatchObject({ actor: BEN, tenant_id: KIRACI, table_name: 'user_profiles', action: 'CUSTOM', row_pk: null, after: { satir: 1 } })
    const metin = JSON.stringify(iz[0]?.govde)
    expect(metin).not.toContain('a@example.com')
    expect(metin).not.toContain('Ad a')
    if (s.ok) expect(s.icerik).toContain('a@example.com')
  })

  it('İZ YAZILAMAZSA DOSYA VERİLMEZ (RLS/yetki reddi ve ağ hatası)', async () => {
    for (const iz of [{ kod: '42501' }, { kod: 'XX000' }] as const) {
      const { istemci } = kur(iz)
      const s = await kullaniciDisaAktar(istemci, temel)
      expect(s).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
      expect('icerik' in s).toBe(false)
    }
  })

  it('iz yazımı fırlatırsa dosya verilmez', async () => {
    const g = sahteIstemci({ user_profiles: [PROFIL('a')], [EPOSTA_RPC]: [EPOSTA('a', 'a@example.com')] }, [], false)
    const asil = g.from.bind(g)
    const sarili = new Proxy(g, {
      get(hedef, ad) {
        if (ad === 'from') {
          return (tablo: string) => {
            if (tablo === 'admin_audit_log') throw new Error('ag koptu')
            return asil(tablo as 'user_profiles')
          }
        }
        return Reflect.get(hedef, ad) as unknown
      },
    })
    expect(await kullaniciDisaAktar(sarili, temel)).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
  })

  it('liste okunamazsa ya da e-postalar okunamazsa iz YAZILMAZ ve dosya yok', async () => {
    const a = kur([], { kod: 'P0001' })
    expect(await kullaniciDisaAktar(a.istemci, temel)).toEqual({ ok: false, hata: { kod: 'okunamadi' } })
    expect(izIstekleri(a.istekler)).toHaveLength(0)
    const b = { istekler: [] as KayitliIstek[] }
    const istemci = sahteIstemci({ user_profiles: { kod: 'XX000' } }, b.istekler)
    expect(await kullaniciDisaAktar(istemci, temel)).toEqual({ ok: false, hata: { kod: 'okunamadi' } })
    expect(izIstekleri(b.istekler)).toHaveLength(0)
  })

  it('200 sınırı aşılırsa kesildi bayrağı döner (sessiz eksik dosya yok)', async () => {
    const satirlar = Array.from({ length: KULLANICI_SAYFA_SINIRI + 1 }, (_, i) => PROFIL(String(i + 1)))
    const epostalar = satirlar.map((s) => ({ id: s.id, email: `kisi${String(s.id)}@example.com` }))
    const istemci = sahteIstemci({ user_profiles: satirlar, [EPOSTA_RPC]: epostalar, admin_audit_log: [] })
    const s = await kullaniciDisaAktar(istemci, temel)
    expect(s).toMatchObject({ ok: true, kesildi: true, satir: KULLANICI_SAYFA_SINIRI })
  })

  it('profili olup e-postası haritada olmayan personel varsa (tavan, bozuk yanıt) dosya VERİLMEZ ve iz yazılmaz', async () => {
    const istekler: KayitliIstek[] = []
    const istemci = sahteIstemci({ user_profiles: [PROFIL('1'), PROFIL('2')], [EPOSTA_RPC]: [{ id: '1', email: 'kisi1@example.com' }], admin_audit_log: [] }, istekler)
    const s = await kullaniciDisaAktar(istemci, temel)
    expect(s.ok).toBe(false)
    expect(istekler.some((i) => i.yol === 'admin_audit_log')).toBe(false)
  })
})

describe('kullaniciExcel ve Excel dışa aktarma (STS-135)', () => {
  const kayit = (ek: Record<string, unknown> = {}) => ({ id: 'a', rol: 'sales', ad: 'Ayşe', eposta: 'a@example.com', kayit: '2026-12-05T10:00:00Z', ...ek })
  /** Sıkıştırmasız ZIP olduğundan sayfa metni baytlarda düz okunur. */
  const metne = (b: Uint8Array): string => new TextDecoder().decode(b)
  const kurX = (iz: YanitUretici = [], istekler: KayitliIstek[] = []) =>
    sahteIstemci({ user_profiles: [PROFIL('a')], [EPOSTA_RPC]: [EPOSTA('a', 'a@example.com')], admin_audit_log: iz }, istekler)

  it('gerçek .xlsx (ZIP) üretir: dört kolon, telefon ve kimlik yok', () => {
    const b = kullaniciExcel([kayit({ telefon: '+905550000000', tc: '12345678901' })], METIN, 'tr')
    expect(String.fromCharCode(b[0] ?? 0, b[1] ?? 0)).toBe('PK')
    const m = metne(b)
    for (const d of ['Ad', 'E-posta', 'Rol', 'Kayıt tarihi', 'Ayşe', 'a@example.com', 'Satış', '05.12.2026']) expect(m).toContain(d)
    expect(m).not.toContain('5550000000')
    expect(m).not.toContain('12345678901')
  })

  it('formül önek koruması Excel hücresinde de var', () => {
    expect(metne(kullaniciExcel([kayit({ ad: '=HYPERLINK("x")' })], METIN, 'tr'))).not.toContain('>=HYPERLINK')
  })

  it('başarı: iz önce yazılır (bicim xlsx, kişisel veri yok), dosya base64 ve .xlsx adlı', async () => {
    const istekler: KayitliIstek[] = []
    const s = await kullaniciDisaAktar(kurX([], istekler), { ...temel, bicim: 'xlsx' })
    expect(s).toMatchObject({ ok: true, dosyaAdi: 'kullanicilar.xlsx', satir: 1, kesildi: false })
    const iz = istekler.filter((x) => x.yol === 'admin_audit_log')
    expect(iz).toHaveLength(1)
    expect(iz[0]?.govde).toMatchObject({ actor: BEN, tenant_id: KIRACI, table_name: 'user_profiles', action: 'CUSTOM', after: { satir: 1, bicim: 'xlsx' } })
    expect(JSON.stringify(iz[0]?.govde)).not.toContain('a@example.com')
    if (!s.ok) throw new Error('beklenmedik')
    const bayt = Uint8Array.from(Buffer.from(s.icerik, 'base64'))
    expect(String.fromCharCode(bayt[0] ?? 0, bayt[1] ?? 0)).toBe('PK')
    expect(metne(bayt)).toContain('a@example.com')
  })

  it('CSV yolu değişmedi: bicim verilmezse csv adı, düz metin ve iz yalnız { satir }', async () => {
    const istekler: KayitliIstek[] = []
    const s = await kullaniciDisaAktar(kurX([], istekler), temel)
    expect(s).toMatchObject({ ok: true, dosyaAdi: 'kullanicilar.csv' })
    const govde = istekler.find((x) => x.yol === 'admin_audit_log')?.govde
    expect(govde).toMatchObject({ after: { satir: 1 } })
    expect(JSON.stringify(govde)).not.toContain('bicim')
  })

  it.each([['admin'], ['sales'], ['user'], [null]] as const)('oturum rolü %s: Excel için de dosya yok, istek yok', async (rol) => {
    const istekler: KayitliIstek[] = []
    expect(await kullaniciDisaAktar(kurX([], istekler), { ...temel, oturumRolu: rol, bicim: 'xlsx' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it('İZ YAZILAMAZSA Excel DOSYASI da VERİLMEZ', async () => {
    const s = await kullaniciDisaAktar(kurX({ kod: '42501' }), { ...temel, bicim: 'xlsx' })
    expect(s).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
    expect('icerik' in s).toBe(false)
  })
})

describe('ekrandaki süzgeçle dışa aktarma (STS-135): süzgeç KODU sunucuda doğrulanır', () => {
  const iki = (iz: YanitUretici = [], istekler: KayitliIstek[] = []) =>
    sahteIstemci({ user_profiles: [PROFIL('a'), PROFIL('b')], [EPOSTA_RPC]: [EPOSTA('a', 'a@example.com'), EPOSTA('b', 'b@example.com')], admin_audit_log: iz }, istekler)
  const izler = (i: KayitliIstek[]) => i.filter((x) => x.yol === 'admin_audit_log')

  it('izinli kod (etkin): dosya ve iz verilir, iz yalnız süzgeç KODUNU taşır (kişisel veri yok)', async () => {
    const istekler: KayitliIstek[] = []
    const s = await kullaniciDisaAktar(iki([], istekler), { ...temel, bicim: 'xlsx', suzgec: 'etkin' })
    expect(s).toMatchObject({ ok: true, satir: 2 })
    const iz = izler(istekler)
    expect(iz).toHaveLength(1)
    expect(iz[0]?.govde).toMatchObject({ after: { satir: 2, bicim: 'xlsx', suzgec: 'etkin' } })
    expect(JSON.stringify(iz[0]?.govde)).not.toContain('@example.com')
  })

  it('süzgeç yok (undefined ya da null): tüm liste, iz gövdesinde süzgeç anahtarı yok', async () => {
    for (const suzgec of [undefined, null]) {
      const istekler: KayitliIstek[] = []
      expect(await kullaniciDisaAktar(iki([], istekler), { ...temel, suzgec })).toMatchObject({ ok: true, satir: 2 })
      expect(JSON.stringify(izler(istekler)[0]?.govde)).not.toContain('suzgec')
    }
  })

  it.each([[''], ['hepsi'], ['ETKIN'], ['etkin '], ['constructor'], ['__proto__'], ['toString'], ['suresi-doldu'], ['etkin\u0000'], ['1']])('bilinmeyen kod %j REDDEDİLİR: süzgeçsiz tüm liste verilmez, hiçbir sorgu ve iz atılmaz', async (kod) => {
    const istekler: KayitliIstek[] = []
    const s = await kullaniciDisaAktar(iki([], istekler), { ...temel, bicim: 'xlsx', suzgec: kod })
    expect(s).toEqual({ ok: false, hata: { kod: 'gecersiz-suzgec' } })
    expect('icerik' in s).toBe(false)
    expect(istekler).toHaveLength(0)
  })

  it('süzgeç dosyayı DARALTIR ve iz satırı DOSYADAKİ (süzülmüş) sayıdır; koşul tablosu tek yoldur', async () => {
    const eski = SUZGEC_KOSULLARI.etkin
    SUZGEC_KOSULLARI.etkin = (k) => k.id === 'a'
    try {
      const istekler: KayitliIstek[] = []
      const s = await kullaniciDisaAktar(iki([], istekler), { ...temel, suzgec: 'etkin' })
      expect(s).toMatchObject({ ok: true, satir: 1 })
      if (!s.ok) throw new Error('beklenmedik')
      expect(s.icerik).toContain('a@example.com')
      expect(s.icerik).not.toContain('b@example.com')
      expect(izler(istekler)[0]?.govde).toMatchObject({ after: { satir: 1, suzgec: 'etkin' } })
    } finally {
      SUZGEC_KOSULLARI.etkin = eski
    }
  })

  it('yetkisiz çağıran geçersiz kodla da yetkisizdir (yetki kararı süzgeçten önce, istek yok)', async () => {
    const istekler: KayitliIstek[] = []
    expect(await kullaniciDisaAktar(iki([], istekler), { ...temel, oturumRolu: 'sales', suzgec: 'kotu' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it('iz yazılamazsa süzgeçli dosya da VERİLMEZ', async () => {
    const s = await kullaniciDisaAktar(iki({ kod: '42501' }), { ...temel, bicim: 'xlsx', suzgec: 'etkin' })
    expect(s).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
    expect('icerik' in s).toBe(false)
  })
})
