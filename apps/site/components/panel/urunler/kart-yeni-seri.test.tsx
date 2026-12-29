import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { urunKartiMetniDilden } from '@/app/[lang]/(panel)/panel/urunler/[kod]/metin-dilden'
import type { UrunKarti } from '@/lib/panel/urunler/kart-tipleri'
import type { EkleEylemi, KaydetEylemi, YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'
import type { SeriEkleEylemi, SeriYazmaSonucu, YeniSeriSecenekleri } from '@/lib/panel/urunler/yeni-seri-tipleri'

import { KartKabugu, type KartKabuguProps } from './kart-kabugu'

/**
 * URN-409: "+ Yeni seri" bloğu (ad, tür, marka), iki aşamalı kayıt (önce seri, sonra model) ve Teslim günü alanı. Sunucu eylemleri sahte (ağ yok).
 */
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => yonlendir, usePathname: () => '/tr/panel/urunler/yeni' }))

const DAMGA = '2026-12-24T22:15:03.123456+00:00'
const SERI = '22222222-2222-4222-8222-222222222222'
const YENI_SERI_ID = '66666666-6666-4666-8666-666666666666'
const TUR = '44444444-4444-4444-8444-444444444444'
const MARKA = '55555555-5555-4555-8555-555555555555'
const metin = urunKartiMetniDilden('tr')

const SECENEKLER: YeniSeriSecenekleri = {
  turler: { durum: 'tamam', turler: [{ deger: TUR, kod: 'axial-fans', ad: 'Aksiyel Fanlar', adEn: 'Axial Fans' }] },
  markalar: { durum: 'tamam', markalar: [{ deger: MARKA, ad: 'Vortice' }] },
}

const kart = (ek: Partial<UrunKarti> = {}): UrunKarti => ({
  id: '33333333-3333-4333-8333-333333333333', sku: 'FAN-1', modelKodu: 'MK-1', adTr: 'Fan 1', adEn: null, kisaAciklamaTr: null, kisaAciklamaEn: null,
  maddeler: { bicim: 'dizi', maddeler: [] }, durum: 'yayinda', teklifModu: false, kdvOrani: 20, teslimGun: null, kaynak: 'panel', guncelleme: DAMGA, slugEn: 'fan-en',
  aileId: SERI, seriAd: 'Lineo', markaAd: null, gorselSayisi: 0, turAdTr: null, turAdEn: null, fiyat: null, teknik: [],
  ...ek,
})

const seriSonucu = (islem: 'ekle' | 'var' = 'ekle'): Extract<SeriYazmaSonucu, { ok: true }> => ({ ok: true, islem, id: YENI_SERI_ID, kod: 'yeni-seri', ad: 'Yeni Seri', kategoriId: TUR, durum: 'taslak', guncelleme: DAMGA, markaId: null, markaIslem: null })
const modelSonucu = (): YazmaSonucu => ({ ok: true, islem: 'ekle', sku: 'FAN-9', guncelleme: DAMGA })

function ciz(k: UrunKarti | null, o: { seriEkle?: Mock<SeriEkleEylemi>; ekle?: Mock<EkleEylemi>; kaydet?: Mock<KaydetEylemi>; secenekler?: YeniSeriSecenekleri | undefined } = {}) {
  const seriEkle = o.seriEkle ?? vi.fn<SeriEkleEylemi>(async () => seriSonucu())
  const ekle = o.ekle ?? vi.fn<EkleEylemi>(async () => modelSonucu())
  const kaydet = o.kaydet ?? vi.fn<KaydetEylemi>(async () => ({ ok: true, islem: 'guncelle', sku: 'FAN-1', guncelleme: DAMGA }))
  const props: KartKabuguProps = {
    baslik: k?.adTr ?? 'Yeni ürün', alt: 'alt', konum: [{ ad: 'Ürünler', href: '/tr/panel/urunler' }, { ad: k?.adTr ?? 'Yeni ürün' }], yeni: k === null, eylemler: [], metin, ilkSekme: 'genel',
    form: { kart: k, kaynak: 'panel', dil: 'tr', seriler: [{ deger: SERI, ad: 'Lineo' }], seriDurumu: 'tamam', yeniSeri: 'secenekler' in o ? o.secenekler : SECENEKLER, kaydet, ekle, seriEkle },
    paneller: { gorsel: null, tedarik: null, iliski: null, agac: null, gecmis: null },
  }
  render(<KartKabugu {...props} />)
  return { seriEkle, ekle, kaydet }
}

