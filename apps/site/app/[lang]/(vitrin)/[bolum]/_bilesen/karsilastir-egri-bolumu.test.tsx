import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import type { EgriKademe } from './karsilastir-egri'
import { BOS_IHTIYAC, EgriBolumu, type EgriDurumu, type EgriIhtiyaci } from './karsilastir-egri-bolumu'
import { karsilastirTabloMetni } from './karsilastir-metin'

/** URN-447 (şartname OPS-967/1017 "Eğri bölümü"): tek grafik, boş açılan debi ve basınç, model başına hüküm. */
const metinKur = (dil: 'tr' | 'en') => {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  return karsilastirTabloMetni((k) => s[k] ?? `⟦${k}⟧`)
}

const MODELLER = [
  { sku: 'A', ad: 'Küçük', kisa: 'Küçük' },
  { sku: 'B', ad: 'Orta', kisa: 'Orta' },
  { sku: 'C', ad: 'Büyük', kisa: 'Büyük' },
  { sku: 'D', ad: 'Eğrisiz', kisa: 'Eğrisiz' },
]
const duz = (q: number): EgriKademe[] => [{ ad: 'en yüksek hız', pq: [[0, 400], [q, 0]] }]
const KADEMELER = new Map<string, readonly EgriKademe[]>([
  ['A', duz(300)],
  ['B', duz(540)],
  ['C', [{ ad: '1. hız', pq: [[0, 390], [800, 0]] }, { ad: '2. hız', pq: [[0, 600], [1600, 0]] }]],
  ['D', []],
])

function Ornek({ egri = { durum: 'ok', kademeler: KADEMELER }, modeller = MODELLER, dil = 'TR', onTekrar = () => {}, ilk = BOS_IHTIYAC }: { egri?: EgriDurumu; modeller?: typeof MODELLER; dil?: 'TR' | 'EN'; onTekrar?: () => void; ilk?: EgriIhtiyaci }) {
  const [ihtiyac, setIhtiyac] = useState(ilk)
  const baglac = new Intl.ListFormat(dil === 'EN' ? 'en' : 'tr', { type: 'conjunction' })
  return <EgriBolumu dil={dil} mobil={false} metin={metinKur(dil === 'EN' ? 'en' : 'tr')} modeller={modeller} egri={egri} onTekrar={onTekrar} ihtiyac={ihtiyac} onIhtiyac={setIhtiyac} listele={(l) => baglac.format(l)} />
}

const kutu = (ad: string) => screen.getByRole<HTMLInputElement>('textbox', { name: ad })
const yaz = (q: string, p: string) => {
  fireEvent.change(kutu('Debi'), { target: { value: q } })
  fireEvent.change(kutu('Statik basınç'), { target: { value: p } })
}
const hukumler = () => [...document.querySelectorAll('.kars-hk')].map((e) => e.getAttribute('data-h'))

afterEach(cleanup)

describe('boş açılış', () => {
  it('alanlar boş, hüküm yok; eğrisi olan her model numarasıyla çizilir, eğrisi olmayan listede söylenir', () => {
    render(<Ornek />)
    expect([kutu('Debi').value, kutu('Statik basınç').value]).toEqual(['', ''])
    expect(hukumler()).toEqual(['bekle', 'bekle', 'bekle', 'egriyok'])
    expect(screen.getByRole('img', { name: 'Basınç–debi eğrileri: 1 Küçük, 2 Orta, 3 Büyük' }).querySelectorAll('path[data-egri]')).toHaveLength(3)
    expect(document.querySelector('[data-ihtiyac]')).toBeNull()
    expect(screen.getByText('2 hız kademesi kayıtlı; en yükseği çizili.')).toBeTruthy()
    expect(screen.getByText('EĞRİSİ YOK')).toBeTruthy()
  })
})

