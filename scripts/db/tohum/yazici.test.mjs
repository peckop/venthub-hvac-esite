// @vitest-environment node
/**
 * URN-188 D5 — tohum YAZICISI (`yazici.mjs`): kapılar, auth.role() yerine koyma, kuru koşu önce, kimlik çözümü, parçalama,
 * kısmi kuru koşu bildirimi ve TAM AKIŞ (`tohumOnKapi` -> `tohumuGolgeyeYaz`, Docker kipi). Docker ve ağ YOK: veritabanı,
 * `katalog_yukle` sözleşmesini (M2) ve FK'leri (M1 metninden okunur) taklit eden sahte bir koşucudur.
 * Sahte veritabanı üretici koddan bağımsızdır: kimlik atar, ebeveyn kimliği yoksa satırı reddeder, `auth.role()` stub'ı
 * NULL döndürürken service_role kapısını düşürür.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { adresJsonOku, tohumSatirlari } from './adres-tohum.mjs'
import {
  authRolSql,
  baglantiKapisi,
  baslikSatiri,
  cikisKodu,
  dockerArgumanlari,
  kapsam,
  KapiHatasi,
  kiraciKapisi,
  olcemediMi,
  ozetSatirlari,
  tohumOnKapi,
  tohumuGolgeyeYaz,
  tohumuYaz,
  VARSAYILAN_KIRACI,
} from './yazici.mjs'

const KOK = process.cwd()
const M1 = readFileSync(join(KOK, 'supabase/migrations/20261208090000_katalog_tablolari_m1.sql'), 'utf8').replace(/\r\n/g, '\n')
const M2 = readFileSync(join(KOK, 'supabase/migrations/20261208120000_katalog_yukle_m2.sql'), 'utf8').replace(/\r\n/g, '\n')

/** M2 katalog_tablo_kurali: satırı tanımlayan iş anahtarı kolonları (sahte veritabanı anahtarı bunlardan kurar). */
function anahtarKolonlari(tablo) {
  const m = new RegExp(`\\('${tablo}',\\s*'([^']*)'`).exec(M2)
  if (m === null) throw new Error(`M2 kuralında tablo yok: ${tablo}`)
  return m[1].split(',')
}
const YANLIS_KIRACI = '11111111-1111-1111-1111-111111111111'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const KAPALI_LISTE = ['panel', 'katalog_betigi', 'unopim_paketi']
const BAGLANTI = { konteyner: 'supabase_db_venthub-hvac', veritabani: 'golge_1700000000000' }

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
 * `katalog_yukle` + kimlik sorgusu + kiracı ekleme + `auth.role()` yerine koyma sözleşmesini taklit eder. Gerçek sözleşme (M2):
 *  - `katalog_yetki_coz`: `coalesce(auth.role(), '')` service_role olmalı. GÖLGE ÖNSÖZÜNDE `auth.role()` NULL döner (stub):
 *    `authRol: 'stub'` iken claim ayarı İŞE YARAMAZ; yerine koyma SQL'i gelince `'claim'` olur ve `request.jwt.claims` okunur.
 *  - ebeveyn kimliği yoksa satırı reddeder; kuru koşuda yazmaz; yazımda hata varsa İSTİSNA (psql sıfırdan farklı çıkar);
 *    var olan anahtar 'degismez' sayılır.
 *  - yerine koyma SQL'i yalnız adında "golge" geçen veritabanında çalışır (SQL içindeki `current_database()` koruması;
 *    gerçek PostgreSQL 17.4 üzerinde ayrıca ölçüldü, rapora bakınız).
 */
