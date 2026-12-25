-- squawk-ignore-file adding-not-nullable-field
-- adding-not-nullable-field gerekçesi: tablo canlıda 1 satır (2026-12-25 salt okuma), baştan ACCESS EXCLUSIVE kilitli aynı işlemde; kolon önce boş eklenip doldurulur, SET NOT NULL tarama süresi ölçülemeyecek kadar kısa.
-- ALT-458: iade numarası (IA00001) — kolon, kiracı başına sıra sayacı, damgalama tetiği, eski kayıtların geriye dönük numaralanması,
--          yönetici okuma işlevlerine numara kolonu.
-- KAYNAK/CETVEL: docs/standards/document-numbering-standard.md (§2.2 yeni), migration-safety-standard.md, rls-yetki-karari-standard.md.
-- İSTEK: Satış (OPS onaylı). Biçim IA + 5 hane (IA00003); her kiracının KENDİ sırası; eski iadelere oluşturulma sırasıyla geriye dönük numara;
--        numara değişmez, tekrar etmez.
-- CETVELDEN BİLİNÇLİ SAPMA (§2.2'ye yazıldı): §2 taslağı `IA-YYYYMMDD-NNNN` (günlük sayaç) idi; istenen biçim tarihsiz ve kiracı başına TEK sıradır.
--   Sayaç anahtarı (tenant_id) — teklif sayacı (§2.1) gibi kiracı içinde; gün anahtarı yok.
-- TASARIM
--   1) iade_numara_sayaclari (tenant_id PK → tenants, son_no): RLS açık + RESTRICTIVE deny_all (anon/authenticated), REVOKE ALL, yalnız service_role + DEFINER tetik.
--   2) venthub_returns.iade_no text: önce boş eklenir → eski satırlar (tenant_id, created_at, id) sırasıyla numaralanır → sayaç max'a çekilir →
--      NOT NULL DEFAULT '' (istemci INSERT tipleri kırılmasın; '' hiçbir yolda kalıcı değildir, tetik her INSERT'te ezer) → CHECK (^IA[0-9]{5}$, '' yasak)
--      → UNIQUE (tenant_id, iade_no).
--   3) iade_no_damgala (BEFORE INSERT OR UPDATE, DEFINER): INSERT'te istemcinin gönderdiği değer HER ZAMAN ezilir, sayaçtan üretilir (yarış-güvenli tek ifade,
--      işlem içinde: işlem geri alınırsa sayaç da geri alınır; kayıt silinirse ya da çakışma yoluyla atlanırsa numara boşluğu kalabilir, atlanan çakışma sayaç tüketmez). Taşma (> 99999) check_violation ile durur, sessiz genişleme/başa dönme YOK.
--      UPDATE'te iade_no değişirse 42501. Tetik adı `iade_istemci_kayit_bekcisi`den SONRA alfabetik (bekçi önce, damga sonra).
--   4) Okuma: admin_iade_listesi ve admin_iade_detay dönüşüne iade_no eklenir (dönüş tipi değiştiği için DROP + CREATE, ACL yeniden: yalnız authenticated).
--      Müşteri kendi iadesinin numarasını okuyabilsin diye authenticated'a YALNIZ iade_no kolon SELECT'i verilir (yönetici alanları kapalı kalır; satır kapısı RLS).
--      view_admin_returns bu işte DEĞİŞMEZ (panel RPC kullanır).
-- ÖLÇÜM (2026-12-25 salt okuma): venthub_returns 1 satır, 1 kiracı → NOT VALID/VALIDATE ve backfill maliyeti ölçülemeyecek kadar küçük; tablo yine de baştan kilitlenir.
-- BACKFILL GÜVENLİĞİ: updated_at tetiği (trg_venthub_returns_updated_at) geçici kapatılır: aksi halde updated_at değişir ve açık bir yönetici ekranının
--   iade_gecis iyimser kilidi (p_beklenen_guncelleme) boşuna çakışır. Tablo kilitli olduğundan arada başka yazım olamaz; tetik aynı işlemde yeniden açılır.
-- GERİ ALMA: scripts/db/geri-alma/20261225190000_iade_numarasi.geri-al.sql (kolon, tetik, sayaç düşer; işlevler önceki dönüş tipine döner; numaralar KAYBOLUR).
-- TİP/TABAN: venthub_returns Row/Insert/Update + iki RPC dönüşü + yeni tablo; src/types/database.types.ts aynı PR'da, şema tabanı birleşme sonrası (INV-TABAN-TAZE-1).
-- ⚠ MIGRATION İÇERİR: prod'a otomatik uygulanır. Yalnız Recep onayıyla birleştirilir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

lock table public.venthub_returns in access exclusive mode;

-- ─── 1) Sayaç tablosu ────────────────────────────────────────────────────────
create table if not exists public.iade_numara_sayaclari (
  tenant_id uuid primary key references public.tenants (id),
  son_no integer not null default 0 check (son_no >= 0)
);
comment on table public.iade_numara_sayaclari is
  'ALT-458: iade numarasının kiracı başına sıra sayacı (IA + 5 hane). Yalnız iade_no_damgala (tetik, DEFINER) ve service_role yazar; istemci erişimi yok.';