describe('hüküm', () => {
  it('YETER, SINIRDA ve YETMEZ bir arada; özet cümlesi modelleri sayar; düşük hız yetiyorsa o hız yazılır ve ince çizilir', () => {
    render(<Ornek />)
    yaz('400', '120')
    expect(hukumler()).toEqual(['yetmez', 'sinirda', 'yeter', 'egriyok'])
    expect(screen.getByText('400 m³/h ve 120 Pa için yeten: Büyük.')).toBeTruthy()
    expect(screen.getByText('Sınırda: Orta. Yetmeyen: Küçük. Eğrisi olmayan: Eğrisiz.')).toBeTruthy()
    expect(document.querySelector('.kars-hk[data-h="yeter"]')?.textContent).toContain('Hız kademesi: 1. hız.')
    expect(document.querySelectorAll('path[data-dusuk]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-nokta]')).toHaveLength(3)
    expect(document.querySelector('[data-hat]')).not.toBeNull()
  })

  it('TSR-349 (OPS-1024): istenen debinin %2 altı hâlâ YETER; gerçek debi ve oran yuvarlanıp gizlenmez (395,6 m³/h, %98,9)', () => {
    const egri: EgriDurumu = { durum: 'ok', kademeler: new Map<string, readonly EgriKademe[]>([['A', duz(560)], ['B', []], ['C', []], ['D', []]]) }
    render(<Ornek egri={egri} />)
    yaz('400', '120')
    expect(hukumler()[0]).toBe('yeter')
    const satir = document.querySelector('.kars-hk[data-h="yeter"]')?.textContent ?? ''
    expect(satir).toContain('395,6 m³/h')
    expect(satir).toContain('%98,9')
  })

  it('hüküm yalnız renkle verilmez: YETER ve YETMEZ simgeli ve yazılıdır', () => {
    render(<Ornek />)
    yaz('400', '120')
    expect([...document.querySelectorAll('.kars-hkm')].map((e) => e.textContent)).toEqual(['✗ YETMEZ', 'SINIRDA', '✓ YETER', 'EĞRİSİ YOK'])
  })

  it('kaydırıcı kutuyla aynı değeri yazar; Temizle ikisini boşaltır ve odağı debiye verir', () => {
    render(<Ornek />)
    const kaydirici = screen.getByRole<HTMLInputElement>('slider', { name: 'Debi, kaydırıcı' })
    fireEvent.change(kaydirici, { target: { value: '400' } })
    expect(kutu('Debi').value).toBe('400')
    fireEvent.click(screen.getByRole('button', { name: 'Temizle' }))
    expect(kutu('Debi').value).toBe('')
    expect(kaydirici.value).toBe('0')
    expect(document.activeElement).toBe(kutu('Debi'))
  })

  it('okunamayan yazı hata iletisi verir ve hüküm üretmez', () => {
    render(<Ornek />)
    yaz('abc', '120')
    expect(screen.getByRole('alert').textContent).toBe('Bir sayı yazın, örneğin 400.')
    expect(kutu('Debi').getAttribute('aria-invalid')).toBe('true')
    expect(hukumler()).toEqual(['bekle', 'bekle', 'bekle', 'egriyok'])
  })

  it('aynı kısa adlı iki model özet cümlesinde tam adıyla yazılır', () => {
    render(<Ornek modeller={[{ sku: 'A', ad: 'JET 20 · 1400', kisa: 'JET 20' }, { sku: 'C', ad: 'JET 20 · 2800', kisa: 'JET 20' }]} />)
    yaz('400', '120')
    expect(screen.getByText('400 m³/h ve 120 Pa için yeten: JET 20 · 2800.')).toBeTruthy()
  })

  it('İngilizce: metin ve sayı biçimi İngilizce, ham anahtar yok', () => {
    const { container } = render(<Ornek dil="EN" ilk={{ q: '1,200', p: '10' }} />)
    expect(container.textContent).toContain('1,200 m³/h')
    expect(container.textContent).not.toContain('⟦')
  })
})

describe('okuma', () => {
  it('grafik üstünde gezinince o debideki basınçlar yazılır, çıkınca kalkar', () => {
    render(<Ornek />)
    const svg = screen.getByRole('img')
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 622, height: 330, right: 622, bottom: 330, x: 0, y: 0, toJSON: () => ({}) })
    fireEvent.pointerMove(svg, { clientX: 52, clientY: 50 })
    expect(document.querySelector('.kars-oku')?.textContent).toContain('1: 400 Pa')
    fireEvent.pointerLeave(svg)
    expect(document.querySelector('.kars-oku')?.textContent).toBe('Eğrilerin üstünde gezinerek değerleri okuyun.')
  })
})

describe('veri yokken', () => {
  it('yükleniyor: durum iletisi, alanlar henüz yok', () => {
    render(<Ornek egri={{ durum: 'yukleniyor' }} />)
    expect(screen.getByRole('status').textContent).toBe('Fan eğrileri yükleniyor…')
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('hata: ileti ve "Yeniden dene"', () => {
    const tekrar = vi.fn()
    render(<Ornek egri={{ durum: 'hata' }} onTekrar={tekrar} />)
    expect(screen.getByRole('alert').textContent).toContain('Fan eğrileri şu anda alınamadı')
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    expect(tekrar).toHaveBeenCalledTimes(1)
  })

  it('hiçbir modelin eğrisi yoksa grafik ve girdi çizilmez, nedeni yazılır', () => {
    render(<Ornek egri={{ durum: 'ok', kademeler: new Map() }} />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByText(/hiçbirinin fan eğrisi kayıtlı değil/)).toBeTruthy()
  })
})
