-- ALT-355 GERİ ALMA — 20261222160100_alt355_adjust_stock_v2_yetki_geri_al.sql: service_role yetkisi geri verilir.
set lock_timeout = '3s';
set statement_timeout = '15s';

begin;

grant execute on function public.adjust_stock_v2(uuid, integer) to service_role;

do $$
begin
  if not has_function_privilege('service_role', 'public.adjust_stock_v2(uuid, integer)', 'execute') then
    raise exception 'geri alma: service_role execute alamadı';
  end if;
end $$;

commit;
