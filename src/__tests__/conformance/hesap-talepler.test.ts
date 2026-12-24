// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-HESAP-TALEPLER-1 · ALT-392: Hesabım "Gönderdiğim talepler" için `satis_talep.kullanici_id` ve `hesap_taleplerim()` RPC'si.
 *
 * Migration METNİNİ okur (davranış testi: `hesap-talepler-pg.test.ts`, gerçek Postgres). Korunan kararlar:
 *   - RPC SECURITY DEFINER, `set search_path = pg_catalog, public`; anon ve PUBLIC KAPALI, yalnız authenticated AÇIK (açık `revoke` ve `grant`);
 *   - kimlik YALNIZ `auth.uid()`: fonksiyon PARAMETRE almaz; kiracı koşulu `jwt_tenant_id()`; sonuç en çok 100 satır;
 *   - çıktı kolonları SABİT ve dardır: kişisel veri ve iç alanlar (eposta, telefon, ad, firma, ek_not, ihtiyac, red_nedeni, bildirim_durumu, saklama_bitis, kvkk_*)
 *     SELECT listesinde ve RETURNS TABLE'da YOKTUR; `select *` yok;
 *   - tablo politikası ve grant'leri DEĞİŞMEZ (kolon grant'i ya da e-posta eşleştirmesi yok); yazma yolu eklenmez;
 *   - INDEX işlem dışı ve CONCURRENTLY; fonksiyon işlem içinde; kolon NULL'lanabilir (geçmiş kayıtlar sahipsiz); geri alma dosyası üçünü de kaldırır.
 * Sabotaj kolu: her denetim, korunan satırı bozulmuş bir kopyada KIRMIZI vermelidir (`sabote`).
 */

const KOK = path.resolve(__dirname, '../../..')
const MIG = fs.readFileSync(path.join(KOK, 'supabase/migrations/20261224120000_hesap_talepler.sql'), 'utf8')
const GERI = fs.readFileSync(path.join(KOK, 'scripts/db/geri-alma/20261224120000_hesap_talepler.geri-al.sql'), 'utf8')

/** Yorum satırları atılmış, boşlukları teklenmiş çalıştırılabilir metin (küçük harf). */
function kod(s: string): string {
  return s
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => !/^\s*--/.test(l))
    .join('\n')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}
const M = kod(MIG)

/** Fonksiyon gövdesi: `$f$ ... $f$` arası (RPC'nin SELECT listesi burada). */
function govde(m: string): string {
  return /\$f\$([\s\S]*?)\$f\$/.exec(m)?.[1] ?? ''
}
/** RETURNS TABLE (...) bildirimi. */
function donus(m: string): string {
  return /returns table \(([\s\S]*?)\) language/.exec(m)?.[1] ?? ''
}

/** Çıktıda ve gövdede ASLA bulunmaması gereken kolonlar (kişisel veri ve iç alanlar). */
const YASAK_KOLONLAR = [
  'eposta',
  'telefon',
  'firma',
  'ek_not',
  'ihtiyac',
  'red_nedeni',
  'bildirim_durumu',
  'saklama_bitis',
  'kvkk_aydinlatma_surumu',
  'kvkk_onay_zamani',
  'proje_adi',
  'donus_kanallari',
  'muadil',
  'montaj',
  'teknik',
]
const kelime = (metin: string, ad: string): boolean => new RegExp(`(^|[^a-z0-9_])${ad}([^a-z0-9_]|$)`).test(metin)

