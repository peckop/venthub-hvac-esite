-- squawk-ignore-file require-concurrent-index-creation
-- ALT-410: iade kalemi ve miktarı (yapısal kolonlar) + veritabanı düzeyinde sınırlar (kalem başına tek açık talep, kalem miktarı, kullanıcı başına açık tavan)
--          + iade_no kolon yetkisi daraltma.
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md, document-numbering-standard.md (§2.2), db-grant-hygiene-standard.md.
--
-- ⚠ KARAR BEKLİYOR (Recep, satış açılışı soruları): (1) kullanıcı başına AÇIK iade talebi tavanı: öneri 5, TEK YERDE durur = public.iade_acik_talep_tavani();
--   değişirse yalnız o işlev yeniden yazılır. (2) iade açılabilecek SİPARİŞ DURUMU: bu migration'da YOK (ürün kararı; gelince ayrı migration).
--
-- ÖLÇÜM (2026-12-29 salt okuma, canlı): venthub_returns 1 satır, 1'i açık; aynı siparişte birden fazla açık talep 0 → kısmi tekil indeks ve CHECK'ler mevcut
--   veriyle çakışmaz. Mevcut satırın order_item_id/quantity değeri NULL kalır (kolonlar boş eklenir).
--
-- TASARIM
--   1) venthub_returns.order_item_id (FK → venthub_order_items) ve quantity (> 0): bir iade talebi TEK kalem ve miktar taşır (servis bugün de tek kalemle açıyor,
--      iade.ts). İkisi birlikte dolu ya da birlikte boştur (CHECK). Kolonlar NULLABLE: eski satır ve henüz kalem yazmayan servis (app PR'ı ayrı) bozulmaz;
--      "yeni talepte zorunlu" sıkılaştırması servis geçtikten sonra AYRI migration (expand → contract). Hesap ekranının okuduğu kolonlara order_item_id, quantity eklenir
--      (kolon düzeyi SELECT; yönetici alanları kapalı kalır).
--   2) KALEM başına TEK AÇIK talep: kısmi tekil indeks (tenant_id, order_item_id) WHERE order_item_id IS NOT NULL AND iade_durumu_acik(status); kalemsiz (eski) satır için
--      sipariş başına tekillik yalnız order_item_id boşken: (tenant_id, order_id) WHERE order_item_id IS NULL AND iade_durumu_acik(status). Açık = requested, approved,
--      in_transit, received (tek tanım: iade_durumu_acik, IMMUTABLE). Aynı kalem için ikinci eşzamanlı istek 23505 alır; servis bunu "açık talep var"a çevirir (app PR'ı).
--   3) iade_talep_sinirlari (AFTER INSERT, DEFINER; RLS WITH CHECK'ten SONRA koşar, hata metni sayı taşımaz): (a) kullanıcı başına açık talep tavanı (iade_acik_talep_tavani), (b) kalem o siparişe ve kiracıya ait olmalı,
--      (c) açık + iade edilmiş taleplerdeki miktar toplamı + yeni miktar ≤ siparişteki kalem adedi. Yarış: kullanıcı ve kalem için işlem düzeyi advisory kilit.
--      Hata kodları check_violation (23514), mesaj öneki IADE_ACIK_TAVAN / IADE_KALEM_SIPARIS / IADE_KALEM_MIKTAR (servis eşler).
--   4) iade_no kolon yetkisi: authenticated'ın tablo düzeyi INSERT/UPDATE yetkisi kaldırılır; iade_no HARİÇ kolonlara kolon düzeyi INSERT/UPDATE verilir (SELECT kalır).
--      Tetik zaten ezer/yasaklar (iade_no_damgala); bu ikinci katmandır (ALT-458 devri).
--   5) iade_no 99999 taşma kapısı BU migration'da DEĞİŞMEZ: cetvel §2.2 "biçim genişletme kararı insana aittir". AÇIK NOKTA (PR gövdesinde): açık-talep tavanı
--      sayacın açma/iptal döngüsüyle tüketilmesini DURDURMAZ (iptal edilen talep numara harcar); kalıcı çözüm biçim genişletmesidir (kararı OPS/Recep'e ait).
-- GERİ ALMA: scripts/db/geri-alma/20261229120000_iade_kalem_ve_sinirlar.geri-al.sql
-- TİP/TABAN: venthub_returns Row/Insert/Update'e order_item_id, quantity (src/types/database.types.ts; sahibine MERGE'TEN ÖNCE haber), şema tabanı birleşme sonrası (INV-TABAN-TAZE-1).
-- ⚠ MIGRATION İÇERİR: prod'a otomatik uygulanır. Yalnız Recep onayıyla birleştirilir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

