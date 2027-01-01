import { beforeEach, describe, expect, it, vi } from 'vitest'

import { teklifCsvIndir, teklifSorumluAdaylari, teklifSorumluAta, teklifTaslakAc, teklifTaslakGuncelle, teklifTaslakSurumu, teklifUrunAra, teklifYerleri, teklifYetkiliEkle, teklifYetkilileri } from './eylemler'

/** Sunucu eylemi ince kabuktur: kapı ilk ifade, kimlik YALNIZ belirteçten, süzgeç HAM olarak servise gider (doğrulama `disa-aktar.ts`'tedir). */
const sira = vi.hoisted(() => [] as string[])
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemci = vi.hoisted(() => ({ ad: 'istemci' }))
const fabrika = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const disaAktar = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/teklifler/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('@/lib/panel/teklifler/disa-aktar', () => ({ teklifDisaAktar: disaAktar }))
const taslak = vi.hoisted(() => vi.fn())
const arama = vi.hoisted(() => vi.fn())
vi.mock('@/lib/panel/teklifler/taslak-yazma', () => ({ manuelTaslakAc: taslak }))
vi.mock('@/lib/panel/teklifler/urun-arama', () => ({ urunAra: arama }))
const guncelle = vi.hoisted(() => vi.fn())
const surumOku = vi.hoisted(() => vi.fn())
vi.mock('@/lib/panel/teklifler/taslak-guncelle', () => ({ taslakGuncelle: guncelle, taslakSurumuOku: surumOku }))
const yetkililer = vi.hoisted(() => vi.fn())
const yerler = vi.hoisted(() => vi.fn())
vi.mock('@/lib/panel/teklifler/musteri-okuma', () => ({ yetkilileriOku: yetkililer, yerleriOku: yerler }))

const yetkiliEkleServis = vi.hoisted(() => vi.fn())
vi.mock('@/lib/panel/teklifler/yetkili-ekle', () => ({ yetkiliEkle: yetkiliEkleServis }))

const KIM = { oturumRolu: 'super_admin', kiraciId: 'k-1', benimId: 'ben-1' }

beforeEach(() => {
  sira.length = 0
  for (const f of [kapi, fabrika, cagiran, disaAktar, taslak, arama, guncelle, surumOku, yetkililer, yerler, yetkiliEkleServis]) f.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
  fabrika.mockImplementation(async () => {
    sira.push('istemci')
    return istemci
  })
  cagiran.mockResolvedValue(KIM)
  disaAktar.mockResolvedValue({ ok: true, dosyaAdi: 'teklifler.csv', icerik: 'x', satir: 1, kesildi: false })
})

describe('teklifCsvIndir', () => {
  it('kapı geçmezse hiçbir şey çalışmaz (süzgeç verilmiş olsa da)', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifCsvIndir('tr', { q: 'x' })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(cagiran).not.toHaveBeenCalled()
    expect(disaAktar).not.toHaveBeenCalled()
  })

  it('kapı istemciden ÖNCE çağrılır', async () => {
    await teklifCsvIndir('tr')
    expect(sira).toEqual(['kapi', 'istemci'])
  })

  it('rol, kiracı ve aktör belirteçtendir; süzgeç yorumlanmadan, HAM olarak servise geçer (doğrulama serviste)', async () => {
    const ham = { hizli: 'acik', q: 'Müşteri', tenant_id: 'baska-kiraci' }
    await teklifCsvIndir('tr', ham)
    const istek = disaAktar.mock.calls[0]?.[1] as { oturumRolu: string; kiraciId: string; aktorId: string; dil: string; suzgec: unknown }
    expect(disaAktar.mock.calls[0]?.[0]).toBe(istemci)
    expect(istek).toMatchObject({ oturumRolu: 'super_admin', kiraciId: 'k-1', aktorId: 'ben-1', dil: 'tr' })
    expect(istek.suzgec).toBe(ham)
  })

  it('süzgeç verilmezse undefined gider; bilinmeyen dil varsayılana düşer', async () => {
    await teklifCsvIndir('xx')
    const istek = disaAktar.mock.calls[0]?.[1] as { suzgec: unknown; dil: string }
    expect(istek.suzgec).toBeUndefined()
    expect(istek.dil).toBe('tr')
  })
})

