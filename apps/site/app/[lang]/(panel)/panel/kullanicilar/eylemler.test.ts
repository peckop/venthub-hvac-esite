import { beforeEach, describe, expect, it, vi } from 'vitest'

import { gunlukCsvIndir, kaydetKullaniciRol, kullaniciCsvIndir, kullaniciExcelIndir, topluKullaniciRol } from './eylemler'

/** Sunucu eylemleri ince kabuktur: kapı ilk ifade, kimlik YALNIZ belirteçten, dönüş sabit şekil. Kararların kendisi lib/panel/kullanicilar testlerindedir. */
const sira = vi.hoisted(() => [] as string[])
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemci = vi.hoisted(() => ({ ad: 'istemci' }))
const fabrika = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const rolKaydet = vi.hoisted(() => vi.fn())
const topluKaydet = vi.hoisted(() => vi.fn())
const disaAktar = vi.hoisted(() => vi.fn())
const gunlukAktar = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('@/lib/panel/kullanicilar/yazma', () => ({ kullaniciRolKaydet: rolKaydet, kullaniciTopluRolKaydet: topluKaydet }))
vi.mock('@/lib/panel/kullanicilar/disa-aktar', () => ({ kullaniciDisaAktar: disaAktar }))
vi.mock('@/lib/panel/kullanicilar/gunluk-disa-aktar', () => ({ gunlukDisaAktar: gunlukAktar }))

const KIM = { oturumRolu: 'super_admin', kiraciId: 'k-1', benimId: 'ben-1' }

beforeEach(() => {
  sira.length = 0
  for (const f of [kapi, fabrika, cagiran, rolKaydet, topluKaydet, disaAktar, gunlukAktar]) f.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
  fabrika.mockImplementation(async () => {
    sira.push('istemci')
    return istemci
  })
  cagiran.mockResolvedValue(KIM)
  rolKaydet.mockResolvedValue({ ok: true })
  topluKaydet.mockResolvedValue({ ok: true, basarili: 1, basarisiz: 0, hatalar: [] })
  disaAktar.mockResolvedValue({ ok: true, dosyaAdi: 'kullanicilar.csv', icerik: 'x', satir: 1, kesildi: false })
  gunlukAktar.mockResolvedValue({ ok: true, dosyaAdi: 'islem-gunlugu.csv', icerik: 'x', satir: 1, kesildi: false })
})

describe('kapı: ilk ifade; geçmezse hiçbir şey çalışmaz', () => {
  it.each([
    ['kaydetKullaniciRol', () => kaydetKullaniciRol('a', 'admin')],
    ['topluKullaniciRol', () => topluKullaniciRol(['a'], 'admin')],
    ['kullaniciCsvIndir', () => kullaniciCsvIndir('tr')],
    ['kullaniciExcelIndir', () => kullaniciExcelIndir('tr')],
    ['gunlukCsvIndir', () => gunlukCsvIndir('tr')],
  ])('%s', async (_ad, cagir) => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(cagir()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(cagiran).not.toHaveBeenCalled()
    expect(rolKaydet).not.toHaveBeenCalled()
    expect(topluKaydet).not.toHaveBeenCalled()
    expect(disaAktar).not.toHaveBeenCalled()
    expect(gunlukAktar).not.toHaveBeenCalled()
  })

  it('kapı istemciden ÖNCE çağrılır', async () => {
    await kaydetKullaniciRol('a', 'admin')
    expect(sira).toEqual(['kapi', 'istemci'])
  })
})

