// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-SATIS-TALEP-IZIN-1 · STS-81: satis_talep pazarlama izni kolonları.
 *
 * Migration METNİNİ okur (davranış testi: `sts81-satis-talep-pazarlama-izni-pg.test.ts`). Korunan kararlar:
 *   - üç kolon, doğru tipte: pazarlama_izni boolean not null default false; zaman ve sürüm null olabilir.
 *   - iki isimli CHECK: izin-kanıt tutarlılığı ve sürüm biçimi (YYYY-MM-DD).
 *   - RLS, politika, grant ve fonksiyon satırı YOK (yetki modeli STS-46'dan olduğu gibi kalır).
 *   - atomik (begin/commit), zaman aşımı, damga 14 hane, geri alma dosyası onay kapılı.
 * Sabotaj kolu: her denetim, korunan satırı bozulmuş bir kopyada KIRMIZI vermelidir.
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261224150000'
const MIG_AD = `${DAMGA}_sts81_satis_talep_pazarlama_izni.sql`
const GERI_AD = `${DAMGA}_sts81_satis_talep_pazarlama_izni.geri-al.sql`
const MIG = fs.readFileSync(path.join(KOK, 'supabase/migrations', MIG_AD), 'utf8').replace(/\r\n/g, '\n')
const GERI = fs.readFileSync(path.join(KOK, 'scripts/db/geri-alma', GERI_AD), 'utf8').replace(/\r\n/g, '\n')

/** Yorum satırları atılmış çalıştırılabilir metin. */
function kod(s: string): string {
  return s
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => !/^\s*--/.test(l))
    .join('\n')
}
const M = kod(MIG)
/** Onay yoksa ve izinli satır varsa reddeden koşul (sts46 geri alma kalıbı). */
const GERI_SAYIM = /select count\(\*\) from public\.satis_talep where pazarlama_izni or pazarlama_izni_geri_alindi_at is not null/
const ONAY_KAPISI = /v_say > 0 and coalesce\(current_setting\('sts81\.geri_alma_veri_silme_onayi', true\), ''\) <> 'evet' then\s+raise exception/

/** Boşluklar tek aralığa indirilmiş kanıt kısıtı gövdesi (constraint adından sonrası). */
function kanit(m: string): string {
  const i = m.indexOf('add constraint satis_talep_pazarlama_izni_kanit_ck')
  if (i < 0) return ''
  const duz = m.slice(i).replace(/\s+/g, ' ')
  const j = duz.indexOf('; end if')
  return j < 0 ? duz : duz.slice(0, j)
}
const HAL_A = '(pazarlama_izni and pazarlama_izni_at is not null and pazarlama_izni_metin_surumu is not null and pazarlama_izni_dil is not null and pazarlama_izni_geri_alindi_at is null)'
const HAL_B = '(not pazarlama_izni and pazarlama_izni_at is not null and pazarlama_izni_metin_surumu is not null and pazarlama_izni_dil is not null and pazarlama_izni_geri_alindi_at is not null and pazarlama_izni_geri_alindi_at >= pazarlama_izni_at)'
const HAL_C = '(not pazarlama_izni and pazarlama_izni_at is null and pazarlama_izni_metin_surumu is null and pazarlama_izni_dil is null and pazarlama_izni_geri_alindi_at is null)'

