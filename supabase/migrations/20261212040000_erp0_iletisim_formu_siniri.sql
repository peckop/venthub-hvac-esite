-- ALT-276 ERP-0 — İLETİŞİM FORMU: kiracı kolonu, sunucu tarafı uzunluk ve hız sınırı, yetki temizliği
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (plan docs/plans/yeni-site-ortak-temel-2026-12-10.md §3 ERP-0 satırı ve satır 494-495, ALT-173; cetvel
-- docs/standards/form-submission-standard.md §4 ve §6, yeni-site-standard.md Y21)
-- ═════════════════════════════════════════════════════════════════════════════
-- Canlı ölçüm (12 Aralık 2026, salt-okuma):
--   · contact_messages 0 satır; tenant_id YOK (kural 12). Tek politika "Admins can view messages" (SELECT, authenticated).
--     anon'un tablo yetkisi yok; authenticated'ın INSERT/UPDATE/REFERENCES/TRIGGER yetkisi VAR (politika olmadığı için RLS
--     engelliyor, ama yetki gereksiz).
--   · submit_contact_message (DEFINER, anon + authenticated EXECUTE): zorunlu alan ve rıza denetimi var; UZUNLUK SINIRI YOK,
--     HIZ SINIRI YOK. Eski canlı site (src/lib/services/contactMessageService.ts) bu imzayla çağırıyor; imza DEĞİŞMEZ.
--   · rate_limits: RLS açık, tek politika service_role_only; buna karşın anon'un DELETE/INSERT/TRUNCATE/UPDATE yetkisi VAR.
--     bump_rate_limit (INVOKER) anon + authenticated için EXECUTE açık; tek çağıranı Edge (service_role,
--     supabase/functions/_shared/rate_limit.ts).
--
-- Site haritası tetiği (SEO-68) bu dosyada YOK: handle_supabase_webhook adresi eski sitenin ucunu gösteriyor ve katalog taslağı
-- (yeni-site-katalog-sema-taslak-2026-11-01.md satır 103, 112) tetiklerin handler canlıya çıktıktan ve toplu yüklemeden sonra
-- kurulmasını şart koşuyor; tetik Katalog M3'e katlanır (OPS'a öneri, ALT-276 kartı).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR
-- ═════════════════════════════════════════════════════════════════════════════
--  1) contact_messages.tenant_id uuid NOT NULL (DEFAULT yok), FK tenants(id); indeks yok (bkz. 1. bölüm). Satırlar varsa varsayılan kiracıyla dolar.
--  2) Uzunluk CHECK'leri (NOT VALID + VALIDATE kalıbı).
--  3) Yetki: anon hiçbir yetki; authenticated yalnız SELECT (admin okuma politikası için). Admin politikası kiracı süzgeçli.
--     Restrictive yasak: INSERT ve DELETE (anon, authenticated). UPDATE yasaklanmaz: ileride mesaj durumu akışı ('new' → işlendi)
--     yönetici politikasıyla açılacak; bugün UPDATE yetkisi zaten yok.
--  4) rate_limits ve bump_rate_limit: anon/authenticated yetkileri kaldırılır (tek çağıran service_role).
--  5) submit_contact_message AYNI İMZAYLA yeniden yazılır: uzunluk denetimi (22001 → HTTP 400), kiracı = jwt_tenant_id(),
--     IP başına hız sınırı 5 istek / 600 sn (PT429 → HTTP 429). Sayaç doğrulamalardan SONRA artar (geçersiz istek kova yemez).
--
-- SÖZLEŞME (yeni site formu): çağrı TARAYICIDAN anon istemciyle yapılır. Sunucudan (server action) çağrılırsa bütün ziyaretçiler
-- sunucunun IP'siyle tek kovaya düşer. IP kaynağı sırası: cf-connecting-ip → x-forwarded-for'un SON öğesi (ilk öğeyi istemci yazar;
-- emsal supabase/functions/quote-request-guest/index.ts:196-209). x-real-ip kullanılmaz (vekilin ezdiği ölçülmedi).
-- Başlık yoksa anahtar 'bilinmeyen' (paylaşılan kova). Kiracıya göre küresel tavan YOK (OPS kararı 12 Aralık 2026: anonim
-- ziyaretçilerin hepsi varsayılan kiracıda tek kova olur, taklitle form herkese kapanırdı); birleştirme sonrası ölçüm koşulu aşağıda.
-- Kova anahtarında ham IP saklanmaz: md5(kiracı + ip) (rate_limits kişisel veri tutmaz).
-- ⚠Ölçülemeyen: cf-connecting-ip'in PostgREST request.headers'a ulaştığı; birleştirme sonrası ilk gönderimde rate_limits anahtarı
-- service_role ile okunarak ölçülür ('bilinmeyen' kovası doluyorsa başlık gelmiyordur).
--
-- GERİ ALMA (scripts/db/rollback'e konmadı; elle):
--   · submit_contact_message: 20260819093000_contact_form_intake.sql gövdesiyle create or replace.
--   · grant execute on function public.bump_rate_limit(text, integer, integer) to anon, authenticated;
--     grant insert, update, delete, truncate, references, trigger on public.rate_limits to anon, authenticated;
--   · drop policy contact_messages_yazma_yasak_ekle / _sil; admin politikası kiracısız eski hâliyle yeniden;
--     grant insert, update, references, trigger on public.contact_messages to authenticated;
--   · alter table public.contact_messages drop constraint <uzunluk ck'leri>, drop column tenant_id;
--   Veri kaybı yok (tablo 0 satır; satır yazılmışsa tenant_id düşer, satır kalır).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ───────── 1) kiracı kolonu ─────────
alter table public.contact_messages add column if not exists tenant_id uuid;
comment on column public.contact_messages.tenant_id is
  'Mesajın kiracısı (kural 12). submit_contact_message jwt_tenant_id() ile yazar; anonim ziyaretçi varsayılan kiracıya düşer. ALT-276 ERP-0.';

