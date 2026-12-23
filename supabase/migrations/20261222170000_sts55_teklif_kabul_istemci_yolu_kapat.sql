-- STS-55 — venthub_quotes quotes_update: müşteri (oturumlu sahip) artık doğrudan 'accepted' YAZAMAZ; yalnız 'rejected' yazabilir
--
-- NİÇİN: kabul, kanıt üreten bir eylemdir (quote-standard §7.1): beyan sürümü, istek IP'si ve sunucu damgası gerekir. Önceki politika, sahibin
-- tarayıcıdan (PostgREST) status='accepted' yazmasına bu kanıtlar olmadan izin veriyordu; istemciden gelen IP kanıt değil beyandır.
-- Kabul yolu sunucu tarafında (service_role, ayrı kalem) kurulacak; o gelene dek müşteri kabulü kapalıdır. Satış kipi kapalı-hazır olduğundan
-- canlıda kabul akışı kullanılmıyor: davranış farkı beklenmez (eski ekranın kabul düğmesi hata toast'ı verir, kod tarafı testli).
--
-- DEĞİŞEN: yalnız quotes_update WITH CHECK; USING aynı kalır (müşteri yalnız kendi 'quoted' teklifini güncelleyebilir). Yönetici kolu aynı.
--   Müşteri kolu: status = 'rejected'. Eski 'accepted' dalı (superseded_by, valid_until, accept_channel, accepted_revision_no) kaldırıldı.
-- DEĞİŞMEYEN: tetik enforce_quote_status_transition (geçiş haritası + muhatap kilidi), kolon yetkileri, diğer politikalar. Bu dosya GRANT/REVOKE yazmaz.
-- GERİ ALMA: scripts/db/geri-alma/20261222170000_sts55_teklif_kabul_istemci_yolu_kapat.geri-al.sql (WITH CHECK 20261103160000 tanımına döner).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- alter policy FOR yazmaz; INV-QUOTE-3 bekçisi komutu FOR'dan okur. Bu yüzden politika aynı işlemde düşürülüp (drop) aynı adla yeniden
-- kurulur (ALT-142 de create policy ... for update yazmıştı). USING canlı tanımla (22 Aralık ölçümü) birebir aynıdır.
drop policy quotes_update on public.venthub_quotes;

create policy quotes_update on public.venthub_quotes
  for update to authenticated
  using (
    tenant_id = public.jwt_tenant_id()
    and (
      (select public.is_admin_user())
      or (user_id = (select auth.uid()) and status = 'quoted'::text)
    )
  )
  with check (
    tenant_id = public.jwt_tenant_id()
    and (
      (select public.is_admin_user())
      or (
        user_id = (select auth.uid())
        and status = 'rejected'::text
      )
    )
  );

do $$
declare
  v_with_check text;
begin
  select with_check into v_with_check
    from pg_policies
   where schemaname = 'public' and tablename = 'venthub_quotes' and policyname = 'quotes_update';
  if v_with_check is null then
    raise exception 'quotes_update politikasi bulunamadi';
  end if;
  if position('accepted' in v_with_check) > 0 then
    raise exception 'quotes_update WITH CHECK hala accepted iceriyor';
  end if;
  if position('rejected' in v_with_check) = 0 or position('is_admin_user' in v_with_check) = 0 then
    raise exception 'quotes_update WITH CHECK beklenen kollari icermiyor';
  end if;
end $$;

commit;
