import { beforeEach, describe, expect, it, vi } from 'vitest'

import { kaydetKullaniciRol, kullaniciCsvIndir, kullaniciExcelIndir, topluKullaniciRol } from './eylemler'

/** Sunucu eylemleri ince kabuktur: kapı ilk ifade, kimlik YALNIZ belirteçten, dönüş sabit şekil. Kararların kendisi lib/panel/kullanicilar testlerindedir. */
const sira = vi.hoisted(() => [] as string[])
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemci = vi.hoisted(() => ({ ad: 'istemci' }))
const fabrika = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const rolKaydet = vi.hoisted(() => vi.fn())
const topluKaydet = vi.hoisted(() => vi.fn())
const disaAktar = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('@/lib/panel/kullanicilar/yazma', () => ({ kullaniciRolKaydet: rolKaydet, kullaniciTopluRolKaydet: topluKaydet }))
vi.mock('@/lib/panel/kullanicilar/disa-aktar', () => ({ kullaniciDisaAktar: disaAktar }))

const KIM = { oturumRolu: 'super_admin', kiraciId: 'k-1', benimId: 'ben-1' }

beforeEach(() => {
  sira.length = 0
  for (const f of [kapi, fabrika, cagiran, rolKaydet, topluKaydet, disaAktar]) f.mockReset()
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
})

describe('kapı: ilk ifade; geçmezse hiçbir şey çalışmaz', () => {
  it.each([
    ['kaydetKullaniciRol', () => kaydetKullaniciRol('a', 'admin')],
    ['topluKullaniciRol', () => topluKullaniciRol(['a'], 'admin')],
    ['kullaniciCsvIndir', () => kullaniciCsvIndir('tr')],
    ['kullaniciExcelIndir', () => kullaniciExcelIndir('tr')],
  ])('%s', async (_ad, cagir) => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(cagir()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(cagiran).not.toHaveBeenCalled()
    expect(rolKaydet).not.toHaveBeenCalled()
    expect(topluKaydet).not.toHaveBeenCalled()
    expect(disaAktar).not.toHaveBeenCalled()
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

  it('Excel süzgeç kodu istemciden HAM gelir ve olduğu gibi lib doğrulamasına geçer; verilmezse undefined; kimlik alanları imzada yok (STS-135)', async () => {
    await kullaniciExcelIndir('tr', 'etkin')
    expect(disaAktar.mock.calls[0]?.[1]).toMatchObject({ bicim: 'xlsx', suzgec: 'etkin', oturumRolu: 'super_admin', kiraciId: 'k-1', aktorId: 'ben-1' })
    await kullaniciExcelIndir('tr', 'uydurma')
    expect((disaAktar.mock.calls[1]?.[1] as { suzgec?: string }).suzgec).toBe('uydurma')
    await kullaniciExcelIndir('tr')
    expect((disaAktar.mock.calls[2]?.[1] as { suzgec?: string }).suzgec).toBeUndefined()
    // CSV eyleminin süzgeci yoktur: ikinci bir yüzey açılmadı.
    await kullaniciCsvIndir('tr')
    expect((disaAktar.mock.calls[3]?.[1] as { suzgec?: string }).suzgec).toBeUndefined()
  })

  it('CSV İngilizce başlıklar', async () => {
    await kullaniciCsvIndir('en')
    const m = (disaAktar.mock.calls[0]?.[1] as { metin: { eposta: string; rolAdi: (k: string) => string } }).metin
    expect(m.eposta).toBe('Email')
    expect(m.rolAdi('sales')).toBe('Sales')
  })
})
