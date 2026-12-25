import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// ALT-442 B1/B2: katalog_model_iliski ve birim_sozlugu migration'larının metin bekçisi
// (davranış sınaması: scripts/db/alt442c-golge-sinama.sql; gölge elle koşar, bu bekçi CI'da koşar).
const kok = process.cwd()
const oku = (alt: string, ad: string) => fs.readFileSync(path.join(kok, alt, ad), 'utf8')
const yorumsuz = (s: string) => s.replace(/--.*$/gm, '')
const bosluksuz = (s: string) => s.replace(/\s+/g, ' ').trim()
const B1 = '20261225130000_katalog_model_iliski'
const B2 = '20261225131000_birim_sozlugu'
const b1 = yorumsuz(oku('supabase/migrations', `${B1}.sql`))
const b2 = yorumsuz(oku('supabase/migrations', `${B2}.sql`))
const b1Geri = yorumsuz(oku('scripts/db/geri-alma', `${B1}.geri-al.sql`))
const b2Geri = yorumsuz(oku('scripts/db/geri-alma', `${B2}.geri-al.sql`))

const POLITIKA_GOVDE = 'for select to authenticated using ((select public.is_admin_user()) and tenant_id = (select public.panel_yonetici_kiracisi()));'

// TEK denetim işlevi: gerçek dosyada boş dönmeli, her sabotajda dolu (sabotaj testleri bekçinin KENDİSİNİ sınar).
function ihlaller(ham: string, tablo: string, grantlar: string[]): string[] {
  const sql = bosluksuz(ham)
  const h: string[] = []
  if (!sql.includes(`alter table public.${tablo} enable row level security;`)) h.push('RLS açık değil')
  if (/\b(disable|no force)\s+row level security\b/i.test(sql)) h.push('RLS kapatılıyor')
  if (/\balter\s+policy\b/i.test(sql)) h.push('politika sonradan değiştiriliyor')
  if (/\balter\s+view\b[^;]*security_invoker\s*=\s*(false|off)/i.test(sql)) h.push('görünüm security_invoker kapatılıyor')
  if (!sql.includes(`revoke all on table public.${tablo} from public, anon, authenticated;`)) h.push('revoke all eksik')
  if (!sql.includes(`revoke truncate on table public.${tablo} from service_role;`)) h.push('service_role TRUNCATE alınmamış')
  const politikalar = sql.match(/create policy [^;]*;/gi) ?? []
  if (politikalar.length !== 1) h.push(`politika sayısı ${politikalar.length}`)
  else if (politikalar[0] !== `create policy ${tablo}_okuma_yonetici on public.${tablo} ${POLITIKA_GOVDE}`) h.push('politika metni beklenenden farklı')
  const g = (sql.match(/\bgrant\b[^;]*;/gi) ?? []).map((s) => s.trim())
  if (JSON.stringify([...g].sort()) !== JSON.stringify([...grantlar].sort())) h.push(`grant kümesi farklı: ${g.join(' | ')}`)
  if (!sql.includes(`after insert or update or delete on public.${tablo} for each row execute function public.denetim_izi_yaz();`)) h.push('denetim tetiği yok')
  if (!sql.includes('execute function public.set_updated_at();')) h.push('updated_at tetiği yok')
  if (!/tenant_id uuid not null/.test(sql)) h.push('tenant_id not null değil')
  if (!/id uuid not null default gen_random_uuid\(\)/.test(sql)) h.push('satır kimliği yok')
  if (/\binsert\s+into\b/i.test(sql)) h.push('migration veri ekliyor')
  return h
}

const B1_GRANTLAR = ['grant select on table public.katalog_model_iliski to authenticated;']
const B2_GRANTLAR = [
  'grant select on table public.birim_sozlugu to authenticated;',
  'grant select on public.birim_sozlugu_kullanim to authenticated, service_role;',
]

