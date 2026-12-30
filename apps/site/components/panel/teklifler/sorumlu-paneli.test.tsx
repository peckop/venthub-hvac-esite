import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import type { AdayOkumasi, SorumluSonucu } from '@/lib/panel/teklifler/sorumlu-yazma'

import { parcaParca, SorumluPaneli } from './sorumlu-paneli'

const T = teklifMetniDilden('tr')
const M = (a: string): string => T[a] ?? ''
const K1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const K2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const IDLER = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'] as const
const ADAYLAR: AdayOkumasi = { durum: 'tamam', adaylar: [{ id: K1, ad: 'Ali Kaya' }, { id: K2, ad: 'Elif Yıldız' }] }

afterEach(() => cleanup())

function ac(ata: (t: readonly string[], k: string) => Promise<SorumluSonucu>, adaylar: Promise<AdayOkumasi> = Promise.resolve(ADAYLAR)) {
  const onBitti = vi.fn()
  const onKapat = vi.fn()
  render(<SorumluPaneli acik teklifler={IDLER} mobil={false} M={M} adaylariGetir={() => adaylar} ata={ata} onKapat={onKapat} onBitti={onBitti} />)
  return { onBitti, onKapat }
}

const ataDugmesi = (): HTMLButtonElement => screen.getByRole('button', { name: T['tkl.sorumlu-ata'] }) as HTMLButtonElement

describe('Sorumlu değiştir paneli', () => {
  it('not seçili sayıyı söyler; Ata sorumlu seçilmeden KAPALI, seçince açılır ve seçili kimliklerle çağrılır', async () => {
    const ata = vi.fn(async (): Promise<SorumluSonucu> => ({ ok: true, atanan: 2 }))
    const { onBitti } = ac(ata)
    const not = screen.getByText('Seçili 2 teklife aynı sorumlu atanır.')
    expect(not).toBeTruthy()
    // Prototip ölçüsü (Tasarım ölçümü): açıklama p 19,5 px (satır yüksekliği 1,5 × 13) ve altında 12 px boşluk.
    expect(not.style.lineHeight).toBe('1.5')
    expect(not.style.margin).toBe('0 0 var(--bosluk-12)')
    const secici = (await screen.findByRole('combobox')) as HTMLSelectElement
    expect(ataDugmesi().disabled).toBe(true)
    fireEvent.change(secici, { target: { value: K2 } })
    expect(ataDugmesi().disabled).toBe(false)
    fireEvent.click(ataDugmesi())
    await waitFor(() => expect(onBitti).toHaveBeenCalledWith(2, 'Elif Yıldız'))
    expect(ata).toHaveBeenCalledWith([...IDLER], K2)
  })

  it('yetki hatası: ileti görünür, panel kapanmaz, onBitti çağrılmaz', async () => {
    const { onBitti } = ac(async () => ({ ok: false, atanan: 0, hatali: [{ id: IDLER[0], kod: 'yetkisiz' }], kod: 'yetkisiz' }))
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: K1 } })
    fireEvent.click(ataDugmesi())
    expect(await screen.findByText(T['tkl.sorumlu-h-yetkisiz'] ?? '')).toBeTruthy()
    expect(onBitti).not.toHaveBeenCalled()
  })

  it('kısmi başarı: atananlar bildirilir, yeniden denemede yalnız atanamayanlar gider', async () => {
    const ata = vi
      .fn<(t: readonly string[], k: string) => Promise<SorumluSonucu>>()
      .mockResolvedValueOnce({ ok: false, atanan: 1, hatali: [{ id: IDLER[1], kod: 'teklif-yok' }], kod: 'teklif-yok' })
      .mockResolvedValueOnce({ ok: true, atanan: 1 })
    const { onBitti } = ac(ata)
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: K1 } })
    fireEvent.click(ataDugmesi())
    expect(await screen.findByText('1 teklife atandı, 1 teklife atanamadı. Yeniden deneyin.')).toBeTruthy()
    fireEvent.click(ataDugmesi())
    await waitFor(() => expect(onBitti).toHaveBeenCalledWith(1, 'Ali Kaya'))
    expect(ata.mock.calls[1]).toEqual([[IDLER[1]], K1])
  })

  it('silinmiş hedef kullanıcı ve ağ hatası kendi iletisini verir; sunucu eylemi fırlatırsa ağ iletisi', async () => {
    ac(async () => ({ ok: false, atanan: 0, hatali: [{ id: IDLER[0], kod: 'hedef-gecersiz' }], kod: 'hedef-gecersiz' }))
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: K1 } })
    fireEvent.click(ataDugmesi())
    expect(await screen.findByText(T['tkl.sorumlu-h-hedef'] ?? '')).toBeTruthy()
    cleanup()
    ac(async () => {
      throw new Error('kopuk')
    })
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: K1 } })
    fireEvent.click(ataDugmesi())
    expect(await screen.findByText(T['tkl.sorumlu-h-ag'] ?? '')).toBeTruthy()
  })

  it('kişi listesi okunamazsa seçici çizilmez, hata yazılır ve Ata kapalı kalır; boş listede "kimse yok"', async () => {
    ac(async () => ({ ok: true, atanan: 0 }), Promise.resolve({ durum: 'olculemedi' }))
    expect(await screen.findByText(T['tkl.sorumlu-okunamadi-kisi'] ?? '')).toBeTruthy()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(ataDugmesi().disabled).toBe(true)
    cleanup()
    ac(async () => ({ ok: true, atanan: 0 }), Promise.resolve({ durum: 'tamam', adaylar: [] }))
    expect(await screen.findByText(T['tkl.sorumlu-aday-yok'] ?? '')).toBeTruthy()
  })
})

describe('parcaParca (100\'den çok seçim)', () => {
  const kimlikler = (n: number): string[] => Array.from({ length: n }, (_, i) => `id-${i}`)

  it('250 teklif 100+100+50 parçada gider, atananlar toplanır', async () => {
    const cagir = vi.fn(async (p: readonly string[]): Promise<SorumluSonucu> => ({ ok: true, atanan: p.length }))
    expect(await parcaParca(kimlikler(250), cagir)).toEqual({ ok: true, atanan: 250 })
    expect(cagir.mock.calls.map((c) => c[0].length)).toEqual([100, 100, 50])
  })

  it('ikinci parçada hata: orada dur, o parçanın hatalıları + denenmeyen üçüncü parça aynı kodla hatalıya girer', async () => {
    const yanitlar: SorumluSonucu[] = [
      { ok: true, atanan: 100 },
      { ok: false, atanan: 40, hatali: [{ id: 'id-140', kod: 'yetkisiz' }], kod: 'yetkisiz' },
    ]
    let i = 0
    const cagir = vi.fn(async (): Promise<SorumluSonucu> => yanitlar[i++] ?? { ok: true, atanan: 0 })
    const s = await parcaParca(kimlikler(250), cagir)
    expect(cagir).toHaveBeenCalledTimes(2)
    expect(s.ok).toBe(false)
    if (s.ok) return
    expect(s.atanan).toBe(140)
    expect(s.kod).toBe('yetkisiz')
    expect(s.hatali).toHaveLength(1 + 50)
    expect(s.hatali[0]).toEqual({ id: 'id-140', kod: 'yetkisiz' })
    expect(s.hatali[1]).toEqual({ id: 'id-200', kod: 'yetkisiz' })
  })
})