lock table public.venthub_returns in access exclusive mode;

-- ─── 0) Açık durum kümesi: TEK tanım (indeks, tetik ve servis aynı kümeyi kullanır) ─────────────
create or replace function public.iade_durumu_acik(p_durum text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $f$ select p_durum in ('requested', 'approved', 'in_transit', 'received') $f$;
comment on function public.iade_durumu_acik(text) is
  'ALT-410: iade talebinin AÇIK sayıldığı durumlar (requested, approved, in_transit, received). Kısmi tekil indeks ve sınır tetiği bu tanımı kullanır; kümeyi değiştirmek indeksin yeniden kurulmasını gerektirir.';
revoke all on function public.iade_durumu_acik(text) from public, anon;
grant execute on function public.iade_durumu_acik(text) to authenticated, service_role;

-- Kullanıcı başına açık talep tavanı: KARAR BEKLİYOR (öneri 5). Sayı yalnız burada yazılır.
create or replace function public.iade_acik_talep_tavani()
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $f$ select 5 $f$;
comment on function public.iade_acik_talep_tavani() is
  'ALT-410: bir kullanıcının aynı anda açık tutabileceği iade talebi sayısı (öneri 5, Recep kararı bekliyor). Tek yer; değişirse yalnız bu işlev yeniden yazılır.';
revoke all on function public.iade_acik_talep_tavani() from public, anon, authenticated;
grant execute on function public.iade_acik_talep_tavani() to service_role;

-- ─── 1) Kalem ve miktar kolonları (NULLABLE) ────────────────────────────────────
alter table public.venthub_returns add column if not exists order_item_id uuid;
alter table public.venthub_returns add column if not exists quantity integer;
comment on column public.venthub_returns.order_item_id is 'ALT-410: iade edilen sipariş kalemi (venthub_order_items.id); eski kayıtlarda boş.';
comment on column public.venthub_returns.quantity is 'ALT-410: iade edilen adet (> 0); order_item_id ile birlikte dolu ya da birlikte boş.';

-- ─── 2) Kısıtlar: ekleme NOT VALID (idempotent blok), doğrulama bloğun DIŞINDA (INV-MIGRATION-3) ───
-- Dürüst not: aynı işlemde olduğundan kilit kazancı yok; tablo canlıda 1 satır (2026-12-29 salt okuma).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'venthub_returns_order_item_id_fkey') then
    alter table public.venthub_returns
      add constraint venthub_returns_order_item_id_fkey
      foreign key (order_item_id) references public.venthub_order_items (id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_returns_kalem_miktar') then
    alter table public.venthub_returns
      add constraint venthub_returns_kalem_miktar
      check ((order_item_id is null) = (quantity is null) and (quantity is null or quantity > 0)) not valid;
  end if;
end
$$;

alter table public.venthub_returns validate constraint venthub_returns_order_item_id_fkey;
alter table public.venthub_returns validate constraint venthub_returns_kalem_miktar;

create index if not exists idx_venthub_returns_order_item_id on public.venthub_returns (order_item_id) where order_item_id is not null;

-- ─── 3) Kalem başına tek açık talep (kalemsiz eski satırda sipariş başına) ───────────
-- Kalem başına: aynı siparişin FARKLI kalemleri için eşzamanlı açık talep serbest; aynı kalem için ikinci açık talep 23505 (OPS kararı 29 Aralık: 25 Aralık'taki sipariş-başına karar geçersiz).
create unique index if not exists uq_venthub_returns_kalem_acik
  on public.venthub_returns (tenant_id, order_item_id)
  where order_item_id is not null and public.iade_durumu_acik(status);
-- Kalemsiz (eski) satır: sipariş başına tekillik yalnız order_item_id boşken sürer.
create unique index if not exists uq_venthub_returns_siparis_acik_kalemsiz
  on public.venthub_returns (tenant_id, order_id)
  where order_item_id is null and public.iade_durumu_acik(status);

-- ─── 4) Sınır tetiği ──────────────────────────────────────────────────────────────
create or replace function public.iade_talep_sinirlari()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $f$
declare
  v_acik integer;
  v_kalem record;
  v_kullanilan integer;
