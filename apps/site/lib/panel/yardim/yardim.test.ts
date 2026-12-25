import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import enYardimJson from '@/i18n/sozluk/panel-yardim.en.json'
import trYardimJson from '@/i18n/sozluk/panel-yardim.tr.json'
import { sozluk } from '@/i18n'
import { DILLER, type Dil } from '@/lib/dil'
import { KURULU_SAYFALAR, PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { panelModulleri } from '@/lib/panel/menu'
import { yardimKurucu } from '@/components/kabuk/panel-ust-serit'
import { ozetle } from '../../../scripts/sozluk-birlestir.mjs'
import { acikEkranKimlikleri, bolumleriDoldur, cozulemeyenYerTutucular, yardimIcerigi, yardimSayfasi, yerTutucuDoldur } from './coz'
import { YARDIM_ESLESMESI } from './eslesme'
import { yardimiKur } from './olustur'
import type { YardimSozlugu } from './tipler'

const tr = trYardimJson as YardimSozlugu
const en = enYardimJson as YardimSozlugu
const KLASOR = path.resolve(__dirname, '../../../i18n/sozluk')
const ozet = JSON.parse(readFileSync(path.join(KLASOR, 'panel-yardim-ozeti.json'), 'utf8')) as {
  sayim: { trSayfa: number; enSayfa: number }
  enEksikSayfalar: string[]
  cikti: Record<string, { sha256: string }>
}

/**
 * Bilinen çözülemeyen yer tutucu istisnaları (dil → anahtar → sebep). Bugün BOŞ: prototipin 32 yer tutucusu iki dilde de birleşik sözlükte var.
 * Satır eklemek bilinçli bir kayıttır (sebep zorunlu); sessizce yutulmaz.
 */
const BILINEN_COZULEMEYEN: Readonly<Record<Dil, Readonly<Record<string, string>>>> = { tr: {}, en: {} }

describe('panel yardım sözlüğü (TSR-279)', () => {
  it('66 TR sayfa kaydı üretilmiş; özet dosyası ve çıktı bayt bayt tutuyor', () => {
    expect(Object.keys(tr)).toHaveLength(66)
    expect(ozet.sayim.trSayfa).toBe(66)
    expect(Object.keys(en)).toHaveLength(ozet.sayim.enSayfa)
    for (const [ad, metin] of [['panel-yardim.tr.json', tr], ['panel-yardim.en.json', en]] as const) {
      const hamMetin = readFileSync(path.join(KLASOR, ad), 'utf8')
      expect(ozetle(hamMetin)).toBe(ozet.cikti[ad]?.sha256)
      expect(hamMetin.startsWith('\uFEFF')).toBe(false)
      expect(hamMetin).not.toContain('\r')
      expect(Object.keys(metin)).toEqual([...Object.keys(metin)].sort())
    }
  })

  it('alt çizgi önekli alan çıktıda yok; EN sayfaları TR sayfalarının alt kümesi; eksik liste özetle tutuyor', () => {
    expect(Object.keys(tr).filter((a) => a.startsWith('_'))).toEqual([])
    for (const anahtar of Object.keys(en)) expect(tr).toHaveProperty([anahtar])
    expect(Object.keys(tr).filter((a) => !(a in en)).sort()).toEqual([...ozet.enEksikSayfalar].sort())
  })

  it('yer tutucular iki dilde birleşik sözlükte çözülür (çözülemeyen yalnız kayıtlı istisna)', () => {
    for (const dil of DILLER) {
      const kaynak = dil === 'en' ? en : tr
      const eksik = cozulemeyenYerTutucular(kaynak, sozluk(dil)).filter((a) => !(a in BILINEN_COZULEMEYEN[dil]))
      expect(eksik, `${dil} çözülemeyen yer tutucu`).toEqual([])
    }
  })

  it('çözülen metinde ham {anahtar} kalmaz; çözülemeyen adım atlanır, ham anahtar göstermez', () => {
    for (const dil of DILLER) {
      for (const bolumler of Object.values(dil === 'en' ? en : tr)) {
        for (const bolum of bolumleriDoldur(bolumler, sozluk(dil))) {
          expect(bolum.baslik).not.toMatch(/\{[a-z][\w-]*\.[\w.-]+\}/)
          for (const adim of bolum.adimlar) expect(adim).not.toMatch(/\{[a-z][\w-]*\.[\w.-]+\}/)
        }
      }
    }
    expect(yerTutucuDoldur('Önce {yok.anahtar} bas', {})).toBeNull()
    expect(yerTutucuDoldur('Önce {a.b} bas', { 'a.b': 'Kaydet' })).toBe('Önce Kaydet bas')
    expect(bolumleriDoldur([{ baslik: 'B', adimlar: ['bir', 'iki {yok.x}', 'üç'] }, { baslik: '{yok.y}', adimlar: ['x'] }], {})).toEqual([{ baslik: 'B', adimlar: ['bir', 'üç'] }])
  })
})

describe('yardım kurucusu', () => {
  it('içerik gelmeden bölüm boş (yd.bos); gelince bölümler, Bütün konular etiketleri ve açılış çağrısı bağlanır', () => {
    const metin = sozluk('tr')
    const bos = yardimKurucu(metin)
    expect(bos.bolumler).toEqual([])
    expect(bos.tum).toEqual([])
    expect(bos.onAc).toBeUndefined()
    expect(bos.bos).toBe(metin['yd.bos'])
    const acildi: string[] = []
    const dolu = yardimKurucu(metin, { bolumler: [{ baslik: 'B', adimlar: ['a'] }], tum: [] }, () => acildi.push('ac'))
    expect(dolu.bolumler).toEqual([{ baslik: 'B', adimlar: ['a'] }])
    dolu.onAc?.()
    expect(acildi).toEqual(['ac'])
    expect([dolu.tumBaslik, dolu.tumAlt, dolu.tumAra, dolu.tumBos, dolu.buSayfa]).toEqual([metin['yd.tum'], metin['yd.tum-alt'], metin['yd.tum-ara'], metin['yd.tum-bos'], metin['yd.bu-sayfa']])
  })
})

describe('menü kimliği ↔ yardım sayfası eşlemesi', () => {
  const acik = new Set(acikEkranKimlikleri(panelModulleri('tr')))

  it('eşlemedeki her kimlik açık bir ekrandır (kurulu sayfa ya da Masa)', () => {
    for (const kimlik of Object.keys(YARDIM_ESLESMESI)) {
      expect(kimlik === 'masa' || Object.hasOwn(KURULU_SAYFALAR, kimlik), kimlik).toBe(true)
      expect(acik.has(kimlik), kimlik).toBe(true)
    }
  })

  it('her bağlı menü yaprağı için bölümler boş değil (TR ve EN)', () => {
    for (const dil of DILLER) {
      for (const kimlik of Object.keys(YARDIM_ESLESMESI)) {
        const icerik = yardimIcerigi({ dil, secili: kimlik, moduller: panelModulleri(dil), sozluk: sozluk(dil), tr, en })
        expect(icerik.bolumler.length, `${dil} ${kimlik}`).toBeGreaterThan(0)
        expect(icerik.bolumler.every((b) => b.baslik !== '' && b.adimlar.length > 0), `${dil} ${kimlik}`).toBe(true)
      }
    }
  })

  it('yardımı olmayan açık ekranda bölüm yok (ekranda yd.bos); bilinmeyen kimlik de boş', () => {
    const yardimsiz = [...acik].filter((k) => !(k in YARDIM_ESLESMESI))
    expect(yardimsiz.length).toBeGreaterThan(0)
    for (const kimlik of yardimsiz) {
      expect(yardimIcerigi({ dil: 'tr', secili: kimlik, moduller: panelModulleri('tr'), sozluk: sozluk('tr'), tr, en }).bolumler, kimlik).toEqual([])
    }
    expect(yardimIcerigi({ dil: 'tr', secili: 'yok-boyle-bir-sey', moduller: panelModulleri('tr'), sozluk: sozluk('tr'), tr, en }).bolumler).toEqual([])
    expect(yardimIcerigi({ dil: 'tr', secili: 'constructor', moduller: panelModulleri('tr'), sozluk: sozluk('tr'), tr, en }).bolumler).toEqual([])
  })

  it('EN\'de kaydı olmayan sayfa TR kaydına düşer (prototip davranışı); iki dilde de yoksa null', () => {
    expect(Object.hasOwn(en, 'panel-urunler')).toBe(false)
    expect(yardimSayfasi('urunler', 'en', tr, en)?.anahtar).toBe('panel-urunler')
    expect(yardimSayfasi('masa', 'en', tr, en)?.bolumler).toBe(en['panel-masa'])
    expect(yardimSayfasi('talepler', 'tr', tr, en)).toBeNull()
  })

  it('"Bütün konular" yalnız açık ekranların yardımı: plan satırı yok, aynı yardım sayfası bir kez, bulunulan sayfa işaretli', () => {
    const icerik = yardimIcerigi({ dil: 'tr', secili: 'site-urunler', moduller: panelModulleri('tr'), sozluk: sozluk('tr'), tr, en })
    const izinli = new Set(Object.values(YARDIM_ESLESMESI).map((e) => e.sablon))
    expect(icerik.tum.length).toBeGreaterThan(0)
    expect(new Set(icerik.tum.map((k) => k.id)).size).toBe(icerik.tum.length)
    for (const konu of icerik.tum) {
      expect(izinli.has(konu.id), konu.id).toBe(true)
      expect(konu.bolumler.length).toBeGreaterThan(0)
    }
    expect(icerik.tum.filter((k) => k.bu).map((k) => k.id)).toEqual(['panel-urunler'])
    // Planlanan (menüde "plan" etiketli) ekranların yardımı listeye girmez: Teklifler yardımı sözlükte var ama ekran açık değil.
    expect(Object.hasOwn(tr, 'panel-teklifler')).toBe(true)
    expect(icerik.tum.some((k) => k.id.startsWith('panel-teklif'))).toBe(false)
  })
})

describe('yardım eylemleri: kapı ayrımı (TSR-279)', () => {
  const kok = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../../..')

  it('yardimiKur ölçüm kökünde de aynı bölümleri kurar; bilinmeyen dil ve kimlik yalnız boş bölüm verir', () => {
    const uretim = yardimiKur('tr', 'urunler')
    const olcum = yardimiKur('tr', 'urunler', PANEL_OLCUM_KOKU)
    expect(olcum.bolumler).toEqual(uretim.bolumler)
    expect(uretim.bolumler.length).toBeGreaterThan(0)
    expect(yardimiKur('xx', 'olmayan-kimlik').bolumler).toEqual([])
    expect(yardimiKur('tr', 'constructor').bolumler).toEqual([])
  })

  it('ölçüm eylemi üretim yetki kapısını içe almaz ve ölçüm kapısıyla başlar; üretim eylemi panelKapisi ile başlar', () => {
    const olcum = readFileSync(path.join(kok, 'lib/panel-olcum/yardim-eylem.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(olcum).not.toMatch(/panelKapisi|lib\/yetki/)
    expect(olcum).toMatch(/export async function panelOlcumYardimiGetir[^\n]*\{\n\s*await panelOlcumKapisi\(\)/)
    const uretim = readFileSync(path.join(kok, 'lib/panel/yardim/eylem.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(uretim).toMatch(/export async function panelYardimiGetir[^\n]*\{\n\s*await panelKapisi\(\)/)
  })
})