describe('teklifSorumluAta / teklifSorumluAdaylari', () => {
  it('kapı geçmezse hiçbir şey çalışmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifSorumluAta(['11111111-1111-4111-8111-111111111111'], 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(teklifSorumluAdaylari()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('geçersiz kimlik RPC\'ye gitmeden dogrulama döner (kapı önce, istemci sonra)', async () => {
    const s = await teklifSorumluAta(['x'], 'y')
    expect(s).toMatchObject({ ok: false, kod: 'dogrulama' })
    expect(sira).toEqual(['kapi', 'istemci'])
  })

  it('kiracı belirteçte yoksa aday okuması sorgu atmadan olculemedi döner', async () => {
    cagiran.mockResolvedValue({ oturumRolu: 'admin', kiraciId: null, benimId: 'ben-1' })
    expect(await teklifSorumluAdaylari()).toEqual({ durum: 'olculemedi' })
  })
})

describe('teklifTaslakAc (STS-169)', () => {
  it('kapı geçmezse hiçbir şey çalışmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifTaslakAc({})).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(taslak).not.toHaveBeenCalled()
  })

  it('kapı önce, istemci sonra; yönetici için ham girdi çekirdeğe AYNEN gider (seçtiği sorumlu korunur) ve dönüş aynen döner', async () => {
    taslak.mockResolvedValue({ ok: true, id: '33333333-3333-4333-8333-333333333333' })
    const ham = { cari_id: 'x', kiraci: 'saldirgan', sorumlu_id: 'baskasi' }
    expect(await teklifTaslakAc(ham)).toEqual({ ok: true, id: '33333333-3333-4333-8333-333333333333' })
    expect(sira).toEqual(['kapi', 'istemci'])
    expect(taslak).toHaveBeenCalledWith(istemci, ham)
  })

  it('yönetici olmayan rolde istekteki sorumlu çağıranın kendi kimliğiyle DEĞİŞTİRİLİR (rol belirteçten)', async () => {
    cagiran.mockResolvedValue({ ...KIM, oturumRolu: 'sales' })
    taslak.mockResolvedValue({ ok: true, id: '33333333-3333-4333-8333-333333333333' })
    await teklifTaslakAc({ cari_id: 'x', sorumlu_id: 'baskasi' })
    expect(taslak).toHaveBeenCalledWith(istemci, { cari_id: 'x', sorumlu_id: 'ben-1' })
  })
})