begin
  -- UPDATE'te yalnız SAYILMAYAN durumdan (rejected/cancelled) sayılan duruma dönüş (yeniden açma) denetlenir; sayılan durumlar arası geçiş ve kapanışlar takılmaz.
  if tg_op = 'UPDATE' and not (old.status in ('rejected', 'cancelled') and new.status not in ('rejected', 'cancelled')) then
    return new;
  end if;

  if public.iade_durumu_acik(new.status) then
    perform pg_advisory_xact_lock(hashtextextended('iade-kullanici:' || new.user_id::text, 0));
    select count(*) into v_acik
      from public.venthub_returns r
     where r.tenant_id = new.tenant_id
       and r.user_id = new.user_id
       and public.iade_durumu_acik(r.status);
    -- AFTER INSERT: yeni satır sayıma DAHİL (tavanı AŞAN, yani tavan + 1. satır reddedilir).
    if v_acik > public.iade_acik_talep_tavani() then
      raise exception 'IADE_ACIK_TAVAN: kullanici basina acik iade talebi siniri asildi'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.order_item_id is not null then
    select oi.order_id, oi.tenant_id, oi.quantity
      into v_kalem
      from public.venthub_order_items oi
     where oi.id = new.order_item_id;
    if not found or v_kalem.order_id is distinct from new.order_id or v_kalem.tenant_id is distinct from new.tenant_id then
      raise exception 'IADE_KALEM_SIPARIS: kalem bu siparise ait degil' using errcode = 'check_violation';
    end if;

    perform pg_advisory_xact_lock(hashtextextended('iade-kalem:' || new.order_item_id::text, 0));
    select coalesce(sum(r.quantity), 0) into v_kullanilan
      from public.venthub_returns r
     where r.order_item_id = new.order_item_id
       and r.tenant_id = new.tenant_id
       and (public.iade_durumu_acik(r.status) or r.status = 'refunded');
    -- Yeni satır (açıksa) toplama DAHİL; mesaj sayı taşımaz (başka kullanıcının kalem adedi/kullanımı sızmaz).
    if v_kullanilan > v_kalem.quantity then
      raise exception 'IADE_KALEM_MIKTAR: kalem adedi asiliyor'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end
$f$;
comment on function public.iade_talep_sinirlari() is
  'ALT-410: iade INSERT sınırları (kullanıcı başına açık tavan, kalemin siparişe aitliği, kalem miktarı). Tetik işlevi; çağrılabilir RPC yüzeyi yok.';
revoke all on function public.iade_talep_sinirlari() from public, anon, authenticated;

drop trigger if exists iade_talep_sinirlari on public.venthub_returns;
-- AFTER INSERT (güvenlik okuması): RLS WITH CHECK satır yazılırken, AFTER tetikten ÖNCE çalışır; böylece DEFINER sayım yalnız çağıranın KENDİ kabul edilmiş satırı için koşar
-- (BEFORE olsaydı başkasının user_id/order_item_id'siyle tavan ve kalem kullanımı sorgulanıp hata metninden okunabilirdi).
create trigger iade_talep_sinirlari
  after insert or update of status on public.venthub_returns
  for each row execute function public.iade_talep_sinirlari();

-- ─── 5) Kolon yetkileri: iade_no istemciden yazılamaz (SELECT kalır); yeni kolonlar okunur/yazılır ───
revoke insert, update on table public.venthub_returns from authenticated;
grant insert (id, user_id, order_id, status, reason, description, refund_amount, admin_notes, requested_at, approved_at, processed_at, completed_at, created_at, updated_at, tenant_id, order_item_id, quantity)
  on table public.venthub_returns to authenticated;