function sahteVeritabani({ dryRunReddi = () => false, veritabaniAdi = 'golge_1700000000000', authRol = 'stub' } = {}) {
  const depo = new Map()
  const cagrilar = []
  let sayac = 0
  let authDurum = authRol
  const kosucu = (sql) => {
    if (/create or replace function auth\.role\(\)/.test(sql)) {
      cagrilar.push({ tur: 'auth', sql })
      if (!/golge/.test(veritabaniAdi)) throw new Error('tohum: auth.role() yerine koyma yalniz golge veritabaninda (42501)')
      if (authDurum === 'stub') authDurum = 'claim'
      return ''
    }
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
    // auth.role(): stub NULL döner (claim görmez); yerine koyma kurulduysa claim'deki role okunur.
    const claim = /set_config\('request\.jwt\.claims', '(\{[^']*\})'/.exec(sql)
    const rol = authDurum === 'claim' && claim !== null ? (JSON.parse(claim[1]).role ?? null) : null
    if (rol !== 'service_role') throw new Error(`katalog: ${kaynak} yalniz service_role ile cagrilir (auth.role() = ${String(rol)}) 42501`)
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
      const anahtar = anahtarKolonlari(tablo).map((k) => String(satir[k])).join('|')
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
  return { kosucu, depo, cagrilar, authDurum: () => authDurum }
}

const adimlar = () => tohumSatirlari(adresJsonOku()).adimlar
const yukleCagrilari = (db) => db.cagrilar.filter((c) => c.tur === 'yukle')
const yaz = (db, secenek = {}) => tohumuYaz({ adimlar: adimlar(), kiraci: VARSAYILAN_KIRACI, baglanti: BAGLANTI, kosucu: db.kosucu, ...secenek })
const toplamSatir = () => adimlar().reduce((t, a) => t + a.satirlar.length, 0)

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
    expect(() => yaz(db, { kiraci: YANLIS_KIRACI })).toThrow(KapiHatasi)
    expect(db.cagrilar).toHaveLength(0)
  })
})

