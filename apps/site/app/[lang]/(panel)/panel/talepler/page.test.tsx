import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TALEP_ANAHTARLARI } from '@/components/satis-talep/metin'

import { talepMetniDilden } from './metin-dilden'
import TaleplerSayfasi from './page'

/** STS-47: panel › Müşteri talepleri. Ağ yok: Supabase sahte; kapı sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const kiraci = vi.hoisted(() => vi.fn<() => Promise<string | null>>())
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: kiraci }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

type Sonuc = { data: unknown; error: unknown }

function sahteIstemci(talep: Sonuc, gunluk: Sonuc, yetki: unknown) {
  return {
    rpc: () => Promise.resolve({ data: yetki, error: null }),
    from: (tablo: string) => {
      const sonuc = tablo === 'satis_talep' ? talep : gunluk
      const zincir: Record<string, unknown> = {}
      for (const ad of ['select', 'eq', 'order']) zincir[ad] = () => zincir
      zincir.limit = () => Promise.resolve(sonuc)
      return zincir
    },
  }
}

const GIZLI_AD = 'Gizli Kişi Adı'
const GIZLI_EPOSTA = 'gizli.kisi@ornek.test'
function satir(ek: Record<string, unknown> = {}) {
  return {
    ad: GIZLI_AD, bildirim_durumu: 'beklemede', created_at: '2026-12-20T10:00:00Z', donus_kanallari: ['eposta'], durum: 'alindi', ek_not: 'Acil lazım',
    eposta: GIZLI_EPOSTA, firma: 'Örnek Mekanik', id: '11111111-2222-3333-4444-5555aabbccdd', ihtiyac: 'Depo havalandırması', il: 'Kocaeli', kaynak: 'site',
    kvkk_aydinlatma_surumu: 'v1', kvkk_onay_zamani: '2026-12-20T10:00:00Z', montaj: null, muadil: null, proje_adi: null, proje_durumu: 'var',
    red_nedeni: null, rol: 'mekanik-muteahhit', saklama_bitis: '2027-12-20T10:00:00Z', sektorler: [], siklik: null, teknik: { debi: 500, basinc: 120, ses: 'normal' },
    telefon: '+90 555 000 00 00', tenant_id: 't', tur: 'teklif', urunler: [{ sku: 'FAN-1', ad: 'Aksiyel Fan', adet: 2 }], yol: 'a', zaman: 'hemen', ...ek,
  }
}
const taze = (): Sonuc => ({ data: [{ kosum_id: 'k', kosum_zamani: new Date().toISOString(), silinen: 0, kalan: 0, parti_sayisi: 0, tenant_id: 't' }], error: null })

async function ac(talep: Sonuc, gunluk: Sonuc = taze(), lang = 'tr', yetki: unknown = true, adres: Record<string, string> = {}) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(talep, gunluk, yetki))
  const el = await TaleplerSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(adres) })
  return render(el)
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  kiraci.mockReset()
  kiraci.mockResolvedValue(KIRACI)
  localStorage.clear()
})
afterEach(() => cleanup())

describe('talepler sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(TaleplerSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ data: [], error: null }, taze(), 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('dolu: başlık, alt yazı, beş sütun, referans; "Talep ekle" dolu ana düğme: etkin, basınca yalnız "Henüz açık değil" der (hiçbir şey yazmaz)', async () => {
    await ac({ data: [satir()], error: null })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Müşteri talepleri')
    expect(screen.getByText(/Siteden ve telefon/)).toBeTruthy()
    const tablo = screen.getByRole('table')
    const basliklar = within(tablo).getAllByRole('columnheader').map((h) => h.textContent ?? '')
    // Beş veri sütunu + onay kutusu sütunu + satır menüsü (⋯) sütunu (STS-125, prototip).
    expect(basliklar).toHaveLength(7)
    ;['Talep eden', 'Kaynak', 'Ürün', 'Durum', 'Tarih'].forEach((baslik, i) => expect(basliklar[i + 1]).toContain(baslik))
    expect(within(tablo).getByText(GIZLI_AD)).toBeTruthy()
    expect(within(tablo).getByText(/AABBCCDD/)).toBeTruthy()
    const ekle = screen.getByRole('button', { name: 'Talep ekle' })
    // Kalıbın ana düğmesi (TSR-277): çerçeveli değil, dolu kiremit; etkin görünür (eski "devre dışı" kalktı), ileti basınca çıkar.
    expect((ekle as HTMLButtonElement).disabled).toBe(false)
    expect(ekle.getAttribute('aria-disabled')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(ekle)
    expect(screen.getByRole('status').textContent).toBe('Henüz açık değil')
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
    expect(screen.getByRole('table')).toBeTruthy()
  })

  it('tarih sütunu panelTarih biçimindedir (gg.aa.yyyy, her iki dilde aynı)', async () => {
    await ac({ data: [satir()], error: null })
    expect(within(screen.getByRole('table')).getByText('20.12.2026')).toBeTruthy()
    cleanup()
    await ac({ data: [satir()], error: null }, taze(), 'en')
    expect(within(screen.getByRole('table')).getByText('20.12.2026')).toBeTruthy()
  })

  it('imha uyarısı yoksa (taze günlük) uyarı satırı çizilmez', async () => {
    await ac({ data: [satir()], error: null })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it.each([
    ['hiç kayıt', { data: [], error: null }, 'Talep imhası hiç çalışmadı'],
    ['eski kayıt', { data: [{ kosum_id: 'k', kosum_zamani: '2020-01-01T00:00:00Z', silinen: 0, kalan: 0, parti_sayisi: 0, tenant_id: 't' }], error: null }, 'Son talep imhası 36 saatten eski'],
    ['okuma hatası', { data: null, error: { code: '42P01' } }, 'ölçülemedi'],
  ])('imha uyarısı tek satır: %s', async (_ad, gunluk, parca) => {
    await ac({ data: [satir()], error: null }, gunluk)
    const durum = screen.getAllByRole('status')
    expect(durum).toHaveLength(1)
    expect(durum[0]!.textContent).toContain(parca)
  })

  const BASLANGIC_KARTLARI = [
    ['talep-yeni', 'Elle talep girin', 'Telefonla, e-postayla ya da fuarda gelen talebi kaydedin.', 'Talep ekle'],
    ['site-satis', 'Site teklif formunu açın', 'Sitedeki teklif formu açıksa gelen istekler buraya kendiliğinden düşer.', 'Mağaza ayarları'],
    ['teklif-yeni', 'Yeni teklif yazın', 'Müşteriyi seçin, ürünleri ekleyin, gönderin.', 'Teklif aç'],
  ] as const
  const baslangicKarti = (kart: string) => {
    const bolum = document.querySelector(`[data-baslangic-kart="${kart}"]`)
    if (!(bolum instanceof HTMLElement)) throw new Error('kart yok: ' + kart)
    return bolum
  }

  it('hiç kayıt yok (STS-133): başlık, alt yazı ve prototipin üç başlangıç kartı; tablo yok, hata satırı yok', async () => {
    await ac({ data: [], error: null })
    const bolum = document.querySelector('[data-baslangic]')
    expect(bolum).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Henüz müşteri talebi yok' })).getByRole('heading', { level: 2 }).textContent).toBe('Henüz müşteri talebi yok')
    expect(screen.getByText('Kayıt yok. Başlamak için bir yol seçin.')).toBeTruthy()
    expect(document.querySelectorAll('[data-baslangic-kart]')).toHaveLength(3)
    for (const [kart, ad, aciklama, dugme] of BASLANGIC_KARTLARI) {
      const k = baslangicKarti(kart)
      expect(within(k).getByText(ad)).toBeTruthy()
      expect(within(k).getByText(aciklama)).toBeTruthy()
      expect(within(k).getByRole('button', { name: dugme })).toBeTruthy()
    }
    expect(screen.queryByRole('table')).toBeNull()
    // Liste kalıbı korunur (prototip boş hâli): araç satırı (arama) üstte, "0 kayıt" şeridi altta; kartlar `tabloYerine` ile bunların arasındadır.
    const arama = screen.getByRole('searchbox')
    const kartlar = document.querySelector('[data-baslangic]') as HTMLElement
    const serit = document.querySelector('[data-liste-durum]') as HTMLElement
    expect(serit.textContent).toContain('0')
    expect(arama.compareDocumentPosition(kartlar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(kartlar.compareDocumentPosition(serit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(/Yeni talep yok/)).toBeNull()
  })

  it('başlangıç kartları dürüst: "Talep ekle" kartı üst düğmeyle AYNI davranır (basınca yalnız "Henüz açık değil"), diğer ikisi devre dışıdır ve açık gibi çizilmez', async () => {
    await ac({ data: [], error: null })
    expect(screen.queryByRole('status')).toBeNull()
    const talep = within(baslangicKarti('talep-yeni')).getByRole('button', { name: 'Talep ekle' })
    expect((talep as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(talep)
    expect(within(baslangicKarti('talep-yeni')).getByRole('status').textContent).toBe('Henüz açık değil')
    for (const kart of ['site-satis', 'teklif-yeni']) {
      const k = baslangicKarti(kart)
      const dugme = within(k).getByRole('button')
      expect((dugme as HTMLButtonElement).disabled).toBe(true)
      expect(dugme.getAttribute('aria-disabled')).toBe('true')
      expect(dugme.getAttribute('title')).toBe('Henüz açık değil')
      // Prototipte kapalı düğmenin yanında ayrı yazı yoktur; neden düğmenin ipucundadır.
      expect(k.textContent).not.toContain('Henüz açık değil')
      fireEvent.click(dugme)
      expect(within(k).queryByRole('status')).toBeNull()
    }
  })

  it('başlangıç kartları prototip görünümünde: başlık 16 px/700, beyaz zemin, sola yaslı, tek sütuna inen ızgara, devre dışı düğmeler petrol çerçeveli', async () => {
    await ac({ data: [], error: null })
    expect((screen.getByRole('heading', { level: 2 }) as HTMLElement).style.fontSize).toBe('var(--size-h3)')
    expect((screen.getByRole('heading', { level: 2 }) as HTMLElement).style.fontWeight).toBe('700')
    const izgara = baslangicKarti('talep-yeni').parentElement as HTMLElement
    expect(izgara.style.gridTemplateColumns).toContain('minmax(min(100%, 260px), 1fr)')
    for (const kart of ['talep-yeni', 'site-satis', 'teklif-yeni']) {
      const k = baslangicKarti(kart)
      expect(k.style.background).toContain('var(--surface-card)')
      expect(k.style.alignItems).toBe('flex-start')
    }
    for (const kart of ['site-satis', 'teklif-yeni']) {
      const d = within(baslangicKarti(kart)).getByRole('button') as HTMLButtonElement
      expect(d.style.color).toContain('var(--primary-navy)')
      expect(d.style.border).toContain('var(--primary-navy)')
    }
  })

  it('başlangıç kartı alt yazısı prototip satır yüksekliğinde (13 px × 1,55 = 20,15 px; tarayıcıda ölçüldü 12-27, normal 15,9 idi) ve kapalı düğmenin yanında ayrı yazı yok', async () => {
    await ac({ data: [], error: null })
    const alt = within(baslangicKarti('talep-yeni')).getByText('Telefonla, e-postayla ya da fuarda gelen talebi kaydedin.') as HTMLElement
    expect(alt.style.lineHeight).toBe('1.55')
  })

  it('başlangıç kartları İngilizce de çizilir', async () => {
    await ac({ data: [], error: null }, taze(), 'en')
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('No customer requests yet')
    expect(screen.getByText('No records yet. Choose a way to start.')).toBeTruthy()
    expect(within(baslangicKarti('talep-yeni')).getByText('Enter a request')).toBeTruthy()
    expect(within(baslangicKarti('site-satis')).getByText('Open the website quote form')).toBeTruthy()
    expect(within(baslangicKarti('teklif-yeni')).getByText('Write a new quote')).toBeTruthy()
    expect(within(baslangicKarti('site-satis')).getByRole('button', { name: 'Store settings' })).toBeTruthy()
    expect(within(baslangicKarti('teklif-yeni')).getByRole('button', { name: 'New quote' })).toBeTruthy()
  })

  it('başlangıç kartları YALNIZ kayıt hiç yokken: dolu listede, süzgeç sonucu boşken, okunamadıda ve yetkisizde çizilmez', async () => {
    await ac({ data: [satir()], error: null })
    expect(document.querySelector('[data-baslangic]')).toBeNull()
    cleanup()
    await ac({ data: [satir()], error: null }, taze(), 'tr', true, { 'lk-s-durum': 'reddedildi' })
    expect(screen.getByText('Talep yok.')).toBeTruthy()
    expect(document.querySelector('[data-baslangic]')).toBeNull()
    cleanup()
    await ac({ data: null, error: { code: '42P01' } })
    expect(document.querySelector('[data-baslangic]')).toBeNull()
    cleanup()
    await ac({ data: [], error: null }, taze(), 'tr', false)
    expect(document.querySelector('[data-baslangic]')).toBeNull()
  })

  it('okunamadı: ayrı hata metni; "kayıt yok" metni ve tablo YOK', async () => {
    await ac({ data: null, error: { message: GIZLI_EPOSTA } })
    expect(screen.getByRole('alert').textContent).toContain('okunamadı')
    expect(screen.queryByText(/Yeni talep yok/)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(document.body.textContent).not.toContain(GIZLI_EPOSTA)
  })

  it('satıra basınca çekmece: başlık, 13 sabit alan satırı, ürünler, Cari bölümü; Teklife çevir ve Reddet prototip görünüşünde (etkin), basılınca "Henüz açık değil" der ve hiçbir yere yazmaz', async () => {
    await ac({ data: [satir()], error: null })
    fireEvent.click(within(screen.getByRole('table')).getByText(GIZLI_AD))
    await screen.findByText(/Talep AABBCCDD/)
    expect(screen.getByText(/Aksiyel Fan · FAN-1/)).toBeTruthy()
    expect(screen.getByText('×2')).toBeTruthy()
    expect(screen.getByText(/500 m³\/h · 120 Pa · Normal/)).toBeTruthy()
    // Prototip çekmecesi 13 sabit satır çizer (Bölüm, Tür, Kaynak, Tarih, Kişi, İletişim, Proje, Proje durumu, Kanal, Zaman, Kampanya izni, Uygulama, İhtiyaç); verisiz alan "—" der.
    const alanlar = [...(document.querySelector('[data-talep-alanlar]') as HTMLElement).children] as HTMLElement[]
    // Örnek talepte not da var: 13 sabit satır + Not (Not ve Red nedeni yalnız doluysa eklenir).
    expect(alanlar).toHaveLength(14)
    expect(alanlar.slice(0, 3).map((a) => a.querySelector('dt')?.textContent)).toEqual(['Bölüm', 'Tür', 'Kaynak'])
    expect(alanlar[12]?.querySelector('dt')?.textContent).toBe('İhtiyaç')
    expect(alanlar[0]?.querySelector('dd')?.textContent).toBe('Satış')
    expect(alanlar[10]?.querySelector('dt')?.textContent).toBe('Kampanya izni')
    expect(['Var', 'Yok']).toContain(alanlar[10]?.querySelector('dd')?.textContent)
    expect(document.querySelector('[data-talep-cari]')?.textContent).toContain('Cari')
    // İşlem düğmeleri çekmecenin alt eylem yuvasındadır (sabit çubuk), gövdede değil; etkin görünür, basılınca nedeni gövdede tek satır yazar.
    const cekmece = screen.getByRole('dialog')
    expect(document.querySelector('[data-talep-islem-not]')).toBeNull()
    for (const ad of ['Teklife çevir', 'Reddet']) {
      const dugme = within(cekmece).getByRole('button', { name: ad })
      expect((dugme as HTMLButtonElement).disabled).toBe(false)
      expect(document.querySelector('[data-panel-govde]')?.contains(dugme)).toBe(false)
      fireEvent.click(dugme)
    }
    expect(document.querySelector('[data-talep-islem-not]')?.textContent).toBe('Henüz açık değil')
    expect(screen.getByText(/Talep AABBCCDD/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Dışa aktar/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Teklifi aç/ })).toBeNull()
  })

  it('bekleyen "Geri arama" talebinde de Teklife çevir ve Reddet çizilir (prototip: islem = durum alindi ve tur destek değil)', async () => {
    await ac({ data: [satir({ tur: 'geri-arama' })], error: null })
    fireEvent.click(within(screen.getByRole('table')).getByText(GIZLI_AD))
    await screen.findByText(/Talep AABBCCDD/)
    const cekmece = screen.getByRole('dialog')
    expect(within(cekmece).getByRole('button', { name: 'Teklife çevir' })).toBeTruthy()
    expect(within(cekmece).getByRole('button', { name: 'Reddet' })).toBeTruthy()
  })

  it('çekmece prototip düzeninde: alan satırları hairline üst çizgili dl satırları (etiket sütunu 132 px), ara başlık 16 px/600, alt çubukta Vazgeç, Reddet, Teklife çevir', async () => {
    await ac({ data: [satir()], error: null })
    fireEvent.click(within(screen.getByRole('table')).getByText(GIZLI_AD))
    await screen.findByText(/Talep AABBCCDD/)
    const dl = document.querySelector('[data-talep-alanlar]') as HTMLElement
    expect(dl.tagName).toBe('DL')
    const satirlar = [...dl.children] as HTMLElement[]
    expect(satirlar.length).toBeGreaterThan(5)
    for (const k of satirlar) {
      expect(k.style.borderTop).toContain('var(--border-row)')
      expect(k.style.gridTemplateColumns).toContain('var(--kolon-mini) + var(--bosluk-12)')
      expect(k.style.fontWeight).toBe('400')
    }
    expect((screen.getByRole('heading', { level: 3, name: 'İstenen ürünler' }) as HTMLElement).style.fontSize).toBe('var(--size-h3)')
    // Prototip dPanel.eylemler: ana = Teklife çevir, ikincil = Reddet; Vazgeç'i çekmece kendisi soldan çizer. Üçü gövde kaydırma alanının DIŞINDA, sırası Vazgeç, Reddet, Teklife çevir.
    const govde = document.querySelector('[data-panel-govde]') as HTMLElement
    const cubuk = screen.getByRole('dialog').querySelector('[data-panel-eylem]') as HTMLElement
    expect(govde.contains(cubuk)).toBe(false)
    expect([...cubuk.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Vazgeç', 'Reddet', 'Teklife çevir'])
    expect(document.querySelector('[data-talep-islemler]')).toBeNull()
  })

  it('Kampanya izni satırı kayıttaki pazarlama izninden gelir (Var / Yok); okuma yalnız bu tek mantıksal alanı ister, izin zamanı/dili/sürümü istenmez', async () => {
    await ac({ data: [satir({ pazarlama_izni: true })], error: null })
    fireEvent.click(within(screen.getByRole('table')).getByText(GIZLI_AD))
    await screen.findByText(/Talep AABBCCDD/)
    const alan = [...(document.querySelector('[data-talep-alanlar]') as HTMLElement).children].find((a) => a.querySelector('dt')?.textContent === 'Kampanya izni')
    expect(alan?.querySelector('dd')?.textContent).toBe('Var')
    cleanup()
    await ac({ data: [satir({ pazarlama_izni: false })], error: null })
    fireEvent.click(within(screen.getByRole('table')).getByText(GIZLI_AD))
    await screen.findByText(/Talep AABBCCDD/)
    const yok = [...(document.querySelector('[data-talep-alanlar]') as HTMLElement).children].find((a) => a.querySelector('dt')?.textContent === 'Kampanya izni')
    expect(yok?.querySelector('dd')?.textContent).toBe('Yok')
  })

  it('verisi olmayan çekmece alanı satırını korur ve "—" yazar (satır sayısı talepten talebe oynamaz)', async () => {
    await ac({ data: [satir({ proje_durumu: null, zaman: null, ihtiyac: null, teknik: null, il: null, firma: null, donus_kanallari: [], ek_not: null })], error: null })
    fireEvent.click(within(screen.getByRole('table')).getByText(GIZLI_AD))
    await screen.findByText(/Talep AABBCCDD/)
    const alanlar = [...(document.querySelector('[data-talep-alanlar]') as HTMLElement).children] as HTMLElement[]
    expect(alanlar).toHaveLength(13)
    const bos = alanlar.filter((a) => a.querySelector('dd')?.textContent === '—')
    expect(bos.length).toBeGreaterThanOrEqual(4)
  })

  it('Talep eden adı prototipteki gibi tıklanır düğmedir; görünüş kalıp seçeneğinden gelir (sayfaya bağlı !important stil kuralı yok)', async () => {
    await ac({ data: [satir()], error: null })
    const ad = within(screen.getByRole('table')).getByRole('button', { name: new RegExp(GIZLI_AD) })
    expect(ad.closest('[data-dt-baglanti]')).toBeTruthy()
    const kural = [...document.querySelectorAll('style')].map((s) => s.textContent).join('')
    expect(kural).not.toContain('data-dt-baglanti')
    fireEvent.click(ad)
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('Kaynak ve Tür seçenekleri VERİDEN gelir (prototip): yalnız satırlarda bulunan değerler, "0" sayılı sabit liste yok', async () => {
    await ac({ data: [satir(), satir({ id: '99999999-0000-0000-0000-00000000dddd', ad: 'İkinci Kişi' })], error: null })
    const kaynak = within(raySutunu()).getByRole('heading', { name: 'Kaynak' }).parentElement as HTMLElement
    expect(within(kaynak).getAllByRole('button').map((b) => b.textContent?.trim())).toEqual(['Hepsi2', 'Site2'])
    expect(within(kaynak).queryByRole('button', { name: /WhatsApp|Fuar|Telefon|E-posta/ })).toBeNull()
  })

  it('beş sütunun hepsi sıralanır (Talep eden, Kaynak, Ürün, Durum, Tarih): başlıkta düğme; Talep eden sıralaması adı değiştirir', async () => {
    await ac({ data: [satir(), satir({ id: '99999999-0000-0000-0000-00000000dddd', ad: 'Aaa Kişi' })], error: null })
    const tablo = screen.getByRole('table')
    for (const ad of ['Talep eden', 'Kaynak', 'Ürün', 'Durum', 'Tarih']) {
      expect(within(tablo).getByRole('button', { name: new RegExp(`^${ad}`) }), ad).toBeTruthy()
    }
    fireEvent.click(within(tablo).getByRole('button', { name: /^Talep eden/ }))
    const adlar = () => within(screen.getByRole('table')).getAllByText(/Aaa Kişi|Gizli Kişi Adı/).map((e) => e.textContent)
    // Yeni sütuna ilk basış: azalan (ilkYon); ikinci basış artan.
    expect(adlar()).toEqual([GIZLI_AD, 'Aaa Kişi'])
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /^Talep eden/ }))
    expect(adlar()).toEqual(['Aaa Kişi', GIZLI_AD])
  })

  it('Talep eden bir bağlantıdır: alt satırda "no · firma"; basınca satırın çekmecesini açar (satır tıkı değil, kalıbın baglanti hücresi)', async () => {
    await ac({ data: [satir()], error: null })
    const tablo = screen.getByRole('table')
    const baglanti = tablo.querySelector('[data-dt-baglanti] button') as HTMLButtonElement
    // İki satır TEK düğmenin içindedir (altDugmede); düğme 400, kalıp ad kısmını 600 çizer, altı çizgisiz, teal (vurgu "duz", TSR-304d).
    expect(baglanti.textContent).toBe(`${GIZLI_AD}AABBCCDD · Örnek Mekanik`)
    expect(baglanti.style.textDecoration).toBe('none')
    expect(baglanti.style.fontWeight).toBe('400')
    expect(baglanti.style.color).toContain('var(--primary-navy)')
    const alt = tablo.querySelector('[data-dt-baglanti-alt]') as HTMLElement
    expect(baglanti.contains(alt)).toBe(true)
    expect(alt.textContent).toBe('AABBCCDD · Örnek Mekanik')
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(baglanti)
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.getByText(/Talep AABBCCDD/)).toBeTruthy()
  })

  it('sütun genişlikleri jetondur (TSR-304b): Talep eden --tablo-ilk, Kaynak --sutun-orta, Ürün --sutun-kisa, Durum --sutun-rozet, Tarih --sutun-orta (sabit tablo düzeni)', async () => {
    await ac({ data: [satir()], error: null })
    const tablo = screen.getByRole('table') as HTMLElement
    expect(tablo.style.tableLayout).toBe('fixed')
    const pay = (ad: string) => (within(tablo).getByRole('columnheader', { name: new RegExp(`^${ad}`) }) as HTMLElement).style.width
    expect(['Talep eden', 'Kaynak', 'Ürün', 'Durum', 'Tarih'].map(pay)).toEqual(['var(--tablo-ilk)', 'var(--sutun-orta)', 'var(--sutun-kisa)', 'var(--sutun-rozet)', 'var(--sutun-orta)'])
  })

  it('reddedilmiş talepte işlem düğmesi çizilmez; ürünsüz talepte tl.urun-yok', async () => {
    await ac({ data: [satir({ durum: 'reddedildi', red_nedeni: 'fiyat', urunler: [], yol: 'b' })], error: null }, taze(), 'tr', true, { 'lk-s-durum': 'reddedildi' })
    fireEvent.click(within(screen.getByRole('table')).getByText(GIZLI_AD))
    await screen.findByText(/Talep AABBCCDD/)
    expect(screen.queryByRole('button', { name: 'Teklife çevir' })).toBeNull()
    expect(screen.getByText(/Ürün seçilmemiş/)).toBeTruthy()
    expect(screen.getByText('Fiyat beklentisi uymuyor')).toBeTruthy()
  })

  const IKI_DURUM = () => ({ data: [satir(), satir({ id: '99999999-0000-0000-0000-00000000dddd', ad: 'İkinci Kişi', durum: 'reddedildi', red_nedeni: 'diger', urunler: [] })], error: null })
  // Durum süzgeci SOL SÜTUNDA (OPS #3933): ilk blok Durum ("Hepsi n" ilk, sonra durumlar). Başlık ve sol sütunun adı "Durum" olan sıralama düğmesiyle karışmasın diye blok başlığından bulunur.
  const raySutunu = () => screen.getByRole('complementary', { name: /Süzgeç/ })
  const durumBlogu = () => within(raySutunu()).getByRole('heading', { name: 'Görünümler' }).parentElement as HTMLElement
  const durumSec = (ad: RegExp | string) => fireEvent.click(within(durumBlogu()).getByRole('button', { name: ad }))

  it('açılışta varsayılan görünüm "Hepsi" (OPS #3933, STS-128 "Yeni" varsayılanı geri alındı): iki satır da görünür; durum sol sütunda sayılarıyla, araç satırında Durum açılırı yok', async () => {
    await ac(IKI_DURUM())
    expect(screen.getByText(GIZLI_AD)).toBeTruthy()
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
    const ogeler = within(durumBlogu()).getAllByRole('button').map((o) => o.textContent?.trim())
    expect(ogeler[0]).toBe('Hepsi2')
    expect(ogeler).toContain('Yeni1')
    expect(ogeler).toContain('Reddedildi1')
    expect(within(raySutunu()).getByRole('button', { name: /Teklif talebi/ })).toBeTruthy()
    expect(screen.queryByRole('menuitem')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Durum ▾/ })).toBeNull()
  })

  it('durum bloğu prototipin SABİT altı durumunu sırayla çizer (Hepsi + 6 = 7 satır); verisi olmayan durum "0" sayılıdır (Cevaplandı, Servise döndü); Kapandı prototipte yok: veride kapanmış talep yokken çizilmez', async () => {
    await ac(IKI_DURUM())
    const ogeler = within(durumBlogu()).getAllByRole('button').map((o) => o.textContent?.trim())
    expect(ogeler).toEqual(['Hepsi2', 'Yeni1', 'Teklif hazırlanıyor0', 'Teklif gönderildi0', 'Cevaplandı0', 'Servise döndü0', 'Reddedildi1'])
  })

  it('veride kapanmış (kapandi) talep varsa Kapandı satırı sonda eklenir ki o satırlar süzülebilsin', async () => {
    await ac({ data: [satir({ durum: 'kapandi' }), satir({ id: '99999999-0000-0000-0000-00000000dddd', ad: 'İkinci Kişi' })], error: null })
    const ogeler = within(durumBlogu()).getAllByRole('button').map((o) => o.textContent?.trim())
    expect(ogeler).toEqual(['Hepsi2', 'Yeni1', 'Teklif hazırlanıyor0', 'Teklif gönderildi0', 'Cevaplandı0', 'Servise döndü0', 'Reddedildi0', 'Kapandı1'])
  })

  it('yan süzgeçte Görünüm (Liste seçili, Özet tablo kapalı), Grupla (Gruplama yok seçili, adaylar kapalı) ve İndir (Excel kapalı) blokları prototip sırasıyla; hiçbiri dosya üretmez ya da veri yazmaz', async () => {
    const olustur = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { value: olustur, configurable: true })
    window.history.replaceState(null, '', '/tr/panel/talepler')
    // Üç kayıt, iki durum: "Durum" sütunu grup adayı olur (≥2 farklı ve tekrar eden değer), böylece aday öğeler gerçekten çizilir.
    await ac({ data: [satir(), satir({ id: '99999999-0000-0000-0000-00000000dddd', ad: 'İkinci Kişi' }), satir({ id: '99999999-0000-0000-0000-00000000eeee', ad: 'Üçüncü Kişi', durum: 'reddedildi', red_nedeni: 'diger', urunler: [] })], error: null })
    const ray = raySutunu()
    expect(within(ray).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Görünümler', 'Kaynak', 'Tür', 'Görünüm', 'Grupla', 'İndir'])
    const blok = (ad: string) => within(ray).getByRole('heading', { name: ad }).parentElement as HTMLElement
    const oge = (b: HTMLElement) => within(b).getAllByRole('button') as HTMLButtonElement[]
    const gorunum = oge(blok('Görünüm'))
    expect(gorunum.map((b) => b.textContent)).toEqual(['Liste', 'Özet tablo'])
    expect(gorunum[0]!.getAttribute('aria-pressed')).toBe('true')
    expect(gorunum[1]!.disabled).toBe(true)
    expect(gorunum[1]!.getAttribute('title')).toBe('Henüz açık değil')
    const grupla = oge(blok('Grupla'))
    expect(grupla[0]!.textContent).toBe('Gruplama yok')
    expect(grupla[0]!.getAttribute('aria-pressed')).toBe('true')
    // Tıklanabilir görünen her öğenin işlevi vardır: aday yoksa bu döngü boş geçmesin, adaylar devre dışı ve ipuçlu olmalı.
    expect(grupla.length).toBeGreaterThan(1)
    // Prototip (liste-kalip.js grupAdaylar): süzgeç sütunu Kaynak, tek değerli olsa da HER ZAMAN aday; Durum çok değerli olduğu için aday (tarayıcıda ölçüldü 12-27).
    expect(grupla.slice(1).map((g) => g.textContent)).toEqual(['Kaynak', 'Durum'])
    for (const g of grupla.slice(1)) {
      expect(g.disabled).toBe(true)
      expect(g.getAttribute('title')).toBe('Henüz açık değil')
    }
    const indir = oge(blok('İndir'))
    expect(indir.map((b) => b.textContent)).toEqual(["Listeyi Excel'e indir (.xlsx)"])
    expect(indir[0]!.disabled).toBe(true)
    expect(indir[0]!.getAttribute('title')).toBe('Henüz açık değil')
    for (const b of [...gorunum, ...grupla, ...indir]) fireEvent.click(b)
    expect(olustur).not.toHaveBeenCalled()
    expect(window.location.search).toBe('')
  })

  it('durum seçimi satırları süzer ve yalnız durum kodunu localStorage\'a yazar (kişisel veri değil)', async () => {
    await ac(IKI_DURUM())
    durumSec(/^Reddedildi/)
    await waitFor(() => expect(screen.queryByText(GIZLI_AD)).toBeNull())
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
    expect(localStorage.getItem('vh-talep-durum')).toBe('reddedildi')
  })

  it('öncelik 1: adreste durum varsa o açılır (kayıtlı tercih ve varsayılan geçilir)', async () => {
    localStorage.setItem('vh-talep-durum', 'alindi')
    await ac(IKI_DURUM(), taze(), 'tr', true, { 'lk-s-durum': 'reddedildi' })
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
    expect(screen.queryByText(GIZLI_AD)).toBeNull()
  })

  it('öncelik 2: adreste durum yoksa KAYITLI son seçim açılır', async () => {
    localStorage.setItem('vh-talep-durum', 'reddedildi')
    await ac(IKI_DURUM())
    await waitFor(() => expect(screen.queryByText(GIZLI_AD)).toBeNull())
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
  })

  it('geçersiz kayıtlı tercih yok sayılır: "Hepsi" açılır', async () => {
    localStorage.setItem('vh-talep-durum', 'olmayan-durum')
    await ac(IKI_DURUM())
    expect(screen.getByText(GIZLI_AD)).toBeTruthy()
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
  })

  it('"Hepsi"ne geçiş takılmaz: iki satır da görünür, kayıtlı tercih silinir ve görünüm başka duruma dönmez', async () => {
    localStorage.setItem('vh-talep-durum', 'reddedildi')
    await ac(IKI_DURUM())
    await waitFor(() => expect(screen.queryByText(GIZLI_AD)).toBeNull())
    durumSec(/^Hepsi/)
    expect(await screen.findByText(GIZLI_AD)).toBeTruthy()
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
    expect(localStorage.getItem('vh-talep-durum')).toBeNull()
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
  })

  it('arama büyük-küçük harf duyarsız satır süzer', async () => {
    await ac({ data: [satir(), satir({ id: '99999999-0000-0000-0000-00000000dddd', ad: 'İkinci Kişi', firma: null })], error: null })
    fireEvent.change(screen.getByRole('searchbox', { name: 'Ara' }), { target: { value: 'ikinci' } })
    // Arama kutusu 150 ms bekleyip süzer (ListToolbar).
    await waitFor(() => expect(screen.queryByText(GIZLI_AD)).toBeNull())
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
  })

  it('araç satırında Bölüm ve Tür açılırları (prototip PanelTalepler.dc.html:95): Bölüm "Satış n", Tür "Teklif talebi n" / "Geri arama n"; Tür seçince satırlar süzülür, Hepsi geri getirir', async () => {
    await ac({ data: [satir(), satir({ id: '99999999-0000-0000-0000-00000000dddd', ad: 'İkinci Kişi', tur: 'geri-arama' })], error: null })
    fireEvent.click(screen.getByRole('button', { name: /^Bölüm/ }))
    expect(screen.getAllByRole('menuitem').map((o) => o.textContent)).toEqual(['✓ Hepsi 2', 'Satış 2'])
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: /^Tür/ }))
    // Seçenekler VERİDEN gelir (prototip liste-kalip.js `suzgec`): yalnız satırlarda bulunan türler, Türkçe alfabe sırasıyla.
    expect(screen.getAllByRole('menuitem').map((o) => o.textContent)).toEqual(['✓ Hepsi', 'Geri arama 1', 'Teklif talebi 1'])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Geri arama 1' }))
    await waitFor(() => expect(screen.queryByText(GIZLI_AD)).toBeNull())
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
    // Seçili Tür düğmesinde "Tür: …" yazar ve × ile temizlenir.
    fireEvent.click(screen.getByRole('button', { name: /· Tür$/ }))
    await screen.findByText(GIZLI_AD)
  })

  it('Bölüm seçimi: tek bölüm (Satış) seçilince tüm talepler kalır; adres lk-f-bolum yazar, kişisel veri yazmaz', async () => {
    window.history.replaceState(null, '', '/tr/panel/talepler')
    await ac({ data: [satir()], error: null })
    fireEvent.click(screen.getByRole('button', { name: /^Bölüm/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Satış 1' }))
    expect(await screen.findByText(GIZLI_AD)).toBeTruthy()
    expect(window.location.search).toContain('bolum=satis')
    expect(window.location.search).not.toContain('gizli')
  })

  it('satır menüsü: her satırda "⋯" ve "Talebi aç"; seçince çekmece (hızlı bakış) açılır', async () => {
    await ac({ data: [satir()], error: null })
    fireEvent.click(screen.getByRole('button', { name: 'Eylemler' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Talebi aç' }))
    await screen.findByText(/Talep AABBCCDD/)
  })

  it('satır onay kutusu: her satırda ve başlıkta onay kutusu çizilir (prototip); seçim yalnız ekran içidir: dışa aktarma ya da toplu işlem sunulmaz', async () => {
    await ac({ data: [satir(), satir({ id: '99999999-0000-0000-0000-00000000dddd', ad: 'İkinci Kişi' })], error: null })
    const kutular = screen.getAllByRole('checkbox')
    expect(kutular.length).toBeGreaterThanOrEqual(3)
    fireEvent.click(kutular[1]!)
    expect(screen.queryByRole('button', { name: /CSV|Dışa aktar/i })).toBeNull()
    // Rayda yalnız devre dışı Excel öğesi vardır; seçili satırlarla yapılabilecek bir işlem sunulmaz.
    expect((screen.getByRole('button', { name: /Excel/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('KVKK: arama adrese yazılmaz; CSV/Excel indirme metni yok', async () => {
    window.history.replaceState(null, '', '/tr/panel/talepler')
    await ac({ data: [satir(), satir({ id: '99999999-0000-0000-0000-00000000dddd', ad: 'İkinci Kişi', firma: null })], error: null })
    const once = window.location.search
    fireEvent.change(screen.getByRole('searchbox', { name: 'Ara' }), { target: { value: 'ikinci' } })
    await waitFor(() => expect(screen.queryByText(GIZLI_AD)).toBeNull())
    // Arama adrese yazılmaz; varsayılan "Hepsi" iken adrese hiçbir şey yazılmaz.
    expect(once).toBe('')
    expect(window.location.search).toBe('')
    expect(window.location.search).not.toContain('ikinci')
    expect(screen.queryByText(/CSV indir/i)).toBeNull()
    expect(screen.queryByText(/Excel indir/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /CSV/i })).toBeNull()
    expect((screen.getByRole('button', { name: /Excel/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('kişisel veri console\'a yazılmaz (dolu, çekmece, hata)', async () => {
    const izler = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined))
    await ac({ data: [satir()], error: null })
    fireEvent.click(within(screen.getByRole('table')).getByText(GIZLI_AD))
    await screen.findByText(/Talep AABBCCDD/)
    cleanup()
    await ac({ data: null, error: { message: GIZLI_EPOSTA } })
    for (const iz of izler) {
      for (const cagri of iz.mock.calls) expect(JSON.stringify(cagri)).not.toMatch(/Gizli|gizli\.kisi/)
      iz.mockRestore()
    }
  })

  it('kiracı belirtecinde yok (null): dolu veri olsa bile sorgu atılmaz, yetki metni; liste, "kayıt yok" ve imha uyarısı çizilmez', async () => {
    kiraci.mockResolvedValue(null)
    const istemci = sahteIstemci({ data: [satir()], error: null }, taze(), true)
    const from = vi.fn(istemci.from)
    istemciFabrikasi.mockResolvedValue({ ...istemci, from })
    render(await TaleplerSayfasi({ params: Promise.resolve({ lang: 'tr' }) }))
    expect(from).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText(/Yeni talep yok/)).toBeNull()
    expect(screen.queryByText(GIZLI_AD)).toBeNull()
  })

  it('yetki yok (RLS 0 satır + RPC false): ayrı yetki metni; "kayıt yok" ve "hiç koşmadı" DENMEZ', async () => {
    await ac({ data: [], error: null }, { data: [], error: null }, 'tr', false)
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
    expect(screen.queryByText(/Yeni talep yok/)).toBeNull()
    expect(screen.queryByText(/hiç çalışmadı/)).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('yetki sorusu hata verirse: okunamadı (yetki yok ya da kayıt yok değil)', async () => {
    await ac({ data: [], error: null }, taze(), 'tr', 'beklenmeyen')
    expect(screen.getByRole('alert').textContent).toContain('okunamadı')
    expect(screen.queryByText(/yetkiniz yok/)).toBeNull()
  })

  it('imha: son koşum kalan > 0 bıraktıysa "silemedi" uyarısı', async () => {
    const gunluk = { data: [{ kosum_id: 'k', kosum_zamani: new Date().toISOString(), silinen: 2, kalan: 3, parti_sayisi: 1, tenant_id: 't' }], error: null }
    await ac({ data: [satir()], error: null }, gunluk)
    expect(screen.getByRole('status').textContent).toContain('bir kısmını silemedi')
  })

  it('201 satır gelirse 200 gösterilir ve "En yeni 200 talep" uyarısı çıkar; 200 satırda uyarı yok', async () => {
    const cok = (n: number) => Array.from({ length: n }, (_, i) => satir({ id: `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`, ad: `Kişi ${i}` }))
    await ac({ data: cok(201), error: null })
    expect(screen.getByRole('status').textContent).toContain('En yeni 200 talep gösteriliyor')
    expect(screen.getByText(/200 kayıt/)).toBeTruthy()
    cleanup()
    await ac({ data: cok(200), error: null })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('boş metin durumdan seçilir (OPS kararı; prototip her hâlde "Yeni" der, bu kusur): başka durum süzülürken "Talep yok.", temizleme düğmesi çizilmez', async () => {
    await ac({ data: [satir()], error: null }, taze(), 'tr', true, { 'lk-s-durum': 'reddedildi' })
    expect(screen.getByText('Talep yok.')).toBeTruthy()
    expect(screen.queryByText(/Yeni talep yok/)).toBeNull()
    expect(screen.queryByText('Süzgece uyan kayıt yok.')).toBeNull()
    // Prototip boş hâlde "Süzgeci temizle" düğmesi çizmez (bosTemizle=false).
    expect(screen.queryByRole('button', { name: 'Süzgeci temizle' })).toBeNull()
  })

  it('durum süzgeci kayıt bırakmayınca rayda Kaynak ve Tür blokları ÇİZİLMEZ (sayılar durumu izler, yalnız Durum sabit), İndir kalır; kayıt varken Kaynak görünür', async () => {
    await ac({ data: [satir()], error: null }, taze(), 'tr', true, { 'lk-s-durum': 'reddedildi' })
    const ray = screen.getByRole('complementary')
    expect(within(ray).queryByText('Kaynak')).toBeNull()
    expect(within(ray).queryByText('Tür')).toBeNull()
    expect(within(ray).getByText('İndir')).toBeTruthy()
    // Sonuç boşken Görünüm ve Grupla blokları da çizilmez (prototip: ray yalnız süzgeç blokları + İndir).
    expect(within(ray).queryByText('Görünüm')).toBeNull()
    expect(within(ray).queryByText('Grupla')).toBeNull()
    cleanup()
    await ac({ data: [satir()], error: null })
    expect(within(screen.getByRole('complementary')).getByText('Kaynak')).toBeTruthy()
    expect(within(screen.getByRole('complementary')).getByText('Görünüm')).toBeTruthy()
  })

  it('"Yeni" durumu süzülürken boş hâl "Yeni talep yok. Siteden gelen talepler burada çıkar…" der', async () => {
    await ac({ data: [satir({ durum: 'reddedildi' })], error: null }, taze(), 'tr', true, { 'lk-s-durum': 'alindi' })
    expect(screen.getByText(/Yeni talep yok\. Siteden gelen talepler burada çıkar/)).toBeTruthy()
    expect(screen.queryByText('Talep yok.')).toBeNull()
  })

  it('durum süzgeciyle birlikte başka süzgeç (Tür) boş sonuç verirse "Süzgece uyan kayıt yok." yazar', async () => {
    await ac({ data: [satir()], error: null }, taze(), 'tr', true, { 'lk-s-durum': 'alindi', 'lk-s-tur': 'destek' })
    expect(screen.getByText('Süzgece uyan kayıt yok.')).toBeTruthy()
    expect(screen.queryByText(/Yeni talep yok/)).toBeNull()
    expect(screen.queryByText('Talep yok.')).toBeNull()
  })

  it('bilinmeyen kod ham değer olarak görünür (boş çizilmez; prototip adı da kod sayılır)', async () => {
    await ac({ data: [satir({ kaynak: 'toString' })], error: null })
    expect(within(screen.getByRole('table')).getByText('toString')).toBeTruthy()
  })

  it('İngilizce: EN sözlükten çizer', async () => {
    await ac({ data: [satir()], error: null }, taze(), 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Customer requests')
  })
})

describe('talepler metni', () => {
  it('her anahtar iki dilde dolu; tam sözlük istemciye gitmez', () => {
    for (const dil of ['tr', 'en'] as const) {
      const metin = talepMetniDilden(dil)
      for (const anahtar of TALEP_ANAHTARLARI) expect(metin[anahtar]?.trim(), `${dil} ${anahtar}`).toBeTruthy()
      expect(Object.keys(metin).length).toBeLessThan(400)
      expect(metin['dt.sutunlar']).toBeTruthy()
    }
  })
})

describe('kaynak taraması', () => {
  const kok = path.dirname(fileURLToPath(import.meta.url))
  const site = path.join(kok, '../../../../..')
  const dosyalar = [
    path.join(kok, 'page.tsx'),
    path.join(kok, 'metin-dilden.ts'),
    path.join(site, 'components/satis-talep/talepler-liste.tsx'),
    path.join(site, 'lib/satis-talep/okuma.ts'),
    path.join(site, 'lib/satis-talep/liste.ts'),
  ]
  const kaynak = dosyalar.map((d) => readFileSync(d, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1'))
  it('service_role, console ve dışa aktarma yok; sayfa ilk satırda kapıyı çağırır', () => {
    for (const k of kaynak) {
      expect(k).not.toMatch(/service_role|SERVICE_ROLE/)
      expect(k).not.toMatch(/console\./)
    }
    expect(kaynak.join('\n')).not.toMatch(/\.csv|Blob\(|createObjectURL/i)
    expect(kaynak[0]).toMatch(/export default async function TaleplerSayfasi\([^)]*\)[^{]*\{\s*await panelKapisi\(\)/)
  })

  it('durum tercihi anahtarı kiracı kimliği içermez ve liste yorumu bunu yanlış söylemez (yalnız durum kodu, anahtar vh-talep-durum)', () => {
    const ham = readFileSync(path.join(site, 'components/satis-talep/talepler-liste.tsx'), 'utf8')
    expect(ham).toMatch(/anahtar: 'vh-talep-durum'/)
    expect(ham).not.toMatch(/kiracıya özgü anahtarla/)
    expect(ham).toMatch(/kiracı kimliği İÇERMEZ/)
  })
})
