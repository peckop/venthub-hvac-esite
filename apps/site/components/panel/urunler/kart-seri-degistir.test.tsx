import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'

import { urunKartiMetniDilden } from '@/app/[lang]/(panel)/panel/urunler/[kod]/metin-dilden'
import type { UrunKarti } from '@/lib/panel/urunler/kart-tipleri'
import type { EkleEylemi, KaydetEylemi } from '@/lib/panel/urunler/yazma-tipleri'
import type { SeriBagOkuma, SeriEkleEylemi, SeriYazmaSonucu, YeniSeriSecenekleri } from '@/lib/panel/urunler/yeni-seri-tipleri'

import { KartKabugu, type KartKabuguProps } from './kart-kabugu'

/**
 * URN-430: kayıtlı ürün kartında Seri değişimi. Yalnız elle eklenen (kaynak = panel) üründe seçilir ve "+ Yeni seri" açılır; katalog (UnoPIM) ürününde salt okunur kalır.
 * Seri değişince tür ve marka da değişir: özet bunu kayıttan ÖNCE gösterir. Sunucu eylemleri sahte (ağ yok).
 */
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => yonlendir, usePathname: () => '/tr/panel/urunler/FAN-1' }))

const DAMGA = '2026-12-24T22:15:03.123456+00:00'
const SERI_A = '22222222-2222-4222-8222-222222222222'
const SERI_B = '88888888-8888-4888-8888-888888888888'
const YENI_SERI_ID = '66666666-6666-4666-8666-666666666666'
const TUR_A = '44444444-4444-4444-8444-444444444444'
const TUR_B = '45454545-4545-4545-8545-454545454545'
const MARKA_A = '55555555-5555-4555-8555-555555555555'
const MARKA_B = '56565656-5656-4656-8656-565656565656'
const metin = urunKartiMetniDilden('tr')

const SECENEKLER: YeniSeriSecenekleri = {
  turler: { durum: 'tamam', turler: [{ deger: TUR_A, kod: 'axial-fans', ad: 'Aksiyel Fanlar', adEn: 'Axial Fans' }, { deger: TUR_B, kod: 'ducted', ad: 'Kanal Fanları', adEn: null }] },
  markalar: { durum: 'tamam', markalar: [{ deger: MARKA_A, ad: 'Vortice' }, { deger: MARKA_B, ad: 'Sodeca' }] },
}
const BAGLAR: SeriBagOkuma = { durum: 'tamam', baglar: { [SERI_A]: { kategoriId: TUR_A, markaId: MARKA_A }, [SERI_B]: { kategoriId: TUR_B, markaId: MARKA_B } } }

const kart = (ek: Partial<UrunKarti> = {}): UrunKarti => ({
  id: '33333333-3333-4333-8333-333333333333', sku: 'FAN-1', modelKodu: 'MK-1', adTr: 'Fan 1', adEn: null, kisaAciklamaTr: null, kisaAciklamaEn: null,
  maddeler: { bicim: 'dizi', maddeler: [] }, durum: 'yayinda', teklifModu: false, kdvOrani: 20, teslimGun: null, kaynak: 'panel', guncelleme: DAMGA, slugEn: 'fan-en',
  aileId: SERI_A, seriAd: 'Lineo', markaAd: 'Vortice', gorselSayisi: 0, turAdTr: 'Aksiyel Fanlar', turAdEn: 'Axial Fans', fiyat: null, teknik: [],
  ...ek,
})

const seriSonucu = (): Extract<SeriYazmaSonucu, { ok: true }> => ({ ok: true, islem: 'ekle', id: YENI_SERI_ID, kod: 'yeni-seri', ad: 'Yeni Seri', kategoriId: TUR_B, durum: 'taslak', guncelleme: DAMGA, markaId: MARKA_B, markaIslem: 'secili' })

