import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { hesapMetniDilden } from '@/components/hesap/dilden-metin'
import { agYaniti, basari, dbHatasi, sahteVeritabani } from '@/lib/hesap/test-destek'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import HesapRotasi, { dynamic, generateMetadata } from './page'

/**
 * Hesabım rotası (STS-27): `/[lang]/hesap`. Sayfa sunucuda oturumu çerezden okur, iki servisi çağırır, sonucu gövdeye verir.
 * Rota grubu (vitrin): müşteri sayfasıdır (panel kapısı rol ister, `user` rolü panelsizdir). Oturum yoksa 404 DEĞİL, giriş
 * yönlendirmeli mesaj çizilir. Sayfa her istekte çizilir (oturumlu, kişisel veri: statik önbelleğe girmez, noindex).
 * Servisler sahte istemciyle gerçek çalışır; beklenen DAVRANIŞ elle yazılmıştır.
 */

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
  useRouter: () => ({ refresh: vi.fn() }),
}))
// ALT-292: oturum yokken sayfa geçici-yenileme işaretini okur (`headers()`); bu testte işaret yok, giriş yönlendirmesi eskisi gibi.
const { gelenBasliklar } = vi.hoisted(() => ({ gelenBasliklar: { deger: new Headers() } }))
vi.mock('next/headers', () => ({ headers: async () => gelenBasliklar.deger }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: vi.fn() }))
// Ölçüm ortamı kapısı (ALT-392) istek bağlamı (`headers()`) ister; bu testte kapalıdır, kendi sınaması `lib/hesap-olcum/ortam.test.ts`'tedir.
vi.mock('@/lib/hesap-olcum/ortam', () => ({ olcumIstemcisi: async () => null, olcumAcikMi: async () => false, olcumGarantiBosDurumu: async () => null, olcumGarantileri: async () => [] }))

// Yük altında axe'li testler 5 sn'yi aşabilir: sahte flaky olmasın.
vi.setConfig({ testTimeout: 30_000 })

const istemciFabrikasi = vi.mocked(supabaseSunucuIstemcisi)
const T = (anahtar: string, dil: 'tr' | 'en' = 'tr'): string => hesapMetniDilden(dil)[anahtar] ?? `⟦${anahtar}⟧`

const ADRES_SATIRI = {
  id: 'a-1',
  label: 'Ev',
  full_name: 'Ayşe Kaya',
  phone: null,
  address_line: 'Gül Sk. 1',
  city: 'İstanbul',
  district: 'Kadıköy',
  postal_code: null,
  country: 'TR',
  is_default_shipping: true,
  is_default_billing: false,
}
const PROFIL_SATIRI = {
  id: 'p-1',
  profile_type: 'individual',
  first_name: 'Ayşe',
  last_name: 'Kaya',
  company_name: null,
  tax_number: '11111111111',
  tax_office: null,
  city: 'İstanbul',
  district: 'Kadıköy',
  address_line: 'Gül Sk. 1',
  country: 'TR',
  is_default: true,
}

/**
 * Tabloya göre yanıt: servisler aynı anda çalıştığından çağrı sırasına değil tabloya bakılır. Profil adı (`user_profiles`, tek satır) ve iade
 * kayıtları (`venthub_returns`) verilmezse "ad yok" ve "iade yok" (hata değil).
 */
const tabloYaniti =
  (adresler: unknown, profiller: unknown, ek: { profilAdi?: string | null; iadeler?: unknown; siparisler?: unknown; kalemler?: unknown; talepler?: unknown; izinler?: unknown } = {}) =>
  (kayit: { tablo: string }) => {
    if (kayit.tablo === 'user_addresses') return basari(adresler)
    // `rpc('hesap_taleplerim')` kaydı tablo adıyla düşer (test-destek): kimlik oturumdan, satırlar yalnız çağıranın.
    if (kayit.tablo === 'hesap_taleplerim') return basari(ek.talepler ?? [])
    // `rpc('riza_durumum')` (ALT-399): yalnız Bilgilerim sekmesinde çağrılır; satırlar yalnız çağıranın (kimlik oturumdan).
    if (kayit.tablo === 'riza_durumum') return basari(ek.izinler ?? [])
    if (kayit.tablo === 'user_profiles') return basari({ full_name: ek.profilAdi ?? null })
    if (kayit.tablo === 'venthub_returns') return basari(ek.iadeler ?? [])
    if (kayit.tablo === 'venthub_orders') return { ...basari(ek.siparisler ?? []), count: Array.isArray(ek.siparisler) ? ek.siparisler.length : 0 }
    if (kayit.tablo === 'venthub_order_items') return basari(ek.kalemler ?? [])
    return basari(profiller)
  }

async function ciz(lang: string, sekme?: string | string[], cikis?: string) {
  const sorgu: { sekme?: string | string[]; cikis?: string } = {}
  if (sekme !== undefined) sorgu.sekme = sekme
  if (cikis !== undefined) sorgu.cikis = cikis
  const sayfa = await HesapRotasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })
  return render(sayfa)
}

beforeEach(() => {
  istemciFabrikasi.mockReset()
})
afterEach(cleanup)