const KONTROLLER: Record<string, (m: string) => boolean> = {
  'RPC SECURITY DEFINER': (m) => /create or replace function public\.hesap_taleplerim\(\) returns table[\s\S]*?language sql stable security definer set search_path = pg_catalog, public as \$f\$/.test(m),
  'search_path sabit (pg_catalog, public)': (m) => /set search_path = pg_catalog, public/.test(m),
  'PARAMETRE YOK (kimlik gövdeden verilemez)': (m) => /function public\.hesap_taleplerim\(\) returns table/.test(m),
  'REVOKE: PUBLIC ve anon': (m) => /revoke all on function public\.hesap_taleplerim\(\) from public, anon;/.test(m),
  'GRANT: yalnız authenticated': (m) => /grant execute on function public\.hesap_taleplerim\(\) to authenticated;/.test(m) && !/grant execute on function public\.hesap_taleplerim\(\) to [^;]*(anon|public|service_role)/.test(m),
  'kimlik auth.uid()': (m) => /st\.kullanici_id = \(select auth\.uid\(\)\)/.test(govde(m)),
  'kiracı jwt_tenant_id()': (m) => /st\.tenant_id = public\.jwt_tenant_id\(\)/.test(govde(m)),
  'en çok 100 satır, en yeni önce': (m) => /order by st\.created_at desc, st\.id desc limit 100/.test(govde(m)),
  'select * YOK': (m) => !/select\s+(distinct\s+)?\*/.test(govde(m)) && !/\bst\.\*/.test(govde(m)),
  'çıktı kolonları sabit': (m) => donus(m).replace(/\s+/g, ' ').trim() === 'id uuid, tur text, durum text, created_at timestamptz, urun_sayisi integer, urun_adedi integer, toplam integer',
  'hassas kolonlar RETURNS TABLE ve SELECT listesinde YOK': (m) => YASAK_KOLONLAR.every((k) => !kelime(donus(m), k) && !kelime(govde(m), k)),
  // `urunler` yalnız iki sayım işlevinin argümanıdır (uzunluk ve adet toplamı); ham jsonb, ad, sku ve not sonuca GİRMEZ.
  'ad ve ürün ayrıntısı SELECT listesinde YOK': (m) => {
    const g = govde(m)
    const urunlerKalan = g.replace(/jsonb_array_length\(st\.urunler\)/g, '').replace(/jsonb_array_elements\(st\.urunler\)/g, '')
    return !/\bst\.ad\b/.test(g) && !/\be\.v ->> '(ad|sku|not)'/.test(g) && !/\bst\.urunler\b/.test(urunlerKalan)
  },
  'kolon NULL\'lanabilir (varsayılansız, NOT NULL değil)': (m) => /alter table public\.satis_talep add column if not exists kullanici_id uuid;/.test(m),
  'kısmi indeks CONCURRENTLY': (m) => /create index concurrently if not exists satis_talep_kullanici_zaman_idx on public\.satis_talep \(kullanici_id, created_at desc\) where kullanici_id is not null;/.test(m),
  'tablo politikası ve grant DEĞİŞMEZ': (m) =>
    !/(create|alter|drop) policy/.test(m) &&
    !/(grant|revoke)[^;]*on table public\.satis_talep/.test(m) &&
    !/(grant|revoke)[^;]*\(kullanici_id\)/.test(m) &&
    !/enable row level security|force row level security/.test(m),
  'yazma yolu eklenmez (insert/update/delete/e-posta eşleştirmesi yok)': (m) => !/\b(insert into|update public|delete from)\b/.test(m) && !/eposta\s*=/.test(m),
  'yabancı anahtar YOK (gerekçesi başlıkta)': (m) => !/foreign key|references auth\.users|references public\.user_profiles/.test(m),
  'son doğrulama: ACL denetimi kendi içinde': (m) => /has_function_privilege\('anon', v_oid, 'execute'\)/.test(m) && /has_function_privilege\('authenticated', v_oid, 'execute'\)/.test(m),
}

