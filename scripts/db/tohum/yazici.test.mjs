// @vitest-environment node
/**
 * URN-188 D5 — tohum YAZICISI (`yazici.mjs`): kapılar, kuru koşu önce, kimlik çözümü, parçalama. Docker ve ağ YOK:
 * veritabanı, `katalog_yukle` sözleşmesini (M2) ve FK'leri (M1 metninden okunur) taklit eden sahte bir koşucudur.
 * Sahte veritabanı üretici koddan bağımsızdır: kimlik atar, ebeveyn kimliği yoksa satırı reddeder, rol claim'i yoksa fırlatır.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { adresJsonOku, tohumSatirlari } from './adres-tohum.mjs'
import {
  baglantiKapisi,
  dockerArgumanlari,
  KapiHatasi,
  kiraciKapisi,
  olcemediMi,
  temizPsqlOrtami,
  tohumuYaz,
  urlArgumanlari,
  VARSAYILAN_KIRACI,
} from './yazici.mjs'

const KOK = process.cwd()
const M1 = readFileSync(join(KOK, 'supabase/migrations/20261208090000_katalog_tablolari_m1.sql'), 'utf8').replace(/\r\n/g, '\n')
const YANLIS_KIRACI = '11111111-1111-1111-1111-111111111111'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const KAPALI_LISTE = ['panel', 'katalog_betigi', 'unopim_paketi']

/** M1'den: tablonun ebeveyne bağlanan kolonu -> ebeveyn tablo (kompozit FK'nin kiracı dışındaki son kolonu). */
function fkKolonlari(tablo) {
  const govde = new RegExp(`create table if not exists public\\.${tablo} \\(([\\s\\S]*?)\\n\\);`).exec(M1)[1]
  const harita = {}
  for (const m of govde.matchAll(/foreign key \(([^)]*)\) references public\.(\w+) \(/g)) {
    if (m[2] === 'tenants') continue
    harita[m[1].split(',').map((k) => k.trim()).filter((k) => k !== 'tenant_id').at(-1)] = m[2]
  }
  return harita
}

/**
 * `katalog_yukle` + kimlik sorgusu + kiracı ekleme sözleşmesini taklit eder. Gerçek fonksiyonun sözleşmesi (M2):
 * service_role claim'i ve kapalı listedeki p_kaynak ister; ebeveyn kimliği yoksa satırı reddeder; kuru koşuda yazmaz;
 * yazımda hata varsa İSTİSNA fırlatır (psql sıfırdan farklı çıkar); var olan anahtar 'degismez' sayılır.
 */
