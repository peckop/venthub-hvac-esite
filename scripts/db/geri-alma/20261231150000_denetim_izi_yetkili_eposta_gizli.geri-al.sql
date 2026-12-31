-- ALT-496 geri alma — 20261231150000_denetim_izi_yetkili_eposta_gizli.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: iki denetim tetiği eski hâline döner: cari_yetkili denetim_izi_yaz() (açık kip), cari denetim_izi_maskeli_yaz('maske:vergi_no=son4').
-- Denetim fonksiyonlarının gövdesi bu migration'da değişmediği için bu dosya da onlara dokunmaz.
--
-- ⚠ GÜVENLİK GERİLEMESİDİR: geri aldıktan sonra yetkili kişinin ad, ünvan, telefon, e-posta değerleri ve cari.fatura_eposta denetim izine yeniden AÇIK
-- yazılır. Bu yüzden açık onay ister. Onay, dosyayı koşturan OTURUMDA, dosyadan ÖNCE, OTURUM düzeyinde verilir (üçüncü bağımsız değişken false):
--   select set_config('alt496.geri_alma_onayi', 'evet', false);   -- sonra bu dosya aynı oturumda koşturulur
-- Onay yoksa ön-guard işlemi düşürür. Tetikler bu dosyanın bildiği "yeni" tanımda değilse işlem düşer: bilinmeyen bir tanımı ezmeyiz.
-- Bu dosya ALT-311 geri alma dosyasından ÖNCE koşulur (o dosyanın ön-guard'ı da bu işin gizli kipli tetiği kaldıysa durur).
-- ledger satırı (public._migration_ledger) elle yönetilir: bu dosya dokunmaz.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $geri_on$
declare
  v_yaz oid := to_regprocedure('public.denetim_izi_yaz()');
  v_mask oid := to_regprocedure('public.denetim_izi_maskeli_yaz()');
  v_t record;
begin
  if coalesce(current_setting('alt496.geri_alma_onayi', true), '') <> 'evet' then
    raise exception 'ALT-496 geri alma: guvenlik gerilemesi onayi yok (kisisel iletisim degerleri denetim izine yeniden acik yazilir); select set_config(''alt496.geri_alma_onayi'', ''evet'', false)'
      using errcode = 'P0001';
  end if;
  select t.tgfoid, string_to_array(regexp_replace(encode(t.tgargs, 'escape'), '\\000$', ''), '\000') as args into v_t
    from pg_trigger t where t.tgrelid = 'public.cari_yetkili'::regclass and t.tgname = 'denetim_izi_cari_yetkili' and not t.tgisinternal;
  if v_t.tgfoid is distinct from v_mask
     or v_t.args is distinct from array['acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:birincil', 'acik:created_at', 'acik:updated_at'] then
    raise exception 'ALT-496 geri alma: cari_yetkili tetigi ALT-496 tanimi degil; once 20261231150000_denetim_izi_yetkili_eposta_gizli.sql uygulanmali' using errcode = 'P0001';
  end if;
  select t.tgfoid, string_to_array(regexp_replace(encode(t.tgargs, 'escape'), '\\000$', ''), '\000') as args into v_t
    from pg_trigger t where t.tgrelid = 'public.cari'::regclass and t.tgname = 'denetim_izi_cari' and not t.tgisinternal;
  if v_t.tgfoid is distinct from v_mask or v_t.args is distinct from array['maske:vergi_no=son4', 'maske:fatura_eposta=son4'] then
    raise exception 'ALT-496 geri alma: cari tetigi ALT-496 tanimi degil' using errcode = 'P0001';
  end if;
  if v_yaz is null then
    raise exception 'ALT-496 geri alma: denetim_izi_yaz yok' using errcode = 'P0001';
  end if;
end
$geri_on$;

drop trigger if exists denetim_izi_cari_yetkili on public.cari_yetkili;
create trigger denetim_izi_cari_yetkili after insert or update or delete on public.cari_yetkili
  for each row execute function public.denetim_izi_yaz();

drop trigger if exists denetim_izi_cari on public.cari;
create trigger denetim_izi_cari after insert or update or delete on public.cari
  for each row execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=son4');

do $geri_son$
declare
  v_say integer;
begin
  select count(*) into v_say from pg_trigger t
   where not t.tgisinternal and t.tgrelid in ('public.cari_yetkili'::regclass, 'public.cari'::regclass)
     and t.tgfoid in (to_regprocedure('public.denetim_izi_yaz()'), to_regprocedure('public.denetim_izi_maskeli_yaz()'));
  if v_say <> 2 then
    raise exception 'ALT-496 geri alma son-guard: cari ve cari_yetkili uzerinde % denetim tetigi (beklenen 2)', v_say using errcode = 'P0001';
  end if;
end
$geri_son$;

commit;