describe('teklifTaslakGuncelle / teklifTaslakSurumu (STS-177)', () => {
  const SURUM = '2027-01-01T12:00:00.123456+00:00'

  it('kapı geçmezse hiçbir şey çalışmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifTaslakGuncelle({})).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(teklifTaslakSurumu('t')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(guncelle).not.toHaveBeenCalled()
    expect(surumOku).not.toHaveBeenCalled()
  })

  it('güncelle: kapı önce, istemci sonra; HAM girdi çekirdeğe AYNEN gider (sürüm metni dokunulmadan) ve dönüş aynen döner', async () => {
    guncelle.mockResolvedValue({ ok: true, id: 't-1', surum: SURUM })
    const ham = { teklif_id: 't-1', beklenen_surum: SURUM, baslik: { cari_id: 'saldirgan' }, kiraci: 'baska' }
    expect(await teklifTaslakGuncelle(ham)).toEqual({ ok: true, id: 't-1', surum: SURUM })
    expect(sira).toEqual(['kapi', 'istemci'])
    expect(guncelle).toHaveBeenCalledWith(istemci, ham)
    expect(cagiran).not.toHaveBeenCalled()
  })

  it('güncelle: çekirdeğin hata kodu sabit şekille aynen döner', async () => {
    guncelle.mockResolvedValue({ ok: false, kod: 'surum-eski' })
    expect(await teklifTaslakGuncelle({})).toEqual({ ok: false, kod: 'surum-eski' })
  })

  it('sürüm: kapı önce, kiracı YALNIZ belirteçten (imzada yok); teklif kimliği ham gider, sürüm metni aynen döner', async () => {
    surumOku.mockResolvedValue({ ok: true, surum: SURUM })
    expect(await teklifTaslakSurumu('t-1')).toEqual({ ok: true, surum: SURUM })
    expect(sira).toEqual(['kapi', 'istemci'])
    expect(surumOku).toHaveBeenCalledWith(istemci, 'k-1', 't-1')
  })

  it('sürüm: oturum ya da kiracı yoksa kiracı null gider (çekirdek yetkisiz döner)', async () => {
    cagiran.mockResolvedValue({ oturumRolu: null, kiraciId: null, benimId: null })
    surumOku.mockResolvedValue({ ok: false, kod: 'yetkisiz' })
    expect(await teklifTaslakSurumu('t-1')).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(surumOku).toHaveBeenCalledWith(istemci, null, 't-1')
  })
})

describe('teklifYetkilileri / teklifYerleri (STS-169)', () => {
  it('kapı geçmezse hiçbir şey çalışmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifYetkilileri('c')).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(teklifYerleri('p')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(yetkililer).not.toHaveBeenCalled()
    expect(yerler).not.toHaveBeenCalled()
  })

  it('kiracı yalnız belirteçten gelir; kimlik ham gider (doğrulama serviste)', async () => {
    yetkililer.mockResolvedValue({ durum: 'tamam', veri: [] })
    yerler.mockResolvedValue({ durum: 'tamam', veri: [] })
    expect(await teklifYetkilileri('cari-x')).toEqual({ durum: 'tamam', veri: [] })
    expect(await teklifYerleri('proje-x')).toEqual({ durum: 'tamam', veri: [] })
    expect(yetkililer).toHaveBeenCalledWith(istemci, 'k-1', 'cari-x')
    expect(yerler).toHaveBeenCalledWith(istemci, 'k-1', 'proje-x')
  })
})

describe('teklifUrunAra (STS-169)', () => {
  it('kapı geçmezse hiçbir şey çalışmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifUrunAra('lineo')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(arama).not.toHaveBeenCalled()
  })

  it('kiracı yalnız belirteçten gelir; yazı ham gider', async () => {
    arama.mockResolvedValue({ ok: true, urunler: [] })
    expect(await teklifUrunAra('lineo')).toEqual({ ok: true, urunler: [] })
    expect(arama).toHaveBeenCalledWith(istemci, 'k-1', 'lineo')
  })
})

describe('teklifYetkiliEkle', () => {
  it('kapı geçmezse istemci, kimlik ve servis hiç çalışmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifYetkiliEkle('c-1', { ad: 'A' })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(yetkiliEkleServis).not.toHaveBeenCalled()
  })

  it('kiracı YALNIZ belirteçten gelir; cari kimliği ve girdi HAM olarak servise geçer, sonuç aynen döner', async () => {
    yetkiliEkleServis.mockResolvedValue({ ok: true, yetkili: { id: 'y-1', ad: 'A', unvan: '', birincil: false } })
    const ham = { ad: 'A', tenant_id: 'baska-kiraci' }
    const s = await teklifYetkiliEkle('c-1', ham)
    expect(sira).toEqual(['kapi', 'istemci'])
    expect(yetkiliEkleServis).toHaveBeenCalledWith(istemci, 'k-1', 'c-1', ham)
    expect(s).toEqual({ ok: true, yetkili: { id: 'y-1', ad: 'A', unvan: '', birincil: false } })
  })
})
