-- squawk-ignore-file require-concurrent-index-creation
-- STS-48 — SİTEDEN GELEN TALEP: SAKLAMA İMHASI (günlük pg_cron), İLETİŞİM BİLGİSİYLE SİLME (yönetici), İMHA GÜNLÜĞÜ
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (plan docs/plans/sts48-satis-talep-kvkk-kapanis-2026-12-22.md; OPS düzeltmeleri 22 Aralık 2026 bağlayıcı)
-- ═════════════════════════════════════════════════════════════════════════════
-- public.satis_talep kişisel veri tutar (ad, e-posta, telefon, firma, serbest metin; STS-46 PR-A, #3240). Tablo `saklama_bitis` yazar
-- ama onu uygulayan iş YOKTU: gönderim açılırsa veri süresiz kalırdı. Bu migration imhayı, misafir silme yolunu ve imhanın izini kurar.
-- Karar (OPS, 22 Aralık): imha SİL'dir (anonimleştirme değil: veri azaltma ilkesi; kayıt tekliften türetilmiyor, bağ kolonu yok).
-- Saklama süresi (24 ay) bu işin konusu DEĞİLDİR: Edge `firma_ayar(teklif).talep_saklama_ay`dan `saklama_bitis`i hesaplar; imha yalnız
-- `saklama_bitis`e bakar.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR (yalnız bunlar; mevcut hiçbir tablo, fonksiyon ya da cron DEĞİŞMEZ)
-- ═════════════════════════════════════════════════════════════════════════════
--  1) public.satis_talep_imha_gunlugu: imha koşumlarının KİRACI BAŞINA özeti (silinen, kalan, parti sayısı). KİŞİSEL VERİ YOK.
--     Kiracılıdır: her kiracı yalnız kendi koşum özetini görür (erp_kiracim + erp_yetki_alan_k('teklif','gor')). Yazım yalnız imha
--     işlevi (DEFINER) ve service_role; anon/authenticated INSERT/UPDATE/DELETE RESTRICTIVE false.
--  2) public.satis_talep_imha(p_parti, p_azami_parti): süresi geçen satırları parti parti siler. Süresi geçen satır kalmayana ya da
--     p_azami_parti dolana kadar döner (varsayılan 500 satır × en çok 20 parti = koşum başına 10.000 satır; yazım tavanı saatte 300 olduğundan
--     günde en çok 7.200 yeni satır gelir: bir koşum günü karşılar; fazlası ertesi koşuma kalır ve günlükte "kalan>0" görünür).
--     `for update skip locked`: eşzamanlı iki koşum aynı satırı iki kez silmeye çalışmaz. Her koşum her kiracıya bir özet satırı yazar
--     (silinecek şey olmasa da): "hiç koşmadı" tespiti (son kayıt 36 saatten eski) bu sinyale dayanır.
--     Kişisel veri OKUNMAZ, YAZILMAZ, LOGLANMAZ: işlev yalnız id, tenant_id ve saklama_bitis'e bakar.
--  3) public.satis_talep_sil_iletisim(p_tenant_id, p_eposta, p_telefon, p_silme): ziyaretçi KVKK başvurusu (data_subject_requests yolu)
--     ile iletişim kurduğunda YÖNETİCİNİN (service_role) kaydı silmesi. Kimliksiz ziyaretçiye otomatik silme BU işte yok (ayrı karar).
--     Güvenceler: kiracı ZORUNLU ve her sorgu `tenant_id = p_tenant_id` ile sınırlı (kural 12); e-posta ve telefon ikisi de boşsa HATA;
--     ikisi de verilirse İKİSİ de eşleşir (AND), yalnız biri verilirse o eşleşir; varsayılan KURU KİP (yalnız eşleşen sayıyı döner,
--     SİLMEZ), silmek için p_silme := true açıkça verilir. Eşleşme: e-posta lower(btrim()), telefon yalnız rakamlar.
--     ⚠Ortak şirket telefonu birden çok kişinin kaydını eşleştirebilir: yönetici önce kuru kipteki sayıyı okur.
--     ⚠Telefon karşılaştırması rakam dizisinin TAM eşitliğidir: "+90 555 …" ile "0555 …" aynı sayılmaz (sınır; kuru kip sayısı 0 ise
--     yönetici öteki biçimle dener).
--  4) pg_cron: 'satis-talep-imha' her gün 03:23 (UTC) `select public.satis_talep_imha()`. GUARD'LI: pg_cron yoksa (CI gölge veritabanı,
--     yerel) migration düşmez, uyarı verir. `create extension` YAZILMAZ (canlıda pg_cron 1.6.4 kurulu, OPS ölçtü 22 Aralık).
--
-- NE YAPMAZ: imha işlevini migration içinde KOŞMAZ (canlı veriyi silmek Recep kapısıdır; ilk koşum cron'dadır). Yedek kopyalardaki
-- silinmiş satırlar için hüküm vermez (yedek saklama süresi ÖLÇÜLMEDİ; aydınlatma metnine süre ALTYAPI ölçümünden sonra girer).
--
-- GERİ ALMA: scripts/db/geri-alma/20261222140000_sts48_satis_talep_imha.geri-al.sql (cron işi ve iki işlev kaldırılır; günlük tablosu
-- doluysa onaysız reddeder; SİLİNEN TALEP SATIRLARI GERİ GELMEZ).
--
-- DOĞRULAMA (merge sonrası, salt okuma):
--   has_function_privilege('anon',          'public.satis_talep_imha(int,int)', 'EXECUTE')                          → false
--   has_function_privilege('authenticated', 'public.satis_talep_imha(int,int)', 'EXECUTE')                          → false
--   has_function_privilege('service_role',  'public.satis_talep_imha(int,int)', 'EXECUTE')                          → true
--   has_function_privilege('anon',          'public.satis_talep_sil_iletisim(uuid,text,text,boolean)', 'EXECUTE')   → false
--   select schedule, command from cron.job where jobname = 'satis-talep-imha';                                      → '23 3 * * *', 'select public.satis_talep_imha()'
--   (ilk koşumdan sonra) select * from public.satis_talep_imha_gunlugu order by kosum_zamani desc limit 5;

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ───────── 1) imha günlüğü (kişisel veri YOK) ─────────
create table if not exists public.satis_talep_imha_gunlugu (
  id             uuid primary key default gen_random_uuid(),
  kosum_id       uuid not null,
  tenant_id      uuid not null references public.tenants (id) on delete cascade,
  kosum_zamani   timestamptz not null default now(),
  silinen        integer not null default 0,
  kalan          integer not null default 0,
  parti_sayisi   integer not null default 0,

  constraint satis_talep_imha_gunlugu_kosum_kiraci_uq unique (kosum_id, tenant_id),
  constraint satis_talep_imha_gunlugu_sayilar_ck check (silinen >= 0 and kalan >= 0 and parti_sayisi >= 0)
);