describe('bağlantı kapısı — yalnız yerel gölge, yalnız Docker kipi (URL kipi KALDIRILDI)', () => {
  const kabul = [
    { konteyner: 'supabase_db_venthub-hvac', veritabani: 'golge_1700000000000' },
    { konteyner: 'vh-golge-ktl141', veritabani: 'img2_golge' },
    { konteyner: 'vh.golge_2', veritabani: 'golge' },
  ]
  it.each(kabul)('kabul: %o', (b) => {
    expect(() => baglantiKapisi(b)).not.toThrow()
  })

  it('kapı çıktısı kendi kendine geri verilebilir (idempotent): B2\'nin ölü URL kolu bu yüzden görünmemişti', () => {
    const bir = baglantiKapisi(BAGLANTI)
    expect(bir).toEqual({ tur: 'docker', ...BAGLANTI })
    expect(baglantiKapisi(bir)).toEqual(bir)
  })

  const url = [
    'postgresql://postgres@localhost:54322/golge_1700000000000',
    'postgres://postgres@127.0.0.1:5432/golge_ktl141',
    'postgresql://postgres@[::1]:5432/arama_golge',
    'postgresql://postgres@db.abcdefghijklmnopqrst.supabase.co:5432/golge_x',
    'postgresql://postgres@aws-0-eu-central-1.pooler.supabase.com:6543/golge_x',
    'postgresql://postgres@localhost/golge_x#?host=db.abcdefghijklmnopqrst.supabase.co', // B2: libpq '#' sonrasını parametre okur
    'postgresql://postgres@localhost/golge_x?host=db.abcdefghijklmnopqrst.supabase.co',
    'postgresql://postgres@localhost/golge_x?hostaddr=203.0.113.9',
    'postgresql://postgres@localhost,db.abcdefghijklmnopqrst.supabase.co/golge_x',
    'http://localhost/golge_x',
    'localhost golge_x',
    '',
  ]
  it.each(url)('URL kipi hiçbir biçimde kabul edilmez: %j', (u) => {
    expect(() => baglantiKapisi({ url: u })).toThrow(/URL kipi YOK/)
    expect(() => tohumOnKapi({ url: u })).toThrow(KapiHatasi)
  })

  it('url anahtarı değeri undefined olsa da, konteyner ile birlikte de reddedilir', () => {
    expect(() => baglantiKapisi({ url: undefined })).toThrow(/URL kipi YOK/)
    expect(() => baglantiKapisi({ url: undefined, ...BAGLANTI })).toThrow(/URL kipi YOK/)
    expect(() => baglantiKapisi({ url: 'postgresql://postgres@localhost/golge_x', ...BAGLANTI })).toThrow(/URL kipi YOK/)
  })

  const ret = [
    ['küme altyapısı adı', { konteyner: 'supabase_db_venthub-hvac', veritabani: 'postgres' }],
    ['küme altyapısı adı 2', { konteyner: 'supabase_db_venthub-hvac', veritabani: '_supabase' }],
    ['şablon veritabanı', { konteyner: 'supabase_db_venthub-hvac', veritabani: 'template1' }],
    ['gölge olmayan ad', { konteyner: 'supabase_db_venthub-hvac', veritabani: 'venthub' }],
    ['SQL kimlik enjeksiyonu', { konteyner: 'supabase_db_venthub-hvac', veritabani: 'golge_x"; drop database postgres; --' }],
    ['büyük harfli ad', { konteyner: 'supabase_db_venthub-hvac', veritabani: 'Golge_x' }],
    ['64 karakterlik ad', { konteyner: 'supabase_db_venthub-hvac', veritabani: `golge${'x'.repeat(59)}` }],
    ['bayrak gibi konteyner adı', { konteyner: '--rm', veritabani: 'golge_x' }],
    ['boşluklu konteyner adı', { konteyner: 'a b', veritabani: 'golge_x' }],
    ['konteyner yok', { veritabani: 'golge_x' }],
    ['veritabanı yok', { konteyner: 'supabase_db_venthub-hvac' }],
    ['hiçbir hedef yok', {}],
  ]
  it.each(ret)('red: %s', (_ad, b) => {
    expect(() => baglantiKapisi(b)).toThrow(KapiHatasi)
  })

  it('tohumuYaz kapı reddederse (hedef yok, URL, gölge olmayan ad) HİÇBİR SQL koşturmaz', () => {
    for (const baglanti of [undefined, { url: 'postgresql://postgres@localhost/golge_x' }, { konteyner: 'k', veritabani: 'postgres' }]) {
      const db = sahteVeritabani()
      expect(() => yaz(db, { baglanti })).toThrow(KapiHatasi)
      expect(db.cagrilar).toHaveLength(0)
    }
  })

  it('CLI `--url` (her biçim) açık ret ve çıkış 2 verir; Docker\'a hiç dokunmadan', () => {
    const betik = join(KOK, 'scripts/db/tohum/yazici.mjs')
    for (const args of [
      ['--url', 'postgresql://postgres@localhost/golge_x#?host=db.abcdefghijklmnopqrst.supabase.co'],
      ['--url=postgresql://postgres@localhost/golge_x'],
      ['--konteyner', 'supabase_db_venthub-hvac', '--ad', 'golge_x', '--url', 'postgresql://postgres@localhost/golge_x'],
      ['--url'],
    ]) {
      const r = spawnSync(process.execPath, [betik, ...args], { encoding: 'utf8', timeout: 30_000 })
      expect(r.status, args.join(' ')).toBe(2)
      expect(r.stderr).toMatch(/REDDEDILDI.*URL kipi YOK/)
    }
  })
})

