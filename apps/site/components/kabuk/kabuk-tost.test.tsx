import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useContext } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastBaglam } from '../ds/shell/KiyasBaglam'
import { KabukTost } from './kabuk-tost'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function Dugme({ geri }: { geri?: () => void }) {
  const TB = useContext(ToastBaglam)
  return (
    <button type="button" onClick={() => TB?.goster({ metin: 'Model listeye eklendi', ...(geri ? { geri } : {}) })}>
      ekle
    </button>
  )
}

describe('KabukTost', () => {
  it('bağlam kurulur: kart bildirim isteyince yazı ve Geri al çizilir, Geri al işlevi çağırıp kapatır', () => {
    const geri = vi.fn()
    render(
      <KabukTost metin={{ 'ds.teklif-geri-al': 'Geri al' }}>
        <Dugme geri={geri} />
      </KabukTost>,
    )
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(screen.getByText('ekle'))
    expect(screen.getByRole('status').textContent).toContain('Model listeye eklendi')
    fireEvent.click(screen.getByRole('button', { name: 'Geri al' }))
    expect(geri).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('geri işlevi yoksa Geri al düğmesi çizilmez; 6 sn sonra kapanır', () => {
    vi.useFakeTimers()
    render(
      <KabukTost metin={{ 'ds.teklif-geri-al': 'Geri al' }}>
        <Dugme />
      </KabukTost>,
    )
    fireEvent.click(screen.getByText('ekle'))
    expect(screen.queryByRole('button', { name: 'Geri al' })).toBeNull()
    act(() => {
      vi.advanceTimersByTime(6100)
    })
    expect(screen.queryByRole('status')).toBeNull()
  })
})