/** Panel kapısının (`panelKarari`) okuduğu iki kimlik yöntemini sahte istemciye ekler; rol yalnız doğrulanmış belirteç talebinden gelir. */
function rolVer(db: ReturnType<typeof sahteVeritabani>, rol: string | null, claimsHatasi = false): void {
  Object.assign(db.ham.auth, {
    getClaims: async () =>
      claimsHatasi ? { data: null, error: { message: 'claims' } } : { data: { claims: { sub: 'u-1', app_metadata: rol === null ? {} : { user_role: rol } } }, error: null },
  })
}

describe('hesap rotası · yönetim paneli satırı (STS-142)', () => {
  it.each([['admin'], ['super_admin']])('panel yetkisi (%s): Bilgilerim\'in altında /tr/panel bağlantısı', async (rol) => {
    const db = sahteVeritabani({ yanit: tabloYaniti([], []) })
    rolVer(db, rol)
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('tr')
    const baglanti = screen.getByRole('link', { name: T('hs.yonetim-paneli') })
    expect(baglanti.getAttribute('href')).toBe('/tr/panel')
    expect(baglanti.hasAttribute('target')).toBe(false)
  })

  it.each([['user'], ['viewer'], ['sales'], [null]])('müşteri/yetkisiz rol (%s): satır ve /panel adresi DOM\'da yok', async (rol) => {
    const db = sahteVeritabani({ yanit: tabloYaniti([], []) })
    rolVer(db, rol)
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const { container } = await ciz('tr')
    expect(screen.queryByText(T('hs.yonetim-paneli'))).toBeNull()
    expect(container.innerHTML).not.toContain('/tr/panel')
  })

  it('kapı hata verirse (belirteç talebi okunamadı) satır yok, sayfa yine çizilir', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([], []) })
    rolVer(db, 'admin', true)
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('tr')
    expect(screen.queryByText(T('hs.yonetim-paneli'))).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, ayse')
  })

  it('kimlik yöntemi olmayan istemci (getClaims yok) satırı göstermez; kimlik yoksa kapı hiç sorulmaz', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
    await ciz('tr')
    expect(screen.queryByText(T('hs.yonetim-paneli'))).toBeNull()
  })

  it('EN: /en/panel ve "Admin panel"', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([], []) })
    rolVer(db, 'admin')
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('en')
    expect(screen.getByRole('link', { name: 'Admin panel' }).getAttribute('href')).toBe('/en/panel')
  })
})