comment on table public.satis_talep_imha_gunlugu is
  'satis_talep imha koşumlarının kiracı başına özeti (STS-48). KİŞİSEL VERİ İÇERMEZ: yalnız sayılar. Yazım yalnız satis_talep_imha (DEFINER) ve service_role; okuma yalnız kendi kiracısının talep yöneticisi (erp_yetki_alan_k teklif/gor). kalan>0: koşum süresi geçen satırı bitiremedi (ertesi koşuma kalır). Her koşum her kiracıya satır yazar: son kayıt 36 saatten eskiyse imha çalışmıyor demektir.';
comment on column public.satis_talep_imha_gunlugu.kosum_id is 'Bir imha koşumunun kimliği; koşumun tüm partileri aynı satırı toplar.';
comment on column public.satis_talep_imha_gunlugu.silinen is 'Bu koşumda bu kiracıdan silinen satır sayısı.';
comment on column public.satis_talep_imha_gunlugu.kalan is 'Koşum bittiğinde bu kiracıda süresi geçmiş ama silinmemiş satır sayısı (azami parti dolduysa ya da satır kilitliyse > 0).';
comment on column public.satis_talep_imha_gunlugu.parti_sayisi is 'Bu kiracıdan en az bir satır silinen parti sayısı.';

create index if not exists satis_talep_imha_gunlugu_kiraci_zaman_idx on public.satis_talep_imha_gunlugu (tenant_id, kosum_zamani desc);

-- imha, süresi geçen satırı saklama_bitis'e göre arar; dizin yoksa her parti tabloyu baştan okur
create index if not exists satis_talep_saklama_bitis_idx on public.satis_talep (saklama_bitis);

alter table public.satis_talep_imha_gunlugu enable row level security;

revoke all on table public.satis_talep_imha_gunlugu from public, anon, authenticated;
grant select on table public.satis_talep_imha_gunlugu to authenticated;
grant all on table public.satis_talep_imha_gunlugu to service_role;

drop policy if exists satis_talep_imha_gunlugu_yonetici_okur on public.satis_talep_imha_gunlugu;
create policy satis_talep_imha_gunlugu_yonetici_okur on public.satis_talep_imha_gunlugu
  for select to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and (select public.erp_yetki_alan_k('teklif', 'gor'))
  );

