import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { CheckboxField, FormFrame, SelectField, SettingRow, TextField, ilkHata } from './index'

/** STS-27: hata yazısı girişe aria-describedby ile bağlanır (ekran okuyucu alana gelince okur). */
afterEach(cleanup)

const tanim = (el: HTMLElement) =>
  (el.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)

describe('hata yazısı girişe bağlanır', () => {
  it('TextField: açıklama ve hata birlikte okunur, aria-invalid var, axe 0', async () => {
    const { container } = render(<TextField etiket="Proje" aciklama="Kısa ad" hata="Proje adı gerekli" />)
    const giris = screen.getByRole('textbox')
    expect(giris.getAttribute('aria-invalid')).toBe('true')
    expect(tanim(giris)).toEqual(['Kısa ad', 'Proje adı gerekli'])
    expect((await axe(container)).violations).toEqual([])
  })

  it('TextField çok satır: hata textarea ya bağlanır', () => {
    render(<TextField etiket="Not" cokSatir hata="Not gerekli" />)
    expect(tanim(screen.getByRole('textbox'))).toEqual(['Not gerekli'])
  })

  it('TextField: yazı yoksa (hata: true) boş bağ kurulmaz', () => {
    render(<TextField etiket="Ad" hata />)
    expect(screen.getByRole('textbox').hasAttribute('aria-describedby')).toBe(false)
  })

  it('TextField hücre: çizilmeyen hataya bağ verilmez', () => {
    render(<TextField etiket="Debi" hucre hata="Gerekli" />)
    expect(screen.getByRole('textbox').hasAttribute('aria-describedby')).toBe(false)
  })

  it('SettingRow hatası satırdaki denetime bağlanır (TextField, SelectField, CheckboxField)', () => {
    render(
      <>
        <SettingRow ad="KDV" htmlFor="kdv" hata="Oran gerekli">
          <TextField id="kdv" hata />
        </SettingRow>
        <SettingRow ad="Depo" hata="Depo seçin">
          <SelectField etiket="Depo" secenekler={[{ deger: 'a', ad: 'Ana' }]} hata />
        </SettingRow>
        <SettingRow ad="Onay" hata="Onay gerekli">
          <CheckboxField hata>Onaylıyorum</CheckboxField>
        </SettingRow>
      </>,
    )
    expect(tanim(screen.getByRole('textbox'))).toEqual(['Oran gerekli'])
    expect(tanim(screen.getByRole('combobox'))).toEqual(['Depo seçin'])
    expect(tanim(screen.getByRole('checkbox'))).toEqual(['Onay gerekli'])
  })

  it('SelectField aranan liste: "bulunamadı" uyarısı girişe bağlanır', () => {
    render(<SelectField aranir etiket="Cari" bulunamadi="Listeden bir cari seçin" secenekler={[{ deger: 'a', ad: 'Ana' }]} />)
    const giris = screen.getByRole('combobox')
    fireEvent.focus(giris)
    fireEvent.change(giris, { target: { value: 'yok' } })
    fireEvent.blur(giris)
    expect(giris.getAttribute('aria-invalid')).toBe('true')
    expect(tanim(giris)).toEqual(['Listeden bir cari seçin'])
  })

  it('ilkHata dışa açık', () => {
    expect(typeof ilkHata).toBe('function')
  })
})

/** TSR-114: uyarı (alert) yalnız form özetinde; alan satırı özet yokken "polite" duyurur, özet varken susar. */
const satirBul = (yazi: string) => screen.getByText(yazi)

