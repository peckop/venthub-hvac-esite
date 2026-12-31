// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { SABIT_SAYFALAR } from '@/lib/harita/girdiler'
import { sozluk } from '@/i18n'

import { SABIT_TANIMLAR, sabitSayfalar } from './sabit'

/**
 * URN-390: sabit sayfa tanımlarının KAYNAK bekçisi. Başlık ve açıklama anahtarları vitrin sayfalarının `generateMetadata` işlevlerinden elle aktarılmıştır;
 * bu test her tanımın bağlandığı vitrin dosyasında ilgili ifadenin gerçekten durduğunu ölçer (sayfa başlığı değişirse liste sessizce bayatlamaz, kırmızı olur).
 * Ayrıca site haritasındaki her dizine açık sabit sayfa bu listede bulunur (yeni sayfa eklenip panelde unutulamaz).
 */

const SITE = process.cwd()
const oku = (goreli: string): string => readFileSync(path.join(SITE, goreli), 'utf8').replace(/\r\n/g, '\n')

describe('sabit sayfa tanımları', () => {
  it('her tanım bağlandığı vitrin dosyasındaki ifadeyi gerçekten kullanıyor', () => {
    for (const t of SABIT_TANIMLAR) {
      const kaynak = oku(t.kaynak.dosya)
      expect(kaynak.includes(t.kaynak.parca), `${t.kimlik}: ${t.kaynak.dosya} içinde "${t.kaynak.parca}" yok`).toBe(true)
    }
  })

  it('site haritasındaki her dizine açık sabit sayfa bu listede (SABIT_SAYFALAR kapsanıyor)', () => {
    const kapsanan = new Set(SABIT_TANIMLAR.map((t) => t.kimlik))
    for (const kimlik of SABIT_SAYFALAR) expect(kapsanan.has(kimlik), `${kimlik} panel listesinde yok`).toBe(true)
  })

  it('Hesapla: giriş kendi açıklamasıyla, açık dört araç kendi adresiyle listelenir (TSR-331, TSR-332, HS3-15, HS3-28)', () => {
    const satirlar = sabitSayfalar()
    const hesapla = satirlar.filter((s) => s.id.startsWith('sb:hesapla'))
    expect(hesapla.map((s) => s.id)).toEqual(['sb:hesapla', 'sb:hesapla-fan', 'sb:hesapla-perde', 'sb:hesapla-jet', 'sb:hesapla-otopark'])
    expect(hesapla.map((s) => s.adres.tr)).toEqual(['/tr/hesapla', '/tr/hesapla/oda-icin-fan', '/tr/hesapla/hava-perdesi', '/tr/hesapla/jet-fan', '/tr/hesapla/otopark'])
    expect(hesapla.map((s) => s.adres.en)).toEqual(['/en/calculate', '/en/calculate/room-fan', '/en/calculate/air-curtain', '/en/calculate/jet-fan', '/en/calculate/car-park'])
    expect(hesapla[0]?.aciklama.tr).toBe(sozluk('tr')['ha.giris-ust-veri'])
    expect(hesapla[1]?.baslik.tr).toBe('Oda için fan hesabı | ' + sozluk('tr')['ds.genel-kapak-ust'])
    // Otopark: sayfanın kendi başlığı (HS3-103), "{ad} hesabı" kalıbı değil.
    expect(hesapla[4]?.baslik).toEqual({ tr: 'Otopark havalandırması | ' + sozluk('tr')['ds.genel-kapak-ust'], en: 'Car park ventilation | ' + sozluk('en')['ds.genel-kapak-ust'] })
  })

  it('kimlikler benzersiz; her satırın en az bir dilde adresi ve o dilde başlığı var; başlık marka ekiyle biter', () => {
    const satirlar = sabitSayfalar()
    expect(new Set(satirlar.map((s) => s.id)).size).toBe(satirlar.length)
    for (const s of satirlar) {
      expect(s.adres.tr !== null || s.adres.en !== null, s.id).toBe(true)
      for (const dil of ['tr', 'en'] as const) {
        expect(s.baslik[dil] === null, `${s.id}/${dil}: adres ile başlık birlikte var ya da yok`).toBe(s.adres[dil] === null)
        const b = s.baslik[dil]
        if (b !== null) expect(b.endsWith(` | ${sozluk(dil)['ds.genel-kapak-ust']}`), `${s.id}/${dil}: ${b}`).toBe(true)
      }
    }
  })
})
