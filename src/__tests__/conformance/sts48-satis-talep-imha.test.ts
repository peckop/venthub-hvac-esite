// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-SATIS-TALEP-3 · STS-48: satis_talep saklama imhası, iletişim bilgisiyle silme ve imha günlüğü (migration METNİ).
 * Davranış testi: `sts48-satis-talep-imha-pg.test.ts` (gerçek Postgres; CI'da koşar).
 *
 * Korunan kararlar (OPS düzeltmeleri 22 Aralık 2026, plan docs/plans/sts48-satis-talep-kvkk-kapanis-2026-12-22.md §2d):
 *   - iki işlev SECURITY DEFINER + `set search_path = ''`; EXECUTE YALNIZ service_role (public, anon, authenticated alınır).
 *   - imha: parti sınırları 1..1000 ve 1..50, `for update skip locked`, yalnız `saklama_bitis < now` satırları; kişisel veri kolonuna dokunmaz,
 *     hiçbir şey loglamaz.
 *   - iletişimle silme: kiracı ZORUNLU ve sorgu kiracıyla sınırlı (kural 12); varsayılan KURU KİP (p_silme false); e-posta ve telefon İKİSİ
 *     verilirse AND; ikisi de boşsa hata.
 *   - pg_cron yalnız guard içinde (CI gölge veritabanında ve yerelde uzantı yok: migration düşmez); `create extension` YOK.
 *   - günlük tablosu KİŞİSEL VERİ taşımaz (kolon allowlist'i), kiracılıdır, RLS açık, yazım RESTRICTIVE false.
 *   - mevcut tablo, fonksiyon ve cron'a dokunulmaz.
 * Sabotaj kolu: her denetim, korunan satırı bozulmuş bir kopyada KIRMIZI vermelidir (aşağıda `sabote`); her sabotaj kopyanın GERÇEKTEN
 * değiştiğini doğrular (Windows'ta CRLF çok satırlı kalıbı sessizce kaçırırdı: dosya baştan LF'ye çevrilir).
 */

const KOK = path.resolve(__dirname, '../../..')
const lf = (s: string): string => s.replace(/\r\n/g, '\n')
const MIG = lf(fs.readFileSync(path.join(KOK, 'supabase/migrations/20261222140000_sts48_satis_talep_imha.sql'), 'utf8'))
const GERI = lf(fs.readFileSync(path.join(KOK, 'scripts/db/geri-alma/20261222140000_sts48_satis_talep_imha.geri-al.sql'), 'utf8'))

/** Yorum satırları atılmış çalıştırılabilir metin. */
function kod(s: string): string {
  return lf(s)
    .split('\n')
    .filter((l) => !/^\s*--/.test(l))
    .join('\n')
}
const M = kod(MIG)

const IMHA = /create or replace function public\.satis_talep_imha\([\s\S]*?\n\$f\$;/
const SIL = /create or replace function public\.satis_talep_sil_iletisim\([\s\S]*?\n\$f\$;/
const CRON_BLOK = /do \$cron\$[\s\S]*?\$cron\$;/
const GUNLUK_TABLO = /create table if not exists public\.satis_talep_imha_gunlugu \(([\s\S]*?)\n\);/

const blok = (m: string, re: RegExp): string => re.exec(m)?.[0] ?? ''
const say = (m: string, re: RegExp): number => (m.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`)) ?? []).length

/** Günlük tablosunun kolon adları (kısıtlar hariç). */
function gunlukKolonlari(m: string): string[] {
  const g = GUNLUK_TABLO.exec(m)?.[1] ?? ''
  return g
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s !== '' && !s.startsWith('constraint'))
    .map((s) => s.split(/\s+/)[0] ?? '')
}

const KISISEL_KOLON = /(^|_)(ad|eposta|e_posta|email|telefon|tel|firma|rol|il|not|ek_not|ihtiyac|proje|proje_adi|muadil|urun|urunler|teknik|mesaj|metin|ip)(_|$)/

const KONTROLLER: Record<string, (m: string) => boolean> = {
  // ── işlevler: güvenlik kipi ve yetki ──
  'imha DEFINER + sabit search_path': (m) => /security definer\s+set search_path = ''\s+as \$f\$/.test(blok(m, IMHA)) && blok(m, IMHA) !== '',
  'sil_iletisim DEFINER + sabit search_path': (m) => /security definer\s+set search_path = ''\s+as \$f\$/.test(blok(m, SIL)) && blok(m, SIL) !== '',
  'imha EXECUTE yalnız service_role': (m) =>
    /revoke all on function public\.satis_talep_imha\(integer, integer\) from public, anon, authenticated;/.test(m) &&
    /grant execute on function public\.satis_talep_imha\(integer, integer\) to service_role;/.test(m) &&
    !/grant execute on function public\.satis_talep_imha\(integer, integer\) to [^;]*\b(anon|authenticated|public)\b/.test(m),
  'sil_iletisim EXECUTE yalnız service_role': (m) =>
    /revoke all on function public\.satis_talep_sil_iletisim\(uuid, text, text, boolean\) from public, anon, authenticated;/.test(m) &&
    /grant execute on function public\.satis_talep_sil_iletisim\(uuid, text, text, boolean\) to service_role;/.test(m) &&
    !/grant execute on function public\.satis_talep_sil_iletisim\(uuid, text, text, boolean\) to [^;]*\b(anon|authenticated|public)\b/.test(m),
  'yetkiler kendini sınar (DO guard)': (m) =>
    /has_function_privilege\('anon', 'public\.satis_talep_imha\(integer,integer\)', 'execute'\)/.test(m) &&
    /has_function_privilege\('authenticated', 'public\.satis_talep_sil_iletisim\(uuid,text,text,boolean\)', 'execute'\)/.test(m) &&
    say(m, /raise exception 'DURDU: [^']*STS-48/) >= 2,

  // ── imha ──
  'imha parti sınırları 1..1000 ve 1..50': (m) =>
    /p_parti not between 1 and 1000/.test(blok(m, IMHA)) && /p_azami_parti not between 1 and 50/.test(blok(m, IMHA)) && /p_parti integer default 500, p_azami_parti integer default 20/.test(m),
  'imha skip locked': (m) => /for update skip locked/.test(blok(m, IMHA)),
  'imha yalnız süresi geçeni siler': (m) => /where s\.saklama_bitis < v_simdi\s+order by s\.saklama_bitis/.test(blok(m, IMHA)) && /delete from public\.satis_talep t/.test(blok(m, IMHA)),
  'imha her kiracıya özet yazar': (m) => /from public\.tenants k/.test(blok(m, IMHA)) && /insert into public\.satis_talep_imha_gunlugu as g/.test(blok(m, IMHA)),
  'imha kişisel veri kolonuna dokunmaz ve loglamaz': (m) =>
    blok(m, IMHA) !== '' && !/\b(eposta|telefon|firma|ihtiyac|ek_not|proje_adi|urunler|teknik)\b/.test(blok(m, IMHA)) && !/raise (notice|warning|info|log|debug)/.test(blok(m, IMHA)),

  // ── iletişimle silme ──
  'sil_iletisim kiracı zorunlu': (m) => /if p_tenant_id is null then\s+raise exception/.test(blok(m, SIL)),
  'sil_iletisim her sorguda kiracı süzgeci (silme ve sayım)': (m) => say(blok(m, SIL), /t\.tenant_id = p_tenant_id/) >= 2,
  'sil_iletisim varsayılan KURU KİP': (m) => /p_silme boolean default false/.test(m) && /if coalesce\(p_silme, false\) then/.test(blok(m, SIL)),
  'sil_iletisim e-posta ve telefon AND': (m) => say(blok(m, SIL), /and \(v_eposta is null or lower\(btrim\(t\.eposta\)\) = v_eposta\)\s+and \(v_tel is null or /) === 2,
  'sil_iletisim ikisi de boşsa hata': (m) => /if v_eposta is null and btrim\(coalesce\(p_telefon, ''\)\) = '' then\s+raise exception/.test(blok(m, SIL)),
  'sil_iletisim rakamsız telefonu yok saymaz': (m) => /if v_tel is null and btrim\(coalesce\(p_telefon, ''\)\) <> '' then\s+raise exception/.test(blok(m, SIL)),
  'sil_iletisim telefon yalnız rakam, e-posta lower+btrim': (m) =>
    /regexp_replace\(coalesce\(p_telefon, ''\), '\[\^0-9\]', '', 'g'\)/.test(blok(m, SIL)) && /lower\(btrim\(coalesce\(p_eposta, ''\)\)\)/.test(blok(m, SIL)),
  'sil_iletisim loglamaz': (m) => blok(m, SIL) !== '' && !/raise (notice|warning|info|log|debug)/.test(blok(m, SIL)),

  // ── pg_cron: yalnız guard içinde ──
  'cron yalnız guard içinde (blok dışında cron. yok)': (m) => {
    const b = blok(m, CRON_BLOK)
    if (b === '') return false
    const dis = m.replace(CRON_BLOK, '')
    return !/\bcron\./.test(dis) && b.indexOf("if to_regprocedure('cron.schedule(text,text,text)') is not null then") !== -1 &&
      b.indexOf("if to_regprocedure('cron.schedule(text,text,text)') is not null then") < b.indexOf('perform cron.schedule(')
  },
  'cron guard: yoksa uyarı verir, düşmez': (m) => /else\s+raise warning '\[STS-48\] pg_cron YOK/.test(blok(m, CRON_BLOK)),
  'cron: unschedule guard\'lı ve schedule\'dan önce': (m) => {
    const b = blok(m, CRON_BLOK)
    const u = b.indexOf("if to_regprocedure('cron.unschedule(text)') is not null then")
    return u !== -1 && u < b.indexOf('perform cron.unschedule(') && b.indexOf('perform cron.unschedule(') < b.indexOf('perform cron.schedule(')
  },
  'cron adı, zamanı ve komutu': (m) => /perform cron\.schedule\('satis-talep-imha', '23 3 \* \* \*', 'select public\.satis_talep_imha\(\)'\)/.test(blok(m, CRON_BLOK)),
  'create extension YOK': (m) => !/create extension/.test(m),

  // ── günlük tablosu ──
  'günlük kolonları allowlist (kişisel veri YOK)': (m) =>
    JSON.stringify(gunlukKolonlari(m)) === JSON.stringify(['id', 'kosum_id', 'tenant_id', 'kosum_zamani', 'silinen', 'kalan', 'parti_sayisi']),
  'günlük kolon adlarında kişisel veri sözcüğü yok': (m) => gunlukKolonlari(m).length > 0 && gunlukKolonlari(m).every((k) => !KISISEL_KOLON.test(k)),
  'günlük kiracılı (tenant_id not null → tenants)': (m) => /tenant_id\s+uuid not null references public\.tenants \(id\)/.test(m),
  'günlük RLS açık': (m) => /alter table public\.satis_talep_imha_gunlugu enable row level security/.test(m),
  'günlük anon ve authenticated yetkileri alınır': (m) => /revoke all on table public\.satis_talep_imha_gunlugu from public, anon, authenticated/.test(m),
  'günlük authenticated yalnız SELECT': (m) =>
    /grant select on table public\.satis_talep_imha_gunlugu to authenticated/.test(m) && !/grant (insert|update|delete|all)[^;]*on table public\.satis_talep_imha_gunlugu to authenticated/.test(m),
  'günlük service_role tam yetki': (m) => /grant all on table public\.satis_talep_imha_gunlugu to service_role/.test(m),
  'günlük SELECT kiracı ve alan yetkisi': (m) =>
    /create policy satis_talep_imha_gunlugu_yonetici_okur[\s\S]*?for select to authenticated[\s\S]*?tenant_id = \(select public\.erp_kiracim\(\)\)[\s\S]*?\(select public\.erp_yetki_alan_k\('teklif', 'gor'\)\)/.test(m),
  'günlük insert RESTRICTIVE false': (m) => /create policy satis_talep_imha_gunlugu_yazma_yasak_ekle[\s\S]*?as restrictive for insert to anon, authenticated[\s\S]*?with check \(false\)/.test(m),
  'günlük update RESTRICTIVE false': (m) => /create policy satis_talep_imha_gunlugu_yazma_yasak_guncelle[\s\S]*?as restrictive for update to anon, authenticated[\s\S]*?using \(false\) with check \(false\)/.test(m),
  'günlük delete RESTRICTIVE false': (m) => /create policy satis_talep_imha_gunlugu_yazma_yasak_sil[\s\S]*?as restrictive for delete to anon, authenticated[\s\S]*?using \(false\)/.test(m),

  // ── dokunulmazlar ──
  'satis_talep tablosu, venthub_quotes ve mevcut yetki işlevlerine dokunulmaz': (m) =>
    !/alter table (only )?public\.satis_talep(?![a-z0-9_])/.test(m) &&
    !/drop (table|policy)[^;]*public\.satis_talep(?![a-z0-9_])/.test(m) &&
    !/venthub_quote/.test(m) &&
    !/create or replace function public\.(erp_yetki_alan_k|erp_yetki_ic|erp_yetki_k|erp_eylem_k|erp_sayac_al|anonymize_user_personal_data)\b/.test(m),
}

describe('INV-SATIS-TALEP-3 · satis_talep imha migration (STS-48)', () => {
  for (const [ad, denetim] of Object.entries(KONTROLLER)) {
    it(ad, () => {
      expect(denetim(M), ad).toBe(true)
    })
  }

  it('sabotaj: korunan satırlar bozulunca denetimler KIRMIZI olur (kapı kör değil)', () => {
    const sabote: Array<[string, (m: string) => string]> = [
      // yetki ve güvenlik kipi
      ['imha DEFINER + sabit search_path', (m) => m.replace("set search_path = ''", '')],
      ['sil_iletisim DEFINER + sabit search_path', (m) => m.replace(/(create or replace function public\.satis_talep_sil_iletisim\([\s\S]*?)set search_path = ''/, '$1')],
      ['imha EXECUTE yalnız service_role', (m) => m.replace('revoke all on function public.satis_talep_imha(integer, integer) from public, anon, authenticated;', '')],
      ['imha EXECUTE yalnız service_role', (m) => m + '\ngrant execute on function public.satis_talep_imha(integer, integer) to authenticated;'],
      ['sil_iletisim EXECUTE yalnız service_role', (m) => m.replace('revoke all on function public.satis_talep_sil_iletisim(uuid, text, text, boolean) from public, anon, authenticated;', '')],
      ['sil_iletisim EXECUTE yalnız service_role', (m) => m + '\ngrant execute on function public.satis_talep_sil_iletisim(uuid, text, text, boolean) to anon;'],
      ['yetkiler kendini sınar (DO guard)', (m) => m.replace("raise exception 'DURDU: STS-48 işlevleri anon/authenticated tarafından çalıştırılabiliyor';", 'null;')],
      // imha
      ['imha parti sınırları 1..1000 ve 1..50', (m) => m.replace('p_parti not between 1 and 1000', 'p_parti < 0')],
      ['imha parti sınırları 1..1000 ve 1..50', (m) => m.replace('p_azami_parti not between 1 and 50', 'p_azami_parti < 0')],
      ['imha skip locked', (m) => m.replace('limit p_parti\n          for update skip locked', 'limit p_parti')],
      ['imha yalnız süresi geçeni siler', (m) => m.replace('where s.saklama_bitis < v_simdi\n          order', 'where true\n          order')],
      ['imha her kiracıya özet yazar', (m) => m.replace('from public.tenants k', 'from public.tenants_yok k')],
      ['imha kişisel veri kolonuna dokunmaz ve loglamaz', (m) => m.replace('returning t.tenant_id', 'returning t.tenant_id, t.eposta')],
      ['imha kişisel veri kolonuna dokunmaz ve loglamaz', (m) => m.replace('exit when v_n = 0;', "raise notice 'x';\n    exit when v_n = 0;")],
      // iletişimle silme
      ['sil_iletisim kiracı zorunlu', (m) => m.replace(/if p_tenant_id is null then\s+raise exception/, 'if false then raise exception')],
      ['sil_iletisim her sorguda kiracı süzgeci (silme ve sayım)', (m) => m.replace('where t.tenant_id = p_tenant_id\n         and (v_eposta', 'where true\n         and (v_eposta')],
      ['sil_iletisim her sorguda kiracı süzgeci (silme ve sayım)', (m) => m.replace(/t\.tenant_id = p_tenant_id/g, 'true')],
      ['sil_iletisim varsayılan KURU KİP', (m) => m.replace('p_silme boolean default false', 'p_silme boolean default true')],
      ['sil_iletisim varsayılan KURU KİP', (m) => m.replace('if coalesce(p_silme, false) then', 'if coalesce(p_silme, true) then')],
      ['sil_iletisim e-posta ve telefon AND', (m) => m.replace(/and \(v_tel is null or/g, 'or (v_tel is null or')],
      ['sil_iletisim ikisi de boşsa hata', (m) => m.replace("if v_eposta is null and btrim(coalesce(p_telefon, '')) = '' then", 'if false then')],
      ['sil_iletisim rakamsız telefonu yok saymaz', (m) => m.replace("if v_tel is null and btrim(coalesce(p_telefon, '')) <> '' then", 'if false then')],
      ['sil_iletisim telefon yalnız rakam, e-posta lower+btrim', (m) => m.replace("'[^0-9]', '', 'g'), '')", "'x', '', 'g'), '')")],
      ['sil_iletisim loglamaz', (m) => m.replace('return v_n;', "raise notice 'sil %', p_eposta;\n  return v_n;")],
      // pg_cron
      ['cron yalnız guard içinde (blok dışında cron. yok)', (m) => m.replace("if to_regprocedure('cron.schedule(text,text,text)') is not null then", 'if true then')],
      ['cron yalnız guard içinde (blok dışında cron. yok)', (m) => m + "\nselect cron.schedule('x', '* * * * *', 'select 1');"],
      ['cron guard: yoksa uyarı verir, düşmez', (m) => m.replace("raise warning '[STS-48] pg_cron YOK", "raise exception '[STS-48] pg_cron YOK")],
      ["cron: unschedule guard'lı ve schedule'dan önce", (m) => m.replace("if to_regprocedure('cron.unschedule(text)') is not null then", 'if true then')],
      ['cron adı, zamanı ve komutu', (m) => m.replace("cron.schedule('satis-talep-imha', '23 3 * * *'", "cron.schedule('satis-talep-imha', '* * * * *'")],
      ['create extension YOK', (m) => 'create extension if not exists pg_cron;\n' + m],
      // günlük tablosu
      ['günlük kolonları allowlist (kişisel veri YOK)', (m) => m.replace(/(\n\s+parti_sayisi\s+integer not null default 0,)/, '$1\n  eposta text,')],
      ['günlük kolon adlarında kişisel veri sözcüğü yok', (m) => m.replace(/(\n\s+parti_sayisi\s+integer not null default 0,)/, '$1\n  telefon_no text,')],
      ['günlük kiracılı (tenant_id not null → tenants)', (m) => m.replace('tenant_id      uuid not null references public.tenants (id) on delete cascade,', 'tenant_id      uuid,')],
      ['günlük RLS açık', (m) => m.replace('alter table public.satis_talep_imha_gunlugu enable row level security;', '')],
      ['günlük anon ve authenticated yetkileri alınır', (m) => m.replace('revoke all on table public.satis_talep_imha_gunlugu from public, anon, authenticated;', '')],
      ['günlük authenticated yalnız SELECT', (m) => m + '\ngrant all on table public.satis_talep_imha_gunlugu to authenticated;'],
      ['günlük service_role tam yetki', (m) => m.replace('grant all on table public.satis_talep_imha_gunlugu to service_role;', '')],
      ['günlük SELECT kiracı ve alan yetkisi', (m) => m.replace(/tenant_id = \(select public\.erp_kiracim\(\)\)\s+and /, '')],
      ['günlük SELECT kiracı ve alan yetkisi', (m) => m.replace("and (select public.erp_yetki_alan_k('teklif', 'gor'))", '')],
      ['günlük insert RESTRICTIVE false', (m) => m.replace(/create policy satis_talep_imha_gunlugu_yazma_yasak_ekle[\s\S]*?with check \(false\);/, '')],
      ['günlük update RESTRICTIVE false', (m) => m.replace(/create policy satis_talep_imha_gunlugu_yazma_yasak_guncelle[\s\S]*?with check \(false\);/, '')],
      ['günlük delete RESTRICTIVE false', (m) => m.replace(/create policy satis_talep_imha_gunlugu_yazma_yasak_sil[\s\S]*?using \(false\);/, '')],
      // dokunulmazlar
      ['satis_talep tablosu, venthub_quotes ve mevcut yetki işlevlerine dokunulmaz', (m) => m + '\nalter table public.satis_talep drop column ad;'],
      ['satis_talep tablosu, venthub_quotes ve mevcut yetki işlevlerine dokunulmaz', (m) => m + '\nupdate public.venthub_quotes set status = status;'],
    ]
    for (const [ad, boz] of sabote) {
      const denetim = KONTROLLER[ad]
      expect(denetim, `bilinmeyen denetim ${ad}`).toBeTypeOf('function')
      const bozuk = kod(boz(MIG))
      expect(bozuk, `sabotaj etkisiz: ${ad}`).not.toBe(M)
      expect(denetim(bozuk), `kör kapı: ${ad}`).toBe(false)
    }
    // kapsam muhafızı: sabotajsız denetim kalmamalı (yeni denetim eklenince sabotajı da eklenir)
    const sabotesiz = Object.keys(KONTROLLER).filter((ad) => !sabote.some(([a]) => a === ad))
    expect(sabotesiz, 'sabotaji olmayan denetimler').toEqual([])
  })

  it('migration atomik (begin/commit), zaman aşımı koyar, imhayı kendisi KOŞMAZ', () => {
    expect(M).toMatch(/\nbegin;/)
    expect(M).toMatch(/\ncommit;\s*$/)
    expect(MIG).toMatch(/set lock_timeout = '5s'/)
    expect(MIG).toMatch(/set statement_timeout = '60s'/)
    expect(M).not.toMatch(/\bperform public\.satis_talep_imha\b|\n\s*select public\.satis_talep_imha\(\)/)
  })

  it('geri alma: günlük doluyken onaysız reddeder; cron guard\'lı; iki işlev, günlük tablosu ve dizin kaldırılır; satis_talep\'e dokunmaz', () => {
    const g = kod(GERI)
    expect(g).toMatch(/sts48\.geri_alma_gunluk_silme_onayi/)
    expect(g).toMatch(/raise exception 'STS-48 geri alma: satis_talep_imha_gunlugu tablosunda/)
    expect(g).toMatch(/execute 'lock table public\.satis_talep_imha_gunlugu in access exclusive mode'/)
    expect(g).not.toMatch(/lock table if exists/i)
    expect(g).toMatch(/if to_regprocedure\('cron\.unschedule\(text\)'\) is not null then\s+perform cron\.unschedule\('satis-talep-imha'\)/)
    expect(g).toMatch(/drop function if exists public\.satis_talep_imha\(integer, integer\)/)
    expect(g).toMatch(/drop function if exists public\.satis_talep_sil_iletisim\(uuid, text, text, boolean\)/)
    expect(g).toMatch(/drop table if exists public\.satis_talep_imha_gunlugu/)
    expect(g).toMatch(/drop index if exists public\.satis_talep_saklama_bitis_idx/)
    expect(g).not.toMatch(/drop table if exists public\.satis_talep(?![a-z0-9_])/)
    // onay kontrolü silmeden ÖNCE
    expect(g.indexOf('geri_alma_gunluk_silme_onayi')).toBeLessThan(g.indexOf('drop table if exists public.satis_talep_imha_gunlugu'))
    expect(g).toMatch(/\nbegin;/)
    expect(g).toMatch(/\ncommit;\s*$/)
  })
})
