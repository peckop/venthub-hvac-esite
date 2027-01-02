import { afterEach, describe, expect, it, vi } from 'vitest'
import { bolumeKaydir } from './SectionRail'

/* TSR-193: bolumeKaydir geç zamanlayıcılar kurar; öğe sökülmüş ya da ortam kapanmışsa fırlatmamalı. */
describe('bolumeKaydir geç zamanlayıcılar', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('öğe belgeden çıkmışsa zamanlayıcı hata vermeden biter', () => {
    vi.useFakeTimers()
    const d = document.createElement('div')
    d.id = 'bolum-a'
    document.body.appendChild(d)
    expect(bolumeKaydir('bolum-a', { odak: true })).toBe(true)
    d.remove()
    expect(() => vi.advanceTimersByTime(2000)).not.toThrow()
  })

  it('ortam kapanmışsa (document yok) zamanlayıcı hata vermeden biter', () => {
    vi.useFakeTimers()
    const d = document.createElement('div')
    d.id = 'bolum-b'
    document.body.appendChild(d)
    expect(bolumeKaydir('bolum-b', { odak: true })).toBe(true)
    vi.stubGlobal('document', undefined)
    expect(() => vi.advanceTimersByTime(2000)).not.toThrow()
  })
})
