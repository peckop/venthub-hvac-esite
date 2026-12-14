// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { ROTA_TABLOSU, adresCoz } from '@/lib/rota'
import { hamTohum, type HamUc } from '@/lib/rota/ham-tohum'
import type { RotaTuru } from '@/lib/rota/tipler'

import { TUKETEN_OKUMA_BEKLEYEN } from './bekleme'
import { ESLEME_TABLOLARI, tazelemeKarari, type TazelemeKarari } from './esleme'
import { ETIKET_ALANLARI, ETIKET_KURUCUSU, etiketCoz, type EtiketAlani } from './etiket'

/**
 * INV-YENI-SITE-TAZELEME-4 (ALT-261 parça H) · tazeleme eşlik testi (plan §2.11, §5 madde 7):
 *  A. sayfa -> okuduğu tablo -> etiket -> sayfa: tohumdaki HER sayfa için tablo satırı kurulur, eşleme o sayfanın adresini
 *     etiketler; etiketlenen adres rota tablosunda aynı kayda çözülür (beklenen değer ham tohumdan, eşlemenin kendi
 *     çıktısı kanıt sayılmaz; tohumda satır sayısı 0 ise kırmızı).
 *  B. her etiket alanı bir tabloyla üretilir ve her tablo kayıtlı alan üretir (eşlemede ölü alan ya da kayıtsız etiket yok).
 *  C. tüketen okuma: etiket yalnız onu tüketen önbellekli okuma varsa iş görür (rendering-cache-standard.md satır ~141).
 *     URN-193'ten beri katalog yükleyicileri (`lib/services/katalog/yukleyici.ts`) sayfa, liste, gorsel ve ozellik etiketlerini
 *     tüketir; tüketicisi henüz yazılmayan alanlar `bekleme.ts`'te açıkça durur.
 *     Eşik/atlama YOK: liste kaynak koddaki gerçek `etiket.<kurucu>(…)` çağrılarıyla birebir uyuşmalıdır.
 */
const KIRACI = randomUUID()
const ham = hamTohum()

type Kayit = Record<string, unknown>
type TazeleKarari = Extract<TazelemeKarari, { sonuc: 'tazele' }>

const son = (adres: string): string => adres.split('/').at(-1) ?? ''
const taban = (): Kayit => ({ id: randomUUID(), tenant_id: KIRACI, durum: 'yayinda' })

function ekle(sonuc: TazeleKarari, alan: EtiketAlani): string[] {
  return sonuc.etiketler
    .filter((e) => e.alan === alan)
    .map((e) => etiketCoz(e.etiket)?.kimlik ?? '')
    .sort()
}

function sayfaAdresleri(tablo: string, kayit: Kayit): string[] {
  const karar = tazelemeKarari({ type: 'INSERT', table: tablo, record: kayit, old_record: null })
  if (karar.sonuc !== 'tazele') throw new Error(`${tablo}: ${karar.sonuc}`)
  expect(karar.uyarilar, `${tablo} ${String(kayit.kod ?? kayit.sku)}`).toEqual([])
  return ekle(karar, 'sayfa')
}

interface Ornek {
  tur: RotaTuru
  kimlik: string
  tablo: string
  kayit: Kayit
  beklenen: string[]
}

function adresler(uc: HamUc): string[] {
  return [uc.tr, ...(uc.en === null ? [] : [uc.en])].sort()
}

/** Tohumdaki her sayfa için, tablonun taşıyacağı satır (slug alanları adresten ham dize ayırmasıyla çıkarılır). */
function ornekler(): Ornek[] {
  const cikti: Ornek[] = []
  const slugluSatir = (kimlik: string, uc: HamUc): Kayit => ({
    ...taban(),
    kod: kimlik,
    slug_tr: son(uc.tr),
    slug_en: uc.en === null ? null : son(uc.en),
  })
  for (const [kimlik, uc] of Object.entries(ham.kategori)) {
    cikti.push({ tur: 'kategori', kimlik, tablo: 'katalog_kategori', kayit: slugluSatir(kimlik, uc), beklenen: adresler(uc) })
  }
  for (const [kimlik, uc] of Object.entries(ham.aile)) {
    cikti.push({ tur: 'aile', kimlik, tablo: 'katalog_aile', kayit: slugluSatir(kimlik, uc), beklenen: adresler(uc) })
  }
  for (const [kimlik, uc] of Object.entries(ham.aileSayfa)) {
    cikti.push({ tur: 'aileSayfa', kimlik, tablo: 'katalog_ust_aile', kayit: slugluSatir(kimlik, uc), beklenen: adresler(uc) })
  }
  for (const [kimlik, uc] of Object.entries(ham.model)) {
    const sonek = `-p-${kimlik.toLowerCase()}`
    const kes = (adres: string): string => {
      const parca = son(adres)
      if (!parca.endsWith(sonek)) throw new Error(`tohum model adresi "-p-sku" ile bitmiyor: ${kimlik}`)
      return parca.slice(0, -sonek.length)
    }
    const kayit = { ...taban(), sku: kimlik, slug_tr: kes(uc.tr), slug_en: uc.en === null ? null : kes(uc.en) }
    cikti.push({ tur: 'urun', kimlik, tablo: 'katalog_model', kayit, beklenen: adresler(uc) })
  }
  for (const [kimlik, uc] of Object.entries(ham.marka)) {
    if (kimlik === '_liste') continue
    // Marka slug'ı dilden bağımsızdır (/tr/markalar/<m> ↔ /en/brands/<m>): tablo tek `slug` kolonu taşır.
    if (uc.en !== null) expect(son(uc.en), `marka ${kimlik}`).toBe(son(uc.tr))
    cikti.push({ tur: 'marka', kimlik, tablo: 'katalog_marka', kayit: { ...taban(), kod: kimlik, slug: son(uc.tr) }, beklenen: adresler(uc) })
  }
  for (const [kimlik, uc] of Object.entries(ham.rehber)) {
    if (kimlik === '_liste') continue
    cikti.push({ tur: 'rehber', kimlik, tablo: 'icerik_yazi', kayit: slugluSatir(kimlik, uc), beklenen: adresler(uc) })
  }
  for (const [kimlik, uc] of [...Object.entries(ham.uygulama.mekan), ...Object.entries(ham.uygulama.bina)]) {
    cikti.push({ tur: 'uygulama', kimlik, tablo: 'uygulama_alani', kayit: { ...taban(), kod: kimlik, adres_tr: uc.tr, adres_en: uc.en }, beklenen: adresler(uc) })
  }
  return cikti
}

