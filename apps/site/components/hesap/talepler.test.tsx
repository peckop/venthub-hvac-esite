import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'

import { hata } from '@/lib/hesap/ortak'
import type { HesapTalebi } from '@/lib/hesap/talepler'

import { hesapMetniDilden } from './dilden-metin'
import { talepDurumAnahtari, talepNo, talepOzeti, talepTuruAnahtari } from './talep-ortak'
import { Talepler, talepAltMetni, talepUstMetni } from './talepler'

/**
 * Hesabım "Gönderdiğim talepler" (ALT-392; prototip Hesap.dc A3, C3, D3; şartname HT-11, HT-12). Beklenen DAVRANIŞ prototipten elle yazılmıştır:
 * satır "{tür} · {no}" ve "{tarih} · {durum} · {özet}"; tarih ve özet örnekleri elle çözülmüş sabitlerdir (kodun formülü yeniden hesaplanmaz).
 */

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

afterEach(cleanup)

function talep(ek: Partial<HesapTalebi> = {}): HesapTalebi {
  return { id: '3f9a1c20-0000-4000-8000-000000000003', tur: 'teklif', durum: 'alindi', created_at: '2026-12-23T09:30:00Z', urun_sayisi: 1, urun_adedi: 2, ...ek }
}

const URUNLU = talep()
const IHTIYAC = talep({ id: 'c7e15a30-0000-4000-8000-000000000001', urun_sayisi: 0, urun_adedi: 0, created_at: '2026-12-18T10:15:00Z' })
const GERI_ARAMA = talep({ id: '8b2d4e10-0000-4000-8000-000000000002', tur: 'geri-arama', urun_sayisi: 0, urun_adedi: 0, created_at: '2026-12-21T14:00:00Z' })

const ciz = (talepler: HesapTalebi[], ek: { dil?: 'tr' | 'en'; destekHref?: string | null } = {}) =>
  render(
    <Talepler
      metin={hesapMetniDilden(ek.dil ?? 'tr')}
      dil={ek.dil ?? 'tr'}
      talepler={{ tur: 'tamam', talepler, toplam: talepler.length }}
      destekHref={ek.destekHref === undefined ? '/tr/destek' : ek.destekHref}
      yenileHref="/tr/hesap?sekme=talepler"
    />,
  )

describe('talep-ortak · yalnız prototipin etiketleri (ham DB değeri ekrana gitmez)', () => {
  it.each([
    ['teklif', 'tl.t-teklif'],
    ['geri-arama', 'tl.t-destek'],
  ])('tür %s → %s', (tur, beklenen) => {
    expect(talepTuruAnahtari(tur)).toBe(beklenen)
  })

  it.each([
    ['alindi', 'tl.d-alindi'],
    ['teklif_hazirlaniyor', 'tl.d-teklif_hazirlaniyor'],
    ['teklif_gonderildi', 'tl.d-teklif_gonderildi'],
    ['reddedildi', 'tl.d-reddedildi'],
  ])('durum %s → %s', (durum, beklenen) => {
    expect(talepDurumAnahtari(durum)).toBe(beklenen)
  })

  it.each([['kapandi'], ['bilinmeyen'], ['']])('prototipte karşılığı olmayan durum %j → null (parça atılır)', (durum) => {
    expect(talepDurumAnahtari(durum)).toBeNull()
  })

  it('tanınmayan tür null', () => {
    expect(talepTuruAnahtari('baska')).toBeNull()
  })

  it('talep no: kimliğin ilk sekiz karakteri, büyük harf; biçim bozuksa null', () => {
    expect(talepNo('3f9a1c20-0000-4000-8000-000000000003')).toBe('3F9A1C20')
    expect(talepNo('c7e15a30-0000-4000-8000-000000000001')).toBe('C7E15A30')
    expect(talepNo('x')).toBeNull()
    expect(talepNo('')).toBeNull()
    expect(talepNo('<script>alert(1)</script>')).toBeNull()
  })
})

