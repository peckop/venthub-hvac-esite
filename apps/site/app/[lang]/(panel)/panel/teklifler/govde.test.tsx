import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'
import type { TeklifOkuma } from '@/lib/panel/teklifler/okuma'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'

import { TekliflerGovdesi } from './govde'

/** Teklifler GÖVDESİ (STS-141): ölçüm yolunun örnek verisiyle (prototipteki 18 kayıt) çizilir; yazan hiçbir işlem çalışmaz. Ağ yok. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
afterEach(() => cleanup())

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const T = sozluk('tr')
const ac = async (okuma: TeklifOkuma, adres: Record<string, string> | undefined = undefined, lang: 'tr' | 'en' = 'tr') =>
  render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(okuma), lang, sorgu: teklifSorgusu(adres), simdi: OLCUM_SIMDI })))

const tamOkuma = (): Extract<TeklifOkuma, { durum: 'tamam' }> => {
  const o = olcumOkumasi(false)
  if (o.durum !== 'tamam') throw new Error('örnek okuma beklenen biçimde değil')
  return o
}

describe('TekliflerGovdesi', () => {
  it('örnek veri (18 kayıt): başlık, özet satırı (n · açık · süzgece uyan), "Yeni teklif" ve CSV düğmeleri KAPALI (eylem yok)', async () => {
    await ac(olcumOkumasi(false))
    expect(await screen.findByRole('heading', { name: 'Teklifler' })).toBeTruthy()
    // Elle: 18 kayıt; açık = 7 taslak (3 onay bekliyor dahil) + 4 gönderildi + 2 kabul = 13.
    expect(screen.getByText('18 teklif · 13 açık · süzgece uyan 18')).toBeTruthy()
    for (const ad of [T['tk.yeni'], T['kh.csv']]) {
      const d = screen.getByRole('button', { name: ad }) as HTMLButtonElement
      expect(d.disabled, ad).toBe(true)
    }
  })

  it('sayaç kartları: onay bekleyen kapalı ("Henüz açık değil", sayı yok); cevapsız 0, süresi dolacak 4 (TK42, 43, 46, 49), siparişe çevrilecek 2 (TK38, 39)', async () => {
    await ac(olcumOkumasi(false))
    const grup = await screen.findByRole('group', { name: 'İşi bekleyen teklifler' })
    const onay = within(grup).getByRole('button', { name: /Onay bekliyor/ }) as HTMLButtonElement
    expect(onay.disabled).toBe(true)
    expect(onay.textContent).toContain(T['pu.henuz-acik-degil'])
    const sayi = (id: string): string => grup.querySelector(`[data-sayac="${id}"] b`)?.textContent ?? ''
    expect([sayi('cevapsiz'), sayi('dolacak'), sayi('siparise')]).toEqual(['0', '4', '2'])
    // Süresi dolacak tutarı elle: (98.500 + 142.800 + 88.750 + 76.250) × 1,2 = 487.560 (KDV dahil).
    expect((grup.querySelector('[data-sayac="dolacak"]')?.textContent ?? '').replace(/\u00a0/g, ' ')).toContain('₺487.560,00')
  })

  it('hızlı görünüm: Süresi dolacak çipine basınca özet süzgece uyan 4 olur, tekrar basınca kalkar; "Süzgeci temizle" boş yazar', async () => {
    await ac(olcumOkumasi(false))
    const cip = await screen.findByRole('button', { name: new RegExp(`^${T['tk.hz-dolacak']} · 4$`, 'u') })
    fireEvent.click(cip)
    expect(screen.getByText('18 teklif · 13 açık · süzgece uyan 4')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: T['bl.suzgec-temizle'] ?? '' })[0] as HTMLElement)
    expect(screen.getByText('18 teklif · 13 açık · süzgece uyan 18')).toBeTruthy()
    expect(window.location.search).not.toContain('*')
  })

  it('onay bekliyor hızlı görünümü kapalı çip: etkin değil', async () => {
    await ac(olcumOkumasi(false))
    const cip = await screen.findByRole('button', { name: /^Onay bekliyor · Henüz açık değil$/ })
    expect((cip as HTMLButtonElement).disabled).toBe(true)
  })

  it('tablo: KDV dahil tutar (TK20260034: 88.300 × 1,2 = 105.960,00), revizyon (Rev. 2 → R3), canlı durum adı Reddedildi, prototip numaraları', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const metin = (document.body.textContent ?? '').replace(/\u00a0/g, ' ')
    expect(metin).toContain('105.960,00')
    expect(metin).toContain('R3')
    expect(metin).toContain('Reddedildi')
    expect(metin).toContain('TK20260034')
    expect(metin).toContain('Örnek Firma U')
    expect(metin).toContain('10 kalem')
  })

  it('durum payı çubuğu çizilir (açık durumların KDV dahil tutar payı, elle hesaplanmış), Takvim ve Görünüm kaydet "Henüz açık değil" kapalı', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    // Elle: taslak 878.640 · gönderildi 390.000 · kabul 269.940 · siparişe döndü 394.680; toplam 1.933.260 → %45,4 · %20,2 · %14 · %20,4.
    const genislik = (durum: string): string | undefined => (document.querySelector(`[data-pano-pay] span[data-durum="${durum}"]`) as HTMLElement | null)?.style.width
    expect([genislik('taslak'), genislik('gonderildi'), genislik('kabul'), genislik('siparise_dondu')]).toEqual(['45.4%', '20.2%', '14%', '20.4%'])
    const kaydet = screen.getByRole('button', { name: new RegExp(T['lt.gorunum-kaydet'] ?? '', 'u') }) as HTMLButtonElement
    expect(kaydet.disabled).toBe(true)
    fireEvent.click(screen.getByText(/Takvim · /u))
    expect(document.querySelectorAll('tr.vh-tablo-grup').length).toBeGreaterThan(0)
    expect(screen.queryByRole('heading', { name: 'Teklifler' })).not.toBeNull()
  })

  it('tutarı bilinmeyen teklif varsa çubuk çizilmez (uydurma pay yok)', async () => {
    const o = tamOkuma()
    const ilkTaslak = o.teklifler.findIndex((t) => t.durum === 'taslak')
    await ac({ ...o, teklifler: o.teklifler.map((t, i) => (i === ilkTaslak ? { ...t, genel: null } : t)) })
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelector('[data-pano-pay]')).toBeNull()
  })

  it('liste varsayılan olarak duruma göre gruplanır ve yalnız gecikmiş teklifte (TK20260047, süresi doldu) durum hücresinde "Gecikti" yazar', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelectorAll('tr.vh-tablo-grup').length).toBeGreaterThan(1)
    const gecikti = T['tk.pano-gecikti'] ?? 'Gecikti'
    expect((document.body.textContent ?? '').split(gecikti).length - 1).toBe(1)
  })

  it('grup toplamı: tutarı bilinen gruplarda yazılır (Kabul ₺269.940, Gönderildi ₺390.000), tutarı eksik teklif içeren grupta hiç toplam yazılmaz', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const grupMetni = (ad: string): string => ([...document.querySelectorAll('tr.vh-tablo-grup')].find((s) => (s.textContent ?? '').includes(ad))?.textContent ?? '').replace(/\u00a0/g, ' ')
    expect(grupMetni(T['bl.d-kabul'] ?? 'Kabul')).toContain('₺269.940')
    expect(grupMetni(T['bl.d-gonderildi'] ?? 'Gönderildi')).toContain('₺390.000')
    cleanup()
    const o = tamOkuma()
    let bir = false
    await ac({
      ...o,
      teklifler: o.teklifler.map((t) => {
        if (t.durum !== 'gonderildi' || bir) return t
        bir = true
        return { ...t, genel: null }
      }),
    })
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(grupMetni(T['bl.d-gonderildi'] ?? 'Gönderildi')).not.toContain('₺')
    expect(grupMetni(T['bl.d-gonderildi'] ?? 'Gönderildi')).toContain(T['bl.d-gonderildi'] ?? 'Gönderildi')
  })

  it('pano: kazanma oranı %71,4 (5 kazanılan / 2 kaybedilen) ve sütun adları', async () => {
    await ac(olcumOkumasi(false), { g: 'pano' })
    expect(await screen.findByText('%71,4')).toBeTruthy()
    expect(document.body.textContent).toContain('Onay bekliyor')
  })

  it('boş liste: "Henüz teklif yok."; okunamadı ve yetkisiz ayrı uyarılardır (boş liste gibi gösterilmez)', async () => {
    await ac(olcumOkumasi(true))
    expect((await screen.findAllByText('Henüz teklif yok.')).length).toBeGreaterThan(0)
    cleanup()
    await ac({ durum: 'olculemedi' })
    expect((await screen.findByRole('alert')).textContent).toContain('okunamadı')
    expect(screen.queryByText('Henüz teklif yok.')).toBeNull()
    cleanup()
    await ac({ durum: 'yetkisiz' })
    expect((await screen.findByRole('alert')).textContent).toBe(T['sy.goruntuleme-yok'])
  })

  it('kesildi: sınır uyarısı çizilir', async () => {
    await ac({ ...tamOkuma(), kesildi: true })
    expect((await screen.findAllByRole('status')).some((s) => s.textContent?.includes('En yeni 200'))).toBe(true)
  })

  it('İngilizce: başlık ve düğmeler İngilizce', async () => {
    await ac(olcumOkumasi(false), undefined, 'en')
    expect(await screen.findByRole('heading', { name: 'Quotes' })).toBeTruthy()
    expect(document.body.textContent).toContain('quotes')
  })
})