describe('kimlik belirteçten gelir, istemci parametresinden değil', () => {
  it('tek rol: rol, kiracı ve kendi kimliği cagiranBilgisi çıktısıdır; istemcinin verdiği yalnız hedef ve rol', async () => {
    await kaydetKullaniciRol('hedef-1', 'sales')
    expect(rolKaydet).toHaveBeenCalledWith(istemci, { ...KIM, hedefId: 'hedef-1', yeniRol: 'sales' })
    expect(cagiran).toHaveBeenCalledWith(istemci)
  })

  it('toplu rol', async () => {
    const sonuc = await topluKullaniciRol(['a', 'b'], 'viewer')
    expect(topluKaydet).toHaveBeenCalledWith(istemci, { ...KIM, hedefIdler: ['a', 'b'], yeniRol: 'viewer' })
    expect(sonuc).toEqual({ ok: true, basarili: 1, basarisiz: 0, hatalar: [] })
  })

  it('CSV: rol, kiracı ve aktör belirteçtendir; metin başlıkları dile göredir', async () => {
    await kullaniciCsvIndir('tr')
    const istek = disaAktar.mock.calls[0]?.[1] as { oturumRolu: string; kiraciId: string; aktorId: string; dil: string; metin: { ad: string; eposta: string; rol: string; kayit: string; rolAdi: (k: string) => string } }
    expect(istek).toMatchObject({ oturumRolu: 'super_admin', kiraciId: 'k-1', aktorId: 'ben-1', dil: 'tr' })
    expect([istek.metin.ad, istek.metin.eposta, istek.metin.rol, istek.metin.kayit]).toEqual(['Ad', 'E-posta', 'Rol', 'Kayıt tarihi'])
    expect(istek.metin.rolAdi('super_admin')).toBe('Firma sahibi')
    expect(istek.metin.rolAdi('yeni_rol')).toBe('yeni_rol')
  })

  it('CSV: bilinmeyen dil varsayılan dile düşer', async () => {
    await kullaniciCsvIndir('zz')
    expect((disaAktar.mock.calls[0]?.[1] as { dil: string }).dil).toBe('tr')
  })

  it('CSV biçim istemez (varsayılan csv), Excel biçimi xlsx ister; ikisinde de kimlik belirteçtendir (STS-135)', async () => {
    await kullaniciCsvIndir('tr')
    expect((disaAktar.mock.calls[0]?.[1] as { bicim?: string }).bicim).toBe('csv')
    await kullaniciExcelIndir('en')
    const istek = disaAktar.mock.calls[1]?.[1] as { bicim?: string; oturumRolu: string; kiraciId: string; aktorId: string; dil: string }
    expect(istek).toMatchObject({ bicim: 'xlsx', oturumRolu: 'super_admin', kiraciId: 'k-1', aktorId: 'ben-1', dil: 'en' })
  })

  it('günlük CSV: kapı istemciden ÖNCE; rol, kiracı ve aktör belirteçtendir; istemciden yalnız dil gelir (satır, kiracı, rol imzada YOK)', async () => {
    await gunlukCsvIndir('tr')
    expect(sira).toEqual(['kapi', 'istemci'])
    expect(gunlukCsvIndir.length).toBe(1)
    expect(cagiran).toHaveBeenCalledWith(istemci)
    const [verilen, istek] = gunlukAktar.mock.calls[0] as [unknown, { oturumRolu: string; kiraciId: string; aktorId: string; dil: string; metin: Record<string, unknown> }]
    expect(verilen).toBe(istemci)
    expect(istek).toMatchObject({ oturumRolu: 'super_admin', kiraciId: 'k-1', aktorId: 'ben-1', dil: 'tr' })
    // Kullanıcı listesi dışa aktarımına ve CSV'ye karışmaz.
    expect(disaAktar).not.toHaveBeenCalled()
  })

  it('günlük CSV: başlıklar dile göredir ve KİŞİ ADI çözücüsü yoktur (dosyada ad ve e-posta bulunamaz)', async () => {
    await gunlukCsvIndir('tr')
    const tr = (gunlukAktar.mock.calls[0]?.[1] as { metin: Record<string, unknown> & { tarih: string; kim: string; kayit: string; islem: string; degisim: string; bilinmiyor: string; islemAdi: (e: string | null) => string; tabloAdi: (t: string | null) => string } }).metin
    expect([tr.tarih, tr.kim, tr.kayit, tr.islem, tr.degisim, tr.bilinmiyor]).toEqual(['Tarih', 'Kim', 'Kayıt', 'İşlem', 'Eski → yeni', 'Bilinmiyor'])
    expect(tr.islemAdi('UPDATE')).toBe('Değiştirdi')
    expect(tr.islemAdi(null)).toBe('—')
    expect(tr.tabloAdi('user_profiles')).toBe('Kullanıcılar')
    expect(tr.tabloAdi('admin_audit_log')).toBe('İşlem günlüğü')
    // Kapalı anahtar kümesi: kişi adı ya da e-posta çözücüsü eklenirse bu test kırmızı olur.
    expect(Object.keys(tr).sort()).toEqual(['alanAdi', 'bilinmiyor', 'degisim', 'gizlendi', 'islem', 'islemAdi', 'kayit', 'kim', 'rolAdi', 'tabloAdi', 'tarih', 'turAdi'])
    await gunlukCsvIndir('en')
    const en = (gunlukAktar.mock.calls[1]?.[1] as { dil: string; metin: { kim: string; bilinmiyor: string } })
    expect(en.dil).toBe('en')
    expect(en.metin.bilinmiyor).toBe('Unknown')
  })

  it('günlük CSV: bilinmeyen dil varsayılan dile düşer', async () => {
    await gunlukCsvIndir('zz')
    expect((gunlukAktar.mock.calls[0]?.[1] as { dil: string }).dil).toBe('tr')
  })

  it('günlük CSV: lib sonucu AYNEN döner (hata kodu dahil)', async () => {
    gunlukAktar.mockResolvedValue({ ok: false, hata: { kod: 'iz-yazilamadi' } })
    expect(await gunlukCsvIndir('tr')).toEqual({ ok: false, hata: { kod: 'iz-yazilamadi' } })
  })

  it('CSV İngilizce başlıklar', async () => {
    await kullaniciCsvIndir('en')
    const m = (disaAktar.mock.calls[0]?.[1] as { metin: { eposta: string; rolAdi: (k: string) => string } }).metin
    expect(m.eposta).toBe('Email')
    expect(m.rolAdi('sales')).toBe('Sales')
  })
})