function sahteVeritabani({ dryRunReddi = () => false } = {}) {
  const depo = new Map()
  const cagrilar = []
  let sayac = 0
  const kosucu = (sql) => {
    if (/insert into public\.tenants/.test(sql)) {
      cagrilar.push({ tur: 'kiraci', sql })
      return ''
    }
    const kimlik = /select coalesce\(jsonb_object_agg\(t\.(kod|sku), t\.id\), '\{\}'::jsonb\) from public\.(\w+) t where t\.tenant_id = '([^']+)'/.exec(sql)
    if (kimlik !== null) {
      cagrilar.push({ tur: 'kimlik', tablo: kimlik[2], kiraci: kimlik[3] })
      return JSON.stringify(Object.fromEntries(depo.get(kimlik[2]) ?? []))
    }
    const y = /katalog_yukle\('([^']+)', '([^']+)', \$tohum\$([\s\S]*?)\$tohum\$::jsonb, '([^']+)', (true|false)\)/.exec(sql)
    if (y === null) throw new Error(`sahte veritabani: taninmayan SQL: ${sql.slice(0, 120)}`)
    const [, kiraci, tablo, yuk, kaynak, kuruMetni] = y
    const kuru = kuruMetni === 'true'
    cagrilar.push({ tur: 'yukle', tablo, kuru, yuk, kaynak, kiraci, sql })
    if (!sql.includes(`set_config('request.jwt.claims', '{"role":"service_role"}'`)) throw new Error('katalog: yetkisiz (service_role claim yok) 42501')
    if (!KAPALI_LISTE.includes(kaynak) || kaynak === 'panel') throw new Error('katalog: p_kaynak paket kaynagi degil 42501')
    const satirlar = JSON.parse(yuk)
    const fk = fkKolonlari(tablo)
    const tablom = depo.get(tablo) ?? new Map()
    const rapor = satirlar.map((satir, i) => {
      const hatalar = []
      for (const [kolon, ebeveyn] of Object.entries(fk)) {
        if (!(kolon in satir)) continue
        const kimlikler = new Set((depo.get(ebeveyn) ?? new Map()).values())
        if (typeof satir[kolon] !== 'string' || !UUID.test(satir[kolon]) || !kimlikler.has(satir[kolon])) hatalar.push(`ebeveyn kaydi yok: ${kolon}`)
      }
      const anahtar = satir.kod ?? satir.sku ?? `${satir.kategori_id}|${satir.ebeveyn_id}`
      return { sira: i + 1, anahtar, hatalar, var: tablom.has(anahtar) }
    })
    const hata = rapor.filter((r) => r.hatalar.length > 0 || (kuru && dryRunReddi(tablo))).length
    const ozet = {
      toplam: satirlar.length,
      ekle: rapor.filter((r) => !r.var && r.hatalar.length === 0).length,
      guncelle: 0,
      degismez: rapor.filter((r) => r.var).length,
      hata,
    }
    if (!kuru && hata > 0) throw new Error(`katalog_yukle: ${hata} satir reddedildi, hicbir satir yazilmadi`)
    if (!kuru) {
      for (const r of rapor) {
        if (r.var) continue
        tablom.set(r.anahtar, `00000000-0000-4000-8000-${String((sayac += 1)).padStart(12, '0')}`)
      }
      depo.set(tablo, tablom)
    }
    return JSON.stringify({ tablo, ok: hata === 0, yazildi: !kuru && hata === 0, kuru_kosu: kuru, ozet, satirlar: rapor.map(({ sira, anahtar, hatalar }) => ({ sira, anahtar, hatalar })) })
  }
  return { kosucu, depo, cagrilar }
}

const adimlar = () => tohumSatirlari(adresJsonOku()).adimlar
const yukleCagrilari = (db) => db.cagrilar.filter((c) => c.tur === 'yukle')

describe('kiracı kapısı', () => {
  it('varsayılan kiracı (jwt_tenant_id\'nin düştüğü) geçer; büyük harf ve boşluk kanonikleşir', () => {
    expect(VARSAYILAN_KIRACI).toBe('d3b07384-d113-495f-a558-8c38634e0000')
    expect(kiraciKapisi(VARSAYILAN_KIRACI)).toBe(VARSAYILAN_KIRACI)
    expect(kiraciKapisi(` ${VARSAYILAN_KIRACI.toUpperCase()} `)).toBe(VARSAYILAN_KIRACI)
  })

  it('başka kiracı, boş, geçersiz ve uuid olmayan değer REDDEDİLİR (sessiz boş vitrin olmasın)', () => {
    for (const k of [YANLIS_KIRACI, '', undefined, null, 'default', `${VARSAYILAN_KIRACI}x`, '00000000-0000-0000-0000-000000000000']) {
      expect(() => kiraciKapisi(k), String(k)).toThrow(KapiHatasi)
    }
  })

  it('yanlış kiracıyla tohumuYaz HİÇBİR SQL koşturmadan reddeder', () => {
    const db = sahteVeritabani()
    expect(() => tohumuYaz({ adimlar: adimlar(), kiraci: YANLIS_KIRACI, kosucu: db.kosucu })).toThrow(KapiHatasi)
    expect(db.cagrilar).toHaveLength(0)
  })
})

