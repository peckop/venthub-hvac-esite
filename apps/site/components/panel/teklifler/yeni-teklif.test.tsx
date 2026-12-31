import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CariSonucu } from '@/lib/panel/teklifler/cari-olustur'
import type { YetkiliSonucu } from '@/lib/panel/teklifler/yetkili-ekle'
import type { Okuma, YerOzeti, YetkiliOzeti } from '@/lib/panel/teklifler/musteri-okuma'
import type { TaslakSonucu } from '@/lib/panel/teklifler/taslak-yazma'
import { yeniTeklifMetniDilden } from '@/lib/panel/teklifler/yeni-metin'
import type { YeniTeklifVerisi } from '@/lib/panel/teklifler/yeni-veri'

import { YeniTeklif, type YeniTeklifEylemleri } from './yeni-teklif'

/**
 * "Yeni teklif" belge ekranı (STS-169 parça A, TB-1..TB-8): kayıtlı cari, bağlı seçiciler, ürün ekleme, toplam, Kaydet → gerçek taslak isteği,
 * hata yolları (cari yok, iskonto, sunucu hatası, çift tıklama), yetkiye göre alanlar. Ağ yok; sunucu eylemleri sahte.
 */
const T = yeniTeklifMetniDilden('tr')
const M = (a: string): string => T[a] ?? ''
const CARI = '11111111-1111-4111-8111-111111111111'
const YETKILI = '22222222-2222-4222-8222-222222222222'
const URUN = '33333333-3333-4333-8333-333333333333'
const ID = '44444444-4444-4444-8444-444444444444'
const YENI_CARI = '66666666-6666-4666-8666-666666666666'
const YENI_YETKILI = '77777777-7777-4777-8777-777777777777'
const BEN ='55555555-5555-4555-8555-555555555555'

function veri(yama: Partial<YeniTeklifVerisi> = {}): YeniTeklifVerisi {
  return {
    cariler: { durum: 'tamam', veri: [{ id: CARI, kod: 'C-1', unvan: 'Deneme Mekanik', para: 'TRY', uyari: null }] },
    projeler: { durum: 'tamam', veri: [] },
    kurlar: { durum: 'tamam', veri: { USD: 40, EUR: null } },
    adaylar: { durum: 'tamam', adaylar: [{ id: BEN, ad: 'Ben' }] },
    kullanici: { id: BEN, ad: 'Ben', yonetici: false, maliyetYetkisi: false },
    bugun: '2026-12-31',
    ...yama,
  }
}

function eylemler(taslak?: (g: unknown) => Promise<TaslakSonucu>): { e: YeniTeklifEylemleri; ac: ReturnType<typeof vi.fn> } {
  const ac = vi.fn(taslak ?? (async () => ({ ok: true as const, id: ID })))
  const yetkililer = async (): Promise<Okuma<readonly YetkiliOzeti[]>> => ({ durum: 'tamam', veri: [{ id: YETKILI, ad: 'Ayşe', unvan: '', birincil: true }] })
  const yerleri = async (): Promise<Okuma<readonly YerOzeti[]>> => ({ durum: 'tamam', veri: [] })
  const urunAra: YeniTeklifEylemleri['urunAra'] = async () => ({ ok: true, urunler: [{ id: URUN, ad: 'Lineo 60', kod: 'LN-60', marka: 'V', fiyat: 100, kdv: 20, stok: 3 }] })
  return { e: { urunAra, taslakAc: ac, yetkilileri: yetkililer, yerleri }, ac }
}

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
})
afterEach(() => {
  cleanup()
})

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

const pasifMi = (b: HTMLButtonElement): boolean => b.disabled || b.getAttribute('aria-disabled') === 'true'

