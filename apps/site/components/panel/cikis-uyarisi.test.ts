import { describe, expect, it } from 'vitest'

import { bagliCikisKirliMi } from './cikis-uyarisi'


window.history.pushState({}, '', '/tr/panel/urunler/ABC?a=1')
const konum = window.location

function tikla(href: string, init: MouseEventInit = {}, oznitelik: Record<string, string> = {}): MouseEvent {
  const a = document.createElement('a')
  a.setAttribute('href', href)
  for (const [k, v] of Object.entries(oznitelik)) a.setAttribute(k, v)
  document.body.appendChild(a)
  let alinan: MouseEvent | null = null
  a.addEventListener('click', (e) => { alinan = e })
  a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }))
  a.remove()
  if (!alinan) throw new Error('olay yok')
  return alinan
}

describe('bagliCikisKirliMi (çıkış uyarısı kapsamı)', () => {
  it('aynı kaynaktaki başka sayfa: uyarı gerekir', () => {
    expect(bagliCikisKirliMi(tikla('/tr/panel/talepler'), konum)).toBe(true)
  })
  it('yeni sekme (Ctrl/Cmd/Shift/Alt, orta tık, target=_blank) ve indirme uyarı vermez', () => {
    expect(bagliCikisKirliMi(tikla('/tr/panel/talepler', { ctrlKey: true }), konum)).toBe(false)
    expect(bagliCikisKirliMi(tikla('/tr/panel/talepler', { metaKey: true }), konum)).toBe(false)
    expect(bagliCikisKirliMi(tikla('/tr/panel/talepler', { shiftKey: true }), konum)).toBe(false)
    expect(bagliCikisKirliMi(tikla('/tr/panel/talepler', { button: 1 }), konum)).toBe(false)
    expect(bagliCikisKirliMi(tikla('/tr/panel/talepler', {}, { target: '_blank' }), konum)).toBe(false)
    expect(bagliCikisKirliMi(tikla('/dosya.pdf', {}, { download: '' }), konum)).toBe(false)
  })
  it('hedefi olmayan aynı kaynak bağlantısı (Siteyi gör /tr) uyarı gerektirir; target=_blank hâlâ muaf', () => {
    expect(bagliCikisKirliMi(tikla('/tr'), konum)).toBe(true)
    expect(bagliCikisKirliMi(tikla('/tr', {}, { target: '_blank' }), konum)).toBe(false)
  })
  it('sayfa içi # bağlantısı ve başka kaynak uyarı vermez', () => {
    expect(bagliCikisKirliMi(tikla('#teknik'), konum)).toBe(false)
    expect(bagliCikisKirliMi(tikla('/tr/panel/urunler/ABC?a=1#x'), konum)).toBe(false)
    expect(bagliCikisKirliMi(tikla('https://baska.test/'), konum)).toBe(false)
  })
})
