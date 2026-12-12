// @vitest-environment node
/**
 * URN-188 D5 — adres.json tohumunun SAF üreticisi (`adres-tohum.mjs`) ölçülür. Ağ ve veritabanı yok.
 *
 * Beklenen değerler üretici koddan DEĞİL üç bağımsız kaynaktan gelir:
 *   · adres.json'un kendisi (sayılar, adresler, kimlikler),
 *   · M1 migration metni (zorunlu kolonlar, kompozit FK'ler, slug deseni),
 *   · M2 migration metni (paket yazıcının yazabildiği kolonlar: katalog_tablo_kurali).
 * Üretici bunlardan birine uymazsa test kırmızıdır; üretici kendi çıktısını beklenen değer yapmaz.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { tohumSatirlari } from './adres-tohum.mjs'

/** Vitest depo kökünden koşar (golge-kurucu.test.ts aynı kalıbı kullanır). */
const KOK = process.cwd()
/** Windows CRLF checkout'unda satır sonu `\r` regex'leri bozar: LF'ye çevrilir. */
const oku = (goreli) => readFileSync(join(KOK, goreli), 'utf8').replace(/\r\n/g, '\n')
const adresJson = () => JSON.parse(oku('apps/site/lib/rota/tohum/adres.json'))
const M1 = oku('supabase/migrations/20261208090000_katalog_tablolari_m1.sql')
const M2 = oku('supabase/migrations/20261208120000_katalog_yukle_m2.sql')

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const SKU = /^[A-Z0-9-]+$/

/** M1 `create table` gövdesini döndürür. */
function tabloGovdesi(tablo) {
  const m = new RegExp(`create table if not exists public\\.${tablo} \\(([\\s\\S]*?)\\n\\);`).exec(M1)
  if (m === null) throw new Error(`M1'de tablo yok: ${tablo}`)
  return m[1]
}

/** M1'den: NOT NULL olup varsayılanı olmayan kolonlar (kiracı hariç; kimlik varsayılanlı olduğundan zaten dışarıda). */
function zorunluKolonlar(tablo) {
  const kolonlar = []
  for (const satir of tabloGovdesi(tablo).split('\n')) {
    const m = /^ {2}([a-z_]+) (\S+)(.*?),?$/.exec(satir)
    if (m === null || m[1] === 'constraint') continue
    if (/not null/.test(m[3]) && !/default/.test(m[3]) && !/primary key/.test(m[3]) && m[1] !== 'tenant_id') kolonlar.push(m[1])
  }
  return kolonlar
}

/** M1'den: ebeveyn tabloya bağlanan kolonlar (kompozit FK'nin kiracı dışındaki SON kolonu) -> ebeveyn tablo. */
function fkKolonlari(tablo) {
  const harita = {}
  const re = /foreign key \(([^)]*)\) references public\.(\w+) \(/g
  for (const m of tabloGovdesi(tablo).matchAll(re)) {
    if (m[2] === 'tenants') continue
    const kolonlar = m[1].split(',').map((k) => k.trim()).filter((k) => k !== 'tenant_id')
    harita[kolonlar.at(-1)] = m[2]
  }
  return harita
}

/** M2 katalog_tablo_kurali: PAKET yazıcının yazabildiği kolonlar. */
function paketKolonlari(tablo) {
  const m = new RegExp(`\\('${tablo}',\\s*'[^']*',\\s*'([^']*)'`).exec(M2)
  if (m === null) throw new Error(`M2 kuralında tablo yok: ${tablo}`)
  return m[1].split(',')
}

const TABLOLAR = ['katalog_marka', 'katalog_kategori', 'katalog_kategori_baglanti', 'katalog_ust_aile', 'katalog_aile', 'katalog_model']
const satirlarDe = (cikti, tablo) => cikti.adimlar.filter((a) => a.tablo === tablo).flatMap((a) => a.satirlar)