describe('talep özeti (prototip: ürünsüz "ihtiyaç", ürünlü "N ürün · M adet"; destekte not YOK)', () => {
  const m = (a: string) => T(a)
  it('ürünlü teklif: "1 ürün · 2 adet" (elle çözülmüş)', () => {
    expect(talepOzeti(URUNLU, m)).toBe('1 ürün · 2 adet')
  })
  it('ürünsüz teklif: "İhtiyaç talebi"', () => {
    expect(talepOzeti(IHTIYAC, m)).toBe('İhtiyaç talebi')
  })
  it('geri arama: özet parçası yok (ek_not müşteriye açılmaz)', () => {
    expect(talepOzeti(GERI_ARAMA, m)).toBe('')
  })
  it('üst ve alt satır metni (TR): "Teklif talebi · 3F9A1C20" ve "23.12.2026 · Yeni · 1 ürün · 2 adet"', () => {
    expect(talepUstMetni(URUNLU, m)).toBe('Teklif talebi · 3F9A1C20')
    expect(talepAltMetni(URUNLU, m, 'tr')).toBe('23.12.2026 · Yeni · 1 ürün · 2 adet')
    expect(talepUstMetni(GERI_ARAMA, m)).toBe('Destek sorusu · 8B2D4E10')
    expect(talepAltMetni(GERI_ARAMA, m, 'tr')).toBe('21.12.2026 · Yeni')
  })
  it('durumu etiketsiz talepte durum parçası atılır (boş "·" yok)', () => {
    expect(talepAltMetni(talep({ durum: 'kapandi' }), m, 'tr')).toBe('23.12.2026 · 1 ürün · 2 adet')
  })
})