const KONTROLLER: Record<string, (m: string) => boolean> = {
  'pazarlama_izni boolean not null default false': (m) =>
    /alter table public\.satis_talep add column if not exists pazarlama_izni boolean not null default false;/.test(m),
  'pazarlama_izni_at timestamptz null': (m) =>
    /alter table public\.satis_talep add column if not exists pazarlama_izni_at timestamptz;/.test(m),
  'pazarlama_izni_metin_surumu text null': (m) =>
    /alter table public\.satis_talep add column if not exists pazarlama_izni_metin_surumu text;/.test(m),
  'pazarlama_izni_dil text null': (m) =>
    /alter table public\.satis_talep add column if not exists pazarlama_izni_dil text;/.test(m),
  'pazarlama_izni_geri_alindi_at timestamptz null': (m) =>
    /alter table public\.satis_talep add column if not exists pazarlama_izni_geri_alindi_at timestamptz;/.test(m),
  'kanıt CHECK (a): izin true, zaman+sürüm+dil dolu, geri alınma null': (m) => kanit(m).includes(HAL_A),
  'kanıt CHECK (b): geri alınmış, dördü dolu ve geri alınma >= verilme': (m) => kanit(m).includes(HAL_B),
  'kanıt CHECK (c): hiç verilmemiş, dördü null': (m) => kanit(m).includes(HAL_C),
  'kanıt CHECK yalnız bu üç hâl (or ile bağlı, not valid)': (m) => kanit(m).includes(`check ( ${HAL_A} or ${HAL_B} or ${HAL_C} ) not valid`),
  'dil CHECK yalnız tr ve en': (m) =>
    /constraint satis_talep_pazarlama_izni_dil_ck\s+check \(pazarlama_izni_dil is null or pazarlama_izni_dil in \('tr', 'en'\)\) not valid/.test(m),
  'sürüm biçimi CHECK': (m) =>
    /constraint satis_talep_pazarlama_izni_surum_ck\s+check \(pazarlama_izni_metin_surumu is null or pazarlama_izni_metin_surumu ~ '\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}\$'\) not valid/.test(m),
  'kısıtlar eklendikten sonra doğrulanır': (m) =>
    /validate constraint satis_talep_pazarlama_izni_kanit_ck;/.test(m) &&
    /validate constraint satis_talep_pazarlama_izni_surum_ck;/.test(m) &&
    /validate constraint satis_talep_pazarlama_izni_dil_ck;/.test(m),
  'kısıt eklemesi idempotent (pg_constraint kontrolü)': (m) =>
    (m.match(/if not exists \(select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_(kanit|surum|dil)_ck'/g) ?? []).length === 3,
  'kolon yorumları (yazım yalnız uç)': (m) =>
    /comment on column public\.satis_talep\.pazarlama_izni is/.test(m) &&
    /comment on column public\.satis_talep\.pazarlama_izni_at is/.test(m) &&
    /comment on column public\.satis_talep\.pazarlama_izni_metin_surumu is/.test(m) &&
    /comment on column public\.satis_talep\.pazarlama_izni_dil is/.test(m) &&
    /comment on column public\.satis_talep\.pazarlama_izni_geri_alindi_at is/.test(m) &&
    /yalnız izin false iken dolu; verilme zamanı, sürüm ve dil geri alınmış kayıtta da kalır/.test(m) &&
    /Yazım yalnız uç/.test(m) &&
    /talep satırıyla birlikte saklanır ve silinir/.test(m),
  'yetkiye dokunmaz: RLS, politika, grant, revoke, fonksiyon yok': (m) =>
    !/((enable|disable|force|no force) row level security|create policy|drop policy|alter policy|\bgrant\b|\brevoke\b|create (or replace )?function|create trigger)/i.test(m),
  'yalnız satis_talep değişir': (m) => !/(alter|drop|create) table (if (not )?exists )?(?!public\.satis_talep\b)/i.test(m),
}

describe('INV-SATIS-TALEP-IZIN-1 · satis_talep pazarlama izni migration (STS-81)', () => {
  for (const [ad, denetim] of Object.entries(KONTROLLER)) {
    it(ad, () => {
      expect(denetim(M), ad).toBe(true)
    })
  }

  it('sabotaj: korunan satırlar bozulunca denetimler KIRMIZI olur (kapı kör değil)', () => {
    const sabote: Array<[string, (m: string) => string]> = [
      ['pazarlama_izni boolean not null default false', (m) => m.replace('boolean not null default false', 'boolean')],
      ['pazarlama_izni_at timestamptz null', (m) => m.replace('add column if not exists pazarlama_izni_at timestamptz;', 'add column if not exists pazarlama_izni_at text;')],
      ['pazarlama_izni_metin_surumu text null', (m) => m.replace('add column if not exists pazarlama_izni_metin_surumu text;', 'add column if not exists pazarlama_izni_metin_surumu text not null;')],
      ['pazarlama_izni_dil text null', (m) => m.replace('add column if not exists pazarlama_izni_dil text;', 'add column if not exists pazarlama_izni_dil text not null;')],
      ['pazarlama_izni_geri_alindi_at timestamptz null', (m) => m.replace('add column if not exists pazarlama_izni_geri_alindi_at timestamptz;', 'add column if not exists pazarlama_izni_geri_alindi_at date;')],
      ['kanıt CHECK (a): izin true, zaman+sürüm+dil dolu, geri alınma null', (m) => m.replace('pazarlama_izni_dil is not null and pazarlama_izni_geri_alindi_at is null)', 'pazarlama_izni_geri_alindi_at is null)')],
      ['kanıt CHECK (b): geri alınmış, dördü dolu ve geri alınma >= verilme', (m) => m.replace(' and pazarlama_izni_geri_alindi_at >= pazarlama_izni_at)', ')')],
      ['kanıt CHECK (c): hiç verilmemiş, dördü null', (m) => m.replace('and pazarlama_izni_dil is null and pazarlama_izni_geri_alindi_at is null)', 'and pazarlama_izni_geri_alindi_at is null)')],
      ['kanıt CHECK yalnız bu üç hâl (or ile bağlı, not valid)', (m) => m.replace(/\) not valid;\s+end if;\s+if not exists \(select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_surum_ck'/, " or pazarlama_izni) not valid;\n  end if;\n  if not exists (select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_surum_ck'")],
      ['dil CHECK yalnız tr ve en', (m) => m.replace("in ('tr', 'en')", "in ('tr', 'en', 'de')")],
      ['sürüm biçimi CHECK', (m) => m.replace("'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'", "'^[0-9]+$'")],
      ['kısıtlar eklendikten sonra doğrulanır', (m) => m.replace(/alter table public\.satis_talep validate constraint satis_talep_pazarlama_izni_dil_ck;/, '')],
      ['kısıt eklemesi idempotent (pg_constraint kontrolü)', (m) => m.replace("if not exists (select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_kanit_ck'", 'if true or (select 1 from pg_constraint where conname = \'satis_talep_pazarlama_izni_kanit_ck\'')],
      ['kolon yorumları (yazım yalnız uç)', (m) => m.replace(/comment on column public\.satis_talep\.pazarlama_izni_at is/, '-- x\ncomment on column public.satis_talep.baska is')],
      ['yetkiye dokunmaz: RLS, politika, grant, revoke, fonksiyon yok', (m) => m + '\ngrant insert on table public.satis_talep to anon;'],
      ['yalnız satis_talep değişir', (m) => m + '\nalter table public.venthub_quotes add column if not exists x int;'],
    ]
    for (const [ad, boz] of sabote) {
      const denetim = KONTROLLER[ad]
      expect(denetim, `bilinmeyen denetim ${ad}`).toBeTypeOf('function')
      const bozuk = kod(boz(MIG))
      expect(bozuk, `sabotaj etkisiz: ${ad}`).not.toBe(M)
      expect(denetim(bozuk), `kör kapı: ${ad}`).toBe(false)
    }
  })

  it('migration atomik (begin/commit), zaman aşımı koyar ve geri alma yolunu başlıkta gösterir', () => {
    expect(M).toMatch(/\nbegin;/)
    expect(M).toMatch(/\ncommit;\s*$/)
    expect(MIG).toMatch(/set lock_timeout = '5s'/)
    expect(MIG).toMatch(/set statement_timeout = '60s'/)
    expect(MIG).toContain(`scripts/db/geri-alma/${GERI_AD}`)
    for (const baslik of ['NİÇİN', 'NE YAPAR', 'GERİ ALMA', 'DOĞRULAMA']) expect(MIG, baslik).toContain(baslik)
  })

  it('damga 14 hane ve migration klasöründe başka dosyayla çakışmaz; kendinden önceki en yeni damgadan büyüktür', () => {
    expect(MIG_AD).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/)
    const hepsi = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((f) => f.endsWith('.sql'))
    expect(hepsi.filter((f) => f.startsWith(`${DAMGA}_`))).toEqual([MIG_AD])
    const onceki = hepsi.filter((f) => f < MIG_AD).sort().pop()
    expect(onceki, 'önceki migration').toBeDefined()
    expect(onceki!.slice(0, 14) < DAMGA).toBe(true)
  })

  it('geri alma: izinli satır varken onaysız reddeder; kısıt ve kolonları kaldırır; sonunda doğrular', () => {
    const g = kod(GERI)
    expect(g).toMatch(ONAY_KAPISI)
    expect(g).toMatch(GERI_SAYIM)
    expect(g).toMatch(/raise exception 'STS-81 geri alma: satis_talep tablosunda % izinli ya da geri alinmis satir var/)
    expect(g).toMatch(/drop constraint if exists satis_talep_pazarlama_izni_dil_ck/)
    expect(g).toMatch(/drop constraint if exists satis_talep_pazarlama_izni_kanit_ck/)
    expect(g).toMatch(/drop constraint if exists satis_talep_pazarlama_izni_surum_ck/)
    for (const k of ['pazarlama_izni', 'pazarlama_izni_at', 'pazarlama_izni_metin_surumu', 'pazarlama_izni_dil', 'pazarlama_izni_geri_alindi_at']) {
      expect(g, k).toMatch(new RegExp(`drop column if exists ${k};`))
    }
    expect(g).toMatch(/raise exception 'STS-81 geri alma: pazarlama_izni kolonlari kaldi'/)
    expect(g).toMatch(/raise exception 'STS-81 geri alma: pazarlama_izni kisitlari kaldi'/)
    expect(g).toMatch(/\nbegin;/)
    expect(g).toMatch(/\ncommit;\s*$/)
  })

  it('sabotaj: geri alma sayımından geri alınma koşulu çıkarılınca denetim KIRMIZI olur', () => {
    const dar = kod(GERI).replace(' or pazarlama_izni_geri_alindi_at is not null', '')
    expect(dar).not.toBe(kod(GERI))
    expect(GERI_SAYIM.test(dar)).toBe(false)
  })

  it('sabotaj: geri almadan onay kapısı çıkarılınca denetim KIRMIZI olur', () => {
    const onaysiz = kod(GERI).replace(/ and coalesce\(current_setting\('sts81\.geri_alma_veri_silme_onayi', true\), ''\) <> 'evet'/, '')
    expect(onaysiz).not.toBe(kod(GERI))
    expect(ONAY_KAPISI.test(onaysiz)).toBe(false)
  })
})
