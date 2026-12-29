import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import {
  CheckboxField,
  ChoiceRow,
  CurrencyPicker,
  FieldLabel,
  FileField,
  FormAdimlar,
  FormFrame,
  PARA_BIRIMLERI,
  ResultView,
  Segmented,
  SelectField,
  SettingRow,
  SummaryCard,
  TextField,
  YardimIpucu,
} from './index'

/**
 * Form grubu duman testi (TSR-105, Dalga 1): her dışa aktarılan bileşen örnek proplarla hatasız çizilir, axe 0 ihlal
 * (jsdom kontrastı ölçemez). Davranış beklentileri arşivdeki kalıptan: eksik metin anahtarı ⟦anahtar⟧, ilk basış seçer.
 */
afterEach(cleanup)

const OZET = {
  baslik: 'Talep özeti',
  satirlar: [
    { ad: 'HRV-300', alt: 'Kod 300', deger: '2', foto: 'https://ornek.test/urun.png' },
    { ad: 'Kanal tipi fan', alt: 'Kod 120', deger: '1' },
  ],
  toplam: '2 ürün · 3 adet',
  eylem: { ad: 'Düzenle', onClick: () => {} },
}

describe('PARA_BIRIMLERI', () => {
  it('üç para birimi, bu sırayla', () => {
    expect(PARA_BIRIMLERI).toEqual(['TRY', 'USD', 'EUR'])
  })
})

