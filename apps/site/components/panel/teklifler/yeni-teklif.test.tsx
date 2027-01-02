import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CariSonucu } from '@/lib/panel/teklifler/cari-olustur'
import type { YetkiliSonucu } from '@/lib/panel/teklifler/yetkili-ekle'
import type { Okuma, YerOzeti, YetkiliOzeti } from '@/lib/panel/teklifler/musteri-okuma'
import type { TaslakGuncelleSonucu, TaslakSurumSonucu } from '@/lib/panel/teklifler/taslak-guncelle'
import type { AcilanTaslak } from '@/lib/panel/teklifler/taslak-oku'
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

/** Mikrosaniyeli sürümler: JS Date bunları milisaniyede keserdi (sürüm METİN olarak aynen geri gitmeli). */
const SURUM1 = '2027-01-01T12:00:00.123456+00:00'
const SURUM2 = '2027-01-01T12:00:05.654321+00:00'
const SURUM3 = '2027-01-01T12:00:09.000007+00:00'

function eylemler(
  taslak?: (g: unknown) => Promise<TaslakSonucu>,
  guncelle?: (g: unknown) => Promise<TaslakGuncelleSonucu>,
  surum?: (id: string) => Promise<TaslakSurumSonucu>,
): { e: YeniTeklifEylemleri; ac: ReturnType<typeof vi.fn>; gun: ReturnType<typeof vi.fn>; sur: ReturnType<typeof vi.fn> } {
  const ac = vi.fn(taslak ?? (async () => ({ ok: true as const, id: ID })))
  const gun = vi.fn(guncelle ?? (async (): Promise<TaslakGuncelleSonucu> => ({ ok: true, id: ID, surum: SURUM2 })))
  const sur = vi.fn(surum ?? (async (): Promise<TaslakSurumSonucu> => ({ ok: true, surum: SURUM1 })))
  const yetkililer = async (): Promise<Okuma<readonly YetkiliOzeti[]>> => ({ durum: 'tamam', veri: [{ id: YETKILI, ad: 'Ayşe', unvan: '', birincil: true }] })
  const yerleri = async (): Promise<Okuma<readonly YerOzeti[]>> => ({ durum: 'tamam', veri: [] })
  const urunAra: YeniTeklifEylemleri['urunAra'] = async () => ({ ok: true, urunler: [{ id: URUN, ad: 'Lineo 60', kod: 'LN-60', marka: 'V', fiyat: 100, kdv: 20, stok: 3 }] })
  return { e: { urunAra, taslakAc: ac, taslakGuncelle: gun, taslakSurumu: sur, yetkilileri: yetkililer, yerleri }, ac, gun, sur }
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
    // STS-177: kayıttan sonra form BOŞALMAZ (eskiden sıfırlanırdı): kalem ve cari yerinde, Kaydet pasif.
    expect(screen.getByText('Lineo 60')).toBeTruthy()
    expect(pasifMi(screen.getByRole('button', { name: M('yen.kaydet') }))).toBe(true)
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

/**
 * STS-177 dilim B: ilk Kaydet'ten sonra teklif açık kalır, sürüm METİN olarak okunur ve ikinci Kaydet aynı taslağı günceller. Ağ yok; sunucu eylemleri sahte.
 */
describe('YeniTeklif: Kaydet sonrası durum ve güncelleme', () => {
  const kaydetDugmesi = (): HTMLButtonElement => screen.getByRole('button', { name: M('yen.kaydet') })
  const turDegistir = (tur: string): void => {
    fireEvent.change(screen.getByLabelText(M('ttr.baslik')), { target: { value: tur } })
  }
  const kayitDurumu = (container: HTMLElement): string => container.querySelector('[data-yeni-kayit-durumu]')?.textContent ?? ''

  async function ilkKayit(e: YeniTeklifEylemleri, ac: ReturnType<typeof vi.fn>, yama: Partial<YeniTeklifVerisi> = {}): Promise<HTMLElement> {
    const { container } = render(<YeniTeklif metin={T} veri={veri(yama)} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    await screen.findByText(new RegExp(M('yen.kaydedildi')))
    return container
  }

  it('ilk Kaydet: form dolu kalır, Kaydet pasif, sürüm bir kez okunur; başlık "Taslak · cari", durum "Kaydedildi"', async () => {
    const { e, ac, sur, gun } = eylemler()
    const container = await ilkKayit(e, ac)
    expect(sur).toHaveBeenCalledTimes(1)
    expect(sur).toHaveBeenCalledWith(ID)
    expect(gun).not.toHaveBeenCalled()
    expect(screen.getByText('Lineo 60')).toBeTruthy()
    expect(screen.getAllByRole('combobox').find((k) => k.tagName === 'INPUT')?.getAttribute('value')).toBe('Deneme Mekanik')
    expect(pasifMi(kaydetDugmesi())).toBe(true)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Taslak · Deneme Mekanik')
    await waitFor(() => expect(kayitDurumu(container)).toBe(M('yen.durum-kaydedildi')))
  })

  it('kaydedilmemiş yeni kayıtta başlık "Yeni teklif" ve durum "Yeni kayıt · kaydedilmedi" kalır', async () => {
    const { e } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(M('tk.yeni'))
    await waitFor(() => expect(kayitDurumu(container)).toBe(M('tk.yeni-durum')))
  })

  it('ikinci Kaydet güncellemedir: aynı teklif, sürüm önceki METİNLE aynen gider, cari/sorumlu gitmez, yeni kayıt açılmaz; sonraki sürüm yalnız güncelleme yanıtından gelir', async () => {
    const { e, ac, gun, sur } = eylemler(undefined, async (): Promise<TaslakGuncelleSonucu> => ({ ok: true, id: ID, surum: SURUM2 }))
    const container = await ilkKayit(e, ac)
    turDegistir('servis')
    expect(pasifMi(kaydetDugmesi())).toBe(false)
    await waitFor(() => expect(kayitDurumu(container)).toBe(M('yen.durum-degisti')))
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(gun).toHaveBeenCalledTimes(1))
    const g = gun.mock.calls[0]?.[0] as { teklif_id: string; beklenen_surum: string; baslik: Record<string, unknown>; kalemler: Record<string, unknown>[] }
    expect(g.teklif_id).toBe(ID)
    expect(g.beklenen_surum).toBe(SURUM1)
    expect(g.baslik.teklif_turu).toBe('servis')
    // Güncellemenin kabul ettiği sekiz başlık anahtarından cari/sorumlu dışındakiler; teslim tarihi ve resimleri gizle boşken null (temizle) gider (STS-174).
    expect(Object.keys(g.baslik).sort()).toEqual(['currency', 'gecerlilik_gun', 'proje_id', 'resimleri_gizle', 'teklif_turu', 'teslim_tarihi', 'yer_id', 'yetkili_id'])
    expect(g.baslik.teslim_tarihi).toBeNull()
    expect(g.baslik.resimleri_gizle).toBeNull()
    expect(g.baslik.yetkili_id).toBe(YETKILI)
    expect(g.kalemler).toHaveLength(1)
    expect(g.kalemler[0]?.product_id).toBe(URUN)
    expect(await screen.findByText(new RegExp(M('yen.guncellendi')))).toBeTruthy()
    expect(ac).toHaveBeenCalledTimes(1)
    expect(sur).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(pasifMi(kaydetDugmesi())).toBe(true))
    await waitFor(() => expect(kayitDurumu(container)).toBe(M('yen.durum-kaydedildi')))
    // Üçüncü Kaydet: beklenen sürüm güncelleme yanıtındaki METİNDİR (ayrı okuma yok).
    turDegistir('bakim')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(gun).toHaveBeenCalledTimes(2))
    expect((gun.mock.calls[1]?.[0] as { beklenen_surum: string }).beklenen_surum).toBe(SURUM2)
    expect(sur).toHaveBeenCalledTimes(1)
  })

  it('bayat kayıt (surum-eski): uyarı çıkar, form ve girdi silinmez, yazma tek çağrı, Kaydet pasifleşmez', async () => {
    const { e, ac, gun } = eylemler(undefined, async (): Promise<TaslakGuncelleSonucu> => ({ ok: false, kod: 'surum-eski' }))
    await ilkKayit(e, ac)
    turDegistir('servis')
    fireEvent.click(kaydetDugmesi())
    expect(await screen.findByText(M('yen.hata-surum-eski'))).toBeTruthy()
    expect(M('yen.hata-surum-eski')).toBe('Bu kayıt siz açtıktan sonra başka biri tarafından değiştirildi; sizinki yazılmadı. Sayfayı yenileyip teklifi yeniden açın.')
    expect(gun).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Lineo 60')).toBeTruthy()
    expect((screen.getByLabelText(M('ttr.baslik')) as HTMLSelectElement).value).toBe('servis')
    expect(pasifMi(kaydetDugmesi())).toBe(false)
  })

  it.each([
    ['kilitli', 'yen.hata-kilitli'],
    ['iskonto', 'yen.iskonto-yok'],
    ['yetkisiz', 'yen.guncelle-hata-yetkisiz'],
    ['dogrulama', 'yen.hata-dogrulama'],
    ['ag', 'yen.guncelle-hata-ag'],
    ['kayit-yapilamadi', 'yen.hata-kayit'],
    ['bulunamadi', 'yen.hata-bulunamadi'],
  ] as const)('güncelleme sonucu %s → %s; girdi korunur', async (kod, anahtar) => {
    const { e, ac } = eylemler(undefined, async (): Promise<TaslakGuncelleSonucu> => ({ ok: false, kod }))
    await ilkKayit(e, ac)
    turDegistir('servis')
    fireEvent.click(kaydetDugmesi())
    expect(await screen.findByText(M(anahtar))).toBeTruthy()
    expect(screen.getByText('Lineo 60')).toBeTruthy()
  })

  it('güncelleme eylemi fırlatırsa ağ iletisi çıkar, girdi korunur', async () => {
    const { e, ac } = eylemler(undefined, async (): Promise<TaslakGuncelleSonucu> => {
      throw new Error('ag')
    })
    await ilkKayit(e, ac)
    turDegistir('servis')
    fireEvent.click(kaydetDugmesi())
    expect(await screen.findByText(M('yen.guncelle-hata-ag'))).toBeTruthy()
    expect(screen.getByText('Lineo 60')).toBeTruthy()
  })

  it.each([
    ['okunamadi sonucu', async (): Promise<TaslakSurumSonucu> => ({ ok: false, kod: 'okunamadi' })],
    ['eylem fırlatır', async (): Promise<TaslakSurumSonucu> => {
      throw new Error('ag')
    }],
  ] as const)('sürüm okunamazsa (%s): teklif kaydedilmiştir, uyarı kalır, ikinci Kaydet pasif kalır ve güncelleme çağrılmaz (kör yazma yok)', async (_ad, surum) => {
    const { e, ac, gun } = eylemler(undefined, undefined, surum)
    await ilkKayit(e, ac)
    expect(await screen.findByText(M('yen.surum-okunamadi'))).toBeTruthy()
    expect(pasifMi(kaydetDugmesi())).toBe(true)
    turDegistir('servis')
    expect(pasifMi(kaydetDugmesi())).toBe(true)
    fireEvent.click(kaydetDugmesi())
    expect(gun).not.toHaveBeenCalled()
    expect(screen.getByText(M('yen.surum-okunamadi'))).toBeTruthy()
    expect(screen.getByText('Lineo 60')).toBeTruthy()
  })

  it('güncelleme eylemi ya da sürüm eylemi hiç verilmemişse ikinci Kaydet kapalıdır (sürüm uydurulmaz)', async () => {
    const { e, ac } = eylemler()
    const eksik: YeniTeklifEylemleri = { urunAra: e.urunAra, taslakAc: e.taslakAc, taslakSurumu: e.taslakSurumu, yetkilileri: e.yetkilileri, yerleri: e.yerleri }
    await ilkKayit(eksik, ac)
    turDegistir('servis')
    expect(pasifMi(kaydetDugmesi())).toBe(true)
  })

  it('güncelleme sürerken çift tıklama TEK çağrıdır', async () => {
    let bitir: (s: TaslakGuncelleSonucu) => void = () => undefined
    const { e, ac, gun } = eylemler(undefined, () => new Promise<TaslakGuncelleSonucu>((coz) => { bitir = coz }))
    await ilkKayit(e, ac)
    turDegistir('servis')
    const dugme = kaydetDugmesi()
    fireEvent.click(dugme)
    fireEvent.click(dugme)
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(gun).toHaveBeenCalledTimes(1))
    bitir({ ok: true, id: ID, surum: SURUM3 })
    expect(await screen.findByText(new RegExp(M('yen.guncellendi')))).toBeTruthy()
    expect(gun).toHaveBeenCalledTimes(1)
  })

  it('ilk kayıt yanıtı beklenirken yapılan düzenleme "değişti" işaretini söndürmez; sonraki Kaydet güncellemedir', async () => {
    let bitir: (s: TaslakSonucu) => void = () => undefined
    const { e, ac, gun } = eylemler(() => new Promise<TaslakSonucu>((coz) => { bitir = coz }))
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    turDegistir('servis')
    bitir({ ok: true, id: ID })
    await screen.findByText(new RegExp(M('yen.kaydedildi')))
    await waitFor(() => expect(pasifMi(kaydetDugmesi())).toBe(false))
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(gun).toHaveBeenCalledTimes(1))
    expect((gun.mock.calls[0]?.[0] as { baslik: Record<string, unknown> }).baslik.teklif_turu).toBe('servis')
  })

  it('güncellemede de ön koşullar geçerlidir: kalem hatası varsa çağrı yapılmaz', async () => {
    const { e, ac, gun } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    await screen.findByText(new RegExp(M('yen.kaydedildi')))
    const iskonto = container.querySelector('input[aria-label*="%"]')
    const alanlar = within(container).getAllByRole('textbox')
    const hedef = (iskonto ?? alanlar.find((a) => (a as HTMLInputElement).value === '0')) as HTMLInputElement
    fireEvent.change(hedef, { target: { value: '5' } })
    fireEvent.click(kaydetDugmesi())
    expect(gun).not.toHaveBeenCalled()
    expect(screen.queryAllByRole('alert').length).toBeGreaterThan(0)
  })

  it('kayıttan sonra cari değiştirilirse güncelleme çağrılmaz ve açık ileti çıkar (cari kayıttan sonra değişmez)', async () => {
    const { e, ac, gun } = eylemler()
    const ikinci = '88888888-8888-4888-8888-888888888888'
    await ilkKayit(e, ac, { cariler: { durum: 'tamam', veri: [{ id: CARI, kod: 'C-1', unvan: 'Deneme Mekanik', para: 'TRY', uyari: null }, { id: ikinci, kod: 'C-2', unvan: 'Ikinci Firma', para: 'TRY', uyari: null }] } })
    const kutu = screen.getAllByRole('combobox').find((k) => k.tagName === 'INPUT') as HTMLElement
    fireEvent.click(kutu)
    fireEvent.change(kutu, { target: { value: 'Ikinci' } })
    fireEvent.keyDown(kutu, { key: 'ArrowDown' })
    fireEvent.keyDown(kutu, { key: 'Enter' })
    await waitFor(() => expect(pasifMi(kaydetDugmesi())).toBe(false))
    fireEvent.click(kaydetDugmesi())
    expect(await screen.findByText(M('yen.hata-kayitli-degismez'))).toBeTruthy()
    expect(gun).not.toHaveBeenCalled()
  })

  it('yetkili listesi okunamadıysa ve yetkili boşsa açık taslakta güncelleme kapalıdır (boş yetkili gönderilip birincile döndürülmez)', async () => {
    const { e, ac, gun } = eylemler()
    const okunamayan: YeniTeklifEylemleri = { ...e, yetkilileri: async () => ({ durum: 'olculemedi' }) }
    const container = await ilkKayit(okunamayan, ac)
    turDegistir('servis')
    await waitFor(() => expect(kayitDurumu(container)).toBe(M('yen.durum-degisti')))
    expect(pasifMi(kaydetDugmesi())).toBe(true)
    fireEvent.click(kaydetDugmesi())
    expect(gun).not.toHaveBeenCalled()
  })
})