describe('bağlantı kapısı — yalnız yerel gölge', () => {
  const kabul = [
    { url: 'postgresql://postgres@localhost:54322/golge_1700000000000' },
    { url: 'postgres://postgres@127.0.0.1:5432/golge_ktl141' },
    { url: 'postgresql://postgres@[::1]:5432/arama_golge' },
    { url: 'postgresql://postgres@gelistirme.localhost:5432/golge_x' },
    { konteyner: 'supabase_db_venthub-hvac', veritabani: 'golge_1700000000000' },
    { konteyner: 'vh-golge-ktl141', veritabani: 'img2_golge' },
  ]
  it.each(kabul)('kabul: %o', (b) => {
    expect(() => baglantiKapisi(b)).not.toThrow()
  })

  const ret = [
    ['prod ref + supabase.co', { url: 'postgresql://postgres@db.abcdefghijklmnopqrst.supabase.co:5432/golge_x' }],
    ['supabase havuz uç noktası', { url: 'postgresql://postgres@aws-0-eu-central-1.pooler.supabase.com:6543/golge_x' }],
    ['uzak IP', { url: 'postgresql://postgres@10.0.0.5:5432/golge_x' }],
    ['localhost ile başlayan yabancı alan adı', { url: 'postgresql://postgres@localhost.evil.example/golge_x' }],
    ['kullanıcı bilgisi hilesi', { url: 'postgresql://localhost@db.abcdefghijklmnopqrst.supabase.co:5432/golge_x' }],
    ['libpq host= parametresi (URL host\'unu ezer)', { url: 'postgresql://postgres@localhost/golge_x?host=db.abcdefghijklmnopqrst.supabase.co' }],
    ['libpq hostaddr= parametresi', { url: 'postgresql://postgres@localhost/golge_x?hostaddr=203.0.113.9' }],
    ['çoklu host', { url: 'postgresql://postgres@localhost,db.abcdefghijklmnopqrst.supabase.co/golge_x' }],
    ['veritabanı postgres', { url: 'postgresql://postgres@localhost:5432/postgres' }],
    ['gölge olmayan ad', { url: 'postgresql://postgres@localhost:5432/venthub' }],
    ['şema http', { url: 'http://localhost/golge_x' }],
    ['boş', { url: '' }],
    ['URL değil', { url: 'localhost golge_x' }],
    ['küme altyapısı adı', { konteyner: 'supabase_db_venthub-hvac', veritabani: 'postgres' }],
    ['küme altyapısı adı 2', { konteyner: 'supabase_db_venthub-hvac', veritabani: '_supabase' }],
    ['şablon veritabanı', { konteyner: 'supabase_db_venthub-hvac', veritabani: 'template1' }],
    ['SQL kimlik enjeksiyonu', { konteyner: 'supabase_db_venthub-hvac', veritabani: 'golge_x"; drop database postgres; --' }],
    ['bayrak gibi konteyner adı', { konteyner: '--rm', veritabani: 'golge_x' }],
    ['hiçbir hedef yok', {}],
  ]
  it.each(ret)('red: %s', (_ad, b) => {
    expect(() => baglantiKapisi(b)).toThrow(KapiHatasi)
  })

  it('tohumuYaz kapı reddederse HİÇBİR SQL koşturmaz', () => {
    const db = sahteVeritabani()
    expect(() => tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, baglanti: { url: 'postgresql://postgres@db.abcdefghijklmnopqrst.supabase.co/golge_x' }, kosucu: db.kosucu })).toThrow(KapiHatasi)
    expect(db.cagrilar).toHaveLength(0)
  })
})