const SAYFA_TURLERI: readonly RotaTuru[] = ['kategori', 'aile', 'aileSayfa', 'urun', 'marka', 'rehber', 'uygulama']

describe('A. sayfa -> tablo -> etiket -> sayfa (tohum, rota tablosu)', () => {
  const tum = ornekler()

  it('tohumda her sayfa türünün satırı var (sayı 0 ise kırmızı)', () => {
    for (const tur of SAYFA_TURLERI) expect(tum.filter((o) => o.tur === tur).length, tur).toBeGreaterThan(0)
  })

  it('her tohum sayfası için eşleme tam o sayfanın adreslerini etiketler (eksik de fazla da kırmızı)', () => {
    for (const o of tum) {
      expect(sayfaAdresleri(o.tablo, o.kayit), `${o.tur}:${o.kimlik}`).toEqual(o.beklenen)
    }
  })

  it('etiketlenen her adres rota tablosunda aynı kayda çözülür (etiket -> sayfa)', () => {
    for (const o of tum) {
      for (const adres of sayfaAdresleri(o.tablo, o.kayit)) {
        const hedef = adresCoz(adres)
        expect(hedef, adres).not.toBeNull()
        expect({ tur: hedef?.tur, kimlik: hedef?.kimlik }, adres).toEqual({ tur: o.tur, kimlik: o.kimlik })
      }
    }
  })

  it('rota tablosundaki her sayfa adresi (yönlenen dahil) eşleme tarafından etiketlenir: tabloda etiketsiz sayfa yok', () => {
    const etiketlenen = new Set(tum.flatMap((o) => sayfaAdresleri(o.tablo, o.kayit)))
    const sayfalar = ROTA_TABLOSU.filter((k) => (SAYFA_TURLERI as readonly string[]).includes(k.tur))
      .flatMap((k) => Object.values(k.adres))
      .filter((a) => a !== '')
    expect(sayfalar.length).toBeGreaterThan(0)
    expect(sayfalar.filter((a) => !etiketlenen.has(a))).toEqual([])
    expect(etiketlenen.size).toBe(new Set(sayfalar).size)
  })

  it('negatif kontrol: tohumda olmayan satırın adresi rota tablosuna çözülmez (yukarıdaki çözüm beklentisi ayırt edicidir)', () => {
    const tohumdaYok = { ...taban(), kod: 'x', slug_tr: 'x', slug_en: 'x' }
    const adres = sayfaAdresleri('katalog_aile', tohumdaYok)
    expect(adres.length).toBe(2)
    for (const a of adres) expect(adresCoz(a)).toBeNull()
  })
})

describe('B. etiket kataloğu: her alan bir tablodan üretilir, her tablo kayıtlı alan üretir', () => {
  const baz = (): Kayit => ({
    id: randomUUID(), tenant_id: KIRACI, durum: 'yayinda', sku: 'VRT-1', kod: 'k', slug_tr: 'a', slug_en: 'a', slug: 'a',
    adres_tr: '/tr/uygulama-alanlari/a', adres_en: '/en/applications/a', model_id: randomUUID(), kategori_id: randomUUID(), key: 'satis_kipi',
  })

  it('tablolar birleşince tam olarak ETIKET_ALANLARI kümesi çıkar', () => {
    const uretilen = new Set<string>()
    for (const tablo of ESLEME_TABLOLARI) {
      const karar = tazelemeKarari({ type: 'INSERT', table: tablo, record: baz(), old_record: null })
      if (karar.sonuc !== 'tazele') throw new Error(`${tablo}: ${karar.sonuc}`)
      for (const e of karar.etiketler) uretilen.add(e.alan)
    }
    expect([...uretilen].sort()).toEqual([...ETIKET_ALANLARI].sort())
  })
})