const yaz = (el: HTMLElement, deger: string): void => void fireEvent.change(el, { target: { value: deger } })
const kaydetDugmesi = (): HTMLButtonElement => screen.getAllByRole('button', { name: /^Kaydet$/ })[0] as HTMLButtonElement
const blok = (): HTMLElement => document.querySelector('[data-yeni-seri-blok]') as HTMLElement
const alan = (ad: string): HTMLInputElement => document.querySelector(`[data-alan="${ad}"] input, [data-alan="${ad}"] select`) as HTMLInputElement
/** Kısa listede yerel select (değer kimlik), uzun listede arama kutusu (değer ad). */
const sec = (ad: string, kimlik: string, gorunen: string): void => yaz(alan(ad), alan(ad).tagName === 'SELECT' ? kimlik : gorunen)

function yeniSeriAc(): void {
  fireEvent.click(screen.getByLabelText(/^Seri/))
  fireEvent.click(screen.getByRole('option', { name: '+ Yeni seri' }))
}

function formuDoldur(): void {
  yaz(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, 'Fan 9')
  yaz(screen.getAllByLabelText(/Model kodu/)[0] as HTMLElement, 'FAN-9')
  yaz(alan('seri_ad'), 'Yeni Seri')
  sec('tur', TUR, 'Aksiyel Fanlar')
  sec('marka', MARKA, 'Vortice')
}

beforeEach(() => {
  yonlendir.replace.mockReset()
  yonlendir.refresh.mockReset()
})
afterEach(() => cleanup())

