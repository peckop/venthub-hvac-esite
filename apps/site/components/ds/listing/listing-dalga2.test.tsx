import { readFileSync } from 'node:fs'
import path from 'node:path'

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import { OlcuBaglam } from '../shell/KiyasBaglam'
import { ApplicationSection } from './ApplicationSection'
import { CategoryCard } from './CategoryCard'
import { FamilyHeader } from './FamilyHeader'
import { FilterChips } from './FilterChips'
import { FilterRail } from './FilterRail'
import { guvenliAdres, guvenliGorselCss } from './guvenliAdres'
import { LinkRow } from './LinkRow'
import { ListToolbar } from './ListToolbar'
import { SelectionPanel } from './SelectionPanel'
import { SeriesCard } from './SeriesCard'
import { ViewToggle } from './ViewToggle'

/** TSR-111, Dalga 2 `listing`: 10 bileşenin envanteri, 'use client' sınırı, render, axe ve adres şeması kontrolü. */
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const METIN: Record<string, string> = {
  'ds.n-model': '{n} model', 'ds.n-model-1': '{n} model', 'ds.n-tur': '{n} tür', 'ds.n-seri': '{n} seri', 'ds.urun-ailesi-ust': 'ÜRÜN AİLESİ',
  'ds.tumu-n': 'Tümü ({n})', 'ds.seri-sayfasi': 'Seri sayfası', 'ds.kaydir-teklife': 'Teklife ekle',
  't.gorunum': 'Görünüm', 't.liste': 'Liste', 't.kart': 'Kart', 't.sirala': 'Sırala', 't.grupla': 'Grupla', 't.sutunlar': 'Sütunlar',
  'ds.model-kod-ya-da-seri-ara': 'Model, kod ya da seri ara', 't.seri-ve-boyut': 'Seri ve boyut', 't.debi-artan': 'Debi artan', 't.debi-azalan': 'Debi azalan',
  't.basinc-azalan': 'Basınç azalan', 't.ses-en-sessizden': 'En sessizden', 't.guc-en-dusukten': 'En düşük güç', 't.gruplama-yok': 'Gruplama yok',
  'tx.markaKolS': 'Seri', 'js.Çap': 'Çap', 't.devir': 'Devir', 't.motor-tipi': 'Motor tipi', 't.temizle': 'Temizle',
}

const DOSYALAR: Record<string, boolean> = {
  ApplicationSection: true, CategoryCard: true, FamilyHeader: false, FilterChips: false, FilterRail: true,
  LinkRow: true, ListToolbar: true, SelectionPanel: true, SeriesCard: true, ViewToggle: true,
}

