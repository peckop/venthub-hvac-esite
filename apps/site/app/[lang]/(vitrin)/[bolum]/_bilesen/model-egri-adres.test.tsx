import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { egriMetni } from '@/lib/katalog/sayfa/model-metin'
import { ModelEgriAdres } from './model-egri-adres'

let sorgu = ''
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(sorgu) }))

/** URN-433 (TSR-311, HS2-114 satır 183): Hesapla "Modeli aç" adresindeki ?ihtD&ihtP model sayfasındaki ihtiyaç alanını dolu açar. */
afterEach(() => {
  cleanup()
  sorgu = ''
})

const KADEMELER = [{ ad: '1. hız', pq: [[0, 149.7], [130, 75], [260, 0.1]] as Array<[number, number]> }]

function ciz() {
  return render(<ModelEgriAdres dil="tr" kademeler={KADEMELER} metin={egriMetni('tr')} />)
}

function giris(ad: RegExp): HTMLInputElement {
  const alan = screen.getAllByLabelText(ad).find((e) => e.getAttribute('type') !== 'range')
  if (alan === undefined) throw new Error('yazı alanı yok')
  return alan as HTMLInputElement
}

describe('ModelEgriAdres: adresten gelen çalışma noktası', () => {
  it('adreste değer yok: bugünkü gibi, alanlar boş', () => {
    ciz()
    expect(giris(/^Debi/).value).toBe('')
    expect(giris(/^Statik basınç/).value).toBe('')
  })

  it('?ihtD=100&ihtP=50: debi ve basınç alanları dolu açılır; kullanıcı değiştirince DS durumu sürer', () => {
    sorgu = 'ihtD=100&ihtP=50'
    ciz()
    expect(giris(/^Debi/).value).toBe('100')
    expect(giris(/^Statik basınç/).value).toBe('50')
    fireEvent.change(giris(/^Debi/), { target: { value: '120' } })
    expect(giris(/^Debi/).value).toBe('120')
    expect(giris(/^Statik basınç/).value).toBe('50')
  })

  it('yalnız ?ihtD: debi dolu, basınç boş (süzme DS kuralı)', () => {
    sorgu = 'ihtD=100'
    ciz()
    expect(giris(/^Debi/).value).toBe('100')
    expect(giris(/^Statik basınç/).value).toBe('')
  })

  it('geçersiz, sıfır, negatif ya da aşırı değer yok sayılır: alanlar boş', () => {
    for (const s of ['ihtD=abc&ihtP=50', 'ihtD=0&ihtP=50', 'ihtD=-5&ihtP=50', 'ihtP=50', 'ihtD=999999999&ihtP=50']) {
      sorgu = s
      ciz()
      expect(giris(/^Debi/).value, s).toBe('')
      expect(giris(/^Statik basınç/).value, s).toBe('')
      cleanup()
    }
  })
})
