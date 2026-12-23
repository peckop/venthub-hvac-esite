import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { Cikis } from './cikis'

/**
 * Hesabım "Çıkış yap" (HT-4): uç (POST /auth/signout, Altyapı) yokken düğme çizilir ve dürüst ileti verir; uç gelince POST formu olur.
 * İleti ve etiket prop olarak gelir (istemci dosyası sözlüğü içe almaz).
 */

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ETIKET = 'Çıkış yap'
const ILETI = 'Çıkış şu an kullanılamıyor.'

describe('Cikis', () => {
  it('adres yok: düğme çizilir, ilk başta ileti yok; tıklanınca yer tutucu iletisi (role=status) çıkar, ağ çağrısı yok', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    render(<Cikis etiket={ETIKET} kullanilamaz={ILETI} href={null} />)
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: ETIKET }))
    expect(screen.getByRole('status').textContent).toBe(ILETI)
    expect(fetchSahte).not.toHaveBeenCalled()
    expect(screen.queryByRole('link')).toBeNull()
    expect(document.querySelector('form')).toBeNull()
  })

  it('adres var: POST formu, gönder düğmesi; yer tutucu iletisi çıkmaz', () => {
    render(<Cikis etiket={ETIKET} kullanilamaz={ILETI} href="/auth/signout" />)
    const dugme = screen.getByRole('button', { name: ETIKET })
    const form = dugme.closest('form') as HTMLFormElement
    expect(form.getAttribute('method')?.toLowerCase()).toBe('post')
    expect(form.getAttribute('action')).toBe('/auth/signout')
    expect(dugme.getAttribute('type')).toBe('submit')
    expect(screen.queryByText(ILETI)).toBeNull()
  })

  it('axe: iki durumda da ihlal yok', async () => {
    const { container, unmount } = render(<Cikis etiket={ETIKET} kullanilamaz={ILETI} href={null} />)
    fireEvent.click(screen.getByRole('button', { name: ETIKET }))
    expect((await axe(container)).violations).toEqual([])
    unmount()
    const ikinci = render(<Cikis etiket={ETIKET} kullanilamaz={ILETI} href="/auth/signout" />)
    expect((await axe(ikinci.container)).violations).toEqual([])
  })
})
