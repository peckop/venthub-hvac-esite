import { describe, expect, it, vi } from 'vitest'

import YeniTeklifSayfasi from './page'

/** Kapı sınaması (INV-YENI-SITE-PANEL-KAPI-1): kapı reddederse sözlük, okuma ve ekran hiç çalışmaz; dil geçersizse 404; geçerli dilde veri RLS'li istemciyle okunur. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const metinGozcusu = vi.hoisted(() => vi.fn())
const veriOku = vi.hoisted(() => vi.fn())
const istemci = vi.hoisted(() => vi.fn())
const kimlik = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/yetki/oturum', () => ({ dogrulanmisKimlik: kimlik }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemci }))
vi.mock('@/lib/panel/teklifler/yeni-metin', () => ({ yeniTeklifMetniDilden: metinGozcusu }))
vi.mock('@/lib/panel/teklifler/yeni-veri', () => ({ yeniTeklifVerisiOku: veriOku }))
const firmaOku = vi.hoisted(() => vi.fn())
const fiyatEylemi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/panel/ayar/firma-okuma', () => ({ firmaAyariniOku: firmaOku }))
vi.mock('../eylemler', () => ({ teklifTaslakAc: vi.fn(), teklifUrunAra: vi.fn(), teklifYerleri: vi.fn(), teklifYetkilileri: vi.fn(), teklifCariOlustur: vi.fn(), teklifYetkiliEkle: vi.fn(), teklifFiyatlariYenile: fiyatEylemi }))
vi.mock('@/components/panel/teklifler/yeni-teklif', () => ({ YeniTeklif: () => null }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

function sifirla(): void {
  for (const f of [kapi, metinGozcusu, veriOku, istemci, kimlik, firmaOku]) f.mockReset()
}

interface EkranProps {
  readonly belge: { readonly adres: string; readonly satici: Record<string, string> }
  readonly eylemler: { readonly fiyatlariYenile: unknown }
}

describe('YeniTeklifSayfasi', () => {
  it('kapı geçmezse sözlük, istemci ve veri okuması çalışmaz', async () => {
    sifirla()
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(metinGozcusu).not.toHaveBeenCalled()
    expect(istemci).not.toHaveBeenCalled()
    expect(veriOku).not.toHaveBeenCalled()
  })

  it('geçersiz dilde 404 (veri okunmaz); geçerli dilde veriyi okuyup ekranı çizer', async () => {
    sifirla()
    kapi.mockResolvedValue(undefined)
    metinGozcusu.mockReturnValue({ 'tk.yeni': 'Yeni teklif' })
    const supabase = { tag: 'rls' }
    istemci.mockResolvedValue(supabase)
    kimlik.mockResolvedValue({ id: 'u1' })
    veriOku.mockResolvedValue({ bugun: '2026-12-31' })
    firmaOku.mockResolvedValue({ durum: 'olculemedi' })
    await expect(YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(veriOku).not.toHaveBeenCalled()
    expect(firmaOku).not.toHaveBeenCalled()
    const el = await YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    expect(el).toBeTruthy()
    expect(metinGozcusu).toHaveBeenCalledWith('tr')
    expect(veriOku).toHaveBeenCalledWith(supabase, { id: 'u1' })
  })

  it('belge bağı: gömme sayfası adresi dilli panel yoludur, künye firma ayarından gelir; okunamazsa boş künye (uydurma yok); fiyat yenileme eylemi bağlıdır', async () => {
    sifirla()
    kapi.mockResolvedValue(undefined)
    metinGozcusu.mockReturnValue({})
    istemci.mockResolvedValue({ tag: 'rls' })
    kimlik.mockResolvedValue({ id: 'u1', app_metadata: { tenant_id: '11111111-1111-4111-8111-111111111111' } })
    veriOku.mockResolvedValue({ bugun: '2026-12-31' })
    firmaOku.mockResolvedValue({ durum: 'tamam', ayar: { firmaAdi: 'Venthub', ticaretUnvani: 'Venthub Ltd.', adres: 'Adres', vergiDairesi: 'VD', firmaTuru: 'sirket', vkn: '1', tckn: '', mersisNo: '2', ticaretSicilNo: '', telefon: '', eposta: '' } })
    const el = (await YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'tr' }) })) as { props: EkranProps }
    expect(firmaOku).toHaveBeenCalledWith({ tag: 'rls' }, '11111111-1111-4111-8111-111111111111')
    expect(el.props.belge.adres).toBe('/tr/panel/belge-onizle')
    expect(el.props.belge.satici).toMatchObject({ unvan: 'Venthub Ltd.', vkn: '1', adres: 'Adres' })
    expect(el.props.eylemler.fiyatlariYenile).toBe(fiyatEylemi)
    firmaOku.mockResolvedValue({ durum: 'yetkisiz' })
    const el2 = (await YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'en' }) })) as { props: EkranProps }
    expect(el2.props.belge.satici).toEqual({})
    expect(el2.props.belge.adres).toBe('/en/panel/belge-onizle')
  })
})
