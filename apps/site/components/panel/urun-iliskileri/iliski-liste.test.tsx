import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DurumCubuguBaglam } from '@/components/ds/shell/KiyasBaglam'
import { LISTE_ANAHTARLARI, LISTE_ONEKLERI } from '@/components/panel/liste/metin'
import { sozluk } from '@/i18n'
import { ILISKI_ANAHTARLARI } from '@/lib/panel/urun-iliskileri/metin'
import { adresliSatirlar, iliskiSayimlari, type IliskiListeSatiri, urunSecenekleri } from '@/lib/panel/urun-iliskileri/sorgu'
import type { IliskiSatiri, IliskiTuru } from '@/lib/panel/urun-iliskileri/tipler'

import { IliskiListe, type IliskiListeDurumu } from './iliski-liste'

/** URN-383: ilişki tablosu bileşeni (UI-3..UI-5, UI-8). Gerçek sözlük; yönlendirici sahte. */
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => yonlendir, usePathname: () => '/tr/panel/urun-iliskileri' }))

function metin(dil: 'tr' | 'en' = 'tr'): Record<string, string> {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  const m: Record<string, string> = {}
  for (const k of [...LISTE_ANAHTARLARI, ...ILISKI_ANAHTARLARI]) m[k] = s[k] ?? ''
  for (const [k, v] of Object.entries(s)) if (LISTE_ONEKLERI.some((o) => k.startsWith(o))) m[k] = v
  return m
}

const ham = (kaynak: string, hedef: string, tur: IliskiTuru): IliskiSatiri => ({
  id: `${kaynak}:${hedef}:${tur}`,
  kaynakKodu: kaynak,
  kaynakAdTr: `Ad ${kaynak}`,
  kaynakAdEn: `Name ${kaynak}`,
  hedefKodu: hedef,
  hedefAdTr: `Ad ${hedef}`,
  hedefAdEn: null,
  tur,
  sira: 0,
})
const VERI = [ham('FAN-1', 'KLP-2', 'zorunlu'), ham('FAN-1', 'KMD-3', 'aksesuar'), ham('FAN-9', 'FAN-1', 'uyumsuz')]

const yazDurum = vi.fn()

function ac(ek: { durum?: IliskiListeDurumu; satirlar?: readonly IliskiSatiri[]; sorgu?: string; dil?: 'tr' | 'en'; sayimlarYok?: boolean; durumMetni?: string; kabukYaz?: (m: string) => void } = {}) {
  const dil = ek.dil ?? 'tr'
  const veri = ek.satirlar ?? VERI
  const satirlar: IliskiListeSatiri[] = adresliSatirlar(veri, dil)
  const liste = (
    <IliskiListe
      durum={ek.durum ?? 'tamam'}
      satirlar={satirlar}
      toplam={satirlar.length}
      sayfa={1}
      boyut={50}
      sorgu={ek.sorgu ?? ''}
      sayimlar={ek.sayimlarYok === true ? null : iliskiSayimlari(veri)}
      urunSecenekleri={urunSecenekleri(veri, dil)}
      dil={dil}
      metin={metin(dil)}
      durumMetni={ek.durumMetni}
    />
  )
  render(ek.kabukYaz === undefined ? liste : <DurumCubuguBaglam.Provider value={{ yaz: ek.kabukYaz }}>{liste}</DurumCubuguBaglam.Provider>)
}

afterEach(() => {
  cleanup()
  yonlendir.push.mockReset()
  yonlendir.replace.mockReset()
  yazDurum.mockReset()
})