alter table public.iade_numara_sayaclari enable row level security;
drop policy if exists iade_numara_sayaclari_deny_all on public.iade_numara_sayaclari;
create policy iade_numara_sayaclari_deny_all on public.iade_numara_sayaclari
  as restrictive for all to anon, authenticated using (false) with check (false);
revoke all on public.iade_numara_sayaclari from public, anon, authenticated;
grant all on public.iade_numara_sayaclari to service_role;

-- ─── 2) Kolon + geriye dönük numaralama ───────────────────────────────────────
alter table public.venthub_returns add column if not exists iade_no text;

alter table public.venthub_returns disable trigger trg_venthub_returns_updated_at;

update public.venthub_returns r
   set iade_no = 'IA' || lpad(s.sira::text, 5, '0')
  from (
    select id, row_number() over (partition by tenant_id order by created_at, id) as sira
      from public.venthub_returns
     where iade_no is null
  ) s
 where r.id = s.id
   and r.iade_no is null;

alter table public.venthub_returns enable trigger trg_venthub_returns_updated_at;

-- Sayaç: her kiracının en büyük verilmiş sırasına çekilir (satırı olmayan kiracı için sayaç satırı tetikte doğar).
insert into public.iade_numara_sayaclari as c (tenant_id, son_no)
select tenant_id, count(*)
  from public.venthub_returns
 group by tenant_id
on conflict (tenant_id) do update set son_no = greatest(c.son_no, excluded.son_no);

