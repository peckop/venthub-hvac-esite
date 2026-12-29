import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { KIYAS_ANAHTARI } from '@/lib/teklif/kiyas-deposu'
import { bantAyariDilden } from './dilden-metin'
import { KabukKiyasSaglayici, SiteShell } from './index'

/**
 * URN-327: panel parçası (React.lazy) yüklenemezse (ağ yok, yeni yayından sonra eski sekme) sayfa hata ekranına düşmez; panelde ileti ve "Tekrar dene".
 * Ayrı dosya: parça başka testte yüklenmişse modül önbelleği hatayı gizler.
 */
const sahte = vi.hoisted(() => ({ hata: { var: true } }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/tr',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))
vi.mock('./kiyas-paneli-icerik', async (orijinal) => {
  if (sahte.hata.var) throw new Error('chunk yüklenemedi')
  return await orijinal()
})

const s = sozluk('tr')
// Panel gövdesinin ağır bağımlılık ağacı (kıyas sayfası gövdesi, veri ucu, tablo, eğri) ilk açılışta dönüştürülür; yüklü koşuda bu tek içe aktarma waitFor ve findBy'ın 1 sn sınırını aşıp
// "cekilen [] kaldı" kırmızısı veriyordu (URN-424). Isıtma, panel gövdesi modülünü (KP-8 sayacı) içe aktarmaz; süre yükseltilmedi, beklenti gevşetilmedi.
beforeAll(async () => {
  await import('@/app/[lang]/(vitrin)/[bolum]/_bilesen/karsilastir-ucu')
}, 60_000)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('panel parçası yüklenemezse', () => {
  it('sayfa ayakta kalır: panelde ileti ve "Tekrar dene"; deneyince parça yüklenir ve panel çalışır', async () => {
    localStorage.setItem(KIYAS_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, L: ['VRT-1', 'VRT-2'], B: {} }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          durum: 'ok',
          veri: {
            modeller: ['VRT-1', 'VRT-2'].map((sku) => ({ sku, ad: sku, adlar: { tr: sku, en: null }, adresler: { tr: `/tr/urunler/${sku}`, en: null } })),
            satirlar: [{ grup: 'Elektrik', ad: 'Debi', degerler: ['1', '2'] }],
            farkYok: false,
            egriler: [],
            oneri: [],
          },
        }),
      ),
    )
    const konsol = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      render(
        <KabukKiyasSaglayici kiyas={{ ogeler: [{ sku: 'VRT-1', ad: 'A' }, { sku: 'VRT-2', ad: 'B' }], cevir: () => {}, temizle: () => {} }}>
          <SiteShell bant={bantAyariDilden('tr')}>
            <main id="icerik">
              <h1>Sayfa</h1>
            </main>
          </SiteShell>
        </KabukKiyasSaglayici>,
      )
      const tepsi = () => document.querySelector<HTMLElement>('[data-kiyas-tepsi]')!
      fireEvent.click(within(tepsi()).getByRole('button', { name: s['ds.kaydir-kiyasla'] }))
      const pencere = await screen.findByRole('dialog')
      expect(await within(pencere).findByText(s['karsilastir.hata'])).toBeTruthy()
      expect(screen.getByRole('heading', { name: 'Sayfa' })).toBeTruthy()
      expect(tepsi()).not.toBeNull()
      sahte.hata.var = false
      fireEvent.click(within(pencere).getByRole('button', { name: s['tx.tekrar'] }))
      await waitFor(() => expect(within(pencere).queryByText(s['karsilastir.hata'])).toBeNull())
      expect(await within(pencere).findByText('Debi')).toBeTruthy()
    } finally {
      konsol.mockRestore()
    }
  })
})