-- Ölçümde 0 satır; yine de satır varsa varsayılan kiracıya bağlanır (jwt_tenant_id'nin anon dönüşüyle aynı değer).
update public.contact_messages set tenant_id = 'd3b07384-d113-495f-a558-8c38634e0000'::uuid where tenant_id is null;

-- NOT NULL, tablo taramasız: önce doğrulanmış CHECK, sonra SET NOT NULL (PG12+ CHECK'e dayanır), sonra CHECK düşer.
do $f$
begin
  if not exists (select 1 from pg_constraint where conname = 'contact_messages_tenant_id_nn_ck') then
    alter table public.contact_messages
      add constraint contact_messages_tenant_id_nn_ck check (tenant_id is not null) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'contact_messages_tenant_id_fkey') then
    alter table public.contact_messages
      add constraint contact_messages_tenant_id_fkey foreign key (tenant_id) references public.tenants(id) not valid;
  end if;
end
$f$;
alter table public.contact_messages validate constraint contact_messages_tenant_id_nn_ck;
alter table public.contact_messages validate constraint contact_messages_tenant_id_fkey;
alter table public.contact_messages alter column tenant_id set not null;
alter table public.contact_messages drop constraint if exists contact_messages_tenant_id_nn_ck;

-- İndeks bilerek YOK: tablo 0 satır, kiracıya göre okuyan ekran yok; işlem içinde CONCURRENTLY yazılamaz ve squawk
-- (require-concurrent-index-creation) düz CREATE INDEX'i reddeder. Panel okuması gelince ayrı, işlemsiz migration'la eklenir.

-- ───────── 2) uzunluk sınırları ─────────
-- Dürüst yorum: aynı migration işleminde NOT VALID kilit kazancı yoktur; tablo 0 satır (ölçüldü 12 Aralık 2026).
do $f$
begin
  if not exists (select 1 from pg_constraint where conname = 'contact_messages_uzunluk_ck') then
    alter table public.contact_messages
      add constraint contact_messages_uzunluk_ck check (
        char_length(name) <= 120
        and (email is null or char_length(email) <= 254)
        and (phone is null or char_length(phone) <= 32)
        and (company is null or char_length(company) <= 200)
        and (city is null or char_length(city) <= 100)
        and (application_area is null or char_length(application_area) <= 100)
        and char_length(subject) <= 200
        and char_length(message) <= 5000
      ) not valid;
  end if;
end
$f$;
alter table public.contact_messages validate constraint contact_messages_uzunluk_ck;

-- ───────── 3) contact_messages yetkileri ─────────
revoke all on table public.contact_messages from anon;
revoke all on table public.contact_messages from authenticated;
grant select on table public.contact_messages to authenticated;

drop policy if exists "Admins can view messages" on public.contact_messages;
drop policy if exists contact_messages_yonetici_okur on public.contact_messages;
create policy contact_messages_yonetici_okur on public.contact_messages
  as permissive for select to authenticated
  using (
    tenant_id = (select public.jwt_tenant_id())
    and exists (
      select 1 from public.user_profiles up
      where up.id = (select auth.uid())
        and up.role::text = any (array['admin', 'super_admin'])
    )
  );

-- ALT-173 kalıbı: yalnız SECURITY DEFINER'ın yazdığı tablo. İleride izin veren bir politika eklense bile istemci yazamaz.
drop policy if exists contact_messages_yazma_yasak_ekle on public.contact_messages;
create policy contact_messages_yazma_yasak_ekle on public.contact_messages
  as restrictive for insert to anon, authenticated
  with check (false);
drop policy if exists contact_messages_yazma_yasak_sil on public.contact_messages;
create policy contact_messages_yazma_yasak_sil on public.contact_messages
  as restrictive for delete to anon, authenticated
  using (false);

-- ───────── 4) hız sınırı tablosu ve sayacı: yalnız service_role ─────────
revoke all on table public.rate_limits from anon, authenticated;
revoke execute on function public.bump_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.bump_rate_limit(text, integer, integer) to service_role;

