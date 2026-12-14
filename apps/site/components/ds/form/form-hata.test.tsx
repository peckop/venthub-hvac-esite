import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { CheckboxField, SelectField, SettingRow, TextField, ilkHata } from './index'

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
