import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { DisaAktarSonucu } from '@/lib/panel/teklifler/disa-aktar'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'

import { TekliflerGovdesi } from './govde'

/**
 * Teklifler toplu işleri (STS-162): "Dışa aktar" ekranda süzülen kümeyi CSV indirir (sunucu eylemi), bağlı olmayan toplu işler
 * (PDF / Yazdır, Sil) sessiz kalmaz ve "Henüz açık değil" yazar. Ağ yok: eylem ve indirme sahte.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
const indir = vi.hoisted(() => vi.fn())
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir }))
afterEach(() => cleanup())

const T = teklifMetniDilden('tr')

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const TAMAM: DisaAktarSonucu = { ok: true, dosyaAdi: 'teklifler.csv', icerik: 'x', satir: 4, kesildi: false }
const csvEylem = vi.fn<(dil: string, suzgec?: unknown, secili?: readonly string[]) => Promise<DisaAktarSonucu>>()

const ac = async (csv: boolean) => render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(false)), lang: 'tr', sorgu: teklifSorgusu(undefined), ...(csv ? { csvEylemi: csvEylem } : {}), simdi: OLCUM_SIMDI })))

/** İlk satırı seçer; seçim çubuğundaki toplu işler görünür. */
async function satirSec(): Promise<void> {
  await screen.findByRole('heading', { name: 'Teklifler' })
  const kutular = await screen.findAllByRole('checkbox')
  const satirKutusu = kutular.find((k: HTMLElement) => k.closest('tbody') !== null) ?? kutular[1]
  if (satirKutusu === undefined) throw new Error('satır seçim kutusu yok')
  fireEvent.click(satirKutusu)
}
const toplu = (ad: string): HTMLElement => screen.getAllByRole('button', { name: ad })[0] as HTMLElement

beforeEach(() => {
  csvEylem.mockReset()
  indir.mockReset()
  csvEylem.mockResolvedValue(TAMAM)
})

describe('toplu Dışa aktar', () => {
  it('seçili kimlikleri sunucu eylemine gönderir (ekran süzgeci gitmez), dosyayı indirir ve satır sayısını yazar', async () => {
    await ac(true)
    await satirSec()
    fireEvent.click(toplu(T['dt.disa-aktar'] ?? ''))
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(1))
    // Prototip: toplu Dışa aktar yalnız SEÇİLİ kayıtları indirir; seçili kimlik üçüncü parametredir. Ekran süzgeci seçili dosyaya UYGULANMAZ (STS-167): ikinci parametre boştur.
    expect(csvEylem).toHaveBeenCalledWith('tr', undefined, [expect.stringMatching(/^[0-9a-f-]{36}$/i)])
    expect(csvEylem.mock.calls[0]?.[2]).toHaveLength(1)
    await waitFor(() => expect(indir).toHaveBeenCalledWith('teklifler.csv', 'x', 'text/csv;charset=utf-8'))
    expect(await screen.findByText(/4/, { selector: '[data-kopya-iletisi]' })).toBeTruthy()
  })

  it.each([
    ['gecersiz-secim', 'tkl.csv-hata-secim'],
    ['cok-secim', 'tkl.csv-cok-secim'],
  ] as const)('seçim reddi %s: dosya inmez, ileti yazılır', async (kod, anahtar) => {
    csvEylem.mockResolvedValue({ ok: false, hata: { kod } })
    await ac(true)
    await satirSec()
    fireEvent.click(toplu(T['dt.disa-aktar'] ?? ''))
    expect(await screen.findByText(T[anahtar] ?? '')).toBeTruthy()
    expect(indir).not.toHaveBeenCalled()
  })

  it('seçilenlerin bir kısmı dosyaya girmediyse sessiz kalınmaz: "N seçili tekliften M tanesi"', async () => {
    csvEylem.mockResolvedValue({ ok: true, dosyaAdi: 'teklifler.csv', icerik: 'x', satir: 0, kesildi: false })
    await ac(true)
    await satirSec()
    fireEvent.click(toplu(T['dt.disa-aktar'] ?? ''))
    expect(await screen.findByText(/1 seçili tekliften 0 tanesi/)).toBeTruthy()
  })

  it('sunucu reddederse dosya inmez ve hata metni yazılır', async () => {
    csvEylem.mockResolvedValue({ ok: false, hata: { kod: 'iz-yazilamadi' } })
    await ac(true)
    await satirSec()
    fireEvent.click(toplu(T['dt.disa-aktar'] ?? ''))
    expect(await screen.findByText(T['tkl.csv-hata-iz'] ?? '')).toBeTruthy()
    expect(indir).not.toHaveBeenCalled()
  })

  it('eylem verilmediyse (ölçüm yolu) çağrı yapılmaz ve "Henüz açık değil" yazılır', async () => {
    await ac(false)
    await satirSec()
    fireEvent.click(toplu(T['dt.disa-aktar'] ?? ''))
    expect(await screen.findByText(T['pu.henuz-acik-degil'] ?? '', { selector: '[data-kopya-iletisi]' })).toBeTruthy()
    expect(csvEylem).not.toHaveBeenCalled()
    expect(indir).not.toHaveBeenCalled()
  })
})

describe('bağlı olmayan toplu işler sessiz kalmaz', () => {
  it.each([['tk.toplu-pdf'], ['tk.sil']])('%s basınca "Henüz açık değil" yazar', async (anahtar: string) => {
    await ac(true)
    await satirSec()
    fireEvent.click(toplu(T[anahtar] ?? ''))
    expect(await screen.findByText(T['pu.henuz-acik-degil'] ?? '', { selector: '[data-kopya-iletisi]' })).toBeTruthy()
    expect(csvEylem).not.toHaveBeenCalled()
  })
})