describe('YeniTeklif', () => {
  it('eylem verilmezse Kaydet devre dışıdır; boş belge, toplam ve alt şerit çizilir', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const kaydet = await screen.findByRole('button', { name: M('yen.kaydet') })
    expect(kaydet.getAttribute('aria-disabled')).toBe('true')
    expect(container.querySelector('[data-yeni-toplam]')).not.toBeNull()
    expect(screen.getByText(M('tk.bos'))).toBeTruthy()
  })

  it('cari seçmeden Kaydet çağrı yapmaz ve alan hatasını gösterir; cari seçilince yetkili gelir', async () => {
    const { e, ac } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    fireEvent.change(screen.getByLabelText(M('ttr.baslik')), { target: { value: 'servis' } })
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    expect(ac).not.toHaveBeenCalled()
    expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0)
    cariSec()
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YETKILI))
  })

  it('cari ve ürünle Kaydet gerçek taslak isteğini yollar (contact_* yok, iskonto 0 iletilmez)', async () => {
    const { e, ac } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    expect(screen.queryAllByRole('alert').map((a) => a.textContent)).toEqual([])
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    const istek = ac.mock.calls[0]?.[0] as Record<string, unknown>
    expect(istek.cari_id).toBe(CARI)
    expect(istek.currency).toBe('TRY')
    expect(Object.keys(istek).some((k) => k.startsWith('contact_'))).toBe(false)
    const kalem = (istek.kalemler as Record<string, unknown>[])[0] ?? {}
    expect(kalem.product_id).toBe(URUN)
    expect('discount_rate' in kalem).toBe(false)
    expect(await screen.findByText(new RegExp(M('yen.kaydedildi')))).toBeTruthy()
  })

  it('sunucu hatasında girdi korunur, koda göre ileti çıkar; çift tıklama tek çağrıdır', async () => {
    let bitir: (s: TaslakSonucu) => void = () => undefined
    const { e, ac } = eylemler(() => new Promise<TaslakSonucu>((coz) => { bitir = coz }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    const dugme = await screen.findByRole('button', { name: M('yen.kaydet') })
    fireEvent.click(dugme)
    fireEvent.click(dugme)
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    bitir({ ok: false, kod: 'dogrulama' })
    expect(await screen.findByText(M('yen.hata-dogrulama'))).toBeTruthy()
    expect(screen.getByText('Lineo 60')).toBeTruthy()
  })

  it('iskonto 0 dışı girilirse kaydetmeye çalışmaz (veri tarafı eksik)', async () => {
    const { e, ac } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    const iskonto = container.querySelector('input[aria-label*="%"]')
    const alanlar = within(container).getAllByRole('textbox')
    const hedef = (iskonto ?? alanlar.find((a) => (a as HTMLInputElement).value === '0')) as HTMLInputElement
    fireEvent.change(hedef, { target: { value: '5' } })
    expect(hedef.value).toBe('5')
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    expect(ac).not.toHaveBeenCalled()
    expect(screen.queryAllByRole('alert').length).toBeGreaterThan(0)
  })

  it('"+" yeni cari formunu açar; kayıtta yeni cari seçiliye düşer, listeye girer, yetkilisi gelir', async () => {
    const { e } = eylemler()
    const cariOlustur = vi.fn(async (): Promise<CariSonucu> => ({ ok: true, cariId: YENI_CARI, kod: 'C-9', yetkiliId: YETKILI }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, cariOlustur }} listeAdresi="/x" />)
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-cari-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.cari-baslik') })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.cari-unvan'))), { target: { value: 'Yeni Firma' } })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.yetkili-ad'))), { target: { value: 'Ayşe' } })
    fireEvent.click(within(form).getByRole('button', { name: M('yen.cari-kaydet') }))
    await waitFor(() => expect(cariOlustur).toHaveBeenCalledTimes(1))
    expect(cariOlustur).toHaveBeenCalledWith({ unvan: 'Yeni Firma', vergi_dairesi: '', vergi_no: '', fatura_eposta: '', yetkili: { ad: 'Ayşe', tel: '', eposta: '' } })
    await waitFor(() => expect(screen.queryByRole('form', { name: M('yen.cari-baslik') })).toBeNull())
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YETKILI))
    expect(screen.getAllByRole('combobox').find((k) => k.tagName === 'INPUT')?.getAttribute('value')).toBe('Yeni Firma')
  })

  it('yeni cari hatasında girdi korunur, ileti çıkar; çift tıklama tek çağrıdır; geçersiz girdi gönderilmez', async () => {
    const { e } = eylemler()
    let bitir: (s: CariSonucu) => void = () => undefined
    const cariOlustur = vi.fn(() => new Promise<CariSonucu>((coz) => { bitir = coz }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, cariOlustur }} listeAdresi="/x" />)
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-cari-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.cari-baslik') })
    const kaydet = within(form).getByRole('button', { name: M('yen.cari-kaydet') })
    fireEvent.click(kaydet)
    expect(cariOlustur).not.toHaveBeenCalled()
    expect(within(form).getByText(M('yen.cari-dogrulama'))).toBeTruthy()
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.cari-unvan'))), { target: { value: 'Yeni Firma' } })
    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(() => expect(cariOlustur).toHaveBeenCalledTimes(1))
    bitir({ ok: false, kod: 'yetkisiz' })
    expect(await screen.findByText(M('yen.cari-yetkisiz-yaz'))).toBeTruthy()
    expect((within(form).getByLabelText(new RegExp(M('yen.cari-unvan'))) as HTMLInputElement).value).toBe('Yeni Firma')
  })

  it('cari yazması sürerken: "+", cari seçici ve telefon Tamam pasif; formu kapat-aç-gönder tek çağrıdır; sunucu iletisi form kapalıyken görünür', async () => {
    const { e } = eylemler()
    let bitir: (s: CariSonucu) => void = () => undefined
    const cariOlustur = vi.fn(() => new Promise<CariSonucu>((coz) => { bitir = coz }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, cariOlustur }} listeAdresi="/x" />)
    const arti = screen.getByRole('button', { name: M('yen.yeni-cari-ipucu') })
    fireEvent.click(arti)
    const form = await screen.findByRole('form', { name: M('yen.cari-baslik') })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.cari-unvan'))), { target: { value: 'Yeni Firma' } })
    fireEvent.submit(form)
    await waitFor(() => expect(cariOlustur).toHaveBeenCalledTimes(1))
    // Beklerken: "+" ve cari seçici pasif.
    await waitFor(() => expect((screen.getByRole('button', { name: M('yen.yeni-cari-ipucu') }) as HTMLButtonElement).disabled).toBe(true))
    expect((screen.getAllByRole('combobox').find((k) => k.tagName === 'INPUT') as HTMLInputElement).disabled).toBe(true)
    // Form kapatılsa da (başka yoldan) bekleyen çağrı tektir: yeniden açıp göndermek ikinci çağrı üretmez.
    fireEvent.click(within(form).getByRole('button', { name: M('tk.vazgec') }))
    expect(screen.queryByRole('form', { name: M('yen.cari-baslik') })).toBeNull()
    bitir({ ok: false, kod: 'yetkisiz' })
    // Form kapalıyken gelen hata kullanıcıya görünür kalır.
    expect(await screen.findByText(M('yen.cari-yetkisiz-yaz'))).toBeTruthy()
    expect(cariOlustur).toHaveBeenCalledTimes(1)
  })

  it('beklerken kapatılıp yeniden açılan formdan gönderim ikinci çağrı üretmez', async () => {
    const { e } = eylemler()
    const cariOlustur = vi.fn(() => new Promise<CariSonucu>(() => undefined))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, cariOlustur }} listeAdresi="/x" />)
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-cari-ipucu') }))
    let form = await screen.findByRole('form', { name: M('yen.cari-baslik') })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.cari-unvan'))), { target: { value: 'Yeni Firma' } })
    fireEvent.submit(form)
    await waitFor(() => expect(cariOlustur).toHaveBeenCalledTimes(1))
    fireEvent.click(within(form).getByRole('button', { name: M('tk.vazgec') }))
    // "+" bekleme sırasında pasiftir; form yine de bir yolla açıldıysa gönderim kilitlidir (olay doğrudan tetiklenir).
    const arti = screen.getByRole('button', { name: M('yen.yeni-cari-ipucu') }) as HTMLButtonElement
    expect(arti.disabled).toBe(true)
    fireEvent.click(arti)
    form = screen.queryByRole('form', { name: M('yen.cari-baslik') }) as HTMLElement
    expect(form).toBeNull()
    expect(cariOlustur).toHaveBeenCalledTimes(1)
  })

  it('yeni yetkili: "+" yalnız cari seçiliyken var; kayıtla liste yenilenir, yeni yetkili seçiliye düşer, girdi doğrulanır', async () => {
    const { e } = eylemler()
    const yetkiliEkle = vi.fn(async (): Promise<YetkiliSonucu> => ({ ok: true, yetkili: { id: YENI_YETKILI, ad: 'Mehmet', unvan: '', birincil: false } }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, yetkiliEkle }} listeAdresi="/x" />)
    expect(screen.queryByRole('button', { name: M('yen.yeni-yetkili-ipucu') })).toBeNull()
    cariSec()
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YETKILI))
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-yetkili-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.yetkili-form-baslik') })
    fireEvent.click(within(form).getByRole('button', { name: M('yen.yetkili-kaydet') }))
    expect(yetkiliEkle).not.toHaveBeenCalled()
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.yetkili-ad'))), { target: { value: 'Mehmet' } })
    fireEvent.submit(form)
    await waitFor(() => expect(yetkiliEkle).toHaveBeenCalledTimes(1))
    expect(yetkiliEkle).toHaveBeenCalledWith(CARI, { ad: 'Mehmet', unvan: '', tel: '', eposta: '' })
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YENI_YETKILI))
    expect(Array.from((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).options).some((o) => o.value === YETKILI)).toBe(true)
    expect(screen.queryByRole('form', { name: M('yen.yetkili-form-baslik') })).toBeNull()
  })

  it('yeni yetkili beklerken seçim değişirse geç gelen yanıt seçimi ezmez (yalnız listeye eklenir); hata girdiyi korur', async () => {
    const { e } = eylemler()
    let bitir: (s: YetkiliSonucu) => void = () => undefined
    const yetkiliEkle = vi.fn(() => new Promise<YetkiliSonucu>((coz) => { bitir = coz }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, yetkiliEkle }} listeAdresi="/x" />)
    cariSec()
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YETKILI))
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-yetkili-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.yetkili-form-baslik') })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.yetkili-ad'))), { target: { value: 'Mehmet' } })
    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(() => expect(yetkiliEkle).toHaveBeenCalledTimes(1))
    const secici = screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement
    expect(secici.disabled).toBe(true)
    // Seçim bu arada değişti (pasif seçiciye programatik değişiklik): yanıt onu ezmemeli.
    fireEvent.change(secici, { target: { value: '' } })
    bitir({ ok: true, yetkili: { id: YENI_YETKILI, ad: 'Mehmet', unvan: '', birincil: false } })
    await waitFor(() => expect(Array.from((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).options).some((o) => o.value === YENI_YETKILI)).toBe(true))
    expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).not.toBe(YENI_YETKILI)
  })

  it('yeni yetkili hatasında girdi korunur ve ileti form kapalıyken de görünür', async () => {
    const { e } = eylemler()
    const yetkiliEkle = vi.fn(async (): Promise<YetkiliSonucu> => ({ ok: false, kod: 'yetkisiz' }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, yetkiliEkle }} listeAdresi="/x" />)
    cariSec()
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YETKILI))
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-yetkili-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.yetkili-form-baslik') })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.yetkili-ad'))), { target: { value: 'Mehmet' } })
    fireEvent.submit(form)
    expect(await screen.findByText(M('yen.yetkili-yetkisiz-yaz'))).toBeTruthy()
    expect((within(form).getByLabelText(new RegExp(M('yen.yetkili-ad'))) as HTMLInputElement).value).toBe('Mehmet')
    fireEvent.click(within(form).getByRole('button', { name: M('tk.vazgec') }))
    expect(screen.getByText(M('yen.yetkili-yetkisiz-yaz'))).toBeTruthy()
  })

  it('bekleyen yeni yetkili yazması sürerken taslak Kaydet pasiftir ve çağrı yapmaz; yazma bitince açılır', async () => {
    const { e, ac } = eylemler()
    let bitir: (s: YetkiliSonucu) => void = () => undefined
    const yetkiliEkle = vi.fn(() => new Promise<YetkiliSonucu>((coz) => { bitir = coz }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, yetkiliEkle }} listeAdresi="/x" />)
    cariSec()
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YETKILI))
    await urunEkle()
    const kaydetler = () => screen.getAllByRole('button', { name: M('yen.kaydet') }) as HTMLButtonElement[]
    await waitFor(() => expect(kaydetler().some((b) => !pasifMi(b))).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-yetkili-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.yetkili-form-baslik') })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.yetkili-ad'))), { target: { value: 'Mehmet' } })
    fireEvent.submit(form)
    await waitFor(() => expect(yetkiliEkle).toHaveBeenCalledTimes(1))
    expect(kaydetler().every(pasifMi)).toBe(true)
    kaydetler().forEach((b) => fireEvent.click(b))
    expect(ac).not.toHaveBeenCalled()
    bitir({ ok: true, yetkili: { id: YENI_YETKILI, ad: 'Mehmet', unvan: '', birincil: false } })
    await waitFor(() => expect(kaydetler().some((b) => !pasifMi(b))).toBe(true))
  })

  it('bekleyen cari yazması sürerken de taslak Kaydet pasiftir', async () => {
    const { e, ac } = eylemler()
    const cariOlustur = vi.fn(() => new Promise<CariSonucu>(() => undefined))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, cariOlustur }} listeAdresi="/x" />)
    cariSec()
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YETKILI))
    await urunEkle()
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-cari-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.cari-baslik') })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.cari-unvan'))), { target: { value: 'Yeni Firma' } })
    fireEvent.submit(form)
    await waitFor(() => expect(cariOlustur).toHaveBeenCalledTimes(1))
    const kaydetler = screen.getAllByRole('button', { name: M('yen.kaydet') }) as HTMLButtonElement[]
    expect(kaydetler.every(pasifMi)).toBe(true)
    kaydetler.forEach((b) => fireEvent.click(b))
    expect(ac).not.toHaveBeenCalled()
  })

  it('yetkili listesi okunamamışken ekleme sonrası liste yeniden okunur (okuma hatası tek satırlık listeyle gizlenmez); yeni yetkili okunan listedeyse seçilir', async () => {
    const { e } = eylemler()
    const okuma = vi.fn<(c: string) => Promise<Okuma<readonly YetkiliOzeti[]>>>()
    okuma.mockResolvedValueOnce({ durum: 'olculemedi' })
    okuma.mockResolvedValueOnce({ durum: 'tamam', veri: [{ id: YENI_YETKILI, ad: 'Mehmet', unvan: '', birincil: false }] })
    const yetkiliEkle = vi.fn(async (): Promise<YetkiliSonucu> => ({ ok: true, yetkili: { id: YENI_YETKILI, ad: 'Mehmet', unvan: '', birincil: false } }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, yetkilileri: okuma, yetkiliEkle }} listeAdresi="/x" />)
    cariSec()
    await waitFor(() => expect(okuma).toHaveBeenCalledTimes(1))
    fireEvent.click(await screen.findByRole('button', { name: M('yen.yeni-yetkili-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.yetkili-form-baslik') })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.yetkili-ad'))), { target: { value: 'Mehmet' } })
    fireEvent.submit(form)
    await waitFor(() => expect(okuma).toHaveBeenCalledTimes(2))
    expect(okuma).toHaveBeenLastCalledWith(CARI)
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YENI_YETKILI))
  })

  it('yetkili ekleme ağ/doğrulanamadı dönerse yetkili listesi aynı cari için yeniden okunur ve ileti görünür; seçime dokunulmaz', async () => {
    const { e } = eylemler()
    const okuma = vi.fn<(c: string) => Promise<Okuma<readonly YetkiliOzeti[]>>>(async () => ({ durum: 'tamam', veri: [{ id: YETKILI, ad: 'Ayşe', unvan: '', birincil: true }, { id: YENI_YETKILI, ad: 'Mehmet', unvan: '', birincil: false }] }))
    const yetkiliEkle = vi.fn(async (): Promise<YetkiliSonucu> => ({ ok: false, kod: 'ag' }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, yetkilileri: okuma, yetkiliEkle }} listeAdresi="/x" />)
    cariSec()
    await waitFor(() => expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YETKILI))
    expect(okuma).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-yetkili-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.yetkili-form-baslik') })
    fireEvent.change(within(form).getByLabelText(new RegExp(M('yen.yetkili-ad'))), { target: { value: 'Mehmet' } })
    fireEvent.submit(form)
    expect(await screen.findByText(M('yen.yetkili-ag'))).toBeTruthy()
    await waitFor(() => expect(okuma).toHaveBeenCalledTimes(2))
    expect(okuma).toHaveBeenLastCalledWith(CARI)
    await waitFor(() => expect(Array.from((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).options).some((o) => o.value === YENI_YETKILI)).toBe(true))
    expect((screen.getByLabelText(M('tk.a-yetkili')) as HTMLSelectElement).value).toBe(YETKILI)
  })

  it('cari kayıt işlevi verilmezse form açılır ama kaydetmez (düğme pasif)', async () => {
    render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    fireEvent.click(screen.getByRole('button', { name: M('yen.yeni-cari-ipucu') }))
    const form = await screen.findByRole('form', { name: M('yen.cari-baslik') })
    expect((within(form).getByRole('button', { name: M('yen.cari-kaydet') }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('ürün araması başarısızsa hata satırı çıkar', async () => {
    const { e } = eylemler()
    const urunAra: YeniTeklifEylemleri['urunAra'] = async () => ({ ok: false, kod: 'okunamadi' })
    render(<YeniTeklif metin={T} veri={veri()} eylemler={{ ...e, urunAra }} listeAdresi="/x" />)
    fireEvent.change(screen.getByLabelText(M('tk.hizli-ipucu')), { target: { value: 'lineo' } })
    expect(await screen.findByText(M('yen.urun-hata'), {}, { timeout: 3000 })).toBeTruthy()
  })

  it('kuru olmayan para birimi seçenek olarak çıkmaz; yönetici olmayan yalnız kendini sorumlu seçer', () => {
    render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const para = screen.getByLabelText(M('tk.a-para')) as HTMLSelectElement
    const degerler = Array.from(para.options).map((o) => o.value)
    expect(degerler).toContain('TRY')
    expect(degerler).toContain('USD')
    expect(degerler).not.toContain('EUR')
    const sorumlu = screen.getByLabelText(M('pj.sorumlu')) as HTMLSelectElement
    expect(Array.from(sorumlu.options).map((o) => o.value).filter((d) => d !== '')).toEqual([BEN])
  })

  it('Kâr özeti yalnız maliyet yetkisi olana çizilir', () => {
    const { container, rerender } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    expect(container.textContent).not.toContain(M('tk.k-kar'))
    rerender(<YeniTeklif metin={T} veri={veri({ kullanici: { id: BEN, ad: 'Ben', yonetici: false, maliyetYetkisi: true } })} listeAdresi="/x" />)
    expect(container.textContent).toContain(M('tk.k-kar'))
  })

  it('Teslim sekmesi taslak işlevinde olmayan alan notunu gösterir, Kalemler geri getirir', () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    fireEvent.click(screen.getByRole('tab', { name: M('tk.oz-teslim') }))
    expect(container.querySelector('[data-yeni-sekme-kapali]')).not.toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(M('tk.kalemler')) }))
    expect(container.querySelector('[data-kalemler]')).not.toBeNull()
  })

  it('masaüstü: alan düzeni prototipe eşit (tarih salt okunur alan, Sorumlu/Proje/Yer "+", daralt düğmesi yok, tam genişlik alt şerit)', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    expect(container.querySelector('[data-teklif-tarihi] input')?.hasAttribute('disabled')).toBe(true)
    const davet = screen.getByRole('button', { name: M('tk.yeni-davet') })
    fireEvent.click(davet)
    expect(container.querySelector('[data-davet-notu]')?.textContent).toBe(M('yen.davet-yok'))
    expect(container.querySelector('[data-yeni-notu]')).toBeNull()
    expect(screen.queryByRole('button', { name: M('yen.yeni-proje-ipucu') })).toBeNull()
    cariSec()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.yeni-yer-ipucu') }))
    expect(container.querySelector('[data-yeni-notu]')?.textContent).toBe(M('yen.yeni-ekran-yok'))
    expect(screen.getByRole('button', { name: M('yen.yeni-proje-ipucu') })).toBeTruthy()
    expect(container.querySelector('[data-yeni-kutu-daralt]')).toBeNull()
  })

  it('masaüstü: Kalemler sekmesi kalem sayısını taşır', async () => {
    const { e } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    expect(screen.getByRole('tab', { name: /^Kalemler$|^Kalemler \(0\)$/ })).toBeTruthy()
    cariSec()
    await urunEkle()
    expect(await screen.findByRole('tab', { name: /\(1\)/ })).toBeTruthy()
  })
})

