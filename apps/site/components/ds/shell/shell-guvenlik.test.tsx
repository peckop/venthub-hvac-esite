import { act, cleanup, render } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * SiteShell window 'message' dinleyicisi gönderen doğrulaması (TSR-105 güvenlik):
 * yabancı origin ya da kıyas çerçevesi dışındaki kaynak ne olay tetikler ne paneli kapatır.
 */
afterEach(cleanup)

const KIYAS_CERCEVE = 'iframe[name="vh-kiyas"]'

async function kabukAc() {
  const { SiteShell } = await import('./SiteShell')
  return render(<SiteShell metin={{}} yasalPanel={(id: string) => '/yasal/' + id} />)
}

function mesaj(data: unknown, origin: string, source: MessageEventSource | null) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source }))
  })
}

function cerceveAc() {
  act(() => {
    window.dispatchEvent(new CustomEvent('vh-yasal-ac', { detail: { sayfa: 'kvkk' } }))
  })
  return document.querySelector<HTMLIFrameElement>(KIYAS_CERCEVE)
}

describe('SiteShell message dinleyicisi', () => {
  it('yabancı origin: vh-yasal-onay olayı tetiklenmez', async () => {
    await kabukAc()
    const onay = vi.fn()
    window.addEventListener('vh-yasal-onay', onay)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, 'https://kotu.example', window)
    window.removeEventListener('vh-yasal-onay', onay)
    expect(onay).not.toHaveBeenCalled()
  })

  it('doğru origin, çerçeve yokken: vh-yasal-onay olayı tetiklenir', async () => {
    await kabukAc()
    expect(document.querySelector(KIYAS_CERCEVE)).toBeNull()
    const onay = vi.fn()
    window.addEventListener('vh-yasal-onay', onay)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, window.location.origin, window)
    window.removeEventListener('vh-yasal-onay', onay)
    expect(onay).toHaveBeenCalledTimes(1)
  })

  it('yabancı origin: vh-kiyas-kapat kıyas panelini kapatmaz', async () => {
    await kabukAc()
    const cerceve = cerceveAc()
    expect(cerceve).not.toBeNull()
    mesaj('vh-kiyas-kapat', 'https://kotu.example', cerceve!.contentWindow)
    expect(document.querySelector(KIYAS_CERCEVE)).not.toBeNull()
  })

  it('doğru origin ama kaynak kıyas çerçevesi değil: panel kapanmaz, olay tetiklenmez', async () => {
    await kabukAc()
    expect(cerceveAc()).not.toBeNull()
    const onay = vi.fn()
    window.addEventListener('vh-yasal-onay', onay)
    mesaj('vh-kiyas-kapat', window.location.origin, window)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, window.location.origin, window)
    window.removeEventListener('vh-yasal-onay', onay)
    expect(document.querySelector(KIYAS_CERCEVE)).not.toBeNull()
    expect(onay).not.toHaveBeenCalled()
  })

  it('doğru origin + kaynak kıyas çerçevesi: vh-kiyas-kapat paneli kapatır, vh-yasal-onay olayı geçer', async () => {
    await kabukAc()
    const cerceve = cerceveAc()
    expect(cerceve).not.toBeNull()
    const onay = vi.fn()
    window.addEventListener('vh-yasal-onay', onay)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, window.location.origin, cerceve!.contentWindow)
    window.removeEventListener('vh-yasal-onay', onay)
    expect(onay).toHaveBeenCalledTimes(1)
    mesaj('vh-kiyas-kapat', window.location.origin, cerceve!.contentWindow)
    expect(document.querySelector(KIYAS_CERCEVE)).toBeNull()
  })
})
