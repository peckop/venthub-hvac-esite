// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ILETISIM-FORMU-1 — iletişim formunun tek yazma kapısı (ALT-276 ERP-0).
 *
 * ⭐NİÇİN VAR: ERP-0, `submit_contact_message`'ı uzunluk ve hız sınırıyla yeniden yazar ve `contact_messages`'a kiracı kolonu
 * ekler. Eski canlı site (`src/lib/services/contactMessageService.ts`) bu fonksiyonu G gününe kadar aynı adlı parametrelerle
 * çağırır; imza değişirse PostgREST "function not found" döner ve iki form (LeadModal, ContactPage) sessizce ölür. Bu kapı
 * (1) zincirin SON tanımının parametre adlarının eski istemcinin gönderdiği anahtarlarla BİREBİR aynı olduğunu, (2) güvenlik
 * kararlarının (kiracı, hız sınırı, IP kaynağı, yazma yasağı) geri kaçmadığını metinden ölçer. CI'da prod DB yok; canlı kanıt
 * migration dosyasının sonundaki doğrulama satırlarıdır.
 */
const KOK = process.cwd()
const MIG_DIZIN = path.join(KOK, 'supabase', 'migrations')
const SERVIS = path.join(KOK, 'src', 'lib', 'services', 'contactMessageService.ts')

function yorumsuz(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '')
}

const migrasyonlar = fs
  .readdirSync(MIG_DIZIN)
  .filter((ad) => ad.endsWith('.sql'))
  .sort()
  .map((ad) => ({ ad, sql: yorumsuz(fs.readFileSync(path.join(MIG_DIZIN, ad), 'utf8')) }))

const TANIM = /create\s+or\s+replace\s+function\s+public\.submit_contact_message\s*\(([\s\S]*?)\)\s*returns\s+uuid([\s\S]*?)\$\$([\s\S]*?)\$\$/i

/** Zincirdeki SON submit_contact_message tanımı (dosya adı sırası = uygulama sırası). */
function sonTanim(liste: Array<{ ad: string; sql: string }>) {
  let son: { ad: string; argumanlar: string; nitelik: string; govde: string } | undefined
  for (const m of liste) {
    const e = TANIM.exec(m.sql)
    if (e) son = { ad: m.ad, argumanlar: e[1] ?? '', nitelik: e[2] ?? '', govde: e[3] ?? '' }
  }
  return son
}

function parametreAdlari(argumanlar: string): string[] {
  return argumanlar
    .split(',')
    .map((a) => a.trim().split(/\s+/)[0]?.toLowerCase() ?? '')
    .filter((a) => a !== '')
}

function istemciAnahtarlari(kaynak: string): string[] {
  const blok = /rpc\(\s*'submit_contact_message'\s*,\s*\{([\s\S]*?)\}\s*\)/.exec(kaynak)?.[1] ?? ''
  return [...blok.matchAll(/(p_[a-z_]+)\s*:/g)].map((m) => m[1] ?? '')
}

const ERP0 = migrasyonlar.find((m) => m.ad.includes('erp0_iletisim_formu'))
const son = sonTanim(migrasyonlar)