-- ───────── 5) yazma kapısı: aynı imza, uzunluk + hız sınırı + kiracı ─────────
create or replace function public.submit_contact_message(
  p_name text,
  p_message text,
  p_email text default null,
  p_phone text default null,
  p_company text default null,
  p_city text default null,
  p_application_area text default null,
  p_subject text default 'web-form',
  p_consent boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_kiraci uuid := public.jwt_tenant_id();
  v_ham text;
  v_basliklar jsonb;
  v_ip text;
  v_izin boolean;
  v_ad text := btrim(coalesce(p_name, ''));
  v_mesaj text := btrim(coalesce(p_message, ''));
  v_eposta text := nullif(btrim(coalesce(p_email, '')), '');
  v_telefon text := nullif(btrim(coalesce(p_phone, '')), '');
  v_firma text := nullif(btrim(coalesce(p_company, '')), '');
  v_sehir text := nullif(btrim(coalesce(p_city, '')), '');
  v_alan text := nullif(btrim(coalesce(p_application_area, '')), '');
  v_konu text := coalesce(nullif(btrim(coalesce(p_subject, '')), ''), 'web-form');
begin
  -- Doğrulama sayaçtan ÖNCE: geçersiz istek kova yemez.
  if v_ad = '' then
    raise exception 'ad zorunlu' using errcode = '22023';
  end if;
  if v_mesaj = '' then
    raise exception 'mesaj zorunlu' using errcode = '22023';
  end if;
  if v_eposta is null and v_telefon is null then
    raise exception 'e-posta ya da telefon zorunlu' using errcode = '22023';
  end if;
  if p_consent is not true then
    raise exception 'kvkk rizasi zorunlu' using errcode = '22023';
  end if;
  if char_length(v_ad) > 120
     or char_length(coalesce(v_eposta, '')) > 254
     or char_length(coalesce(v_telefon, '')) > 32
     or char_length(coalesce(v_firma, '')) > 200
     or char_length(coalesce(v_sehir, '')) > 100
     or char_length(coalesce(v_alan, '')) > 100
     or char_length(v_konu) > 200
     or char_length(v_mesaj) > 5000 then
    raise exception 'alan uzunlugu siniri asildi' using errcode = '22001';
  end if;

  -- İstemci IP'si: cf-connecting-ip → x-forwarded-for'un SON öğesi. Boş ya da bozuk başlık güvenle atlanır.
  -- x-real-ip KULLANILMAZ: Supabase vekilinin onu ezdiği ölçülmedi, istemci yazabilir (güvenlik taraması 12 Aralık 2026).
  v_ham := nullif(current_setting('request.headers', true), '');
  if v_ham is not null and pg_catalog.pg_input_is_valid(v_ham, 'jsonb') then
    v_basliklar := v_ham::jsonb;
    v_ip := nullif(btrim(v_basliklar ->> 'cf-connecting-ip'), '');
    if v_ip is null then
      v_ip := nullif(btrim(pg_catalog.split_part(coalesce(v_basliklar ->> 'x-forwarded-for', ''), ',', -1)), '');
    end if;
  end if;
  v_ip := left(coalesce(v_ip, 'bilinmeyen'), 64);

  select r.allowed into v_izin
  from public.bump_rate_limit('iletisim:' || pg_catalog.md5(v_kiraci::text || ':' || v_ip), 5, 600) r;
  if v_izin is not true then
    raise exception 'cok fazla istek, lutfen biraz sonra tekrar deneyin' using errcode = 'PT429';
  end if;

  insert into public.contact_messages (
    tenant_id, name, email, phone, company, subject, message,
    city, application_area, kvkk_consent, consent_at
  ) values (
    v_kiraci, v_ad, v_eposta, v_telefon, v_firma, v_konu, v_mesaj,
    v_sehir, v_alan, true, pg_catalog.now()
  )
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.submit_contact_message(text, text, text, text, text, text, text, text, boolean) is
  'Müşteri-yüzü iletişim/talep formunun tek yazma kapısı (form-submission-standard §6). Uzunluk 22001 (400), hız sınırı IP başına 5/600 sn PT429 (429), kiracı jwt_tenant_id(). Tarayıcıdan anon istemciyle çağrılır. ALT-276 ERP-0.';

-- Kasıtlı anon açık (INV-AUTH-DEFINER-ANON-1 "ANON AÇIK KALMALI"): hedefli grant, PUBLIC kapalı.
revoke all on function public.submit_contact_message(text, text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.submit_contact_message(text, text, text, text, text, text, text, text, boolean) to anon, authenticated, service_role;

commit;

-- Merge sonrası canlı doğrulama (salt-okuma):
--   select has_function_privilege('anon', 'public.submit_contact_message(text,text,text,text,text,text,text,text,boolean)', 'execute'); -- true
--   select has_function_privilege('anon', 'public.bump_rate_limit(text,integer,integer)', 'execute');                                      -- false
--   select has_table_privilege('anon', 'public.rate_limits', 'insert');                                                                   -- false
--   select is_nullable from information_schema.columns where table_name = 'contact_messages' and column_name = 'tenant_id';               -- NO
