import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { magazaMetniDilden } from '@/app/[lang]/(panel)/panel/ayarlar/_magaza/metin-dilden'
import { MAGAZA_BOS, type MagazaAyari } from '@/lib/panel/ayar/magaza-okuma'
import type { MagazaKaydetEylemi } from '@/lib/panel/ayar/magaza-yazma'

import { MagazaSiteBilgileriEkrani } from './magaza-site-bilgileri'

/** OPS-988: Site bilgileri › Katalog kartındaki "Yeni seri açarken marka zorunlu" anahtarı: varsayılan açık, yapışık kayıt çubuğu, yalnız bu anahtar kaydedilir. */
const yenile = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenile }) }))

afterEach(() => {
  cleanup()
  yenile.mockReset()
})

const DAMGA = '2026-12-30T08:00:00+00:00'
const ayarla = (yama: Partial<MagazaAyari> = {}): MagazaAyari => ({ ...MAGAZA_BOS, ...yama })

function ciz(ayar: MagazaAyari, kaydet?: MagazaKaydetEylemi, dil: 'tr' | 'en' = 'tr', damga: string | null = DAMGA) {
  return render(
    <MagazaSiteBilgileriEkrani baslik="Site bilgileri" alt="alt" sayfa="ayar-site-bilgileri" ayar={ayar} damga={damga} katalogAdresi="/tr/panel/urunler" metin={magazaMetniDilden(dil)} kaydet={kaydet} />,
  )
}

const anahtar = (): HTMLInputElement => screen.getByRole('switch')

