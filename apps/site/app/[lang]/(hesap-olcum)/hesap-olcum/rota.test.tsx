import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HesapOlcumDuzeni from './layout'
import HesapOlcumGarantiBos from './garanti-bos/page'
import HesapOlcumGarantiDolu from './garanti-dolu/page'
import HesapOlcumIadeServis from './iade-servis/page'
import HesapOlcumSiparisler from './siparisler/page'

/**
 * Hesabım ölçüm yolu (STS-58): panel ölçüm yolunun AYNI üç kilidi kapalıyken her rota 404; açıkken örnek veriyle çizilir; üretim hesap sayfasına ve
 * üretim yetki kapısına bağımlılık YOK (kaynak taraması). Ağ yok, veritabanı yok.
 */
const durum = vi.hoisted(() => ({ host: 'localhost:3000' as string | null, yonlendirilen: null as string | null }))
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (ad: string) => (ad === 'host' ? durum.host : ad === 'x-forwarded-host' ? durum.yonlendirilen : null) }),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ refresh: () => {} }),
}))

const params = (lang = 'tr') => Promise.resolve({ lang })
const sorgu = (ek: Record<string, string> = {}) => Promise.resolve(ek)

const GIRISLER: ReadonlyArray<[string, () => Promise<unknown>]> = [
  ['layout', () => HesapOlcumDuzeni({ children: null })],
  ['garanti-bos', () => HesapOlcumGarantiBos({ params: params(), searchParams: sorgu() })],
  ['garanti-dolu', () => HesapOlcumGarantiDolu({ params: params() })],
  ['siparisler', () => HesapOlcumSiparisler({ params: params(), searchParams: sorgu() })],
  ['iade-servis', () => HesapOlcumIadeServis({ params: params() })],
]