describe('hesap rotası · başarı', () => {
  it('sekme yok: Genel bakış; kimlik oturum e-postasından, adres sayısı sunucuda okunan listeden', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([ADRES_SATIRI], [PROFIL_SATIRI]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, ayse')
    expect(document.querySelector('[data-hesap-kimlik]')?.textContent).toContain('ayse@example.com')
    expect(screen.getByRole('navigation', { name: T('hs.menu') }).querySelector('[aria-current="page"]')?.getAttribute('href')).toBe('?sekme=genel')
    expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=adresler"]')?.textContent).toContain('1')
  })

  it.each([
    ['bilinmeyen değer', 'bayi'],
    ['prototip anahtarı', 'constructor'],
    ['yol kaçırma', '../panel'],
    ['boş', ''],
  ])('%s: Genel bakış (onaylı karar B2)', async (_ad, sekme) => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
    await ciz('tr', sekme)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, ayse')
  })

  it('sekme iki kez yazılırsa (dizi) ilk değer kullanılır', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
    await ciz('tr', ['adresler', 'bilgiler'])
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Adreslerim')
  })

  it('adres ve fatura profili sunucuda okunur ve çizilir (TR): adresler ve bilgiler sekmeleri', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([ADRES_SATIRI], [PROFIL_SATIRI]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const { unmount } = await ciz('tr', 'adresler')
    expect(screen.getByRole('heading', { level: 2, name: 'Ev' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Adreslerim' })).toBeTruthy()
    unmount()
    await ciz('tr', 'bilgiler')
    expect(screen.getByDisplayValue('Ayşe Kaya')).toBeTruthy()
  })

  it('EN: metin İngilizce sözlükten gelir', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([], []) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const { unmount } = await ciz('en', 'adresler')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('My addresses')
    expect(screen.getByText(T('hs.adr-bos', 'en'))).toBeTruthy()
    unmount()
    await ciz('en', 'bilgiler')
    // Fatura bilgisi kayıtsızken boş AÇIK tek form (STS-82); EN sözlükten "Save" ve "Individual" gelir.
    expect(screen.getByRole('button', { name: T('hf.kaydet', 'en') })).toBeTruthy()
    expect(screen.getByRole('radio', { name: T('hf.bireysel', 'en') })).toBeTruthy()
    expect(T('hs.adr-bos', 'en')).not.toBe(T('hs.adr-bos', 'tr'))
  })

  it('servisler açık kolon listesiyle okur: select(*) yok (sahte istemci yıldızda fırlatır); her satır oturum kullanıcısıyla süzülür', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([], []) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('tr')
    expect(db.cagrilar.map((k) => k.tablo).sort()).toEqual(['hesap_taleplerim', 'user_addresses', 'user_invoice_profiles', 'user_profiles', 'venthub_orders', 'venthub_returns'])
    // Tablo okumalarında oturum kullanıcısı süzgeci; talepler RPC'dir: kimlik GÖNDERİLMEZ (DB'de auth.uid()), süzgeç ve argüman yoktur.
    for (const kayit of db.cagrilar.filter((k) => k.islem !== 'rpc')) {
      expect(kayit.suzgecler).toContainEqual({ tur: 'eq', kolon: kayit.tablo === 'user_profiles' ? 'id' : 'user_id', deger: 'u-1' })
    }
    expect(db.cagrilar.filter((k) => k.islem === 'rpc')).toEqual([expect.objectContaining({ tablo: 'hesap_taleplerim', yuk: undefined, suzgecler: [] })])
  })

  it('HT-2/HB-40: görünen ad profilden gelir (h1, kimlik kartı, Bilgilerim); e-posta ayrı satırdır', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [], { profilAdi: 'Ayşe Kaya' }) }).istemci)
    const { unmount } = await ciz('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, Ayşe Kaya')
    const kimlik = document.querySelector('[data-hesap-kimlik]') as HTMLElement
    expect(within(kimlik).getByText('AK')).toBeTruthy()
    expect(within(kimlik).getByText('ayse@example.com')).toBeTruthy()
    unmount()
    await ciz('tr', 'bilgiler')
    const kart = screen.getByRole('main').querySelector('[data-ic-kart]') as HTMLElement // DS SpecGrid kartı (prototip bilgi; hesap-sayfasi.test ile aynı)
    expect(within(kart).getByText(T('hs.ad'))).toBeTruthy()
    expect(within(kart).getByText('Ayşe Kaya')).toBeTruthy()
  })

  it('HT-2: profil adı okunamazsa ekran bozulmaz, ad e-postaya düşer (uyarı çıkmaz)', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: (k) => (k.tablo === 'user_profiles' ? dbHatasi('42501', 403) : tabloYaniti([], [])(k)) }).istemci)
    await ciz('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, ayse')
    expect(screen.queryAllByRole('alert')).toHaveLength(0)
  })

  it('HT-19/HT-3: iade kayıtları okunur; rozet ve İade ve servis özeti sayıdır, bekleyen yalnız kapanmamışlar', async () => {
    const iadeler = [
      { id: 'i-1', order_id: 'o-1', reason: 'hasarli', description: null, status: 'requested', created_at: '2026-12-01T00:00:00Z' },
      { id: 'i-2', order_id: 'o-2', reason: 'hasarli', description: null, status: 'refunded', created_at: '2026-11-01T00:00:00Z' },
    ]
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [], { iadeler }) }).istemci)
    const { unmount } = await ciz('tr')
    expect(within(screen.getByRole('navigation', { name: T('hs.menu') })).getByRole('link', { name: /İade ve servis/ }).textContent).toBe('İade ve servis2')
    unmount()
    await ciz('tr', 'iade-servis')
    const ozet = screen.getByRole('group', { name: T('isv.ozet-aria') })
    expect((within(ozet).getByText(T('isv.o-bekleyen-iade')).parentElement as HTMLElement).textContent).toContain('1')
    expect((within(ozet).getByText(T('isv.o-toplam')).parentElement as HTMLElement).textContent).toContain('2')
  })

  it('HT-3/HT-19: iade okunamazsa (ağ yok) rozet ve özet "–", liste "okunamadı" der; "kayıt yok" demez; adresler etkilenmez', async () => {
    istemciFabrikasi.mockResolvedValue(
      sahteVeritabani({ yanit: (k) => (k.tablo === 'venthub_returns' ? agYaniti() : tabloYaniti([ADRES_SATIRI], [PROFIL_SATIRI])(k)) }).istemci,
    )
    const { unmount } = await ciz('tr')
    const menu = within(screen.getByRole('navigation', { name: T('hs.menu') }))
    expect(menu.getByRole('link', { name: /İade ve servis/ }).textContent).toBe('İade ve servis–')
    expect(menu.getByRole('link', { name: /Adreslerim/ }).textContent).toBe('Adreslerim1')
    unmount()
    await ciz('tr', 'iade-servis')
    expect(screen.getByText(T('hesap.liste.okunamadi'))).toBeTruthy()
    expect(screen.queryByText(T('isv.bos'))).toBeNull()
  })

  describe('siparişler (ALT-392 PR3, K1)', () => {
    const SIPARIS = {
      id: 'o-1',
      order_number: 'W-1001',
      status: 'confirmed',
      payment_status: 'paid',
      total_amount: 1500,
      currency: 'TRY',
      tracking_number: '123456',
      tracking_url: 'https://kargo.example.test/izle/123456',
      carrier: 'Örnek Kargo',
      shipping_carrier: null,
      shipping_address: { fullAddress: 'Örnek Mah. 1. Sok. No 1', district: 'Kadıköy', city: 'İstanbul' },
      created_at: '2026-12-20T10:00:00Z',
    }
    const KALEM = { id: 'k-1', order_id: 'o-1', product_name: 'Örnek ürün', product_sku: 'SKU-1', quantity: 2, unit_price: 600, created_at: '2026-12-20T10:00:00Z' }

    it('sipariş okunur: menü rozeti ve Genel bakış sayısı gerçek sayı, "Son siparişiniz" prototipteki biçimde; sorgular user_id ve order_id IN ile süzülür', async () => {
      const db = sahteVeritabani({ yanit: tabloYaniti([], [], { siparisler: [SIPARIS], kalemler: [KALEM] }) })
      istemciFabrikasi.mockResolvedValue(db.istemci)
      await ciz('tr')
      expect(within(screen.getByRole('navigation', { name: T('hs.menu') })).getByRole('link', { name: /Siparişlerim/ }).textContent).toBe('Siparişlerim1')
      expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=siparisler"]')?.textContent).toContain('1')
      const bolum = screen.getByRole('heading', { level: 2, name: T('hf.son') }).closest('section') as HTMLElement
      const satir = within(bolum).getByRole('link')
      expect(satir.getAttribute('href')).toBe('?sekme=siparisler')
      expect(satir.textContent).toContain(`${T('hs.sipno')} W-1001`)
      expect(satir.textContent).toContain('20.12.2026 · Hazırlanıyor · Kargo: Örnek Kargo · takip no 123456')
      expect(satir.textContent).toContain('₺1.500,00')
      const siparis = db.cagrilar.find((k) => k.tablo === 'venthub_orders')
      expect(siparis?.suzgecler).toContainEqual({ tur: 'eq', kolon: 'user_id', deger: 'u-1' })
      expect(db.cagrilar.find((k) => k.tablo === 'venthub_order_items')?.suzgecler).toContainEqual({ tur: 'in', kolon: 'order_id', deger: ['o-1'] })
    })

    it('Siparişlerim sekmesi dolu: satır başlığı "no tarih · durum · toplam"; kalem, adres, kargo ve "Kargoyu izle"; "Bu sipariş için destek" sipariş no ile; fatura düğmesi YOK, tekrar düğmesi VAR (ALT-400 madde 4)', async () => {
      istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [], { siparisler: [SIPARIS], kalemler: [KALEM] }) }).istemci)
      await ciz('tr', 'siparisler')
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Siparişlerim')
      const satir = screen.getByRole('button', { name: /W-1001/ })
      expect(satir.textContent).toContain('20.12.2026 · Hazırlanıyor · ₺1.500,00')
      const kart = screen.getByRole('region', { name: 'Siparişlerim' })
      expect(kart.textContent).toContain('Örnek ürün · 2 × ₺600,00')
      expect(kart.textContent).toContain('Örnek Mah. 1. Sok. No 1 · Kadıköy · İstanbul')
      expect(kart.textContent).toContain('Kargo: Örnek Kargo · takip no 123456')
      // Satır kapalı başlar (prototip): gövde DOM'da ama erişilebilirlik ağacında gizli; tıklayınca açılır ve bağlantı erişilebilir olur.
      expect(satir.getAttribute('aria-expanded')).toBe('false')
      expect(within(kart).queryByRole('link', { name: T('hf.kargo-izle') })).toBeNull()
      fireEvent.click(satir)
      expect(satir.getAttribute('aria-expanded')).toBe('true')
      const izle = within(kart).getByRole('link', { name: T('hf.kargo-izle') })
      expect(izle.getAttribute('href')).toBe('https://kargo.example.test/izle/123456')
      expect(izle.getAttribute('rel')).toBe('noopener noreferrer')
      // "Bu sipariş için destek" (prototip hs.sip-destek): destek sayfasına, kullanıcıya görünen sipariş no ve ilk kalemin koduyla; veritabanı kimliği adreste YOK.
      const destek = within(kart).getByRole('link', { name: T('hs.sip-destek') })
      expect(destek.getAttribute('href')).toBe('/tr/destek?model=SKU-1&siparis=W-1001')
      expect(kart.textContent).not.toContain(T('hf.fatura-indir'))
      expect(kart.textContent).toContain(T('hf.tekrar'))
    })

    it('sipariş yok: sayı 0, "Son siparişiniz" çizilmez, sekme boş durum der', async () => {
      istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
      const { unmount } = await ciz('tr')
      expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=siparisler"]')?.textContent).toContain('0')
      expect(screen.queryByRole('heading', { name: T('hf.son') })).toBeNull()
      unmount()
      await ciz('tr', 'siparisler')
      expect(screen.getByRole('heading', { level: 2, name: T('hs.sip-bos') })).toBeTruthy()
    })

    it('sipariş okunamazsa (ağ yok): menü ve Genel bakış "–" ve okunamadı ipucu, "Son siparişiniz" yok, sekme "okunamadı" der ve yeniden dene bağlantısı verir; "kayıt yok" DEMEZ; adresler etkilenmez', async () => {
      istemciFabrikasi.mockResolvedValue(
        sahteVeritabani({ yanit: (k) => (k.tablo === 'venthub_orders' ? agYaniti() : tabloYaniti([ADRES_SATIRI], [PROFIL_SATIRI])(k)) }).istemci,
      )
      const { unmount } = await ciz('tr')
      const menu = within(screen.getByRole('navigation', { name: T('hs.menu') }))
      expect(menu.getByRole('link', { name: /Siparişlerim/ }).textContent).toBe('Siparişlerim–')
      expect(menu.getByRole('link', { name: /Adreslerim/ }).textContent).toBe('Adreslerim1')
      expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=siparisler"]')?.textContent).toContain(T('hesap.sayi.okunamadi'))
      expect(screen.queryByRole('heading', { name: T('hf.son') })).toBeNull()
      unmount()
      await ciz('tr', 'siparisler')
      expect(screen.getByText(T('hesap.hata.ag'))).toBeTruthy()
      expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap?sekme=siparisler')
      expect(screen.queryByText(T('hs.sip-bos'))).toBeNull()
    })

    it('⚠ başka kullanıcının siparişi sayfada görünmez (süzgeç uygulayan sahte veritabanı)', async () => {
      const BASKASI = { ...SIPARIS, id: 'o-9', order_number: 'W-9999', user_id: 'u-2' }
      const benim = { ...SIPARIS, user_id: 'u-1' }
      const db = sahteVeritabani({
        yanit: (k) => {
          if (k.tablo !== 'venthub_orders') return tabloYaniti([], [], { kalemler: [KALEM] })(k)
          const suz = k.suzgecler.find((s) => s.tur === 'eq' && s.kolon === 'user_id')
          return basari([benim, BASKASI].filter((s) => s.user_id === suz?.deger))
        },
      })
      istemciFabrikasi.mockResolvedValue(db.istemci)
      await ciz('tr', 'siparisler')
      expect(screen.queryByText(/W-9999/)).toBeNull()
      expect(screen.getByRole('button', { name: /W-1001/ })).toBeTruthy()
    })

    it('axe: Siparişlerim dolu ve Genel bakış (Son siparişiniz) ihlalsiz', async () => {
      istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [], { siparisler: [SIPARIS], kalemler: [KALEM] }) }).istemci)
      const a = await ciz('tr', 'siparisler')
      expect((await axe(a.container)).violations).toEqual([])
      a.unmount()
      const b = await ciz('tr')
      expect((await axe(b.container)).violations).toEqual([])
    })
  })

  describe('gönderdiğim talepler (ALT-392)', () => {
    const TALEP = { id: '3f9a1c20-0000-4000-8000-000000000003', tur: 'teklif', durum: 'alindi', created_at: '2026-12-23T09:30:00Z', urun_sayisi: 1, urun_adedi: 2, toplam: 2 }
    const TALEP_2 = { id: '8b2d4e10-0000-4000-8000-000000000002', tur: 'geri-arama', durum: 'alindi', created_at: '2026-12-21T14:00:00Z', urun_sayisi: 0, urun_adedi: 0, toplam: 2 }

    it('talepler sunucuda RPC ile okunur: menü rozeti gerçek toplam, sekme satırları prototipteki biçimde; h1 "Merhaba, {ad}"', async () => {
      const db = sahteVeritabani({ yanit: tabloYaniti([], [], { talepler: [TALEP, TALEP_2] }) })
      istemciFabrikasi.mockResolvedValue(db.istemci)
      const { unmount } = await ciz('tr')
      expect(within(screen.getByRole('navigation', { name: T('hs.menu') })).getByRole('link', { name: /Gönderdiğim talepler/ }).textContent).toBe('Gönderdiğim talepler2')
      unmount()
      await ciz('tr', 'talepler')
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, ayse')
      const satirlar = within(screen.getByRole('region', { name: 'Gönderdiğim talepler' })).getAllByRole('listitem').map((s) => s.textContent)
      expect(satirlar).toEqual(['Teklif talebi · 3F9A1C2023.12.2026 · Yeni · 1 ürün · 2 adet', 'Destek sorusu · 8B2D4E1021.12.2026 · Yeni'])
      // Kimlik parametre değildir: RPC (her sayfa çiziminde bir kez) argümansız çağrılır.
      const rpcler = db.cagrilar.filter((k) => k.islem === 'rpc')
      expect(rpcler).toHaveLength(2)
      for (const k of rpcler) expect(k).toMatchObject({ tablo: 'hesap_taleplerim', yuk: undefined, suzgecler: [] })
    })

    it('talep yok: menü rozeti 0 ve boş durum prototip metni (hs.tal-bos)', async () => {
      istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
      const { unmount } = await ciz('tr')
      expect(within(screen.getByRole('navigation', { name: T('hs.menu') })).getByRole('link', { name: /Gönderdiğim talepler/ }).textContent).toBe('Gönderdiğim talepler0')
      unmount()
      await ciz('tr', 'talepler')
      expect(screen.getByRole('heading', { level: 2, name: T('hs.tal-bos') })).toBeTruthy()
    })

    it('talep okunamazsa (RPC yok/ağ): menü "–", sekme "okunamadı" der ve yeniden dene verir; "kayıt yok" DEMEZ; adresler etkilenmez', async () => {
      istemciFabrikasi.mockResolvedValue(
        sahteVeritabani({ yanit: (k) => (k.tablo === 'hesap_taleplerim' ? dbHatasi('42883', 404) : tabloYaniti([ADRES_SATIRI], [PROFIL_SATIRI])(k)) }).istemci,
      )
      const { unmount } = await ciz('tr')
      const menu = within(screen.getByRole('navigation', { name: T('hs.menu') }))
      expect(menu.getByRole('link', { name: /Gönderdiğim talepler/ }).textContent).toBe('Gönderdiğim talepler–')
      expect(menu.getByRole('link', { name: /Adreslerim/ }).textContent).toBe('Adreslerim1')
      unmount()
      await ciz('tr', 'talepler')
      expect(screen.getByText(T('hesap.hata.genel'))).toBeTruthy()
      expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap?sekme=talepler')
      expect(screen.queryByText(T('hs.tal-bos'))).toBeNull()
    })

    it('EN: etiketler ve tarih İngilizce', async () => {
      istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [], { talepler: [TALEP] }) }).istemci)
      await ciz('en', 'talepler')
      expect(within(screen.getByRole('region', { name: 'Requests I sent' })).getByRole('listitem').textContent).toBe('Quote request · 3F9A1C2023/12/2026 · New · 1 products · 2 pcs')
    })

    it('axe: Gönderdiğim talepler dolu ve boş ihlalsiz', async () => {
      istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [], { talepler: [TALEP, TALEP_2] }) }).istemci)
      const a = await ciz('tr', 'talepler')
      expect((await axe(a.container)).violations).toEqual([])
      a.unmount()
      istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
      const b = await ciz('tr', 'talepler')
      expect((await axe(b.container)).violations).toEqual([])
    })
  })

  it('HT-4: ?cikis=hata ve ?cikis=giris iletileri gösterilir; geçersiz değer yok sayılır', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
    const a = await ciz('tr', undefined, 'hata')
    expect(screen.getByText(T('hesap.cikis.hata'))).toBeTruthy()
    a.unmount()
    // Oturumlu kullanıcıya "Oturumunuz kapatıldı" söylenmez (oturum açık); iletisi yalnız oturum yokken çizilir.
    const b = await ciz('tr', undefined, 'giris')
    expect(screen.queryByText(T('hesap.cikis.giris'))).toBeNull()
    b.unmount()
    await ciz('tr', undefined, 'x<script>')
    expect(screen.queryByText(T('hesap.cikis.hata'))).toBeNull()
    expect(screen.queryByText(T('hesap.cikis.giris'))).toBeNull()
  })

  it('HT-4: çıkış POST /auth/signout formudur; dil sorgusu iki dilde taşınır, adres dilsiz kök yoldur', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
    const tr = await ciz('tr')
    const trForm = screen.getByRole('button', { name: T('hs.cikis') }).closest('form')
    expect(trForm?.getAttribute('method')?.toLowerCase()).toBe('post')
    expect(trForm?.getAttribute('action')).toBe('/auth/signout?dil=tr')
    tr.unmount()
    await ciz('en')
    const enForm = screen.getByRole('button', { name: T('hs.cikis', 'en') }).closest('form')
    expect(enForm?.getAttribute('action')).toBe('/auth/signout?dil=en')
  })

  it('axe: ihlal yok', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([ADRES_SATIRI], [PROFIL_SATIRI]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const { container } = await ciz('tr')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('hesap rotası · oturum yok (ALT-392: giriş ekranına yönlenir, girişten sonra Hesabım)', () => {
  it('TR: giriş ekranına yönlenir, dönüş adresi site içi Hesabım yolu; kişisel veri okunmaz', async () => {
    const db = sahteVeritabani({ kullanici: null })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await expect(HesapRotasi({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_REDIRECT:/tr/auth/login?next=%2Ftr%2Fhesap')
    expect(db.cagrilar).toEqual([])
  })

  // ALT-292: proxy yenilemesi geçici başarısız olup çerezi düşürdüyse girişe ATMA, aynı adrese BİR KEZ yeniden yönlen; ikinci turda (yd var) eski davranış. Veri okunmaz.
  it('geçici yenileme işareti: girişe değil aynı adrese ?yd=1 ile yönlenir; ikinci turda girişe; veri okunmaz', async () => {
    const db = sahteVeritabani({ kullanici: null })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    try {
      gelenBasliklar.deger = new Headers({ 'x-oturum-yenileme-gecici': '/tr/hesap?sekme=siparisler' })
      await expect(HesapRotasi({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_REDIRECT:/tr/hesap?sekme=siparisler&yd=1')
      gelenBasliklar.deger = new Headers({ 'x-oturum-yenileme-gecici': '/tr/hesap?yd=1' })
      await expect(HesapRotasi({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_REDIRECT:/tr/auth/login?next=%2Ftr%2Fhesap')
      expect(db.cagrilar).toEqual([])
    } finally {
      gelenBasliklar.deger = new Headers()
    }
  })

  it('istenen sekme dönüş adresinde taşınır (STS-160); Genel, bilinmeyen ve çoklu değer yalnız Hesabım olur', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ kullanici: null }).istemci)
    const git = (sekme: string | string[]) => HesapRotasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({ sekme }) })
    await expect(git('iade-servis')).rejects.toThrow('NEXT_REDIRECT:/tr/auth/login?next=%2Ftr%2Fhesap%3Fsekme%3Diade-servis')
    await expect(git('genel')).rejects.toThrow('NEXT_REDIRECT:/tr/auth/login?next=%2Ftr%2Fhesap')
    await expect(git('yok-boyle-sekme')).rejects.toThrow('NEXT_REDIRECT:/tr/auth/login?next=%2Ftr%2Fhesap')
    await expect(git(['iade-servis', 'adresler'])).rejects.toThrow('NEXT_REDIRECT:/tr/auth/login?next=%2Ftr%2Fhesap')
  })

  it('EN: giriş ekranı ve dönüş adresi EN adresleriyle', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ kullanici: null }).istemci)
    await expect(HesapRotasi({ params: Promise.resolve({ lang: 'en' }) })).rejects.toThrow('NEXT_REDIRECT:/en/auth/login?next=%2Fen%2Faccount')
  })

  it('çıkıştan dönen ziyaretçi (?cikis=giris) yönlenmez: "Oturumunuz kapatıldı" iletisi, 404 değil, giriş bağlantısı; kişisel veri bölümü yok', async () => {
    const db = sahteVeritabani({ kullanici: null })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('tr', undefined, 'giris')
    expect(screen.getByText(T('hesap.hata.oturum_yok'))).toBeTruthy()
    expect(screen.getByText(T('hesap.cikis.giris'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T('hs.giris') }).getAttribute('href')).toBe('/tr/auth/login')
    expect(screen.queryAllByRole('region')).toHaveLength(0)
    expect(db.cagrilar).toEqual([])
  })

  it('axe: çıkış iletisi durumunda ihlal yok', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ kullanici: null }).istemci)
    const { container } = await ciz('tr', undefined, 'giris')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('hesap rotası · hata yolları (ağ yok, yetki yok, veri yok)', () => {
  it('ağ koptu: adres ve bilgiler sekmelerinde ağ metni ve tekrar dene bağlantısı; ham hata yok', async () => {
    const db = sahteVeritabani({ yanit: () => agYaniti() })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    // Her bölüm KENDİ hatasını gösterir: Bilgilerim'de fatura profilleri VE iletişim izinleri bölümü (ALT-399) ayrı ayrı okunur.
    for (const [sekme, bolumSayisi] of [['adresler', 1], ['bilgiler', 2]] as const) {
      const { unmount } = await ciz('tr', sekme)
      const uyarilar = screen.getAllByRole('alert')
      expect(uyarilar).toHaveLength(bolumSayisi)
      for (const u of uyarilar) expect(u.textContent).toBe(T('hesap.hata.ag'))
      const baglantilar = screen.getAllByRole('link', { name: T('ck.r-tekrar') })
      expect(baglantilar).toHaveLength(bolumSayisi)
      if (sekme === 'adresler') expect(baglantilar[0]?.getAttribute('href')).toBe('/tr/hesap')
      expect(document.body.textContent).not.toContain('ECONNREFUSED')
      unmount()
    }
  })

  it('oturum sunucusuna ulaşılamadı: giriş mesajı DEĞİL ağ metni ("tekrar giriş yap" denmez)', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ oturumFirlat: true }).istemci)
    await ciz('tr', 'adresler')
    expect(screen.queryByText(T('hesap.hata.oturum_yok'))).toBeNull()
    expect(screen.getAllByRole('alert')[0]?.textContent).toBe(T('hesap.hata.ag'))
  })

  it('RLS reddi: yetki metni; yalnız adres tablosu reddedilirse fatura bölümü yine çalışır', async () => {
    const db = sahteVeritabani({ yanit: (k) => (k.tablo === 'user_addresses' ? dbHatasi('42501', 403) : tabloYaniti([], [PROFIL_SATIRI])(k)) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const { unmount } = await ciz('tr', 'adresler')
    const adres = screen.getByRole('region', { name: 'Adreslerim' })
    expect(within(adres).getByRole('alert').textContent).toBe(T('hesap.hata.yetki_yok'))
    unmount()
    await ciz('tr', 'bilgiler')
    expect(screen.getByDisplayValue('Ayşe Kaya')).toBeTruthy()
  })

  it('veri hatası: genel metin; PostgREST mesajı görünmez', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: () => dbHatasi('XX000', 500) }).istemci)
    await ciz('tr', 'adresler')
    for (const uyari of screen.getAllByRole('alert')) expect(uyari.textContent).toBe(T('hesap.hata.genel'))
    expect(document.body.textContent).not.toContain('XX000')
  })

  it('Genel bakışta okuma hatası uyarı çıkarmaz: sayı yerine tire (bölüm sekmesi tekrar dene sunar)', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: () => agYaniti() }).istemci)
    await ciz('tr')
    expect(screen.queryAllByRole('alert')).toHaveLength(0)
    expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=adresler"]')?.textContent).toContain('–')
  })
})

