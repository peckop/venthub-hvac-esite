import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GecisSecenegi } from '@/lib/panel/yazma-ortak/gecis'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'

import { GecisAlani } from './gecis-alani'

const yenileme = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenileme }) }))

type Durum = 'processing' | 'cancelled'
const METIN: Record<string, string> = {
  'henuz-acik': 'Henüz açık değil',
  onayla: 'Onayla',
  vazgec: 'Vazgeç',
  yenile: 'Kaydı yenile',
  neden: 'Neden',
  'neden-yardim': 'Not işlem geçmişine yazılır.',
  'neden-sayac': '{n} / {m}',
  'neden-zorunlu': 'Neden yazmanız gerekiyor.',
  'neden-gecersiz': 'Neden geçersiz.',
  'hata-eski': 'Kayıt siz bakarken değişti.',
  'hata-yok': 'Kayıt yok.',
  'hata-yetkisiz': 'Yetkiniz yok.',
  'hata-gecis': 'Geçiş yapılamıyor.',
  'hata-ag': 'Bağlantı yok.',
  'hata-kayit': 'Kayıt yapılamadı.',
  'hata-dogrulama': 'Geçersiz.',
}
const ETIKET: Record<Durum, string> = { processing: 'Hazırlamaya al', cancelled: 'İptal et' }
const SECENEKLER: GecisSecenegi<Durum>[] = [
  { hedef: 'processing', acik: true },
  { hedef: 'cancelled', acik: true },
]
const DAMGA = '2026-12-25T10:00:00.5+00:00'
const BASARI: IslemSonucu = { ok: true, guncelleme: '2026-12-25T10:05:00.1+00:00' }

beforeEach(() => yenileme.mockReset())
afterEach(() => cleanup())

function kur(eylem: ((id: string, h: Durum, n: string, b: string) => Promise<IslemSonucu>) | undefined, beklenen: string | null = DAMGA) {
  render(<GecisAlani secenekler={SECENEKLER} etiket={(h) => ETIKET[h]} kayitId="kayit-1" beklenen={beklenen} eylem={eylem} metin={METIN} basariMetni="Değişiklik kaydedildi." />)
}
const dugme = (ad: string) => screen.getByRole('button', { name: ad }) as HTMLButtonElement

async function acVeOnayla(ad: string, neden: string) {
  fireEvent.click(dugme(ad))
  await screen.findByRole('dialog')
  fireEvent.change(screen.getByLabelText(/^Neden/), { target: { value: neden } })
  fireEvent.click(dugme('Onayla'))
}

describe('GecisAlani', () => {
  it('eylem ve beklenen damga aynen gider; başarıda sayfa tazelenir ve başarı iletisi gösterilir', async () => {
    const eylem = vi.fn(async () => BASARI)
    kur(eylem)
    await acVeOnayla('Hazırlamaya al', ' Ödeme doğrulandı ')
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Değişiklik kaydedildi.'))
    expect(eylem).toHaveBeenCalledTimes(1)
    expect(eylem).toHaveBeenCalledWith('kayit-1', 'processing', 'Ödeme doğrulandı', DAMGA)
    expect(yenileme).toHaveBeenCalledTimes(1)
  })

  it('başarıdan sonra düğmeler yeniden etkindir', async () => {
    kur(vi.fn(async () => BASARI))
    await acVeOnayla('İptal et', 'Müşteri vazgeçti')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(dugme('İptal et').disabled).toBe(false)
    expect(dugme('Hazırlamaya al').disabled).toBe(false)
  })

  it('bayat kayıt (eski): hata görünür, ana düğme "Kaydı yenile" olur ve router.refresh çalışır; neden korunur', async () => {
    const eylem = vi.fn(async (): Promise<IslemSonucu> => ({ ok: false, hata: { kod: 'eski' } }))
    kur(eylem)
    await acVeOnayla('İptal et', 'Müşteri vazgeçti')
    await screen.findByText('Kayıt siz bakarken değişti.')
    expect(screen.queryByRole('status')).toBeNull()
    expect(yenileme).not.toHaveBeenCalled()
    fireEvent.click(dugme('Kaydı yenile'))
    expect(yenileme).toHaveBeenCalledTimes(1)
    expect((screen.getByLabelText(/^Neden/) as HTMLTextAreaElement).value).toBe('Müşteri vazgeçti')
  })

  it.each([
    ['yetkisiz', 'Yetkiniz yok.'],
    ['yok', 'Kayıt yok.'],
    ['gecis', 'Geçiş yapılamıyor.'],
    ['ag', 'Bağlantı yok.'],
    ['kayit-yapilamadi', 'Kayıt yapılamadı.'],
  ] as const)('hata kodu %s pencerede görünür, sayfa tazelenmez, ham ileti yok', async (kod, metin) => {
    kur(vi.fn(async (): Promise<IslemSonucu> => ({ ok: false, hata: { kod } })))
    await acVeOnayla('İptal et', 'Müşteri vazgeçti')
    await screen.findByText(metin)
    expect(yenileme).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('boş neden: eylem çağrılmaz', async () => {
    const eylem = vi.fn(async () => BASARI)
    kur(eylem)
    await acVeOnayla('İptal et', '   ')
    await screen.findByText('Neden yazmanız gerekiyor.')
    expect(eylem).not.toHaveBeenCalled()
  })

  it('çift tıklamada tek çağrı', async () => {
    let bitir: (s: IslemSonucu) => void = () => undefined
    const eylem = vi.fn(() => new Promise<IslemSonucu>((cozum) => { bitir = cozum }))
    kur(eylem)
    fireEvent.click(dugme('İptal et'))
    await screen.findByRole('dialog')
    fireEvent.change(screen.getByLabelText(/^Neden/), { target: { value: 'Müşteri vazgeçti' } })
    fireEvent.click(dugme('Onayla'))
    fireEvent.click(dugme('Onayla'))
    expect(eylem).toHaveBeenCalledTimes(1)
    bitir(BASARI)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('eylem verilmemişse (ölçüm yolu) bütün düğmeler çizilir ama devre dışıdır; tıklayınca pencere açılmaz', () => {
    kur(undefined)
    for (const ad of ['Hazırlamaya al', 'İptal et']) {
      expect(dugme(ad).disabled).toBe(true)
      expect(dugme(ad).title).toBe('Henüz açık değil')
      fireEvent.click(dugme(ad))
    }
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(yenileme).not.toHaveBeenCalled()
  })

  it('beklenen damga okunamadıysa (null) yazma kapalıdır', () => {
    const eylem = vi.fn(async () => BASARI)
    kur(eylem, null)
    expect(dugme('İptal et').disabled).toBe(true)
    fireEvent.click(dugme('İptal et'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(eylem).not.toHaveBeenCalled()
  })

  it('eylem fırlatırsa ağ hatası gösterilir, ham ileti gösterilmez', async () => {
    kur(vi.fn(async (): Promise<IslemSonucu> => { throw new Error('SQLSTATE 08006 gizli') }))
    await acVeOnayla('İptal et', 'Müşteri vazgeçti')
    await screen.findByText('Bağlantı yok.')
    expect(document.body.textContent).not.toContain('SQLSTATE')
  })
})