describe('yazıcı — kuru koşu önce, FK sırası, parçalama', () => {
  it('uçtan uca: her tablo satır sayısı kadar yazılır, kiracı satırı ilk, kimlikler çözülür', () => {
    const db = sahteVeritabani()
    const girdi = adimlar()
    const sonuc = tohumuYaz({ adimlar: girdi, kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })
    expect(db.cagrilar[0].tur).toBe('kiraci')
    expect(db.cagrilar[0].sql).toMatch(/on conflict \(id\) do nothing/)
    expect(db.cagrilar[0].sql).toContain(VARSAYILAN_KIRACI)
    const beklenen = {}
    for (const a of girdi) beklenen[a.tablo] = (beklenen[a.tablo] ?? 0) + a.satirlar.length
    for (const [tablo, n] of Object.entries(beklenen)) expect(db.depo.get(tablo)?.size, tablo).toBe(n)
    expect(sonuc.tablolar.reduce((t, x) => t + x.ekle, 0)).toBe(Object.values(beklenen).reduce((t, n) => t + n, 0))
    expect(sonuc.tablolar.every((x) => x.degismez === 0)).toBe(true)
    for (const c of yukleCagrilari(db)) expect(c.kiraci).toBe(VARSAYILAN_KIRACI)
  })

  it('her yazım çağrısından HEMEN ÖNCE aynı yükle kuru koşu yapılır; kuru koşu true, yazım false', () => {
    const db = sahteVeritabani()
    tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })
    const y = yukleCagrilari(db)
    expect(y.length).toBeGreaterThan(0)
    expect(y.length % 2).toBe(0)
    for (let i = 0; i < y.length; i += 2) {
      expect(y[i].kuru, `çağrı ${i}`).toBe(true)
      expect(y[i + 1].kuru, `çağrı ${i + 1}`).toBe(false)
      expect(y[i + 1].tablo).toBe(y[i].tablo)
      expect(y[i + 1].yuk).toBe(y[i].yuk)
    }
    for (const c of y) expect(c.sql).toMatch(/, (true|false)\)\s*;?\s*$/)
  })

  it('kuru koşu reddederse o tablo ve sonrası için HİÇ yazım çağrısı yapılmaz ve hata nedeni taşınır', () => {
    const db = sahteVeritabani({ dryRunReddi: (tablo) => tablo === 'katalog_aile' })
    expect(() => tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })).toThrow(/katalog_aile/)
    const y = yukleCagrilari(db)
    expect(y.filter((c) => !c.kuru && c.tablo === 'katalog_aile')).toHaveLength(0)
    expect(y.filter((c) => c.tablo === 'katalog_model')).toHaveLength(0)
    expect(db.depo.has('katalog_aile')).toBe(false)
    expect(db.depo.has('katalog_model')).toBe(false)
    // Önceki tablolar (bağımsız doğrulanmış) yazıldı.
    expect(db.depo.get('katalog_marka')?.size).toBe(7)
  })

  it('FK sırası bozulursa (çocuk, ebeveynden önce) kimlik çözülemez ve yazım denenmez', () => {
    const db = sahteVeritabani()
    const ters = [...adimlar()].reverse()
    expect(() => tohumuYaz({ adimlar: ters, kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })).toThrow(/katalog_model|ebeveyn|kimlik/)
    expect(yukleCagrilari(db).filter((c) => !c.kuru)).toHaveLength(0)
  })

  it('p_kaynak paket kaynağı, service_role claim\'i ayarlı, kiracı parametre olarak geçer; satırda tenant_id yok', () => {
    const db = sahteVeritabani()
    tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })
    for (const c of yukleCagrilari(db)) {
      expect(['katalog_betigi', 'unopim_paketi']).toContain(c.kaynak)
      expect(c.sql).toContain(`set_config('request.jwt.claims', '{"role":"service_role"}'`)
      for (const satir of JSON.parse(c.yuk)) {
        expect(satir).not.toHaveProperty('tenant_id')
        expect(satir).not.toHaveProperty('durum')
      }
    }
  })

  it('parçalama: her çağrı M2 tavanının (500 satır, 4 MB) altında, toplam korunur, dolar etiketi yükte geçmez', () => {
    const db = sahteVeritabani()
    tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })
    const modeller = yukleCagrilari(db).filter((c) => c.tablo === 'katalog_model' && !c.kuru)
    expect(modeller.length).toBeGreaterThanOrEqual(3)
    expect(modeller.reduce((t, c) => t + JSON.parse(c.yuk).length, 0)).toBe(1164)
    for (const c of yukleCagrilari(db)) {
      expect(JSON.parse(c.yuk).length).toBeLessThanOrEqual(500)
      expect(Buffer.byteLength(c.yuk, 'utf8')).toBeLessThan(4 * 1024 * 1024)
      expect(c.yuk).not.toContain('$tohum$')
    }
  })

  it('yük dolar etiketini taşırsa (enjeksiyon) HİÇBİR SQL koşmadan fırlatır', () => {
    const db = sahteVeritabani()
    const kotu = [{ tablo: 'katalog_marka', satirlar: [{ kod: 'x', ad: 'a$tohum$; drop table public.tenants; --', slug: 'x' }] }]
    expect(() => tohumuYaz({ adimlar: kotu, kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })).toThrow(/tohum\$/)
    expect(yukleCagrilari(db)).toHaveLength(0)
  })

  it('izinli olmayan tablo ya da atıf tablosu reddedilir (SQL kimliği listeden gelir)', () => {
    const db = sahteVeritabani()
    expect(() => tohumuYaz({ adimlar: [{ tablo: 'public.tenants', satirlar: [{ kod: 'x' }] }], kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })).toThrow(/tablo/)
    const atifli = [{ tablo: 'katalog_marka', satirlar: [{ kod: 'x', ad: 'x', slug: 'x', marka_id: { $ref: 'auth.users', anahtar: ['x'] } }] }]
    expect(() => tohumuYaz({ adimlar: atifli, kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })).toThrow(/tablo|atif/)
  })

  it('ikinci koşu idempotent: her satır degismez, hata yok, yeni kimlik açılmaz', () => {
    const db = sahteVeritabani()
    tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })
    const once = new Map([...db.depo].map(([t, m]) => [t, new Map(m)]))
    const sonuc = tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu })
    expect(sonuc.tablolar.every((x) => x.ekle === 0 && x.degismez === x.toplam)).toBe(true)
    expect([...db.depo.entries()]).toEqual([...once.entries()])
  })

  it('kuru koşu kipi: hiçbir yazım çağrısı yok; ebeveyni henüz DB\'de olmayan adımlar atlanmış olarak raporlanır', () => {
    const db = sahteVeritabani()
    const sonuc = tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, kosucu: db.kosucu, yaz: false })
    expect(yukleCagrilari(db).every((c) => c.kuru)).toBe(true)
    expect(db.depo.size).toBe(0)
    const marka = sonuc.tablolar.find((x) => x.tablo === 'katalog_marka')
    expect(marka).toMatchObject({ toplam: 7, hata: 0 })
    const aile = sonuc.tablolar.find((x) => x.tablo === 'katalog_aile')
    expect(aile.atlandi).toMatch(/ebeveyn/)
  })

  it('bozuk koşucu çıktısı (JSON değil) açık hata verir, sessiz geçmez', () => {
    const db = sahteVeritabani()
    const bozuk = (sql) => (/katalog_yukle/.test(sql) ? 'beklenmeyen cikti' : db.kosucu(sql))
    expect(() => tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, kosucu: bozuk })).toThrow(/JSON|cikti/)
  })
})