describe('auth.role() yerine koyma (B1: gölge önsözünde stub NULL döner)', () => {
  it('stub NULL döndürürken M2 kapısı DÜŞER (claim ayarı tek başına işe yaramaz); yerine koyma kurulunca GEÇER', () => {
    const db = sahteVeritabani({ authRol: 'stub' })
    const yukleSql = (kuru) =>
      `select set_config('request.jwt.claims', '{"role":"service_role"}', false);\n` +
      `select public.katalog_yukle('${VARSAYILAN_KIRACI}', 'katalog_marka', $tohum$[]$tohum$::jsonb, 'katalog_betigi', ${kuru});\n`
    expect(() => db.kosucu(yukleSql(true))).toThrow(/service_role/)
    expect(db.authDurum()).toBe('stub')
    db.kosucu(authRolSql())
    expect(db.authDurum()).toBe('claim')
    expect(() => db.kosucu(yukleSql(true))).not.toThrow()
    // Claim verilmeyen oturumda yerine koyma da NULL döner: yetki kendiliğinden açılmaz.
    expect(() => db.kosucu(`select public.katalog_yukle('${VARSAYILAN_KIRACI}', 'katalog_marka', $tohum$[]$tohum$::jsonb, 'katalog_betigi', true);\n`)).toThrow(/service_role/)
  })

  it('yerine koyma kurulmazsa tohumuYaz kapıda düşer ve hiçbir katalog satırı yazılmaz', () => {
    const db = sahteVeritabani({ authRol: 'stub' })
    const yerineKoymasiz = (sql) => (/auth\.role\(\)/.test(sql) ? '' : db.kosucu(sql))
    expect(() => yaz({ kosucu: yerineKoymasiz })).toThrow(/service_role/)
    expect(db.depo.size).toBe(0)
  })

  it('tohumuYaz yerine koymayı İKİ KAPIDAN SONRA ve ilk katalog_yukle\'den ÖNCE kurar; stub gölgede çalışır', () => {
    const db = sahteVeritabani({ authRol: 'stub' })
    yaz(db)
    const sira = db.cagrilar.map((c) => c.tur)
    expect(sira[0]).toBe('auth')
    expect(sira.indexOf('auth')).toBeLessThan(sira.indexOf('yukle'))
    expect(db.authDurum()).toBe('claim')
    expect(db.depo.get('katalog_marka')?.size).toBe(7)
  })

  it('kapı reddederse yerine koyma da KOŞMAZ (canlıya giden yol açılmaz)', () => {
    const db = sahteVeritabani()
    expect(() => yaz(db, { kiraci: YANLIS_KIRACI })).toThrow(KapiHatasi)
    expect(() => yaz(db, { baglanti: { konteyner: 'k', veritabani: 'postgres' } })).toThrow(KapiHatasi)
    expect(db.cagrilar.filter((c) => c.tur === 'auth')).toHaveLength(0)
  })

  it('SQL içindeki koruma: adında "golge" geçmeyen veritabanında yerine koyma İSTİSNA fırlatır ve hiçbir şey kurmaz', () => {
    const db = sahteVeritabani({ veritabaniAdi: 'venthub', authRol: 'stub' })
    expect(() => yaz(db)).toThrow(/golge/)
    expect(db.authDurum()).toBe('stub')
    expect(yukleCagrilari(db)).toHaveLength(0)
  })

  it('SQL metni: koruma create\'ten ÖNCE; yalnız auth.role(); yalnız önsöz stub\'ı değişir; claim ifadesi; yıkıcı komut yok', () => {
    const s = authRolSql()
    expect(s.indexOf(`current_database() !~ 'golge'`)).toBeGreaterThan(-1)
    expect(s.indexOf(`current_database() !~ 'golge'`)).toBeLessThan(s.indexOf('create or replace function auth.role()'))
    expect(s.indexOf('raise exception')).toBeLessThan(s.indexOf('create or replace function'))
    expect(s).toContain(`nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'`)
    expect(s).toMatch(/v_kaynak is null or v_kaynak ~ 'null::text'/)
    expect([...s.matchAll(/create or replace function ([\w.]+)/g)].map((m) => m[1])).toEqual(['auth.role'])
    expect(s).not.toMatch(/\b(drop|truncate|delete|alter|grant|revoke)\b/i)
    expect(s).not.toMatch(/public\./)
    // Dolar etiketleri dengeli: her etiket çift sayıda.
    for (const etiket of ['$tohum_auth$', '$tohum_rol$']) expect(s.split(etiket).length - 1).toBe(2)
  })
})

