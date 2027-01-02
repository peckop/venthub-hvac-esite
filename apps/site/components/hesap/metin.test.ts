// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { FORM_HATA_ANAHTARLARI } from '@/lib/hesap/form-dogrulama'
import { HESAP_HATA_ANAHTARLARI } from '@/lib/hesap/ortak'
import { hesapMetniDilden } from './dilden-metin'
import { HESAP_ANAHTARLARI, HESAP_EK_ANAHTARLAR, HESAP_HAZIR_ANAHTARLAR, hesapMetni } from './metin'

/**
 * Hesabım ekranlarının sözlük köprüsü (STS-27): her anahtar iki dilde dolu, servislerin ve formların her hata anahtarı kümede,
 * bileşenlerin kullandığı her anahtar kümede (kümede olmayan anahtar ekranda `⟦anahtar⟧` görünürdü). Beklenen değerler elle yazılmıştır.
 */

const BU_DIZIN = path.dirname(fileURLToPath(import.meta.url))

describe('hesapMetniDilden · yalnız hesabım anahtarları, iki dilde dolu', () => {
  it.each(['tr', 'en'] as const)('%s: kümedeki her anahtar dolu ve anahtarın kendisi değil; fazladan anahtar yok', (dil) => {
    const metin = hesapMetniDilden(dil)
    expect(Object.keys(metin).sort()).toEqual([...HESAP_ANAHTARLARI].sort())
    for (const anahtar of HESAP_ANAHTARLARI) {
      expect(metin[anahtar]?.trim(), `${dil} ${anahtar}`).toBeTruthy()
      expect(metin[anahtar], `${dil} ${anahtar}: anahtarın kendisi görünür`).not.toBe(anahtar)
      expect(metin[anahtar], `${dil} ${anahtar}`).toBe(sozluk(dil)[anahtar])
    }
  })

  it('tam sözlük taşınmaz: yalnız hesap ekranlarının anahtarları (250 altı), sözlüğün kırkta biri bile değil', () => {
    expect(Object.keys(hesapMetniDilden('tr')).length).toBeLessThan(250)
  })

  it('anahtar kümesinde yineleme yok; HAZIR ve EK kümeleri ayrık', () => {
    expect(new Set(HESAP_ANAHTARLARI).size).toBe(HESAP_ANAHTARLARI.length)
    expect(HESAP_HAZIR_ANAHTARLAR.filter((a) => (HESAP_EK_ANAHTARLAR as readonly string[]).includes(a))).toEqual([])
    expect(HESAP_EK_ANAHTARLAR.every((a) => a.startsWith('hesap.'))).toBe(true)
    expect(HESAP_HAZIR_ANAHTARLAR.some((a) => a.startsWith('hesap.'))).toBe(false)
  })
})

describe('hesapMetni · eksik çeviri sessiz kalmaz', () => {
  it('anahtar yoksa ya da boşsa ⟦anahtar⟧ döner', () => {
    expect(hesapMetni({}, 'hs.sil')).toBe('⟦hs.sil⟧')
    expect(hesapMetni({ 'hs.sil': '   ' }, 'hs.sil')).toBe('⟦hs.sil⟧')
    expect(hesapMetni({ 'hs.sil': 'Sil' }, 'hs.sil')).toBe('Sil')
  })
})

describe('hata anahtarları kümededir (servis sonucu ve form doğrulaması ekranda ⟦anahtar⟧ olmaz)', () => {
  it('HESAP_HATA_ANAHTARLARI (lib/hesap/ortak.ts) değerlerinin hepsi kümede', () => {
    for (const anahtar of Object.values(HESAP_HATA_ANAHTARLARI)) expect(HESAP_ANAHTARLARI as readonly string[], anahtar).toContain(anahtar)
  })

  it('FORM_HATA_ANAHTARLARI (lib/hesap/form-dogrulama.ts) değerlerinin hepsi kümede', () => {
    for (const anahtar of Object.values(FORM_HATA_ANAHTARLARI)) expect(HESAP_ANAHTARLARI as readonly string[], anahtar).toContain(anahtar)
  })

  it('servis hata anahtarları ve form hata anahtarları site-ek önekiyle yazılı: hesap.* ya da hazır zorunlu metni', () => {
    expect(HESAP_EK_ANAHTARLAR).toEqual(expect.arrayContaining([...Object.values(HESAP_HATA_ANAHTARLARI)]))
    expect(HESAP_HAZIR_ANAHTARLAR).toContain(FORM_HATA_ANAHTARLARI.zorunlu)
    expect(HESAP_HAZIR_ANAHTARLAR).toContain(FORM_HATA_ANAHTARLARI.tckn)
    expect(HESAP_EK_ANAHTARLAR).toEqual(
      expect.arrayContaining([FORM_HATA_ANAHTARLARI.ulke, FORM_HATA_ANAHTARLARI.turAd, FORM_HATA_ANAHTARLARI.uzun, FORM_HATA_ANAHTARLARI.vkn]),
    )
  })
})

describe('bileşenlerin kullandığı her anahtar kümededir', () => {
  const kaynaklar = readdirSync(BU_DIZIN)
    .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad) && ad !== 'metin.ts')
    .map((ad) => ({ ad, metin: readFileSync(path.join(BU_DIZIN, ad), 'utf8') }))

  it('kaynak dosyaları bulundu (tarama kendini boşa geçemez)', () => {
    expect(kaynaklar.length).toBeGreaterThan(3)
  })

  it("m('...') çağrılarındaki anahtarların hepsi HESAP_ANAHTARLARI içinde", () => {
    const kume = new Set<string>(HESAP_ANAHTARLARI)
    const bilinmeyen: string[] = []
    let toplam = 0
    for (const { ad, metin } of kaynaklar) {
      for (const eslesme of metin.matchAll(/\bm\('([^']+)'\)/g)) {
        toplam += 1
        const anahtar = eslesme[1] ?? ''
        if (!kume.has(anahtar)) bilinmeyen.push(`${ad}: ${anahtar}`)
      }
    }
    expect(toplam, 'hiç m(...) çağrısı bulunamadı: tarama boş').toBeGreaterThan(20)
    expect(bilinmeyen).toEqual([])
  })

  it('küme tam kullanılır: kümedeki her anahtar bir bileşende geçer ya da koddan dinamik üretilir (öksüz anahtar taşınmaz)', () => {
    const birlesik = kaynaklar.map((k) => k.metin).join('\n')
    // Servis ve doğrulama sonuçları anahtarı DEĞER olarak taşır (`m(sonuc.sozlukAnahtari)`): bileşende düz yazı olarak geçmezler.
    const dinamik = new Set<string>([...Object.values(HESAP_HATA_ANAHTARLARI), ...Object.values(FORM_HATA_ANAHTARLARI)])
    const kullanilmayan = HESAP_ANAHTARLARI.filter((a) => !dinamik.has(a) && !birlesik.includes(`'${a}'`))
    expect(kullanilmayan).toEqual([])
  })
})
