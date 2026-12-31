import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BELGE_OLAYI, type BelgePenceresiIstegi } from '@/lib/panel/teklifler/belge-onizleme'
import type { Okuma, YerOzeti, YetkiliOzeti } from '@/lib/panel/teklifler/musteri-okuma'
import type { TaslakSonucu } from '@/lib/panel/teklifler/taslak-yazma'
import type { FiyatYenilemeOkuma } from '@/lib/panel/teklifler/urun-arama'
import { yeniTeklifMetniDilden } from '@/lib/panel/teklifler/yeni-metin'
import type { YeniTeklifVerisi } from '@/lib/panel/teklifler/yeni-veri'

import { YeniTeklif } from './yeni-teklif'
import type { YeniTeklifBelgeBagi, YeniTeklifEylemleri } from './yeni-teklif-tipler'

/**
 * STS-172 dilim 1+2: Önizle, Kaydet ve yazdır, Fiyatları listeden yenile. Ağ yok; sunucu eylemleri sahte, belge penceresi olayı dinlenir.
 */
const T = yeniTeklifMetniDilden('tr')
const M = (a: string): string => T[a] ?? ''
const CARI = '11111111-1111-4111-8111-111111111111'
const YETKILI = '22222222-2222-4222-8222-222222222222'
const URUN = '33333333-3333-4333-8333-333333333333'
const ID = '44444444-4444-4444-8444-444444444444'
const BEN = '55555555-5555-4555-8555-555555555555'
const BELGE: YeniTeklifBelgeBagi = { adres: '/tr/panel/belge-onizle', satici: { unvan: 'Venthub Ltd.' } }

function veri(): YeniTeklifVerisi {
  return {
    cariler: { durum: 'tamam', veri: [{ id: CARI, kod: 'C-1', unvan: 'Deneme Mekanik', para: 'TRY', uyari: null }] },
    projeler: { durum: 'tamam', veri: [] },
    kurlar: { durum: 'tamam', veri: { USD: 40, EUR: null } },
    adaylar: { durum: 'tamam', adaylar: [{ id: BEN, ad: 'Ben' }] },
    kullanici: { id: BEN, ad: 'Ben', yonetici: false, maliyetYetkisi: false },
    bugun: '2026-12-31',
  }
}

function eylemler(taslak?: (g: unknown) => Promise<TaslakSonucu>, fiyat?: (idler: readonly string[]) => Promise<FiyatYenilemeOkuma>) {
  const ac = vi.fn(taslak ?? (async () => ({ ok: true as const, id: ID })))
  const yenile = vi.fn(fiyat ?? (async (): Promise<FiyatYenilemeOkuma> => ({ ok: true, fiyatlar: { [URUN]: 250 } })))
  const yetkililer = async (): Promise<Okuma<readonly YetkiliOzeti[]>> => ({ durum: 'tamam', veri: [{ id: YETKILI, ad: 'Ayşe', unvan: '', birincil: true }] })
  const yerleri = async (): Promise<Okuma<readonly YerOzeti[]>> => ({ durum: 'tamam', veri: [] })
  const urunAra: YeniTeklifEylemleri['urunAra'] = async () => ({ ok: true, urunler: [{ id: URUN, ad: 'Lineo 60', kod: 'LN-60', marka: 'V', fiyat: 100, kdv: 20, stok: 3 }] })
  const e: YeniTeklifEylemleri = { urunAra, taslakAc: ac, fiyatlariYenile: yenile, yetkilileri: yetkililer, yerleri }
  return { e, ac, yenile }
}

const olaylar: BelgePenceresiIstegi[] = []
const dinle = (ev: Event): void => {
  olaylar.push((ev as CustomEvent<BelgePenceresiIstegi>).detail)
}

beforeEach(() => {
  olaylar.length = 0
  window.addEventListener(BELGE_OLAYI, dinle)
})
afterEach(() => {
  window.removeEventListener(BELGE_OLAYI, dinle)
  cleanup()
})

function genislik(px: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })
}

function cariSec(): void {
  const kutu = screen.getAllByRole('combobox').find((k) => k.tagName === 'INPUT') as HTMLElement
  fireEvent.click(kutu)
  fireEvent.keyDown(kutu, { key: 'ArrowDown' })
  fireEvent.keyDown(kutu, { key: 'Enter' })
}