describe('yazıcı — kuru koşu önce, FK sırası, parçalama', () => {
  it('uçtan uca: her tablo satır sayısı kadar yazılır, kiracı satırı yerine koymadan sonra, kimlikler çözülür', () => {
    const db = sahteVeritabani()
    const girdi = adimlar()
    const sonuc = yaz(db)
    expect(db.cagrilar[0].tur).toBe('auth')
    expect(db.cagrilar[1].tur).toBe('kiraci')
    expect(db.cagrilar[1].sql).toMatch(/on conflict \(id\) do nothing/)
    expect(db.cagrilar[1].sql).toContain(VARSAYILAN_KIRACI)
    const beklenen = {}
    for (const a of girdi) beklenen[a.tablo] = (beklenen[a.tablo] ?? 0) + a.satirlar.length
    for (const [tablo, n] of Object.entries(beklenen)) expect(db.depo.get(tablo)?.size, tablo).toBe(n)
    expect(sonuc.tablolar.reduce((t, x) => t + x.ekle, 0)).toBe(Object.values(beklenen).reduce((t, n) => t + n, 0))
    expect(sonuc.tablolar.every((x) => x.degismez === 0)).toBe(true)
    for (const c of yukleCagrilari(db)) expect(c.kiraci).toBe(VARSAYILAN_KIRACI)
  })

  it('her yazım çağrısından HEMEN ÖNCE aynı yükle kuru koşu yapılır; kuru koşu true, yazım false', () => {
    const db = sahteVeritabani()
    yaz(db)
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
    expect(() => yaz(db)).toThrow(/katalog_aile/)
    const y = yukleCagrilari(db)
    expect(y.filter((c) => !c.kuru && c.tablo === 'katalog_aile')).toHaveLength(0)
    expect(y.filter((c) => c.tablo === 'katalog_model')).toHaveLength(0)
    expect(db.depo.has('katalog_aile')).toBe(false)
    expect(db.depo.has('katalog_model')).toBe(false)
    expect(db.depo.get('katalog_marka')?.size).toBe(7)
  })

  it('FK sırası bozulursa (çocuk, ebeveynden önce) kimlik çözülemez ve yazım denenmez', () => {
    const db = sahteVeritabani()
    expect(() => yaz(db, { adimlar: [...adimlar()].reverse() })).toThrow(/katalog_model|ebeveyn|kimlik/)
    expect(yukleCagrilari(db).filter((c) => !c.kuru)).toHaveLength(0)
  })

  it('p_kaynak paket kaynağı, service_role claim\'i ayarlı, kiracı parametre olarak geçer; satırda tenant_id yok', () => {
    const db = sahteVeritabani()
    yaz(db)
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
    yaz(db)
    const modeller = yukleCagrilari(db).filter((c) => c.tablo === 'katalog_model' && !c.kuru)
    expect(modeller.length).toBeGreaterThanOrEqual(3)
    expect(modeller.reduce((t, c) => t + JSON.parse(c.yuk).length, 0)).toBe(1302) // 1303 model - aile'siz SEA-61102010 (15 Aralık tohumu)
    for (const c of yukleCagrilari(db)) {
      expect(JSON.parse(c.yuk).length).toBeLessThanOrEqual(500)
      expect(Buffer.byteLength(c.yuk, 'utf8')).toBeLessThan(4 * 1024 * 1024)
      expect(c.yuk).not.toContain('$tohum$')
    }
  })

  it('yük dolar etiketini taşırsa (enjeksiyon) HİÇBİR SQL koşmadan fırlatır', () => {
    const db = sahteVeritabani()
    const kotu = [{ tablo: 'katalog_marka', satirlar: [{ kod: 'x', ad: 'a$tohum$; drop table public.tenants; --', slug: 'x' }] }]
    expect(() => yaz(db, { adimlar: kotu })).toThrow(/tohum\$/)
    expect(db.cagrilar).toHaveLength(0)
  })

  it('izinli olmayan tablo ya da atıf tablosu reddedilir (SQL kimliği listeden gelir)', () => {
    const db = sahteVeritabani()
    expect(() => yaz(db, { adimlar: [{ tablo: 'public.tenants', satirlar: [{ kod: 'x' }] }] })).toThrow(/tablo/)
    const atifli = [{ tablo: 'katalog_marka', satirlar: [{ kod: 'x', ad: 'x', slug: 'x', marka_id: { $ref: 'auth.users', anahtar: ['x'] } }] }]
    expect(() => yaz(db, { adimlar: atifli })).toThrow(/tablo|atif/)
  })

  it('ikinci koşu idempotent: her satır degismez, hata yok, yeni kimlik açılmaz', () => {
    const db = sahteVeritabani()
    yaz(db)
    const once = new Map([...db.depo].map(([t, m]) => [t, new Map(m)]))
    const sonuc = yaz(db)
    expect(sonuc.tablolar.every((x) => x.ekle === 0 && x.degismez === x.toplam)).toBe(true)
    expect([...db.depo.entries()]).toEqual([...once.entries()])
  })

  it('bozuk koşucu çıktısı (JSON değil) açık hata verir, sessiz geçmez', () => {
    const db = sahteVeritabani()
    const bozuk = (sql) => (/katalog_yukle/.test(sql) ? 'beklenmeyen cikti' : db.kosucu(sql))
    expect(() => yaz(db, { kosucu: bozuk })).toThrow(/JSON|cikti/)
  })
})