describe('Talepler · dolu liste', () => {
  it('her talep bir satır; sıra verilen sıradır (en yeni önce); tür·no ve tarih·durum·özet satırları', () => {
    ciz([URUNLU, GERI_ARAMA, IHTIYAC])
    const liste = screen.getByRole('list')
    const satirlar = within(liste).getAllByRole('listitem')
    expect(satirlar.map((s) => s.textContent)).toEqual([
      'Teklif talebi · 3F9A1C2023.12.2026 · Yeni · 1 ürün · 2 adet',
      'Destek sorusu · 8B2D4E1021.12.2026 · Yeni',
      'Teklif talebi · C7E15A3018.12.2026 · Yeni · İhtiyaç talebi',
    ])
    expect(screen.getByRole('region', { name: 'Gönderdiğim talepler' })).toBeTruthy()
  })

  it('satırlar arası 12 (prototip kap aralığı: DOLU ölçüm 1366/375 satır adımı 68 = 56 + 12; aralıksız 56 idi)', () => {
    ciz([URUNLU, GERI_ARAMA, IHTIYAC])
    const stil = screen.getByRole('list').getAttribute('style') ?? ''
    expect(stil).toContain('display: flex')
    expect(stil).toContain('flex-direction: column')
    expect(stil).toContain('gap: var(--bosluk-12)')
  })

  it('satır ölü bağlantı değildir: bağlantı ve düğme çizilmez (prototipte satırın hedefi yok)', () => {
    ciz([URUNLU, GERI_ARAMA])
    // Tek bağlantı sayfa altındaki "Teknik destek" düğmesidir (prototip: liste altında her durumda); satırlarda bağlantı yok.
    expect(screen.queryAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/tr/destek'])
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('kişisel veri ve ham değer ekrana gelmez: e-posta, ad, ham durum ve tür kodları', () => {
    const { container } = ciz([talep({ durum: 'kapandi' }), talep({ id: 'c7e15a30-0000-4000-8000-000000000001', tur: 'bilinmeyen', durum: 'teklif_hazirlaniyor' })])
    const yazi = container.textContent ?? ''
    for (const ham of ['kapandi', 'bilinmeyen', 'teklif_hazirlaniyor', 'geri-arama', 'alindi', '@']) expect(yazi).not.toContain(ham)
    expect(yazi).toContain('Teklif hazırlanıyor')
  })

  it('İngilizce: etiketler, tarih biçimi (gg/aa/yyyy) ve özet İngilizce; hiçbir ⟦anahtar⟧ yok', () => {
    const { container } = ciz([URUNLU, GERI_ARAMA, IHTIYAC], { dil: 'en' })
    const satirlar = within(screen.getByRole('list')).getAllByRole('listitem').map((s) => s.textContent)
    expect(satirlar).toEqual([
      'Quote request · 3F9A1C2023/12/2026 · New · 1 products · 2 pcs',
      'Support question · 8B2D4E1021/12/2026 · New',
      'Quote request · C7E15A3018/12/2026 · New · Needs request',
    ])
    expect(container.textContent).not.toContain('⟦')
    expect(screen.getByRole('region', { name: 'Requests I sent' })).toBeTruthy()
  })

  it('axe: ihlal yok (dolu, TR ve EN)', async () => {
    const tr = ciz([URUNLU, GERI_ARAMA, IHTIYAC])
    expect((await axe(tr.container)).violations).toEqual([])
    tr.unmount()
    const en = ciz([URUNLU, GERI_ARAMA, IHTIYAC], { dil: 'en' })
    expect((await axe(en.container)).violations).toEqual([])
  })
})

describe('Talepler · boş (HT-12): kart gizlenmez, prototip metni (hs.tal-bos)', () => {
  it('başlık, açıklama ve "Teknik destek" bağlantısı çizilir; prototip metni (TR)', () => {
    ciz([])
    expect(screen.getByRole('heading', { level: 2, name: 'Henüz talebiniz yok' })).toBeTruthy()
    expect(screen.getByText(/Gönderdiğiniz teklif ve destek talepleri burada, durumuyla görünür/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Teknik destek' }).getAttribute('href')).toBe('/tr/destek')
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('İngilizce boş durum; destek adresi yoksa bağlantı çizilmez ama kart görünür', () => {
    ciz([], { dil: 'en', destekHref: null })
    expect(screen.getByRole('heading', { level: 2, name: 'No requests yet' })).toBeTruthy()
    expect(screen.getByText(/Quote and support requests you send appear here with their status/)).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('axe: ihlal yok (boş, TR ve EN)', async () => {
    const tr = ciz([])
    expect((await axe(tr.container)).violations).toEqual([])
    tr.unmount()
    const en = ciz([], { dil: 'en' })
    expect((await axe(en.container)).violations).toEqual([])
  })
})

describe('Talepler · hata: okunamadı ≠ kayıt yok', () => {
  const hataCiz = (kod: Parameters<typeof hata>[0], yenileHref?: string, dil: 'tr' | 'en' = 'tr') =>
    render(<Talepler metin={hesapMetniDilden(dil)} dil={dil} talepler={hata(kod)} destekHref="/tr/destek" yenileHref={yenileHref} />)

  it('ağ hatası: sözlük metni ve "tekrar dene" bağlantısı; boş durum kartı ÇİZİLMEZ', () => {
    hataCiz('ag_hatasi', '/tr/hesap?sekme=talepler')
    expect(screen.getByText(T('hesap.hata.ag'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap?sekme=talepler')
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(screen.queryByText(T('hs.tal-bos'))).toBeNull()
    expect(screen.queryByText('0')).toBeNull()
  })

  it.each([['yetki_yok'], ['veri_hatasi']] as const)('%s: sözlükteki hata metni; yenileme adresi yoksa bağlantı çizilmez', (kod) => {
    hataCiz(kod)
    expect(screen.getByText(T(`hesap.hata.${kod === 'yetki_yok' ? 'yetki_yok' : 'genel'}`))).toBeTruthy()
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })

  it('İngilizce hata metni; axe: ihlal yok', async () => {
    const { container } = hataCiz('ag_hatasi', '/en/account?sekme=talepler', 'en')
    expect(screen.getByText('Could not connect. Check your internet connection and try again.')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})