async function urunEkle(): Promise<void> {
  fireEvent.change(screen.getByLabelText(M('tk.hizli-ipucu')), { target: { value: 'lineo' } })
  const secenek = await screen.findByText('Lineo 60', {}, { timeout: 3000 })
  fireEvent.mouseDown(secenek)
  fireEvent.click(secenek)
}

const komut = (id: string, kap: HTMLElement): HTMLElement | null => kap.querySelector(`[data-serit-komut="${id}"]`)
const pasifMi = (b: HTMLElement | null): boolean => b !== null && (b.getAttribute('aria-disabled') === 'true' || (b as HTMLButtonElement).disabled)

/** Masaüstü: "Fiyatları listeden yenile" şerit komutudur (jsdom'da ölçü yok: şeritte taşma yoktur; dar gerçek ekranda şerit onu "Diğer işlemler"e taşır). */
function fiyatDugmesi(): HTMLElement {
  const d = document.querySelector<HTMLElement>('[data-serit-komut="fiyat-yenile"]')
  if (d === null) throw new Error('fiyat-yenile komutu yok')
  return d
}

describe('Önizle (masaüstü)', () => {
  it('belge bağı yoksa Önizle ve Kaydet ve yazdır pasiftir, olay gitmez', async () => {
    genislik(1366)
    const { e } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    expect(pasifMi(komut('onizle', container))).toBe(true)
    expect(pasifMi(komut('kaydet-yazdir', container))).toBe(true)
    fireEvent.click(komut('onizle', container) as HTMLElement)
    expect(olaylar).toHaveLength(0)
  })

  it('cari ve kalemle Önizle KAYDETMEDEN belge penceresini ekrandaki veriyle açar (gömme adresi, yazdırma yok)', async () => {
    genislik(1366)
    const { e, ac } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    fireEvent.click(komut('onizle', container) as HTMLElement)
    expect(olaylar).toHaveLength(1)
    const o = olaylar[0]
    expect(o?.href).toBe('/tr/panel/belge-onizle?tur=teklif&surum=4&gom=1')
    expect(o?.tur).toBe('teklif')
    expect(o?.ad).toBe(M('tk.onizle'))
    expect(o?.veri.alici.unvan).toBe('Deneme Mekanik')
    expect(o?.veri.satici.unvan).toBe('Venthub Ltd.')
    expect(o?.veri.durum).toBe('taslak')
    expect(o?.veri.kalemler).toMatchObject([{ ad: 'Lineo 60', miktar: 1, fiyat: 100, kdv: 20 }])
    expect(ac).not.toHaveBeenCalled()
  })

  it('cari seçilmemişse pencere AÇILMAZ ve alan hatası çıkar', async () => {
    genislik(1366)
    const { e } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    await urunEkle()
    fireEvent.click(komut('onizle', container) as HTMLElement)
    expect(olaylar).toHaveLength(0)
    expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0)
  })
})