describe('INV-ILETISIM-FORMU-1 · submit_contact_message sözleşmesi', () => {
  it('BOŞLUK MUHAFIZI — ERP-0 migration\'ı ve son tanım okunuyor', () => {
    expect(ERP0, 'erp0_iletisim_formu migration dosyasi yok — okuyucu kor').toBeDefined()
    expect(son, 'submit_contact_message tanimi zincirde yok — okuyucu kor').toBeDefined()
    expect(son?.ad).toBe(ERP0?.ad)
  })

  it('⭐eski site imzası korunur: son tanımın parametreleri istemcinin gönderdiği anahtarlarla birebir aynı', () => {
    const istemci = istemciAnahtarlari(fs.readFileSync(SERVIS, 'utf8'))
    expect(istemci.length, 'contactMessageService rpc cagrisi okunamadi').toBe(9)
    expect(parametreAdlari(son?.argumanlar ?? '')).toEqual(istemci)
  })

  it('⭐imza ERP-0 öncesiyle aynı: ad ve sıra değişmedi (yeni overload doğmaz)', () => {
    const onceki = sonTanim(migrasyonlar.filter((m) => m.ad < (ERP0?.ad ?? '')))
    expect(onceki, 'ERP-0 oncesi tanim yok').toBeDefined()
    expect(parametreAdlari(son?.argumanlar ?? '')).toEqual(parametreAdlari(onceki?.argumanlar ?? ''))
  })

  it('⭐DEFINER, search_path boş, kiracı jwt_tenant_id(), uzunluk 22001, hız sınırı PT429', () => {
    const nitelik = (son?.nitelik ?? '').toLowerCase()
    const govde = (son?.govde ?? '').toLowerCase()
    expect(nitelik).toMatch(/security\s+definer/)
    expect(nitelik).toMatch(/set\s+search_path\s*=\s*''/)
    expect(govde).toMatch(/public\.jwt_tenant_id\(\)|v_kiraci/)
    expect(govde).toContain("errcode = '22001'")
    expect(govde).toContain("errcode = 'pt429'")
    expect(govde, 'P0429 HTTP 500 doner; 429 icin PT429 gerekir').not.toContain("'p0429'")
  })

  it('⭐hız sınırı anahtarı kiracı + IP; ham IP saklanmaz; doğrulama sayaçtan önce', () => {
    const govde = (son?.govde ?? '').toLowerCase()
    expect(govde).toMatch(/bump_rate_limit\(\s*'iletisim:'\s*\|\|\s*pg_catalog\.md5\(\s*v_kiraci::text\s*\|\|\s*':'\s*\|\|\s*v_ip\s*\)/)
    expect(govde.indexOf("errcode = '22001'")).toBeLessThan(govde.indexOf('bump_rate_limit'))
    expect(govde.indexOf("'kvkk rizasi zorunlu'")).toBeLessThan(govde.indexOf('bump_rate_limit'))
  })

  it('⭐IP kaynağı: cf-connecting-ip, sonra x-forwarded-for SON öğesi; x-real-ip ve XFF ilk öğesi YOK', () => {
    const govde = (son?.govde ?? '').toLowerCase()
    expect(govde).toContain("'cf-connecting-ip'")
    expect(govde).toMatch(/split_part\([^;]*'x-forwarded-for'[^;]*',',\s*-1\)/)
    expect(govde, 'x-real-ip istemci tarafindan yazilabilir').not.toContain('x-real-ip')
    expect(govde, 'XFF ilk ogesini istemci yazar').not.toMatch(/split_part\([^;]*'x-forwarded-for'[^;]*',',\s*1\)/)
    expect(govde, 'bos baslik guvenle atlanmali').toContain('pg_input_is_valid')
  })
})

describe('INV-ILETISIM-FORMU-1 · contact_messages tablosu', () => {
  const sql = (ERP0?.sql ?? '').toLowerCase().replace(/\s+/g, ' ')

  it('⭐tenant_id NOT NULL, DEFAULT yok, taramasız geçiş deseni (doğrulanmış CHECK → SET NOT NULL)', () => {
    expect(sql).toContain('add column if not exists tenant_id uuid;')
    expect(sql).not.toMatch(/tenant_id uuid[^;]*default/)
    const ck = sql.indexOf('validate constraint contact_messages_tenant_id_nn_ck')
    const nn = sql.indexOf('alter column tenant_id set not null')
    expect(ck).toBeGreaterThan(-1)
    expect(nn).toBeGreaterThan(ck)
    expect(sql).toContain('references public.tenants(id) not valid')
  })

  it('⭐RLS kiracıya göre: yönetici okuması jwt_tenant_id() süzgeçli; eski kiracısız politika düşer', () => {
    expect(sql).toContain('drop policy if exists "admins can view messages"')
    expect(sql).toMatch(/create policy contact_messages_yonetici_okur[^;]*tenant_id = \(select public\.jwt_tenant_id\(\)\)/)
  })

  it('⭐istemci yazamaz: anon tümüyle kapalı, authenticated yalnız SELECT, INSERT ve DELETE için restrictive yasak', () => {
    expect(sql).toContain('revoke all on table public.contact_messages from anon;')
    expect(sql).toContain('revoke all on table public.contact_messages from authenticated;')
    expect(sql).toContain('grant select on table public.contact_messages to authenticated;')
    expect(sql).not.toMatch(/grant (insert|update|delete|all)[^;]* on table public\.contact_messages/)
    expect(sql).toMatch(/as restrictive for insert to anon, authenticated with check \(false\)/)
    expect(sql).toMatch(/as restrictive for delete to anon, authenticated using \(false\)/)
    expect(sql, 'FOR ALL restrictive yonetici okumasini da kapatir').not.toMatch(/as restrictive for all/)
  })

  it('⭐sayaç yalnız service_role: rate_limits ve bump_rate_limit istemciye kapalı', () => {
    expect(sql).toContain('revoke all on table public.rate_limits from anon, authenticated;')
    expect(sql).toContain('revoke execute on function public.bump_rate_limit(text, integer, integer) from public, anon, authenticated;')
  })

  it('⭐kapsam: site haritası tetiği (SEO-68) bu migration\'da YOK — Katalog M3\'e taşındı (OPS 12 Aralık 2026)', () => {
    expect(sql).not.toContain('handle_supabase_webhook')
    expect(sql).not.toMatch(/create trigger[^;]* on public\.katalog_model/)
  })
})

describe('AYIRT EDİCİLİK — okuyucu bozuk tanımı ayırt ediyor', () => {
  it('parametre adı değişen tanım istemciyle eşleşmez', () => {
    const bozuk = `create or replace function public.submit_contact_message(p_ad text, p_message text) returns uuid language plpgsql security definer as $$ begin return null; end; $$;`
    const t = sonTanim([{ ad: 'x.sql', sql: bozuk }])
    expect(parametreAdlari(t?.argumanlar ?? '')).toEqual(['p_ad', 'p_message'])
    expect(parametreAdlari(t?.argumanlar ?? '')).not.toEqual(['p_name', 'p_message'])
  })

  it('yorum satırındaki tanım okunmaz', () => {
    expect(sonTanim([{ ad: 'x.sql', sql: yorumsuz('-- create or replace function public.submit_contact_message(a text) returns uuid as $$ $$;') }])).toBeUndefined()
  })
})
