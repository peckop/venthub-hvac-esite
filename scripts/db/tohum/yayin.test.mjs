// @vitest-environment node
/**
 * URN-188 D6 — gölge veritabanında adres tohumunun PANEL yolundan yayına alınması (`yayin.mjs`).
 * Docker ve ağ YOK: veritabanı, `katalog_yukle` sözleşmesini (M2: yetki kapısı, yazıcı kümeleri, yayın kuralları) ve FK'leri
 * (M1 metninden okunur) taklit eden sahte bir gölgedir. Sahte veritabanı üretici koddan bağımsızdır: kimlik atar, kolon
 * kümelerini M2 metninden okur, `auth.role()` ve `auth.uid()` stub'ı NULL döndürürken kapıları DÜŞÜRÜR.
 * Gerçek PostgreSQL 17.4 ölçümü (tek kullanıcı kipi) PR gövdesindedir; bu dosya SQL metninin korumalarını ve akışı ölçer.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { adresJsonOku, tohumSatirlari, yayinPlani } from './adres-tohum.mjs'
import {
  anonSayimSql,
  authUidSql,
  panelClaims,
  YONETICI_UID,
  yayinaAlGolgede,
  yayinBaslikSatiri,
  yayinCikisKodu,
  yoneticiKimligiSql,
} from './yayin.mjs'
import { authRolSql, golgeKorumaSql, KapiHatasi, tohumuGolgeyeYaz, VARSAYILAN_KIRACI } from './yazici.mjs'

const KOK = process.cwd()
const oku = (goreli) => readFileSync(join(KOK, goreli), 'utf8').replace(/\r\n/g, '\n')
const M1 = oku('supabase/migrations/20261208090000_katalog_tablolari_m1.sql')
const M2 = oku('supabase/migrations/20261208120000_katalog_yukle_m2.sql')
const BAGLANTI = { konteyner: 'supabase_db_venthub-hvac', veritabani: 'golge_1700000000000' }
const YANLIS_KIRACI = '11111111-1111-1111-1111-111111111111'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const YONETICILER = ['admin', 'super_admin']

/** M1'den: tablonun ebeveyne bağlanan kolonu -> ebeveyn tablo. */
function fkKolonlari(tablo) {
  const govde = new RegExp(`create table if not exists public\\.${tablo} \\(([\\s\\S]*?)\\n\\);`).exec(M1)[1]
  const harita = {}
  for (const m of govde.matchAll(/foreign key \(([^)]*)\) references public\.(\w+) \(/g)) {
    if (m[2] === 'tenants') continue
    harita[m[1].split(',').map((k) => k.trim()).filter((k) => k !== 'tenant_id').at(-1)] = m[2]
  }
  return harita
}

/** M2 katalog_tablo_kurali: iş anahtarı (anahtar), paket kolonları (p), panel kolonları (y). */
function kural(tablo) {
  const m = new RegExp(`\\('${tablo}',\\s*'([^']*)',\\s*'([^']*)',\\s*'([^']*)'`).exec(M2)
  if (m === null) throw new Error(`M2 kuralında tablo yok: ${tablo}`)
  return { anahtar: m[1].split(','), p: m[2].split(','), y: m[3].split(',') }
}

const EN_AD_ZORUNLU = new Set(['katalog_kategori', 'katalog_aile', 'katalog_model', 'uygulama_alani'])

/**
 * Sahte gölge. Taklit ettiği sözleşme (hepsi M1/M2 metninden):
 *  - `auth.role()`/`auth.uid()`: stub NULL döner; yerine koyma SQL'i gelince `request.jwt.claims`ten okunur. Yerine koyma
 *    yalnız adında "golge" geçen veritabanında çalışır (SQL içindeki koruma).
 *  - `katalog_yetki_coz`: paket = service_role; panel = authenticated + auth.uid() dolu + yönetici claim'i + kiracı claim'i
 *    + user_profiles satırı (id, rol, kiracı).
 *  - yazıcı kümeleri: paket yalnız `p`, panel yalnız `y` kolonlarını yazar; panel yeni satır YARATAMAZ.
 *  - yayın kuralları: ebeveyn yayında, ad_en dolu, seri için uygulama etiketi, model için görsel.
 *  - anon okuma: durum yayında VE ebeveyn zinciri yayında (kendine referans hariç).
 */