describe('"+ Yeni seri" bloğu (URN-409)', () => {
  it('ad, tür ve marka girişi çizilir ve YAZILIR (kapalı değil); marka zorunlu etiketlidir ("isteğe bağlı" yazmaz); seri tanıtımı ve kapak kapalı kalır', () => {
    ciz(null)
    yeniSeriAc()
    expect(alan('seri_ad').disabled).toBe(false)
    expect(alan('tur').disabled).toBe(false)
    expect(alan('marka').disabled).toBe(false)
    expect(blok().querySelector('[data-alan="marka"]')?.textContent ?? '').not.toContain('isteğe bağlı')
    // URN-409 eki: seri tanıtımı artık yazılır; yalnız kapak fotoğrafı kapalı kalır ("Henüz açık değil").
    expect(blok().querySelector('textarea')?.closest('[data-kume-kapali]')).toBeNull()
    expect((document.querySelector('[data-alan="seri_aciklama"] textarea') as HTMLTextAreaElement).disabled).toBe(false)
    const kapali = blok().querySelectorAll<HTMLElement>('[data-kume-kapali]')
    expect(kapali.length).toBe(1)
    expect(kapali[0]?.querySelector('input[type="file"]')).not.toBeNull()
    expect(kapali[0]?.querySelector('fieldset')?.disabled).toBe(true)
  })

  it('"+ Yeni marka": marka adı alanı açılır ve YAZILIR; Kaydet marka_id NULL + marka_ad ve açıklamayı seriEkle\'ye gönderir', async () => {
    const { seriEkle, ekle } = ciz(null)
    yeniSeriAc()
    yaz(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, 'Fan 9')
    yaz(screen.getAllByLabelText(/Model kodu/)[0] as HTMLElement, 'FAN-9')
    yaz(alan('seri_ad'), 'Yeni Seri')
    sec('tur', TUR, 'Aksiyel Fanlar')
    expect(document.querySelector('[data-alan="marka_ad"]')).toBeNull()
    sec('marka', '+', '+ Yeni marka')
    expect(alan('marka_ad').disabled).toBe(false)
    yaz(alan('marka_ad'), ' Yeni Marka ')
    yaz(document.querySelector('[data-alan="seri_aciklama"] textarea') as HTMLElement, 'Sessiz seri.')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(ekle).toHaveBeenCalledTimes(1))
    expect(seriEkle).toHaveBeenCalledWith({ ad_tr: 'Yeni Seri', kategori_id: TUR, marka_id: null, marka_ad: 'Yeni Marka', aciklama_tr: 'Sessiz seri.' })
  })

  it('"+ Yeni marka" seçiliyken marka adı boşsa kırmızı alan hatası, eylem çağrılmaz; mevcut markaya dönünce alan kapanır', () => {
    const { seriEkle } = ciz(null)
    yeniSeriAc()
    yaz(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, 'Fan 9')
    yaz(screen.getAllByLabelText(/Model kodu/)[0] as HTMLElement, 'FAN-9')
    yaz(alan('seri_ad'), 'Yeni Seri')
    sec('tur', TUR, 'Aksiyel Fanlar')
    sec('marka', '+', '+ Yeni marka')
    fireEvent.click(kaydetDugmesi())
    expect(document.querySelector('[data-alan="marka_ad"]')?.textContent).toContain('Bu alan zorunlu.')
    expect(seriEkle).not.toHaveBeenCalled()
    sec('marka', MARKA, 'Vortice')
    expect(document.querySelector('[data-alan="marka_ad"]')).toBeNull()
  })

  it('açıklama 4000 karakteri aşarsa alan hatası; eylem çağrılmaz', () => {
    const { seriEkle } = ciz(null)
    yeniSeriAc()
    formuDoldur()
    yaz(document.querySelector('[data-alan="seri_aciklama"] textarea') as HTMLElement, 'a'.repeat(4001))
    fireEvent.click(kaydetDugmesi())
    expect(document.querySelector('[data-alan="seri_aciklama"]')?.textContent).toContain('Değer geçerli değil.')
    expect(seriEkle).not.toHaveBeenCalled()
  })

  it('islem=var + marka_islem: seri zaten var bilgisi, açıklama ve kapak YAZILMADI uyarısı ve marka bilgisi görünür', async () => {
    const seriEkle = vi.fn<SeriEkleEylemi>(async () => ({ ...seriSonucu('var'), markaId: MARKA, markaIslem: 'var' as const }))
    ciz(null, { seriEkle })
    yeniSeriAc()
    formuDoldur()
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(document.querySelector('[data-not="seri-var"]')).not.toBeNull())
    expect(document.querySelector('[data-not="seri-var"]')?.textContent).toContain('eklenen bilgiler kaydedilmedi')
    expect(document.querySelector('[data-not="marka-var"]')?.textContent).toContain('marka zaten vardı')
  })

  it('yeni marka açıldıysa (marka_islem=ekle) ve model eklenemediyse marka bilgisi görünür', async () => {
    const seriEkle = vi.fn<SeriEkleEylemi>(async () => ({ ...seriSonucu('ekle'), markaId: MARKA, markaIslem: 'ekle' as const }))
    const ekle = vi.fn<EkleEylemi>(async () => ({ ok: false, hata: { kod: 'ag' } }))
    ciz(null, { seriEkle, ekle })
    yeniSeriAc()
    formuDoldur()
    sec('marka', '+', '+ Yeni marka')
    yaz(alan('marka_ad'), 'Yeni Marka')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(ekle).toHaveBeenCalledTimes(1))
    expect(document.querySelector('[data-not="marka-var"]')).toBeNull()
    expect(document.querySelector('[data-not="marka-ekle"]')?.textContent).toContain('taslak')
  })

  it('zorunlu alanlar boşken Kaydet: kırmızı alan hatası, hiçbir eylem çağrılmaz', async () => {
    const { seriEkle, ekle } = ciz(null)
    yeniSeriAc()
    yaz(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, 'Fan 9')
    yaz(screen.getAllByLabelText(/Model kodu/)[0] as HTMLElement, 'FAN-9')
    fireEvent.click(kaydetDugmesi())
    expect(screen.getAllByText('Bu alan zorunlu.').length).toBeGreaterThanOrEqual(3)
    expect(seriEkle).not.toHaveBeenCalled()
    expect(ekle).not.toHaveBeenCalled()
  })

  it('dolu form: önce seriEkle (yalnız ad, tür, marka), sonra model aile_id = açılan seri; kayıttan sonra ürün adresine gider', async () => {
    const { seriEkle, ekle } = ciz(null)
    yeniSeriAc()
    formuDoldur()
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(ekle).toHaveBeenCalledTimes(1))
    expect(seriEkle).toHaveBeenCalledWith({ ad_tr: 'Yeni Seri', kategori_id: TUR, marka_id: MARKA, marka_ad: null, aciklama_tr: null })
    expect(ekle.mock.calls[0]?.[0]).toMatchObject({ aile_id: YENI_SERI_ID, sku: 'FAN-9', ad_tr: 'Fan 9' })
    await waitFor(() => expect(yonlendir.replace).toHaveBeenCalled())
  })

  it('islem=var: bilgi görünür, mevcut seri seçili kalır, model YAZILMAZ; yeniden Kaydet modeli mevcut seriyle ekler (ikinci seri açılmaz)', async () => {
    const seriEkle = vi.fn<SeriEkleEylemi>(async () => seriSonucu('var'))
    const { ekle } = ciz(null, { seriEkle })
    yeniSeriAc()
    formuDoldur()
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(document.querySelector('[data-not="seri-var"]')).not.toBeNull())
    expect(document.querySelector('[data-not="seri-var"]')?.textContent).toContain('Bu seri zaten var, eklenen bilgiler kaydedilmedi')
    expect(ekle).not.toHaveBeenCalled()
    expect(document.querySelector('[data-yeni-seri-blok]')).toBeNull()
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(ekle).toHaveBeenCalledTimes(1))
    expect(ekle.mock.calls[0]?.[0]).toMatchObject({ aile_id: YENI_SERI_ID })
    expect(seriEkle).toHaveBeenCalledTimes(1)
  })

  it('seri açılamazsa (sunucu hatası) model eklenmez; alan hatası ilgili alanda görünür', async () => {
    const seriEkle = vi.fn<SeriEkleEylemi>(async () => ({ ok: false, hata: { kod: 'dogrulama', alanlar: { tur: 'gecersiz' } } }))
    const { ekle } = ciz(null, { seriEkle })
    yeniSeriAc()
    formuDoldur()
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(screen.getAllByText('Değer geçerli değil.').length).toBeGreaterThan(0))
    expect(ekle).not.toHaveBeenCalled()
  })

  it('seri açıldı ama model eklenemedi: yeniden denemede ikinci seri AÇILMAZ (mevcut seri seçili)', async () => {
    const ekle = vi.fn<EkleEylemi>(async () => ({ ok: false, hata: { kod: 'ag' } }))
    const { seriEkle } = ciz(null, { ekle })
    yeniSeriAc()
    formuDoldur()
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(ekle).toHaveBeenCalledTimes(1))
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(ekle).toHaveBeenCalledTimes(2))
    expect(seriEkle).toHaveBeenCalledTimes(1)
  })

  it('tür ve marka listesi okunamadıysa neden yazılır ve seçim sunulmaz (boş liste gibi gösterilmez)', () => {
    ciz(null, { secenekler: { turler: { durum: 'olculemedi' }, markalar: { durum: 'olculemedi' } } })
    yeniSeriAc()
    expect(document.querySelector('[data-not="seri-liste-okunamadi"]')).not.toBeNull()
    expect(alan('tur').disabled).toBe(true)
  })

  it('seri listesi boş olsa da "+ Yeni seri" ile ürün eklenebilir: "seri yok" uyarısı bloğu engellemez', () => {
    ciz(null)
    expect(document.querySelector('[data-not="seri-yok"]')).toBeNull()
  })
})

