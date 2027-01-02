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

import { tohumSatirlari, yayinPlani } from './adres-tohum.mjs'

/** Vitest depo kökünden koşar (golge-kurucu.test.ts aynı kalıbı kullanır). */
const KOK = process.cwd()
/** Windows CRLF checkout'unda satır sonu `\r` regex'leri bozar: LF'ye çevrilir. */
const oku = (goreli) => readFileSync(join(KOK, goreli), 'utf8').replace(/\r\n/g, '\n')
const adresJson = () => JSON.parse(oku('apps/site/lib/rota/tohum/adres.json'))
const M1 = oku('supabase/migrations/20261208090000_katalog_tablolari_m1.sql')
const M2 = oku('supabase/migrations/20261208120000_katalog_yukle_m2.sql')

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const SKU = /^[A-Z0-9-]+$/
/** 15 Aralık f-VRP53n partisinden ÖNCE de görseli olmayan (aile'li) üç model. */
const GORSELSIZ_ESKI = ['AVE-13050', 'AVE-13051', 'SEA-810105']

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

/** M2 katalog_tablo_kurali: iş anahtarı kolonları (a) ve PANEL yazıcının yazabildiği kolonlar (y). */
function kuralKolonlari(tablo) {
  const m = new RegExp(`\\('${tablo}',\\s*'([^']*)',\\s*'[^']*',\\s*'([^']*)'`).exec(M2)
  if (m === null) throw new Error(`M2 kuralında tablo yok: ${tablo}`)
  return { anahtar: m[1].split(','), panel: m[2].split(',') }
}

/** M1 CHECK ifadesindeki PostgreSQL desen dizgisini JS regex'ine çevirir (`''` -> `'`). */
function m1Deseni(kisitAdi, kolon) {
  const m = new RegExp(`constraint ${kisitAdi} check \\((?:[a-z_]+ is null or )?${kolon} ~ '((?:[^']|'')*)'\\)`).exec(M1)
  if (m === null) throw new Error(`M1'de kısıt yok: ${kisitAdi}`)
  return new RegExp(m[1].replace(/''/g, "'"))
}

const TABLOLAR = [
  'katalog_marka',
  'katalog_kategori',
  'katalog_kategori_baglanti',
  'katalog_ust_aile',
  'uygulama_alani',
  'katalog_aile',
  'katalog_aile_uygulama',
  'katalog_model',
  'katalog_model_gorsel',
]
const satirlarDe = (cikti, tablo) => cikti.adimlar.filter((a) => a.tablo === tablo).flatMap((a) => a.satirlar)