function sahteGolge({ veritabaniAdi = 'golge_1700000000000', rolDurum: r0 = 'stub', uidDurum: u0 = 'stub', anonGizle = null } = {}) {
  const depo = new Map() // tablo -> Map(anahtar -> satir)
  const profiller = new Map()
  const kullanicilar = new Set()
  const kiracilar = new Set()
  const cagrilar = []
  let sayac = 0
  let rolDurum = r0
  let uidDurum = u0
  let claims = {}
  let yukleSayaci = 0

  const tablom = (t) => {
    if (!depo.has(t)) depo.set(t, new Map())
    return depo.get(t)
  }
  const satirlar = (t) => [...tablom(t).values()]
  const idleri = (t) => new Set(satirlar(t).map((s) => s.id))
  const idyle = (t, id) => satirlar(t).find((s) => s.id === id)
  const yeniId = () => `00000000-0000-4000-8000-${String((sayac += 1)).padStart(12, '0')}`

  const golgeMi = () => /golge/.test(veritabaniAdi)
  const korumaGecti = (sql) => {
    if (/current_database\(\) !~ 'golge'/.test(sql) && !golgeMi()) throw new Error(`tohum: yalniz golge veritabaninda (su an: ${veritabaniAdi}) 42501`)
  }

  function yayinKurallari(tablo, aday, fk) {
    const hatalar = []
    for (const [kolon, ebeveyn] of Object.entries(fk)) {
      if (aday[kolon] === undefined || aday[kolon] === null) continue
      const e = idyle(ebeveyn, aday[kolon])
      if (e !== undefined && e.durum !== 'yayinda') hatalar.push(`yayindaki satirin ebeveyni yayinda degil: ${kolon}`)
    }
    if (EN_AD_ZORUNLU.has(tablo) && String(aday.ad_en ?? '').trim() === '') hatalar.push('yayinda ad_en zorunlu')
    if (tablo === 'katalog_aile' && !satirlar('katalog_aile_uygulama').some((u) => u.aile_id === aday.id && u.durum !== 'arsiv')) {
      hatalar.push('yayina gecen serinin uygulama etiketi yok')
    }
    if (tablo === 'katalog_model' && !satirlar('katalog_model_gorsel').some((g) => g.model_id === aday.id && g.durum !== 'arsiv')) {
      hatalar.push('yayina gecen modelin gorseli yok')
    }
    return hatalar
  }

  function yukle({ kiraci, tablo, yuk, kaynak, kuru }) {
    const rol = rolDurum === 'claim' ? (claims.role ?? null) : null
    const uid = uidDurum === 'claim' ? (claims.sub ?? null) : null
    let sinif
    if (kaynak === 'panel') {
      if (rol !== 'authenticated' || uid === null) throw new Error(`katalog: panel cagrisi oturumlu yonetici ister (rol=${String(rol)}, uid=${String(uid)}) 42501`)
      if (!YONETICILER.includes(claims.app_metadata?.user_role)) throw new Error('katalog: yonetici degil 42501')
      if (claims.app_metadata?.tenant_id !== kiraci) throw new Error('katalog: yetkisiz (kiraci) 42501')
      const p = profiller.get(uid)
      if (p === undefined || !YONETICILER.includes(p.role) || p.tenant !== kiraci) throw new Error('katalog: yetkisiz (profil) 42501')
      sinif = 'y'
    } else {
      if (rol !== 'service_role') throw new Error(`katalog: ${kaynak} yalniz service_role ile cagrilir (auth.role() = ${String(rol)}) 42501`)
      sinif = 'p'
    }
    if (!kiracilar.has(kiraci)) throw new Error('katalog: kiraci yok 23503')
    const k = kural(tablo)
    const yazilabilir = new Set(sinif === 'p' ? k.p : k.y)
    const fk = fkKolonlari(tablo)
    const mevcut = tablom(tablo)
    const girdi = JSON.parse(yuk)
    const rapor = girdi.map((satir, i) => {
      const hatalar = []
      for (const kolon of Object.keys(satir)) {
        if (!yazilabilir.has(kolon) && !k.anahtar.includes(kolon)) hatalar.push(`kolon bu kaynagin kumesinde degil: ${kolon}`)
      }
      for (const [kolon, ebeveyn] of Object.entries(fk)) {
        if (kolon in satir && !idleri(ebeveyn).has(satir[kolon])) hatalar.push(`ebeveyn kaydi yok: ${kolon}`)
      }
      const anahtar = k.anahtar.map((a) => String(satir[a])).join('|')
      const eski = mevcut.get(anahtar)
      if (eski === undefined && sinif === 'y') hatalar.push('yeni satir yaratilamaz: panel yalniz mevcut satirin durumunu gunceller')
      const aday = { ...(eski ?? { durum: 'taslak' }), ...satir }
      if (hatalar.length === 0 && aday.durum === 'yayinda' && eski?.durum !== 'yayinda') hatalar.push(...yayinKurallari(tablo, aday, fk))
      const degisti = eski === undefined || Object.entries(satir).some(([a, d]) => eski[a] !== d)
      return { sira: i + 1, anahtar, hatalar, eski, aday, islem: eski === undefined ? 'ekle' : degisti ? 'guncelle' : 'degismez' }
    })
    const hata = rapor.filter((r) => r.hatalar.length > 0).length
    const ozet = { toplam: girdi.length, ekle: 0, guncelle: 0, degismez: 0, hata }
    for (const r of rapor) if (r.hatalar.length === 0) ozet[r.islem] += 1
    if (!kuru && hata > 0) throw new Error(`katalog_yukle: ${hata} satir reddedildi, hicbir satir yazilmadi`)
    if (!kuru) {
      for (const r of rapor) {
        if (r.islem === 'degismez') continue
        mevcut.set(r.anahtar, r.eski === undefined ? { id: yeniId(), ...r.aday } : r.aday)
      }
    }
    return JSON.stringify({
      tablo,
      ok: hata === 0,
      yazildi: !kuru && hata === 0,
      kuru_kosu: kuru,
      ozet,
      satirlar: rapor.map(({ sira, anahtar, hatalar }) => ({ sira, anahtar, hatalar })),
    })
  }

  const gorunur = (tablo, satir) => {
    if (satir.durum !== 'yayinda') return false
    for (const [kolon, ebeveyn] of Object.entries(fkKolonlari(tablo))) {
      if (ebeveyn === tablo || satir[kolon] === undefined || satir[kolon] === null) continue
      const e = idyle(ebeveyn, satir[kolon])
      if (e === undefined || !gorunur(ebeveyn, e)) return false
    }
    return true
  }

  const kosucu = (sql) => {
    cagrilar.push({ sql })
    if (/\$tohum_koruma\$/.test(sql)) korumaGecti(sql)
    const ayar = /set_config\('request\.jwt\.claims', '(\{[^']*\})', (?:false|true)\)/.exec(sql)
    if (/create or replace function auth\.role\(\)/.test(sql)) {
      cagrilar.at(-1).tur = 'auth-rol'
      korumaGecti(sql)
      if (rolDurum === 'stub') rolDurum = 'claim'
      return ''
    }
    if (/create or replace function auth\.uid\(\)/.test(sql)) {
      cagrilar.at(-1).tur = 'auth-uid'
      korumaGecti(sql)
      if (uidDurum === 'stub') uidDurum = 'claim'
      return ''
    }
    if (/insert into public\.tenants/.test(sql)) {
      cagrilar.at(-1).tur = 'kiraci'
      kiracilar.add(/values \('([^']+)'/.exec(sql)[1])
      return ''
    }
    if (/insert into auth\.users/.test(sql)) {
      cagrilar.at(-1).tur = 'yonetici'
      korumaGecti(sql)
      if (ayar !== null) claims = JSON.parse(ayar[1])
      // enforce_role_change: ayrıcalıklı rol oturumsuz bağlamda yalnız service_role ile atanır.
      if (rolDurum !== 'claim' || claims.role !== 'service_role') throw new Error('oturumsuz baglamda ayricalikli rol atanamaz (admin)')
      const uid = /insert into auth\.users \(id, email\) values \('([^']+)'/.exec(sql)[1]
      const pr = /insert into public\.user_profiles \(id, role, tenant_id\) values \('([^']+)', '([^']+)', '([^']+)'\)/.exec(sql)
      kullanicilar.add(uid)
      if (pr === null || pr[1] !== uid || !kullanicilar.has(pr[1])) throw new Error('user_profiles: auth.users satiri yok (FK)')
      profiller.set(pr[1], { role: pr[2], tenant: pr[3] })
      return ''
    }
    if (ayar !== null) claims = JSON.parse(ayar[1])
    const kimlik = /select coalesce\(jsonb_object_agg\(t\.(kod|sku), t\.id\), '\{\}'::jsonb\) from public\.(\w+) t where t\.tenant_id = '([^']+)'/.exec(sql)
    if (kimlik !== null) {
      cagrilar.at(-1).tur = 'kimlik'
      return JSON.stringify(Object.fromEntries(satirlar(kimlik[2]).map((s) => [s[kimlik[1]], s.id])))
    }
    const y = /katalog_yukle\('([^']+)', '([^']+)', \$tohum\$([\s\S]*?)\$tohum\$::jsonb, '([^']+)', (true|false)\)/.exec(sql)
    if (y !== null) {
      const [, kiraci, tablo, yuk, kaynak, kuruMetni] = y
      Object.assign(cagrilar.at(-1), { tur: 'yukle', tablo, kaynak, kuru: kuruMetni === 'true', yuk, kiraci, claims: { ...claims }, sira: (yukleSayaci += 1) })
      return yukle({ kiraci, tablo, yuk, kaynak, kuru: kuruMetni === 'true' })
    }
    if (/jsonb_build_object\(/.test(sql)) {
      const anon = /set local role anon/.test(sql)
      cagrilar.at(-1).tur = anon ? 'anon-sayim' : 'toplam-sayim'
      if (anon && !/set_config\('request\.jwt\.claims', '\{\}'/.test(sql)) throw new Error('anon sayimi bos claim ile kosmali')
      const adlar = [...sql.matchAll(/'(\w+)', \(select count\(\*\) from public\.(\w+)\)/g)].map((m) => m[2])
      const sonuc = {}
      for (const t of adlar) {
        const hepsi = satirlar(t)
        sonuc[t] = anon ? hepsi.filter((s) => gorunur(t, s) && t !== anonGizle).length : hepsi.length
      }
      return JSON.stringify(sonuc)
    }
    throw new Error(`sahte veritabani: taninmayan SQL: ${sql.slice(0, 140)}`)
  }
  return { kosucu, depo, cagrilar, profiller, kullanicilar, durum: () => ({ rolDurum, uidDurum }), satirlar }
}