drop policy if exists satis_talep_imha_gunlugu_yazma_yasak_ekle on public.satis_talep_imha_gunlugu;
create policy satis_talep_imha_gunlugu_yazma_yasak_ekle on public.satis_talep_imha_gunlugu
  as restrictive for insert to anon, authenticated
  with check (false);

drop policy if exists satis_talep_imha_gunlugu_yazma_yasak_guncelle on public.satis_talep_imha_gunlugu;
create policy satis_talep_imha_gunlugu_yazma_yasak_guncelle on public.satis_talep_imha_gunlugu
  as restrictive for update to anon, authenticated
  using (false) with check (false);

drop policy if exists satis_talep_imha_gunlugu_yazma_yasak_sil on public.satis_talep_imha_gunlugu;
create policy satis_talep_imha_gunlugu_yazma_yasak_sil on public.satis_talep_imha_gunlugu
  as restrictive for delete to anon, authenticated
  using (false);

-- ───────── 2) saklama imhası ─────────
create or replace function public.satis_talep_imha(p_parti integer default 500, p_azami_parti integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_kosum       uuid := gen_random_uuid();
  v_simdi       timestamptz := now();
  v_n           integer;
  v_parti_say   integer := 0;
  v_silinen     integer := 0;
  v_kalan       integer;
begin
  if p_parti is null or p_parti not between 1 and 1000 then
    raise exception 'satis_talep_imha: p_parti 1..1000 olmali (verilen: %)', p_parti using errcode = '22023';
  end if;
  if p_azami_parti is null or p_azami_parti not between 1 and 50 then
    raise exception 'satis_talep_imha: p_azami_parti 1..50 olmali (verilen: %)', p_azami_parti using errcode = '22023';
  end if;

  while v_parti_say < p_azami_parti loop
    with silinenler as (
      delete from public.satis_talep t
       where t.id in (
         select s.id
           from public.satis_talep s
          where s.saklama_bitis < v_simdi
          order by s.saklama_bitis, s.id
          limit p_parti
          for update skip locked
       )
      returning t.tenant_id
    ), ozet as (
      select x.tenant_id, count(*)::integer as n from silinenler x group by x.tenant_id
    ), yaz as (
      insert into public.satis_talep_imha_gunlugu as g (kosum_id, tenant_id, silinen, kalan, parti_sayisi)
      select v_kosum, o.tenant_id, o.n, 0, 1 from ozet o
      on conflict (kosum_id, tenant_id) do update
        set silinen = g.silinen + excluded.silinen,
            parti_sayisi = g.parti_sayisi + 1
      returning 1
    )
    select coalesce(sum(o.n), 0)::integer into v_n from ozet o;

    exit when v_n = 0;
    v_parti_say := v_parti_say + 1;
    v_silinen := v_silinen + v_n;
    -- parti dolmadıysa eşleşen kilitsiz satır kalmadı: bir tur daha boşuna taranmaz
    exit when v_n < p_parti;
  end loop;

  -- her kiracıya koşum özeti (silinecek şey olmasa da: "çalıştı" sinyali) ve süresi geçmiş kalan
  insert into public.satis_talep_imha_gunlugu as g (kosum_id, tenant_id, silinen, kalan, parti_sayisi)
  select v_kosum, k.id, 0, coalesce(a.n, 0), 0
    from public.tenants k
    left join (
      select s.tenant_id, count(*)::integer as n
        from public.satis_talep s
       where s.saklama_bitis < v_simdi
       group by s.tenant_id
    ) a on a.tenant_id = k.id
  on conflict (kosum_id, tenant_id) do update
    set kalan = excluded.kalan;

  select coalesce(sum(g.kalan), 0)::integer into v_kalan
    from public.satis_talep_imha_gunlugu g
   where g.kosum_id = v_kosum;

  return jsonb_build_object('silinen', v_silinen, 'kalan', v_kalan, 'parti_sayisi', v_parti_say);
end
$f$;
comment on function public.satis_talep_imha(integer, integer) is
  'Süresi geçen (saklama_bitis < now()) satis_talep satırlarını parti parti siler; koşum başına p_parti × p_azami_parti satıra kadar. Kiracı başına özeti satis_talep_imha_gunlugu''na yazar. Kişisel veri okunmaz/yazılmaz. Yalnız service_role (ve pg_cron). Döner: {silinen, kalan, parti_sayisi}. STS-48.';
revoke all on function public.satis_talep_imha(integer, integer) from public, anon, authenticated;
grant execute on function public.satis_talep_imha(integer, integer) to service_role;

-- ───────── 3) iletişim bilgisiyle silme (yönetici; kuru kip varsayılan) ─────────
create or replace function public.satis_talep_sil_iletisim(
  p_tenant_id uuid,
  p_eposta text default null,
  p_telefon text default null,
  p_silme boolean default false
)
returns integer
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_eposta  text := nullif(lower(btrim(coalesce(p_eposta, ''))), '');
  v_tel     text := nullif(regexp_replace(coalesce(p_telefon, ''), '[^0-9]', '', 'g'), '');
  v_n       integer;