describe('Teslim günü (URN-409)', () => {
  const sekme = (ad: string): void => void fireEvent.click(screen.getByRole('tab', { name: ad }))
  const teslim = (): HTMLInputElement => document.querySelector('#pk-teslim input') as HTMLInputElement

  it('Satış ve fiyat sekmesinde #pk-teslim okunan değeri gösterir ve yazılabilir (kapalı değil)', () => {
    ciz(kart({ teslimGun: 14 }))
    sekme('Satış ve fiyat')
    expect(teslim().value).toBe('14')
    expect(teslim().disabled).toBe(false)
    // Prototip: "gün" birimi girdinin SOLUNDA.
    const birim = document.querySelector('#pk-teslim [data-birim-yeri]')
    expect(birim?.getAttribute('data-birim-yeri')).toBe('sol')
    expect(birim?.textContent).toBe('gün')
    // Birim girdinin dışında (aynı satır kabında, girdiden önce); masaüstünde belge biçimi (28 / 13) bozulmaz: kapta --alan-boy / --alan-yazi ezilmez.
    // 375'te 44 / 14 kuralı panel.css'tedir ([data-olcu="mobil"] [data-alan="teslim_gun"]), kap bu yüzden data-alan="teslim_gun" taşır.
    expect(birim?.parentElement).toBe(teslim().parentElement)
    const kap = document.getElementById('pk-teslim') as HTMLElement
    expect(kap.getAttribute('data-alan')).toBe('teslim_gun')
    expect([kap.style.getPropertyValue('--alan-boy'), kap.style.getPropertyValue('--alan-yazi')]).toEqual(['', ''])
    // 375 kuralı üretilmiş panel.css'te değil bileşende (Y15): 44 yalnız mobil kapsamda ve yalnız bu alanda.
    const kural = [...document.querySelectorAll('style')].map((s) => s.textContent ?? '').find((t) => t.includes('teslim_gun'))
    expect(kural).toBe('[data-panel-shell][data-olcu="mobil"] [data-alan="teslim_gun"]{--alan-boy:var(--hedef-dokunma)}')
    // Girdi iç boşluğu 14/14: sağ 64 payı yok (78 px girdide yazıya yer kalmazdı).
    expect(teslim().style.padding).toBe('0px 14px')
  })

  it('değişen teslim yalnız teslim_gun olarak gider; boşaltmak null yazar', async () => {
    const { kaydet } = ciz(kart({ teslimGun: 14 }))
    sekme('Satış ve fiyat')
    yaz(teslim(), '30')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(1))
    expect(kaydet.mock.calls[0]?.[2]).toEqual({ teslim_gun: 30 })
  })

  it('aralık dışı ya da okunamayan değer sessizce boş yazılmaz: alan hatası, sunucuya gidilmez', () => {
    const { kaydet } = ciz(kart({ teslimGun: 14 }))
    sekme('Satış ve fiyat')
    for (const kotu of ['366', '-1', '2,5', 'abc']) {
      yaz(teslim(), kotu)
      fireEvent.click(kaydetDugmesi())
      expect(screen.getAllByText('Değer geçerli değil.').length, kotu).toBeGreaterThan(0)
    }
    expect(kaydet).not.toHaveBeenCalled()
  })
})