describe('Kaydet ve yazdır (masaüstü)', () => {
  it('kayıt başarılıysa belge penceresi YAZDIR istekli açılır ve belge KAYIT ÖNCESİ ekran verisini taşır (ekran sıfırlansa da)', async () => {
    genislik(1366)
    const { e, ac } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    fireEvent.click(komut('kaydet-yazdir', container) as HTMLElement)
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(olaylar).toHaveLength(1))
    expect(olaylar[0]?.href).toBe('/tr/panel/belge-onizle?tur=teklif&surum=4&gom=1&yazdir=1')
    expect(olaylar[0]?.veri.alici.unvan).toBe('Deneme Mekanik')
    expect(olaylar[0]?.veri.kalemler).toHaveLength(1)
    expect(await screen.findByText(new RegExp(M('yen.kaydedildi')))).toBeTruthy()
  })

  it('kayıt BAŞARISIZSA yazdırma açılmaz ve hata iletisi çıkar; girdi korunur', async () => {
    genislik(1366)
    const { e, ac } = eylemler(async () => ({ ok: false, kod: 'dogrulama' }))
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    fireEvent.click(komut('kaydet-yazdir', container) as HTMLElement)
    expect(await screen.findByText(M('yen.hata-dogrulama'))).toBeTruthy()
    expect(ac).toHaveBeenCalledTimes(1)
    expect(olaylar).toHaveLength(0)
    expect(screen.getByText('Lineo 60')).toBeTruthy()
  })

  it('ağ hatasında (fırlatma) da yazdırma açılmaz; çift tıklama TEK kayıt ve TEK pencere', async () => {
    genislik(1366)
    const { e: e0, ac: ac0 } = eylemler(async () => {
      throw new Error('ag')
    })
    const { container, unmount } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e0} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    fireEvent.click(komut('kaydet-yazdir', container) as HTMLElement)
    expect(await screen.findByText(M('yen.hata-ag'))).toBeTruthy()
    expect(ac0).toHaveBeenCalledTimes(1)
    expect(olaylar).toHaveLength(0)
    unmount()

    let bitir: (s: TaslakSonucu) => void = () => undefined
    const { e, ac } = eylemler(() => new Promise<TaslakSonucu>((coz) => { bitir = coz }))
    const r = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    const dugme = komut('kaydet-yazdir', r.container) as HTMLElement
    fireEvent.click(dugme)
    fireEvent.click(dugme)
    fireEvent.click(komut('kaydet-yazdir', r.container) as HTMLElement)
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    bitir({ ok: true, id: ID })
    await waitFor(() => expect(olaylar).toHaveLength(1))
    expect(ac).toHaveBeenCalledTimes(1)
  })
})