describe('kuru koşu kapsamı (N1) ve ifadeler (N2)', () => {
  it('boş gölgede kuru koşu KISMİDİR: yalnız ebeveynsiz adımlar doğrulanır, çıktı bunu söyler, çıkış 2', () => {
    const db = sahteVeritabani()
    const sonuc = yaz(db, { yaz: false })
    expect(yukleCagrilari(db).every((c) => c.kuru)).toBe(true)
    expect(db.depo.size).toBe(0)
    const k = kapsam(sonuc)
    // D6 toplamı (15 Aralık tohumu, URN-201): marka 7 + kategori 34 + bağlantı 1 + üst aile 17 + uygulama alanı 6 + seri 105 + seri-uygulama 105 + model 1302 + görsel 1157 (23 Aralık 2026, ALT-386: dört taslak model düştü)
    expect(k.toplam).toBe(2734)
    expect(k.dogrulanan).toBe(26) // marka 7 + kategori kademe 1 (13) + uygulama alanı 6: ebeveyn atıfı olmayan adımlar
    expect(k.atlanan).toBe(2708)
    expect(k.tam).toBe(false)
    const baslik = baslikSatiri(sonuc)
    expect(baslik).toMatch(/KURU KOSU KISMI: 26\/2734 satir dogrulandi, 2708 satir ATLANDI/)
    expect(baslik).not.toMatch(/TAMAM/)
    expect(cikisKodu(sonuc)).toBe(2)
    const aile = sonuc.tablolar.find((x) => x.tablo === 'katalog_aile')
    expect(aile.atlandi).toMatch(/ebeveyn/)
    expect(sonuc.tablolar.find((x) => x.tablo === 'katalog_marka')).toMatchObject({ toplam: 7, hata: 0 })
  })

  it('tohum bir kez yazıldıktan sonra kuru koşu TAMDIR: 2734/2734, çıkış 0', () => {
    const db = sahteVeritabani()
    yaz(db)
    const sonuc = yaz(db, { yaz: false })
    const k = kapsam(sonuc)
    expect(k).toEqual({ toplam: 2734, dogrulanan: 2734, atlanan: 0, tam: true })
    expect(baslikSatiri(sonuc)).toBe('KURU KOSU TAMAM: 2734/2734 satir dogrulandi')
    expect(cikisKodu(sonuc)).toBe(0)
  })

  it('yazım koşusu: başlık YAZILDI, çıkış 0; toplam satır sayısı üreticiyle aynı', () => {
    const db = sahteVeritabani()
    const sonuc = yaz(db)
    expect(baslikSatiri(sonuc)).toBe(`YAZILDI (${toplamSatir()}/${toplamSatir()} satir)`)
    expect(cikisKodu(sonuc)).toBe(0)
  })

  it('kuru koşu özeti doğruyu söyler: katalog satırı yazılmadı, tenants kiracı satırı ve auth.role() eklendi', () => {
    const db = sahteVeritabani()
    const ozet = ozetSatirlari({ ...yaz(db, { yaz: false }), rapor: tohumSatirlari(adresJsonOku()).rapor }).join('\n')
    expect(ozet).toMatch(/KATALOG satiri yazilmadi/)
    expect(ozet).toMatch(/tenants kiraci satiri \(idempotent\)/)
    expect(ozet).toMatch(/auth\.role\(\) yerine koyma/)
    expect(ozet).not.toMatch(/hicbir satir yazilmadi/)
  })
})