describe('adres-tohum — saf üretici', () => {
  it('adres.json sayıları satır sayısına çevrilir (kategori +1 yer tutucu, model -1 aile\'siz)', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    const markaN = Object.keys(a.marka).filter((k) => k !== '_liste').length
    // Bağımsız beklenti: dosyanın kendi `_sayim` alanı ile aynı kaynak çiftlenir (üretici sayısına bakılmaz).
    // 15 Aralık 2026 tohumu (URN-201, sha256 dd259850...): model 1165 -> 1307 (f-VRP53n partisi 142), `aile` anahtarı 104 -> 105
    // (vortice-ca-we-d). Prototipin kendi `_sayim.seri` alanı 104'te KALDI (bayat: aile anahtar sayısı 105); sabit tutulur ki prototip
    // düzeltilince bu satır bilerek güncellensin. 23 Aralık 2026 (ALT-386): dört taslak model düştü, model 1307 -> 1303.
    expect(a._sayim).toMatchObject({ kategori: 33, aileSayfa: 17, seri: 104, model: 1303, marka: 7 })
    expect(Object.keys(a.aile)).toHaveLength(105)
    expect(Object.keys(a.model)).toHaveLength(1303)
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
    for (const k of ['kod', 'slug_tr', 'slug_en']) tekil('katalog_aile', k, 105)
    tekil('katalog_model', 'sku', 1302) // 1303 model - aile'siz SEA-61102010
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
    expect(canliYok).toHaveLength(59) // 15 Aralık tohumu: 58 + vortice-ca-we-d (canliTr null); canlı eşli 46 aynı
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
      // D6 (OPS kararı 1): yayında ad_en zorunlu (M2 §B); mevcut EN ad varsa o, yoksa kod. Boş ad_en HİÇ üretilmez.
      expect(k.ad_en).toBe(ad?.en ?? k.kod)
    }
    expect(c.rapor.yerTutucu.kategoriAd.sort()).toEqual(Object.keys(a.kategori).filter((k) => !a.kategori[k].ad).sort())
    // aile ve model: adres.json ad taşımaz -> kimlik (TR ve EN aynı yer tutucu: seri kodu / SKU).
    for (const s of satirlarDe(c, 'katalog_aile')) {
      expect(s.ad_tr).toBe(s.kod)
      expect(s.ad_en).toBe(s.kod)
    }
    for (const m of satirlarDe(c, 'katalog_model')) {
      expect(m.ad_tr).toBe(m.sku)
      expect(m.ad_en).toBe(m.sku)
    }
    expect(c.rapor.yerTutucu.aileAd).toBe(105)
    expect(c.rapor.yerTutucu.modelAd).toBe(1302)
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

describe('D6 — yayın için gereken kardeş satırlar (uygulama alanı, seri-uygulama etiketi, model görseli)', () => {
  const bozuk = (degistir) => {
    const a = adresJson()
    degistir(a)
    return () => tohumSatirlari(a)
  }

  it('uygulama alanı: 1 yer tutucu + adres.json bina kayıtları; yer tutucu adı iki dilde YER TUTUCU der ve adres taşımaz', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    const alanlar = satirlarDe(c, 'uygulama_alani')
    expect(Object.keys(a.uygulama.bina)).toHaveLength(5)
    expect(alanlar.map((x) => x.kod).sort()).toEqual(['tohum-yer-tutucu', ...Object.keys(a.uygulama.bina)].sort())
    const yt = alanlar.find((x) => x.kod === 'tohum-yer-tutucu')
    expect(yt.ad_tr).toContain('YER TUTUCU')
    expect(yt.ad_en).toContain('YER TUTUCU')
    expect(yt).not.toHaveProperty('adres_tr')
    expect(yt).not.toHaveProperty('adres_en')
    const trDeseni = m1Deseni('uygulama_alani_adres_tr_ck', 'adres_tr')
    const enDeseni = m1Deseni('uygulama_alani_adres_en_ck', 'adres_en')
    for (const [kod, b] of Object.entries(a.uygulama.bina)) {
      const s = alanlar.find((x) => x.kod === kod)
      expect(s).toMatchObject({ ad_tr: b.ad.tr, ad_en: b.ad.en, adres_tr: b.tr, adres_en: b.en })
      expect(s.adres_tr).toMatch(trDeseni)
      expect(s.adres_en).toMatch(enDeseni)
    }
  })

  it('her seri TEK yer tutucu uygulama alanına bağlanır; gerçek (bina) alana bağlanmaz (OPS kararı 2)', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    const bag = satirlarDe(c, 'katalog_aile_uygulama')
    expect(bag).toHaveLength(105)
    expect(new Set(bag.map((b) => b.aile_id.anahtar[0]))).toEqual(new Set(Object.keys(a.aile)))
    for (const b of bag) {
      expect(b.alan_id).toEqual({ $ref: 'uygulama_alani', anahtar: ['tohum-yer-tutucu'] })
      expect(b.aile_id.$ref).toBe('katalog_aile')
    }
  })

  it('model görseli: görseli olan her model TEK satır; yol adres.json\'dan, foto_turu OPS eşlemesi (seri-foto->seri, model-foto->model, boş->model)', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    const gorseller = satirlarDe(c, 'katalog_model_gorsel')
    const beklenen = Object.entries(a.model).filter(([, m]) => m.aile && m.gorsel)
    expect(beklenen).toHaveLength(1157)
    expect(gorseller).toHaveLength(beklenen.length)
    const medya = m1Deseni('katalog_model_gorsel_yol_medya_ck', 'yol')
    const tur = { 'seri-foto': 'seri', 'model-foto': 'model' }
    for (const [sku, m] of beklenen) {
      const s = gorseller.find((g) => g.model_id.anahtar[0] === sku)
      expect(s, sku).toEqual({ model_id: { $ref: 'katalog_model', anahtar: [sku] }, yol: m.gorsel, foto_turu: tur[m.fotografTuru] ?? 'model', kaynak: 'adres-tohum' })
      expect(s.yol).toMatch(medya)
    }
    // Uydurma yok: alt metin ve sıra adres.json'da olmadığı için HİÇ yazılmaz.
    for (const g of gorseller) {
      expect(g).not.toHaveProperty('alt_tr')
      expect(g).not.toHaveProperty('alt_en')
      expect(g).not.toHaveProperty('sira')
    }
  })

  it('görseli olmayan model için satır YAZILMAZ ve rapor.atlanan\'da adıyla durur (görsel uydurulmaz, OPS kararı 4)', () => {
    const a = adresJson()
    const c = tohumSatirlari(a)
    const gorselsiz = Object.entries(a.model).filter(([, m]) => m.aile && !m.gorsel).map(([sku]) => sku).sort()
    // Bağımsız beklenti (adres.json): önceki üç model + 15 Aralık f-VRP53n partisinin 142 modeli (`durum` alanı partiyi adlandırır; hiçbirinde görsel yok).
    const parti = Object.entries(a.model).filter(([, m]) => String(m.durum).includes('f-VRP53n 2026-12-15')).map(([sku]) => sku)
    expect(parti).toHaveLength(142)
    expect(gorselsiz).toEqual([...GORSELSIZ_ESKI, ...parti].sort())
    expect(gorselsiz).toHaveLength(145)
    for (const sku of gorselsiz) expect(satirlarDe(c, 'katalog_model_gorsel').some((g) => g.model_id.anahtar[0] === sku)).toBe(false)
    expect(c.rapor.atlanan.filter((x) => x.tablo === 'katalog_model_gorsel').map((x) => x.anahtar).sort()).toEqual(gorselsiz)
  })

  it('fail-closed: bilinmeyen foto türü, medya dışı görsel ve bozuk bina adresi sessizce düzeltilmez', () => {
    expect(bozuk((a) => { a.model['VRT-17160'].fotografTuru = 'tanimsiz-tur' })).toThrow(/VRT-17160/)
    expect(bozuk((a) => { a.model['VRT-17160'].gorsel = 'https://baska.example.com/VRT-17160.webp' })).toThrow(/VRT-17160/)
    expect(bozuk((a) => { a.model['VRT-17160'].gorsel = 'http://medya.venthub.com.tr/VRT-17160.webp' })).toThrow(/VRT-17160/)
    expect(bozuk((a) => { a.uygulama.bina.konut.tr = '/tr/urunler/konut-havalandirmasi' })).toThrow(/konut/)
    expect(bozuk((a) => { a.uygulama.bina.konut.ad.en = '' })).toThrow(/konut/)
  })
})

