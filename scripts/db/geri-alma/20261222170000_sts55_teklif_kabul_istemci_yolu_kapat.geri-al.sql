-- STS-55 GERİ ALMA — 20261222170000_sts55_teklif_kabul_istemci_yolu_kapat.sql'i geri alır (elle, tek işlem).
-- quotes_update WITH CHECK, 20261103160000 (ALT-142) tanımına döner: müşteri kolu yeniden 'accepted' yazabilir
-- (superseded_by null, valid_until >= now, accept_channel = 'site', accept_recorded_by null, accepted_revision_no = revision_no).
-- UYARI: bu geri alma kanıtsız istemci kabulünü yeniden açar; yalnız kabul ucu (sunucu) hazır olana kadar gerekçeli olarak kullanın.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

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
        and (
          status = 'rejected'::text
          or (
            status = 'accepted'::text
            and superseded_by is null
            and valid_until >= now()
            and accept_channel = 'site'::text
            and accept_recorded_by is null
            and accepted_revision_no = revision_no
          )
        )
      )
    )
  );

commit;
