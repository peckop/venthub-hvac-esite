-- squawk-ignore-file require-concurrent-index-creation
-- STS-48 — SİTEDEN GELEN TALEP: SAKLAMA İMHASI (günlük pg_cron), İLETİŞİM BİLGİSİYLE SİLME (yönetici), İMHA VE SİLME GÜNLÜKLERİ
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (plan docs/plans/sts48-satis-talep-kvkk-kapanis-2026-12-22.md; OPS düzeltmeleri 22 Aralık 2026)
-- ═════════════════════════════════════════════════════════════════════════════
-- public.satis_talep kişisel veri tutar (ad, e-posta, telefon, firma, serbest metin; STS-46 PR-A, #3240). Tablo `saklama_bitis` yazar
-- ama onu uygulayan iş YOKTU: gönderim açılırsa veri süresiz kalırdı. Bu migration imhayı, misafir silme yolunu ve izlerini kurar.
-- İmha SİL'dir (anonimleştirme değil: veri azaltma ilkesi; kayıt tekliften türetilmiyor, bağ kolonu yok). Bu bir SİL ÖNERİSİDİR:
-- Recep onayı bekliyor. BİRLEŞTİRME CRON'U AÇAR: iş birleşmeyle kurulur, ilk koşum birleşmeden sonraki ilk 03:23 UTC'dir ve süresi geçmiş
-- satırlar GERİ ALINAMAZ silinir (yedek kopyalar hariç, aşağıya bkz.).
-- Saklama süresi (24 ay) bu işin konusu DEĞİLDİR: Edge `firma_ayar(teklif).talep_saklama_ay`dan `saklama_bitis`i hesaplar; imha yalnız
-- `saklama_bitis`e bakar.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR
-- ═════════════════════════════════════════════════════════════════════════════
-- Mevcut hiçbir tablo, fonksiyon ya da cron DEĞİŞMEZ; TEK dokunuş: public.satis_talep üzerine `satis_talep_saklama_bitis_idx` dizini
-- (imha süresi geçeni saklama_bitis'e göre arar). Tablo canlıda 0 satır (OPS ölçümü 22 Aralık): dizin kilidi ihmal edilebilir; satır
-- çoksa bu dosya dizin için uygun değildir (squawk-ignore bu varsayıma dayanır).
--  1) public.satis_talep_imha_gunlugu: imha koşumlarının KİRACI BAŞINA özeti (silinen, kalan, parti sayısı). KİŞİSEL VERİ YOK.
--     Kiracılıdır: her kiracı yalnız kendi özetini görür (erp_kiracim + erp_yetki_alan_k('teklif','gor')).
--     Yazım yalnız imha işlevi (DEFINER): service_role yalnız SELECT alır, anon/authenticated INSERT/UPDATE/DELETE RESTRICTIVE false.
--     ⚠BÜYÜME: her koşum her kiracıya bir satır yazar → kiracı başına yılda 365 satır. SAKLAMA/TEMİZLİK YOK (satır sayıdan ibaret,
--     kişisel veri değil; büyüklük ihmal edilebilir). Kiracı sayısı artarsa yeniden değerlendirilir.
--  2) public.satis_talep_silme_gunlugu: yönetici silmelerinin izi (kiracı, zaman, silinen sayı, eşleşme türü eposta|telefon|ikisi,
--     başvuru kimliği, yapan kimliği). Serbest metin ve kişisel veri YOK (silinen KİŞİ bilinmez; yalnız "ne kadar, hangi tür, hangi
--     başvuru, kim yaptı"). Aynı koruma kalıbı. Silinen satır yoksa (silinen = 0) iz yazılmaz.
--  3) public.satis_talep_imha(p_parti, p_azami_parti, p_butce_sn): süresi geçen satırları parti parti siler. Süresi geçen satır kalmayana,
--     p_azami_parti dolana YA DA zaman bütçesi (p_butce_sn, varsayılan 20 sn; clock_timestamp) dolana kadar döner (varsayılan 500 satır
--     × en çok 40 parti = koşum başına 20.000 satır). KAPASİTE GEREKÇESİ:
--     yazım tavanı kiracı başına tür başına saatte 200, iki tür → kiracı başına 400/saat = günde en çok 9.600 yeni satır; 20.000'lik koşum
--     bunu karşılar, fazlası ertesi koşuma kalır ve günlükte "kalan>0" görünür.
--     Parti sınırı KESİN: `id = any(array(select ... limit p_parti for update skip locked))` (planlayıcı alt sorguyu yarı-birleşime
--     çevirip LIMIT'i aşamaz). `skip locked`: eşzamanlı iki koşum aynı satırı iki kez silmeye çalışmaz.
--     ⚠TEK İŞLEM: bütün koşum tek işlemdir, partiler arası COMMIT YOK; statement_timeout dolarsa koşumun HEPSİ geri alınır (hiçbir şey
--     silinmez, günlük de yazılmaz) ve ertesi koşum yeniden dener. Bunu önlemek için ZAMAN BÜTÇESİ vardır: her partiden sonra
--     clock_timestamp() bütçeyi aştıysa döngüden ÇIKILIR, o ana kadarki ilerleme normal biçimde commit olur, günlük satırı yazılır ve
--     kalan>0 döner (ertesi koşum sürdürür). Bütçe (20 sn) çağıran oturumun statement_timeout'undan KISA olmalıdır; cron oturumunun
--     statement_timeout'u merge sonrası ÖLÇÜLÜR (ölçülmedi). Bir parti bütçeyi tek başına aşabilir: bütçe, partiyi bölmez. Her koşum her kiracıya bir özet satırı yazar (silinecek şey olmasa
--     da): "hiç koşmadı" tespiti (son kayıt 36 saatten eski) bu sinyale dayanır. Kişisel veri OKUNMAZ, YAZILMAZ, LOGLANMAZ.
--  4) public.satis_talep_sil_iletisim(p_tenant_id, p_eposta, p_telefon, p_silme, p_beklenen, p_basvuru_id, p_yapan) returns jsonb: ziyaretçi KVKK başvurusu
--     (data_subject_requests yolu) ile iletişim kurduğunda YÖNETİCİNİN (service_role) kaydı silmesi. Kimliksiz ziyaretçiye otomatik silme
--     BU işte yok (ayrı karar). Güvenceler:
--       · kiracı ZORUNLU ve her sorgu `tenant_id = p_tenant_id` ile sınırlı (kural 12);
--       · e-posta ya da telefon verilmeli; VERİLEN ama boş/rakamsız olan 22023 (sessizce yok sayılıp eşleşmeyi genişletmez);
--         ikisi de verilirse İKİSİ de eşleşir (AND), yalnız biri verilirse o;
--       · e-posta lower(btrim); telefon `telefonOzu` kuralı (supabase/functions/satis-talep-guest/dogrulama.ts): yalnız rakamlar, ≥10
--         rakamsa SON 10 hane → "0532 …" ile "+90 532 …" AYNI sayılır; kayıttaki boş öz hiçbir şeyle eşleşmez;
--       · varsayılan KURU KİP: SİLMEZ; {kip:'kuru', eslesen, yalniz_eposta, yalniz_telefon, silinen:0} döner (yalnız_* AND dışında kalan
--         satırlar: yönetici ortak telefon/e-posta yüzünden yanlış kişiyi silmeden önce görür);
--       · silmek için p_silme := true VE p_beklenen := kuru kipin eşleşen sayısı (zorunlu; farklıysa 22023, HİÇBİR ŞEY silinmez):
--         kuru kipin sayısı onaydır; silme sırasında sayı değişirse (eşzamanlı yazım) yine geri alınır;
--       · silme kipi, EN AZ BİR satır silindiyse, aynı işlemde satis_talep_silme_gunlugu'na bir satır yazar: kiracı, silinen sayı, tür,
--         p_basvuru_id (data_subject_requests kimliği) ve p_yapan (yöneticinin kullanıcı kimliği; service_role'da auth.uid() NULL
--         olduğundan PARAMETREDİR). İkisi de kişisel veri değildir, isteğe bağlıdır (null olabilir). Yönetici ucu ayrıca
--         admin_audit_log'a yazar (STS-47); işlev içinde yazılmaz.
--     AÇIK SINIRLAR (yönetici bunları bilerek kullanır):
--       · p_beklenen YALNIZ SAYIYI onaylar, aramayı BAĞLAMAZ: farklı bir ölçütle aynı sayıyı veren bir aramaya da onay verir; yalnız
--         kuru kip ile silme arasındaki eşzamanlı değişikliği yakalar. Kuru kipin çıktısı (eslesen, yalniz_*) aynı ölçütle okunmalıdır.
--       · tek ölçütlü (yalnız e-posta ya da yalnız telefon) kuru kipte yalniz_eposta ve yalniz_telefon DAİMA 0'dır (karşılaştıracak
--         ikinci ölçüt yok); AND dışı satırlar yalnız iki ölçüt verilince görünür.
--       · telefon özü son 10 haneyle sınırlıdır: yabancı bir numara, son 10 hanesi aynıysa çakışabilir. Yönetici, ortak telefon ve
--         çakışmalarda kayıtları ayırt eder (kuru kip sayısı beklenenden büyükse silmez).
--       · yalnız RPC/parametreli çağrı kullanılır: SQL düzenleyicide e-posta/telefon düz metin yazılırsa sunucu günlüğüne STATEMENT
--         olarak GİRER (kişisel veri sızar).
--  5) pg_cron: 'satis-talep-imha' her gün 03:23 (UTC) `select public.satis_talep_imha()`. `create extension` YAZILMAZ (canlıda pg_cron
--     1.6.4 kurulu, OPS ölçtü). GUARD: cron.schedule varsa iş kurulur ve cron.job'da OLUŞTUĞU doğrulanır (oluşmadıysa migration DÜŞER:
--     sessizce çalışmayan imha olmaz); işlev yok ama pg_cron uzantısı kuruluysa DÜŞER; uzantı da yoksa (CI gölge veritabanı, yerel) uyarı verir.
--
-- NE YAPMAZ: imha işlevini migration içinde KOŞMAZ (ilk koşum cron'dadır). Yedek kopyalardaki silinmiş satırlar için hüküm vermez
-- (yedek saklama süresi ÖLÇÜLMEDİ; aydınlatma metnine süre ALTYAPI ölçümünden sonra girer).
--
-- GERİ ALMA: scripts/db/geri-alma/20261222140000_sts48_satis_talep_imha.geri-al.sql (cron işi ve iki işlev kaldırılır; günlük tabloları
-- doluysa onaysız reddeder; SİLİNEN TALEP SATIRLARI GERİ GELMEZ).
--
-- DOĞRULAMA (merge sonrası, salt okuma):
--   has_function_privilege('anon' ve 'authenticated', 'public.satis_talep_imha(int,int,numeric)', 'EXECUTE')                    → false
--   has_function_privilege('service_role', 'public.satis_talep_imha(int,int,numeric)', 'EXECUTE')                              → true
--   has_function_privilege('anon' ve 'authenticated', 'public.satis_talep_sil_iletisim(uuid,text,text,boolean,int,uuid,uuid)', 'EXECUTE') → false
--   select jobname, schedule, command from cron.job where jobname = 'satis-talep-imha';        → '23 3 * * *', 'select public.satis_talep_imha()'
--   (ilk koşumdan sonra) select * from public.satis_talep_imha_gunlugu order by kosum_zamani desc limit 5;

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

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
  'satis_talep imha koşumlarının kiracı başına özeti (STS-48). KİŞİSEL VERİ İÇERMEZ: yalnız sayılar. Yazım yalnız satis_talep_imha (DEFINER); service_role yalnız okur; okuma kendi kiracısının talep yöneticisi (erp_yetki_alan_k teklif/gor). kalan>0: koşum süresi geçen satırı bitiremedi (ertesi koşuma kalır). Her koşum her kiracıya satır yazar: son kayıt 36 saatten eskiyse imha çalışmıyor demektir. Saklama/temizlik yok (kiracı başına yılda 365 satır).';
comment on column public.satis_talep_imha_gunlugu.kosum_id is 'Bir imha koşumunun kimliği; koşumun tüm partileri aynı satırı toplar.';
comment on column public.satis_talep_imha_gunlugu.silinen is 'Bu koşumda bu kiracıdan silinen satır sayısı.';
comment on column public.satis_talep_imha_gunlugu.kalan is 'Koşum bittiğinde bu kiracıda süresi geçmiş ama silinmemiş satır sayısı (azami parti dolduysa ya da satır kilitliyse > 0).';
comment on column public.satis_talep_imha_gunlugu.parti_sayisi is 'Bu kiracıdan en az bir satır silinen parti sayısı.';

create index if not exists satis_talep_imha_gunlugu_kiraci_zaman_idx on public.satis_talep_imha_gunlugu (tenant_id, kosum_zamani desc);

-- imha, süresi geçen satırı saklama_bitis'e göre arar; dizin yoksa her parti tabloyu baştan okur
create index if not exists satis_talep_saklama_bitis_idx on public.satis_talep (saklama_bitis);

alter table public.satis_talep_imha_gunlugu enable row level security;

revoke all on table public.satis_talep_imha_gunlugu from public, anon, authenticated, service_role;
grant select on table public.satis_talep_imha_gunlugu to authenticated;
grant select on table public.satis_talep_imha_gunlugu to service_role;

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

-- ───────── 2) silme günlüğü (kişisel veri YOK, serbest metin YOK) ─────────
create table if not exists public.satis_talep_silme_gunlugu (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants (id) on delete cascade,
  zaman          timestamptz not null default now(),
  silinen        integer not null default 0,
  eslesme_turu   text not null,
  basvuru_id     uuid,
  yapan          uuid,

  constraint satis_talep_silme_gunlugu_sayi_ck check (silinen >= 0),
  constraint satis_talep_silme_gunlugu_tur_ck check (eslesme_turu in ('eposta', 'telefon', 'ikisi'))
);