describe('envanter ve istemci sınırı', () => {
  it("10 dosya var; 'use client' yalnız durum ya da olay kullanan dosyada", () => {
    const sapan = Object.entries(DOSYALAR).filter(([ad, istemci]) => {
      const kaynak = readFileSync(path.join(__dirname, `${ad}.tsx`), 'utf8')
      return /^\s*(\/\*[\s\S]*?\*\/\s*)?['"]use client['"]/.test(kaynak) !== istemci
    })
    expect(sapan.map(([ad]) => ad)).toEqual([])
  })
})

describe('adres şeması kontrolü', () => {
  it('göreli, http, https, mailto, tel geçer; betik ve veri şemaları düşer', () => {
    for (const iyi of ['/urunler', 'seri-x', '#a', '?q=1', 'https://a.com/x', 'http://a.com', 'mailto:a@b.c', 'tel:+90']) expect(guvenliAdres(iyi), iyi).toBe(iyi)
    for (const kotu of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,x', 'vbscript:x', '//evil.example/x', ' /\t/evil', '\\\\evil', '/\\evil', '', undefined, null]) expect(guvenliAdres(kotu), String(kotu)).toBeUndefined()
  })
  it('görsel adresi CSS url() içinden kaçamaz', () => {
    expect(guvenliGorselCss('/a.jpg')).toBe('url("/a.jpg")')
    expect(guvenliGorselCss('data:image/png;base64,AA==')).toBe('url("data:image/png;base64,AA==")')
    expect(guvenliGorselCss('/a").png')).toBe('url("/a%22).png")')
    expect(guvenliGorselCss('javascript:alert(1)')).toBe('none')
    expect(guvenliGorselCss('data:text/html,x')).toBe('none')
    expect(guvenliGorselCss(null)).toBe('none')
  })
})

describe('FamilyHeader', () => {
  it('2+ seride başlık, simge ve sayılar; axe ihlali yok', async () => {
    const { container } = render(<FamilyHeader ad="Kanal fanı" seriSayisi={3} modelSayisi={12} metin={METIN} />)
    expect(screen.getByRole('heading', { level: 3 }).textContent).toContain('3 seri · 12 model')
    expect((await axe(container)).violations).toEqual([])
  })
  it('tek serili ailede çizilmez', () => {
    const { container } = render(<FamilyHeader ad="x" seriSayisi={1} metin={METIN} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('LinkRow', () => {
  it('gerçek bağlantı; onClick varsa gezinmeyi keser; kötü şema "#" olur; axe ihlali yok', async () => {
    const tikla = vi.fn()
    const { container, rerender } = render(<LinkRow ad="Lineo" sag="12" ok foto={null} href="/lineo" />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/lineo')
    expect((await axe(container)).violations).toEqual([])
    rerender(<LinkRow ad="Lineo" alt="Vortice · 12 model" href="javascript:alert(1)" onClick={tikla} />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('#')
    expect(fireEvent.click(screen.getByRole('link'))).toBe(false)
    expect(tikla).toHaveBeenCalledTimes(1)
  })
})

describe('CategoryCard', () => {
  const KAT = { slug: 'kanal', ad: 'Kanal fanları', foto: '/k.jpg', modelSayisi: 1200 }
  it('ad, model sayısı, etiket ve alt satırlar; bağlantı iç içe girmez; 6dan fazlaysa ilk 5 + Tümü; axe ihlali yok', async () => {
    const altlar = Array.from({ length: 7 }, (_, i) => ({ ad: 'Tür ' + i, n: i, href: '/tur-' + i }))
    const { container } = render(<CategoryCard kategori={KAT} altlar={altlar} ozellik={['11 ATEX']} href="/kanal" metin={METIN} />)
    expect(screen.getByText('1.200 model')).toBeTruthy()
    expect(screen.getByText('11 ATEX')).toBeTruthy()
    expect(container.querySelector('a a')).toBeNull()
    expect(screen.getByRole('link', { name: /Kanal fanları/ }).getAttribute('href')).toBe('/kanal')
    expect(screen.getByRole('link', { name: 'Tümü (7)' }).getAttribute('href')).toBe('/kanal')
    expect(container.querySelectorAll('[role="listitem"]')).toHaveLength(6)
    expect((await axe(container)).violations).toEqual([])
  })
  it('onAc verilirse kart ve Enter bir kez önizleme açar; satır kendi onClick/hrefini korur', () => {
    const ac = vi.fn(), satir = vi.fn()
    const { container, rerender } = render(<CategoryCard kategori={KAT} href="/kanal" onAc={ac} metin={METIN} />)
    fireEvent.click(screen.getByRole('link'))
    expect(ac).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('link'), { key: 'Enter' })
    expect(ac).toHaveBeenCalledTimes(1)
    ac.mockClear()
    rerender(<CategoryCard kategori={KAT} href="/kanal" onAc={ac} altlar={[{ ad: 'A', href: '/a' }, { ad: 'B', onClick: satir }]} metin={METIN} />)
    expect(fireEvent.click(screen.getByRole('link', { name: 'A' }))).toBe(true) /* gezinme kesilmez */
    fireEvent.click(screen.getByRole('link', { name: 'B' }))
    expect(satir).toHaveBeenCalledTimes(1)
    expect(ac).not.toHaveBeenCalled()
    expect(container.querySelector('a a')).toBeNull()
  })
  it('href yoksa link rolü Enter ile açar; secili aria-expanded verir; kategori yoksa null', () => {
    const ac = vi.fn()
    const { container, rerender } = render(<CategoryCard kategori={KAT} onAc={ac} secili metin={METIN} />)
    expect(screen.getByRole('link').getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(screen.getByRole('link'), { key: 'Enter' })
    expect(ac).toHaveBeenCalledWith('kanal')
    rerender(<CategoryCard kategori={undefined as never} metin={METIN} />)
    expect(container.firstChild).toBeNull()
  })
  it('mobil karo ve mobil raf kartı; kötü href ve foto düşer', async () => {
    const { container, rerender } = render(<OlcuBaglam.Provider value={true}><CategoryCard kategori={{ ...KAT, foto: 'javascript:1' }} href="javascript:alert(1)" metin={METIN} /></OlcuBaglam.Provider>)
    expect(container.querySelector('a')).toBeNull()
    expect(container.innerHTML).not.toContain('javascript')
    expect((await axe(container)).violations).toEqual([])
    rerender(<OlcuBaglam.Provider value={true}><CategoryCard kategori={KAT} href="/kanal" altlar={[{ ad: 'A', n: 2, href: 'javascript:1' }]} metin={METIN} /></OlcuBaglam.Provider>)
    expect(container.textContent).toContain('1.200 model · 1 tür')
    expect(container.innerHTML).not.toContain('javascript')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('SeriesCard ve ApplicationSection', () => {
  const SERI = { slug: 'lq', ad: 'Lineo Quiet V0', kisaAd: 'Lineo Quiet', marka: 'Vortice', modelSayisi: 4 }
  it('seri verisi CategoryCard olur', () => {
    render(<SeriesCard seri={SERI} href="/lq" metin={METIN} />)
    expect((screen.getByRole('link').textContent ?? '').replace(/\u00a0/g, ' ')).toContain('Vortice Lineo Quiet →') /* URN-422: ad sonu bölünmez boşlukla bağlı */
  })
  it('mobilde modeller verilirse yerinde açılır; çip seçilir, ekle ve seri sayfası çalışır; axe ihlali yok', async () => {
    const ac = vi.fn(), ekle = vi.fn()
    const seri = { ...SERI, modeller: [{ sku: 'a', ad: 'LQ 150', etiket: 'Ø150', alt: '300 m³/h' }, { sku: 'b', ad: 'LQ 200', etiket: 'Ø200' }] }
    const { container } = render(<OlcuBaglam.Provider value={true}><SeriesCard seri={seri} onAc={ac} onEkle={ekle} href="/lq" metin={METIN} /></OlcuBaglam.Provider>)
    fireEvent.click(screen.getByRole('button', { expanded: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Ø200' }))
    fireEvent.click(screen.getByRole('button', { name: 'Teklife ekle' }))
    expect(ekle).toHaveBeenCalledWith('b')
    fireEvent.click(screen.getByRole('link', { name: 'Seri sayfası' }))
    expect(ac).toHaveBeenCalledWith('lq')
    expect((await axe(container)).violations).toEqual([])
  })
  it('bölüm başlığı, türler ve seri ızgarası; serisi olmayan bölüm çizilmez; axe ihlali yok', async () => {
    const sec = vi.fn()
    const { container, rerender } = render(<ApplicationSection id="konut" baslik="Konut" turler={['Aspiratör', 'Fan']} seriler={[{ ...SERI, href: '/lq' }]} onSeri={sec} metin={METIN} />)
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Konut')
    expect(screen.getByText('Aspiratör · Fan')).toBeTruthy()
    fireEvent.click(screen.getByRole('link'))
    expect(sec).toHaveBeenCalledWith(expect.objectContaining({ slug: 'lq' }))
    expect((await axe(container)).violations).toEqual([])
    rerender(<ApplicationSection baslik="Konut" seriler={[]} metin={METIN} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('SelectionPanel', () => {
  it('başlık, Tümü, oklar, seçenek çipleri ve içerik; axe ihlali yok', async () => {
    const sec = vi.fn(), geri = vi.fn()
    const { container } = render(
      <SelectionPanel baslik="Fanlar" ek="43 model" tumu={{ metin: 'Tümü →', href: '/fanlar' }} oklar={{ onOnceki: geri, onSonraki: () => {}, oncekiEtiket: 'Önceki', sonrakiEtiket: 'Sonraki' }} secenekler={[{ ad: 'Banyo', secili: true }, { ad: 'Mutfak', onClick: sec }]}>
        <p>içerik</p>
      </SelectionPanel>,
    )
    expect(screen.getByRole('link', { name: 'Tümü →' }).getAttribute('href')).toBe('/fanlar')
    fireEvent.click(screen.getByRole('button', { name: 'Mutfak' }))
    fireEvent.click(screen.getByRole('button', { name: 'Önceki' }))
    expect(sec).toHaveBeenCalled()
    expect(geri).toHaveBeenCalled()
    expect(screen.getByText('içerik')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
  it('kötü Tümü adresi "#" olur', () => {
    render(<SelectionPanel baslik="F" tumu={{ metin: 'Tümü', href: 'javascript:alert(1)' }} />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('#')
  })
})

describe('ViewToggle', () => {
  it('kendi durumunu tutar, seçimi bildirir; axe ihlali yok', async () => {
    const degis = vi.fn()
    const { container } = render(<ViewToggle onDegisim={degis} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: 'Kart' }))
    expect(degis).toHaveBeenCalledWith('kart')
    expect(screen.getByRole('button', { name: 'Kart' }).getAttribute('aria-pressed')).toBe('true')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('FilterChips', () => {
  it('ModelList içindeki parçanın aynısıdır', async () => {
    const liste = await import('./ModelList')
    expect(FilterChips).toBe(liste.FilterChips)
  })
})

describe('FilterRail', () => {
  const tik = vi.fn(), sil = vi.fn()
  const BLOKLAR = [
    { baslik: 'Durum', ogeler: [{ id: 'a', ad: 'Onaylı', n: 3, secili: true, nokta: 'onay', onClick: tik }, { id: 'b', ad: 'Ali', kisi: { ad: 'Ali Veli' }, sil: { etiket: 'Görünümü sil', onClick: sil } }] },
    { baslik: 'Tarih', haplar: [{ ad: 'Bu ay' }] },
    { baslik: 'Boş' },
  ]
  it('bloklar, sayılar, baş harf, haplar; boş blok çizilmez; axe ihlali yok', async () => {
    const { container } = render(<FilterRail bloklar={BLOKLAR} etiket="Süzgeçler" />)
    expect(screen.queryByText('Boş')).toBeNull()
    expect(screen.getByText('AV')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Onaylı/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Görünümü sil' }))
    expect(tik).toHaveBeenCalled()
    expect(sil).toHaveBeenCalled()
    expect((await axe(container)).violations).toEqual([])
  })
  it('disabled öğe gerçekten devre dışı (odaklanmaz, tıklanmaz, aria-disabled); varsayılan öğe etkin kalır', () => {
    const basildi = vi.fn()
    render(<FilterRail bloklar={[{ baslik: 'K', ogeler: [{ ad: 'Kapalı', disabled: true, onClick: basildi }, { ad: 'Açık', onClick: basildi }] }]} etiket="S" />)
    const kapali = screen.getByRole('button', { name: 'Kapalı' }) as HTMLButtonElement
    expect(kapali.disabled).toBe(true)
    expect(kapali.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(kapali)
    expect(basildi).not.toHaveBeenCalled()
    const acik = screen.getByRole('button', { name: 'Açık' }) as HTMLButtonElement
    expect(acik.disabled).toBe(false)
    expect(acik.getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(acik)
    expect(basildi).toHaveBeenCalledTimes(1)
  })
  it('katlanır, hâli saklar, geri açılır; klavye genişliği saklar, çift tık siler', () => {
    render(<FilterRail bloklar={BLOKLAR} etiket="Süzgeçler" />)
    const tutamak = screen.getByRole('separator')
    fireEvent.keyDown(tutamak, { key: 'ArrowRight' })
    const anahtar = 'vh-rail:' + location.pathname
    expect(localStorage.getItem(anahtar + ':gen')).not.toBeNull()
    fireEvent.doubleClick(tutamak)
    expect(localStorage.getItem(anahtar + ':gen')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Süzgeçler · katla' }))
    expect(localStorage.getItem(anahtar + ':katli')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Süzgeçler · aç' }))
    expect(localStorage.getItem(anahtar + ':katli')).toBeNull()
  })
  it('saklı katlı hâl ilk çizimde okunur; sunucu çizimi saklıya bakmaz', () => {
    localStorage.setItem('vh-rail:' + location.pathname + ':katli', 'true')
    expect(renderToString(<FilterRail bloklar={BLOKLAR} />)).not.toContain('data-rail-katli')
    const { container } = render(<FilterRail bloklar={BLOKLAR} />)
    expect(container.querySelector('[data-rail-katli]')).toBeTruthy()
  })
  it('katla, aç ve genişlik yazıları metin ile değişir; varsayılan Türkçe', () => {
    render(<FilterRail bloklar={BLOKLAR} etiket="Filters" metin={{ ac: 'open', katla: 'collapse', genislik: 'width' }} />)
    expect(screen.getByRole('separator', { name: 'Filters · width' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Filters · collapse' }))
    fireEvent.click(screen.getByRole('button', { name: 'Filters · open' }))
    expect(screen.getByRole('button', { name: 'Filters · collapse' })).toBeTruthy()
    cleanup()
    render(<FilterRail bloklar={BLOKLAR} etiket="Süzgeçler" />)
    expect(screen.getByRole('separator', { name: 'Süzgeçler · genişlik' })).toBeTruthy()
  })
  it('yatay kipte tek sıra hap; blok yoksa null', () => {
    const { container, rerender } = render(<FilterRail bloklar={BLOKLAR} yatay />)
    expect(screen.getByRole('button', { name: 'Onaylı (3)' })).toBeTruthy()
    rerender(<FilterRail bloklar={[]} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('ListToolbar (site kipi)', () => {
  it('sayı, arama, sıralama, görünüm, sütun seçimi; kat kapsamında Grupla yok; axe ihlali yok', async () => {
    const ara = vi.fn(), sira = vi.fn(), sutun = vi.fn()
    const { container, rerender } = render(<ListToolbar sayi={1200} onArama={ara} onSira={sira} sutunlar={[{ id: 'd', ad: 'Debi' }]} onSutunlar={sutun} metin={METIN} />)
    expect(screen.getByText('1.200 model')).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'lq' } })
    expect(ara).toHaveBeenCalledWith('lq')
    fireEvent.change(screen.getByRole('combobox', { name: 'Sırala' }), { target: { value: 'ses' } })
    expect(sira).toHaveBeenCalledWith('ses')
    fireEvent.click(screen.getByRole('button', { name: /Sütunlar/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Debi' }))
    expect(sutun).toHaveBeenCalledWith([{ id: 'd', ad: 'Debi', secili: true }])
    expect((await axe(container)).violations).toEqual([])
    rerender(<ListToolbar sayi={1} kapsam="kat" metin={METIN} />)
    expect(screen.queryByRole('combobox', { name: 'Grupla' })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('ListToolbar (panel kipi)', () => {
  it('süzgeç menüsü seçer, × temizler; sekmeler ve kayıt sayısı; axe ihlali yok', async () => {
    const sec = vi.fn(), sekme = vi.fn()
    const suz = { baslik: 'Rol', secenekler: [{ deger: '', ad: 'Tümü' }, { deger: 'm', ad: 'Müşteri' }], secili: '', onSec: sec }
    const { container, rerender } = render(<ListToolbar kip="panel" sayi={0} sayiMetin="3 kayıt" suzgecler={[suz]} gorunumler={[{ id: 't', ad: 'Hepsi', n: 3, secili: true, onSec: sekme }]} />)
    expect(screen.getByText('3 kayıt')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Hepsi/ }))
    expect(sekme).toHaveBeenCalled()
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: /Rol/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Müşteri' }))
    expect(sec).toHaveBeenCalledWith('m')
    rerender(<ListToolbar kip="panel" sayi={0} suzgecler={[{ ...suz, secili: 'm' }]} />)
    fireEvent.click(screen.getByRole('button', { name: '× · Rol' }))
    expect(sec).toHaveBeenLastCalledWith('')
  })
  it('aralık süzgeci yalnız rakam gönderir', () => {
    const deger = vi.fn()
    render(<ListToolbar kip="panel" sayi={0} suzgecler={[{ baslik: 'Fiyat', secenekler: [], aralik: { onDeger: deger, etiketAz: 'En az', etiketCok: 'En çok' } }]} />)
    fireEvent.click(screen.getByRole('button', { name: /Fiyat/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'En az' }), { target: { value: '1a0' } })
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'En az' }), { key: 'Enter' })
    expect(deger).toHaveBeenCalledWith('10', '')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('arama kutusu 150 ms sonra bildirir; alan önerisi seçilir, çip kalkar', () => {
    vi.useFakeTimers()
    const deger = vi.fn(), alan = vi.fn()
    const kutu = { onDeger: deger, onAlan: alan, yerTutucu: 'Ara', alanlar: [{ id: 'musteri', ad: 'Müşteri', tur: 'metin' as const }] }
    const { rerender } = render(<ListToolbar kip="panel" sayi={0} aramaKutu={kutu} />)
    const giris = screen.getByRole('combobox')
    fireEvent.change(giris, { target: { value: 'acme' } })
    expect(deger).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(150) })
    expect(deger).toHaveBeenCalledWith('acme')
    fireEvent.click(screen.getByRole('option', { name: /Müşteri/ }))
    expect(alan).toHaveBeenCalledWith('musteri')
    rerender(<ListToolbar kip="panel" sayi={0} aramaKutu={{ ...kutu, alan: 'musteri', deger: 'acme' }} />)
    fireEvent.click(screen.getByRole('button', { name: /Alanı kaldır/ }))
    expect(alan).toHaveBeenLastCalledWith('')
    vi.useRealTimers()
  })
  it('büyüteç ve alan çipi yazısı girişi odaklar; çip × düğmesi odaklamaz', () => {
    const kutu = { onAlan: vi.fn(), alan: 'musteri', alanlar: [{ id: 'musteri', ad: 'Müşteri' }] }
    const { container } = render(<ListToolbar kip="panel" sayi={0} aramaKutu={kutu} />)
    const giris = screen.getByRole('combobox')
    for (const hedef of [container.querySelector('[data-vh-ara] svg path')!, screen.getByText('Müşteri')]) {
      giris.blur()
      fireEvent.click(hedef)
      expect(document.activeElement).toBe(giris)
    }
    giris.blur()
    fireEvent.click(screen.getByRole('button', { name: /Alanı kaldır/ }))
    expect(document.activeElement).not.toBe(giris)
  })
  it('görünüm kaydedilir, sekme olur, silinir', () => {
    render(<ListToolbar kip="panel" sayi={0} gorunumler={[{ id: 't', ad: 'Hepsi', onSec: () => {} }]} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Görünümü kaydet' }))
    const ad = screen.getByRole('textbox', { name: 'Görünüm adı' })
    fireEvent.change(ad, { target: { value: 'Pasif' } })
    fireEvent.keyDown(ad, { key: 'Enter' })
    expect(screen.getByRole('button', { name: '★ Pasif' })).toBeTruthy()
    expect(ListToolbar.gorunumKayit.liste()).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Görünümü sil: Pasif' }))
    expect(screen.queryByRole('button', { name: '★ Pasif' })).toBeNull()
  })
  it('bozuk saklı görünüm yok sayılır; arama işlevi ListToolbar üstünden erişilir', () => {
    localStorage.setItem(ListToolbar.gorunumKayit.anahtar(), '{bozuk')
    expect(ListToolbar.gorunumKayit.liste()).toEqual([])
    localStorage.setItem(ListToolbar.gorunumKayit.anahtar(), '{"a":1}')
    expect(ListToolbar.gorunumKayit.liste()).toEqual([])
    expect(ListToolbar.arama.norm('Ş')).toBe('s')
  })
})

describe('TSR-111 doğrulayıcı bulguları', () => {
  const KAYITLI = () => ListToolbar.gorunumKayit.yaz([{ id: '1', ad: 'Pasif', q: '?d=p' }])
  const SEKMELER = [{ id: 't', ad: 'Hepsi', n: 3, secili: true, onSec: () => {} }, { id: 'm', ad: 'Müşteri', onSec: () => {} }]
  const genislik = (w: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w })
  afterEach(() => {
    genislik(1024)
    delete document.documentElement.dataset.gorsel
  })

  it.each([[500, '2'], [1200, undefined]])('hydration uyuşmazlığı yok (genişlik %s, gorsel %s)', async (w, gorsel) => {
    KAYITLI()
    const oge = <ListToolbar kip="panel" sayi={0} sayiMetin="3 kayıt" gorunumler={SEKMELER} suzgecler={[{ baslik: 'Rol', secenekler: [] }]} aramaKutu={{ yerTutucu: 'Ara' }} sutunDugme />
    genislik(1024)
    const kap = document.createElement('div')
    kap.innerHTML = renderToString(oge) /* sunucu: pencere genişliği ve data-gorsel bilinmez */
    document.body.appendChild(kap)
    genislik(w)
    if (gorsel) document.documentElement.dataset.gorsel = gorsel
    const hata = vi.fn()
    const konsol = vi.spyOn(console, 'error').mockImplementation(() => {})
    const kok = await act(async () => hydrateRoot(kap, oge, { onRecoverableError: hata }))
    expect(hata).not.toHaveBeenCalled()
    expect(konsol).not.toHaveBeenCalled()
    konsol.mockRestore()
    act(() => kok.unmount())
    kap.remove()
  })

  it('yeni görünümde Görünümü kaydet ve Sütunlar araç çubuğunun sağ kenarına yaslanır (TSR-298)', () => {
    const { container } = render(<ListToolbar kip="panel" sayi={0} yeniGorunum sutunDugme />)
    const kaydet = screen.getByRole('button', { name: '+ Görünümü kaydet' })
    expect(kaydet.style.marginLeft).toBe('auto')
    const sutun = container.querySelector('[data-lt-sutun]') as HTMLElement
    expect(sutun.style.marginLeft).toBe('')
    expect(kaydet.nextElementSibling).toBe(sutun)
  })

  it('yeniGorunum prop data-gorsel yerine geçer', () => {
    const { container, rerender } = render(<ListToolbar kip="panel" sayi={0} yeniGorunum />)
    expect(container.querySelector('[data-tek-satir]')).toBeTruthy()
    document.documentElement.dataset.gorsel = '2'
    rerender(<ListToolbar kip="panel" sayi={0} yeniGorunum={false} />)
    expect(container.querySelector('[data-tek-satir]')).toBeNull()
  })

  it.each([false, true])('kayıtlı görünüm varken axe ihlali yok (yeniGorunum %s)', async (yeni) => {
    KAYITLI()
    const { container } = render(<ListToolbar kip="panel" sayi={0} yeniGorunum={yeni} gorunumler={SEKMELER} />)
    expect(screen.getByRole('button', { name: '★ Pasif' }).getAttribute('aria-pressed')).toBe('false')
    expect((await axe(container)).violations).toEqual([])
  })

  it('yeni görünümde hazır sekmeler panel.css seçicisindeki yerinde kalır', () => {
    KAYITLI()
    const { container } = render(<ListToolbar kip="panel" sayi={0} yeniGorunum gorunumler={SEKMELER} />)
    expect(container.querySelectorAll('[data-liste-arac]>[role="tablist"]>button')).toHaveLength(2)
  })

  it('arama kutusunun kökü label değildir; boşluğa tıklamak girişe odaklar', () => {
    const { container } = render(<ListToolbar kip="panel" sayi={0} aramaKutu={{ yerTutucu: 'Ara' }} />)
    const kutu = container.querySelector('[data-vh-ara]')!
    expect(kutu.tagName).toBe('DIV')
    fireEvent.click(kutu)
    expect(document.activeElement).toBe(screen.getByRole('searchbox'))
  })

  it('saklı sütun genişliği sınırlanır', () => {
    localStorage.setItem('vh-rail:' + location.pathname + ':gen', '9999')
    render(<FilterRail bloklar={[{ baslik: 'D', ogeler: [{ ad: 'a' }] }]} />)
    expect(screen.getByRole('separator').getAttribute('aria-valuenow')).toBe('420')
  })

  it('localStorage yazımı başarısızsa görünüm oturumda kalır', () => {
    const yaz = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('dolu') })
    render(<ListToolbar kip="panel" sayi={0} gorunumler={SEKMELER} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Görünümü kaydet' }))
    const ad = screen.getByRole('textbox', { name: 'Görünüm adı' })
    fireEvent.change(ad, { target: { value: 'Geçici' } })
    fireEvent.keyDown(ad, { key: 'Enter' })
    expect(screen.getByRole('button', { name: '★ Geçici' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Görünümü sil: Geçici' }))
    expect(screen.queryByRole('button', { name: '★ Geçici' })).toBeNull()
    yaz.mockRestore()
    ListToolbar.gorunumKayit.yaz([])
  })
})