describe('koşucu argümanları ve hata sınıfı', () => {
  it('ölçülemedi ile veri hatası ayrılır (GERÇEK Docker kapalı iletisi bu makinede alındı)', () => {
    const gercek =
      'failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine; check if the path is correct and if the daemon is running: open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.'
    expect(olcemediMi(gercek)).toBe(true)
    expect(olcemediMi('Error response from daemon: No such container: supabase_db_x')).toBe(true)
    expect(olcemediMi('psql: error: connection to server at "localhost" (::1), port 5432 failed: Connection refused')).toBe(true)
    expect(olcemediMi('ERROR:  katalog: katalog_marka doğrulaması reddetti: ebeveyn kaydı yok')).toBe(false)
    expect(olcemediMi('')).toBe(false)
    expect(olcemediMi(undefined)).toBe(false)
  })

  it('docker argümanları: ON_ERROR_STOP=1, hedef veritabanı açık, sıfırlama komutu yok', () => {
    const a = dockerArgumanlari({ konteyner: 'k', veritabani: 'golge_x' })
    expect(a).toEqual(['exec', '-i', 'k', 'psql', '-U', 'postgres', '-d', 'golge_x', '-v', 'ON_ERROR_STOP=1', '-At', '-q'])
    expect(a).not.toContain('reset')
  })

  it('URL kipinde libpq ana makine ezicileri ortamdan temizlenir; URL argüman olarak tek parça geçer', () => {
    const env = temizPsqlOrtami({ PGHOST: 'db.uzak.example', PGHOSTADDR: '203.0.113.9', PGSERVICE: 'prod', PATH: 'x', PGPASSFILE: 'y' })
    expect(env).toEqual({ PATH: 'x' })
    expect(urlArgumanlari('postgresql://postgres@localhost:5432/golge_x')).toEqual(['--dbname', 'postgresql://postgres@localhost:5432/golge_x', '-v', 'ON_ERROR_STOP=1', '-At', '-q'])
  })
})