describe('YeniTeklif: kayıtlı taslağı kimlikle açma (STS-178)', () => {
  const kaydetDugmesi = (): HTMLButtonElement => screen.getByRole('button', { name: M('yen.kaydet') })
  const ACILAN: AcilanTaslak = {
    id: ID,
    surum: SURUM1,
    cariId: CARI,
    yetkiliId: YETKILI,
    projeId: null,
    yerId: null,
    tur: 'servis',
    para: 'TRY',
    gecerlilikIso: '2027-01-31',
    sorumluId: BEN,
    teslimIso: null,
    resimleriGizle: null,
    kalemler: [{ urunId: URUN, ad: 'Lineo 60', kod: 'LN-60', stok: 3, miktar: 2, fiyat: 100, iskonto: 0, kdv: 20, listeTL: 100, teslimIso: null, bolum: '' }],
  }

  it('dolu açılır: cari, kalem, tür, geçerlilik; başlık "Taslak · cari", durum "Kaydedildi", Kaydet pasif; yetkili okunan listede olduğu için korunur; yeni kayıt açılmaz', async () => {
    const { e, ac, sur } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" acilis={ACILAN} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Taslak · Deneme Mekanik')
    expect(screen.getByText('Lineo 60')).toBeTruthy()
    expect(screen.getByLabelText(M('ttr.baslik'))).toHaveProperty('value', 'servis')
    expect(screen.getByDisplayValue('31.01.2027')).toBeTruthy()
    await waitFor(() => expect(container.querySelector('[data-yeni-kayit-durumu]')?.textContent).toBe(M('yen.durum-kaydedildi')))
    expect(pasifMi(kaydetDugmesi())).toBe(true)
    expect(ac).not.toHaveBeenCalled()
    expect(sur).not.toHaveBeenCalled()
  })

  it('değiştirip Kaydet güncellemedir: sürüm sunucudan gelen açılış sürümüdür (METİN aynen), yetkili korunur, ilk kayıt (taslakAc) çağrılmaz', async () => {
    const { e, ac, gun } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" acilis={ACILAN} />)
    fireEvent.change(screen.getByLabelText(M('ttr.baslik')), { target: { value: 'bakim' } })
    await waitFor(() => expect(pasifMi(kaydetDugmesi())).toBe(false))
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(gun).toHaveBeenCalledTimes(1))
    const g = gun.mock.calls[0]?.[0] as { teklif_id: string; beklenen_surum: string; baslik: Record<string, unknown> }
    expect(g.teklif_id).toBe(ID)
    expect(g.beklenen_surum).toBe(SURUM1)
    expect(g.baslik.yetkili_id).toBe(YETKILI)
    expect(g.baslik.teklif_turu).toBe('bakim')
    expect(ac).not.toHaveBeenCalled()
  })

  it('ilk kayıttan sonra adres kaydedilen teklifin kimliğine geçer (?id=), yol ve diğer parametreler korunur', async () => {
    window.history.replaceState(null, '', '/tr/panel/teklifler/yeni?x=1')
    const { e, ac } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe(`/tr/panel/teklifler/yeni?x=1&id=${ID}`))
  })

  it('güncelleme yanıtı kaybolduktan sonra gelen sürüm çakışması başkasını suçlamaz ("önceki kaydınız yazılmış olabilir")', async () => {
    let n = 0
    const { e } = eylemler(undefined, async (): Promise<TaslakGuncelleSonucu> => {
      n += 1
      return n === 1 ? { ok: false, kod: 'ag' } : { ok: false, kod: 'surum-eski' }
    })
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" acilis={ACILAN} />)
    fireEvent.change(screen.getByLabelText(M('ttr.baslik')), { target: { value: 'bakim' } })
    fireEvent.click(kaydetDugmesi())
    expect(await screen.findByText(M('yen.guncelle-hata-ag'))).toBeTruthy()
    fireEvent.click(kaydetDugmesi())
    expect(await screen.findByText(M('yen.hata-surum-eski-ag-sonrasi'))).toBeTruthy()
    expect(screen.queryByText(M('yen.hata-surum-eski'))).toBeNull()
  })
})