function ciz(k: UrunKarti, o: { seriEkle?: Mock<SeriEkleEylemi>; kaydet?: Mock<KaydetEylemi>; seriDurumu?: 'tamam' | 'olculemedi' } = {}) {
  const seriEkle = o.seriEkle ?? vi.fn<SeriEkleEylemi>(async () => seriSonucu())
  const kaydet = o.kaydet ?? vi.fn<KaydetEylemi>(async () => ({ ok: true, islem: 'guncelle', sku: 'FAN-1', guncelleme: DAMGA }))
  const ekle = vi.fn<EkleEylemi>(async () => ({ ok: true, islem: 'ekle', sku: 'X', guncelleme: DAMGA }))
  const props: KartKabuguProps = {
    baslik: 'Fan 1', alt: 'alt', konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: 'Fan 1' }], yeni: false, eylemler: [], metin, ilkSekme: 'genel',
    form: { kart: k, kaynak: k.kaynak, dil: 'tr', seriler: [{ deger: SERI_A, ad: 'Lineo' }, { deger: SERI_B, ad: 'Kanalo' }], seriDurumu: o.seriDurumu ?? 'tamam', yeniSeri: SECENEKLER, seriBaglari: BAGLAR, kaydet, ekle, seriEkle },
    paneller: { gorsel: null, tedarik: null, iliski: null, agac: null, gecmis: null },
  }
  render(<KartKabugu {...props} />)
  return { seriEkle, kaydet }
}

const kaydetDugmesi = (): HTMLButtonElement => screen.getAllByRole('button', { name: /^Kaydet$/ })[0] as HTMLButtonElement
const ozet = (ad: 'tur' | 'marka'): string => document.querySelector(`[data-seri-ozet] [data-alan="${ad}"] dd`)?.textContent ?? ''
const alan = (ad: string): HTMLInputElement => document.querySelector(`[data-alan="${ad}"] input, [data-alan="${ad}"] select`) as HTMLInputElement
const seriSec = (ad: string): void => {
  fireEvent.click(screen.getByLabelText(/^Seri/))
  fireEvent.click(screen.getByRole('option', { name: ad }))
}

afterEach(() => cleanup())

