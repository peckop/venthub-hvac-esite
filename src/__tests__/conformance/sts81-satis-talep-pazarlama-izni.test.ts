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
const ONAY_KAPISI = /v_say > 0 and coalesce\(current_setting\('sts81\.geri_alma_veri_silme_onayi', true\), ''\) <> 'evet' then\s+raise exception/

const KONTROLLER: Record<string, (m: string) => boolean> = {
  'pazarlama_izni boolean not null default false': (m) =>
    /alter table public\.satis_talep add column if not exists pazarlama_izni boolean not null default false;/.test(m),
  'pazarlama_izni_at timestamptz null': (m) =>
    /alter table public\.satis_talep add column if not exists pazarlama_izni_at timestamptz;/.test(m),
  'pazarlama_izni_metin_surumu text null': (m) =>
    /alter table public\.satis_talep add column if not exists pazarlama_izni_metin_surumu text;/.test(m),
  'kanıt CHECK: izin true ise zaman ve sürüm dolu, false ise ikisi null': (m) =>
    /constraint satis_talep_pazarlama_izni_kanit_ck\s+check \(\s*\(pazarlama_izni and pazarlama_izni_at is not null and pazarlama_izni_metin_surumu is not null\)\s+or \(not pazarlama_izni and pazarlama_izni_at is null and pazarlama_izni_metin_surumu is null\)\s+\) not valid/.test(m),
  'sürüm biçimi CHECK': (m) =>
    /constraint satis_talep_pazarlama_izni_surum_ck\s+check \(pazarlama_izni_metin_surumu is null or pazarlama_izni_metin_surumu ~ '\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}\$'\) not valid/.test(m),
  'kısıtlar eklendikten sonra doğrulanır': (m) =>
    /validate constraint satis_talep_pazarlama_izni_kanit_ck;/.test(m) && /validate constraint satis_talep_pazarlama_izni_surum_ck;/.test(m),
  'kısıt eklemesi idempotent (pg_constraint kontrolü)': (m) =>
    (m.match(/if not exists \(select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_(kanit|surum)_ck'/g) ?? []).length === 2,
  'kolon yorumları (yazım yalnız uç)': (m) =>
    /comment on column public\.satis_talep\.pazarlama_izni is/.test(m) &&
    /comment on column public\.satis_talep\.pazarlama_izni_at is/.test(m) &&
    /comment on column public\.satis_talep\.pazarlama_izni_metin_surumu is/.test(m) &&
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
      ['kanıt CHECK: izin true ise zaman ve sürüm dolu, false ise ikisi null', (m) => m.replace('pazarlama_izni and pazarlama_izni_at is not null and pazarlama_izni_metin_surumu is not null', 'pazarlama_izni and pazarlama_izni_at is not null')],
      ['sürüm biçimi CHECK', (m) => m.replace("'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'", "'^[0-9]+$'")],
      ['kısıtlar eklendikten sonra doğrulanır', (m) => m.replace(/alter table public\.satis_talep validate constraint satis_talep_pazarlama_izni_surum_ck;/, '')],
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
    expect(g).toMatch(/select count\(\*\) from public\.satis_talep where pazarlama_izni/)
    expect(g).toMatch(/raise exception 'STS-81 geri alma: satis_talep tablosunda % izinli satir var/)
    expect(g).toMatch(/drop constraint if exists satis_talep_pazarlama_izni_kanit_ck/)
    expect(g).toMatch(/drop constraint if exists satis_talep_pazarlama_izni_surum_ck/)
    for (const k of ['pazarlama_izni', 'pazarlama_izni_at', 'pazarlama_izni_metin_surumu']) {
      expect(g, k).toMatch(new RegExp(`drop column if exists ${k};`))
    }
    expect(g).toMatch(/raise exception 'STS-81 geri alma: pazarlama_izni kolonlari kaldi'/)
    expect(g).toMatch(/raise exception 'STS-81 geri alma: pazarlama_izni kisitlari kaldi'/)
    expect(g).toMatch(/\nbegin;/)
    expect(g).toMatch(/\ncommit;\s*$/)
  })

  it('sabotaj: geri almadan onay kapısı çıkarılınca denetim KIRMIZI olur', () => {
    const onaysiz = kod(GERI).replace(/ and coalesce\(current_setting\('sts81\.geri_alma_veri_silme_onayi', true\), ''\) <> 'evet'/, '')
    expect(onaysiz).not.toBe(kod(GERI))
    expect(ONAY_KAPISI.test(onaysiz)).toBe(false)
  })
})
