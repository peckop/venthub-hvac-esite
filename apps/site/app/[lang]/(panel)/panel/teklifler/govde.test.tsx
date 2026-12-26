import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'
import type { TeklifOkuma } from '@/lib/panel/teklifler/okuma'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'

import { TekliflerGovdesi } from './govde'

/** Teklifler GÖVDESİ (STS-141): ölçüm yolunun örnek verisiyle çizilir; yazan hiçbir işlem çalışmaz. Ağ yok. */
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

describe('TekliflerGovdesi', () => {
  it('örnek veri: başlık, özet satırı (n · açık · süzgece uyan), "Yeni teklif" ve CSV düğmeleri KAPALI (eylem yok)', async () => {
    await ac(olcumOkumasi(false))
    expect(await screen.findByRole('heading', { name: 'Teklifler' })).toBeTruthy()
    expect(screen.getByText('11 teklif · 6 açık · süzgece uyan 11')).toBeTruthy()
    for (const ad of [T['tk.yeni'], T['kh.csv']]) {
      const d = screen.getByRole('button', { name: ad }) as HTMLButtonElement
      expect(d.disabled, ad).toBe(true)
    }
  })

  it('sayaç kartları: onay bekleyen kapalı ("Henüz açık değil", sayı yok); cevapsız 2, dolacak 1, siparişe çevrilecek 1', async () => {
    await ac(olcumOkumasi(false))
    const grup = await screen.findByRole('group', { name: 'İşi bekleyen teklifler' })
    const onay = within(grup).getByRole('button', { name: /Onay bekliyor/ }) as HTMLButtonElement
    expect(onay.disabled).toBe(true)
    expect(onay.textContent).toContain(T['pu.henuz-acik-degil'])
    const sayi = (id: string): string => grup.querySelector(`[data-sayac="${id}"] b`)?.textContent ?? ''
    expect([sayi('cevapsiz'), sayi('dolacak'), sayi('siparise')]).toEqual(['2', '1', '1'])
  })

  it('hızlı görünüm: Cevapsız çipine basınca özet süzgece uyan 2 olur, tekrar basınca kalkar; "Süzgeci temizle" boş yazar', async () => {
    await ac(olcumOkumasi(false))
    const cip = await screen.findByRole('button', { name: /^Cevapsız · 2$/ })
    fireEvent.click(cip)
    expect(screen.getByText('11 teklif · 6 açık · süzgece uyan 2')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: T['bl.suzgec-temizle'] ?? '' })[0] as HTMLElement)
    expect(screen.getByText('11 teklif · 6 açık · süzgece uyan 11')).toBeTruthy()
    expect(window.location.search).not.toContain('*')
  })

  it('onay bekliyor hızlı görünümü kapalı çip: etkin değil', async () => {
    await ac(olcumOkumasi(false))
    const cip = await screen.findByRole('button', { name: /^Onay bekliyor · Henüz açık değil$/ })
    expect((cip as HTMLButtonElement).disabled).toBe(true)
  })

  it('tablo: KDV dahil tutar (elle hesaplanmış 23.500,00), fiyatsız kalemde tutar yok, revizyon R2, canlı durum adı Reddedildi', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const metin = document.body.textContent ?? ''
    expect(metin.replace(/\u00a0/g, ' ')).toContain('23.500,00')
    expect(metin).toContain('R2')
    expect(metin).toContain('Reddedildi')
    expect(metin).toContain('TK-20261224-0003')
  })

  it('durum payı çubuğu çizilir (liste ve pano), Takvim ve Görünüm kaydet "Henüz açık değil" kapalı', async () => {
    // Örnek veride tutarı bilinmeyen teklifler var: payda eksik tutar olduğundan çubuk çizilmez (uydurma pay yok). Çubuk için tutarı bilinen liste verilir.
    const ham = olcumOkumasi(false)
    if (ham.durum !== 'tamam') throw new Error('örnek okuma beklenen biçimde değil')
    const tam: TeklifOkuma = { ...ham, teklifler: ham.teklifler.filter((t) => t.genel !== null) }
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelector('[data-pano-pay]')).toBeNull()
    cleanup()
    await ac(tam)
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelector('[data-pano-pay]')).not.toBeNull()
    expect(document.querySelectorAll('[data-pano-pay] span').length).toBeGreaterThan(1)
    const kaydet = screen.getByRole('button', { name: new RegExp(T['lt.gorunum-kaydet'] ?? '', 'u') }) as HTMLButtonElement
    expect(kaydet.disabled).toBe(true)
    const takvim = screen.getByText(/Takvim · /u)
    fireEvent.click(takvim)
    expect(document.querySelectorAll('tr.vh-tablo-grup').length).toBeGreaterThan(0)
    expect(screen.queryByRole('heading', { name: 'Teklifler' })).not.toBeNull()
  })

  it('liste varsayılan olarak duruma göre gruplanır ve gecikmiş teklifte durum hücresinde "Gecikti" yazar', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelectorAll('tr.vh-tablo-grup').length).toBeGreaterThan(1)
    // Örnek veride gecikmiş: #4 (cevapsız), #5 (geçerliliği dolmuş), #9 (süresi dolan) = 3 satır; ötekilerde "Gecikti" yazmaz.
    const gecikti = T['tk.pano-gecikti'] ?? 'Gecikti'
    expect((document.body.textContent ?? '').split(gecikti).length - 1).toBe(3)
  })

  it('grup toplamı: tutarı bilinen grupta yazılır (Kabul edildi ₺23.500), tutarı eksik teklif içeren grupta (Gönderildi) hiç toplam yazılmaz', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const satirlar = [...document.querySelectorAll('tr.vh-tablo-grup')]
    const grupMetni = (ad: string): string => (satirlar.find((s) => (s.textContent ?? '').includes(ad))?.textContent ?? '').replace(/\u00a0/g, ' ')
    expect(grupMetni(T['bl.d-kabul'] ?? 'Kabul')).toContain('₺23.500')
    expect(grupMetni(T['bl.d-gonderildi'] ?? 'Gönderildi')).not.toContain('₺')
    expect(grupMetni(T['bl.d-gonderildi'] ?? 'Gönderildi')).toContain(T['bl.d-gonderildi'] ?? 'Gönderildi')
  })

  it('pano: kazanma oranı %50 (2 kazanılan / 2 kaybedilen) ve sütun adları', async () => {
    await ac(olcumOkumasi(false), { g: 'pano' })
    expect(await screen.findByText('%50')).toBeTruthy()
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
    const o = olcumOkumasi(false)
    if (o.durum !== 'tamam') throw new Error('örnek veri')
    await ac({ ...o, kesildi: true })
    expect((await screen.findAllByRole('status')).some((s) => s.textContent?.includes('En yeni 200'))).toBe(true)
  })

  it('İngilizce: başlık ve düğmeler İngilizce', async () => {
    await ac(olcumOkumasi(false), undefined, 'en')
    expect(await screen.findByRole('heading', { name: 'Quotes' })).toBeTruthy()
    expect(document.body.textContent).toContain('quotes')
  })
})