const hedef = (db, ek = {}) => ({ kok: KOK, ...BAGLANTI, kosucu: db.kosucu, ...ek })
const paketYaz = (db) => tohumuGolgeyeYaz({ kok: KOK, ...BAGLANTI, kosucu: db.kosucu })
const yukleler = (db, kaynak) => db.cagrilar.filter((c) => c.tur === 'yukle' && (kaynak === undefined || c.kaynak === kaynak))

describe('auth.uid() yerine koyma — SQL metni (B: yalnız gölge, yalnız önsöz stub\'ı, authRolSql ile aynı korumalar)', () => {
  const s = authUidSql()

  it('koruma create\'ten ÖNCE: adında golge geçmeyen veritabanında İSTİSNA; yalnız auth.uid() değişir', () => {
    expect(s.indexOf(`current_database() !~ 'golge'`)).toBeGreaterThan(-1)
    expect(s.indexOf(`current_database() !~ 'golge'`)).toBeLessThan(s.indexOf('create or replace function auth.uid()'))
    expect(s.indexOf('raise exception')).toBeLessThan(s.indexOf('create or replace function'))
    expect([...s.matchAll(/create or replace function ([\w.]+)/g)].map((m) => m[1])).toEqual(['auth.uid'])
    expect(s).not.toMatch(/\b(drop|truncate|delete|alter|grant|revoke|insert|update)\b/i)
    expect(s).not.toMatch(/public\./)
  })

  it('yalnız önsözün NULL stub\'ı (ya da tanımsız fonksiyon) değiştirilir; gerçek Supabase gövdesine dokunulmaz', () => {
    expect(s).toMatch(/v_kaynak is null or v_kaynak ~ 'null::uuid'/)
    // pg_proc üzerinden okur: yalnız auth şemasındaki, argümansız uid()
    expect(s).toMatch(/n\.nspname = 'auth' and p\.proname = 'uid' and p\.pronargs = 0/)
  })

  it('claim ifadesi: `sub` anahtarı, uuid; boş claim NULL döner (kimlik kendiliğinden açılmaz)', () => {
    expect(s).toContain(`nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'`)
    expect(s).toMatch(/::uuid/)
    expect(s).toMatch(/nullif\(nullif\(current_setting/)
  })

  it('dolar etiketleri dengeli ve yerine koyma gövdesi ile dış blok farklı etiket kullanır', () => {
    for (const etiket of ['$tohum_uid$', '$tohum_kimlik$']) expect(s.split(etiket).length - 1).toBe(2)
  })

  it('authRolSql ile AYNI koruma deseni: iki yerine koyma da golge denetimi + stub denetimi taşır', () => {
    for (const metin of [s, authRolSql()]) {
      expect(metin).toMatch(/current_database\(\) !~ 'golge'/)
      expect(metin).toMatch(/v_kaynak is null or v_kaynak ~ 'null::/)
      expect(metin).toMatch(/using errcode = '42501'/)
    }
  })

  it('golgeKorumaSql: eylem adı sabit karakter kümesiyle sınırlı (SQL metnine gömüldüğü için)', () => {
    expect(golgeKorumaSql('panel yolundan katalog_yukle')).toMatch(/current_database\(\) !~ 'golge'/)
    for (const kotu of ["x'; drop table a; --", 'a$tohum_koruma$b', '', 'A', 'x\ny', undefined]) expect(() => golgeKorumaSql(kotu), String(kotu)).toThrow(KapiHatasi)
  })
})

describe('test yöneticisi kimliği ve panel claim\'i', () => {
  it('sabit uuid; auth.users (id, email) + user_profiles (id, role, tenant_id); parola ya da sır YOK; yalnız gölgede', () => {
    expect(YONETICI_UID).toMatch(UUID)
    const sql = yoneticiKimligiSql(VARSAYILAN_KIRACI)
    expect(sql.indexOf(`current_database() !~ 'golge'`)).toBeGreaterThan(-1)
    expect(sql.indexOf(`current_database() !~ 'golge'`)).toBeLessThan(sql.indexOf('insert into'))
    expect([...sql.matchAll(/insert into ([\w.]+) \(([^)]*)\)/g)].map((m) => [m[1], m[2]])).toEqual([
      ['auth.users', 'id, email'],
      ['public.user_profiles', 'id, role, tenant_id'],
    ])
    expect(sql).toContain(YONETICI_UID)
    expect(sql).toContain(VARSAYILAN_KIRACI)
    expect(sql).toMatch(/'admin'/)
    expect(sql).not.toMatch(/passw|parola|sifre|secret|token|encrypted|api[_-]?key|jwt_secret/i)
    expect(sql).toMatch(/\.invalid'/) // gerçek bir adres değil (RFC 2606)
    expect(sql).toMatch(/on conflict \(id\) do (nothing|update)/g)
    // enforce_role_change: ayrıcalıklı profil yazımı service_role bağlamı ister; aynı SQL grubunda ayarlanır.
    expect(sql.indexOf(`set_config('request.jwt.claims', '{"role":"service_role"}'`)).toBeLessThan(sql.indexOf('insert into auth.users'))
  })

  it('kiracı uuid olmayan değer SQL\'e gömülmez', () => {
    for (const k of ["x'; drop table a; --", '', undefined, 'default']) expect(() => yoneticiKimligiSql(k), String(k)).toThrow(KapiHatasi)
  })

  it('panelClaims: M2 panel kapısının istediği alanlar; tek tırnak yok (SQL metnine gömülür)', () => {
    const c = JSON.parse(panelClaims(VARSAYILAN_KIRACI))
    expect(c).toEqual({ role: 'authenticated', sub: YONETICI_UID, app_metadata: { tenant_id: VARSAYILAN_KIRACI, user_role: 'admin' } })
    expect(panelClaims(VARSAYILAN_KIRACI)).not.toContain("'")
    expect(() => panelClaims('x')).toThrow(KapiHatasi)
    // M2 metni gerçekten bunları okur (sahte DB'nin sözleşmesi uydurma değil)
    expect(M2).toContain(`v_claims -> 'app_metadata' ->> 'tenant_id'`)
    expect(M2).toMatch(/v_rol is distinct from 'authenticated' or auth\.uid\(\) is null/)
  })

  it('anon sayım SQL\'i: golge koruması, anon rolü, BOŞ claim; her tablo adı izinli listeden', () => {
    const sql = anonSayimSql(['katalog_marka', 'katalog_model'])
    expect(sql).toMatch(/current_database\(\) !~ 'golge'/)
    expect(sql).toMatch(/set local role anon/)
    expect(sql).toMatch(/set_config\('request\.jwt\.claims', '\{\}', true\)/)
    expect(sql).toMatch(/begin;[\s\S]*commit;/)
    expect(() => anonSayimSql(['katalog_marka; drop table x'])).toThrow(/tablo/)
    expect(() => anonSayimSql(['auth.users'])).toThrow(/tablo/)
  })
})

describe('kapılar — HİÇBİR SQL koşmadan reddeder (mevcut kapı yeni yayın yolunda da sınanır)', () => {
  const ret = [
    ['yanlış kiracı', { kiraci: YANLIS_KIRACI }],
    ['gölge olmayan ad', { veritabani: 'venthub' }],
    ['küme altyapısı adı', { veritabani: 'postgres' }],
    ['URL kipi', { url: 'postgresql://postgres@localhost/golge_x#?host=db.abcdefghijklmnopqrst.supabase.co' }],
    ['hedef yok', { konteyner: undefined, veritabani: undefined }],
  ]
  it.each(ret)('%s', (_ad, ek) => {
    const db = sahteGolge()
    expect(() => yayinaAlGolgede(hedef(db, ek))).toThrow(KapiHatasi)
    expect(db.cagrilar).toHaveLength(0)
  })

  it('SQL içindeki koruma: kapıyı geçse bile adında golge geçmeyen VERİTABANINDA hiçbir şey kurulmaz ve yayın çağrısı yapılmaz', () => {
    const db = sahteGolge({ veritabaniAdi: 'venthub' }) // koşucu yanlış hedefe bağlanmış
    expect(() => yayinaAlGolgede(hedef(db))).toThrow(/golge/)
    expect(db.durum()).toEqual({ rolDurum: 'stub', uidDurum: 'stub' })
    expect(yukleler(db)).toHaveLength(0)
    expect(db.profiller.size).toBe(0)
    expect(db.kullanicilar.size).toBe(0)
  })
})

describe('yayına alma — tam akış (paket tohumu -> panel yolundan yayın -> anon doğrulama)', () => {
  const beklenenAnon = {
    katalog_marka: 7,
    katalog_kategori: 33,
    katalog_kategori_baglanti: 1,
    katalog_ust_aile: 17,
    uygulama_alani: 1,
    // 15 Aralık tohumu (URN-201): canlı eşi olmayan seri 58 -> 59 (vortice-ca-we-d; modelleri görselsiz olduğundan model sayısı aynı kalır).
    katalog_aile: 59,
    katalog_aile_uygulama: 59,
    katalog_model: 721,
    katalog_model_gorsel: 721,
  }
  const calistir = (db = sahteGolge()) => {
    paketYaz(db)
    const sonuc = yayinaAlGolgede(hedef(db))
    return { db, sonuc }
  }

  it('paket tohumundan SONRA yayına alır: anon vitrin sayıları beklenen (yer tutucu dal ve görselsiz modeller görünmez)', () => {
    const { db, sonuc } = calistir()
    expect(sonuc.anon.anon).toEqual(beklenenAnon)
    expect(sonuc.anon.sapma).toEqual([])
    // Yazılan toplam: taslak satırlar yazılı ama vitrin görmüyor (aile 105 -> 59; model 1302 -> 721; kategori 34 -> 33).
    expect(sonuc.anon.toplam).toMatchObject({ katalog_aile: 105, katalog_model: 1302, katalog_kategori: 34, uygulama_alani: 6, katalog_model_gorsel: 1157 })
    expect(yayinCikisKodu(sonuc)).toBe(0)
    expect(yayinBaslikSatiri(sonuc)).toMatch(/YAYINA ALINDI/)
    const taslakKategori = db.satirlar('katalog_kategori').filter((k) => k.durum !== 'yayinda')
    expect(taslakKategori.map((k) => k.kod)).toEqual(['tohum-yer-tutucu'])
    expect(db.satirlar('katalog_model').filter((m) => m.durum !== 'yayinda')).toHaveLength(581) // 1302 - 721
    expect(db.satirlar('uygulama_alani').filter((a) => a.durum === 'yayinda').map((a) => a.kod)).toEqual(['tohum-yer-tutucu'])
  })

  it('sıra: gölge koruması, auth.role, auth.uid, kiracı, yönetici kimliği -> ilk panel çağrısından ÖNCE; adımlar plan sırasında', () => {
    const { db, sonuc } = calistir()
    const ilkPanel = db.cagrilar.findIndex((c) => c.tur === 'yukle' && c.kaynak === 'panel')
    const paketSonu = db.cagrilar.map((c) => c.kaynak).lastIndexOf('katalog_betigi')
    expect(paketSonu).toBeGreaterThan(-1)
    expect(paketSonu).toBeLessThan(ilkPanel)
    const hazirlik = db.cagrilar.slice(paketSonu + 1, ilkPanel).map((c) => c.tur)
    expect(hazirlik).toEqual(['auth-rol', 'auth-uid', 'kiraci', 'yonetici'])
    const plan = yayinPlani(tohumSatirlari(adresJsonOku(KOK)))
    const panelTablolar = yukleler(db, 'panel').filter((c) => !c.kuru).map((c) => c.tablo)
    const beklenen = plan.adimlar.flatMap((a) => Array.from({ length: Math.ceil(a.satirlar.length / 100) }, () => a.tablo))
    expect(panelTablolar).toEqual(beklenen)
    expect(sonuc.tablolar.map((t) => t.tablo)).toEqual(plan.adimlar.map((a) => a.tablo))
  })

  it('her panel yazımından HEMEN ÖNCE aynı yükle kuru koşu; kuru true, yazım false; kaynak panel; claim oturumlu yönetici', () => {
    const { db } = calistir()
    const y = yukleler(db, 'panel')
    expect(y.length).toBeGreaterThan(0)
    expect(y.length % 2).toBe(0)
    for (let i = 0; i < y.length; i += 2) {
      expect(y[i].kuru, `çağrı ${i}`).toBe(true)
      expect(y[i + 1].kuru, `çağrı ${i + 1}`).toBe(false)
      expect(y[i + 1].tablo).toBe(y[i].tablo)
      expect(y[i + 1].yuk).toBe(y[i].yuk)
    }
    for (const c of y) {
      expect(c.kiraci).toBe(VARSAYILAN_KIRACI)
      expect(c.claims).toEqual({ role: 'authenticated', sub: YONETICI_UID, app_metadata: { tenant_id: VARSAYILAN_KIRACI, user_role: 'admin' } })
      expect(c.sql.indexOf('$tohum_koruma$')).toBeGreaterThan(-1) // her panel çağrısı kendi gölge korumasını taşır
      expect(c.sql.indexOf('$tohum_koruma$')).toBeLessThan(c.sql.indexOf('katalog_yukle'))
      expect(JSON.parse(c.yuk).length).toBeLessThanOrEqual(200) // M2 panel tavanı
    }
  })

  it('panel satırı YALNIZ iş anahtarı + durum taşır; tenant_id, id, sira, ad ve slug YOK; kimlikler uuid', () => {
    const { db } = calistir()
    for (const c of yukleler(db, 'panel')) {
      const k = kural(c.tablo)
      for (const satir of JSON.parse(c.yuk)) {
        expect(Object.keys(satir).sort(), c.tablo).toEqual([...k.anahtar, 'durum'].sort())
        expect(satir.durum).toBe('yayinda')
        for (const [kolon, deger] of Object.entries(satir)) if (kolon.endsWith('_id')) expect(deger).toMatch(UUID)
      }
    }
  })

  it('paket çağrıları (tohum) service_role, panel çağrıları authenticated claim ile: iki yol birbirine karışmaz', () => {
    const { db } = calistir()
    for (const c of yukleler(db, 'katalog_betigi')) expect(c.claims).toEqual({ role: 'service_role' })
    for (const c of yukleler(db, 'panel')) expect(c.claims.role).toBe('authenticated')
    expect(yukleler(db, 'katalog_betigi').length).toBeGreaterThan(0)
  })

  it('ikinci koşu idempotent: hiçbir satır eklenmez ya da güncellenmez, anon sayıları aynı', () => {
    const { db } = calistir()
    const once = JSON.stringify([...db.depo].map(([t, m]) => [t, [...m.values()]]))
    const sonuc2 = yayinaAlGolgede(hedef(db))
    expect(sonuc2.tablolar.every((t) => t.ekle === 0 && t.guncelle === 0 && t.degismez === t.toplam)).toBe(true)
    expect(JSON.stringify([...db.depo].map(([t, m]) => [t, [...m.values()]]))).toBe(once)
    expect(sonuc2.anon.anon).toEqual(beklenenAnon)
  })

  it('auth.uid() yerine koyma OLMADAN panel kapısı DÜŞER (NULL stub): yerine koyma gerçekten gerekli', () => {
    const db = sahteGolge()
    paketYaz(db)
    const uidsiz = (sql) => (/create or replace function auth\.uid\(\)/.test(sql) ? '' : db.kosucu(sql))
    expect(() => yayinaAlGolgede({ ...hedef(db), kosucu: uidsiz })).toThrow(/oturumlu yonetici/)
    expect(yukleler(db, 'panel').filter((c) => !c.kuru)).toHaveLength(0)
    expect(db.durum().uidDurum).toBe('stub')
  })

  it('yönetici profili olmadan (kimlik SQL\'i atlanırsa) panel kapısı DÜŞER: kapı kimlik taklidiyle değil gerçek satırla açılır', () => {
    const db = sahteGolge()
    paketYaz(db)
    const profilsiz = (sql) => (/insert into auth\.users/.test(sql) ? '' : db.kosucu(sql))
    expect(() => yayinaAlGolgede({ ...hedef(db), kosucu: profilsiz })).toThrow(/profil/)
  })

  it('paket tohumu YOKSA (boş gölge) yayın başlamaz: ebeveyn kimliği yok, hiçbir panel yazımı yapılmaz', () => {
    const db = sahteGolge()
    expect(() => yayinaAlGolgede(hedef(db))).toThrow(/yaratilamaz|ebeveyn|kimlik/)
    expect(yukleler(db, 'panel').filter((c) => !c.kuru)).toHaveLength(0)
  })

  it('kuru koşu reddederse o adım ve sonrası için HİÇ yazım çağrısı yapılmaz; öncekiler yayında kalır', () => {
    const db = sahteGolge()
    paketYaz(db)
    // Seri adımından önce, bir seriye ad_en boşaltılır: M2 "yayında ad_en zorunlu" kuru koşuda reddeder.
    const yerTutucuId = db.satirlar('katalog_kategori').find((k) => k.kod === 'tohum-yer-tutucu').id
    const bozukSeri = db.satirlar('katalog_aile').find((s) => s.kategori_id !== yerTutucuId) // yayın planındaki bir seri
    bozukSeri.ad_en = ''
    expect(() => yayinaAlGolgede(hedef(db))).toThrow(/katalog_aile.*REDDETTI|ad_en/)
    const yazimlar = yukleler(db, 'panel').filter((c) => !c.kuru).map((c) => c.tablo)
    expect(yazimlar).not.toContain('katalog_aile')
    expect(yazimlar).not.toContain('katalog_model')
    expect(yazimlar).toContain('katalog_kategori')
    expect(db.satirlar('katalog_aile').filter((a) => a.durum === 'yayinda')).toHaveLength(0)
  })

  it('anon sayısı beklenenden farklıysa SESSİZ GEÇMEZ: sapma raporlanır, çıkış 1', () => {
    const db = sahteGolge({ anonGizle: 'katalog_model' })
    paketYaz(db)
    expect(() => yayinaAlGolgede(hedef(db))).toThrow(/anon.*katalog_model/)
  })

  it('görseli olmayan modeller ve yer tutucu dalın modelleri anon vitrinde YOK (RLS: çocuk ve ebeveyn yayında)', () => {
    const { db } = calistir()
    const gorunmeyen = new Set(['AVE-13050', 'AVE-13051', 'SEA-810105'])
    for (const m of db.satirlar('katalog_model').filter((x) => gorunmeyen.has(x.sku))) expect(m.durum).toBe('taslak')
  })
})

describe('golge-kur.mjs --yayinla bağlantısı', () => {
  const betik = join(KOK, 'scripts/db/golge-kur.mjs')
  const kod = () =>
    readFileSync(betik, 'utf8')
      .split('\n')
      .filter((l) => {
        const t = l.trim()
        return !t.startsWith('*') && !t.startsWith('//') && !t.startsWith('/*')
      })
      .join('\n')

  it('--yayinla YALNIZ --tohum ile geçerli: tek başına açık ret, çıkış 2, Docker\'a dokunmadan', () => {
    for (const args of [['--yayinla'], ['--yayinla', '--ad', 'golge_x'], ['--ad', 'golge_x', '--yayinla']]) {
      const r = spawnSync(process.execPath, [betik, ...args], { encoding: 'utf8', timeout: 30_000 })
      expect(r.status, args.join(' ')).toBe(2)
      expect(r.stderr).toMatch(/--yayinla.*--tohum/)
    }
  })

  it('yayın adımı yalnız bayrağın altında ve tohum yazımından SONRA, GOLGE HAZIR\'dan ÖNCE çağrılır', () => {
    const k = kod()
    expect(k).toMatch(/from '\.\/tohum\/yayin\.mjs'/)
    expect(k).toMatch(/const YAYINLA = bayrak\('yayinla'\)/)
    expect([...k.matchAll(/yayinaAlGolgede\(/g)]).toHaveLength(1)
    expect(k.indexOf('yayinaAlGolgede(')).toBeGreaterThan(k.indexOf('tohumuGolgeyeYaz('))
    expect(k.indexOf('yayinaAlGolgede(')).toBeLessThan(k.indexOf('GOLGE HAZIR'))
    const oncesi = k.slice(0, k.indexOf('yayinaAlGolgede('))
    const acilis = oncesi.lastIndexOf('if (YAYINLA) {')
    expect(acilis).toBeGreaterThan(-1)
    expect(oncesi.slice(acilis)).not.toMatch(/\n\}/)
  })

  it('yayın çağrısı yalnız Docker hedefi alır (url yok) ve kapılar veritabanı YARATILMADAN önce koşar', () => {
    const k = kod()
    expect(k).toMatch(/yayinaAlGolgede\(\{ kok: KOK, kiraci: KIRACI, konteyner: KONTEYNER, veritabani: VERITABANI \}\)/)
    expect(k).not.toMatch(/\burl\s*:/)
    expect(k.indexOf('tohumOnKapi(')).toBeLessThan(k.indexOf('create database'))
  })

  it('başlık yorumu auth.role() VE auth.uid() değişikliğinin gölgede KALICI olduğunu söyler (doğrulayıcı notu)', () => {
    const baslik = readFileSync(betik, 'utf8').split('*/')[0]
    expect(baslik).toMatch(/--tohum/)
    expect(baslik).toMatch(/--yayinla/)
    expect(baslik).toMatch(/auth\.role\(\)/)
    expect(baslik).toMatch(/auth\.uid\(\)/)
    expect(baslik).toMatch(/KALICI/)
  })
})

describe('yayin.mjs CLI', () => {
  it('`--url` (her biçim) açık ret ve çıkış 2; Docker\'a hiç dokunmadan', () => {
    const betik = join(KOK, 'scripts/db/tohum/yayin.mjs')
    for (const args of [['--url', 'postgresql://postgres@localhost/golge_x#?host=db.abcdefghijklmnopqrst.supabase.co'], ['--url=postgresql://postgres@localhost/golge_x'], ['--url']]) {
      const r = spawnSync(process.execPath, [betik, ...args], { encoding: 'utf8', timeout: 30_000 })
      expect(r.status, args.join(' ')).toBe(2)
      expect(r.stderr).toMatch(/REDDEDILDI.*URL kipi YOK/)
    }
  })
})