beforeEach(() => {
  durum.host = 'localhost:3000'
  durum.yonlendirilen = null
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('VENTHUB_OLCUM_PANEL', '1')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('kilitler kapalıyken her rota notFound', () => {
  it.each(GIRISLER)('%s: üretimde değişken ve host doğru olsa bile 404', async (_ad, calistir) => {
    vi.stubEnv('NODE_ENV', 'production')
    await expect(calistir()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each(GIRISLER)('%s: değişken yok ya da yanlışsa 404', async (_ad, calistir) => {
    for (const deger of ['', '0', 'true']) {
      vi.stubEnv('VENTHUB_OLCUM_PANEL', deger)
      await expect(calistir(), deger).rejects.toThrow('NEXT_NOT_FOUND')
    }
    vi.unstubAllEnvs()
    vi.stubEnv('NODE_ENV', 'development')
    delete process.env.VENTHUB_OLCUM_PANEL
    await expect(calistir(), 'tanımsız').rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each(GIRISLER)('%s: host yerel değilse ya da vekil başlığı dışarıyı gösteriyorsa 404', async (_ad, calistir) => {
    for (const host of ['yeni.venthub.com.tr', 'localhost.evil.com', '192.168.1.5:3000', null]) {
      durum.host = host
      await expect(calistir(), String(host)).rejects.toThrow('NEXT_NOT_FOUND')
    }
    durum.host = 'localhost:3000'
    durum.yonlendirilen = 'yeni.venthub.com.tr'
    await expect(calistir()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('kilitler açıkken (örnek veri)', () => {
  it('geçersiz dil 404 (sayfalar)', async () => {
    await expect(HesapOlcumGarantiBos({ params: params('de'), searchParams: sorgu() })).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(HesapOlcumGarantiDolu({ params: params('de') })).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(HesapOlcumSiparisler({ params: params('de'), searchParams: sorgu() })).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(HesapOlcumIadeServis({ params: params('de') })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each([
    ['bos', 'Hesabınıza bağlı, sevk edilmiş seri numaralı cihaz bulunamadı.'],
    ['cari', 'Hesabınız bir müşteri kaydıyla eşleşmedi; cihaz parkı gösterilemiyor.'],
    ['giris', 'Taleplerinizi görmek için giriş yapın.'],
  ])('garanti-bos ?v=%s: Garanti sekmesi açık, ilgili boş yazı, tablo yok', async (v, yazi) => {
    render((await HesapOlcumGarantiBos({ params: params(), searchParams: sorgu({ v }) })) as ReactElement)
    expect(screen.getByRole('tab', { name: 'Garantili ürünlerim' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText(yazi)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('garanti-bos: ?v yoksa ya da bilinmiyorsa "bos" varyantı', async () => {
    render((await HesapOlcumGarantiBos({ params: params(), searchParams: sorgu({ v: 'x' }) })) as ReactElement)
    expect(screen.getByText('Hesabınıza bağlı, sevk edilmiş seri numaralı cihaz bulunamadı.')).toBeTruthy()
  })

  it('garanti-dolu: üç örnek cihaz, bitişe göre sıralı; 30 gün kala kırmızı, dolmuş "Doldu"', async () => {
    render((await HesapOlcumGarantiDolu({ params: params() })) as ReactElement)
    const satirlar = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(satirlar).toHaveLength(3)
    const kalan = satirlar.map((r) => within(r).getAllByRole('cell')[4])
    expect(kalan.map((h) => h?.textContent)).toEqual(['Doldu', '30 gün', '121 gün'])
    expect(kalan.map((h) => h?.getAttribute('data-garanti-kalan'))).toEqual(['az', 'az', 'tamam'])
  })

  it('siparisler: ilk sipariş AÇIK; fatura=0 (varsayılan) → Faturayı indir yok; fatura=1 → https bağlantısı', async () => {
    render((await HesapOlcumSiparisler({ params: params(), searchParams: sorgu() })) as ReactElement)
    expect(screen.getByRole('button', { name: /ORN-1001/ }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.queryByText('Faturayı indir')).toBeNull()
    cleanup()
    render((await HesapOlcumSiparisler({ params: params(), searchParams: sorgu({ fatura: '1' }) })) as ReactElement)
    expect(screen.getByRole('link', { name: 'Faturayı indir' }).getAttribute('href')).toBe('https://fatura.example.test/e-arsiv/ORN-1001.pdf')
  })

  it('iade-servis: varsayılan Hepsi sekmesi, örnek iade kayıtları', async () => {
    render((await HesapOlcumIadeServis({ params: params() })) as ReactElement)
    expect(screen.getByRole('tab', { name: 'Hepsi' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: 'Garantili ürünlerim' }))
    expect(screen.getByText('0 cihaz')).toBeTruthy()
  })
})

describe('kaynak taraması: üretim hesap sayfasından ve yetki kapısından bağımsız', () => {
  const burasi = path.dirname(fileURLToPath(import.meta.url))
  const yorumsuz = (metin: string) => metin.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  function kaynaklar(klasor: string): string[] {
    return readdirSync(klasor).flatMap((ad) => {
      const tam = path.join(klasor, ad)
      if (statSync(tam).isDirectory()) return kaynaklar(tam)
      return /\.(ts|tsx)$/.test(ad) && !/\.(test|e2e)\.(ts|tsx)$/.test(ad) ? [tam] : []
    })
  }
  const rotaDosyalari = kaynaklar(burasi)

  it('rota dosyaları bulundu (tarama kendini boşa geçemez)', () => {
    expect(rotaDosyalari.map((d) => path.relative(burasi, d).replace(/\\/g, '/')).sort()).toEqual(['garanti-bos/page.tsx', 'garanti-dolu/page.tsx', 'iade-servis/page.tsx', 'layout.tsx', 'siparisler/page.tsx'])
  })

  it('panelKapisi çağrılmaz; lib/yetki, lib/supabase ve üretim hesap sayfası/gerçek veri servisleri içe alınmaz', () => {
    for (const dosya of rotaDosyalari) {
      const metin = yorumsuz(readFileSync(dosya, 'utf8'))
      expect(metin, dosya).not.toMatch(/panelKapisi/)
      expect(metin, dosya).not.toMatch(/lib\/yetki/)
      expect(metin, dosya).not.toMatch(/lib\/supabase/)
      expect(metin, dosya).not.toMatch(/\(vitrin\)\/hesap\/page/)
      expect(metin, dosya).not.toMatch(/lib\/hesap\/(siparis|iade|adres|ortak)'/)
    }
  })

  it('her rota dosyası: ilk iş satır içi NODE_ENV koşulu, ardından kapı dinamik içe alınır; statik içe alma yok', () => {
    for (const dosya of rotaDosyalari) {
      const metin = yorumsuz(readFileSync(dosya, 'utf8'))
      expect(metin, dosya).not.toMatch(/^import .*panel-olcum\/ortam/m)
      const govde = metin.slice(metin.indexOf('export default async function'))
      expect(govde, dosya).toMatch(
        /^export default async function [^\n]*\{\n\s*if \(process\.env\.NODE_ENV === 'production'\) notFound\(\)\n\s*const \{ panelOlcumKapisi \} = await import\('@\/lib\/panel-olcum\/ortam'\)\n\s*await panelOlcumKapisi\(\)/,
      )
    }
  })
})