comment on table public.satis_talep_silme_gunlugu is
  'satis_talep yönetici silmelerinin izi (STS-48): kiracı, zaman, silinen sayı, eşleşme türü, başvuru kimliği (data_subject_requests), yapan (yönetici kullanıcı kimliği). KİŞİSEL VERİ ve serbest metin İÇERMEZ (silinen kişi tutulmaz). Yalnız en az bir satır silindiğinde yazılır. Yazım yalnız satis_talep_sil_iletisim (DEFINER, silme kipi); service_role yalnız okur; okuma kendi kiracısının talep yöneticisi.';
comment on column public.satis_talep_silme_gunlugu.basvuru_id is 'KVKK başvurusunun kimliği (data_subject_requests.id); yabancı anahtar DEĞİL (başvuru silinse iz kalır). Null olabilir.';
comment on column public.satis_talep_silme_gunlugu.yapan is 'Silmeyi yapan yöneticinin kullanıcı kimliği; service_role çağrısında auth.uid() NULL olduğundan çağıran parametre olarak verir. Null olabilir.';

create index if not exists satis_talep_silme_gunlugu_kiraci_zaman_idx on public.satis_talep_silme_gunlugu (tenant_id, zaman desc);

alter table public.satis_talep_silme_gunlugu enable row level security;

