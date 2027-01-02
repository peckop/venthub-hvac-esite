import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { Performance } from '../product/Performance'

/**
 * Performance duman testi (TSR-105, Dalga 1). Performance'ın dayandığı PqCurveNote product grubundadır (bu işin dosya
 * kümesinde değil); burada ince çift ile değiştirilir, gerçeği yerleşince çift kaldırılabilir.
 */
vi.mock('../product/PqCurveNote', () => ({ PqCurveNote: () => <p data-pq-not="">egri notu</p> }))

afterEach(cleanup)

describe('Performance', () => {
  const KADEMELER = [{ ad: '1. hız', pq: [[0, 200], [500, 0]] as Array<[number, number]> }]
  const PM: Record<string, string> = {
    'pf.giris-aciklama': 'Debi ve basınç girin', 't.debi': 'Debi', 't.statik-basinc': 'Statik basınç', 't.kademe': 'Kademe',
    't.temizle': 'Temizle', 't.yeter': 'Yeter', 't.sinirda': 'Sınırda', 't.yetmez': 'Yetmez', 't.calisma-noktasi': 'Çalışma noktası',
    'ds.perf-gir': 'Girin', 'ds.pq-egrisi': 'P-Q eğrisi', 'ds.perf-sinirda': 'Nokta {nokta} · {yuzde}', 'ds.perf-yeter': 'Nokta {nokta} · {yuzde}',
  }

  it('iki noktadan az eğrisi olan kademede çizilmez', () => {
    const { container } = render(<Performance kademeler={[{ ad: '1. hız', pq: [[0, 200]] }]} metin={PM} />)
    expect(container.firstChild).toBeNull()
  })

  it('ihtiyaç girilmeyince "girin" der; kademe çipi onKademe çağırır', () => {
    const onKademe = vi.fn()
    render(<Performance kademeler={KADEMELER} metin={PM} onKademe={onKademe} />)
    expect(screen.getByRole('status').textContent).toContain('Girin')
    fireEvent.click(screen.getByRole('radio', { name: /1\. hız/ }))
    expect(onKademe).toHaveBeenCalledWith(0)
  })

  it('debi 300 m³/h · 100 Pa: kesişim 280,9 m³/h, r = 0,936 → Sınırda; debi 200 m³/h: r = 1,07 → Yeter', () => {
    const { rerender } = render(<Performance kademeler={KADEMELER} metin={PM} ihtiyac={{ debi: 300, basinc: 100 }} />)
    expect(screen.getByRole('status').textContent).toContain('Sınırda')
    expect(screen.getByRole('status').textContent).toContain('%93,6')
    rerender(<Performance kademeler={KADEMELER} metin={PM} ihtiyac={{ debi: 200, basinc: 100 }} />)
    expect(screen.getByRole('status').textContent).toContain('Yeter')
  })

  it('TSR-349 (OPS-1024): 249,6 m³/h verir, r 0,9984 → Yeter; debi "250", oran "%100" diye yuvarlanıp gizlenmez', () => {
    /* [0,300]-[249,6; 120] doğrusu üzerinde kesişim tam 249,6 m³/h olsun diye hat basıncı 120 / 0,9984² = 120,385 Pa */
    const kademe = [{ ad: '10 V', pq: [[0, 300], [249.6, 120], [400, 0]] as Array<[number, number]> }]
    render(<Performance kademeler={kademe} metin={PM} ihtiyac={{ debi: 250, basinc: 120 / 0.9984 ** 2 }} />)
    const yazi = screen.getByRole('status').textContent ?? ''
    expect(yazi).toContain('Yeter')
    expect(yazi).toContain('249,6 m³/h')
    expect(yazi).toContain('%99,8')
    expect(yazi).not.toContain('%100')
  })

  it('axe: ihtiyaç girilmiş hâlde ihlal yok', async () => {
    const { container } = render(<Performance kademeler={KADEMELER} metin={PM} ihtiyac={{ debi: 300, basinc: 100 }} />)
    expect((await axe(container)).violations).toEqual([])
  })
})
