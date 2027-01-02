import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import type { KuponKaydi } from '@/lib/panel/kuponlar/okuma'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { KuponKarti } from './kupon-karti'
import { kuponMetniDilden } from './metin-dilden'

/**
 * Sunucu kaydı (updated_at) değişince düzenleme formu: bileşen YENİDEN KURULMAZ (üstte `key` yok), böylece başarı iletisi ve yazılan girdi kalır;
 * kullanıcının dokunmadığı alan yeni kaydı alır, dokunduğu alan korunur; açık onay penceresi kayıt damgası değişince kapanır; kayıp güncelleme olmaz
 * (yalnız dokunulan alan, YENİ damgayla gider).
 */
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
type Guncelle = (id: string, a: Record<string, string>, n: string, b: string) => Promise<IslemSonucu>
const kart = (k: KuponKaydi, guncelle: Guncelle) => <KuponKarti k={k} dil="tr" metin={METIN} gecmisAdresi="/tr/panel/kuponlar?k=kupon-1" eylemler={{ guncelle }} />
const kacis = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const etiketli = (anahtar: 'sy.f-enaz' | 'sy.f-sinir' | 'sy.neden') => screen.getByLabelText(new RegExp('^' + kacis(T[anahtar] ?? ''))) as HTMLInputElement
const enaz = () => etiketli('sy.f-enaz')
const sinir = () => etiketli('sy.f-sinir')
const neden = () => etiketli('sy.neden')
const kaydet = () => screen.getAllByRole('button', { name: T['es.kaydet'] })[0] as HTMLButtonElement
const onaylaDugmesi = () => screen.getByRole('button', { name: T['sy.onayla'] })

describe('KuponKarti: sunucu kaydı değişince düzenleme formu', () => {
  it('kullanıcı dokunmadıysa yeni kayıtla yeniden çizilince alanlar YENİ kayıttan gelir', () => {
    const guncelle = vi.fn(async (): Promise<IslemSonucu> => ({ ok: true, guncelleme: D2 }))
    const { rerender } = render(kart(KUPON(), guncelle))
    expect(enaz().value).toBe('')
    rerender(kart(KUPON({ guncelleme: D2, enAzTutar: 500 }), guncelle))
    expect(enaz().value).toBe('500')
    expect(guncelle).not.toHaveBeenCalled()
  })

  it('dokunulan alan korunur, dokunulmayan alan yeni ilk değeri alır (girdi silinmez, başkasının değişikliği görünür)', () => {
    const guncelle = vi.fn(async (): Promise<IslemSonucu> => ({ ok: true, guncelleme: D2 }))
    const { rerender } = render(kart(KUPON(), guncelle))
    fireEvent.change(enaz(), { target: { value: '99' } })
    rerender(kart(KUPON({ guncelleme: D2, kullanimSiniri: 7 }), guncelle))
    expect(enaz().value).toBe('99')
    expect(sinir().value).toBe('7')
    expect(guncelle).not.toHaveBeenCalled()
  })

  it('çakışma: kullanıcının dokunduğu alanı sunucu da değiştirdiyse sunucunun yeni değeri kazanır (görülmeyen değişiklik yeni damgayla ezilmez)', () => {
    const guncelle = vi.fn(async (): Promise<IslemSonucu> => ({ ok: true, guncelleme: D2 }))
    const { rerender } = render(kart(KUPON(), guncelle))
    fireEvent.change(enaz(), { target: { value: '99' } })
    rerender(kart(KUPON({ guncelleme: D2, enAzTutar: 500 }), guncelle))
    expect(enaz().value).toBe('500')
    expect(kaydet().disabled).toBe(true)
    expect(guncelle).not.toHaveBeenCalled()
  })

  it('"eski" hatası, Yenile ve yeni kayıt: pencere kapanır, yazılan girdi KALIR; onaylanınca yalnız dokunulan alan YENİ damgayla gider', async () => {
    const guncelle = vi.fn<Guncelle>(async (_id, _a, _n, baz) => (baz === D1 ? { ok: false, hata: { kod: 'eski' } } : { ok: true, guncelleme: '2026-12-22T09:00:00Z' }))
    const { rerender } = render(kart(KUPON(), guncelle))
    fireEvent.change(enaz(), { target: { value: '99' } })
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    fireEvent.change(neden(), { target: { value: 'Kampanya' } })
    fireEvent.click(onaylaDugmesi())
    await waitFor(() => expect(screen.getByText(T['sy.hata-eski'] ?? '')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: T['sy.yenile'] }))
    expect(yenileme).toHaveBeenCalledTimes(1)
    rerender(kart(KUPON({ guncelleme: D2, kullanimSiniri: 7 }), guncelle))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(enaz().value).toBe('99')
    expect(sinir().value).toBe('7')
    // Eski damgayla yazılamaz: yeni onay yeni kayıt görüldükten sonra, yeni damgayla ve yalnız dokunulan alanla gider.
    expect(kaydet().disabled).toBe(false)
    expect(guncelle).toHaveBeenCalledTimes(1)
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    fireEvent.change(neden(), { target: { value: 'Kampanya 2' } })
    fireEvent.click(onaylaDugmesi())
    await waitFor(() => expect(guncelle).toHaveBeenCalledTimes(2))
    expect(guncelle).toHaveBeenLastCalledWith('kupon-1', { enaz: '99' }, 'Kampanya 2', D2)
  })

  it('kayıttan sonra sayfa yenilenip yeni kayıt gelse de "Değişiklik kaydedildi" iletisi kaybolmaz', async () => {
    const guncelle = vi.fn(async (): Promise<IslemSonucu> => ({ ok: true, guncelleme: D2 }))
    const { rerender } = render(kart(KUPON(), guncelle))
    fireEvent.change(enaz(), { target: { value: '99' } })
    fireEvent.click(kaydet())
    await screen.findByRole('dialog')
    fireEvent.change(neden(), { target: { value: 'Kampanya' } })
    fireEvent.click(onaylaDugmesi())
    await waitFor(() => expect(screen.getAllByText(METIN['sy.oldu-islem']).length).toBeGreaterThan(0))
    expect(yenileme).toHaveBeenCalledTimes(1)
    // Sunucu değeri normalleştirmiş olabilir ('99' -> '99.0' gibi): kaydedilen alan dokunulmuş sayılmaz, yeni ilk değeri alır; değişiklik kalmaz.
    rerender(kart(KUPON({ guncelleme: D2, enAzTutar: 99.5 }), guncelle))
    expect(screen.getAllByText(METIN['sy.oldu-islem']).length).toBeGreaterThan(0)
    expect(enaz().value).toBe('99.5')
    expect(kaydet().disabled).toBe(true)
  })
})