describe('CheckboxField', () => {
  it('onay kutusu çizilir, seçimi bildirir, axe 0', async () => {
    const onDegis = vi.fn()
    const { container } = render(<CheckboxField secili={false} onDegis={onDegis} zorunlu>KVKK metnini okudum</CheckboxField>)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(onDegis).toHaveBeenCalledWith(true)
    expect((await axe(container)).violations).toEqual([])
  })

  it('TSR-304: kilitli kutu aria-disabled taşır, native disabled değildir (prototipin açık görünümü), değişiklik bildirmez, nedeni title ve açıklamada', async () => {
    const onDegis = vi.fn()
    const { container } = render(<CheckboxField secili kilitli neden="Henüz açık değil" onDegis={onDegis}>Pasif</CheckboxField>)
    const kutu = screen.getByRole('checkbox') as HTMLInputElement
    expect(kutu.disabled).toBe(false)
    expect(kutu.getAttribute('aria-disabled')).toBe('true')
    expect(kutu.getAttribute('aria-description')).toBe('Henüz açık değil')
    expect(container.querySelector('label')?.getAttribute('title')).toBe('Henüz açık değil')
    fireEvent.click(kutu)
    expect(onDegis).not.toHaveBeenCalled()
    expect(kutu.checked).toBe(true)
    expect((container.querySelector('label') as HTMLElement).style.color).toContain('--text-strong')
    expect((await axe(container)).violations).toEqual([])
  })

  it('TSR-304: kilitli kutu klavyeyle odaklanır, boşluk tuşu değeri değiştirmez, ekran okuyucu nedeni okur', () => {
    const onDegis = vi.fn()
    render(<CheckboxField secili={false} kilitli neden="Henüz açık değil" onDegis={onDegis}>Tam sayı</CheckboxField>)
    const kutu = screen.getByRole('checkbox', { name: 'Tam sayı' }) as HTMLInputElement
    expect(kutu.getAttribute('aria-description')).toBe('Henüz açık değil')
    kutu.focus()
    expect(document.activeElement).toBe(kutu)
    fireEvent.keyDown(kutu, { key: ' ', code: 'Space' })
    fireEvent.click(kutu)
    expect(onDegis).not.toHaveBeenCalled()
    expect(kutu.checked).toBe(false)
  })

  it('anahtar kipinde role switch; kapalıyken değişiklik bildirmez', async () => {
    const onDegis = vi.fn()
    const { container } = render(<CheckboxField tur="anahtar" secili disabled neden="Sizde bu izin yok" onDegis={onDegis}>Bildirim</CheckboxField>)
    const anahtar = screen.getByRole('switch')
    expect((anahtar as HTMLInputElement).disabled).toBe(true)
    fireEvent.click(anahtar)
    expect(onDegis).not.toHaveBeenCalled()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('ChoiceRow', () => {
  it('tek seçim radio, çoklu checkbox, eylem düğme; axe 0', async () => {
    const onClick = vi.fn()
    const { container } = render(
      <div>
        <ChoiceRow tur="tek" no="01" baslik="Teklif" alt="Fiyat isteyin" secili onClick={onClick} />
        <ChoiceRow tur="cok" baslik="Katalog" sag="PDF" />
        <ChoiceRow tur="eylem" baslik="Destek" />
      </div>,
    )
    expect(screen.getByRole('radio', { name: /Teklif/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('checkbox', { name: /Katalog/ }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('radio', { name: /Teklif/ }))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('CurrencyPicker', () => {
  it('üç para birimini sözlükten çizer, seçileni bildirir, axe 0', async () => {
    const onSec = vi.fn()
    const { container } = render(
      <CurrencyPicker metin={{ 'pf.para': 'Para birimi', 'pf.p-TRY': 'TL', 'pf.p-USD': 'USD', 'pf.p-EUR': 'EUR' }} onSec={onSec} />,
    )
    fireEvent.click(screen.getByRole('tab', { name: 'USD' }))
    expect(onSec).toHaveBeenCalledWith('USD')
    expect((await axe(container)).violations).toEqual([])
  })

  it('eksik sözlük anahtarı ⟦anahtar⟧ çizer (TR\'ye düşmez)', () => {
    render(<CurrencyPicker metin={{ 'pf.para': 'Para birimi' }} />)
    expect(screen.getByRole('tab', { name: '⟦pf.p-TRY⟧' })).toBeTruthy()
  })
})

describe('FieldLabel ve YardimIpucu', () => {
  it('etiket, ek ve zorunlu işareti çizilir; htmlFor ile label olur', async () => {
    const { container } = render(
      <div>
        <FieldLabel htmlFor="ad" ek="zorunlu" zorunlu>Ad soyad</FieldLabel>
        <input id="ad" />
      </div>,
    )
    expect(screen.getByLabelText(/Ad soyad/)).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('yardım ipucu basınca açıklamayı açar, Esc kapatır; boş yardımda hiçbir şey çizmez', async () => {
    const { container, rerender } = render(<YardimIpucu yardim="Kısa açıklama" />)
    const dugme = screen.getByRole('button', { name: 'Kısa açıklama' })
    fireEvent.click(dugme)
    expect(screen.getByRole('tooltip').textContent).toBe('Kısa açıklama')
    expect((await axe(container)).violations).toEqual([])
    fireEvent.keyDown(dugme, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    rerender(<YardimIpucu />)
    expect(container.firstChild).toBeNull()
  })
})

describe('FileField', () => {
  it('düğme, seçilen dosya adları ve açıklama; axe 0', async () => {
    const { container } = render(<FileField baslik="Ek dosya" ek="isteğe bağlı" dugme="Dosya ekle" dosyalar={['sartname.pdf']} aciklama="En çok 10 MB" />)
    expect(screen.getByText('sartname.pdf')).toBeTruthy()
    expect(screen.getByText('Dosya ekle')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('TSR-263: düğme ölçüsü prototip DS FileField ile aynı jetonlarda (yükseklik, dolgu, yazı, artı simgesi 16 px); sabit px yok', () => {
    const { container } = render(<FileField dugme="Dosya seç" />)
    const etiket = container.querySelector('label')
    const bicem = etiket?.getAttribute('style') ?? ''
    expect(bicem).toContain('min-height: var(--hedef-min)')
    expect(bicem).toContain('padding: 0 var(--bosluk-18)')
    expect(bicem).toContain('font-size: var(--size-body-small)')
    expect(bicem).toContain('gap: var(--bosluk-8)')
    expect(bicem).toContain('border: var(--cizgi-ince) solid')
    expect(bicem).not.toMatch(/\d+px/)
    const simge = etiket?.querySelector('svg')
    expect(simge?.getAttribute('width')).toBe('16')
    expect(simge?.getAttribute('height')).toBe('16')
    expect(etiket?.querySelector('input[type="file"]')).toBeTruthy()
  })

  it('TSR-304: artı simgesinin display değeri satır içi verilir; kapalı alan içinde panel.css `input:disabled ~ svg` kuralı simgeyi gizleyemez (Dosya seç 90,3 ↔ 114,3)', () => {
    const { container } = render(<fieldset disabled><FileField dugme="Dosya seç" /></fieldset>)
    const simge = container.querySelector('label svg') as SVGElement | null
    expect(simge?.getAttribute('style') ?? '').toMatch(/display:\s*block/)
  })
})

describe('FormAdimlar ve FormFrame', () => {
  const ADIMLAR = [
    { ad: 'Mahal', durum: 'bitti' as const, ozet: 'Ofis', onClick: () => {} },
    { ad: 'İletişim', durum: 'simdi' as const },
    { ad: 'Gönder', durum: 'sonra' as const },
  ]

  it('adım göstergesi geçerli adımı işaretler; adımsız hiçbir şey çizmez', async () => {
    const { container, rerender } = render(<FormAdimlar adimlar={ADIMLAR} adimlarEtiket="Adımlar" />)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(container.querySelector('[aria-current="step"]')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
    rerender(<FormAdimlar />)
    expect(container.firstChild).toBeNull()
  })

  it('masaüstü çerçeve: içerik, özet, İleri ve hata kutusu; axe 0', async () => {
    const onIleri = vi.fn()
    const { container } = render(
      <FormFrame
        adimlar={ADIMLAR}
        adimlarEtiket="Adımlar"
        not="Hepsi zorunlu *"
        ozet={OZET}
        geri={{ ad: 'Geri', onClick: () => {} }}
        ileri={{ ad: 'İleri', onClick: onIleri, kalan: '2 zorunlu alan kaldı' }}
        hata={{ baslik: 'Eksik alan', metin: 'Telefon girin.' }}
      >
        <TextField etiket="Telefon" deger="" />
      </FormFrame>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'İleri' }))
    expect(onIleri).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/Telefon girin/)).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('mobil çerçeve çizilir; sıfırlama onayı önce sorar, sonra siler', async () => {
    const onSifirla = vi.fn()
    const { container } = render(
      <FormFrame
        mobil
        adimlar={ADIMLAR}
        adimlarEtiket="Adımlar"
        ileri={{ ad: 'İleri', onClick: () => {} }}
        sifirla={{ ad: 'Baştan başla', onClick: onSifirla, onay: { soru: 'Silinsin mi?', evet: 'Evet, sil', vazgec: 'Vazgeç' } }}
      >
        <p>Adım içeriği</p>
      </FormFrame>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Baştan başla' }))
    expect(onSifirla).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Evet, sil' }))
    expect(onSifirla).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('ResultView', () => {
  it('başlık, numara, adımlar, özet, eylemler ve öneri; axe 0', async () => {
    const onKopyala = vi.fn()
    const { container } = render(
      <ResultView
        baslik="Talebiniz alındı"
        alt="En kısa sürede dönüş yapılır."
        numaraEtiket="TALEP NO"
        numara="TL-1024"
        kopyaEt="Kopyala"
        onKopyala={onKopyala}
        bilgi="Teklif ad@firma.com adresine gönderilir."
        adimlarBaslik="Sırada ne var?"
        adimlar={[
          { ad: 'Talep alındı', durum: 'bitti' },
          { ad: 'İnceleme', ne: 'Ekibimiz bakar.', durum: 'simdi' },
          { ad: 'Teklif', durum: 'sonra' },
        ]}
        ozet={OZET}
        eylemler={[{ ad: 'Ürünlere dön', href: '/tr' }, { ad: 'Yazdır', onClick: () => {} }]}
        oneri={{ baslik: 'Hesap oluşturun', metin: 'Taleplerinizi izleyin.', ad: 'Hesap aç', onClick: () => {} }}
      />,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Talebiniz alındı' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Kopyala' }))
    expect(onKopyala).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('Segmented', () => {
  const SECENEKLER = [
    { id: 'a', ad: 'Küçük · 6 m²' },
    { id: 'b', ad: 'Orta' },
    { id: 'c', ad: 'Büyük' },
  ]

  it('kip: sekmeler, seçileni bildirir; axe 0', async () => {
    const onSec = vi.fn()
    const { container } = render(<Segmented etiket="Kip" secenekler={SECENEKLER} secili="a" onSec={onSec} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Orta' }))
    expect(onSec).toHaveBeenCalledWith('b')
    expect((await axe(container)).violations).toEqual([])
  })

  it('kip + yanit: kip görünüşü, radiogroup rolü, seçili aria-checked; axe 0', async () => {
    const onSec = vi.fn()
    const { container } = render(<Segmented yanit etiket="Fatura türü" secenekler={SECENEKLER} secili="b" onSec={onSec} />)
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.getByRole('radiogroup')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Orta' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Büyük' }).getAttribute('aria-checked')).toBe('false')
    expect(container.querySelector('[data-etkin="kip"]')).not.toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Büyük' }))
    expect(onSec).toHaveBeenCalledWith('c')
    expect((await axe(container)).violations).toEqual([])
  })

  it('secim: radiogroup, ✓ yalnız seçilide; başlıkla etiket çizilir', async () => {
    const { container } = render(<Segmented tur="secim" baslik="Oda boyu" ek="zorunlu" zorunlu secenekler={SECENEKLER} secili="b" />)
    expect(screen.getByRole('radiogroup')).toBeTruthy()
    expect(screen.getByRole('radio', { name: /Orta/ }).getAttribute('aria-checked')).toBe('true')
    expect((await axe(container)).violations).toEqual([])
  })

  it('evet/hayır iki seçenek anahtar olur (role switch) ve değeri çevirir', async () => {
    const onSec = vi.fn()
    const { container } = render(<Segmented etiket="Isıtma" secenekler={[{ id: 'evet', ad: 'Evet' }, { id: 'hayir', ad: 'Hayır' }]} secili="evet" onSec={onSec} />)
    fireEvent.click(screen.getByRole('switch', { name: 'Isıtma' }))
    expect(onSec).toHaveBeenCalledWith('hayir')
    expect((await axe(container)).violations).toEqual([])
  })

  it('sekme: tablist çizilir, seçili sekme aria-selected', async () => {
    const { container } = render(<Segmented tur="sekme" etiket="Bölüm" secenekler={SECENEKLER} secili="c" />)
    expect(screen.getByRole('tab', { name: 'Büyük' }).getAttribute('aria-selected')).toBe('true')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('SelectField', () => {
  const SECENEKLER = [
    { deger: 'tr', ad: 'Türkiye' },
    { deger: 'de', ad: 'Almanya' },
  ]

  it('açılır liste: etiket, seçenekler ve değişiklik bildirimi; axe 0', async () => {
    const onSec = vi.fn()
    const { container } = render(<SelectField baslik="Ülke" secenekler={SECENEKLER} secili="tr" onSec={onSec} yerTutucu="Seçin" />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Ülke' }), { target: { value: 'de' } })
    expect(onSec).toHaveBeenCalledWith('de')
    expect((await axe(container)).violations).toEqual([])
  })

  it('aranır kip: yazılan ad seçeneği seçer', async () => {
    const onSec = vi.fn()
    const { container } = render(<SelectField etiket="Cari" aranir secenekler={SECENEKLER} onSec={onSec} bulunamadi="Listeden seçin" />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Cari' }), { target: { value: 'Almanya' } })
    expect(onSec).toHaveBeenCalledWith('de')
    expect((await axe(container)).violations).toEqual([])
  })

  it('bekle verilince salt yazı çizer, kutu çizmez', () => {
    render(<SelectField etiket="Yetkili" secenekler={SECENEKLER} bekle="—" />)
    expect(screen.getByText('—')).toBeTruthy()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('disabled (TSR-304, TSR-307): yerel devre dışı, ok çizilir (prototip), soluk yazı ve alt zemin (opaklık yok), erişilebilir; axe 0', async () => {
    const onSec = vi.fn()
    const { container } = render(<SelectField baslik="Ülke" secenekler={SECENEKLER} secili="tr" onSec={onSec} disabled />)
    const kutu = screen.getByRole('combobox', { name: 'Ülke' }) as HTMLSelectElement
    expect(kutu.disabled).toBe(true)
    expect(kutu.style.color).toBe('hsl(var(--text-muted))')
    expect(kutu.style.background).toBe('hsl(var(--surface-subtle))')
    expect(kutu.style.opacity).toBe('')
    const ok = container.querySelector('svg')
    expect(ok).not.toBeNull()
    expect(ok?.style.display).toBe('block')
    expect((await axe(container)).violations).toEqual([])
  })

  it('disabled değilken ok çizilir ve kutu etkindir (bugünkü hâl değişmez)', () => {
    const { container } = render(<SelectField baslik="Ülke" secenekler={SECENEKLER} secili="tr" />)
    expect((screen.getByRole('combobox', { name: 'Ülke' }) as HTMLSelectElement).disabled).toBe(false)
    expect(container.querySelector('svg')).not.toBeNull()
  })

  it('disabled aranır kip: giriş devre dışı, liste ve ok çizilmez; "+ Yeni" de devre dışı', () => {
    const { container } = render(<SelectField etiket="Cari" aranir secenekler={SECENEKLER} yeni={{ ad: '+ Yeni', onClick: vi.fn() }} disabled />)
    expect((screen.getByRole('combobox', { name: 'Cari' }) as HTMLInputElement).disabled).toBe(true)
    expect(container.querySelector('datalist')).toBeNull()
    expect((container.querySelector('[data-alan-yeni]') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('combobox', { name: 'Cari' }))
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('SelectField aranır kip: özel listbox (TSR-307)', () => {
  const SERILER = ['Alfa', 'Arya', 'Atlas', 'Beta', 'Delta', 'Gama', 'Kappa', 'Omega'].map((ad) => ({ deger: ad.toLowerCase(), ad }))
  const ILK = { deger: '__yeni', etiket: '+ Yeni seri' }
  const SON = { deger: '__ara', etiket: 'Daha fazla ara…' }
  const kur = (ek: Partial<React.ComponentProps<typeof SelectField>> = {}) => {
    const onSec = vi.fn()
    const sonuc = render(<SelectField etiket="Seri" aranir secenekler={SERILER} onSec={onSec} ilkSecenek={ILK} sonSecenek={SON} {...ek} />)
    return { onSec, ...sonuc, kutu: screen.getByRole('combobox', { name: 'Seri' }) as HTMLInputElement }
  }
  const adlar = () => screen.getAllByRole('option').map((o) => o.textContent)

  it('kapalıyken listbox yok, aria-expanded false; native datalist çizilmez', () => {
    const { kutu, container } = kur()
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(kutu.getAttribute('aria-expanded')).toBe('false')
    expect(container.querySelector('datalist')).toBeNull()
    expect(kutu.getAttribute('list')).toBeNull()
  })

  it('boş alana tıklayınca açılır: ilk seçenek, seriler, son seçenek; aria bağları', () => {
    const { kutu } = kur()
    fireEvent.click(kutu)
    const liste = screen.getByRole('listbox', { name: 'Seri' })
    expect(kutu.getAttribute('aria-expanded')).toBe('true')
    expect(kutu.getAttribute('aria-controls')).toBe(liste.id)
    expect(adlar()).toEqual(['+ Yeni seri', ...SERILER.map((s) => s.ad), 'Daha fazla ara…'])
  })

  it('odakla da açılır', () => {
    const { kutu } = kur()
    fireEvent.focus(kutu)
    expect(screen.getByRole('listbox')).toBeTruthy()
  })

  it('yazınca süzülür: ilk seçenek gizlenir, son seçenek kalır', () => {
    const { kutu } = kur()
    fireEvent.click(kutu)
    fireEvent.change(kutu, { target: { value: 'TA' } })
    expect(adlar()).toEqual(['Beta', 'Delta', 'Daha fazla ara…'])
    expect(screen.queryByRole('option', { name: '+ Yeni seri' })).toBeNull()
  })

  it('ilk/son seçeneğe tıklama onSec(deger) çağırır ve listeyi kapatır', () => {
    const { kutu, onSec } = kur()
    fireEvent.click(kutu)
    fireEvent.click(screen.getByRole('option', { name: '+ Yeni seri' }))
    expect(onSec).toHaveBeenLastCalledWith('__yeni')
    expect(screen.queryByRole('listbox')).toBeNull()
    fireEvent.click(kutu)
    fireEvent.click(screen.getByRole('option', { name: 'Daha fazla ara…' }))
    expect(onSec).toHaveBeenLastCalledWith('__ara')
  })

  it('seçeneğe tıklama değeri seçer', () => {
    const { kutu, onSec } = kur()
    fireEvent.click(kutu)
    fireEvent.click(screen.getByRole('option', { name: 'Gama' }))
    expect(onSec).toHaveBeenCalledWith('gama')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('klavye: ArrowDown açar ve gezdirir (aria-activedescendant), Enter seçer', () => {
    const { kutu, onSec } = kur()
    fireEvent.keyDown(kutu, { key: 'ArrowDown' })
    expect(screen.getByRole('listbox')).toBeTruthy()
    const opts = screen.getAllByRole('option')
    expect(kutu.getAttribute('aria-activedescendant')).toBe(opts[0]?.id)
    fireEvent.keyDown(kutu, { key: 'ArrowDown' })
    expect(kutu.getAttribute('aria-activedescendant')).toBe(opts[1]?.id)
    expect(opts[1]?.getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(onSec).toHaveBeenCalledWith('alfa')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('klavye: ArrowUp, Home ve End', () => {
    const { kutu } = kur()
    fireEvent.keyDown(kutu, { key: 'ArrowDown' })
    fireEvent.keyDown(kutu, { key: 'End' })
    const opts = screen.getAllByRole('option')
    expect(kutu.getAttribute('aria-activedescendant')).toBe(opts[opts.length - 1]?.id)
    fireEvent.keyDown(kutu, { key: 'ArrowUp' })
    expect(kutu.getAttribute('aria-activedescendant')).toBe(opts[opts.length - 2]?.id)
    fireEvent.keyDown(kutu, { key: 'Home' })
    expect(kutu.getAttribute('aria-activedescendant')).toBe(opts[0]?.id)
  })

  it('Escape kapatır ve yazıyı geri alır; Tab (odak kaybı) kapatır', () => {
    const { kutu } = kur()
    fireEvent.click(kutu)
    fireEvent.change(kutu, { target: { value: 'Kap' } })
    fireEvent.keyDown(kutu, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(kutu.value).toBe('')
    fireEvent.click(kutu)
    expect(screen.getByRole('listbox')).toBeTruthy()
    fireEvent.keyDown(kutu, { key: 'Tab' })
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('dışarı tıklama (odak kaybı) kapatır', () => {
    const { kutu } = kur()
    fireEvent.click(kutu)
    fireEvent.blur(kutu)
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('tam ad yazılınca seçilir (bugünkü davranış); eşleşme yoksa liste boş, alan bırakılınca uyarı', () => {
    const { kutu, onSec } = kur({ bulunamadi: 'Listeden seçin' })
    fireEvent.click(kutu)
    fireEvent.change(kutu, { target: { value: 'kappa' } })
    expect(onSec).toHaveBeenCalledWith('kappa')
    fireEvent.click(kutu)
    fireEvent.change(kutu, { target: { value: 'zzz' } })
    expect(adlar()).toEqual(['Daha fazla ara…'])
    fireEvent.blur(kutu)
    expect(kutu.getAttribute('aria-invalid')).toBe('true')
  })

  it('ilk/son seçenek verilmezse bugünkü liste yalnız seçeneklerdir; seçili satır işaretlenir', () => {
    render(<SelectField etiket="Düz" aranir secenekler={SERILER} secili="beta" />)
    fireEvent.click(screen.getByRole('combobox', { name: 'Düz' }))
    expect(adlar()).toEqual(SERILER.map((s) => s.ad))
    expect(screen.getByRole('option', { name: 'Beta' }).hasAttribute('data-secili')).toBe(true)
  })

  it('açık liste: axe 0', async () => {
    const { kutu, container } = kur()
    fireEvent.click(kutu)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('SettingRow', () => {
  it('ad, açıklama, denetim ve hata; htmlFor ile label; axe 0', async () => {
    const { container } = render(
      <SettingRow ad="Firma adı" aciklama="Belgelerde görünür." htmlFor="firma" hata="Boş bırakılamaz">
        <input id="firma" aria-label="Firma adı denetimi" />
      </SettingRow>,
    )
    expect(screen.getByText('Firma adı').tagName).toBe('LABEL')
    expect(screen.getByText('Boş bırakılamaz').getAttribute('aria-live')).toBe('polite')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('SummaryCard', () => {
  it('ürün satırları ve toplam çizilir; özet yoksa hiçbir şey çizmez; axe 0', async () => {
    const { container } = render(<SummaryCard ozet={OZET} />)
    expect(screen.getByText('HRV-300')).toBeTruthy()
    expect(screen.getByText('2 ürün · 3 adet')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('daralır kipte başlık düğmesi açıp kapatır', () => {
    render(<SummaryCard ozet={OZET} daralir />)
    expect(screen.queryByText('HRV-300')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Talep özeti' }))
    expect(screen.getByText('HRV-300')).toBeTruthy()
  })

  it('değer satırı (ürünsüz) ve boş metin yolu çizilir', () => {
    render(<SummaryCard ozet={{ baslik: 'Özet', satirlar: [{ ad: 'Debi', deger: '500' }] }} yapiskan />)
    expect(screen.getByText('Debi')).toBeTruthy()
    cleanup()
    render(<SummaryCard ozet={{ baslik: 'Özet', bosMetin: 'Henüz ürün yok' }} />)
    expect(screen.getByText('Henüz ürün yok')).toBeTruthy()
  })
})

describe('TextField', () => {
  it('etiket, açıklama ve değer bildirimi; axe 0', async () => {
    const onDeger = vi.fn()
    const { container } = render(<TextField etiket="Proje adı" deger="" onDeger={onDeger} aciklama="Teklifte yazılır." zorunlu />)
    fireEvent.change(screen.getByLabelText(/Proje adı/), { target: { value: 'Ofis' } })
    expect(onDeger).toHaveBeenCalledWith('Ofis')
    expect(screen.getByLabelText(/Proje adı/).getAttribute('aria-describedby')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('çok satır, birim ve hücre kipleri çizilir; axe 0', async () => {
    const { container } = render(
      <div>
        <TextField etiket="Not" cokSatir satir={3} deger="" />
        <TextField etiket="Debi" birim="m³/h" sayisal deger="500" />
        <TextField etiket="Adet" hucre sayiAdim={{ min: 1, max: 9 }} deger="2" />
      </div>,
    )
    expect(screen.getByLabelText(/^Not/).tagName).toBe('TEXTAREA')
    expect(screen.getByLabelText("Adet").getAttribute('type')).toBe('number')
    expect((await axe(container)).violations).toEqual([])
  })

  it('etiketYanda: çok satırda etiket solda, sarmaz; açıklama varsa üstte kalır', async () => {
    const { container } = render(
      <div>
        <TextField etiket="Kısa tanıtım" cokSatir etiketYanda deger="" />
        <TextField etiket="Öne çıkanlar" cokSatir etiketYanda aciklama="Satır başına bir madde" deger="" />
      </div>,
    )
    const yan = screen.getByLabelText(/^Kısa tanıtım/).parentElement as HTMLElement
    expect(yan.style.flexDirection).toBe('row')
    expect(yan.style.flexWrap).toBe('nowrap')
    const alt = screen.getByLabelText(/^Öne çıkanlar/).parentElement as HTMLElement
    expect(alt.style.flexDirection).not.toBe('row')
    expect((await axe(container)).violations).toEqual([])
  })

  it('hata yazısı alanın altında uyarı olarak çıkar; çıkışta geçersiz e-posta işaretlenir', async () => {
    const { container } = render(<TextField etiket="E-posta" tip="email" deger="ad@" metin={{ 'ds.teklif-eposta-hata': 'Geçerli e-posta girin' }} />)
    const girdi = screen.getByLabelText(/E-posta/)
    expect(girdi.getAttribute('aria-invalid')).toBeNull()
    fireEvent.blur(girdi)
    expect(girdi.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Geçerli e-posta girin').getAttribute('aria-live')).toBe('polite')
    expect((await axe(container)).violations).toEqual([])
  })
})

/** TSR-162 DS-14: eylemi olmayan formda boş alt çubuk çizilmez. */
describe('FormFrame eylemsiz', () => {
  it('ileri/geri/sifirla yokken alt çubuk (masaüstü ve mobil) çizilmez, ileri verilince çizilir', () => {
    const { container, rerender } = render(<FormFrame><span>alan</span></FormFrame>)
    expect(container.querySelector('button')).toBeNull()
    expect(container.querySelector('[style*="border-top"]')).toBeNull()
    rerender(<FormFrame mobil><span>alan</span></FormFrame>)
    expect(container.querySelector('[style*="sticky"]')).toBeNull()
    rerender(<FormFrame ileri={{ ad: 'Gönder', onClick: () => undefined }}><span>alan</span></FormFrame>)
    expect(screen.getByRole('button', { name: 'Gönder' })).toBeTruthy()
  })

  it('ileri.disabled: asıl düğme çizilir ama pasiftir, tıklanınca eylem çalışmaz (STS-76 OD-31)', () => {
    const tikla = vi.fn()
    render(<FormFrame ileri={{ ad: 'Siparişi ver', onClick: tikla, disabled: true }}><span>alan</span></FormFrame>)
    const dugme = screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement
    expect(dugme.disabled).toBe(true)
    fireEvent.click(dugme)
    expect(tikla).not.toHaveBeenCalled()
  })

  it('TextField disabled: alan pasif, değer yazılamaz (STS-76 OD-25)', () => {
    render(<TextField etiket="Kupon kodu" id="k" deger="" disabled />)
    expect((screen.getByLabelText(/^Kupon kodu/) as HTMLInputElement).disabled).toBe(true)
  })
})