describe('hesap rotası · dil, meta ve çizim kipi', () => {
  it('geçersiz dil 404 verir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani().istemci)
    await expect(HesapRotasi({ params: Promise.resolve({ lang: 'de' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('başlık sözlükten, kişisel sayfa dizine girmez (noindex, nofollow); geçersiz dilde boş meta', async () => {
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })).toEqual({
      title: T('hs.baslik-giris', 'tr'),
      robots: { index: false, follow: false },
    })
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'en' }) })).toMatchObject({ title: 'My account' })
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'de' }) })).toEqual({})
  })

  it('her istekte çizilir: oturumlu kişisel sayfa statik önbelleğe girmez', () => {
    expect(dynamic).toBe('force-dynamic')
  })
})

describe('hesap rotası · iletişim izinleri (ALT-399)', () => {
  const RIZA_SATIRI = { tur: 'sepet_hatirlatma', verildi: true, zaman: '2026-12-22T08:00:00Z', metin_surumu: 'sepet-hatirlatma-taslak-1.tr', kaynak: 'hesap' }
  const durumCumlesi = () => document.querySelector('[data-hesap-izin-durum]')?.textContent

  it('Bilgilerim: bölüm fatura bölümünden ÖNCE çizilir; kayıt yoksa işaretsiz kutu ve "İzin verilmedi"; RPC argümansızdır ve kimlik taşımaz', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([], [PROFIL_SATIRI]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('tr', 'bilgiler')
    const baslik = screen.getByRole('heading', { level: 2, name: T('hs.izin-baslik') })
    const fatura = screen.getByRole('region', { name: T('hf.fatura-b') })
    expect(baslik.compareDocumentPosition(fatura) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    expect(durumCumlesi()).toBe(T('hs.izin-yok'))
    const rpc = db.cagrilar.filter((k) => k.tablo === 'riza_durumum')
    expect(rpc).toHaveLength(1)
    expect(rpc[0]).toMatchObject({ islem: 'rpc', yuk: undefined, suzgecler: [], secim: undefined })
    expect(JSON.stringify(rpc)).not.toContain('u-1')
    expect(db.cagrilar.some((k) => k.tablo === 'kullanici_riza')).toBe(false)
  })

  it('Bilgilerim: verilmiş rıza işaretli kutu ve tarihli cümleyle çizilir (EN dahil)', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [PROFIL_SATIRI], { izinler: [RIZA_SATIRI] }) }).istemci)
    const { unmount } = await ciz('tr', 'bilgiler')
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
    expect(durumCumlesi()).toBe('İzin verildi: 22.12.2026. Her e-postada vazgeçme bağlantısı bulunur.')
    unmount()
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [PROFIL_SATIRI], { izinler: [{ ...RIZA_SATIRI, verildi: false }] }) }).istemci)
    await ciz('en', 'bilgiler')
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    expect(durumCumlesi()).toBe('Consent withdrawn: 22/12/2026.')
  })

  it('öteki sekmelerde izin RPC\'si HİÇ çağrılmaz (gereksiz okuma yok) ve izin bölümü çizilmez', async () => {
    for (const sekme of ['genel', 'teklif', 'talepler', 'iade-servis', 'siparisler', 'adresler']) {
      const db = sahteVeritabani({ yanit: tabloYaniti([], []) })
      istemciFabrikasi.mockResolvedValue(db.istemci)
      const { unmount } = await ciz('tr', sekme)
      expect(db.cagrilar.some((k) => k.tablo === 'riza_durumum'), sekme).toBe(false)
      expect(screen.queryByRole('heading', { name: T('hs.izin-baslik') }), sekme).toBeNull()
      unmount()
    }
  })

  it('izin okuması başarısız (RLS/ağ/veri): izin bölümü okunamadı der ve "İzin verilmedi" ÇİZMEZ; fatura bölümü yine çalışır', async () => {
    for (const yanit of [() => dbHatasi('42501', 403), () => dbHatasi('XX000', 500), () => agYaniti()]) {
      istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: (k) => (k.tablo === 'riza_durumum' ? yanit() : tabloYaniti([], [PROFIL_SATIRI])(k)) }).istemci)
      const { unmount } = await ciz('tr', 'bilgiler')
      expect(screen.getAllByRole('alert')).toHaveLength(1)
      expect(screen.queryByRole('checkbox')).toBeNull()
      expect(document.querySelector('[data-hesap-izin-durum]')).toBeNull()
      expect(screen.queryByText(T('hs.izin-yok'))).toBeNull()
      expect(screen.getByDisplayValue('Ayşe Kaya')).toBeTruthy()
      unmount()
    }
  })

  it('bozuk izin satırı: izin bölümü okunamadı der (sessizce "izin yok" ya da "verildi" denmez)', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [PROFIL_SATIRI], { izinler: [{ ...RIZA_SATIRI, zaman: 'dün' }] }) }).istemci)
    await ciz('tr', 'bilgiler')
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByText(T('hesap.hata.genel'))).toBeTruthy()
  })

  it('axe: Bilgilerim sekmesi (izin bölümüyle) ihlal yok', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], [PROFIL_SATIRI], { izinler: [RIZA_SATIRI] }) }).istemci)
    const { container } = await ciz('tr', 'bilgiler')
    expect((await axe(container)).violations).toEqual([])
  })
})
