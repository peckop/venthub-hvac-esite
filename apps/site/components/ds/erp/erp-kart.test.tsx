import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { DocumentPreview, DocumentSheet } from './DocumentPreview'
import { RecordFiles } from './RecordFiles'
import { RecordLink, RecordPeek, RelatedStrip } from './RecordPeek'
import { RecordSummary } from './RecordSummary'

/** TSR-111 son grup: dosyalar, özet şeridi, hızlı bakış, belge önizleme. */
afterEach(cleanup)

const METIN: Record<string, string> = { 'kk.dosya-sec': 'Dosya ekle', 'kk.dosya-ac': 'PDF ya da görsel', 'kk.kaldir': 'Kaldır', 'kk.dosya-bos': 'Dosya yok', 'pn.kapat': 'Kapat', 'pn.ac': 'Aç', 'pn.bagli': 'Bağlı kayıtlar', 'pn.onceki': 'Önceki', 't.kapat': 'Kapat', 't.vazgec': 'Vazgeç' }

describe('RecordFiles', () => {
  const DOSYA = [{ id: 'd1', ad: 'a.pdf', boy: 0, t: '2026-12-13T22:30:00.000Z' }, { id: 'd2', ad: 'b.pdf', boy: 1536 }]

  it('tarih verilen saat diliminde ve dilde; sunucu ile istemci aynı; 0 bayt "0 KB"; axe temiz', async () => {
    const { container } = render(<RecordFiles dosyalar={DOSYA} metin={METIN} />)
    expect(screen.getByText('0 KB · 14.12.2026')).toBeTruthy()
    expect(screen.getByText('2 KB')).toBeTruthy()
    expect(renderToString(<RecordFiles dosyalar={DOSYA} metin={METIN} />)).toContain('0 KB · 14.12.2026')
    expect((await axe(container)).violations).toEqual([])
  })

  it('dil EN ve saat dilimi prop ile; kaldırınca kalan liste döner; salt kipte ekle/kaldır yok', () => {
    const degis = vi.fn()
    const { rerender } = render(<RecordFiles dosyalar={DOSYA} dil="EN" saatDilimi="UTC" onDegis={degis} metin={METIN} />)
    expect(screen.getByText('0 KB · 13/12/2026')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Kaldır: a.pdf' }))
    expect(degis).toHaveBeenCalledWith([DOSYA[1]])
    rerender(<RecordFiles dosyalar={DOSYA} salt metin={METIN} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('seçilen dosyalar ada ve boya çevrilip eklenir', () => {
    const degis = vi.fn()
    const { container } = render(<RecordFiles onDegis={degis} metin={METIN} />)
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File(['abc'], 'x.txt')] } })
    expect(degis.mock.calls[0]?.[0]).toMatchObject([{ ad: 'x.txt', boy: 3 }])
  })
})

