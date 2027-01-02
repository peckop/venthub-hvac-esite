import { describe, expect, it, vi } from 'vitest'
import { esDilaGit } from './dil-gecisi'

/** ALT-491: üst bandın tam menüsü ve alt bilginin dil grubu bu işlevi paylaşır. */
describe('esDilaGit', () => {
  it('rota tablosundaki sayfa eşlenik adrese gider, iki yönde: /tr/hesapla <-> /en/calculate', async () => {
    const git = vi.fn()
    esDilaGit('/tr/hesapla', 'en', git)
    await vi.waitFor(() => expect(git).toHaveBeenCalledWith('/en/calculate'))
    const geri = vi.fn()
    esDilaGit('/en/calculate', 'tr', geri)
    await vi.waitFor(() => expect(geri).toHaveBeenCalledWith('/tr/hesapla'))
  })

  it('tabloda olmayan adres dilin ana sayfasına düşer, bilinmeyen yol da', async () => {
    const git = vi.fn()
    esDilaGit('/tr/olmayan-sayfa-xyz', 'en', git)
    await vi.waitFor(() => expect(git).toHaveBeenCalledWith('/en'))
    const git2 = vi.fn()
    esDilaGit(null, 'tr', git2)
    expect(git2).toHaveBeenCalledWith('/tr')
  })
})