describe('INV-HESAP-TALEPLER-1 · hesap_taleplerim() migration (ALT-392)', () => {
  for (const [ad, denetim] of Object.entries(KONTROLLER)) {
    it(ad, () => {
      expect(denetim(M), ad).toBe(true)
    })
  }

  it('sabotaj: korunan satırlar bozulunca denetimler KIRMIZI olur (kapı kör değil)', () => {
    const sabote: Array<[string, (s: string) => string]> = [
      ['REVOKE: PUBLIC ve anon', (s) => s.replace(/revoke all on function public\.hesap_taleplerim\(\) from public, anon;/, 'revoke all on function public.hesap_taleplerim() from public;')],
      ['GRANT: yalnız authenticated', (s) => s + '\ngrant execute on function public.hesap_taleplerim() to anon;'],
      ['RPC SECURITY DEFINER', (s) => s.replace('security definer', 'security invoker')],
      ['search_path sabit (pg_catalog, public)', (s) => s.replace('set search_path = pg_catalog, public', "set search_path = ''")],
      ['PARAMETRE YOK (kimlik gövdeden verilemez)', (s) => s.replace('function public.hesap_taleplerim()\nreturns table', 'function public.hesap_taleplerim(p_kullanici uuid)\nreturns table')],
      ['kimlik auth.uid()', (s) => s.replace('st.kullanici_id = (select auth.uid())', 'st.kullanici_id is not null')],
      ['kiracı jwt_tenant_id()', (s) => s.replace('and st.tenant_id = public.jwt_tenant_id()', '')],
      ['en çok 100 satır, en yeni önce', (s) => s.replace('limit 100', '')],
      ['select * YOK', (s) => s.replace('select st.id,', 'select st.*, st.id,')],
      ['çıktı kolonları sabit', (s) => s.replace('toplam        integer', 'toplam        integer, eposta text')],
      ['hassas kolonlar RETURNS TABLE ve SELECT listesinde YOK', (s) => s.replace('st.durum,', 'st.durum, st.eposta,')],
      ['ad ve ürün ayrıntısı SELECT listesinde YOK', (s) => s.replace('st.created_at,\n         jsonb_array_length', 'st.created_at, st.ad,\n         jsonb_array_length')],
      ['kolon NULL\'lanabilir (varsayılansız, NOT NULL değil)', (s) => s.replace('add column if not exists kullanici_id uuid;', 'add column if not exists kullanici_id uuid not null;')],
      ['kısmi indeks CONCURRENTLY', (s) => s.replace('create index concurrently', 'create index')],
      ['tablo politikası ve grant DEĞİŞMEZ', (s) => s + '\ngrant select (kullanici_id) on table public.satis_talep to authenticated;'],
      ['yazma yolu eklenmez (insert/update/delete/e-posta eşleştirmesi yok)', (s) => s + "\nupdate public.satis_talep set kullanici_id = u.id from auth.users u where eposta = u.email;"],
      ['yabancı anahtar YOK (gerekçesi başlıkta)', (s) => s + '\nalter table public.satis_talep add constraint x foreign key (kullanici_id) references auth.users (id);'],
      ['son doğrulama: ACL denetimi kendi içinde', (s) => s.replace(/has_function_privilege\('anon', v_oid, 'EXECUTE'\)/, 'false')],
    ]
    for (const [ad, boz] of sabote) {
      const denetim = KONTROLLER[ad]
      expect(denetim, `bilinmeyen denetim ${ad}`).toBeTypeOf('function')
      const bozuk = kod(boz(MIG.replace(/\r\n/g, '\n')))
      expect(bozuk, `sabotaj etkisiz: ${ad}`).not.toBe(M)
      expect(denetim(bozuk), `kör kapı: ${ad}`).toBe(false)
    }
  })

  it('düzen: kolon ve indeks işlem DIŞINDA, fonksiyon begin/commit İÇİNDE; zaman aşımı konur', () => {
    const lf = MIG.replace(/\r\n/g, '\n')
    expect(lf).toMatch(/set lock_timeout = '5s'/)
    expect(lf.indexOf('add column if not exists kullanici_id')).toBeLessThan(lf.search(/^begin;/m))
    expect(lf.indexOf('create index concurrently')).toBeLessThan(lf.search(/^begin;/m))
    expect(lf.search(/^begin;/m)).toBeLessThan(lf.indexOf('create or replace function public.hesap_taleplerim'))
    expect(lf).toMatch(/^commit;\s*$/m)
  })

  it('geri alma: fonksiyon, indeks ve kolon kaldırılır; tablo ve politika dokunulmaz', () => {
    const g = kod(GERI)
    expect(g).toMatch(/drop function if exists public\.hesap_taleplerim\(\);/)
    expect(g).toMatch(/drop index if exists public\.satis_talep_kullanici_zaman_idx;/)
    expect(g).toMatch(/alter table public\.satis_talep drop column if exists kullanici_id;/)
    expect(g).not.toMatch(/drop table|drop policy|truncate|delete from/)
  })

  it('migration adı 14 haneli UTC damgalıdır ve geri alma dosyasıyla aynı damgayı taşır', () => {
    const ad = '20261224120000_hesap_talepler'
    expect(fs.existsSync(path.join(KOK, `supabase/migrations/${ad}.sql`))).toBe(true)
    expect(fs.existsSync(path.join(KOK, `scripts/db/geri-alma/${ad}.geri-al.sql`))).toBe(true)
    expect(ad).toMatch(/^\d{14}_/)
  })

  it('tip dosyası aynı değişiklikte güncel: satis_talep.kullanici_id (Row/Insert/Update) ve hesap_taleplerim imzası', () => {
    const tip = fs.readFileSync(path.join(KOK, 'src/types/database.types.ts'), 'utf8').replace(/\r\n/g, '\n')
    const blok = /\n {6}satis_talep: \{\n([\s\S]*?)\n {6}\}\n {6}search_reindex_queue/.exec(tip)?.[1] ?? ''
    expect(blok).toMatch(/Row: \{[\s\S]*?\n {10}kullanici_id: string \| null\n[\s\S]*?\n {8}\}\n {8}ComputedFields/)
    expect(blok).toMatch(/Insert: \{[\s\S]*?\n {10}kullanici_id\?: string \| null\n/)
    expect(blok).toMatch(/Update: \{[\s\S]*?\n {10}kullanici_id\?: string \| null\n/)
    const rpc = /\n {6}hesap_taleplerim: \{\n([\s\S]*?)\n {6}\}\n/.exec(tip)?.[1] ?? ''
    expect(rpc).toMatch(/Args: Record<PropertyKey, never>/)
    for (const k of ['created_at: string', 'durum: string', 'id: string', 'toplam: number', 'tur: string', 'urun_adedi: number', 'urun_sayisi: number']) expect(rpc).toContain(k)
    for (const y of YASAK_KOLONLAR) expect(kelime(rpc, y), y).toBe(false)
  })
})