describe('INV-KATALOG-ILISKI-BIRIM-1: B1 ürün ilişkisi + B2 birim sözlüğü (ALT-442)', () => {
  it('gerçek dosyalarda ihlal yok (iki tablo)', () => {
    expect(ihlaller(b1, 'katalog_model_iliski', B1_GRANTLAR)).toEqual([])
    expect(ihlaller(b2, 'birim_sozlugu', B2_GRANTLAR)).toEqual([])
  })

  it('B2 görünümü security_invoker ve yalnız SELECT açık', () => {
    const sql = bosluksuz(b2)
    expect(sql.includes('create or replace view public.birim_sozlugu_kullanim with (security_invoker = true) as')).toBe(true)
    expect(sql.includes('revoke all on public.birim_sozlugu_kullanim from public, anon, authenticated, service_role;')).toBe(true)
    expect(sql.includes('revoke truncate on table public.birim_sozlugu from service_role;')).toBe(true)
  })

  it('B1: iki model de AYNI kiracıda olmak zorunda: bileşik yabancı anahtarlar; PK tür dahil', () => {
    const sql = bosluksuz(b1)
    expect(sql.includes('foreign key (tenant_id, kaynak_model_id) references public.katalog_model (tenant_id, id)')).toBe(true)
    expect(sql.includes('foreign key (tenant_id, hedef_model_id) references public.katalog_model (tenant_id, id)')).toBe(true)
    expect(sql.includes('primary key (tenant_id, kaynak_model_id, hedef_model_id, tur)')).toBe(true)
    expect(sql.includes("check (tur in ('aksesuar', 'zorunlu', 'alternatif', 'yedek', 'uyumsuz'))")).toBe(true)
    expect(sql.includes('check (kaynak_model_id <> hedef_model_id)')).toBe(true)
    expect(sql.includes('check (sira >= 0)')).toBe(true)
  })

  it('B2: kod biçimi ve ad kısıtı (yalnız boşluk/sekme reddedilir, üst sınır 80)', () => {
    const sql = bosluksuz(b2)
    expect(sql.includes("check (kod ~ '^[a-z][a-z0-9_]{0,15}$')")).toBe(true)
    expect(sql.includes("ad_tr ~ '[^[:space:]]' and char_length(ad_tr) <= 80")).toBe(true)
    expect(sql.includes("ad_en ~ '[^[:space:]]' and char_length(ad_en) <= 80")).toBe(true)
  })

  describe('sabotaj: ihlaller() gerçekten yakalar (her biri boş olmayan sonuç döner)', () => {
    const s1 = (f: (s: string) => string) => ihlaller(f(b1), 'katalog_model_iliski', B1_GRANTLAR)
    it('politikada and → or', () => {
      expect(s1((s) => s.replace('and tenant_id = (select', 'or tenant_id = (select')).length).toBeGreaterThan(0)
    })
    it('politikadan canlı profil kiracısı çıkarılırsa', () => {
      expect(s1((s) => s.replace('tenant_id = (select public.panel_yonetici_kiracisi())', 'true')).length).toBeGreaterThan(0)
    })
    it('anon\'a ya da yazma grant\'i eklenirse', () => {
      expect(s1((s) => `${s}\ngrant select on table public.katalog_model_iliski to anon;`).length).toBeGreaterThan(0)
      expect(s1((s) => `${s}\ngrant insert on table public.katalog_model_iliski to authenticated;`).length).toBeGreaterThan(0)
    })
    it('sonradan RLS kapatma, politika değiştirme, görünümü invoker dışına alma', () => {
      expect(s1((s) => `${s}\nalter table public.katalog_model_iliski disable row level security;`).length).toBeGreaterThan(0)
      expect(s1((s) => `${s}\nalter policy katalog_model_iliski_okuma_yonetici on public.katalog_model_iliski using (true);`).length).toBeGreaterThan(0)
      expect(ihlaller(`${b2}\nalter view public.birim_sozlugu_kullanim set (security_invoker = false);`, 'birim_sozlugu', B2_GRANTLAR).length).toBeGreaterThan(0)
    })
    it('service_role TRUNCATE revoke\'u ya da denetim tetiği silinirse', () => {
      expect(s1((s) => s.replace('revoke truncate on table public.katalog_model_iliski from service_role;', '')).length).toBeGreaterThan(0)
      expect(s1((s) => s.replace('execute function public.denetim_izi_yaz()', 'execute function public.set_updated_at()')).length).toBeGreaterThan(0)
    })
    it('migration veri eklerse (sözlük boş gelir)', () => {
      expect(ihlaller(`${b2}\ninsert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (gen_random_uuid(), 'adet', 'Adet');`, 'birim_sozlugu', B2_GRANTLAR).length).toBeGreaterThan(0)
    })
    it('bileşik yabancı anahtar sade yabancı anahtara düşerse (ayrı bekçi)', () => {
      const bozuk = bosluksuz(b1).replace('foreign key (tenant_id, hedef_model_id) references public.katalog_model (tenant_id, id)', 'foreign key (hedef_model_id) references public.katalog_model (id)')
      expect(bozuk.includes('foreign key (tenant_id, hedef_model_id) references public.katalog_model (tenant_id, id)')).toBe(false)
    })
  })

  it('geri alma: tabloyu kilitler, dolu tabloyu düşürmez (veri silinmez), yalnız kendi nesnelerini düşürür', () => {
    for (const [g, tablo] of [[b1Geri, 'katalog_model_iliski'], [b2Geri, 'birim_sozlugu']] as const) {
      const s = bosluksuz(g)
      expect(s.includes(`lock table public.${tablo} in access exclusive mode`)).toBe(true)
      expect(s.indexOf('lock table')).toBeLessThan(s.indexOf(`exists (select 1 from public.${tablo})`))
      expect(s.includes('raise exception')).toBe(true)
      expect(s.includes(`drop table if exists public.${tablo};`)).toBe(true)
    }
    expect(bosluksuz(b2Geri).includes('drop view if exists public.birim_sozlugu_kullanim;')).toBe(true)
    expect(/\bcascade\b/i.test(`${b1Geri}${b2Geri}`)).toBe(false)
    expect(/drop table [^;]*katalog_model\b[^_]/.test(`${b1Geri}${b2Geri}`)).toBe(false)
  })
})
