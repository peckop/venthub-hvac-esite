/**
 * KATALOG · İçerik eğrisi → UnoPIM aktarım planı (KTL-137): saf kurallar + CLI önkoşulları. Hiçbir yere yazmaz.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import {
  aileAdi,
  BEKLEYEN_AILELER,
  ciftKayitlariBirlestir,
  enYuksekKademe,
  noktaHatasi,
  noktaTemizle,
  ozet,
  planSatirlari as planHam,
  pqMetni,
} from '../egri-aktar-kurallar.mjs'

type Satir = { sku: string | null; durum: string; neden?: string | null; aile: string; dosya: string; pq_curve?: string; onceki_uc_fark_yuzde?: number | null; pq_curves?: unknown[]; sayfa_duzeltme?: Array<Record<string, string>> | null }
const planSatirlari = (d: string, v: unknown, b: (a: string) => { sku: string; onceki?: string } | undefined, y: unknown[] = []) => planHam(d, v, b, y) as Satir[]
const BETIK = join(__dirname, '..', 'egri-aktar.mjs')
const gecici = mkdtempSync(join(tmpdir(), 'egri-aktar-'))
afterAll(() => rmSync(gecici, { recursive: true, force: true }))

const veri = (egri: Record<string, unknown>, kaynak: Record<string, unknown> = {}) => ({ egri, kaynak, egriBilgi: { kalite: 'B', basinc_turu: 'statik', yontem: 'foy_olcum' } })
const bul = (var_: string[]) => (a: string) => (var_.includes(a) ? { sku: `VRT-${a}`, onceki: '[[0, 100], [50, 50], [100, 0]]' } : undefined)
const kademe = (pq: number[][], adi = 'tek hız') => ({ ad: { tr: adi, en: adi }, pq })

describe('noktaHatasi', () => {
  it('geçerli diziyi kabul eder', () => expect(noktaHatasi([[0, 10], [5, 8], [9, 0]])).toBeNull())
  it('3 noktadan azını reddeder', () => expect(noktaHatasi([[0, 1], [1, 0]])).toMatch(/yalnız 2/))
  it('azalan q ve negatif değeri reddeder', () => {
    expect(noktaHatasi([[0, 10], [5, 8], [3, 0]])).toBe('q azalıyor')
    expect(noktaHatasi([[0, 10], [5, -1], [9, 0]])).toBe('negatif değer')
  })
  it('sayı olmayanı ve dizi olmayanı reddeder', () => {
    expect(noktaHatasi([[0, 10], ['a', 8], [9, 0]])).toMatch(/sayı çifti/)
    expect(noktaHatasi(null)).toBe('dizi değil')
  })
})

describe('noktaTemizle', () => {
  it('Pmax %3 içindeki negatif basıncı ve q=-1 taşmasını sıfırlar, nokta eklemez', () => {
    const t = noktaTemizle([[-1, 100], [50, 60], [90, -1.5]])
    expect(t.pq).toEqual([[0, 100], [50, 60], [90, 0]])
    expect(t.pq).toHaveLength(3)
    expect(t.notlar).toHaveLength(2)
  })
  it('eşiği aşan negatif değere dokunmaz (geçersiz kalır)', () => {
    const t = noktaTemizle([[0, 100], [50, 60], [90, -10]])
    expect(t.pq[2]).toEqual([90, -10])
    expect(noktaHatasi(t.pq)).toBe('negatif değer')
  })
})

describe('pqMetni · enYuksekKademe', () => {
  it('UnoPIM mevcut biçimiyle aynı ayraçlar', () => expect(pqMetni([[0, 750], [3860, 420], [7720, 0]])).toBe('[[0, 750], [3860, 420], [7720, 0]]'))
  it('en büyük debi ucunu seçer, eşitse en büyük başlangıç basıncını', () => {
    const a = { pq: [[0, 50], [10, 0]] }
    const b = { pq: [[0, 80], [10, 0]] }
    const c = { pq: [[0, 40], [20, 0]] }
    expect(enYuksekKademe([a, b])).toBe(b)
    expect(enYuksekKademe([a, b, c])).toBe(c)
  })
})

describe('planSatirlari', () => {
  const dosya = 'quadro-evo-veri-2026-10-15.json'
  it('aile adını dosya adından çıkarır', () => expect(aileAdi(dosya)).toBe('quadro-evo'))

  it('hazır satır: etiket kitapcik_grafik, kademeler korunur, önceki uç farkı hesaplanır', () => {
    const s = planSatirlari(dosya, veri({ '111': [kademe([[0, 100], [60, 40], [120, 0]], 'düşük'), kademe([[0, 200], [100, 80], [200, 0]], 'yüksek')] }), bul(['111']))
    expect(s).toHaveLength(1)
    expect(s[0]).toMatchObject({ sku: 'VRT-111', durum: 'hazir', pq_curve_kaynak: 'kitapcik_grafik', kademe_sayisi: 2, dogrulama: 'aile-ornegi' })
    expect(s[0].pq_curve).toBe('[[0, 200], [100, 80], [200, 0]]')
    expect(s[0].onceki_uc_fark_yuzde).toBe(100)
    expect(s[0].pq_curves).toHaveLength(2)
  })

  it('kod-eğri karışması şüpheli SKU bekliyor olur; 164034 aileleri artık beklemez', () => {
    const s = planSatirlari('lineo-es-veri-2026-10-16.json', veri({ '17179': [kademe([[0, 100], [60, 40], [120, 0]])], '17180': [kademe([[0, 100], [60, 40], [120, 0]])] }), bul(['17179', '17180']))
    expect(s.find((x) => x.sku === 'VRT-17179')).toMatchObject({ durum: 'bekliyor' })
    expect(s.find((x) => x.sku === 'VRT-17179')?.neden).toMatch(/^kod-egri-supheli/)
    expect(s.find((x) => x.sku === 'VRT-17180')?.durum).toBe('hazir')
    for (const a of ['vorticel-elp', 'vorticel-mhp', 'vorticel-ehp', 'vorticel-ehp-es', 'vorticent-crc-a', 'vorticent-crc-r']) expect(BEKLEYEN_AILELER).not.toHaveProperty(a)
  })

  it('UnoPIM\'de olmayan SKU unopimde-yok olur', () => {
    const s = planSatirlari(dosya, veri({ '999': [kademe([[0, 1], [1, 1], [2, 0]])] }), bul([]))
    expect(s[0]).toMatchObject({ sku: null, durum: 'unopimde-yok' })
  })

  it('bozuk nokta dizisi gecersiz olur ve nedeni yazılır', () => {
    const s = planSatirlari(dosya, veri({ '111': [kademe([[0, 1], [5, 0]])] }), bul(['111']))
    expect(s[0].durum).toBe('gecersiz')
    expect(s[0].neden).toMatch(/yalnız 2 nokta/)
  })

  it('boş kademe listesi gecersiz olur', () => {
    expect(planSatirlari(dosya, veri({ '111': [] }), bul(['111']))[0].durum).toBe('gecersiz')
  })

  it('doğrulamada elenen ailenin satırları bekliyor olur ve yazıma girmez', () => {
    for (const aile of Object.keys(BEKLEYEN_AILELER)) {
      const s = planSatirlari(`${aile}-veri-2026-10-16.json`, veri({ '111': [kademe([[0, 9], [5, 5], [9, 0]])] }), bul(['111']))
      expect(s[0].durum).toBe('bekliyor')
      expect(s[0].neden).toBeTruthy()
    }
  })

  it('doğrulanmış yanlış sayfa atıfı satıra düzeltme olarak eklenir', () => {
    const s = planSatirlari('torrette-tr-ed-veri-2026-10-16.json', veri({ '111': [kademe([[0, 9], [5, 5], [9, 0]])] }), bul(['111']))
    expect(s[0].sayfa_duzeltme?.[0]).toMatchObject({ eski: 's.56', yeni: 's.140' })
  })

  it('egri alanı olmayan dosyadan satır üretmez', () => expect(planSatirlari('air-door-veri-2026-10-16.json', { D: {} }, bul([]))).toEqual([]))
})

describe('ciftKayitlariBirlestir · ozet', () => {
  const sat = (dosya: string, pq: string) => ({ sku: 'VRT-1', dosya, aile: aileAdi(dosya), durum: 'hazir', pq_curve: pq, onceki_pq_curve: null, onceki_uc_fark_yuzde: null })
  it('aynı SKU aynı eğriyle iki dosyada: tek satır kalır', () => {
    const r = ciftKayitlariBirlestir([sat('a-veri-2026-10-16.json', '[[0, 1]]'), sat('b-veri-2026-10-16.json', '[[0, 1]]')])
    expect(r.satirlar).toHaveLength(1)
    expect(r.ciftSkular).toEqual([])
  })
  it('aynı SKU farklı eğriyle: ikisi de cift-kayit olur', () => {
    const r = ciftKayitlariBirlestir([sat('a-veri-2026-10-16.json', '[[0, 1]]'), sat('b-veri-2026-10-16.json', '[[0, 2]]')])
    expect(r.satirlar.map((s: Satir) => s.durum)).toEqual(['cift-kayit', 'cift-kayit'])
    expect(r.ciftSkular).toEqual(['VRT-1'])
  })
  it('özet durum ve aile sayar', () => {
    const o = ozet([sat('a-veri-2026-10-16.json', 'x'), { ...sat('a-veri-2026-10-16.json', 'y'), durum: 'bekliyor' }])
    expect(o.toplam).toBe(2)
    expect(o.durum).toEqual({ hazir: 1, bekliyor: 1 })
  })
})

describe('yeniden okuma (elenen aileyi kurtarır)', () => {
  const yeniOkuma = { aile: 'vorticel-mp', kaynak: 'industrial_Ventilation.pdf s.27', urunler: { '111': { kademe: 'tek hız', guven: 'B', not: 'eksen üst kenarında', pq: [[900, 150], [1500, 90], [2001, 0]] } } }
  const dosya = 'vorticel-mp-veri-2026-10-16.json'
  const eskiVeri = veri({ '111': [kademe([[0, 285], [1500, 200], [3550, 0]])], '112': [kademe([[0, 50], [10, 30], [20, 0]])] })

  it('yeniden okuması olan ürün hazır olur ve İçerik eğrisinin yerine geçer', () => {
    const s = planSatirlari(dosya, eskiVeri, bul(['111', '112']), [yeniOkuma])
    const a = s.find((x) => x.sku === 'VRT-111')!
    expect(a.durum).toBe('hazir')
    expect(a.pq_curve).toBe('[[900, 150], [1500, 90], [2001, 0]]')
    expect(a).toMatchObject({ dogrulama: 'yeniden-okundu', yeniden_okuma_guveni: 'B' })
  })
  it('yeniden okuması olmayan kardeş bekliyor kalır', () => {
    const s = planSatirlari(dosya, eskiVeri, bul(['111', '112']), [yeniOkuma])
    expect(s.find((x) => x.sku === 'VRT-112')!.durum).toBe('bekliyor')
  })
  it('çok kademeli yeniden okumada en yüksek hız pq_curve olur, kademeler korunur', () => {
    const cok = { ...yeniOkuma, urunler: { '111': { guven: 'A', kademeler: [{ kademe: 'en düşük', pq: [[0, 50], [50, 20], [100, 0]] }, { kademe: 'en yüksek', pq: [[0, 200], [100, 80], [200, 0]] }] } } }
    const a = planSatirlari(dosya, eskiVeri, bul(['111']), [cok])[0]
    expect(a.durum).toBe('hazir')
    expect(a.pq_curve).toBe('[[0, 200], [100, 80], [200, 0]]')
    expect(a.pq_curves).toHaveLength(2)
  })
  it('yeniden okumada bozuk nokta dizisi gecersiz olur', () => {
    const bozuk = { ...yeniOkuma, urunler: { '111': { kademe: 'tek hız', pq: [[5, 1], [3, 0]] } } }
    expect(planSatirlari(dosya, eskiVeri, bul(['111']), [bozuk])[0].durum).toBe('gecersiz')
  })
})

describe('CLI egri-aktar.mjs', () => {
  const calistir = (args: string[]) => {
    try {
      return { kod: 0, out: execFileSync(process.execPath, [BETIK, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }
    } catch (e) {
      const h = e as { status: number; stdout: string; stderr: string }
      return { kod: h.status, out: h.stdout + h.stderr }
    }
  }
  it('zorunlu argüman yoksa 2 ile çıkar', () => expect(calistir([]).kod).toBe(2))
  it('olmayan klasörde 2 ile çıkar', () => {
    const skular = join(gecici, 'skular.json')
    writeFileSync(skular, '{}')
    expect(calistir(['--icerik', join(gecici, 'yok'), '--unopim-skular', skular]).kod).toBe(2)
  })
  it('bozuk SKU listesinde 2 ile çıkar', () => {
    const skular = join(gecici, 'bozuk.json')
    writeFileSync(skular, '{')
    expect(calistir(['--icerik', gecici, '--unopim-skular', skular]).kod).toBe(2)
  })
  it('uçtan uca: kuru koşu plan üretir, hiçbir şey yazmaz (cikti verilmezse)', () => {
    const dizin = mkdtempSync(join(gecici, 'ic-'))
    writeFileSync(join(dizin, 'quadro-evo-veri-2026-10-15.json'), JSON.stringify(veri({ '111': [kademe([[0, 100], [60, 40], [120, 0]])] })))
    writeFileSync(join(dizin, 'bozuk-veri-2026-10-15.json'), '{')
    const skular = join(gecici, 's2.json')
    writeFileSync(skular, JSON.stringify({ 'VRT-111': {} }))
    const r = calistir(['--icerik', dizin, '--unopim-skular', skular])
    expect(r.kod).toBe(0)
    const o = JSON.parse(r.out)
    expect(o.durum).toEqual({ hazir: 1 })
    expect(o.bozuk_dosya).toBe(1)
  })
})