describe('adres-tohum — saf üretici', () => {
  it('adres.json sayıları satır sayısına çevrilir (kategori +1 yer tutucu, model -1 aile\'siz)', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    const markaN = Object.keys(a.marka).filter((k) => k !== '_liste').length
    // Bağımsız beklenti: dosyanın kendi `_sayim` alanı ile aynı kaynak çiftlenir (üretici sayısına bakılmaz).
    expect(a._sayim).toMatchObject({ kategori: 33, aileSayfa: 17, seri: 104, model: 1165, marka: 7 })
    expect(markaN).toBe(7)
    expect(satirlarDe(c, 'katalog_marka')).toHaveLength(markaN)
    expect(satirlarDe(c, 'katalog_kategori')).toHaveLength(Object.keys(a.kategori).length + 1)
    expect(satirlarDe(c, 'katalog_ust_aile')).toHaveLength(Object.keys(a.aileSayfa).length)
    expect(satirlarDe(c, 'katalog_aile')).toHaveLength(Object.keys(a.aile).length)
    const aileSiz = Object.keys(a.model).filter((k) => !a.model[k].aile)
    expect(aileSiz).toEqual(['SEA-61102010'])
    expect(satirlarDe(c, 'katalog_model')).toHaveLength(Object.keys(a.model).length - aileSiz.length)
    expect(c.rapor.atlanan.filter((x) => x.tablo === 'katalog_model').map((x) => x.anahtar)).toEqual(aileSiz)
  })

  it('tablo sırası FK\'ye uygun: her ebeveyn, onu işaret eden satırdan ÖNCEKİ adımda (kaynak: M1 FK metni)', () => {
    const c = tohumSatirlari(adresJson())
    const bilinen = {}
    for (const adim of c.adimlar) {
      expect(TABLOLAR).toContain(adim.tablo)
      const fk = fkKolonlari(adim.tablo)
      for (const satir of adim.satirlar) {
        for (const [kolon, deger] of Object.entries(satir)) {
          if (kolon in fk) {
            expect(deger, `${adim.tablo}.${kolon}`).toMatchObject({ $ref: fk[kolon] })
            const [anahtar] = deger.anahtar
            expect(bilinen[fk[kolon]]?.has(anahtar), `${adim.tablo}.${kolon} -> ${fk[kolon]}:${anahtar} önceki adımda yok`).toBe(true)
          } else {
            expect(deger, `${adim.tablo}.${kolon} FK değil ama atıf taşıyor`).not.toHaveProperty('$ref')
          }
        }
      }
      bilinen[adim.tablo] ??= new Set()
      for (const satir of adim.satirlar) bilinen[adim.tablo].add(satir.kod ?? satir.sku)
    }
    // Tablo sırası ayrıca ebeveyn -> çocuk topolojisine uyar.
    const ilk = (t) => c.adimlar.findIndex((a) => a.tablo === t)
    expect(ilk('katalog_marka')).toBeLessThan(ilk('katalog_ust_aile'))
    expect(ilk('katalog_ust_aile')).toBeLessThan(ilk('katalog_aile'))
    expect(ilk('katalog_kategori')).toBeLessThan(ilk('katalog_aile'))
    expect(ilk('katalog_aile')).toBeLessThan(ilk('katalog_model'))
    expect(ilk('katalog_kategori')).toBeLessThan(ilk('katalog_kategori_baglanti'))
  })

  it('kendine bağlı kategori: kademe 2 satırları kademe 1 satırlarından SONRAKİ adımda, kademe = ebeveyn + 1', () => {
    const c = tohumSatirlari(adresJson())
    const adimlar = c.adimlar.filter((a) => a.tablo === 'katalog_kategori')
    expect(adimlar.length).toBeGreaterThanOrEqual(2)
    const kademeSira = adimlar.map((a) => new Set(a.satirlar.map((s) => s.kademe)))
    for (const kume of kademeSira) expect(kume.size).toBe(1)
    const siralar = kademeSira.map((k) => [...k][0])
    expect(siralar).toEqual([...siralar].sort((x, y) => x - y))
    const kademeDe = new Map(satirlarDe(c, 'katalog_kategori').map((s) => [s.kod, s.kademe]))
    for (const s of satirlarDe(c, 'katalog_kategori')) {
      if (s.kademe === 1) expect(s).not.toHaveProperty('ust_id')
      else expect(kademeDe.get(s.ust_id.anahtar[0])).toBe(s.kademe - 1)
    }
  })

  it('her satır M1\'in zorunlu kolonlarını taşır (adres.json\'dan gelmeyen yer tutucular dahil)', () => {
    const c = tohumSatirlari(adresJson())
    for (const adim of c.adimlar) {
      const zorunlu = zorunluKolonlar(adim.tablo)
      expect(zorunlu.length).toBeGreaterThan(0)
      for (const satir of adim.satirlar) {
        for (const kolon of zorunlu) {
          const slugBaslik = adim.tablo === 'katalog_kategori' && satir.baslik === true && (kolon === 'slug_tr' || kolon === 'slug_en')
          if (slugBaslik) continue
          expect(satir[kolon], `${adim.tablo} ${String(satir.kod ?? satir.sku)} ${kolon}`).toBeDefined()
          expect(satir[kolon]).not.toBeNull()
          if (typeof satir[kolon] === 'string') expect(satir[kolon].trim()).not.toBe('')
        }
      }
    }
  })

  it('satır kolonları paket yazıcının kümesinde: durum, sira, id, tenant_id YOK (kaynak: M2 katalog_tablo_kurali)', () => {
    const c = tohumSatirlari(adresJson())
    for (const adim of c.adimlar) {
      const izinli = new Set(paketKolonlari(adim.tablo))
      for (const satir of adim.satirlar) {
        for (const kolon of Object.keys(satir)) expect(izinli.has(kolon), `${adim.tablo}.${kolon} paket kolonu değil`).toBe(true)
        for (const yasak of ['id', 'tenant_id', 'durum', 'sira', 'created_at', 'updated_at']) expect(satir).not.toHaveProperty(yasak)
      }
    }
  })

  it('satırlarda null ve undefined yok: bilinmeyen kolon HİÇ yazılmaz (uydurma alan yok)', () => {
    const c = tohumSatirlari(adresJson())
    for (const adim of c.adimlar) {
      for (const satir of adim.satirlar) {
        for (const [kolon, deger] of Object.entries(satir)) {
          expect(deger, `${adim.tablo}.${kolon}`).not.toBeNull()
          expect(deger, `${adim.tablo}.${kolon}`).not.toBeUndefined()
        }
      }
    }
  })

  it('slug\'lar geçerli ve adresten geri üretilir: /<dil>/<bölüm>/<slug>[-p-<sku>] (lib/rota A1-A3)', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    for (const m of satirlarDe(c, 'katalog_marka')) {
      expect(m.slug).toMatch(SLUG)
      expect(a.marka[m.kod].tr).toBe(`/tr/markalar/${m.slug}`)
      expect(a.marka[m.kod].en).toBe(`/en/brands/${m.slug}`)
    }
    for (const k of satirlarDe(c, 'katalog_kategori')) {
      if (k.baslik === true) continue
      expect(k.slug_tr).toMatch(SLUG)
      expect(k.slug_en).toMatch(SLUG)
      expect(a.kategori[k.kod].tr).toBe(`/tr/urunler/${k.slug_tr}`)
      expect(a.kategori[k.kod].en).toBe(`/en/products/${k.slug_en}`)
    }
    for (const u of satirlarDe(c, 'katalog_ust_aile')) {
      expect(u.slug_tr).toMatch(SLUG)
      expect(a.aileSayfa[u.kod].tr).toBe(`/tr/urunler/${u.slug_tr}`)
      expect(a.aileSayfa[u.kod].en).toBe(`/en/products/${u.slug_en}`)
    }
    for (const s of satirlarDe(c, 'katalog_aile')) {
      expect(s.slug_tr).toMatch(SLUG)
      expect(a.aile[s.kod].tr).toBe(`/tr/urunler/${s.slug_tr}`)
      expect(a.aile[s.kod].en).toBe(`/en/products/${s.slug_en}`)
    }
    for (const m of satirlarDe(c, 'katalog_model')) {
      expect(m.sku).toMatch(SKU)
      expect(m.slug_tr).toMatch(SLUG)
      expect(m.slug_en).toMatch(SLUG)
      const sonek = `-p-${m.sku.toLowerCase()}`
      expect(a.model[m.sku].tr).toBe(`/tr/urunler/${m.slug_tr}${sonek}`)
      expect(a.model[m.sku].en).toBe(`/en/products/${m.slug_en}${sonek}`)
    }
  })

  it('tablo içi tekillikler (M1 UNIQUE kısıtları) üretilen satırlarda da tutar', () => {
    const c = tohumSatirlari(adresJson())
    const tekil = (tablo, kolon, say) => {
      const degerler = satirlarDe(c, tablo).map((s) => s[kolon]).filter((d) => d !== undefined)
      expect(new Set(degerler).size, `${tablo}.${kolon}`).toBe(degerler.length)
      if (say !== undefined) expect(degerler).toHaveLength(say)
    }
    for (const k of ['kod', 'slug']) tekil('katalog_marka', k, 7)
    for (const k of ['kod', 'slug_tr', 'slug_en']) tekil('katalog_kategori', k)
    for (const k of ['kod', 'slug_tr', 'slug_en']) tekil('katalog_ust_aile', k, 17)
    for (const k of ['kod', 'slug_tr', 'slug_en']) tekil('katalog_aile', k, 104)
    tekil('katalog_model', 'sku', 1164)
    // M1 adres dizgisi UNIQUE: (slug || '-p-' || lower(sku)) hem TR hem EN
    for (const dil of ['slug_tr', 'slug_en']) {
      const adresler = satirlarDe(c, 'katalog_model').map((m) => `${m[dil]}-p-${m.sku.toLowerCase()}`)
      expect(new Set(adresler).size).toBe(adresler.length)
    }
  })

  it('kategori kademesi seviyeden türer; bağlantı yalnız kademe+1 olan çifte kurulur, kademe-1 hedef raporlanır', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    const kademeDe = new Map(satirlarDe(c, 'katalog_kategori').map((s) => [s.kod, s.kademe]))
    expect(kademeDe.get('konut')).toBe(1)
    expect(kademeDe.get('bathroom-toilet-fans')).toBe(2)
    expect(kademeDe.get('atex-fans')).toBe(1) // grup-tur: kendi grubu
    expect(kademeDe.get('mekanik-aksesuar')).toBe(2) // alt-grup-tur, grup=kontrol
    const baglanti = satirlarDe(c, 'katalog_kategori_baglanti')
    expect(baglanti.map((b) => [b.kategori_id.anahtar[0], b.ebeveyn_id.anahtar[0]])).toEqual([['single-room-hrv', 'konut']])
    for (const b of baglanti) {
      expect(kademeDe.get(b.kategori_id.anahtar[0])).toBe(kademeDe.get(b.ebeveyn_id.anahtar[0]) + 1)
      const birincil = satirlarDe(c, 'katalog_kategori').find((k) => k.kod === b.kategori_id.anahtar[0])
      expect(birincil.ust_id.anahtar[0]).not.toBe(b.ebeveyn_id.anahtar[0])
    }
    expect(c.rapor.atlanan.filter((x) => x.tablo === 'katalog_kategori_baglanti').map((x) => x.anahtar)).toEqual(['konut -> dehumidifiers'])
  })

  it('seri markası adres önekinden (§1A): Casals\'a taşınan 4 seri ve ust_aile ile marka tutarlılığı', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    const markaDe = new Map(satirlarDe(c, 'katalog_aile').map((s) => [s.kod, s.marka_id.anahtar[0]]))
    for (const kod of ['avens-nimax', 'avens-nimus', 'avens-enkelfan-ec-plug', 'avens-plug-fanlar']) expect(markaDe.get(kod)).toBe('casals')
    expect(markaDe.get('storm-serisi')).toBe('seat')
    expect(markaDe.get('jet-serisi')).toBe('seat')
    const ustMarka = new Map(satirlarDe(c, 'katalog_ust_aile').map((u) => [u.kod, u.marka_id.anahtar[0]]))
    let ustlu = 0
    for (const s of satirlarDe(c, 'katalog_aile')) {
      const ust = a.aile[s.kod].aile
      if (ust) {
        ustlu += 1
        expect(s.ust_aile_id).toEqual({ $ref: 'katalog_ust_aile', anahtar: [ust] })
        expect(ustMarka.get(ust)).toBe(s.marka_id.anahtar[0]) // M1 kompozit FK: seri ve üst aile aynı markada
      } else {
        expect(s).not.toHaveProperty('ust_aile_id')
      }
      // Marka, adres önekinden: TR slug marka koduyla başlar.
      expect(s.slug_tr.startsWith(`${s.marka_id.anahtar[0]}-`)).toBe(true)
    }
    expect(ustlu).toBe(54)
  })

  it('seri -> kategori: yalnız canlı karşılığı OLMAYAN seriler tür adresinden (belgelenmiş kural); yaprak kategoriye bağlanır', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    const kategoriler = satirlarDe(c, 'katalog_kategori')
    const ebeveynler = new Set([
      ...kategoriler.filter((k) => k.ust_id).map((k) => k.ust_id.anahtar[0]),
      ...satirlarDe(c, 'katalog_kategori_baglanti').map((b) => b.ebeveyn_id.anahtar[0]),
    ])
    const turedi = []
    const yerTutucu = []
    for (const s of satirlarDe(c, 'katalog_aile')) {
      const kategori = s.kategori_id.anahtar[0]
      expect(ebeveynler.has(kategori), `${s.kod} yaprak olmayan kategoriye bağlı: ${kategori}`).toBe(false)
      if (kategori === 'tohum-yer-tutucu') yerTutucu.push(s.kod)
      else turedi.push(s.kod)
    }
    const canliYok = Object.keys(a.aile).filter((k) => !a.aile[k].canliTr)
    expect(canliYok).toHaveLength(58)
    expect(turedi.sort()).toEqual(canliYok.sort()) // kural: <marka>-<seri adı>-<tür adresi>
    expect(yerTutucu).toHaveLength(46)
    for (const kod of canliYok) {
      const s = satirlarDe(c, 'katalog_aile').find((x) => x.kod === kod)
      const kat = kategoriler.find((k) => k.kod === s.kategori_id.anahtar[0])
      expect(s.slug_tr.endsWith(`-${kat.slug_tr}`)).toBe(true)
    }
    expect(c.rapor.yerTutucu.aileKategori).toHaveLength(46)
  })

  it('adres.json\'da OLMAYAN zorunlu adlar yer tutucudur ve raporlanır (uydurma ad yok)', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    // marka: yalnız aileSayfa.marka'sı olan marka gerçek ad alır; ötekiler kodunu taşır.
    const adlar = Object.fromEntries(satirlarDe(c, 'katalog_marka').map((m) => [m.kod, m.ad]))
    expect(adlar.vortice).toBe('Vortice')
    for (const kod of ['seat', 'avens', 'nicotra-gebhardt', 'danfoss', 'casals', 'flexiva']) expect(adlar[kod]).toBe(kod)
    expect(c.rapor.yerTutucu.markaAd.sort()).toEqual(['avens', 'casals', 'danfoss', 'flexiva', 'nicotra-gebhardt', 'seat'])
    // kategori: `ad` alanı olan gerçek adı taşır, olmayan kodunu.
    for (const k of satirlarDe(c, 'katalog_kategori')) {
      if (k.kod === 'tohum-yer-tutucu') continue
      const ad = a.kategori[k.kod].ad
      expect(k.ad_tr).toBe(ad?.tr ?? k.kod)
      if (ad?.en) expect(k.ad_en).toBe(ad.en)
      else expect(k).not.toHaveProperty('ad_en')
    }
    expect(c.rapor.yerTutucu.kategoriAd.sort()).toEqual(Object.keys(a.kategori).filter((k) => !a.kategori[k].ad).sort())
    // aile ve model: adres.json ad taşımaz -> kimlik.
    for (const s of satirlarDe(c, 'katalog_aile')) expect(s.ad_tr).toBe(s.kod)
    for (const m of satirlarDe(c, 'katalog_model')) expect(m.ad_tr).toBe(m.sku)
    expect(c.rapor.yerTutucu.aileAd).toBe(104)
    expect(c.rapor.yerTutucu.modelAd).toBe(1164)
    // üst aile adı adres.json'dadır.
    for (const u of satirlarDe(c, 'katalog_ust_aile')) expect(u.ad).toBe(a.aileSayfa[u.kod].ad)
  })

  it('belirlenimci: iki çağrı aynı çıktıyı verir, girdi değişmez', () => {
    const a = adresJson()
    const once = JSON.stringify(a)
    const x = JSON.stringify(tohumSatirlari(a))
    const y = JSON.stringify(tohumSatirlari(a))
    expect(x).toBe(y)
    expect(JSON.stringify(a)).toBe(once)
  })

  it('fail-closed: bozuk girdi sessizce düzeltilmez, fırlatır', () => {
    const bozuk = (degistir) => {
      const a = adresJson()
      degistir(a)
      return () => tohumSatirlari(a)
    }
    expect(bozuk((a) => { a.model['VRT-17160'].tr = '/tr/urunler/vortice-lineo-100-quiet' })).toThrow(/VRT-17160/)
    expect(bozuk((a) => { a.model['VRT-17160'].aile = 'yok-boyle-seri' })).toThrow(/yok-boyle-seri/)
    expect(bozuk((a) => { a.kategori['bathroom-toilet-fans'].grup = 'yok-boyle-grup' })).toThrow(/yok-boyle-grup/)
    expect(bozuk((a) => { a.kategori.konut.tr = '/tr/urunler/Konut Ürünleri' })).toThrow(/konut/)
    expect(bozuk((a) => { a.aileSayfa.lineo.marka = 'Bilinmeyen Marka' })).toThrow(/Bilinmeyen Marka/)
    expect(bozuk((a) => { a.aile['vortice-lineo'].tr = '/tr/urunler/baska-marka-lineo' })).toThrow(/vortice-lineo/)
    expect(bozuk((a) => { delete a.marka.vortice })).toThrow()
  })
})
