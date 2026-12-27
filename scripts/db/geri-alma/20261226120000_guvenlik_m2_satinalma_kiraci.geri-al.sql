-- ALT-469 (M2) geri alma: process_goods_receipt eski gövdesi (27 Aralık 2026 şema tabanı (M1 öncesi hâl), satır 7682-7853), sipariş kalemi tablo düzeyi INSERT ve eski insert politikası. Veri değişikliği yok.
set lock_timeout = '5s';
begin;

CREATE OR REPLACE FUNCTION public.process_goods_receipt(p_po_id uuid, p_document_no text, p_lines jsonb, p_note text default null::text) returns jsonb
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog, public'
    AS $$
declare
  v_po record;
  v_line record;
  v_poi record;
  v_receipt_id uuid;
  v_cost numeric;
  v_processed int := 0;
  v_units int := 0;
  v_total_ordered int;
  v_total_received int;
  v_new_status text;
begin
  -- Yetki kapisi: adjust_stock / process_order_stock_restore ile BIREBIR AYNI desen.
  -- user_profiles.role mesru kaynak: trg_enforce_role_change kullanicinin kendi rolunu
  -- degistirmesini engelliyor (olculdu 2026-08-15, T052 migration'indaki gerekce).
  if not (coalesce(auth.role(), '') = 'service_role' or exists (
    select 1 from public.user_profiles up
    where up.id = auth.uid()
      and up.role in ('super_admin', 'admin', 'warehouse', 'moderator')
  )) then
    raise exception 'not authorized';
  end if;

  if p_document_no is null or btrim(p_document_no) = '' then
    return jsonb_build_object('success', false, 'error', 'document_no required', 'processed_count', 0);
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    return jsonb_build_object('success', false, 'error', 'lines must be a non-empty array', 'processed_count', 0);
  end if;

  -- PO'yu kilitle: es zamanli iki kabul ayni kalan-miktari iki kez kullanamasin
  -- (restore RPC'sindeki FOR UPDATE dersi — kilitsiz hesap-idempotensi yarisa aciktir).
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'PO not found', 'processed_count', 0);
  end if;

  -- Tenant kapisi (kural 12): tarayici JWT'siyle gelen cagri baska tenant'in PO'suna
  -- dokunamaz. service_role sunucu tarafidir, kapsam disidir.
  if coalesce(auth.role(), '') <> 'service_role'
     and v_po.tenant_id is distinct from public.jwt_tenant_id() then
    raise exception 'not authorized';
  end if;

  -- Durum kapisi: kabul yalniz ordered / partially_received uzerinde (cetvel §3).
  if v_po.status not in ('ordered', 'partially_received') then
    return jsonb_build_object(
      'success', false,
      'error', 'PO not receivable in status ' || v_po.status,
      'processed_count', 0
    );
  end if;

  -- ---- DOGRULAMA TURU (hicbir yazma yok) ----
  -- Ayni urun p_lines'ta iki kez gecemez: tek tek dogrulama toplami goremezdi;
  -- tavan asimini DB CHECK yakalardi ama zarif zarf yerine exception olurdu.
  if exists (
    select 1 from jsonb_array_elements(p_lines) elem
    group by elem->>'product_id' having count(*) > 1
  ) then
    return jsonb_build_object('success', false, 'error', 'duplicate product in lines', 'processed_count', 0);
  end if;

  for v_line in
    select
      (elem->>'product_id')::uuid as product_id,
      (elem->>'qty')::int         as qty,
      (elem->>'unit_cost')::numeric as unit_cost
    from jsonb_array_elements(p_lines) elem
  loop
    if v_line.product_id is null or v_line.qty is null or v_line.qty <= 0 then
      return jsonb_build_object('success', false, 'error', 'invalid line (product_id/qty)', 'processed_count', 0);
    end if;
    if v_line.unit_cost is not null and v_line.unit_cost < 0 then
      return jsonb_build_object('success', false, 'error', 'invalid line (negative unit_cost)', 'processed_count', 0);
    end if;

    select * into v_poi
    from public.purchase_order_items
    where po_id = p_po_id and product_id = v_line.product_id
    for update;
    if not found then
      return jsonb_build_object('success', false, 'error', 'product not on PO: ' || v_line.product_id, 'processed_count', 0);
    end if;

    -- Asiri kabul yasak (cetvel §4) — DB CHECK'i ikinci kilit, burasi anlasilir mesaj.
    if v_poi.qty_received + v_line.qty > v_poi.qty_ordered then
      return jsonb_build_object(
        'success', false,
        'error', 'over-receipt for product ' || v_line.product_id
                 || ' (received ' || v_poi.qty_received || ' + ' || v_line.qty
                 || ' > ordered ' || v_poi.qty_ordered || ')',
        'processed_count', 0
      );
    end if;
  end loop;

  -- ---- YAZMA TURU ----
  -- Idempotens birinci kilidi: ayni irsaliye no ikinci kez gelirse UNIQUE reddeder.
  begin
    insert into public.goods_receipts (tenant_id, po_id, document_no, received_by, note)
    values (v_po.tenant_id, p_po_id, btrim(p_document_no), auth.uid(), p_note)
    returning id into v_receipt_id;
  exception when unique_violation then
    return jsonb_build_object(
      'success', false,
      'error', 'document_no already processed for this PO (idempotent reject)',
      'processed_count', 0
    );
  end;

  for v_line in
    select
      (elem->>'product_id')::uuid as product_id,
      (elem->>'qty')::int         as qty,
      (elem->>'unit_cost')::numeric as unit_cost
    from jsonb_array_elements(p_lines) elem
  loop
    select * into v_poi
    from public.purchase_order_items
    where po_id = p_po_id and product_id = v_line.product_id;

    -- Fatura farki girildiyse onu, girilmediyse PO satiri snapshot'ini kullan (cetvel §5.1).
    v_cost := coalesce(v_line.unit_cost, v_poi.unit_cost);

    update public.products
      set stock_qty = coalesce(stock_qty, 0) + v_line.qty,
          last_purchase_cost = v_cost,
          last_purchase_currency = v_poi.currency,
          last_purchased_at = now()
      where id = v_line.product_id;

    -- KANIT SATIRI (cetvel §4): stok girisi ancak bu satirla var olur.
    insert into public.inventory_movements
      (product_id, delta, reason, unit_cost, unit_cost_currency, goods_receipt_id)
    values
      (v_line.product_id, v_line.qty, 'purchase_receipt', v_cost, v_poi.currency, v_receipt_id);

    update public.purchase_order_items
      set qty_received = qty_received + v_line.qty
      where id = v_poi.id;

    v_processed := v_processed + 1;
    v_units := v_units + v_line.qty;
  end loop;

  -- Statu TURETME (cetvel §3.2): elle secim yok, miktarlar soyler.
  select sum(qty_ordered), sum(qty_received)
    into v_total_ordered, v_total_received
  from public.purchase_order_items
  where po_id = p_po_id;

  v_new_status := case when v_total_received >= v_total_ordered then 'received' else 'partially_received' end;

  update public.purchase_orders
    set status = v_new_status, updated_at = now()
    where id = p_po_id;

  return jsonb_build_object(
    'success', true,
    'receipt_id', v_receipt_id,
    'processed_count', v_processed,
    'received_units', v_units,
    'po_status', v_new_status
  );
end;
$$;


-- sipariş kalemi INSERT: önce tablo düzeyi REVOKE kolon grant'lerini siler, sonra taban hâli
revoke insert on table public.purchase_order_items from authenticated;
grant insert on table public.purchase_order_items to authenticated;
-- UPDATE geri VERİLMEZ: istemci UPDATE'ini M1 (20261226110000) kapattı; geri alma yalnız M2'nin kendi değişikliğini döndürür.

drop policy if exists purchase_order_items_admin_insert on public.purchase_order_items;
create policy purchase_order_items_admin_insert on public.purchase_order_items for insert to authenticated
  with check (
    tenant_id = (select public.jwt_tenant_id())
    and (select public.is_admin_user())
  );

commit;
