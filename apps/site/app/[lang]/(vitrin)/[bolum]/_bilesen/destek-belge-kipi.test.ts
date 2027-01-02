import { describe, expect, it } from 'vitest'
import { destekBelgeKipi, type DestekBelgeKipiGirdisi } from './destek-belge-kipi'
import { destekSeriKataloglari } from './destek-belge'

/**
 * Belge kipi kararı (URN-352; prototip `Destek.dc.html:103`): bağımsız beklenti prototipin sözlük düz yazısıdır.
 */
const METIN = {
  baslik: '{ad} · belgeler',
  alt: 'Önce buradan bakın; bulamadığınızı aşağıdan isteyin.',
  yok: 'Sitede henüz olmayan: {tur}. Hangisini istediğinizi aşağıya yazın.',
  katalog: 'Kataloglar',
  eksikTurler: ['Teknik föyler', 'CAD çizimleri', 'Uygunluk beyanları', 'Kurulum kılavuzları'],
}
const KATALOGLAR = [{ kod: 'vortice-lineo-quiet', ad: 'Lineo', pdf: 'https://katalog.venthub.com.tr/vortice/lineo.pdf' }]
const TABAN: DestekBelgeKipiGirdisi = { konu: 'belge', model: 'VRT-17160', modelAd: 'Lineo 100 Quiet', seriKodu: 'vortice-lineo-quiet', kataloglar: KATALOGLAR, metin: METIN }

describe('destekBelgeKipi (URN-352)', () => {
  it('serinin kataloğu varsa satır olur; yalnız model sayfasındaki gibi hep eksik dört tür sayılır', () => {
    expect(destekBelgeKipi(TABAN)).toEqual({
      baslik: 'Lineo 100 Quiet · belgeler',
      alt: 'Önce buradan bakın; bulamadığınızı aşağıdan isteyin.',
      satirlar: [{ ad: 'Kataloglar', alt: 'Lineo', href: 'https://katalog.venthub.com.tr/vortice/lineo.pdf' }],
      yok: 'Sitede henüz olmayan: Teknik föyler, CAD çizimleri, Uygunluk beyanları, Kurulum kılavuzları. Hangisini istediğinizi aşağıya yazın.',
    })
  })

  it('serinin kataloğu yoksa satır yok ve "Kataloglar" eksik türlerin başına eklenir', () => {
    const kip = destekBelgeKipi({ ...TABAN, seriKodu: 'baska-seri' })
    expect(kip?.satirlar).toEqual([])
    expect(kip?.yok).toContain('Sitede henüz olmayan: Kataloglar, Teknik föyler,')
  })

  it('model adı yoksa başlıkta model kodu yazılır (ad uydurulmaz)', () => {
    expect(destekBelgeKipi({ ...TABAN, modelAd: null })?.baslik).toBe('VRT-17160 · belgeler')
  })

  it('kip yok: konu belge değil, model yok ya da serisi çözülemedi (katalog var/yok bilinmeden iddia edilmez)', () => {
    expect(destekBelgeKipi({ ...TABAN, konu: 'siparis' })).toBeNull()
    expect(destekBelgeKipi({ ...TABAN, model: null })).toBeNull()
    expect(destekBelgeKipi({ ...TABAN, seriKodu: null })).toBeNull()
    expect(destekBelgeKipi({ ...TABAN, seriKodu: ' ' })).toBeNull()
  })
})

describe('destekSeriKataloglari (URN-352)', () => {
  const AYAR = { pdfKok: 'https://katalog.venthub.com.tr', kapakKok: null }
  const SATIR = { aile: 'lineo', ad: 'Lineo', marka: 'Vortice', sayfaSayisi: 40, seriler: ['vortice-lineo', 'vortice-lineo-quiet'], pdf: 'katalog/vortice/Doc Lineo.pdf', mb: 4.8 }

  it('her seri kodu ve aile kimliği için, model sayfasındaki PDF kurucusuyla bir kayıt çıkar', () => {
    expect(destekSeriKataloglari([SATIR], AYAR)).toEqual([
      { kod: 'lineo', ad: 'Lineo', pdf: 'https://katalog.venthub.com.tr/vortice/Doc%20Lineo.pdf' },
      { kod: 'vortice-lineo', ad: 'Lineo', pdf: 'https://katalog.venthub.com.tr/vortice/Doc%20Lineo.pdf' },
      { kod: 'vortice-lineo-quiet', ad: 'Lineo', pdf: 'https://katalog.venthub.com.tr/vortice/Doc%20Lineo.pdf' },
    ])
  })

  it('PDF kökü yok, PDF yok, bozuk satır ya da dizi olmayan veri: boş liste (adres uydurulmaz)', () => {
    expect(destekSeriKataloglari([SATIR], { pdfKok: null, kapakKok: null })).toEqual([])
    expect(destekSeriKataloglari([{ ...SATIR, pdf: null }], AYAR)).toEqual([])
    expect(destekSeriKataloglari([null, 3, [], { aile: 5 }], AYAR)).toEqual([])
    expect(destekSeriKataloglari({ aile: 'lineo' }, AYAR)).toEqual([])
  })
})