revoke all on table public.satis_talep_silme_gunlugu from public, anon, authenticated, service_role;
grant select on table public.satis_talep_silme_gunlugu to authenticated;
grant select on table public.satis_talep_silme_gunlugu to service_role;

drop policy if exists satis_talep_silme_gunlugu_yonetici_okur on public.satis_talep_silme_gunlugu;
create policy satis_talep_silme_gunlugu_yonetici_okur on public.satis_talep_silme_gunlugu
  for select to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and (select public.erp_yetki_alan_k('teklif', 'gor'))
  );

drop policy if exists satis_talep_silme_gunlugu_yazma_yasak_ekle on public.satis_talep_silme_gunlugu;
create policy satis_talep_silme_gunlugu_yazma_yasak_ekle on public.satis_talep_silme_gunlugu
  as restrictive for insert to anon, authenticated
  with check (false);

drop policy if exists satis_talep_silme_gunlugu_yazma_yasak_guncelle on public.satis_talep_silme_gunlugu;
create policy satis_talep_silme_gunlugu_yazma_yasak_guncelle on public.satis_talep_silme_gunlugu
  as restrictive for update to anon, authenticated
  using (false) with check (false);

drop policy if exists satis_talep_silme_gunlugu_yazma_yasak_sil on public.satis_talep_silme_gunlugu;
create policy satis_talep_silme_gunlugu_yazma_yasak_sil on public.satis_talep_silme_gunlugu
  as restrictive for delete to anon, authenticated
  using (false);