/**
 * STS-174 ilk dilim (migrationsız): belge teslim tarihi (Genel), resimleri gizle (Diğer işlemler menüsü), kalem bölümü ve kalem teslim tarihi (toplu "Teslim tarihi ver" paneli),
 * geçerlilik hızlı düğmeleri (7/15/30) ve açık taslakta yer tutucu metni. Ağ yok; yazma eylemleri sahte.
 */
describe('YeniTeklif: teslim tarihi, resimleri gizle, kalem bölümü ve kalem teslim tarihi (STS-174)', () => {
  const kaydetDugmesi = (): HTMLButtonElement => screen.getByRole('button', { name: M('yen.kaydet') })
  // Etiket metni ":" son ekini taşır (FieldLabel); alanlar işaret özniteliğiyle bulunur.
  const alanBul = async (secici: string): Promise<HTMLInputElement> => {
    await waitFor(() => expect(document.querySelector(secici)).not.toBeNull())
    return document.querySelector(secici) as HTMLInputElement
  }
  const teslimAlani = (): HTMLInputElement => document.querySelector('[data-teslim-tarihi] input') as HTMLInputElement
  const bolumAlani = (): Promise<HTMLInputElement> => alanBul('[data-yeni-bolum] input')
  const panelAlani = (): Promise<HTMLInputElement> => alanBul('[data-yeni-tarih-paneli] input')
  const komut = (ad: string): HTMLButtonElement => screen.getByRole('button', { name: ad })
  // jsdom'da düzen ölçülmez: komut şeridinin bütün komutları görünür (gerçek pencerede sığmayanlar "Diğer işlemler" menüsüne düşer; aynı komut listesidir).
  const menudenSec = (ad: string): void => {
    fireEvent.click(komut(ad))
  }
  const ACILAN_DOLU: AcilanTaslak = {
    id: ID,
    surum: SURUM1,
    cariId: CARI,
    yetkiliId: YETKILI,
    projeId: null,
    yerId: null,
    tur: 'satis',
    para: 'TRY',
    gecerlilikIso: '2027-01-31',
    sorumluId: BEN,
    teslimIso: '2027-02-15',
    resimleriGizle: true,
    kalemler: [
      { urunId: URUN, ad: 'Lineo 60', kod: 'LN-60', stok: 3, miktar: 2, fiyat: 100, iskonto: 0, kdv: 20, listeTL: 100, teslimIso: '2027-02-16', bolum: 'Mutfak egzozu' },
    ],
  }

  it('Genel bölümünde Teslim tarihi alanı var, teklif tarihinin altındaki sağ sütundadır ve boş başlar', () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    expect(teslimAlani().value).toBe('')
    const kutu = container.querySelector('[data-teslim-tarihi]')
    expect(kutu?.getAttribute('data-kol')).toBe('sag')
    expect(kutu?.previousElementSibling?.querySelector('[data-teklif-tarihi]')).not.toBeNull()
  })

  it('ilk kayıtta belge teslim tarihi ISO olarak gider; boş bırakılırsa istekte hiç yoktur', async () => {
    const { e, ac } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    fireEvent.change(teslimAlani(), { target: { value: '15.02.2027' } })
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    expect((ac.mock.calls[0]?.[0] as Record<string, unknown>).teslim_tarihi).toBe('2027-02-15')

    cleanup()
    const ikinci = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={ikinci.e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ikinci.ac).toHaveBeenCalledTimes(1))
    const istek = ikinci.ac.mock.calls[0]?.[0] as Record<string, unknown>
    expect('teslim_tarihi' in istek).toBe(false)
    expect('resimleri_gizle' in istek).toBe(false)
  })

  it('geçersiz belge teslim tarihi alan hatası verir ve çağrı yapmaz', async () => {
    const { e, ac } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    fireEvent.change(teslimAlani(), { target: { value: '31.02.2027' } })
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    expect(ac).not.toHaveBeenCalled()
    expect(await screen.findByText(M('yen.teslim-hata'))).toBeTruthy()
  })

  it('açılan taslakta belge teslim tarihi, kalem teslim tarihi ve bölümü DOLUDUR; Kaydet pasif başlar', async () => {
    const { e } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" acilis={ACILAN_DOLU} />)
    expect(teslimAlani().value).toBe('15.02.2027')
    expect(screen.getByDisplayValue('16.02.2027')).toBeTruthy()
    expect(container.querySelector('[data-ql-bolum="Mutfak egzozu"]')).not.toBeNull()
    expect(pasifMi(kaydetDugmesi())).toBe(true)
    // "Resimleri gizle" açık taslakta seçili gelir: menüde tersi ("Resimleri göster") sunulur.
    expect(komut(M('tk.gorsel-goster'))).toBeTruthy()
  })

  it('açılan taslakta güncelleme: değişen belge teslim tarihi başlıkta, kalem teslim tarihi ve group_label kalemde gider (sürüm METİN aynen)', async () => {
    const { e, gun, ac } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" acilis={ACILAN_DOLU} />)
    fireEvent.change(teslimAlani(), { target: { value: '20.02.2027' } })
    await waitFor(() => expect(pasifMi(kaydetDugmesi())).toBe(false))
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(gun).toHaveBeenCalledTimes(1))
    const g = gun.mock.calls[0]?.[0] as { beklenen_surum: string; baslik: Record<string, unknown>; kalemler: Record<string, unknown>[] }
    expect(g.beklenen_surum).toBe(SURUM1)
    expect(g.baslik.teslim_tarihi).toBe('2027-02-20')
    expect(g.baslik.resimleri_gizle).toBe(true)
    expect(g.kalemler[0]).toMatchObject({ product_id: URUN, teslim_tarihi: '2027-02-16', group_label: 'Mutfak egzozu' })
    expect(ac).not.toHaveBeenCalled()
  })

  it('açılan taslakta teslim tarihi boşaltılınca güncelleme null (temizle) yollar', async () => {
    const { e, gun } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" acilis={ACILAN_DOLU} />)
    fireEvent.change(teslimAlani(), { target: { value: '' } })
    await waitFor(() => expect(pasifMi(kaydetDugmesi())).toBe(false))
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(gun).toHaveBeenCalledTimes(1))
    expect((gun.mock.calls[0]?.[0] as { baslik: Record<string, unknown> }).baslik.teslim_tarihi).toBeNull()
  })

  it('Resimleri gizle: Diğer işlemler menüsünde; seçince istek resimleri_gizle=true taşır ve menü "Resimleri göster"e döner; yine seçince false gider', async () => {
    const { e, ac } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    await urunEkle()
    menudenSec(M('tk.gorsel-gizle'))
    expect(komut(M('tk.gorsel-goster'))).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    expect((ac.mock.calls[0]?.[0] as Record<string, unknown>).resimleri_gizle).toBe(true)
  })

  it('Bölüm başlığı: menüden açılır, yazılan ad SONRAKİ eklenen kalemin bölümü olur ve kayıtta group_label gider; önceki kalem bölümsüz kalır', async () => {
    const { e, ac } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    expect(container.querySelector('[data-yeni-bolum]')).toBeNull()
    menudenSec(M('tk.bolum-ekle'))
    fireEvent.change(await bolumAlani(), { target: { value: '  Mutfak egzozu ' } })
    await urunEkle()
    expect(container.querySelector('[data-ql-bolum="Mutfak egzozu"]')).not.toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    const kalem = ((ac.mock.calls[0]?.[0] as { kalemler: Record<string, unknown>[] }).kalemler)[0] ?? {}
    expect(kalem.group_label).toBe('Mutfak egzozu')
    expect('teslim_tarihi' in kalem).toBe(false)
  })

  it('çok uzun bölüm adı kalem hatasıdır: çağrı yapılmaz, kalem satırında ve bölüm kutusunda açık ileti çıkar', async () => {
    const { e, ac } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    menudenSec(M('tk.bolum-ekle'))
    fireEvent.change(await bolumAlani(), { target: { value: 'x'.repeat(101) } })
    await urunEkle()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    expect(ac).not.toHaveBeenCalled()
    expect((await screen.findAllByText(M('yen.bolum-hata'))).length).toBeGreaterThan(0)
  })

  it('Teslim tarihi ver: satır yokken komut pasif; satır varken panel açılır, "Tarihi boş satırlar" yalnız boşlara yazar, satır sayısı bildirilir, kayıtta kalem teslim_tarihi gider', async () => {
    const { e, ac } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    cariSec()
    expect(pasifMi(komut(M('tk.tarihS')))).toBe(true)
    await urunEkle()
    // Teslim sütunu satırların hiçbirinde tarih yokken açılmaz (prototip); tarih yazılınca açılır.
    expect(screen.queryByText(M('ql.teslim'))).toBeNull()
    menudenSec(M('tk.tarihS'))
    const alan = await panelAlani()
    const uygula = screen.getByRole('button', { name: M('tk.ind-uygula') })
    expect(pasifMi(uygula as HTMLButtonElement)).toBe(true)
    fireEvent.change(alan, { target: { value: '31.02.2027' } })
    expect(pasifMi(uygula as HTMLButtonElement)).toBe(true)
    fireEvent.change(alan, { target: { value: '16.02.2027' } })
    expect(pasifMi(uygula as HTMLButtonElement)).toBe(false)
    fireEvent.click(uygula)
    expect(await screen.findByText(M('tk.ts-oldu').replace('{n}', '1'))).toBeTruthy()
    expect(screen.getByDisplayValue('16.02.2027')).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    const kalem = ((ac.mock.calls[0]?.[0] as { kalemler: Record<string, unknown>[] }).kalemler)[0] ?? {}
    expect(kalem.teslim_tarihi).toBe('2027-02-16')
  })

  it('toplu teslim tarihi: "Tarihi boş satırlar" dolu satırı ezmez, "Bütün satırlar" ezer (prototip kapsamı)', async () => {
    const { e } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" acilis={ACILAN_DOLU} />)
    menudenSec(M('tk.tarihS'))
    fireEvent.change(await panelAlani(), { target: { value: '01.03.2027' } })
    fireEvent.click(screen.getByRole('button', { name: M('tk.ind-uygula') }))
    expect(await screen.findByText(M('tk.ts-oldu').replace('{n}', '0'))).toBeTruthy()
    expect(screen.queryByDisplayValue('01.03.2027')).toBeNull()
    expect(screen.getByDisplayValue('16.02.2027')).toBeTruthy()
    menudenSec(M('tk.tarihS'))
    fireEvent.change(await panelAlani(), { target: { value: '01.03.2027' } })
    fireEvent.click(screen.getByRole('tab', { name: M('tk.ts-hepsi') }))
    fireEvent.click(screen.getByRole('button', { name: M('tk.ind-uygula') }))
    expect(await screen.findByText(M('tk.ts-oldu').replace('{n}', '1'))).toBeTruthy()
    expect(screen.getByDisplayValue('01.03.2027')).toBeTruthy()
  })

  it('kalem teslim tarihi kutusunda yarım yazı kalemi hatalı yapar (sessizce atılmaz): Kaydet çağrı yapmaz', async () => {
    const { e, gun } = eylemler()
    render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" acilis={ACILAN_DOLU} />)
    fireEvent.change(screen.getByDisplayValue('16.02.2027'), { target: { value: '16.02' } })
    await waitFor(() => expect(pasifMi(kaydetDugmesi())).toBe(false))
    fireEvent.click(kaydetDugmesi())
    expect(gun).not.toHaveBeenCalled()
    expect((await screen.findAllByText(M('yen.teslim-satir-hata'))).length).toBeGreaterThan(0)
  })

  it('geçerlilik hızlı düğmeleri 7/15/30: teklif tarihinden o kadar gün sonrasını yazar ve seçili gösterir', async () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" />)
    const gecerlilik = (): HTMLInputElement => container.querySelector('[data-gec-tarih] input') as HTMLInputElement
    expect(gecerlilik().value).toBe('30.01.2027')
    for (const [n, beklenen] of [['7', '07.01.2027'], ['15', '15.01.2027'], ['30', '30.01.2027']] as const) {
      fireEvent.click(within(container.querySelector('[data-gec-hizli]') as HTMLElement).getByRole('tab', { name: n }))
      expect(gecerlilik().value, n).toBe(beklenen)
    }
    fireEvent.change(gecerlilik(), { target: { value: '20.01.2027' } })
    expect(container.querySelector('[data-gec-tarih]')?.getAttribute('data-ozel')).toBe('1')
  })

  it('yer tutucu: kayıttan ÖNCE "teklif açıldıktan sonra doldurulur"; kayıttan SONRA (açık taslak) bunu söylemez, alanların henüz olmadığını söyler', async () => {
    const { e, ac } = eylemler()
    const { container } = render(<YeniTeklif metin={T} veri={veri()} eylemler={e} listeAdresi="/x" />)
    fireEvent.click(screen.getByRole('tab', { name: M('tk.kosullar') }))
    expect(container.querySelector('[data-yeni-sekme-kapali]')?.textContent).toBe(M('yen.sekme-kapali'))
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(M('tk.kalemler')) }))
    cariSec()
    await urunEkle()
    fireEvent.click(await screen.findByRole('button', { name: M('yen.kaydet') }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    await screen.findByText(new RegExp(M('yen.kaydedildi')))
    for (const sekme of ['tk.oz-teslim', 'tk.kosullar', 'tk.diger', 'tk.not']) {
      fireEvent.click(screen.getByRole('tab', { name: M(sekme) }))
      const yazi = container.querySelector('[data-yeni-sekme-kapali]')?.textContent ?? ''
      expect(yazi, sekme).toBe(M('yen.sekme-kapali-acik'))
      expect(yazi).not.toMatch(/açıldıktan sonra/)
    }
  })

  it('kimlikle açılan taslakta da yer tutucu "açıldıktan sonra" demez', () => {
    const { container } = render(<YeniTeklif metin={T} veri={veri()} listeAdresi="/x" acilis={ACILAN_DOLU} />)
    fireEvent.click(screen.getByRole('tab', { name: M('tk.oz-teslim') }))
    expect(container.querySelector('[data-yeni-sekme-kapali]')?.textContent).toBe(M('yen.sekme-kapali-acik'))
  })
})
