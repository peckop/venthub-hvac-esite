import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AdMetni } from './AdMetni'

afterEach(cleanup)

/** URN-422: kart adı, model listesi, "Son baktıklarınız" ve seri/aile kartları aynı ad bileşenini kullanır (madde 9, 13-15, 22). */
describe('AdMetni', () => {
  it('metni dengeler (text-wrap: balance) ve model kodu sonunu bağlar', () => {
    const { container } = render(<AdMetni ad="Vortice QE 100/60/35 LL TP HCS" />)
    const el = container.firstElementChild as HTMLElement
    expect(el.style.textWrap).toBe('balance')
    expect(el.textContent).toBe('Vortice QE 100/60/35\u00a0LL\u00a0TP\u00a0HCS')
  })
  it('etiket seçilebilir, stil ve öznitelikler geçer; çağıranın textWrap değeri ezilmez', () => {
    const { container } = render(<AdMetni ad="Vortice CA 150 MD" as="b" style={{ textWrap: 'pretty', color: 'red' }} data-x="1" />)
    const el = container.firstElementChild as HTMLElement
    expect(el.tagName).toBe('B')
    expect(el.style.textWrap).toBe('pretty')
    expect(el.getAttribute('data-x')).toBe('1')
  })
  it('boş ad hiçbir şey çizmez', () => {
    const { container } = render(<AdMetni ad="" />)
    expect(container.firstElementChild?.textContent ?? '').toBe('')
  })
})
