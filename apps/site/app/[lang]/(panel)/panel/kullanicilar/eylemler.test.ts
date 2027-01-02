import { beforeEach, describe, expect, it, vi } from 'vitest'

import { pahaliEylemSiniri } from '@/lib/panel/liste/pahali-eylem-siniri'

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
const onKontrol = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('@/lib/panel/kullanicilar/yazma', () => ({ kullaniciRolKaydet: rolKaydet, kullaniciTopluRolKaydet: topluKaydet }))
vi.mock('@/lib/panel/kullanicilar/disa-aktar', () => ({ kullaniciDisaAktar: disaAktar, kullaniciOnKontrol: onKontrol }))

const KIM = { oturumRolu: 'super_admin', kiraciId: 'k-1', benimId: 'ben-1' }

beforeEach(() => {
  sira.length = 0
  pahaliEylemSiniri.sifirla()
  for (const f of [kapi, fabrika, cagiran, rolKaydet, topluKaydet, disaAktar, onKontrol]) f.mockReset()
  onKontrol.mockReturnValue(null)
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

describe('pahalı eylem sınırı (URN-438): dışa aktarma kullanıcı anahtarlı oran sınırı ve tek eşzamanlı eylem kilidi', () => {
  const YETKISIZ = { ok: false, hata: { kod: 'yetkisiz' } }
  const COK_ISTEK = { ok: false, hata: { kod: 'cok-istek' } }

  it('pencerede 10 kabul; 11. istek cok-istek döner ve iş (okuma, iz) çağrılmaz; CSV ve Excel aynı sayacı paylaşır', async () => {
    for (let i = 0; i < 5; i++) expect(await kullaniciCsvIndir('tr')).toMatchObject({ ok: true })
    for (let i = 0; i < 5; i++) expect(await kullaniciExcelIndir('tr')).toMatchObject({ ok: true })
    expect(disaAktar).toHaveBeenCalledTimes(10)
    expect(await kullaniciCsvIndir('tr')).toEqual(COK_ISTEK)
    expect(await kullaniciExcelIndir('tr')).toEqual(COK_ISTEK)
    expect(disaAktar).toHaveBeenCalledTimes(10)
  })

  it('başka kullanıcının kotası ayrıdır (kullanıcı anahtarı)', async () => {
    for (let i = 0; i < 10; i++) await kullaniciCsvIndir('tr')
    expect(await kullaniciCsvIndir('tr')).toEqual(COK_ISTEK)
    cagiran.mockResolvedValue({ ...KIM, benimId: 'ben-2' })
    expect(await kullaniciCsvIndir('tr')).toMatchObject({ ok: true })
  })

  it('yetkisiz ya da geçersiz süzgeçli istek kotadan YEMEZ ve kilit almaz (ön kontrol sınırdan önce)', async () => {
    onKontrol.mockReturnValue(YETKISIZ)
    for (let i = 0; i < 15; i++) expect(await kullaniciExcelIndir('tr')).toEqual(YETKISIZ)
    expect(disaAktar).not.toHaveBeenCalled()
    onKontrol.mockReturnValue(null)
    for (let i = 0; i < 10; i++) expect(await kullaniciExcelIndir('tr')).toMatchObject({ ok: true })
    expect(await kullaniciExcelIndir('tr')).toEqual(COK_ISTEK)
  })

  it('kilit meşgulken ikinci eş zamanlı çağrı reddedilir ve iş çağrılmaz; ilk bitince kilit açılır', async () => {
    let bitir: (v: unknown) => void = () => undefined
    disaAktar.mockImplementationOnce(() => new Promise((coz) => { bitir = coz }))
    const birinci = kullaniciCsvIndir('tr')
    await vi.waitFor(() => expect(disaAktar).toHaveBeenCalledTimes(1))
    expect(await kullaniciExcelIndir('tr')).toEqual(COK_ISTEK)
    expect(disaAktar).toHaveBeenCalledTimes(1)
    bitir({ ok: true, dosyaAdi: 'k.csv', icerik: 'x', satir: 1, kesildi: false })
    expect(await birinci).toMatchObject({ ok: true })
    expect(await kullaniciCsvIndir('tr')).toMatchObject({ ok: true })
  })

  it('iş fırlatırsa mevcut davranış korunur (hata yukarı çıkar) ve kilit bırakılır', async () => {
    disaAktar.mockRejectedValueOnce(new Error('gizli'))
    await expect(kullaniciCsvIndir('tr')).rejects.toThrow('gizli')
    expect(await kullaniciCsvIndir('tr')).toMatchObject({ ok: true })
  })

  it('kimlik çözülemezse (belirteçsiz) sınır iş çağırmaz: sabit yetkisiz', async () => {
    cagiran.mockResolvedValue({ oturumRolu: null, kiraciId: null, benimId: null })
    expect(await kullaniciCsvIndir('tr')).toEqual(YETKISIZ)
    expect(disaAktar).not.toHaveBeenCalled()
  })

  it('URN-439: yanıtsız kalan dışa aktarma süre dolunca okunamadi döner (yeni kod yok), iş sinyal alır ve kilit açılır', async () => {
    vi.useFakeTimers()
    try {
      let sinyal: AbortSignal | undefined
      disaAktar.mockImplementationOnce((_s: unknown, _i: unknown, s: AbortSignal) => {
        sinyal = s
        return new Promise(() => undefined) // hiç yanıt gelmez
      })
      const bekleyen = kullaniciCsvIndir('tr')
      await vi.advanceTimersByTimeAsync(59_999)
      expect(sinyal?.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(await bekleyen).toEqual({ ok: false, hata: { kod: 'okunamadi' } })
      expect(sinyal?.aborted).toBe(true)
      // kilit açık: sonraki indirme kabul edilir
      expect((await kullaniciCsvIndir('tr')).ok).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