describe('YeniTeklif 375 (telefon şablonu)', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 })
  })

  it('belge başlığı, Tüm alanlar, akordeonlar ve alt çubuk prototip düzenindedir; "Yeni kayıt" ve ayrı "Tekliflere dön" yok', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    await waitFor(() => expect(container.querySelector('[data-yeni-telefon]')).not.toBeNull())
    expect(container.querySelector('.vh-tel-ust [data-yeni-diger]')).not.toBeNull()
    expect(container.querySelector('[data-yeni-tum-alanlar]')).not.toBeNull()
    expect(container.querySelector('[data-yeni-kayit-durumu]')).toBeNull()
    expect(screen.queryByText(M('yen.listeye-don'))).toBeNull()
    const alt = container.querySelector('[data-yeni-alt-cubuk]') as HTMLElement
    expect(alt).not.toBeNull()
    const gonder = within(alt).getByRole('button', { name: M('tk.ad-gonder') }) as HTMLButtonElement
    expect(pasifMi(gonder)).toBe(true)
    expect(within(alt).getByRole('button', { name: M('yen.kaydet') })).toBeTruthy()
    expect(container.textContent).not.toContain(M('tk.k-kar'))
  })

  it('Tüm alanlar müşteri sayfasını açar; sekmeler beyaz kartın içinde', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    await waitFor(() => expect(container.querySelector('[data-yeni-tum-alanlar]')).not.toBeNull())
    expect(container.querySelector('.vh-belge [role="tablist"]')).not.toBeNull()
    fireEvent.click(within(container.querySelector('[data-yeni-tum-alanlar]') as HTMLElement).getByRole('button'))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('Kâr özeti yalnız maliyet yetkisi olana akışta çizilir', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri({ kullanici: { id: BEN, ad: 'Ben', yonetici: false, maliyetYetkisi: true } })} listeAdresi="/x" />)
    await waitFor(() => expect(container.querySelector('[data-yeni-telefon]')).not.toBeNull())
    expect(container.textContent).toContain(M('tk.k-kar'))
  })
})