alter table public.venthub_returns alter column iade_no set default '';
alter table public.venthub_returns alter column iade_no set not null;
comment on column public.venthub_returns.iade_no is
  'ALT-458: iade numarası IA00001 (kiracı başına sıra). INSERT''te istemci değeri ezilir (iade_no_damgala); DEFAULT '''' yalnız istemci Insert tipi kırılmasın diye, kalıcı değer değildir.';

-- ─── 3) Kısıtlar: ekleme NOT VALID (idempotent blok), doğrulama bloğun DIŞINDA (INV-MIGRATION-3) ───
-- Dürüst not: aynı işlem içinde olduğundan kilit kazancı SAĞLAMAZ; tablo canlıda 1 satır (2026-12-25 salt okuma).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'venthub_returns_iade_no_bicim') then
    alter table public.venthub_returns
      add constraint venthub_returns_iade_no_bicim check (iade_no ~ '^IA[0-9]{5}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'uq_venthub_returns_tenant_iade_no') then
    alter table public.venthub_returns
      add constraint uq_venthub_returns_tenant_iade_no unique (tenant_id, iade_no);
  end if;
end
$$;

alter table public.venthub_returns validate constraint venthub_returns_iade_no_bicim;

-- ─── 4) Damgalama tetiği ─────────────────────────────────────────────────────
create or replace function public.iade_no_damgala()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $f$
declare
  v_sira integer;
begin
  if tg_op = 'UPDATE' then
    if new.iade_no is distinct from old.iade_no then
      raise exception 'ALT-458: iade numarasi degistirilemez' using errcode = '42501';
    end if;
    -- Kiracı taşınırsa numara yeni kiracının sırasıyla çakışabilir ve o kiracının iade açması kalıcı takılır.
    if new.tenant_id is distinct from old.tenant_id then
      raise exception 'ALT-458: iadenin kiracisi degistirilemez' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Güvenlik denetimi bulgu 2: istemci rolü başka kiracı adına numara tüketemez (RLS'ten ÖNCE çalışan DEFINER tetik; hata kodu da kiracı varlığını sızdırmasın).
  if coalesce(auth.role(), '') in ('authenticated', 'anon') and new.tenant_id is distinct from public.jwt_tenant_id() then
    raise exception 'ALT-458: kiraci uyusmuyor' using errcode = '42501';
  end if;
  -- Bulgu 1: kimliği zaten var olan satır (INSERT ... ON CONFLICT DO NOTHING ile sessizce atlanacak) sayaç tüketemez; aksi halde tek müşteri
  -- kendi iadesinin kimliğini tekrarlayarak kiracının 99999'luk alanını iz bırakmadan eritirdi.
  if exists (select 1 from public.venthub_returns r where r.id = new.id) then
    return new;
  end if;

  insert into public.iade_numara_sayaclari as c (tenant_id, son_no)
       values (new.tenant_id, 1)
  on conflict (tenant_id) do update set son_no = c.son_no + 1
    returning c.son_no into v_sira;
  if v_sira > 99999 then
    raise exception 'ALT-458: iade numarasi tasti (% > 99999, kiraci %). Bicim genisletilmeli.', v_sira, new.tenant_id
      using errcode = 'check_violation';
  end if;
  new.iade_no := 'IA' || lpad(v_sira::text, 5, '0');
  return new;
end
$f$;
comment on function public.iade_no_damgala() is
  'ALT-458: iade numarasını kiracı sayacından basar (INSERT), değişimini yasaklar (UPDATE). Tetik işlevi; çağrılabilir RPC yüzeyi yok.';
revoke all on function public.iade_no_damgala() from public, anon, authenticated;

drop trigger if exists iade_no_damgala on public.venthub_returns;
create trigger iade_no_damgala
  before insert or update on public.venthub_returns
  for each row execute function public.iade_no_damgala();

-- ─── 5) Müşteri kendi iadesinin numarasını okur (yönetici alanları KAPALI kalır) ──────
grant select (iade_no) on table public.venthub_returns to authenticated;

-- ─── 6) Yönetici okuma işlevleri: iade_no eklenir (dönüş tipi değişir → DROP + CREATE) ────
drop function if exists public.admin_iade_listesi(text, integer, integer);
drop function if exists public.admin_iade_detay(uuid);

create function public.admin_iade_listesi(
  p_durum text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  iade_no text,
  user_id uuid,
  order_id uuid,
  status text,
  reason text,
  description text,
  refund_amount numeric,
  admin_notes text,
  requested_at timestamptz,
  approved_at timestamptz,
  processed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  toplam bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if p_durum is not null and p_durum not in ('requested', 'approved', 'rejected', 'in_transit', 'received', 'refunded', 'cancelled') then
    raise exception 'gecersiz_durum' using errcode = '22023';
  end if;
  return query
    select r.id, r.iade_no, r.user_id, r.order_id, r.status, r.reason, r.description, r.refund_amount, r.admin_notes,
           r.requested_at, r.approved_at, r.processed_at, r.completed_at, r.created_at, r.updated_at,
           count(*) over () as toplam
      from public.venthub_returns r
     where r.tenant_id = v_kiraci
       and (p_durum is null or r.status = p_durum)
     order by r.requested_at desc, r.id
     limit least(greatest(coalesce(p_limit, 50), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end
$f$;
comment on function public.admin_iade_listesi(text, integer, integer) is
  'ALT-442 A1 + ALT-458: yönetici (admin/super_admin) iade listesi; refund_amount, admin_notes ve iade_no dahil. Kiracı canlı profil rolünden. Kolon izni AÇILMAZ (müşteri kendi iadesinin iç notunu okurdu).';

create function public.admin_iade_detay(p_id uuid)
returns table (
  id uuid,
  iade_no text,
  user_id uuid,
  order_id uuid,
  status text,
  reason text,
  description text,
  refund_amount numeric,
  admin_notes text,
  requested_at timestamptz,
  approved_at timestamptz,
  processed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  return query
    select r.id, r.iade_no, r.user_id, r.order_id, r.status, r.reason, r.description, r.refund_amount, r.admin_notes,
           r.requested_at, r.approved_at, r.processed_at, r.completed_at, r.created_at, r.updated_at
      from public.venthub_returns r
     where r.id = p_id and r.tenant_id = v_kiraci;
end
$f$;
comment on function public.admin_iade_detay(uuid) is
  'ALT-442 A1 + ALT-458: yönetici iade detayı (tutar, yönetici notu ve iade_no dahil); başka kiracının kaydı boş döner.';

revoke all on function public.admin_iade_listesi(text, integer, integer) from public, anon;
revoke all on function public.admin_iade_detay(uuid) from public, anon;
grant execute on function public.admin_iade_listesi(text, integer, integer) to authenticated;
grant execute on function public.admin_iade_detay(uuid) to authenticated;

-- ─── 7) GUARD ─────────────────────────────────────────────────────────────────
do $guard$
begin
  if exists (select 1 from public.venthub_returns where iade_no !~ '^IA[0-9]{5}$') then
    raise exception 'ALT-458 GUARD: biçimsiz iade_no kaldı';
  end if;
  if has_table_privilege('authenticated', 'public.iade_numara_sayaclari', 'select')
     or has_table_privilege('anon', 'public.iade_numara_sayaclari', 'select') then
    raise exception 'ALT-458 GUARD: sayaç tablosu istemciye açık';
  end if;
  if has_column_privilege('authenticated', 'public.venthub_returns', 'admin_notes', 'select')
     or has_column_privilege('authenticated', 'public.venthub_returns', 'refund_amount', 'select') then
    raise exception 'ALT-458 GUARD: yönetici kolonları authenticated''a açılmış';
  end if;
  if has_function_privilege('anon', 'public.iade_no_damgala()', 'execute')
     or has_function_privilege('authenticated', 'public.iade_no_damgala()', 'execute') then
    raise exception 'ALT-458 GUARD: damga işlevi istemciden çağrılabilir';
  end if;
  if (select count(*) from public.iade_numara_sayaclari c
       where c.son_no < (select count(*) from public.venthub_returns r where r.tenant_id = c.tenant_id)) > 0 then
    raise exception 'ALT-458 GUARD: sayaç mevcut iade sayısının gerisinde';
  end if;
end
$guard$;

commit;