-- ───────── 3) saklama imhası ─────────
create or replace function public.satis_talep_imha(p_parti integer default 500, p_azami_parti integer default 40, p_butce_sn numeric default 20)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_kosum       uuid := gen_random_uuid();
  v_simdi       timestamptz := now();
  v_basla       timestamptz := clock_timestamp();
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
  if p_butce_sn is null or p_butce_sn not between 0.001 and 600 then
    raise exception 'satis_talep_imha: p_butce_sn 0.001..600 olmali (verilen: %)', p_butce_sn using errcode = '22023';
  end if;

  while v_parti_say < p_azami_parti loop
    with silinenler as (
      delete from public.satis_talep t
       where t.id = any(array(
         select s.id
           from public.satis_talep s
          where s.saklama_bitis < v_simdi
          order by s.saklama_bitis, s.id
          limit p_parti
          for update skip locked
       ))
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
    -- zaman bütçesi: çıkış NORMAL dönüştür (hata değil); ilerleme commit olur, günlük yazılır, kalan>0 ertesi koşuma kalır
    exit when clock_timestamp() - v_basla > make_interval(secs => p_butce_sn::double precision);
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
comment on function public.satis_talep_imha(integer, integer, numeric) is
  'Süresi geçen (saklama_bitis < now()) satis_talep satırlarını parti parti siler; koşum başına p_parti × p_azami_parti (500 × 40) satıra kadar ve p_butce_sn (20 sn) zaman bütçesiyle, TEK işlemde (bütçe dolunca normal çıkar, ilerleme commit olur, kalan>0). Kiracı başına özeti satis_talep_imha_gunlugu''na yazar. Kişisel veri okunmaz/yazılmaz. Yalnız service_role (ve pg_cron). Döner: {silinen, kalan, parti_sayisi}. STS-48.';
revoke all on function public.satis_talep_imha(integer, integer, numeric) from public, anon, authenticated;
grant execute on function public.satis_talep_imha(integer, integer, numeric) to service_role;

-- ───────── 4) iletişim bilgisiyle silme (yönetici; kuru kip varsayılan, silme sayı onayı ister) ─────────
create or replace function public.satis_talep_sil_iletisim(
  p_tenant_id uuid,
  p_eposta text default null,
  p_telefon text default null,
  p_silme boolean default false,
  p_beklenen integer default null,
  p_basvuru_id uuid default null,
  p_yapan uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_eposta    text := nullif(lower(btrim(coalesce(p_eposta, ''))), '');
  v_tel_ham   text := regexp_replace(coalesce(p_telefon, ''), '[^0-9]', '', 'g');
  v_tel       text := case when length(v_tel_ham) >= 10 then right(v_tel_ham, 10) else nullif(v_tel_ham, '') end;
  v_silme     boolean := coalesce(p_silme, false);
  v_ids       uuid[];
  v_eslesen   integer;
  v_yalniz_e  integer;
  v_yalniz_t  integer;
  v_silinen   integer := 0;
  v_tur       text;
begin
  if p_tenant_id is null then
    raise exception 'satis_talep_sil_iletisim: p_tenant_id zorunlu' using errcode = '22023';
  end if;
  -- yazım hatalı kiracı sessizce 0 eşleşme dönmez (yönetici "kayıt yok" sanıp silmeyi atlardı) ve silme izi yabancı anahtarı çiğnemez
  if not exists (select 1 from public.tenants k where k.id = p_tenant_id) then
    raise exception 'satis_talep_sil_iletisim: bilinmeyen kiraci' using errcode = '22023';
  end if;
  if p_eposta is null and p_telefon is null then
    raise exception 'satis_talep_sil_iletisim: e-posta ya da telefon verilmeli' using errcode = '22023';
  end if;
  -- VERİLEN ama boş/rakamsız değer sessizce yok sayılmaz: eşleşmeyi GENİŞLETİR ve AND kuralını bozardı
  if p_eposta is not null and v_eposta is null then
    raise exception 'satis_talep_sil_iletisim: e-posta bos' using errcode = '22023';
  end if;
  if p_telefon is not null and v_tel is null then
    raise exception 'satis_talep_sil_iletisim: telefon rakam icermiyor' using errcode = '22023';
  end if;

  v_tur := case when v_eposta is not null and v_tel is not null then 'ikisi' when v_eposta is not null then 'eposta' else 'telefon' end;

  -- eşleşme TEK sorguda: telefon özü (telefonOzu: yalnız rakamlar, ≥10 rakamsa son 10 hane) iki tarafta aynı ifadeyle
  select coalesce(array_agg(x.id) filter (where x.m), '{}'::uuid[]),
         (count(*) filter (where x.m))::integer,
         (count(*) filter (where v_eposta is not null and v_tel is not null and x.e_ok and not x.t_ok))::integer,
         (count(*) filter (where v_eposta is not null and v_tel is not null and x.t_ok and not x.e_ok))::integer
    into v_ids, v_eslesen, v_yalniz_e, v_yalniz_t
    from (
      select s.id, s.e_ok, s.t_ok, ((v_eposta is null or s.e_ok) and (v_tel is null or s.t_ok)) as m
        from (
          select t.id,
                 coalesce(lower(btrim(t.eposta)) = v_eposta, false) as e_ok,
                 coalesce(case when length(r.d) >= 10 then right(r.d, 10) else r.d end = v_tel, false) as t_ok
            from public.satis_talep t
           cross join lateral (select regexp_replace(coalesce(t.telefon, ''), '[^0-9]', '', 'g') as d) r
           where t.tenant_id = p_tenant_id
        ) s
    ) x;

  if v_silme then
    if p_beklenen is null then
      raise exception 'satis_talep_sil_iletisim: silme icin p_beklenen (kuru kipin eslesen sayisi) zorunlu' using errcode = '22023';
    end if;
    if p_beklenen <> v_eslesen then
      raise exception 'satis_talep_sil_iletisim: beklenen % ama eslesen % (hicbir sey silinmedi)', p_beklenen, v_eslesen using errcode = '22023';
    end if;

    with silinenler as (
      delete from public.satis_talep t
       where t.tenant_id = p_tenant_id
         and t.id = any(v_ids)
      returning 1
    )
    select count(*)::integer into v_silinen from silinenler;

    -- eşzamanlı değişiklik: onaylanan sayıdan farklı silindiyse HİÇBİR ŞEY kalmaz (işlem geri alınır)
    if v_silinen <> v_eslesen then
      raise exception 'satis_talep_sil_iletisim: silinen % eslesenden % farkli (eszamanli degisiklik; islem geri alindi)', v_silinen, v_eslesen using errcode = '40001';
    end if;

    -- iz yalnız gerçekten silinen bir şey varsa (silinen = 0: iz yok; sayı onayı 0 olan "boş" silme olay değildir)
    if v_silinen > 0 then
      insert into public.satis_talep_silme_gunlugu (tenant_id, silinen, eslesme_turu, basvuru_id, yapan)
      values (p_tenant_id, v_silinen, v_tur, p_basvuru_id, p_yapan);
    end if;
  end if;

  return jsonb_build_object(
    'kip', case when v_silme then 'silindi' else 'kuru' end,
    'eslesen', v_eslesen,
    'yalniz_eposta', v_yalniz_e,
    'yalniz_telefon', v_yalniz_t,
    'silinen', v_silinen
  );
end
$f$;
comment on function public.satis_talep_sil_iletisim(uuid, text, text, boolean, integer, uuid, uuid) is
  'Yönetici silmesi: verilen KİRACIDA e-posta ve/veya telefonla eşleşen satis_talep satırları. Varsayılan KURU KİP: {kip:kuru, eslesen, yalniz_eposta, yalniz_telefon, silinen:0}, silmez. Silmek için p_silme := true VE p_beklenen := kuru kipin eslesen sayısı (zorunlu; farklıysa 22023, hiçbir şey silinmez; p_beklenen yalnız sayıyı onaylar, aramayı bağlamaz); en az bir satır silinirse satis_talep_silme_gunlugu''na iz yazar (p_basvuru_id = data_subject_requests kimliği, p_yapan = yönetici kullanıcı kimliği; ikisi isteğe bağlı, kişisel veri değil). İkisi verilirse ikisi de eşleşir (AND). E-posta lower(btrim); telefon telefonOzu (rakamlar, ≥10 ise son 10 hane). Yalnız RPC/parametreli çağrı (düz metin SQL sunucu günlüğüne girer). Yalnız service_role. Kişisel veri loglanmaz. STS-48.';
revoke all on function public.satis_talep_sil_iletisim(uuid, text, text, boolean, integer, uuid, uuid) from public, anon, authenticated;
grant execute on function public.satis_talep_sil_iletisim(uuid, text, text, boolean, integer, uuid, uuid) to service_role;

-- ───────── 5) pg_cron: günlük imha (GUARD'LI; kurulu uzantıda iş oluşmazsa DÜŞER) ─────────
do $cron$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    if to_regprocedure('cron.unschedule(text)') is not null then
      perform cron.unschedule('satis-talep-imha')
        where exists (select 1 from cron.job where jobname = 'satis-talep-imha');
    end if;
    perform cron.schedule('satis-talep-imha', '23 3 * * *', 'select public.satis_talep_imha()');
    if not exists (select 1 from cron.job where jobname = 'satis-talep-imha') then
      raise exception 'DURDU: [STS-48] cron.job kaydi olusmadi (satis-talep-imha); imha calismayacak';
    end if;
  elsif exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise exception 'DURDU: [STS-48] pg_cron kurulu ama cron.schedule bulunamadi; imha calismayacak';
  else
    raise warning '[STS-48] pg_cron YOK — satis_talep imhası otomatik çalışmayacak. Elle: select public.satis_talep_imha();';
  end if;
end;
$cron$;

-- ───────── 6) kendini sınama: yetkiler (mutasyon YOK) ─────────
do $guard$
begin
  if has_function_privilege('anon', 'public.satis_talep_imha(integer,integer,numeric)', 'execute')
     or has_function_privilege('authenticated', 'public.satis_talep_imha(integer,integer,numeric)', 'execute')
     or has_function_privilege('anon', 'public.satis_talep_sil_iletisim(uuid,text,text,boolean,integer,uuid,uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.satis_talep_sil_iletisim(uuid,text,text,boolean,integer,uuid,uuid)', 'execute') then
    raise exception 'DURDU: STS-48 işlevleri anon/authenticated tarafından çalıştırılabiliyor';
  end if;
  if not has_function_privilege('service_role', 'public.satis_talep_imha(integer,integer,numeric)', 'execute')
     or not has_function_privilege('service_role', 'public.satis_talep_sil_iletisim(uuid,text,text,boolean,integer,uuid,uuid)', 'execute') then
    raise exception 'DURDU: service_role STS-48 işlevlerini çalıştıramıyor';
  end if;
  if has_table_privilege('service_role', 'public.satis_talep_imha_gunlugu', 'insert')
     or has_table_privilege('service_role', 'public.satis_talep_silme_gunlugu', 'insert')
     or has_table_privilege('authenticated', 'public.satis_talep_imha_gunlugu', 'insert')
     or has_table_privilege('anon', 'public.satis_talep_silme_gunlugu', 'select') then
    raise exception 'DURDU: STS-48 günlük tablolarına istemci ya da service_role yazabiliyor';
  end if;
end
$guard$;

commit;