describe('yayinPlani — panel yolundan yayına alınacak satırlar (URN-188 D6)', () => {
  const paket = () => tohumSatirlari(adresJson())
  const plan = () => yayinPlani(paket())
  const planSatirlari = (p, tablo) => p.adimlar.filter((x) => x.tablo === tablo).flatMap((x) => x.satirlar)
  const yt = 'tohum-yer-tutucu'

  it('adım sırası OPS sırasıdır: kategori (kademe artan) -> marka -> üst aile -> uygulama alanı -> seri -> seri-uygulama -> model -> görsel -> kategori bağlantısı', () => {
    const p = plan()
    expect(p.adimlar.map((x) => x.tablo)).toEqual([
      'katalog_kategori',
      'katalog_kategori',
      'katalog_marka',
      'katalog_ust_aile',
      'uygulama_alani',
      'katalog_aile',
      'katalog_aile_uygulama',
      'katalog_model',
      'katalog_model_gorsel',
      'katalog_kategori_baglanti',
    ])
    // Kademe 1 ve 2 ayrı adım (ebeveyn yayında olmadan çocuk yayına geçemez, M2 §A).
    expect(p.adimlar.slice(0, 2).map((x) => x.satirlar.length)).toEqual([12, 21])
  })

  it('sayılar adres.json\'dan bağımsız türetilir: yer tutucu dal (1 kategori, 46 seri, 581 model) ve görselsiz modeller dışarıda', () => {
    const a = adresJson()
    const p = plan()
    const say = {}
    for (const x of p.adimlar) say[x.tablo] = (say[x.tablo] ?? 0) + x.satirlar.length
    const yayinSeri = Object.keys(a.aile).filter((k) => !a.aile[k].canliTr)
    const yayinModel = Object.entries(a.model).filter(([, m]) => m.aile && !a.aile[m.aile].canliTr && m.gorsel)
    // 15 Aralık tohumu: 58 + vortice-ca-we-d. Yeni serinin 6 modeli de f-VRP53n partisinde (görselsiz) olduğundan yayın planında seri var, modeli yok.
    expect(yayinSeri).toHaveLength(59)
    expect(say).toEqual({
      katalog_kategori: Object.keys(a.kategori).length,
      katalog_marka: 7,
      katalog_ust_aile: Object.keys(a.aileSayfa).length,
      uygulama_alani: 1,
      katalog_aile: yayinSeri.length,
      katalog_aile_uygulama: yayinSeri.length,
      katalog_model: yayinModel.length,
      katalog_model_gorsel: yayinModel.length,
      katalog_kategori_baglanti: 1,
    })
    expect(yayinModel).toHaveLength(721)
    expect(p.sayim).toEqual(say)
  })

  it('her satır YALNIZ iş anahtarı kolonları + durum taşır; durum panel kolonudur (kaynak: M2 katalog_tablo_kurali)', () => {
    for (const adim of plan().adimlar) {
      const { anahtar, panel } = kuralKolonlari(adim.tablo)
      expect(panel, adim.tablo).toContain('durum')
      for (const satir of adim.satirlar) {
        expect(Object.keys(satir).sort(), adim.tablo).toEqual([...anahtar, 'durum'].sort())
        expect(satir.durum).toBe('yayinda')
      }
    }
  })

  it('ebeveyn önce: her satırın başvurduğu ebeveyn, aynı ya da ÖNCEKİ adımda yayına alınır (M2 §A: yayındaki satırın ebeveyni yayında olmalı)', () => {
    const c = paket()
    const p = yayinPlani(c)
    const bul = (tablo, satir) => {
      const adaylar = satirlarDe(c, tablo)
      if (satir.kod !== undefined) return adaylar.find((x) => x.kod === satir.kod)
      if (satir.sku !== undefined) return adaylar.find((x) => x.sku === satir.sku)
      return satir // refli satır (seri-uygulama, görsel, bağlantı): paket satırıyla aynı atıfları taşır
    }
    const yayinda = {}
    for (const adim of p.adimlar) {
      yayinda[adim.tablo] ??= new Set()
      for (const satir of adim.satirlar) {
        const kaynak = bul(adim.tablo, satir)
        expect(kaynak, `${adim.tablo} paket satırı`).toBeDefined()
        // Aynı adımdaki satırlar birbirinin ebeveyni olamaz: kademe adımları ayrı.
        for (const [kolon, deger] of Object.entries(kaynak)) {
          if (deger === null || typeof deger !== 'object' || !('$ref' in deger)) continue
          expect(yayinda[deger.$ref]?.has(deger.anahtar[0]), `${adim.tablo}.${kolon} -> ${deger.$ref}:${deger.anahtar[0]} henüz yayında değil`).toBe(true)
        }
      }
      for (const satir of adim.satirlar) yayinda[adim.tablo].add(satir.kod ?? satir.sku ?? 'ref')
    }
  })

  it('yer tutucu kategori, ona bağlı seriler ve onların modelleri planda YOK; görselsiz modeller de yok (OPS kararı 4 ve 5)', () => {
    const c = paket()
    const p = yayinPlani(c)
    expect(planSatirlari(p, 'katalog_kategori').some((k) => k.kod === yt)).toBe(false)
    const yayinSeriler = new Set(planSatirlari(p, 'katalog_aile').map((s) => s.kod))
    for (const s of satirlarDe(c, 'katalog_aile')) {
      const yerTutucuMu = s.kategori_id.anahtar[0] === yt
      expect(yayinSeriler.has(s.kod), s.kod).toBe(!yerTutucuMu)
    }
    const modelAile = new Map(satirlarDe(c, 'katalog_model').map((m) => [m.sku, m.aile_id.anahtar[0]]))
    const gorselli = new Set(satirlarDe(c, 'katalog_model_gorsel').map((g) => g.model_id.anahtar[0]))
    for (const m of planSatirlari(p, 'katalog_model')) {
      expect(yayinSeriler.has(modelAile.get(m.sku)), m.sku).toBe(true)
      expect(gorselli.has(m.sku), m.sku).toBe(true)
    }
    for (const sku of ['AVE-13050', 'AVE-13051', 'SEA-810105']) expect(planSatirlari(p, 'katalog_model').some((m) => m.sku === sku)).toBe(false)
    // Yer tutucu alan yayında (bağlantıyı vitrin görsün diye), gerçek (bina) alanlar planda DEĞİL.
    expect(planSatirlari(p, 'uygulama_alani')).toEqual([{ kod: yt, durum: 'yayinda' }])
  })

  it('yayına geçişin M1 ve M2 ön koşulları paket satırlarında HAZIRDIR: ad_en, slug_en, seri-uygulama etiketi, model görseli', () => {
    const c = paket()
    const p = yayinPlani(c)
    const doluMu = (v) => typeof v === 'string' && v.trim() !== ''
    for (const [tablo, anahtar] of [['katalog_kategori', 'kod'], ['katalog_aile', 'kod'], ['katalog_model', 'sku'], ['uygulama_alani', 'kod']]) {
      for (const y of planSatirlari(p, tablo)) {
        const s = satirlarDe(c, tablo).find((x) => x[anahtar] === y[anahtar])
        expect(doluMu(s.ad_en), `${tablo} ${y[anahtar]} ad_en`).toBe(true) // M1 *_yayinda_en_ck + M2 §B
      }
    }
    for (const [tablo, anahtar] of [['katalog_aile', 'kod'], ['katalog_ust_aile', 'kod'], ['katalog_model', 'sku']]) {
      for (const y of planSatirlari(p, tablo)) {
        const s = satirlarDe(c, tablo).find((x) => x[anahtar] === y[anahtar])
        expect(doluMu(s.slug_en), `${tablo} ${y[anahtar]} slug_en`).toBe(true)
      }
    }
    const etiketli = new Set(satirlarDe(c, 'katalog_aile_uygulama').map((b) => b.aile_id.anahtar[0]))
    for (const s of planSatirlari(p, 'katalog_aile')) expect(etiketli.has(s.kod), `${s.kod} uygulama etiketi`).toBe(true) // M2 satır 474
    const gorselli = new Set(satirlarDe(c, 'katalog_model_gorsel').map((g) => g.model_id.anahtar[0]))
    for (const m of planSatirlari(p, 'katalog_model')) expect(gorselli.has(m.sku), `${m.sku} görsel`).toBe(true) // M2 satır 496
  })

  it('atlanan dal tablo tablo SAYIYLA raporlanır (yer tutucu kategori dalı + gerçek bina alanları taslak kalır)', () => {
    const p = plan()
    expect(Object.fromEntries(p.atlanan.map((x) => [x.tablo, x.adet]))).toEqual({
      katalog_kategori: 1,
      uygulama_alani: 5,
      katalog_aile: 46,
      katalog_aile_uygulama: 46,
      katalog_model: 581, // 436 (yer tutucu serilerin görselli modeli) + 145 görselsiz (3 eski + 142 f-VRP53n)
      katalog_model_gorsel: 436,
    })
    for (const x of p.atlanan) expect(x.neden).toMatch(/\S/)
  })

  it('belirlenimci ve girdiyi değiştirmez', () => {
    const c = paket()
    const once = JSON.stringify(c)
    expect(JSON.stringify(yayinPlani(c))).toBe(JSON.stringify(yayinPlani(c)))
    expect(JSON.stringify(c)).toBe(once)
  })

  it('fail-closed: boş üretimden plan kurulamaz (sessizce boş plan dönmez)', () => {
    expect(() => yayinPlani({ adimlar: [], rapor: { atlanan: [] } })).toThrow(/yayin/)
  })
})