describe('IliskiListe', () => {
  it('UI-4: sütunlar Ürün, İlişkili ürün, İlişki; satırda ad ve altında kod, tür adı sözlükten', () => {
    ac()
    const basliklar = screen.getAllByRole('columnheader').map((h) => (h.textContent ?? '').replace(/[↑↓]/g, '').trim())
    for (const ad of ['Ürün', 'İlişkili ürün', 'İlişki']) expect(basliklar).toContain(ad)
    expect(screen.getAllByText('Ad FAN-1').length).toBeGreaterThan(0)
    expect(screen.getAllByText('KLP-2').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Zorunlu aksesuar').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Uyumsuz').length).toBeGreaterThan(0)
  })

  it('EN: ürün adı EN, ilişkili ürünün EN adı yoksa TR; tür adı EN', () => {
    ac({ dil: 'en' })
    expect(screen.getAllByText('Name FAN-1').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Ad KLP-2').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Required accessory').length).toBeGreaterThan(0)
  })

  it('UI-3: arama ipucu; süzgeç bloğu başlığı "Süzgeç"; İlişki ve Ürün süzgeçleri her seçenekte adetle (tür adedi, kaynak ürün adedi)', () => {
    ac()
    expect(screen.getByPlaceholderText('Ürün kodu, ad ya da ilişki türü')).toBeTruthy()
    expect(screen.getByRole('complementary', { name: 'Süzgeç' })).toBeTruthy()
    const ilis = within(screen.getByRole('region', { name: 'İlişki' }))
    expect(ilis.getByRole('button', { name: /Zorunlu aksesuar/ }).textContent).toMatch(/1/)
    const urun = within(screen.getByRole('region', { name: 'Ürün' }))
    expect(urun.getByRole('button', { name: /Ad FAN-1/ }).textContent).toMatch(/2/)
  })

  it('ÜI-9 (ölçüm 27 Aralık): İlişki bloğu YALNIZ var olan türleri sayısıyla gösterir (yoktaki tür yok); "Hepsi" toplamı yazar; Ürün bloğunda da sayaç', () => {
    ac()
    const ilis = within(screen.getByRole('region', { name: 'İlişki' }))
    expect(ilis.getByRole('button', { name: /Hepsi/ }).textContent).toMatch(/3/)
    expect(ilis.queryByRole('button', { name: /Alternatif/ })).toBeNull()
    expect(ilis.queryByRole('button', { name: /Yedek/ })).toBeNull()
    expect(ilis.getAllByRole('button')).toHaveLength(4)
    const urun = within(screen.getByRole('region', { name: 'Ürün' }))
    expect(urun.getByRole('button', { name: /Hepsi/ }).textContent).toMatch(/3/)
  })

  it('ÜI-10: rayda Görünüm (Liste seçili, Özet tablo kapalı) ve Grupla (Yok seçili; Ürün, İlişkili ürün ve İlişki kapalı) blokları; kapalı öğe basınca hiçbir şeyi değiştirmez', () => {
    ac()
    const ray = within(screen.getByRole('complementary', { name: 'Süzgeç' }))
    const gorunum = within(ray.getByRole('region', { name: 'Görünüm' }))
    expect(gorunum.getByRole('button', { name: 'Liste' }).getAttribute('aria-pressed')).toBe('true')
    expect(gorunum.getByRole('button', { name: /Özet tablo/ }).hasAttribute('disabled')).toBe(true)
    const grupla = within(ray.getByRole('region', { name: 'Grupla' }))
    expect(grupla.getByRole('button', { name: 'Gruplama yok' }).getAttribute('aria-pressed')).toBe('true')
    expect(grupla.getByRole('button', { name: 'Ürün' }).hasAttribute('disabled')).toBe(true)
    expect(grupla.getByRole('button', { name: 'İlişkili ürün' }).hasAttribute('disabled')).toBe(true)
    expect(grupla.getByRole('button', { name: 'İlişki' }).hasAttribute('disabled')).toBe(true)
    fireEvent.click(grupla.getByRole('button', { name: 'Ürün' }))
    expect(yonlendir.replace).not.toHaveBeenCalled()
  })

  it('ÜI-11: araç satırı → tablo aralığı 16 (prototip içerik aralığı --bosluk-16; varsayılan 20 tabloyu 4 px aşağı iterdi)', () => {
    ac()
    expect((document.querySelector('[data-liste-ust-satir]') as HTMLElement).style.marginBottom).toBe('calc(-1 * var(--bosluk-4))')
  })

  it('ÜI-12: açılışta hiçbir başlıkta sıralama oku yok (prototip siraIlk vermez); adresteki sıra okunu çizer', () => {
    ac()
    expect(screen.getAllByRole('columnheader').filter((h) => /[↑↓]/.test(h.textContent ?? ''))).toHaveLength(0)
    cleanup()
    ac({ sorgu: 'lk-o=iliski%3Aazalan' })
    const tur = screen.getAllByRole('columnheader').find((h) => (h.textContent ?? '').startsWith('İlişki') && !(h.textContent ?? '').startsWith('İlişkili')) as HTMLElement
    expect(tur.textContent).toContain('↓')
    expect(screen.getAllByRole('columnheader').filter((h) => /[↑↓]/.test(h.textContent ?? ''))).toHaveLength(1)
  })

  it('ÜI-13: alt durum satırı listenin şeridinde ve SAĞ kenarda (prototip PanelShell durum: x1491 @1604); kabuğun sol özet yuvasına yazılmaz', () => {
    ac({ durumMetni: '3 ilişki · 2 ürün', kabukYaz: yazDurum })
    expect(yazDurum).not.toHaveBeenCalledWith('3 ilişki · 2 ürün')
    const serit = document.querySelector('[data-liste-durum]') as HTMLElement
    expect(serit.textContent).toBe('3 ilişki · 2 ürün')
    expect(serit.style.justifyContent).toBe('flex-end')
  })

  it('UI-3: veri yoksa süzgeç bloğu çizilmez (ne İlişki ne Ürün)', () => {
    ac({ durum: 'bos', satirlar: [], sayimlarYok: true })
    expect(screen.queryByRole('region', { name: 'İlişki' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Ürün' })).toBeNull()
  })

  it('UI-4: boş hâl, arama/süzgeçte sonuç yok, yetkisiz ve okunamadı ayrı metinlerdir', () => {
    ac({ durum: 'bos', satirlar: [], sayimlarYok: true })
    expect(screen.getByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeTruthy()
    cleanup()
    ac({ durum: 'tamam', satirlar: [], sorgu: 'lk-q=xyz' })
    expect(screen.getByText('Bu arama ya da süzgeçle ilişki bulunamadı.')).toBeTruthy()
    cleanup()
    ac({ durum: 'yetkisiz', satirlar: [], sayimlarYok: true })
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
    cleanup()
    ac({ durum: 'olculemedi', satirlar: [], sayimlarYok: true })
    expect(screen.getByText('Liste okunamadı.')).toBeTruthy()
    expect(screen.queryByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeNull()
  })

  it('UI-5: çift tık kaynak ürünün kartını İlişkiler sekmesiyle açar; tek tık yönlendirmez', () => {
    ac()
    const satir = screen.getAllByRole('row').find((r) => r.textContent?.includes('KLP-2'))
    expect(satir).toBeTruthy()
    fireEvent.click(satir as HTMLElement)
    expect(yonlendir.push).not.toHaveBeenCalled()
    fireEvent.doubleClick(satir as HTMLElement)
    expect(yonlendir.push).toHaveBeenCalledWith('/tr/panel/urunler/FAN-1?sekme=iliski')
  })

  it('UI-5: Ürün hücresi prototipteki gibi ad + altında kod; ilk hücre düğmesi (altı çizili değil) basılınca kartı İlişkiler sekmesiyle açar', () => {
    ac()
    const dugme = [...document.querySelectorAll('tbody td button')].find((d) => d.textContent === 'Ad FAN-1FAN-1') as HTMLButtonElement
    expect(dugme).toBeTruthy()
    expect(dugme.querySelectorAll('span[title]')).toHaveLength(2)
    expect(document.querySelector('[data-dt-baglanti]')).toBeNull()
    expect(getComputedStyle(dugme).textDecorationLine).not.toBe('underline')
    fireEvent.click(dugme)
    expect(yonlendir.push).toHaveBeenCalledTimes(1)
    expect(yonlendir.push).toHaveBeenCalledWith('/tr/panel/urunler/FAN-1?sekme=iliski')
  })

  it('UI-5: satır menüsü iki eylem: kaynak ürün kartında İlişkiler, ilişkili ürünün kartı (varsayılan sekme); ikisi de açık', () => {
    ac()
    fireEvent.click(screen.getAllByRole('button', { name: metin()['dt.eylemler'] ?? 'x' })[0] as HTMLElement)
    const kaynak = screen.getByRole('menuitem', { name: "Ürün kartında İlişkiler'i aç" })
    const hedef = screen.getByRole('menuitem', { name: 'İlişkili ürünün kartını aç' })
    expect(kaynak.getAttribute('aria-disabled')).not.toBe('true')
    expect(hedef.getAttribute('aria-disabled')).not.toBe('true')
    fireEvent.click(hedef)
    expect(yonlendir.push).toHaveBeenCalledWith('/tr/panel/urunler/KLP-2')
  })

  it('ÜI-16: araç çubuğunda "Sütunlar" düğmesi açıktır (ortak liste kalıbı, prototip sutun-dugme)', () => {
    ac()
    const dugme = document.querySelector('[data-lt-sutun]') as HTMLButtonElement
    expect(dugme).toBeTruthy()
    expect(dugme.textContent).toContain('Sütunlar')
  })

  it('ÜI-17: satıra tek tık sağ önizlemeyi açar (ürün adı ve kodu, ilişkili ürün, tür); "kartı aç" eylemi ayrı düğme, tek tık yönlendirmez', async () => {
    ac()
    expect(screen.queryByRole('dialog')).toBeNull()
    const satir = screen.getAllByRole('row').find((r) => r.textContent?.includes('KLP-2')) as HTMLElement
    fireEvent.click(satir)
    // Tek tık, çift tıkla ayrışsın diye kısa bir gecikmeyle (250 ms) önizlemeyi açar.
    const onizleme = within(await screen.findByRole('dialog', { name: 'Ad FAN-1' }))
    expect(onizleme.getByText('FAN-1')).toBeTruthy()
    expect(onizleme.getByText('Ad KLP-2')).toBeTruthy()
    expect(onizleme.getByText('Zorunlu aksesuar')).toBeTruthy()
    expect(yonlendir.push).not.toHaveBeenCalled()
    fireEvent.click(onizleme.getByRole('button', { name: "Ürün kartında İlişkiler'i aç" }))
    expect(yonlendir.push).toHaveBeenCalledWith('/tr/panel/urunler/FAN-1?sekme=iliski')
    fireEvent.click(onizleme.getByRole('button', { name: 'İlişkili ürünün kartını aç' }))
    expect(yonlendir.push).toHaveBeenCalledWith('/tr/panel/urunler/KLP-2')
  })

  it('ÜI-5: süzgeç rayı masaüstünde boş hâlde de çizilir (prototip: yalnız İndir bloğu; Görünüm ve Grupla yok); dolu hâlde süzgeç blokları da gelir (ray adı "Süzgeç")', () => {
    ac({ durum: 'bos', satirlar: [], sayimlarYok: true })
    const bosRay = screen.getByRole('complementary', { name: 'Süzgeç' })
    expect(within(bosRay).queryByRole('heading', { name: 'İlişki' })).toBeNull()
    expect(within(bosRay).getByRole('heading', { name: 'İndir' })).toBeTruthy()
    // Güncel prototip (28 Aralık ölçümü): boş hâlde ray yalnız İndir bloğu; Görünüm ve Grupla çizilmez.
    expect(within(bosRay).queryByRole('heading', { name: 'Görünüm' })).toBeNull()
    expect(within(bosRay).queryByRole('heading', { name: 'Grupla' })).toBeNull()
    // Dışa aktarma yuvası yok: İndir öğesi devre dışı kalır (uydurma dosya verilmez).
    expect((within(bosRay).getByText(/Excel/) as HTMLElement).closest('button')?.hasAttribute('disabled') ?? true).toBe(true)
    cleanup()
    ac()
    const doluRay = screen.getByRole('complementary', { name: 'Süzgeç' })
    expect(within(doluRay).getByRole('heading', { name: 'İlişki' })).toBeTruthy()
  })

  it('ÜI-5 (yan yana ölçüm): ızgara kuralı kalktı (boş hâlde ray tablonun yanında); araç çubuğunda Tablo/Kart anahtarı yoktur', () => {
    ac({ durum: 'bos', satirlar: [], sayimlarYok: true })
    expect(document.querySelector('[data-rail-yok]')).toBeNull()
    expect(document.querySelector('style')?.textContent ?? '').not.toContain('data-rail-yok')
    expect(screen.queryByRole('radio', { name: 'Kart' })).toBeNull()
    expect(screen.queryByText('Kart')).toBeNull()
    cleanup()
    ac()
    expect(screen.queryByText('Kart')).toBeNull()
  })

  it('ÜI-6/ÜI-7: üç sütun da sıralanır; satırda ürün ve ilişkili ürün hücresi ana ad + alt kod, tür etiketi sözlükten', () => {
    ac()
    const baslik = (ad: string): HTMLElement => screen.getAllByRole('columnheader').find((h) => (h.textContent ?? '').replace(/[↑↓]/g, '').trim() === ad) as HTMLElement
    // Açılışta sıralı sütun yok (ok çizilmez). Başlıklara basınca adres sıralaması `lk-o=<sütun>:artan` olur (sunucuda uygulanır).
    expect(baslik('Ürün').getAttribute('aria-sort')).not.toBe('ascending')
    for (const [ad, kimlik] of [['İlişkili ürün', 'iliskili'], ['İlişki', 'iliski']] as const) {
      yonlendir.replace.mockReset()
      fireEvent.click(within(baslik(ad)).getByRole('button'))
      expect(String(yonlendir.replace.mock.calls[0]?.[0])).toContain(`lk-o=${kimlik}%3Aartan`)
    }
    const hucreler = Array.from(screen.getAllByRole('row').find((r) => r.textContent?.includes('KLP-2'))?.querySelectorAll('td, [role="cell"]') ?? []).map((c) => c.textContent ?? '')
    expect(hucreler.some((m) => m.includes('Ad FAN-1'))).toBe(true)
    expect(hucreler.some((m) => m.includes('Ad KLP-2') && m.includes('KLP-2'))).toBe(true)
    expect(hucreler.some((m) => m.includes('Zorunlu aksesuar'))).toBe(true)
  })

  it('UI-8: yazma yok; ilişki ekle, sil ya da tür değiştir eylemi hiçbir yerde çizilmez', () => {
    ac()
    for (const ad of [/ekle/i, /sil/i, /Kaydet/i, /değiştir/i]) expect(screen.queryByRole('button', { name: ad })).toBeNull()
  })
})
