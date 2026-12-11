// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RowMenu } from '../data/RowMenu'
import { CanliBelge, useBelgePencere } from './BelgePencere'

/** TSR-105 güvenlik: belge verisi postMessage ile yalnız aynı origin'e gider; RowMenu sunucuda window okumaz. */
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

describe('CanliBelge postMessage hedef origin', () => {
  it("belge verisi '*' değil window.location.origin ile gönderilir", () => {
    vi.useFakeTimers()
    const { container } = render(<CanliBelge href="/belge" tur="teklif" veri={{ toplam: 1 }} ad="x" />)
    const cerceve = container.querySelector('iframe')!
    const gonder = vi.spyOn(cerceve.contentWindow!, 'postMessage')
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data: { tip: 'vh-belge-hazir' }, origin: window.location.origin, source: cerceve.contentWindow }))
    })
    act(() => { vi.advanceTimersByTime(300) })
    expect(gonder).toHaveBeenCalledTimes(1)
    expect(gonder.mock.calls[0]?.[1]).toBe(window.location.origin)
    expect(gonder.mock.calls[0]?.[1]).not.toBe('*')
  })
})

function Kabuk() {
  const p = useBelgePencere({ M: (k) => k })
  return <>{p}</>
}

describe('Yeni sekmede aç şema kapısı', () => {
  const ac = (href: string) => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<Kabuk />)
    act(() => { window.dispatchEvent(new CustomEvent('vh-belge-onizle', { detail: { ad: 'Belge', href } })) })
    const dugme = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('pn.yeni-sekme'))
    expect(dugme).toBeTruthy()
    act(() => { dugme!.click() })
    return open
  }

  it.each(['javascript:alert(1)', 'data:text/html,<b>x</b>', '//evil.example/x'])('açılmaz: %s', (href) => {
    expect(ac(href)).not.toHaveBeenCalled()
  })

  it.each(['/belge/1', 'https://venthub.com.tr/belge/1'])('açılır: %s', (href) => {
    expect(ac(href)).toHaveBeenCalledWith(href, '_blank')
  })
})

describe('RowMenu sunucu tarafı', () => {
  it('window yokken (SSR) kalıp + eskiGorunum ile hatasız çizilir', () => {
    vi.stubGlobal('window', undefined)
    const html = renderToString(<RowMenu acik konum={{ x: 0, y: 0 }} kalip eskiGorunum eylemler={[{ ad: 'A', onClick: () => {} }]} onKapat={() => {}} />)
    expect(typeof html).toBe('string')
  })
})