describe('kayıtlı ürün: Seri değişimi (URN-430)', () => {
  it('elle eklenen üründe Seri seçilebilir; değişmediyse özet kartın kendi türü ve markasıdır, uyarı notu yok, Kaydet pasif', () => {
    ciz(kart())
    expect(alan('aile_id').disabled).toBe(false)
    expect([ozet('tur'), ozet('marka')]).toEqual(['Aksiyel Fanlar', 'Vortice'])
    expect(document.querySelector('[data-not="seri-degisir"]')).toBeNull()
    expect(kaydetDugmesi().disabled).toBe(true)
  })

  it('başka seri seçilince özet yeni türü ve markayı kayıttan ÖNCE gösterir; Kaydet yalnız aile_id gönderir (c)', async () => {
    const { kaydet, seriEkle } = ciz(kart())
    seriSec('Kanalo')
    expect([ozet('tur'), ozet('marka')]).toEqual(['Kanal Fanları', 'Sodeca'])
    expect(document.querySelector('[data-not="seri-degisir"]')).not.toBeNull()
    expect(kaydet).not.toHaveBeenCalled()
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(1))
    expect(kaydet).toHaveBeenCalledWith('FAN-1', DAMGA, { aile_id: SERI_B })
    expect(seriEkle).not.toHaveBeenCalled()
  })

  it('eski seriye dönünce değişiklik kalmaz (d): Kaydet pasif', () => {
    ciz(kart())
    seriSec('Kanalo')
    seriSec('Lineo')
    expect(kaydetDugmesi().disabled).toBe(true)
    expect(ozet('marka')).toBe('Vortice')
  })

  it('"+ Yeni seri": önce seri açılır, sonra ürün güncellemesi aile_id = açılan seri ile gider; özet yeni seçilen tür ve markayı gösterir', async () => {
    const { kaydet, seriEkle } = ciz(kart())
    seriSec('+ Yeni seri')
    fireEvent.change(alan('seri_ad'), { target: { value: 'Yeni Seri' } })
    fireEvent.change(alan('tur'), { target: { value: TUR_B } })
    fireEvent.change(alan('marka'), { target: { value: MARKA_B } })
    expect([ozet('tur'), ozet('marka')]).toEqual(['Kanal Fanları', 'Sodeca'])
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(1))
    expect(seriEkle).toHaveBeenCalledWith({ ad_tr: 'Yeni Seri', kategori_id: TUR_B, marka_id: MARKA_B, marka_ad: null, aciklama_tr: null })
    expect(kaydet).toHaveBeenCalledWith('FAN-1', DAMGA, { aile_id: YENI_SERI_ID })
  })

  it('"+ Yeni seri" seçilince Seri kutusunda "+ Yeni seri" yazar (şablon; "Seri seçin" kalmaz), listede tek satırdır; başka seri seçilince kutu o seriyi yazar', () => {
    ciz(kart())
    seriSec('+ Yeni seri')
    const kutu = screen.getByRole('combobox', { name: 'Seri' }) as HTMLInputElement
    expect(kutu.value).toBe('+ Yeni seri')
    expect(kutu.placeholder).toBe('+ Yeni seri')
    fireEvent.click(kutu)
    expect(screen.getAllByRole('option', { name: '+ Yeni seri' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('option', { name: 'Kanalo' }))
    expect((screen.getByRole('combobox', { name: 'Seri' }) as HTMLInputElement).value).toBe('Kanalo')
    expect(document.querySelector('[data-yeni-seri-blok]')).toBeNull()
  })

  it('bağ okunamadıysa özet "–" yazar (tahmin edilmez)', () => {
    const k = kart()
    ciz(k)
    cleanup()
    const props: KartKabuguProps = {
      baslik: 'Fan 1', alt: 'alt', konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: 'Fan 1' }], yeni: false, eylemler: [], metin, ilkSekme: 'genel',
      form: { kart: k, kaynak: 'panel', dil: 'tr', seriler: [{ deger: SERI_A, ad: 'Lineo' }, { deger: SERI_B, ad: 'Kanalo' }], seriDurumu: 'tamam', yeniSeri: SECENEKLER, seriBaglari: { durum: 'olculemedi' }, kaydet: vi.fn<KaydetEylemi>(), ekle: vi.fn<EkleEylemi>() },
      paneller: { gorsel: null, tedarik: null, iliski: null, agac: null, gecmis: null },
    }
    render(<KartKabugu {...props} />)
    seriSec('Kanalo')
    expect([ozet('tur'), ozet('marka')]).toEqual(['–', '–'])
  })

  it('sunucu Seri için alan hatası dönerse (başka kiracının serisi) Seri alanında görünür', async () => {
    const kaydet = vi.fn<KaydetEylemi>(async () => ({ ok: false, hata: { kod: 'dogrulama', alanlar: { aile_id: 'gecersiz' } } }))
    ciz(kart(), { kaydet })
    seriSec('Kanalo')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(document.querySelector('[data-alan="aile_id"]')?.textContent).toContain('Değer geçerli değil.'))
  })

  it('katalog (UnoPIM) ürününde Seri salt okunur kalır ve özet seçici çizilmez', () => {
    ciz(kart({ kaynak: 'unopim' }))
    expect(document.querySelector('[data-alan="aile_id"]')?.getAttribute('data-yazilabilir')).toBe('false')
    expect(document.querySelector('[data-seri-ozet]')).toBeNull()
    expect(screen.queryByRole('option', { name: 'Kanalo' })).toBeNull()
  })

  it('seri listesi okunamadıysa elle eklenen üründe de Seri salt okunur kalır', () => {
    ciz(kart(), { seriDurumu: 'olculemedi' })
    expect(alan('aile_id').disabled).toBe(true)
  })
})
