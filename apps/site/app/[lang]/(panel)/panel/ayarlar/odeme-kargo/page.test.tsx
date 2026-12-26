import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { alanMetni, coz, SAHTE_ALICI, SAHTE_IBAN, type SahteSecenek, sahteIstemci, suspenseBul } from '../_magaza/sayfa-test-yardimcisi'
import OdemeKargoSayfasi from './page'

/** TSR-263: panel › Mağaza › Ödeme ve kargo (salt okunur). Ağ yok: Supabase, kapı ve yönlendirme sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ refresh: vi.fn() }),
}))

async function ac(o: SahteSecenek, lang = 'tr') {
  const { istemci, from, rpc } = sahteIstemci(o)
  istemciFabrikasi.mockResolvedValue(istemci)
  const el = await OdemeKargoSayfasi({ params: Promise.resolve({ lang }) })
  render(await coz(el))
  return { from, rpc }
}

const magaza = (deger: Record<string, unknown>) => ({ sonuc: { data: [{ alan: 'magaza', deger }] } })

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(() => cleanup())

describe('ödeme ve kargo sayfası: iskelet', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz (INV-YENI-SITE-PANEL-KAPI-1)', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(OdemeKargoSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ sonuc: { data: [] } }, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde, iskelet başlığı "Yükleniyor"; henüz sorgu yok', async () => {
    const { istemci, from } = sahteIstemci({ sonuc: { data: [] } })
    istemciFabrikasi.mockResolvedValue(istemci)
    const el = await OdemeKargoSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    const sinir = suspenseBul(el)
    expect(sinir).not.toBeNull()
    render(<>{sinir?.props.fallback}</>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yükleniyor')
    expect(from).not.toHaveBeenCalled()
  })
})

describe('ödeme ve kargo sayfası: kayıt yok', () => {
  it('boş kayıt: hata değil; başlık, alt satır ve her alan "Tanımlı değil" (varsayılan gerçek değer gibi gösterilmez)', async () => {
    const { from } = await ac({ sonuc: { data: [] } })
    expect(from).toHaveBeenCalledWith('firma_ayar')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ödeme ve kargo')
    expect(document.body.textContent).toContain('Sitede satış: ödeme yolları, kargo ve teslimat.')
    expect(document.querySelector('[data-sayfa="ayar-odeme-kargo"]')).not.toBeNull()
    expect(document.querySelector('[data-durum="olculemedi"], [data-durum="yetkisiz"]')).toBeNull()
    for (const alan of ['satis_kipi', 'fiyat_gosterimi', 'stok_bilgisi', 'montaj', 'kart_acik', 'taksit_azami', 'havale_acik', 'iban', 'alici_adi', 'kargo_modeli', 'kargo_ucreti', 'ucretsiz_kargo_siniri', 'kargo_kg_basi', 'kargo_taban', 'teslim_suresi_yazisi', 'kargo_agirlik_siniri', 'teslimat_kargo', 'teslimat_magaza', 'teslimat_nakliye']) {
      expect(alanMetni(alan), alan).toBe('Tanımlı değil')
    }
    // Teklif notu çıkmaz: istek kaydı yok, bölümler görünür.
    expect(document.querySelector('[data-teklif-not]')).toBeNull()
    for (const kimlik of ['satis', 'odeme', 'kargo', 'teslimat']) expect(document.getElementById(kimlik), kimlik).not.toBeNull()
  })

  it('TSR-288: okuma ekranında Kaydet, Vazgeç, durum ve kayıt çubuğu çizilmez (prototip boştayken de çizmez); içerik 880 sınırlı', async () => {
    await ac({ sonuc: { data: [] } })
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Değişiklikleri geri al' })).toBeNull()
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    // Prototipte Mağaza sekmelerinde kırıntı ve geri oku yok (yalnız Firma bilgileri kırıntılı).
    expect(screen.queryByRole('link', { name: /^Geri/ })).toBeNull()
    expect(screen.queryByText('Ana sayfa /')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
    expect((document.querySelector('[data-magaza-ekrani]') as HTMLElement).style.maxWidth).toBe('var(--ayar-sayfa, none)')
  })
})

describe('ödeme ve kargo sayfası: dolu kayıt', () => {
  const dolu = {
    satis_kipi: 'ikisi',
    fiyat_gosterimi: 'kdv_haric',
    stok_bilgisi: 'sor',
    montaj: 'var',
    kart_acik: true,
    taksit_azami: 6,
    havale_acik: true,
    iban: SAHTE_IBAN,
    alici_adi: SAHTE_ALICI,
    kargo_modeli: 'esik',
    kargo_ucreti: 90,
    ucretsiz_kargo_siniri: 5000.5,
    teslim_suresi_yazisi: '2-4 iş günü',
    kargo_agirlik_siniri: 30,
    teslimat_kargo: true,
    teslimat_magaza: false,
    teslimat_nakliye: true,
  }

  it('değerler çizilir; IBAN ve alıcı adı salt okunur düz metindir (input, textarea, select yok)', async () => {
    await ac(magaza(dolu))
    expect(alanMetni('satis_kipi')).toBe('Teklif ve satış')
    expect(alanMetni('fiyat_gosterimi')).toBe('KDV hariç')
    expect(alanMetni('stok_bilgisi')).toBe('Stok için sorun')
    expect(alanMetni('montaj')).toBe('Veriyoruz')
    expect(alanMetni('kart_acik')).toBe('Açık')
    expect(alanMetni('taksit_azami')).toBe('6')
    expect(alanMetni('havale_acik')).toBe('Açık')
    expect(alanMetni('iban')).toBe(SAHTE_IBAN)
    expect(alanMetni('alici_adi')).toBe(SAHTE_ALICI)
    expect(alanMetni('kargo_modeli')).toBe('Tutarın üstü ücretsiz')
    expect(alanMetni('kargo_ucreti')).toMatch(/90,00/)
    expect(alanMetni('ucretsiz_kargo_siniri')).toMatch(/5\.000,50/)
    expect(alanMetni('teslim_suresi_yazisi')).toBe('2-4 iş günü')
    expect(alanMetni('kargo_agirlik_siniri')).toBe('30 kg')
    expect(alanMetni('teslimat_kargo')).toBe('Açık')
    expect(alanMetni('teslimat_magaza')).toBe('Kapalı')
    expect(alanMetni('teslimat_nakliye')).toBe('Açık')
    expect(document.querySelectorAll('input, textarea, select')).toHaveLength(0)
    // Kapıda ödeme sabit not (seçenek yok).
    expect(document.querySelector('[data-kapida]')?.textContent).toBe('Kapıda ödeme sunulmaz: ürünler ağır ve yüksek tutarlı.')
    // Ağırlık sınırı üstü ürün sayımı (MM-6) bu ekranda çizilmez.
    expect(document.body.textContent).not.toMatch(/ürün bu sınırın üstünde/)
  })

  it('kayıtlı olmayan komşu alan "Tanımlı değil" kalır (kayıtlı alanlarla karışmaz)', async () => {
    await ac(magaza({ ...dolu, teslim_suresi_yazisi: undefined }))
    expect(alanMetni('teslim_suresi_yazisi')).toBe('Tanımlı değil')
    expect(alanMetni('kargo_kg_basi')).toBeNull()
  })

  it('İngilizce metinle çizilir', async () => {
    await ac(magaza(dolu), 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Payment and shipping')
    expect(alanMetni('satis_kipi')).toBe('Quotes and sales')
    expect(alanMetni('kargo_agirlik_siniri')).toBe('30 kg')
    expect(alanMetni('teslimat_magaza')).toBe('Off')
    expect(alanMetni('ucretsiz_kargo_siniri')).toMatch(/5,000\.50/)
  })

  it('kargo modeli ağırlık: kilogram ve taban görünür, sabit ücret görünmez', async () => {
    await ac(magaza({ ...dolu, kargo_modeli: 'agirlik', kargo_kg_basi: 12, kargo_taban: 40 }))
    expect(alanMetni('kargo_kg_basi')).toMatch(/12,00/)
    expect(alanMetni('kargo_taban')).toMatch(/40,00/)
    expect(alanMetni('kargo_ucreti')).toBeNull()
    expect(alanMetni('ucretsiz_kargo_siniri')).toBeNull()
  })

  it('kargo modeli sabit: yalnız ücret; eşik modeli: ücret ve ücretsiz sınır', async () => {
    await ac(magaza({ ...dolu, kargo_modeli: 'sabit' }))
    expect(alanMetni('kargo_ucreti')).toMatch(/90,00/)
    expect(alanMetni('ucretsiz_kargo_siniri')).toBeNull()
    expect(alanMetni('kargo_kg_basi')).toBeNull()
  })

  it('kart kapalı: taksit satırı yok; havale kapalı: IBAN ve alıcı yok (kapalı da bir kayıttır)', async () => {
    await ac(magaza({ ...dolu, kart_acik: false, havale_acik: false }))
    expect(alanMetni('kart_acik')).toBe('Kapalı')
    expect(alanMetni('havale_acik')).toBe('Kapalı')
    expect(alanMetni('taksit_azami')).toBeNull()
    expect(alanMetni('iban')).toBeNull()
    expect(alanMetni('alici_adi')).toBeNull()
  })
})

describe('ödeme ve kargo sayfası: istek teklif (MA-10)', () => {
  it('istek "teklif" ise Ödeme, Kargo, Teslimat gizli ve teklif notu görünür', async () => {
    await ac(magaza({ satis_kipi: 'teklif', kart_acik: true }))
    expect(alanMetni('satis_kipi')).toBe('Yalnız teklif')
    expect(document.querySelector('[data-teklif-not]')?.textContent).toContain('Site şu an yalnız teklif alıyor.')
    for (const kimlik of ['odeme', 'kargo', 'teslimat']) expect(document.getElementById(kimlik), kimlik).toBeNull()
    expect(alanMetni('kart_acik')).toBeNull()
    expect(document.getElementById('satis')).not.toBeNull()
  })
})

describe('ödeme ve kargo sayfası: satış durumu yalnız RPC\'den (MM-9)', () => {
  it('istek "ikisi" iken RPC kapalıysa ekran satışı "açık" demez', async () => {
    const { rpc } = await ac({ ...magaza({ satis_kipi: 'ikisi' }), rpc: { data: { acik: false, damga: null } } })
    expect(rpc).toHaveBeenCalledWith('satis_kipi_oku')
    expect(alanMetni('satis_kipi')).toBe('Teklif ve satış')
    expect(alanMetni('satis_acik')).toBe('Kapalı')
    expect(document.querySelector('[data-alan="satis_acik"]')?.textContent).not.toMatch(/Açık/)
  })

  it('istek "satis" iken de RPC kapalıysa kapalı', async () => {
    await ac({ ...magaza({ satis_kipi: 'satis' }), rpc: { data: { acik: false, damga: null } } })
    expect(alanMetni('satis_acik')).toBe('Kapalı')
  })

  it('yalnız RPC acik=true iken "Açık" der; istek "teklif" olsa da gerçek durum RPC\'dir', async () => {
    await ac({ ...magaza({ satis_kipi: 'teklif' }), rpc: { data: { acik: true, damga: 'd' } } })
    expect(alanMetni('satis_kipi')).toBe('Yalnız teklif')
    expect(alanMetni('satis_acik')).toBe('Açık')
  })

  it('istek ve gerçek durum ayrı etiketlerle çizilir; "istek" etiketi satış biçimini adlandırır', async () => {
    await ac(magaza({ satis_kipi: 'ikisi' }))
    expect(screen.getByText('Satış biçimi (istek)')).toBeTruthy()
    expect(screen.getByText('Satış şu an')).toBeTruthy()
    expect(document.body.textContent).toContain('satışı yalnız satış kapısı açar')
  })

  it('RPC hatası: yalnız o satır "okunamadı" der (kapalı da açık da denmez), sayfa kırılmaz, kalan alanlar çizilir', async () => {
    await ac({ ...magaza({ satis_kipi: 'ikisi', kart_acik: true }), rpc: { error: { code: '57014' } } })
    const kutu = document.querySelector('[data-alan="satis_acik"] [data-durum="olculemedi"]')
    expect(kutu?.getAttribute('role')).toBe('alert')
    expect(kutu?.textContent).toContain('okuma başarısız')
    expect(alanMetni('satis_acik')).not.toMatch(/^(Açık|Kapalı)$/)
    expect(alanMetni('kart_acik')).toBe('Açık')
    expect(document.querySelector('main[data-durum="olculemedi"]')).toBeNull()
  })

  it('RPC fırlatırsa da sayfa kırılmaz', async () => {
    await ac({ ...magaza({ satis_kipi: 'ikisi' }), rpc: { firlat: true } })
    expect(document.querySelector('[data-alan="satis_acik"] [data-durum="olculemedi"]')).not.toBeNull()
    expect(alanMetni('satis_kipi')).toBe('Teklif ve satış')
  })
})

describe('ödeme ve kargo sayfası: okunamadı ve yetkisiz ayrı durumlar', () => {
  it('okunamadı: hata kartı, "tanımlı değil demek değil", Yeniden dene; alanlar çizilmez', async () => {
    await ac({ sonuc: { error: { code: '57014' } } })
    expect(screen.getByRole('alert').textContent).toContain('Tanımlı değil demek değil')
    expect(screen.getByRole('button', { name: 'Yeniden dene' })).toBeTruthy()
    expect(document.querySelector('[data-magaza-ekrani]')).toBeNull()
    expect(document.body.textContent).not.toContain('Tanımlı değil.')
  })

  it('ağ kopması da okunamadı', async () => {
    await ac({ sonuc: { firlat: true } })
    expect(document.querySelector('[data-durum="olculemedi"]')).not.toBeNull()
  })

  it('yetkisiz (42501): yetki metni, yeniden deneme yok, RPC çağrılmaz', async () => {
    const { rpc } = await ac({ sonuc: { error: { code: '42501' } } })
    expect(screen.getByRole('alert').textContent).toBe('Mağaza ayarlarını görme yetkiniz yok.')
    expect(screen.queryByRole('button', { name: 'Yeniden dene' })).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('belirteçte kiracı yoksa sorgu atılmaz, yetkisiz', async () => {
    const { from } = await ac({ sonuc: { data: [] }, kiraci: null })
    expect(from).not.toHaveBeenCalled()
    expect(document.querySelector('[data-durum="yetkisiz"]')).not.toBeNull()
  })
})
