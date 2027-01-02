-- INV-ANON-YAZMA-2 — anon rolünün TABLO DÜZEYİNDE yazma grant'i taşıyan public tabloları (ALT-437).
--
-- NİÇİN VAR: canlıda 25 tabloda anon'a INSERT/UPDATE/DELETE grant'i verilmişti (varsayılan ayrıcalık yeni her tabloya
-- arwd veriyordu). Politika nöbetçisi (anon-yazma-nobetcisi.sql) yalnız politikaları görür; grant ikinci katmandır.
-- Evren SABİT LİSTE değil: pg_class üzerinden BÜTÜN public tablolar (bölümlenmiş dahil), görünümler hariç.
-- Çıktı sayı değil DÖKÜM: her satır bir tablo ve hangi yetkiler.
select c.relname as tablename,
       concat_ws(',',
         case when has_table_privilege('anon', c.oid, 'INSERT') then 'INSERT' end,
         case when has_table_privilege('anon', c.oid, 'UPDATE') then 'UPDATE' end,
         case when has_table_privilege('anon', c.oid, 'DELETE') then 'DELETE' end) as yetkiler
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relkind in ('r', 'p')
  and (has_table_privilege('anon', c.oid, 'INSERT')
    or has_table_privilege('anon', c.oid, 'UPDATE')
    or has_table_privilege('anon', c.oid, 'DELETE'))
order by c.relname;