describe('RecordSummary', () => {
  it('basılan kutu düğme, "0" değeri görünür, oran 0–1 arasında kalır; şerit kipi de; axe temiz', async () => {
    const git = vi.fn()
    const ogeler = [{ ad: 'Teklif', deger: '0', onClick: git }, { ad: 'Risk', deger: '120', uyari: true, oran: 1.4 }]
    const { container, rerender } = render(<RecordSummary etiket="Özet" ogeler={ogeler} />)
    fireEvent.click(screen.getByRole('button', { name: /Teklif/ }))
    expect(git).toHaveBeenCalled()
    expect(screen.getByText('0')).toBeTruthy()
    expect((container.querySelector('[data-ozet-cubuk] span') as HTMLElement).style.width).toBe('100%')
    expect((await axe(container)).violations).toEqual([])
    rerender(<RecordSummary etiket="Özet" serit ogeler={ogeler} />)
    expect(container.querySelector('[data-ozet-serit]')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('RelatedStrip ve RecordLink', () => {
  it('sıfır sayılı çip ilk adım adını yazar', () => {
    render(<RelatedStrip ogeler={[{ ad: 'Teklifler', n: 14, onClick: () => {} }, { ad: 'Projeler', n: 0, ilkAd: 'İlk projeyi aç' }]} />)
    expect(screen.getByRole('button', { name: 'Teklifler 14' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'İlk projeyi aç' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('değiştiricili tık tarayıcıya bırakılır; tek tık onBak; güvensiz adres bağlantı olmaz', () => {
    const bak = vi.fn()
    const { rerender } = render(<RecordLink href="/cari/1" onBak={bak}>Acme</RecordLink>)
    const a = screen.getByRole('link', { name: 'Acme' })
    expect(fireEvent.click(a, { ctrlKey: true })).toBe(true)
    expect(bak).not.toHaveBeenCalled()
    expect(fireEvent.click(a)).toBe(false)
    expect(bak).toHaveBeenCalledTimes(1)
    rerender(<RecordLink href="javascript:alert(1)" onBak={bak}>Acme</RecordLink>)
    expect(screen.queryByRole('link')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Acme' }))
    expect(bak).toHaveBeenCalledTimes(2)
  })
})

describe('RecordPeek', () => {
  it('panel: boş değerli satır çizilmez, 0 görünür, güvensiz belge bağlantısı yok; axe temiz', async () => {
    const { container } = render(<RecordPeek acik baslik="Acme" ozet={[['Açık', 0], ['İl', '–']]} belgeler={[{ ad: 'Föy', href: '/f.pdf' }, { ad: 'Kötü', href: 'javascript:x' }]} eylemler={[{ ad: 'Teklif aç', ana: true }]} metin={METIN} />)
    expect(screen.getByRole('dialog', { name: 'Acme' })).toBeTruthy()
    expect(screen.getByText('0')).toBeTruthy()
    expect(screen.queryByText('İl')).toBeNull()
    expect(screen.getByRole('link', { name: 'Föy ↗' }).getAttribute('href')).toBe('/f.pdf')
    expect(screen.queryByRole('link', { name: /Kötü/ })).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('kalıp kartı: odak karta gelir, Esc kapatır, kapanınca açana döner; sözlük boşken kapat düğmesi adlı', () => {
    const ac = document.createElement('button')
    document.body.appendChild(ac)
    ac.focus()
    const kapat = vi.fn()
    const { rerender } = render(<RecordPeek acik kalip baslik="Fan" onKapat={kapat} />)
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Fan' }))
    expect(screen.getByRole('button', { name: '×' })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(kapat).toHaveBeenCalledTimes(1)
    rerender(<RecordPeek kalip baslik="Fan" onKapat={kapat} />)
    expect(document.activeElement).toBe(ac)
    ac.remove()
  })

  it('yerinde kip: aside; başlık yoksa boş yazısı', () => {
    const { rerender } = render(<RecordPeek acik yerinde bos="Seçin" />)
    expect(screen.getByText('Seçin')).toBeTruthy()
    rerender(<RecordPeek acik yerinde baslik="Fan" bolumler={[{ baslik: 'Kalemler', satirlar: [{ ad: 'A', deger: 0 }] }]} />)
    expect(screen.getByRole('complementary', { name: 'Fan' }).textContent).toContain('Kalemler')
  })
})

describe('DocumentPreview', () => {
  const BELGE = { tur: 'Teklif', firma: 'Firma AŞ', sutunlar: [{ id: 'ad', ad: 'Ürün' }, { id: 't', ad: 'Tutar', sag: true }], satirlar: [{ bolum: 'Alan' }, { no: 1, h: { ad: 'Fan', t: '0,00' } }], genel: { ad: 'Genel', tutar: '0,00' }, kunye: [{ ad: 'No' }] }

  it('sayfa: tablo, sıfır tutar, boş bölüm çizilmez; axe temiz', async () => {
    const { container } = render(<DocumentSheet {...BELGE} />)
    expect(screen.getByRole('table')).toBeTruthy()
    expect(screen.getAllByText('0,00')).toHaveLength(2)
    expect(container.querySelector('footer')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('önizleme: pencere adlı, odak içeride döner, Esc kapatır, sayfa kaymaz, kapanınca odak döner', () => {
    const ac = document.createElement('button')
    document.body.appendChild(ac)
    ac.focus()
    const kapat = vi.fn()
    const { rerender } = render(<DocumentPreview acik baslik="Önizleme" yazdirAd="Yazdır" kapatAd="Kapat" onKapat={kapat} {...BELGE} />)
    const pencere = screen.getByRole('dialog', { name: 'Önizleme' })
    expect(document.activeElement).toBe(pencere)
    expect(document.body.style.overflow).toBe('hidden')
    const kapatD = screen.getByRole('button', { name: 'Kapat' })
    kapatD.focus()
    fireEvent.keyDown(kapatD, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Yazdır' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(kapat).toHaveBeenCalledTimes(1)
    rerender(<DocumentPreview acik={false} baslik="Önizleme" yazdirAd="Yazdır" kapatAd="Kapat" onKapat={kapat} {...BELGE} />)
    expect(document.body.style.overflow).not.toBe('hidden')
    expect(document.activeElement).toBe(ac)
    ac.remove()
  })
})