begin
  if p_tenant_id is null then
    raise exception 'satis_talep_sil_iletisim: p_tenant_id zorunlu' using errcode = '22023';
  end if;
  if v_eposta is null and btrim(coalesce(p_telefon, '')) = '' then
    raise exception 'satis_talep_sil_iletisim: e-posta ya da telefon verilmeli' using errcode = '22023';
  end if;
  -- verilen telefonda rakam yoksa sessizce yok sayılmaz: yalnız e-postaya düşüp eşleşmeyi GENİŞLETİRDİ (AND kuralı bozulurdu)
  if v_tel is null and btrim(coalesce(p_telefon, '')) <> '' then
    raise exception 'satis_talep_sil_iletisim: telefon rakam icermiyor' using errcode = '22023';
  end if;

  if coalesce(p_silme, false) then
    with silinenler as (
      delete from public.satis_talep t
       where t.tenant_id = p_tenant_id
         and (v_eposta is null or lower(btrim(t.eposta)) = v_eposta)
         and (v_tel is null or regexp_replace(coalesce(t.telefon, ''), '[^0-9]', '', 'g') = v_tel)
      returning 1
    )
    select count(*)::integer into v_n from silinenler;
  else
    select count(*)::integer into v_n
      from public.satis_talep t
     where t.tenant_id = p_tenant_id
       and (v_eposta is null or lower(btrim(t.eposta)) = v_eposta)
       and (v_tel is null or regexp_replace(coalesce(t.telefon, ''), '[^0-9]', '', 'g') = v_tel);
  end if;

  return v_n;
end
$f$;
comment on function public.satis_talep_sil_iletisim(uuid, text, text, boolean) is
  'Yönetici silmesi: verilen KİRACIDA e-posta ve/veya telefonla eşleşen satis_talep satırlarını siler. Varsayılan KURU KİP (yalnız sayar, silmez); p_silme := true siler. İkisi verilirse ikisi de eşleşir (AND); ikisi de boşsa hata. Eşleşme: e-posta lower(btrim), telefon yalnız rakamlar. Yalnız service_role. Kişisel veri loglanmaz. STS-48.';
revoke all on function public.satis_talep_sil_iletisim(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.satis_talep_sil_iletisim(uuid, text, text, boolean) to service_role;

-- ───────── 4) pg_cron: günlük imha (GUARD'LI) ─────────
do $cron$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    if to_regprocedure('cron.unschedule(text)') is not null then
      perform cron.unschedule('satis-talep-imha')
        where exists (select 1 from cron.job where jobname = 'satis-talep-imha');
    end if;
    perform cron.schedule('satis-talep-imha', '23 3 * * *', 'select public.satis_talep_imha()');
  else
    raise warning '[STS-48] pg_cron YOK — satis_talep imhası otomatik çalışmayacak. Elle: select public.satis_talep_imha();';
  end if;
end;
$cron$;

-- ───────── 5) kendini sınama: yetkiler (mutasyon YOK) ─────────
do $guard$
begin
  if has_function_privilege('anon', 'public.satis_talep_imha(integer,integer)', 'execute')
     or has_function_privilege('authenticated', 'public.satis_talep_imha(integer,integer)', 'execute')
     or has_function_privilege('anon', 'public.satis_talep_sil_iletisim(uuid,text,text,boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.satis_talep_sil_iletisim(uuid,text,text,boolean)', 'execute') then
    raise exception 'DURDU: STS-48 işlevleri anon/authenticated tarafından çalıştırılabiliyor';
  end if;
  if not has_function_privilege('service_role', 'public.satis_talep_imha(integer,integer)', 'execute')
     or not has_function_privilege('service_role', 'public.satis_talep_sil_iletisim(uuid,text,text,boolean)', 'execute') then
    raise exception 'DURDU: service_role STS-48 işlevlerini çalıştıramıyor';
  end if;
end
$guard$;

commit;