describe('Mağaza › Site bilgileri › yeni seri açarken marka zorunlu', () => {
  it('kayıt yoksa ya da okunamadıysa (null) AÇIK gösterilir; etiket ve açıklama TR', () => {
    ciz(ayarla(), vi.fn())
    expect(anahtar().checked).toBe(true)
    expect(screen.getByText('Yeni seri açarken marka zorunlu')).toBeTruthy()
    expect(screen.getByText('Kapalıyken markası olmayan seri de kaydedilir. Mevcut seriler değişmez.')).toBeTruthy()
    expect(document.querySelector('[data-alan="seri_marka_zorunlu"]')?.getAttribute('data-deger')).toBe('acik')
  })

  it('Katalog kartı prototipteki iç dolguyu taşır (4 20, MagazaAyar.dc.html:84): bağlantı satırı yatayda 20 px, anahtar satırı kendi dikey boşluğunu taşır', () => {
    ciz(ayarla(), vi.fn())
    const kart = document.querySelector('#katalog')?.lastElementChild as HTMLElement
    expect(kart.style.padding).toBe('var(--bosluk-4) var(--bosluk-20)')
    expect(document.querySelector('#tanitim')?.lastElementChild instanceof HTMLElement && (document.querySelector('#tanitim')?.lastElementChild as HTMLElement).style.padding).not.toContain('--bosluk-20')
  })

  it('kayıtlı false kapalı gösterilir; EN etiketleri', () => {
    ciz(ayarla({ seriMarkaZorunlu: false }), vi.fn(), 'en')
    expect(anahtar().checked).toBe(false)
    expect(screen.getByText('Require a brand when creating a series')).toBeTruthy()
    expect(screen.getByText('When off, a series without a brand can also be saved. Existing series do not change.')).toBeTruthy()
  })

  it('kaydet verilmezse (ölçüm/salt okunur) anahtar kilitlidir ve kayıt çubuğu çıkmaz', () => {
    ciz(ayarla({ seriMarkaZorunlu: false }))
    expect(anahtar().getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(anahtar())
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
  })

  it('değişince yapışık "Kaydedilmemiş değişiklik" çubuğu çıkar; Vazgeç eski değere döner ve çubuğu kapatır; otomatik kayıt YOK', () => {
    const kaydet = vi.fn<MagazaKaydetEylemi>()
    ciz(ayarla({ seriMarkaZorunlu: true }), kaydet)
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    fireEvent.click(anahtar())
    expect(anahtar().checked).toBe(false)
    expect(document.querySelector('[data-panel-kayit]')?.textContent).toContain('Kaydedilmemiş değişiklik')
    expect(kaydet).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Değişiklikleri geri al' }))
    expect(anahtar().checked).toBe(true)
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    expect(kaydet).not.toHaveBeenCalled()
  })

  it('Kaydet: eylem (okunan damga, yeni değer) ile çağrılır; başarıda çubuk kapanır ve sayfa verisi tazelenir; sonraki kayıt yeni damgayı bekler', async () => {
    const kaydet = vi.fn<MagazaKaydetEylemi>().mockResolvedValue({ ok: true, guncelleme: '2026-12-30T09:00:00+00:00' })
    ciz(ayarla({ seriMarkaZorunlu: true }), kaydet)
    fireEvent.click(anahtar())
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(() => expect(kaydet).toHaveBeenCalledWith(DAMGA, false))
    await waitFor(() => expect(document.querySelector('[data-panel-kayit]')).toBeNull())
    expect(yenile).toHaveBeenCalledTimes(1)
    expect(anahtar().checked).toBe(false)
    fireEvent.click(anahtar())
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(() => expect(kaydet).toHaveBeenLastCalledWith('2026-12-30T09:00:00+00:00', true))
  })

  it('satır yokken (damga null) eylem null damgayla çağrılır', async () => {
    const kaydet = vi.fn<MagazaKaydetEylemi>().mockResolvedValue({ ok: true, guncelleme: DAMGA })
    ciz(ayarla(), kaydet, 'tr', null)
    fireEvent.click(anahtar())
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(() => expect(kaydet).toHaveBeenCalledWith(null, false))
  })

  it('yetkisiz kullanıcı anahtarı görür ama kayıt reddedilir: seçim korunur, hata bandı çıkar, çubuk açık kalır', async () => {
    const kaydet = vi.fn<MagazaKaydetEylemi>().mockResolvedValue({ ok: false, hata: { kod: 'yetkisiz' } })
    ciz(ayarla({ seriMarkaZorunlu: true }), kaydet)
    fireEvent.click(anahtar())
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Mağaza ayarlarını değiştirme yetkiniz yok.'))
    expect(anahtar().checked).toBe(false)
    expect(document.querySelector('[data-panel-kayit]')).not.toBeNull()
    expect(yenile).not.toHaveBeenCalled()
  })

  it('eski: yenile eylemi çıkar, seçim korunur; ağ hatası seçimi korur ve aynı damgayla yeniden denenir', async () => {
    const kaydet = vi.fn<MagazaKaydetEylemi>().mockResolvedValueOnce({ ok: false, hata: { kod: 'eski' } }).mockRejectedValueOnce(new Error('ağ')).mockResolvedValue({ ok: true, guncelleme: DAMGA })
    ciz(ayarla({ seriMarkaZorunlu: true }), kaydet)
    fireEvent.click(anahtar())
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Mağaza ayarları siz çalışırken değişti'))
    expect(screen.getByRole('button', { name: 'Yenile' })).toBeTruthy()
    expect(anahtar().checked).toBe(false)
  })
})

describe('Telefonda kayıt çubuğu alt gezinmenin üstüne çıkar (OPS-988)', () => {
  const genislik = window.innerWidth
  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: genislik })
  })

  it('375 px ve kirli iken html[data-vh-kayit] konur, alt gezinme inecek kural çizilir; Vazgeç ile kalkar', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 375 })
    ciz(ayarla({ seriMarkaZorunlu: true }), vi.fn<MagazaKaydetEylemi>())
    expect(document.documentElement.hasAttribute('data-vh-kayit')).toBe(false)
    fireEvent.click(anahtar())
    expect(document.documentElement.hasAttribute('data-vh-kayit')).toBe(true)
    expect(document.querySelector('style')?.textContent).toContain('[data-erp-alt-nav]')
    fireEvent.click(screen.getByRole('button', { name: 'Değişiklikleri geri al' }))
    expect(document.documentElement.hasAttribute('data-vh-kayit')).toBe(false)
  })

  it('masaüstü genişliğinde işaret konmaz', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1366 })
    ciz(ayarla({ seriMarkaZorunlu: true }), vi.fn<MagazaKaydetEylemi>())
    fireEvent.click(anahtar())
    expect(document.documentElement.hasAttribute('data-vh-kayit')).toBe(false)
  })
})