describe('Fiyatları listeden yenile', () => {
  const girdiDegerleri = (kap: HTMLElement): string[] => Array.from(kap.querySelectorAll('input')).map((i) => i.value)

  it('masaüstü: güncel liste fiyatı kaleme yazılır, bilgi iletisi çıkar; çağrı yalnız ürün kimliklerini taşır', async () => {
    genislik(1366)
    const { e, yenile } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    expect(girdiDegerleri(container)).not.toContain('250')
    fireEvent.click(fiyatDugmesi())
    await waitFor(() => expect(girdiDegerleri(container)).toContain('250'))
    expect(yenile).toHaveBeenCalledTimes(1)
    expect(yenile).toHaveBeenCalledWith([URUN])
    expect((await screen.findByText(/1 kalemin fiyatı listeden yenilendi/)).getAttribute('role')).toBe('status')
  })

  it('liste fiyatı olmayan kalemde mevcut fiyat KORUNUR ve "fiyat yok" uyarısı çıkar', async () => {
    genislik(1366)
    const { e } = eylemler(undefined, async () => ({ ok: true, fiyatlar: {} }))
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    fireEvent.click(fiyatDugmesi())
    const uyari = await screen.findByText(/1 kalemde liste fiyatı yok; mevcut fiyat korundu/)
    expect(uyari.getAttribute('role')).toBe('alert')
    expect(girdiDegerleri(container)).toContain('100')
  })

  it('okuma hatasında fiyatlar değişmez ve ileti çıkar (yetkisiz ayrı ileti)', async () => {
    genislik(1366)
    const { e } = eylemler(undefined, async () => ({ ok: false, kod: 'okunamadi' }))
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    fireEvent.click(fiyatDugmesi())
    expect(await screen.findByText(M('yen.fiyat-yenile-hata'))).toBeTruthy()
    expect(girdiDegerleri(container)).toContain('100')
    cleanup()
    const y = eylemler(undefined, async () => ({ ok: false, kod: 'yetkisiz' }))
    const r2 = render(<YeniTeklif metin={T} veri={veri()} eylemler={y.e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    fireEvent.click(fiyatDugmesi())
    expect(await screen.findByText(M('yen.fiyat-yenile-yetkisiz'))).toBeTruthy()
    expect(girdiDegerleri(r2.container)).toContain('100')
  })

  it('kalem yokken pasiftir; çağrı yapılmaz', async () => {
    genislik(1366)
    const { e, yenile } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    const bos = fiyatDugmesi()
    expect(pasifMi(bos)).toBe(true)
    fireEvent.click(bos)
    expect(yenile).not.toHaveBeenCalled()
  })

  it('çift tıklama TEK çağrıdır (bekleyen okuma kilidi)', async () => {
    genislik(1366)
    let bitir: (s: FiyatYenilemeOkuma) => void = () => undefined
    const { e, yenile } = eylemler(undefined, () => new Promise<FiyatYenilemeOkuma>((coz) => { bitir = coz }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    fireEvent.click(fiyatDugmesi())
    fireEvent.click(fiyatDugmesi())
    await waitFor(() => expect(yenile).toHaveBeenCalledTimes(1))
    bitir({ ok: true, fiyatlar: { [URUN]: 250 } })
    await screen.findByText(/1 kalemin fiyatı listeden yenilendi/)
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it('belge parası USD iken liste (TL) fiyatı kurla belge parasına çevrilir', async () => {
    genislik(1366)
    const { e } = eylemler(undefined, async () => ({ ok: true, fiyatlar: { [URUN]: 1000 } }))
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    await screen.findByRole('button', { name: M('yen.kaydet') })
    cariSec()
    await urunEkle()
    fireEvent.change(screen.getByLabelText(M('tk.a-para')), { target: { value: 'USD' } })
    fireEvent.click(fiyatDugmesi())
    await waitFor(() => expect(girdiDegerleri(container)).toContain('25'))
  })
})

describe('telefon ⋯ menüsü (375)', () => {
  function cariSecTelefon(): void {
    fireEvent.click(document.querySelector('[data-yeni-musteri-karti]') as HTMLElement)
    cariSec()
    fireEvent.click(screen.getByRole('button', { name: M('tk.tamam') }))
  }
  async function hazirla(ui: ReactElement): Promise<void> {
    genislik(375)
    render(ui)
    await waitFor(() => expect(document.querySelector('[data-yeni-diger-menu]')).not.toBeNull())
    cariSecTelefon()
    await urunEkle()
  }
  const menu = (): void => {
    fireEvent.click(document.querySelector('[data-yeni-diger-menu]') as HTMLElement)
  }
  const oge = (ad: string): HTMLElement => screen.getByRole('menuitem', { name: ad })

  it('Önizle, Kaydet ve yazdır ve Fiyatları listeden yenile etkin; Hizmet/diğer kalem pasif kalır', async () => {
    const { e } = eylemler()
    await hazirla(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    menu()
    expect(pasifMi(oge(M('tk.onizle')))).toBe(false)
    expect(pasifMi(oge(M('tk.kaydet-yazdir')))).toBe(false)
    expect(pasifMi(oge(M('tk.fy-hepsi')))).toBe(false)
    expect(pasifMi(oge(M('tk.serbest-ekle')))).toBe(true)
    expect(pasifMi(oge(M('yns.masraf-ekle')))).toBe(true)
    fireEvent.click(oge(M('tk.onizle')))
    expect(olaylar).toHaveLength(1)
    expect(olaylar[0]?.href).toBe('/tr/panel/belge-onizle?tur=teklif&surum=4&gom=1')
  })

  it('Kaydet ve yazdır telefon menüsünden kaydeder ve yazdırma pencere olayını yollar; belge bağı yoksa pasif', async () => {
    const { e, ac } = eylemler()
    await hazirla(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    menu()
    fireEvent.click(oge(M('tk.kaydet-yazdir')))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(olaylar).toHaveLength(1))
    expect(olaylar[0]?.href).toContain('&yazdir=1')
    cleanup()
    const y = eylemler()
    await hazirla(<YeniTeklif metin={T} veri={veri()} eylemler={y.e} listeAdresi="/x" />)
    menu()
    expect(pasifMi(oge(M('tk.kaydet-yazdir')))).toBe(true)
    expect(pasifMi(oge(M('tk.onizle')))).toBe(true)
  })

  it('Fiyatları listeden yenile telefon menüsünden fiyatı günceller', async () => {
    const { e, yenile } = eylemler()
    await hazirla(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" belge={BELGE} />)
    menu()
    fireEvent.click(oge(M('tk.fy-hepsi')))
    await waitFor(() => expect(yenile).toHaveBeenCalledTimes(1))
    expect(await screen.findByText(/1 kalemin fiyatı listeden yenilendi/)).toBeTruthy()
  })
})