describe('alan hata satırı duyurusu', () => {
  it('FormFrame: iki hatalı alan + özet → tek alert; alan satırları duyurmaz, bağ korunur; axe 0', async () => {
    const { container } = render(
      <FormFrame hata={{ baslik: 'Eksik', metin: 'İki alanı düzeltin' }}>
        <TextField etiket="Ad" hata="Ad gerekli" />
        <SelectField baslik="Şehir" secenekler={[{ deger: 'a', ad: 'Ankara' }]} hata="Şehir seçin" />
      </FormFrame>,
    )
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('alert').textContent).toContain('İki alanı düzeltin')
    expect(satirBul('Ad gerekli').hasAttribute('aria-live')).toBe(false)
    expect(satirBul('Şehir seçin').hasAttribute('aria-live')).toBe(false)
    expect(tanim(screen.getByRole('textbox'))).toEqual(['Ad gerekli'])
    expect(tanim(screen.getByRole('combobox'))).toEqual(['Şehir seçin'])
    expect((await axe(container)).violations).toEqual([])
  })

  it('FormFrame mobil: özet varken de tek alert', () => {
    render(
      <FormFrame mobil hata={{ baslik: 'Eksik', metin: 'Düzeltin' }}>
        <TextField etiket="Ad" hata="Ad gerekli" />
      </FormFrame>,
    )
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(satirBul('Ad gerekli').hasAttribute('aria-live')).toBe(false)
  })

  it.each([
    ['özetsiz FormFrame', (el: React.ReactNode) => <FormFrame>{el}</FormFrame>],
    ['FormFrame dışı', (el: React.ReactNode) => <>{el}</>],
  ])('%s: alan satırı polite bölgedir, bölge yazıdan önce DOM dadır', (_ad, sar) => {
    const ciz = (h: boolean) =>
      sar(
        <>
          <TextField etiket="Ad" hata={h ? 'Ad gerekli' : false} />
          <SelectField etiket="Şehir" secenekler={[{ deger: 'a', ad: 'Ankara' }]} hata={h ? 'Şehir seçin' : false} />
          <SettingRow ad="KDV" hata={h ? 'Oran gerekli' : undefined}>
            <input aria-label="oran" />
          </SettingRow>
        </>,
      )
    const { container, rerender } = render(ciz(false))
    const bolgeler = [...container.querySelectorAll('[aria-live="polite"]')]
    const secim = screen.getByRole('combobox')
    expect(bolgeler).toHaveLength(3)
    expect(container.querySelector('[data-alan-hata],[data-ayar-hata]')).toBeNull()
    rerender(ciz(true))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(['Ad gerekli', 'Şehir seçin', 'Oran gerekli'].map(satirBul)).toEqual(bolgeler)
    expect(screen.getByRole('combobox')).toBe(secim)
  })

  it('SelectField hata yazısı: satır çizilir, bağlanır, aria-invalid "true"; hata: true yazı çizmez', () => {
    const secenekler = [{ deger: 'a', ad: 'Ankara' }]
    const { rerender } = render(<SelectField etiket="Şehir" secenekler={secenekler} hata="Şehir seçin" />)
    const secim = screen.getByRole('combobox')
    expect(secim.getAttribute('aria-invalid')).toBe('true')
    expect(tanim(secim)).toEqual(['Şehir seçin'])
    rerender(<SelectField etiket="Şehir" secenekler={secenekler} hata />)
    expect(secim.getAttribute('aria-invalid')).toBe('true')
    expect(secim.hasAttribute('aria-describedby')).toBe(false)
    expect(screen.queryByText('Şehir seçin')).toBeNull()
  })

  it('SelectField aranan: hata yazısı ve "bulunamadı" uyarısı birlikte bağlanır, alert yok', () => {
    render(<SelectField aranir etiket="Cari" hata="Cari gerekli" bulunamadi="Listeden seçin" secenekler={[{ deger: 'a', ad: 'Ana' }]} />)
    const giris = screen.getByRole('combobox')
    fireEvent.focus(giris)
    fireEvent.change(giris, { target: { value: 'yok' } })
    fireEvent.blur(giris)
    expect(tanim(giris)).toEqual(['Listeden seçin', 'Cari gerekli'])
    expect(screen.queryByRole('alert')).toBeNull()
    expect(satirBul('Listeden seçin').getAttribute('aria-live')).toBe('polite')
  })

  it('TextField: kod yorumu okura görünen yazıya sızmaz (canlıda "alanHata.ts" yazısı çıkıyordu)', () => {
    const { container } = render(<TextField etiket="Proje" />)
    expect(container.textContent).not.toMatch(/\/\*|\*\/|alanHata/)
  })

  it('SelectField hücre: hata yazısı çizilmez, bağ verilmez', () => {
    render(<SelectField hucre etiket="Tür" secenekler={[{ deger: 'a', ad: 'Ana' }]} hata="Gerekli" />)
    expect(screen.queryByText('Gerekli')).toBeNull()
    expect(screen.getByRole('combobox').hasAttribute('aria-describedby')).toBe(false)
  })
})