// ---- C. tüketen okuma taraması -------------------------------------------------------------------------------------

const SITE_KOKU = path.resolve(import.meta.dirname, '..', '..')
const ATLANAN_KLASOR = new Set(['node_modules', '.next', 'tazeleme'])

function kaynakDosyalari(klasor: string): string[] {
  const cikti: string[] = []
  for (const girdi of readdirSync(klasor, { withFileTypes: true })) {
    if (girdi.isDirectory()) {
      if (!ATLANAN_KLASOR.has(girdi.name)) cikti.push(...kaynakDosyalari(path.join(klasor, girdi.name)))
    } else if (/\.(ts|tsx)$/.test(girdi.name) && !/\.test\.(ts|tsx)$/.test(girdi.name) && !girdi.name.endsWith('.d.ts')) {
      cikti.push(path.join(klasor, girdi.name))
    }
  }
  return cikti
}

/** `etiket.<kurucu>(…)` ÇAĞRILARI (AST): yorum, dize ve yalnız anma sayılmaz. */
function tuketilenAlanlar(kaynak: string, dosyaAdi: string): Set<EtiketAlani> {
  const kurucudanAlana = new Map<string, EtiketAlani>(
    (Object.entries(ETIKET_KURUCUSU) as Array<[EtiketAlani, string]>).map(([alan, kurucu]) => [kurucu, alan]),
  )
  const kok = ts.createSourceFile(dosyaAdi, kaynak, ts.ScriptTarget.Latest, true, dosyaAdi.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const bulunan = new Set<EtiketAlani>()
  const gez = (dugum: ts.Node): void => {
    if (
      ts.isCallExpression(dugum) &&
      ts.isPropertyAccessExpression(dugum.expression) &&
      ts.isIdentifier(dugum.expression.expression) &&
      dugum.expression.expression.text === 'etiket'
    ) {
      const alan = kurucudanAlana.get(dugum.expression.name.text)
      if (alan !== undefined) bulunan.add(alan)
    }
    ts.forEachChild(dugum, gez)
  }
  gez(kok)
  return bulunan
}

describe('C. tüketen okuma taraması (AST)', () => {
  it('tarayıcı gerçek çağrıyı bulur; yorumda ya da dizede bırakılmış çağrıyı SAYMAZ (gerçek çağrı silinip yorum kalırsa kırmızı)', () => {
    expect([...tuketilenAlanlar("const t = etiket.fiyat(k, 'tr', id)", 'a.ts')]).toEqual(['fiyat'])
    expect([...tuketilenAlanlar("const t = etiket.vitrinAyari(k, 'tr')", 'a.ts')]).toEqual(['vitrin-ayari'])
    expect([...tuketilenAlanlar("// const t = etiket.fiyat(k, 'tr', id)\nconst x = 1", 'a.ts')]).toEqual([])
    expect([...tuketilenAlanlar("/* etiket.liste(k, 'tr', 'urun') */ const m = \"etiket.sayfa(a)\"", 'a.ts')]).toEqual([])
    expect([...tuketilenAlanlar('const f = etiket.fiyat', 'a.ts')]).toEqual([]) // çağrı değil, yalnız anma
    expect([...tuketilenAlanlar("const t = baskaEtiket.fiyat(k)", 'a.ts')]).toEqual([])
    expect([...tuketilenAlanlar("export const C = () => <a title={etiket.sss(k, 'tr')} />", 'a.tsx')]).toEqual(['sss'])
  })

  const dosyalar = kaynakDosyalari(SITE_KOKU)
  const tuketen = new Set<EtiketAlani>()
  for (const dosya of dosyalar) for (const alan of tuketilenAlanlar(readFileSync(dosya, 'utf8'), dosya)) tuketen.add(alan)
  const bekleyen = new Set<string>(Object.keys(TUKETEN_OKUMA_BEKLEYEN))
  const tuketenYok = ETIKET_ALANLARI.filter((a) => !tuketen.has(a))

  it('uygulama kaynağı taranıyor (tazeleme ve test dışı dosya var)', () => {
    expect(dosyalar.length).toBeGreaterThan(5)
    expect(dosyalar.every((d) => !d.includes(`${path.sep}tazeleme${path.sep}`))).toBe(true)
  })

  it('bekleme listesi yalnız bilinen alanları içerir', () => {
    for (const alan of bekleyen) expect(ETIKET_ALANLARI as readonly string[]).toContain(alan)
  })

  it(`bekleme listesi (tüketen okuma yazılmadı): ${tuketenYok.join(', ') || '—'}`, () => {
    // Tüketen okuma olmayan her alan listede (sessiz no-op etiket yok) ...
    expect(tuketenYok.filter((a) => !bekleyen.has(a)), 'tüketicisi yok ama bekleme listesinde değil').toEqual([])
    // ... ve tüketicisi yazılan alan listeden çıkarılmış olmalı (liste bayatlamasın).
    expect([...tuketen].filter((a) => bekleyen.has(a)), 'tüketicisi var ama hâlâ bekleme listesinde').toEqual([])
  })
})