describe('TAM AKIŞ: tohumOnKapi -> tohumuGolgeyeYaz (Docker kipi, sahte koşucu)', () => {
  it('tohumOnKapi kapı çıktısı ({kiraci, baglanti}) geri verilebilir ve tohumuYaz\'ın içindeki yeniden doğrulamadan geçer', () => {
    const kapi = tohumOnKapi({ ...BAGLANTI })
    expect(kapi).toEqual({ kiraci: VARSAYILAN_KIRACI, baglanti: { tur: 'docker', ...BAGLANTI } })
    expect(() => baglantiKapisi(kapi.baglanti)).not.toThrow()
    expect(() => tohumOnKapi({ kiraci: YANLIS_KIRACI, ...BAGLANTI })).toThrow(KapiHatasi)
    expect(() => tohumOnKapi({ ...BAGLANTI, veritabani: 'postgres' })).toThrow(KapiHatasi)
  })

  it('tohumuGolgeyeYaz: adres.json -> üretici -> kapılar -> yaz; sayılar üreticiyle birebir', () => {
    const db = sahteVeritabani()
    const sonuc = tohumuGolgeyeYaz({ kok: KOK, ...BAGLANTI, kosucu: db.kosucu })
    expect(sonuc.yazildi).toBe(true)
    expect(kapsam(sonuc)).toEqual({ toplam: 2734, dogrulanan: 2734, atlanan: 0, tam: true })
    expect(db.depo.get('katalog_marka')?.size).toBe(7)
    expect(db.depo.get('katalog_kategori')?.size).toBe(34)
    expect(db.depo.get('katalog_kategori_baglanti')?.size).toBe(1)
    expect(db.depo.get('katalog_ust_aile')?.size).toBe(17)
    expect(db.depo.get('uygulama_alani')?.size).toBe(6)
    expect(db.depo.get('katalog_aile')?.size).toBe(105)
    expect(db.depo.get('katalog_aile_uygulama')?.size).toBe(105)
    expect(db.depo.get('katalog_model')?.size).toBe(1302)
    expect(db.depo.get('katalog_model_gorsel')?.size).toBe(1157)
    // Yazılamayanlar: kategori bağlantısı, aile'siz model ve görseli olmayan 145 model (3 eski + 15 Aralık f-VRP53n partisinin 142'si; görsel uydurulmaz).
    // Beklenen küme adres.json'dan türer (üretici çıktısından değil).
    const gorselsiz = Object.entries(adresJsonOku(KOK).model)
      .filter(([, m]) => m.aile && !m.gorsel)
      .map(([sku]) => sku)
    expect(gorselsiz).toHaveLength(145)
    expect(sonuc.rapor.atlanan.map((a) => a.anahtar).sort()).toEqual([...gorselsiz, 'SEA-61102010', 'konut -> dehumidifiers'].sort())
    expect(db.cagrilar[0].tur).toBe('auth')
  })

  it('tohumuGolgeyeYaz kuru kip: KISMİ bildirir; hiçbir katalog satırı yazılmaz', () => {
    const db = sahteVeritabani()
    const sonuc = tohumuGolgeyeYaz({ kok: KOK, ...BAGLANTI, yaz: false, kosucu: db.kosucu })
    expect(sonuc.yazildi).toBe(false)
    expect(cikisKodu(sonuc)).toBe(2)
    expect(db.depo.size).toBe(0)
  })

  it('tohumuGolgeyeYaz: yanlış kiracı, URL, gölge olmayan ad ya da hedefsiz çağrı HİÇBİR SQL koşturmadan reddedilir', () => {
    for (const girdi of [
      { kiraci: YANLIS_KIRACI, ...BAGLANTI },
      { url: 'postgresql://postgres@localhost/golge_x#?host=db.abcdefghijklmnopqrst.supabase.co' },
      { ...BAGLANTI, veritabani: 'postgres' },
      {},
    ]) {
      const db = sahteVeritabani()
      expect(() => tohumuGolgeyeYaz({ kok: KOK, ...girdi, kosucu: db.kosucu })).toThrow(KapiHatasi)
      expect(db.cagrilar).toHaveLength(0)
    }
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

  it('golge-kur yalnız Docker hedefi verir (url anahtarı yok): kapı ve yazıcı konteyner + veritabanı alır', () => {
    const k = kod()
    expect(k).not.toMatch(/\burl\s*:/)
    expect(k).toMatch(/tohumOnKapi\(\{ kiraci: KIRACI, konteyner: KONTEYNER, veritabani: VERITABANI \}\)/)
    expect(k).toMatch(/tohumuGolgeyeYaz\(\{ kok: KOK, kiraci: KIRACI, konteyner: KONTEYNER, veritabani: VERITABANI \}\)/)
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