-- UPDATE listesinde order_item_id ve quantity YOK (güvenlik okuması): yönetici bu iki kolonu sonradan değiştirip kalem sınırını aşamasın ya da başka kiracının
-- kalemini işaretleyemesin. Kalem/miktar yalnız açılışta yazılır; sınır tetiği UPDATE OF status'ta yalnız yeniden açmayı (rejected/cancelled → sayılan) denetler.
-- Kimlik kolonları (id, user_id, order_id, tenant_id, created_at, requested_at) da UPDATE listesinde YOK: yönetici satırı başka kullanıcıya/siparişe/kiracıya taşıyıp
-- sınırları atlayamaz (eski panel yalnız status, *_at, admin_notes yazar: ReturnsTableBody.tsx).
grant update (status, reason, description, refund_amount, admin_notes, approved_at, processed_at, completed_at, updated_at)
  on table public.venthub_returns to authenticated;
grant select (order_item_id, quantity) on table public.venthub_returns to authenticated;

-- ─── 5b) INSERT politikası: yönetici kolu da siparişin kiracısını denetler ───
-- Önceki hâl (20260816090000): yönetici kolu yalnız `tenant_id = jwt_tenant_id()` diyordu, siparişin kiracısına bakmıyordu; yönetici başka kiracının sipariş
-- kimliğiyle kendi kiracısında iade satırı açabilirdi. Şimdi iki kol da siparişin AYNI kiracıda olduğunu açıkça arar (başka tablonun politikasına devredilmez).
-- Müşteri kolu aynen kalır: kendi siparişi ve kendi user_id'si.
drop policy if exists "returns_insert_policy" on public.venthub_returns;
create policy "returns_insert_policy" on public.venthub_returns
  for insert to authenticated
  with check (
    tenant_id = public.jwt_tenant_id()
    and exists (
      select 1
      from public.venthub_orders o
      where o.id = order_id
        and o.tenant_id = public.jwt_tenant_id()
        and (o.user_id = (select auth.uid()) or (select public.is_admin_user()))
    )
    and (user_id = (select auth.uid()) or (select public.is_admin_user()))
  );

-- ─── 6) Doğrulama bloğu ───────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'venthub_returns' and policyname = 'returns_insert_policy'
                 and cmd = 'INSERT' and with_check like '%venthub_orders%'
                 -- ayırt edici işaret: saklanan metinde `is_admin_user()` yeni politikada 2 kez (sipariş kolu + kullanıcı kolu), eskisinde 1 kez geçer
                 and (length(with_check) - length(replace(with_check, 'is_admin_user()', ''))) / length('is_admin_user()') = 2) then
    raise exception 'ALT-410: iade INSERT politikasi siparis kiracisini denetlemiyor';
  end if;
  if has_column_privilege('authenticated', 'public.venthub_returns', 'iade_no', 'INSERT')
     or has_column_privilege('authenticated', 'public.venthub_returns', 'iade_no', 'UPDATE') then
    raise exception 'ALT-410: authenticated iade_no yazabiliyor';
  end if;
  if not has_column_privilege('authenticated', 'public.venthub_returns', 'iade_no', 'SELECT')
     or not has_column_privilege('authenticated', 'public.venthub_returns', 'quantity', 'SELECT') then
    raise exception 'ALT-410: authenticated iade_no/quantity okuyamiyor';
  end if;
  if has_column_privilege('authenticated', 'public.venthub_returns', 'admin_notes', 'SELECT')
     or has_column_privilege('authenticated', 'public.venthub_returns', 'refund_amount', 'SELECT') then
    raise exception 'ALT-410: yonetici alanlari musteriye okunuyor';
  end if;
  if (select count(*) from pg_indexes where schemaname = 'public' and indexname in ('uq_venthub_returns_kalem_acik', 'uq_venthub_returns_siparis_acik_kalemsiz')) <> 2 then
    raise exception 'ALT-410: kalem basina / kalemsiz siparis basina tek acik talep indeksleri eksik';
  end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.venthub_returns'::regclass and tgname in ('iade_istemci_kayit_bekcisi', 'iade_no_damgala', 'iade_talep_sinirlari') and not tgisinternal) <> 3 then
    raise exception 'ALT-410: iade tetikleri eksik';
  end if;
end
$$;

commit;
