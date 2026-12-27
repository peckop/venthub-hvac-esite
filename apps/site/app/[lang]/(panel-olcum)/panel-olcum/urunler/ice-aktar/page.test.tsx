import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ADIMLAR, adimOku, ornekIlkDurum } from '@/lib/panel-olcum/ice-aktar-ornek'
import PanelOlcumIceAktar from './page'

/**
 * Ölçüm yolu › İçe aktar kutusu: her `?adim=` doğrudan, gerçek dosya yüklemeden çizilir (kapı ilk iş; kilit testleri rota.test.tsx'te).
 */
const durum = vi.hoisted(() => ({ host: 'localhost:3000' as string | null }))
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (ad: string) => (ad === 'host' ? durum.host : null) }),
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: vi.fn() }))

beforeEach(() => {
  durum.host = 'localhost:3000'
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('VENTHUB_OLCUM_PANEL', '1')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

async function ciz(adim?: string, lang = 'tr') {
  const dugum = (await PanelOlcumIceAktar({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(adim === undefined ? {} : { adim }) })) as ReactElement
  return render(dugum)
}

describe('adimOku', () => {
  it('yalnız bilinen adımları kabul eder (dizi ilk değeri alınır); gerisi boş kutu', () => {
    expect([...ADIMLAR]).toEqual(['onizleme', 'hata', 'bitti', 'temiz', 'ag'])
    expect(adimOku('hata')).toBe('hata')
    expect(adimOku(['bitti', 'hata'])).toBe('bitti')
    expect(adimOku('bilinmeyen')).toBeNull()
    expect(adimOku(undefined)).toBeNull()
  })
})

describe('ornekIlkDurum (örnek dosyadan gerçek önizleme)', () => {
  it('onizleme: 3 yeni, 3 güncel, 1 yeni seri, hata yok; hata: 11 hatalı satır', async () => {
    const o = await ornekIlkDurum('onizleme')
    expect(o?.onizleme.ozet).toMatchObject({ yeni: 3, guncel: 3, yeniSeri: 1, hatali: 0 })
    const h = await ornekIlkDurum('hata')
    expect(h?.onizleme.ozet).toMatchObject({ yeni: 1, guncel: 1, hatali: 11 })
    expect(new Set(h?.onizleme.hatalar.map((x) => x.hata))).toEqual(new Set(['kod-yok', 'kod-tekrar', 'para', 'kdv', 'sitede', 'fiyat', 'ad-yok', 'seri-yok', 'tur']))
  })

  it('sonuç adımları: bitti kısmi (iki red), temiz hatasız, ag gerçek akıştan (tüm satırlar ag hatası)', async () => {
    expect((await ornekIlkDurum('bitti'))?.sonuc?.rapor.hatalar).toHaveLength(2)
    expect((await ornekIlkDurum('temiz'))?.sonuc?.rapor.hatalar).toEqual([])
    const ag = await ornekIlkDurum('ag')
    expect(ag?.sonuc?.genel).toBe('ag')
    expect(ag?.sonuc?.rapor.hatalar.every((x) => x.hata === 'ag')).toBe(true)
    expect(ag?.sonuc?.rapor.hatalar).toHaveLength(6)
    expect(await ornekIlkDurum(null)).toBeUndefined()
  })
})

describe('sayfa (kutu açık, her adım doğrudan)', () => {
  it('adımsız: boş kutu, Uygula kapalı', async () => {
    await ciz()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Excel ile içe aktar')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Uygula' }).hasAttribute('disabled')).toBe(true)
    expect(document.querySelector('[data-ia-onizleme]')).toBeNull()
  })

  it('onizleme: özet ve görünür uyarılar (teknik değer, yazılmayan sütunlar); hata dosyası düğmesi yok', async () => {
    await ciz('onizleme')
    expect(screen.getByText('3 yeni · 3 güncellenecek · 1 yeni seri · 0 hatalı satır')).toBeTruthy()
    expect(screen.getByText(/VNT-315\): debi sayı değil/)).toBeTruthy()
    expect(screen.getAllByText(/Bu sütun henüz yazılmıyor/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /satırı indir/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Uygula' }).hasAttribute('disabled')).toBe(false)
  })

  it('hata: ilk 8 satır + "… ve 3 hatalı satır daha" + hata dosyası düğmesi; Uygula açık (geçerli satırlar var)', async () => {
    await ciz('hata')
    expect(screen.getByText('1 yeni · 1 güncellenecek · 0 yeni seri · 11 hatalı satır')).toBeTruthy()
    const liste = document.querySelector('[data-ia-hatalar]') as HTMLElement
    expect(within(liste).getAllByRole('listitem')).toHaveLength(9)
    expect(within(liste).getByText('… ve 3 hatalı satır daha')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hatalı 11 satırı indir (düzeltip yeniden yükleyin)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Uygula' }).hasAttribute('disabled')).toBe(false)
  })

  it('bitti: kısmi sonuç, üç uyarı sınıfı ve reddedilen satırlar; Uygula yerine Kapat', async () => {
    await ciz('bitti')
    const sonuc = document.querySelector('[data-ia-sonuc]') as HTMLElement
    expect(within(sonuc).getByText('2 yeni eklendi, 2 güncellendi; 2 satır yazılamadı.')).toBeTruthy()
    expect(within(sonuc).getByText(/1 yeni ürün taslak olarak eklendi/)).toBeTruthy()
    expect(within(sonuc).getByText(/1 ürün arşivde olduğu için/)).toBeTruthy()
    expect(within(sonuc).getByText(/4 teknik değer yazılmadı/)).toBeTruthy()
    expect(within(sonuc).getByText(/3\. satır \(VNT-200\): Ürün siz okuduktan sonra değişti/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Uygula' })).toBeNull()
  })

  it('temiz: tek satırlık "3 yeni eklendi, 3 güncellendi."; ag: sonuç doğrulanamadı', async () => {
    await ciz('temiz')
    expect(screen.getByText('3 yeni eklendi, 3 güncellendi.')).toBeTruthy()
    cleanup()
    await ciz('ag')
    expect(screen.getByText('Sonuç doğrulanamadı; satırlar yazılmış olabilir. Dosyayı yeniden yükleyip tekrar deneyin.')).toBeTruthy()
    expect(screen.getByText('0 yeni eklendi, 0 güncellendi; 6 satır yazılamadı.')).toBeTruthy()
  })

  it('EN sözlükle aynı adımlar İngilizce çizilir', async () => {
    await ciz('hata', 'en')
    expect(screen.getByText('Import from Excel')).toBeTruthy()
    expect(screen.getByText('1 new · 1 to update · 0 new series · 11 rows with errors')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy()
  })

  it('kutu kapatılınca "İçe aktar" düğmesiyle yeniden açılır ve başlangıç durumuna döner; sahte yazma sonucu görünür', async () => {
    await ciz('onizleme')
    fireEvent.click(screen.getAllByRole('button', { name: 'Kapat' })[0] as HTMLElement)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'İçe aktar' }))
    expect(screen.getByText('3 yeni · 3 güncellenecek · 1 yeni seri · 0 hatalı satır')).toBeTruthy()
  })

  it('kilitler kapalıyken 404 (kapı ilk iş)', async () => {
    vi.stubEnv('VENTHUB_OLCUM_PANEL', '')
    await expect(PanelOlcumIceAktar({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
