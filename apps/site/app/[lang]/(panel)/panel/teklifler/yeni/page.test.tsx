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
vi.mock('../eylemler', () => ({ teklifTaslakAc: vi.fn(), teklifTaslakGuncelle: vi.fn(), teklifTaslakSurumu: vi.fn(), teklifUrunAra: vi.fn(), teklifYerleri: vi.fn(), teklifYetkilileri: vi.fn(), teklifCariOlustur: vi.fn(), teklifYetkiliEkle: vi.fn() }))
vi.mock('@/components/panel/teklifler/yeni-teklif', () => ({ YeniTeklif: () => null }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

function sifirla(): void {
  for (const f of [kapi, metinGozcusu, veriOku, istemci, kimlik]) f.mockReset()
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
    await expect(YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(veriOku).not.toHaveBeenCalled()
    const el = await YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    expect(el).toBeTruthy()
    // STS-177: ikinci Kaydet güncelleme eylemine, sürüm okuması sürüm eylemine bağlıdır (biri eksikse ekran ilk kayıttan sonra Kaydet'i kapalı tutar).
    const eylemler = (el.props as { eylemler: Record<string, unknown> }).eylemler
    expect(typeof eylemler.taslakGuncelle).toBe('function')
    expect(typeof eylemler.taslakSurumu).toBe('function')
    expect(metinGozcusu).toHaveBeenCalledWith('tr')
    expect(veriOku).toHaveBeenCalledWith(supabase, { id: 'u1' })
  })
})
