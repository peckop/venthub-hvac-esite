import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { yeniTeklifMetniDilden } from '@/lib/panel/teklifler/yeni-metin'

import { YeniTeklif, type YeniTeklifEylemleri } from './yeni-teklif'

/**
 * "Yeni teklif" ekranı (STS-169, TB-6/7/8): alan hataları, ürün ekleme, toplam dökümü, Kaydet → taslak. Ağ yok; sunucu eylemleri sahte.
 * Hesap `lib/alan/belge.ts`'ten gelir (burada yalnız ekrana bağlanması sınanır).
 */
const T = yeniTeklifMetniDilden('tr')
const URUN = '22222222-2222-4222-8222-222222222222'
const ID = '33333333-3333-4333-8333-333333333333'

function eylemler(): { e: YeniTeklifEylemleri; ara: ReturnType<typeof vi.fn>; ac: ReturnType<typeof vi.fn> } {
  const ara = vi.fn(async () => ({ ok: true as const, urunler: [{ id: URUN, ad: 'Lineo 60', kod: 'LN-60', marka: 'Venthub', fiyat: 100, kdv: 20, stok: 3 }] }))
  const ac = vi.fn(async () => ({ ok: true as const, id: ID }))
  return { e: { urunAra: ara, taslakAc: ac }, ara, ac }
}

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
})
afterEach(() => {
  cleanup()
})

async function urunEkle(): Promise<void> {
  const kutu = screen.getByLabelText(T['tk.hizli'] ?? '')
  fireEvent.change(kutu, { target: { value: 'lineo' } })
  const secenek = await screen.findByText('Lineo 60', {}, { timeout: 3000 })
  fireEvent.mouseDown(secenek)
  fireEvent.click(secenek)
}

function alanDoldur(): void {
  fireEvent.change(screen.getByLabelText(new RegExp(T['yen.musteri-ad'] ?? '')), { target: { value: 'Ayşe Yılmaz' } })
  fireEvent.change(screen.getByLabelText(new RegExp(T['yen.musteri-eposta'] ?? '')), { target: { value: 'ayse@ornek.com' } })
  fireEvent.change(screen.getByLabelText(new RegExp(T['yen.musteri-telefon'] ?? '')), { target: { value: '0532 000 00 00' } })
}

describe('YeniTeklif', () => {
  it('eylem verilmezse (ölçüm yolu) Kaydet devre dışıdır ve bölümler çizilir', () => {
    const { container } = render(<YeniTeklif metin={T} listeAdresi="/tr/panel/teklifler" />)
    expect((screen.getByRole('button', { name: T['yen.kaydet'] ?? '' }) as HTMLButtonElement).disabled).toBe(true)
    expect(container.querySelector('[data-yeni-musteri]')).not.toBeNull()
    expect(container.querySelector('[data-yeni-kalemler]')).not.toBeNull()
    expect(screen.getByText(T['yen.kalem-bos'] ?? '')).toBeTruthy()
  })

  it('boş formda Kaydet RPC çağırmaz, alan ve kalem hatalarını gösterir', async () => {
    const { e, ac } = eylemler()
    render(<YeniTeklif metin={T} eylemler={e} listeAdresi="/x" />)
    fireEvent.click(screen.getByRole('button', { name: T['yen.kaydet'] ?? '' }))
    await waitFor(() => expect(screen.getAllByText(T['yen.zorunlu'] ?? '').length).toBeGreaterThanOrEqual(3))
    expect(screen.getByText(T['yen.hata-kalem-yok'] ?? '')).toBeTruthy()
    expect(ac).not.toHaveBeenCalled()
  })

  it('ürün ekler, toplamı hesaplar (2 × 100 + %20 KDV = 240) ve Kaydet taslağı yazar', async () => {
    const { e, ara, ac } = eylemler()
    const { container } = render(<YeniTeklif metin={T} eylemler={e} listeAdresi="/x" />)
    alanDoldur()
    fireEvent.change(screen.getByLabelText(T['tk.hizli'] ?? ''), { target: { value: 'lineo × 2' } })
    const secenek = await screen.findByText('Lineo 60', {}, { timeout: 3000 })
    expect(ara).toHaveBeenCalledWith('lineo')
    fireEvent.mouseDown(secenek)
    fireEvent.click(secenek)
    await waitFor(() => expect(container.querySelector('[data-yeni-toplam]')?.textContent).toMatch(/240,00/))
    fireEvent.click(screen.getByRole('button', { name: T['yen.kaydet'] ?? '' }))
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    expect(ac).toHaveBeenCalledWith({ contact_name: 'Ayşe Yılmaz', contact_email: 'ayse@ornek.com', contact_phone: '0532 000 00 00', currency: 'TRY', kalemler: [{ product_id: URUN, qty: 2, unit_price: 100, tax_rate: 20 }] })
    expect(await screen.findByText(new RegExp(T['yen.kaydedildi'] ?? ''))).toBeTruthy()
  })

  it('sunucu hatasında girdi korunur ve koda göre ileti çıkar; çift tıklama tek çağrıdır', async () => {
    const ara = vi.fn(async () => ({ ok: true as const, urunler: [{ id: URUN, ad: 'Lineo 60', kod: 'LN-60', marka: '', fiyat: 100, kdv: 20, stok: null }] }))
    let bitir: (v: { ok: false; kod: 'dogrulama' }) => void = () => undefined
    const ac = vi.fn(() => new Promise<{ ok: false; kod: 'dogrulama' }>((coz) => { bitir = coz }))
    render(<YeniTeklif metin={T} eylemler={{ urunAra: ara, taslakAc: ac }} listeAdresi="/x" />)
    alanDoldur()
    await urunEkle()
    const dugme = screen.getByRole('button', { name: T['yen.kaydet'] ?? '' })
    fireEvent.click(dugme)
    fireEvent.click(dugme)
    await waitFor(() => expect(ac).toHaveBeenCalledTimes(1))
    bitir({ ok: false, kod: 'dogrulama' })
    expect(await screen.findByText(T['yen.hata-dogrulama'] ?? '')).toBeTruthy()
    expect((screen.getByLabelText(new RegExp(T['yen.musteri-ad'] ?? '')) as HTMLInputElement).value).toBe('Ayşe Yılmaz')
  })

  it('ürün araması başarısızsa hata satırı çıkar, öneri çıkmaz', async () => {
    const ara = vi.fn(async () => ({ ok: false as const, kod: 'okunamadi' as const }))
    render(<YeniTeklif metin={T} eylemler={{ urunAra: ara, taslakAc: vi.fn() }} listeAdresi="/x" />)
    fireEvent.change(screen.getByLabelText(T['tk.hizli'] ?? ''), { target: { value: 'lineo' } })
    expect(await screen.findByText(T['yen.urun-hata'] ?? '', {}, { timeout: 3000 })).toBeTruthy()
  })

  it('Teslim sekmesi henüz açık değil notunu gösterir, Kalemler geri getirir', () => {
    const { container } = render(<YeniTeklif metin={T} listeAdresi="/x" />)
    fireEvent.click(screen.getByRole('tab', { name: T['yen.sekme-teslim'] ?? '' }))
    expect(container.querySelector('[data-yeni-sekme-kapali]')).not.toBeNull()
    expect(container.querySelector('[data-yeni-kalemler]')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(T['tk.kalemler'] ?? '') }))
    expect(container.querySelector('[data-yeni-kalemler]')).not.toBeNull()
  })
})