describe('golge-kur.mjs bağlantısı (statik; yorum satırları atılır)', () => {
  const kod = () =>
    readFileSync(join(KOK, 'scripts/db/golge-kur.mjs'), 'utf8')
      .split('\n')
      .filter((l) => {
        const t = l.trim()
        return !t.startsWith('*') && !t.startsWith('//') && !t.startsWith('/*')
      })
      .join('\n')

  it('--tohum bayrağı VAR ve tohum yazıcısı yalnız o bayrağın altında çağrılır (varsayılan davranış değişmez)', () => {
    const k = kod()
    expect(k).toMatch(/from '\.\/tohum\/yazici\.mjs'/)
    expect(k).toMatch(/const TOHUM = bayrak\('tohum'\)/)
    expect([...k.matchAll(/tohumuGolgeyeYaz\(/g)]).toHaveLength(1)
    // Çağrı, `if (TOHUM) {` bloğunun İÇİNDE: açılıştan çağrıya kadar sütun 0'da kapanış `}` yok.
    const oncesi = k.slice(0, k.indexOf('tohumuGolgeyeYaz('))
    const acilis = oncesi.lastIndexOf('if (TOHUM) {')
    expect(acilis).toBeGreaterThan(-1)
    expect(oncesi.slice(acilis)).not.toMatch(/\n\}/)
  })

  it('küme sıfırlayan komut eklenmedi, bağlantı dizesi eklenmedi (golge-kurucu.test.ts ile aynı yasaklar)', () => {
    const k = kod()
    expect(/supabase\s+db\s+reset/i.test(k)).toBe(false)
    expect(k).not.toMatch(/postgres(ql)?:\/\/[^'"\s]*:[^'"\s]*@/)
  })

  it('kapılar veritabanı YARATILMADAN ÖNCE koşar', () => {
    const k = kod()
    const kapi = k.indexOf('tohumOnKapi(')
    const yarat = k.indexOf('create database')
    expect(kapi).toBeGreaterThan(-1)
    expect(yarat).toBeGreaterThan(-1)
    expect(kapi).toBeLessThan(yarat)
  })

  it('tohum adımı sadakat eşiğinden SONRA, "GOLGE HAZIR"dan ÖNCE', () => {
    const k = kod()
    expect(k.indexOf('tohumuGolgeyeYaz(')).toBeGreaterThan(k.indexOf('const ESIK'))
    expect(k.indexOf('tohumuGolgeyeYaz(')).toBeLessThan(k.indexOf('GOLGE HAZIR'))
  })
})
