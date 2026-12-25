import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import type { KuponKaydi } from '@/lib/panel/kuponlar/okuma'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { KuponKarti } from './kupon-karti'
import { kuponMetniDilden } from './metin-dilden'

/** Kayıp güncelleme regresyonu: sunucu kaydı (updated_at) değişince düzenleme formu YENİ kayıttan kurulur, eski girdi ve açık onay penceresi kalmaz. */
const yenileme = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenileme }) }))
beforeEach(() => yenileme.mockReset())
afterEach(() => cleanup())

const T = sozluk('tr')
const METIN = kuponMetniDilden('tr')
const D1 = '2026-12-20T09:00:00.100000+00:00'
const D2 = '2026-12-21T09:00:00.200000+00:00'
const KUPON = (ek: Partial<KuponKaydi> = {}): KuponKaydi => ({
  id: 'kupon-1',
  kod: 'ORNEK10',
  tur: 'percentage',
  deger: 10,
  enAzTutar: null,
  kullanimSiniri: null,
  kullanilan: 0,
  aktif: true,
  baslangic: null,
  bitis: null,
  olusturma: '2026-12-01T10:00:00Z',
  guncelleme: D1,
  ...ek,
})
const kart = (k: KuponKaydi, guncelle: (id: string, a: Record<string, string>, n: string, b: string) => Promise<IslemSonucu>) => (
  <KuponKarti k={k} dil="tr" metin={METIN} gecmisAdresi="/tr/panel/kuponlar?k=kupon-1" eylemler={{ guncelle }} />
)
const enaz = () => screen.getByLabelText(new RegExp('^' + (T['sy.f-enaz'] ?? ''))) as HTMLInputElement
const neden = () => screen.getByLabelText(new RegExp('^' + (T['sy.neden'] ?? ''))) as HTMLInputElement
const kaydet = () => screen.getAllByRole('button', { name: T['es.kaydet'] })[0] as HTMLButtonElement

describe('KuponKarti: sunucu kaydı değişince düzenleme formu', () => {
  it('farklı damgalı yeni kayıtla yeniden çizilince alanlar YENİ kayıttan gelir, eski girilen değer kaybolur', () => {
    const guncelle = vi.fn(async (): Promise<IslemSonucu> => ({ ok: true, guncelleme: D2 }))
    const { rerender } = render(kart(KUPON(), guncelle))
    fireEvent.change(enaz(), { target: { value: '99' } })
    expect(enaz().value).toBe('99')
    rerender(kart(KUPON({ guncelleme: D2, enAzTutar: 500 }), guncelle))
    expect(enaz().value).toBe('500')
    expect(guncelle).not.toHaveBeenCalled()
  })

  it('"eski" hatası sonrası onay penceresi açıkken kayıt yenilenirse pencere kapanır, form yeni değeri gösterir; yeni değeri görmeden onaylanamaz', async () => {
    const guncelle = vi.fn(async (): Promise<IslemSonucu> => ({ ok: false, hata: { kod: 'eski' } }))
    const { rerender } = render(kart(KUPON(), guncelle))
    fireEvent.change(enaz(), { target: { value: '99' } })
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    fireEvent.change(neden(), { target: { value: 'Kampanya' } })
    fireEvent.click(screen.getByRole('button', { name: T['sy.onayla'] }))
    await waitFor(() => expect(screen.getByText(T['sy.hata-eski'] ?? '')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: T['sy.yenile'] }))
    expect(yenileme).toHaveBeenCalledTimes(1)
    rerender(kart(KUPON({ guncelleme: D2, enAzTutar: 500 }), guncelle))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(enaz().value).toBe('500')
    // Yeni kayıtta değişiklik yok: Kaydet devre dışı, eski girdiyle (99) yeni kayda yazılamaz.
    expect(kaydet().disabled).toBe(true)
    expect(guncelle).toHaveBeenCalledTimes(1)
  })
})
