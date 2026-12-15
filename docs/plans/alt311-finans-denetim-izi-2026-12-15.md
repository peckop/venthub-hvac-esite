# ALT-311: finans tablolarında denetim izi sızıntısı, varsayılan gizli `acik:` kipi (v2, 15 Aralık 2026)

> Kart: ALT-311. Sahip: ALTYAPI. Durum: v2, plan-challenger üçüncü tur (yalnız değişen bölümler) öncesi. Bu belge plandır; migration, test ve betik YAZILMADI.
> Sürümler: v1 = `b5a1e1a8f` (taslak). v2 = bu belge: bağımsız çürütme raporu (düzeltmeyle geçer: 1 engelleyici, 3 önemli, 10 küçük; ortak not `alt311-curutme-2026-12-15.txt`) ve OPS'un iki kararı işlendi: `acik:` kipi (varsayılan gizli) ve `denetim_izi_yaz`'ın tanımadığı argümanı sessiz yok saymaması.
> Taban: `151223e21` (ERP-1b master'da, prod'da). Dal: `altyapi/alt311-finans-denetim`.
> YÖNTEM: tek şerit, elle; bölünecek bağımsız parça yok. Migration planı: plan-challenger zorunlu (v1 için yapıldı, v2 değişen bölümler için tekrarlanır).
> KAYNAK/CETVEL: aşağıda §11. Yeni cetvel yazılmaz; `denetim-izi-standard.md`'ye §9 girer (sahibi ALTYAPI).
> ÖNCEKİ ÇALIŞMA (15 Aralık, beş yer arandı): **Kanban** ALT-311 (OPS kararı notu: seçenek 2), ALT-310 (canlı kapı `KAPSAM` 9 ERP tablosu, backlog), ALT-312 (cari kişisel veri denetim izinde açık, backlog), OPS-751 (ERP-1b birleştirme);
> **git** `git log --all --grep=ALT-311` ve `git grep "gizle:"` (v1 öncesi) boş; **docs/plans** `erp-1b-sema-plani-2026-12-15.md` §8.1 (`:432` finans değerlerinin açık yazılmasını kabul etti; bu plan o kabulü geri alır) ve §16; **docs/audits** `git grep ALT-311` boş;
> **sage** `memory_search` ilgili kayıt döndürmedi; **Linear arşivi** aranmadı (donuk, karar 324). Defter: ölçülmedi. Kaynak kod: `supabase/migrations/20261215130000_erp1b_cari_proje_yer.sql` (`denetim_izi_maskeli_yaz` `:330-476`), `supabase/baselines/2026-12-09_public_schema.sql:1534` (`denetim_izi_yaz`; son tanım `20261208120000_katalog_yukle_m2.sql:1190`).

## v1 → v2 değişiklik tablosu

| Bulgu / karar | Ne değişti | Yer |
|---|---|---|
| E1 (engelleyici) | v1'in kolon bazlı kara liste yönergesi, gelecekte eklenecek kolonu sessizce AÇIK yazıyordu (gölge zinciri sabit dosya listesi, metin testi yalnız M1'i okur, canlı kapı cari tablolarını görmez). Mekanizma ters kipe geçti: `acik:<kolon>` listesi, listede olmayan her kolon `{"dolu": bool}`. v1'in K16-10 envanter kapısı yerine K17-5 "yeni kolon otomatik gizli doğar" kolu | §3, §5, §8 |
| OPS kararı (v2) | `acik:` kipi, varsayılan gizli (Q4) | §4 |
| OPS ek şartı | `denetim_izi_yaz` tanımadığı argümanı sessiz yok saymaz: önerim 22023 | §5.2 |
| Ö-2 | Gölge kurulumunda `admin_audit_log` RLS'siz: user ya da anon da okuyordu. RLS, `select_v2`, `jwt_tenant_id` eklenir; K17-4 yeniden yazıldı | §8 |
| Ö-3 | `geri1` DEĞİŞMEZ (ad ve imzayla drop eder); `geri3` yalnız "M3'ü geri al, M1 kalsın" | §6 |
| Ö-4 | Sabotaj kataloğu tablo başına en az bir; S-A..S-J listesi plana alındı | §8 |
| K-1, K-2 | Guard `convert_from(tgargs)` KULLANMAZ (canlıda 22021); `encode(tgargs, 'escape')` + `\000`; her ad `pg_attribute`'a karşı; tetik sayımı `tgfoid` ölçütüyle | §6 |
| K-3, K-4, K-5 | Canary anahtar:değer deseni (`row_pk` ve `comment` dahil); yeni kollar K16 değil **K17**; 2311/2312 işaretçisi `row_pk` | §8 |
| K-6, K-7, K-8, K-9, K-10 | Cetvel §9 finans sınıfı M1 `:601` ölçütüne bağlı; `blokaj` bilgisi; `maske:<kolon>=dolu` değerlendirildi, seçilmedi; iki fonksiyon eşlik kolu; merge öncesi iki SELECT | §5.1, §7, §8, §11, §12 |
| Eksik önkoşul | Betik "M3 uygulanmamışken REDDEDER" | §8 |
| Ölçüm | Canlı tetik argüman taraması (49 tetik), md5, ACL | §5.2, §7 |
| md5 | `denetim_izi_yaz` gövdesi DEĞİŞİR: v1'in "md5 sabit" cümlesi geçersiz | §5.2, §8 |
| Q listesi | Q2, Q5, Q6 bilgi satırına indi; Q1 ve Q3 OPS onaylı | §4 |

## 1. Sorun ve ölçüm

`cari_finans` (`:641`) ve `cari_teminat` (`:839`) maskesiz `denetim_izi_yaz()` kullanır: INSERT ve DELETE'te tüm satır, UPDATE'te değişen kolonun eski ve yeni değeri `admin_audit_log`'a AÇIK yazılır. Aynı tablolara istemci grant'i yoktur ve okuma yalnız yetkili RPC'dendir; denetim izi bu kapının yanından geçen ikinci okuma yoludur.

Okuma politikası `admin_audit_log_select_v2`: `((tenant_id = jwt_tenant_id()) AND is_admin_user())` (prod `pg_policies.qual`, 15 Aralık ölçüldü). İki kapı aynı soruya iki kaynaktan cevap verir:

| Kapı | Rolü nereden okur | Kaynak |
|---|---|---|
| Finans RPC'leri (`erp_yetki_k`) | `kullanici_rol` satırı varsa o rol, yoksa `user_profiles.role`; modül ve eylem `tenant_roles`'tan | ERP-1a başlığı `:31-36` |
| Denetim izi okuması (`is_admin_user`) | JWT `user_role` ya da `app_metadata.user_role` claim'i | `rls-yetki-karari-standard.md` §9 |

Sonuç: ERP-1b planındaki "denetim izi okuyucusu finans okuma kapısının alt kümesidir" kabulü (`erp-1b-sema-plani-2026-12-15.md:432`) iki yoldan bozulur: (a) bayat token (rolü düşürülmüş admin, §9 penceresi); (b) claim `admin` iken `kullanici_rol` ile daha düşük bir firma rolü atanmış kullanıcı. (a) için §9 ölçümü vardır; (b) kod okumasıdır. Bugün `kullanici_rol` satırı 0 (ölçüldü, iki bağımsız SELECT), yani (b) şu an tetiklenebilecek bir kullanıcı yok; K17-4 yolu gölgede ölçer.

Kardeş durum: `cari_banka` tetiğinde yalnız IBAN maskeli (`:803`); banka adı ve şube açık.

## 2. OPS kararları ve sınırı

1. Seçenek 2: iki tablonun denetimi `denetim_izi_maskeli_yaz` ile yapılır; finans değeri taşıyan kolonun DEĞERİ denetime hiç yazılmaz, yazılan: alan adı, değişti mi, eski ve yeni değerin dolu olup olmadığı. Açık bırakılan finans değeri yok; yeni sayısal maske biçimi yok; değer gerekirse finans yetkili RPC'den okunur.
2. OPS onayı (v2): mekanizma `acik:<kolon>` kipidir, varsayılan gizli. `maske:<kolon>=dolu` biçimi (çürütme K-8) değerlendirildi, seçilmedi: yine kolon başına liste tutar ve E1'i kapatmaz.
3. Okuma politikası DEĞİŞMEZ (`admin_audit_log_select_v2`, `is_admin_user()`): `admin_audit_log` politikasına, yetkisine ya da tetiğine dokunulmaz.
4. OPS ek şartı: `denetim_izi_yaz` tanımadığı tetik argümanını sessizce yok saymaz (§5.2).
5. Kapsam: `cari` tetiği DEĞİŞMEZ (`maske:vergi_no=son4` olduğu gibi kalır, `acik:` taşımaz, açık varsayılanlı eski kipte çalışır). `cari_yetkili` (tel, e-posta), `cari_adres`, `cari.fatura_eposta` ALT-312'dedir.

## 3. Kolon envanteri (varsayılan gizli)

Karar sözlüğü: **açık** (`acik:` listesinde, ham yazılır) · **maske** (`maske:<kolon>=<biçim>`) · **gizli** (listede olmayan her kolon: `{"dolu": bool}`). Tetiğe yazılan liste yalnız açıklar: kimlik, kiracı ve tarih damgası. `updated_at` UPDATE farkında `v_atla` ile zaten düşer, INSERT ve DELETE'te açık yazılır (iyimser kilit belirteci, finans değeri değil).

| Tablo | Tetik (v2) | Açık | Maske |
|---|---|---|---|
| `cari_finans` | `denetim_izi_maskeli_yaz('acik:id','acik:tenant_id','acik:cari_id','acik:created_at','acik:updated_at')` | 5 kolon | yok |
| `cari_teminat` | aynı beş `acik:` | 5 kolon | yok |
| `cari_banka` | aynı beş `acik:` + `'maske:iban=ilk4_son4'` | 5 kolon | `iban` (DEĞİŞMEZ) |

**cari_finans** (`:603-628`, 12 kolon): gizli yedi: `vade_gun` (sayı), `odeme` (ödeme türü ticari koşul; Q3 onaylı), `risk_limiti` (tutar), `blokaj` (finans durumu; `not null` olduğundan `dolu` hep true, bilgiyi `blokaj_degisti` taşır, bkz. §12), `blokaj_neden` (serbest metin, risk gerekçesi), `muhasebe_kodu` (`muhasebe.gor` kapısındaki alan), `tevkifat` (vergi uygulaması).

**cari_teminat** (`:807-825`, 10 kolon): gizli beş: `tur` (teminat türü ticari koşul; Q3), `tutar`, `para` (tutarın birimi; Q3), `vade` (tarih; OPS kararı tarih alanlarını kapsar), `aciklama` (serbest metin, içine tutar ya da IBAN yazılabilir).

**cari_banka** (`:768-788`, 10 kolon): gizli dört: `banka` ve `sube` (carinin hangi bankayla çalıştığı finans bilgisi; Q1 onaylı), `para` (hesap birimi; Q3), `birincil` (OPS listesine uyuldu; `not null` olduğundan `dolu` hep true, `birincil_degisti` yeter; çürütücü açık önermişti, istenirse tek `acik:birincil` argümanı). `iban` maske ilk4_son4 olarak kalır (Q2 bilgi).

Gelecekte bu tablolara eklenecek her kolon HİÇBİR değişiklik gerekmeden gizli doğar (§5.1 A6); açık yazılması için tetiğe bilinçli `acik:` satırı eklenir.

## 4. OPS kararları ve bilgi

| No | Konu | Durum |
|---|---|---|
| Q1 | `cari_banka.banka` ve `sube` gizli | OPS onaylı (kapsam genişlemesi, bilinçli). Kaybı: eski-yeni değer; `banka_degisti` kalır |
| Q3 | `odeme`, teminat `tur`, iki `para` kolonu gizli | OPS onaylı |
| Q4 | Gelecek kolonlar için mekanizma | **OPS onayı: `acik:` kipi, varsayılan gizli** |
| Q2 | `iban` | Bilgi: `maske:iban=ilk4_son4` olduğu gibi kalır (OPS 15 Aralık kararı, "yeni maske biçimi yok" ile tutarlı) |
| Q5 | Eski değer geçmişi | Bilgi: bu planda yok; gizli kolonun eski değeri hiçbir yerde saklanmaz. Gerekirse finans sınıfı (RPC'den okunan) ayrı geçmiş tablosu ayrı karttır |
| Q6 | `cari_yetkili`, `cari_adres`, `cari.fatura_eposta` kişisel veri | Bilgi: ALT-312 (backlog, OPS-748 ile birlikte). Kart "`gizle`" diyor; v2 mekanizması `acik:` kipidir, ALT-312 aynı kalıbı yeniden kullanır (kart metni müdürde güncellenir) |

## 5. Mekanizma

### 5.1 `denetim_izi_maskeli_yaz`: `acik:<kolon>` ve gizli kip

`create or replace function public.denetim_izi_maskeli_yaz()`. Mevcut sözleşme (`atla:`, `yontem:iste`, `maske:`, `request.headers` başlıkları, `row_pk`, tenant, `comment`, no-op UPDATE elemesi, fail-closed) AYNEN kalır; eklenenler:

| No | Kural |
|---|---|
| A1 | Ayrıştırma: `elsif v_arg like 'acik:%'` kolu, kalan metin kolon adı. Boş ad, aynı kolonun iki kez `acik:`'ı, aynı kolonun hem `acik:` hem `maske:` olması 22023. `gizle:` ve başka her tanınmayan yönerge zaten 22023 (`:370-372` kolu): v1'in `gizle:` yönergesi YAZILMAZ. |
| A2 | Kip: en az bir `acik:` argümanı varsa GİZLİ KİP; hiç yoksa mevcut davranış (açık varsayılan; `cari` tetiği bu kipte kalır, M1 sözleşmesi aynen). Gizli kipte her kolon `acik:` ya da `maske:` listesinde değilse `{"dolu": bool}` yazılır. `atla:` değişmez. |
| A3 | Listelenen (`acik:` ve `maske:`) her kolon satır JSON'unda bulunmalı, yoksa 22023: `:400-406` döngüsü iki anahtar kümesini de gezer (yazım hatası yazımı durdurur, sessiz geçmez). |
| A4 | `dolu` = ham değer SQL NULL ya da JSON null DEĞİL ve (metinse) boşluktan ibaret DEĞİL. Boolean `false` dolu sayılır (`blokaj` için bilgi taşımaz, kasıtlı). |
| A5 | Fark HAM değerde hesaplanır: `:440`'taki `(v_yeni -> k) is distinct from (v_eski -> k)` aynen. UPDATE'te gizli kolon için `<kolon>_degisti: true` HER değişimde `after`'a yazılır (`dolu` iki yanda aynı çıkabilir; maske kolonundaki "yalnız maskeler eşitse" koşulu gizlide yoktur). No-op UPDATE elemesi aynen: yalnız `updated_at` değişirse satır yok. |
| A6 | Yeni kolon: tabloya sonradan eklenen kolon hiçbir argüman değişmeden gizli doğar (gizli kipte karar kolon adına bakar, listede yoksa gizlidir). Bu, E1'in kapatılış biçimidir; envanter kapısına bağlı değildir. |
| A7 | JSON null tuzağı: değer `jsonb_build_object('dolu', coalesce(<dolu>, false))` ile kurulur; `jsonb_set`'in üçüncü argümanı hiçbir zaman SQL NULL olmaz. INSERT için `v_eski`, DELETE için `v_yeni` NULL korumaları (`:414`, `:421`) aynen. |
| A8 | Hata yakalayıcı YOK (fail-closed); gövdede ve yorumda `exception when` sözcük çifti geçmez (canlı kapı `prosrc` düz metnini tarar). |
| A9 | `security definer`, `set search_path = ''`, `revoke all ... from public, anon, authenticated, service_role`, `comment on function` yeniden yazılır (`create or replace` `security definer` ve `search_path`'i yazılmazsa DÜŞÜRÜR; ACL ve sahip korunur, belge bilgisi, yerelde ölçülmedi). |
| A10 | Koşullar `v_acik @> array[v_anahtar]` biçiminde yazılır (`protect-config` kancası SQL'de `any` sözcüğünü bloklar). |

Artık risk (adıyla): bir finans tetiğinin `acik:` argümanları tümden silinirse tetik eski açık kipe döner ve sessiz kalır. Üç kapı örter: guard (`tgargs` tam eşit), metin testi (tetik argümanları aynen), gölge kolları (canary, yeni kolon). Canlı kapı ALT-310'dadır (not: `tgargs` listesini de sorgulamalı).

### 5.2 `denetim_izi_yaz`: bilinmeyen argüman (OPS ek şartı)

**Durum (ölçüldü).** Gövdenin argüman döngüsü (`baselines/2026-12-09_public_schema.sql:1556-1564`) yalnız `atla:<kolon>` önekini ve `yontem:iste` dizgesini tanır; başka her şeyi sessizce yok sayar. Yanlış yazılmış tetik (örn. `denetim_izi_yaz('gizle:tutar')`, `'atlla:computed_at'`, `'yontem:iste '`) kurulur, hata vermez ve beklenen davranışı sağlamaz: sessiz kayıp ya da sessiz açık yazım.

**Canlı tetik argüman taraması (15 Aralık, SELECT, `pg_trigger` + `encode(tgargs,'escape')`; OPS ve ALTYAPI uygulayıcı bağımsız koştu, sonuç aynı).** `denetim_izi_yaz`: **49 tetik**:

| Argüman | Tetik | Tablolar |
|---|---|---|
| argümansız | 40 | brands, categories, products (2), product_families, product_images, site_settings, vitrin_ayari, cari_finans, cari_teminat, cari_adres, cari_yetkili, yer, proje, proje_yer, katalog_* ve uygulama_*, icerik_* tabloları |
| `yontem:iste` (yalnız) | 5 | currency_rates (2), price_lists, pricing_policy, pricing_rule |
| `yontem:iste` + `atla:computed_at` | 3 | product_prices (3) |
| `atla:stok_adedi` | 1 | katalog_model_stok |

`denetim_izi_maskeli_yaz`: 2 tetik (`cari`: `maske:vergi_no=son4`, `cari_banka`: `maske:iban=ilk4_son4`). Canlıda bugün kullanılan anahtarlar YALNIZ `atla:<kolon>` ve `yontem:iste`. `atla:` kolonlarının varlığı `pg_attribute`'a karşı ölçüldü: `computed_at` (product_prices) ve `stok_adedi` (katalog_model_stok) VAR. Bu, bilinmeyen anahtar için 22023 yolunun bugünkü hiçbir tetiği bozmadığını gösterir.

**Tarama sorgusu (salt SELECT, tekrar koşulabilir; guard'ın ön adımı aynı mantığı kullanır):**

```sql
with a as (
  select t.tgrelid::regclass::text as tablo, t.tgname, p.proname,
         regexp_split_to_table(regexp_replace(encode(t.tgargs, 'escape'), '\\000$', ''), '\\000') as arg
    from pg_trigger t join pg_proc p on p.oid = t.tgfoid
   where p.proname in ('denetim_izi_yaz', 'denetim_izi_maskeli_yaz') and p.pronamespace = 'public'::regnamespace and not t.tgisinternal
)
select proname, arg, count(*) as tetik_sayisi, string_agg(tablo, ',' order by tablo) as tablolar,
       bool_and(case when arg like 'atla:%' then exists (select 1 from pg_attribute at where at.attrelid = a.tablo::regclass and at.attname = substr(arg, 6) and not at.attisdropped) else true end) as kolon_var
  from a group by proname, arg order by 1, 2;
```

**Seçenekler.** (a) bilinmeyen anahtar 22023; (b) bilinmeyen anahtar gizli sayılır.

**Önerim: (a), iki fonksiyonda da.** Gerekçe:
1. (b) `denetim_izi_yaz` için anlamsızdır: "gizli say" yalnız KOLON için tanımlıdır, yönerge için değil. (b)'yi uygulamak `denetim_izi_yaz`'ı varsayılan gizli kipe çevirmek demek olurdu: 49 tablonun denetim değerleri gizlenir (fiyat günlüğü dahil), bu OPS kararının kapsamı dışındadır.
2. (a) yanlış kurulmuş tetiği ilk yazımda patlatır; sessiz kayıp ve sessiz açık yazım sınıfı kapanır. Fail-closed ilkesiyle aynıdır (`denetim-izi-standard.md` §4: kanıt yazılamıyorsa yazım da yok).
3. Bedel adıyla: yanlış argümanlı tetik sıcak tabloda yazımı durdurur. Taramada canlıdaki 49 tetikten hiçbiri düşmez; ön-guard bunu uygulama anında doğrular ve yeni yanlış tetik CI'da (K17-11) ve ilk yazımda görünür.
4. Maliyet ihmal edilebilir: kontrol yalnız `tg_nargs > 0` dalındadır (49 tetiğin 9'u); argümansız 40 tetik aynı yolu izler.

**Kural (D1-D3).** D1: `atla:` öneki boş ad ile ya da `yontem:` öneki `iste` dışı bir değerle, ve tanınmayan her dize 22023 verir (ileti kolon değeri taşımaz). D2: `atla:<kolon>` kolon adının satırda var olup olmadığı ÇALIŞMA ZAMANINDA doğrulanmaz (aksi hâlde sonradan düşürülen bir kolon sıcak tablonun denetimini kırardı); doğrulama uygulama anında ön-guard'da ve CI'da yapılır (ölçüm: iki canlı kolon var). `denetim_izi_maskeli_yaz`'da `acik:` ve `maske:` kolon doğrulaması çalışma zamanındadır (A3): finans tabloları küçüktür ve değer sızıntısı yazım hatasından doğar. Bu asimetri bilinçlidir. D3: argüman biçimleri dışında davranış eşliği: argümansız, `yontem:iste`, `atla:<kolon>` ve ikisi birden için eski ve yeni gövde AYNI denetim satırını yazar (K17-11 ölçer).

**Sonuç: `denetim_izi_yaz` gövdesi değişir.** v1'deki "md5 `b46118fdcbb66253848410facd94e394` sabit" cümlesi (ve ERP-1b planı `:133`, `:423`, M1 dosyası `:36`) geçersizdir; yeni md5 uygulamada hesaplanıp pinlenir (§8). Ölçülen mevcut tanım: `SECURITY DEFINER`, `search_path = public, pg_temp`, sahip `postgres`, ACL `{postgres=X/postgres, service_role=X/postgres}` (15 Aralık). M3 gövdeyi yeniden yazarken bu üçünü AYNEN korur (ACL için `revoke` ya da `grant` YAZILMAZ). Guard ACL'i mutlak değerle DEĞİL, öncesiyle karşılaştırır (gölge veritabanındaki ACL prod'dakinden farklı olabilir, bkz. §6.5).

## 6. Yeni migration, tetik değişimi, geri alma

Dosya (14 haneli damga, INV-MIGRATION-2): `supabase/migrations/20261215150000_alt311_finans_denetim_acik_kipi.sql`. ERP-1b dosyası DEĞİŞMEZ: prod defteri (`public._migration_ledger`) dosyayı ADIYLA tutar (ölçüldü: `…130000` 12:26:36 UTC, `…130100` 12:26:39 UTC), uygulanmış dosyayı düzenlemek depoyu prod'dan ayırır. Damga merge anında defterdeki son adın üstünde olmalı; değilse yeniden numaralanır. Ad `_erp1b_cari_proje_yer.sql`, `_erp1b_anonimlestirme_govde.sql` ya da `_kvkk_` ile BİTMEZ/İÇERMEZ (mevcut testlerin dosya seçicisi son ek eşler).

İçerik, `begin; ... commit;` (INV-MIGRATION-1), `lock_timeout 5s`, `statement_timeout 60s` (M1 kalıbı), bu sırayla:
1. **Ön-guard** (`do $guard$`): `tgfoid in ('public.denetim_izi_yaz()'::regprocedure, 'public.denetim_izi_maskeli_yaz()'::regprocedure)` ölçütüyle (ad ya da tetik adı kalıbıyla DEĞİL) bütün tetikleri gezer; `tgargs` `encode(tgargs, 'escape')` ile çözülür ve `\000` ile bölünür (`convert_from(tgargs, 'UTF8')` YASAK: canlıda 22021 ile düşer, çürütücü ölçtü). Her argüman gramere uymalı: `denetim_izi_yaz` için `yontem:iste` ya da `atla:<ad>`; `denetim_izi_maskeli_yaz` için ek olarak `acik:<ad>` ve `maske:<ad>=ilk4_son4|son4`. Her `atla:`, `acik:`, `maske:` adı tetiğin tablosunda `pg_attribute`'a karşı doğrulanır (canlıda `computed_at` ve `stok_adedi` dahil). Uymayan tetik varsa migration atomik düşer, hiçbir şey değişmez. Aynı adımda `denetim_izi_yaz`'ın `proacl`, `proowner` ve `proconfig` değerleri işlem-yerel ayara kaydedilir (`set_config('alt311.*', ..., true)`); son-guard bunları karşılaştırır (ortam bağımsız: gölgede Supabase varsayılan yetkileri prod ACL'inden farklı bir `proacl` üretebilir).
2. `create or replace function public.denetim_izi_yaz()`: gövde eskisi + yalnız bilinmeyen-argüman dalı (§5.2); `security definer`, `set search_path = public, pg_temp` yeniden yazılır; ACL'e dokunulmaz.
3. `create or replace function public.denetim_izi_maskeli_yaz()` (§5.1).
4. `drop trigger if exists` + `create trigger`: `denetim_izi_cari_finans` ve `denetim_izi_cari_teminat` (`denetim_izi_yaz()` → `denetim_izi_maskeli_yaz` + beş `acik:`), `denetim_izi_cari_banka` (beş `acik:` + `maske:iban=ilk4_son4`). `cari` tetiği DEĞİŞMEZ. Tek işlemde: açık pencere yok. Yeni tablo, kolon ya da fonksiyon imzası yok: `database.types.ts` etkilenmez (tip takibi: yok).
5. **Son-guard** (`do $guard$`): her finans tablosunda `tgfoid` ölçütüyle YALNIZ BİR denetim tetiği ve fonksiyonu `denetim_izi_maskeli_yaz`; `tgargs` beklenen küme (beş `acik:` ve, banka için, `maske:`); `denetim_izi_maskeli_yaz` için `prosecdef` true ve `proconfig` `search_path=""`; `denetim_izi_yaz` için `prosecdef` true, `proconfig` `search_path=public, pg_temp` ve `proacl`, `proowner`, `proconfig` ön-guard'da kaydedilenle EŞİT; maskeli yazıcıda EXECUTE `public`, `anon`, `authenticated`, `service_role` kapalı; `prosrc`'de hata yakalayıcı yok; sayım: `denetim_izi_yaz` 47, `denetim_izi_maskeli_yaz` 4. Finans denetim satırı sayısı `raise warning` ile basılır (engellemez: §7). Guard'da gerçek çağrı (şablon E) YAPILMAZ: geçici tablo ve tetik `admin_audit_log`'a, migration commit edildiğinde kalacak bir satır yazardı; gerçek çağrı gölge K17'dedir, canlıda ise merge sonrası salt-SELECT doğrulaması (md5, `pg_get_triggerdef`) vardır.

**Geri alma:** `scripts/db/geri-alma/20261215150000_alt311_finans_denetim_acik_kipi.geri-al.sql`. İKİ gövdeyi önceki tanımlara BİREBİR döndürür (`denetim_izi_maskeli_yaz` md5 `026f192e67cdf747fe25c172dc33c7f9`, `denetim_izi_yaz` md5 `b46118fdcbb66253848410facd94e394`, `\r` silinmiş) ve üç tetiği eski hâline getirir (`cari_finans`, `cari_teminat`: `denetim_izi_yaz()`; `cari_banka`: `maske:iban=ilk4_son4`). Başlığına yazılır: "ledger satırı elle yönetilir" (geri alma `public._migration_ledger`'a dokunmaz). Geri alma bir GÜVENLİK GERİLEMESİDİR (finans değeri yeniden açık yazılır, bilinmeyen argüman yeniden sessiz kalır): açık onay bayrağı olmadan reddeder (M1 geri alma emsali).
- `geri1` (`…130000…geri-al.sql`) **DEĞİŞMEZ**: tabloları, tetikleri ve `denetim_izi_maskeli_yaz()`'ı ad ve imzayla düşürür; M3 varken de çalışır. `geri3` yalnız "M3'ü geri al, M1 kalsın" içindir; tam geri alma `geri2 → geri1` ile yapılır ve bu yolda `denetim_izi_yaz` M3 gövdesinde kalır (zararsız: yalnız bilinmeyen anahtarı reddeder; tam dönüş için `geri3`). Yeni pg test kolu: m1 + m2 + m3 uygulanır, `geri2`, sonra `geri1` BAŞARILI.
- Birleştirme: migration'lı PR, kural 13: yalnız Recep onayıyla; PR açıklamasında `⚠ MIGRATION İÇERİR` satırı. Taban: `migration-safety-standard.md` "Şema tabanı" maddesi salt tanım değişikliğini de kapsar; `sema-tabani-uret.yml` aynı gün koşturulur (M1 sonrası taban tazelenip tazelenmediği ölçülmedi).

## 7. Geçmiş satırlar (prod, salt SELECT, 15 Aralık 2026)

| Sorgu | Sonuç |
|---|---|
| `count(*)` `cari` / `cari_finans` / `cari_teminat` / `cari_banka` | 0 / 0 / 0 / 0 (ALTYAPI uygulayıcı, çürütücü 12:57 UTC; ikisi aynı) |
| `admin_audit_log` `table_name in (cari, cari_finans, cari_teminat, cari_banka, cari_yetkili, cari_adres, yer, proje, proje_yer)` | **0** (iki ayrı koşu) |
| `admin_audit_log` toplam | 10941 (12:43 UTC), 11363 (12:57 UTC ve sonrası). Toplam kanıt DEĞİLDİR; kanıt dokuz tablonun sıfır sayımıdır |
| Son denetim satırı | `2026-12-15 12:40:22 UTC` (tarama sorguları denetim satırı yazmaz) |
| Kolon sayıları | `cari_finans` 12, `cari_teminat` 10, `cari_banka` 10 (M1 ile birebir) |
| `kullanici_rol` satırı | 0; `user_profiles` rol dağılımı çürütücüce ölçüldü (2 super_admin) |
| Canlı tetikler | `cari` ve `cari_banka` maskeli; `cari_finans`, `cari_teminat` `denetim_izi_yaz` (§5.2 taraması) |
| `denetim_izi_maskeli_yaz` | `md5(prosrc)` `026f192e67cdf747fe25c172dc33c7f9` = M1 dosya gövdesi; `prosecdef` true; `search_path=""`; ACL `{postgres=X/postgres}` |
| `denetim_izi_yaz` | md5 `b46118fdcbb66253848410facd94e394`; `prosecdef` true; `search_path=public, pg_temp`; ACL `{postgres=X/postgres,service_role=X/postgres}` |

Hüküm: bu tablolarda ve denetim izinde veri YOK; geriye dönük temizlik gerekmez. Sızıntı hiç gerçekleşmedi.

**Merge öncesi iki SELECT (aynen, çürütme K-10):**

```sql
select count(*) from public.admin_audit_log where table_name in ('cari','cari_finans','cari_teminat','cari_banka','cari_yetkili','cari_adres','yer','proje','proje_yer');
select (select count(*) from public.cari) c, (select count(*) from public.cari_finans) f, (select count(*) from public.cari_teminat) t, (select count(*) from public.cari_banka) b;
```

İki koşul: (1) bu SELECT'ler migration birleşmeden hemen önce YENİDEN koşulur (M1 12:26 UTC'den beri tablolar açık); (2) sıfır değilse temizlik dalı açılır, migration yine de uygulanır (tetik değişimi sızıntıyı durdurur; bekleyen satırlar ayrı karardır; pipeline'ı bir içerik sorusu yüzünden bloklamak zararı büyütür).

Sıfır DEĞİLSE seçenekler (mekanizma var, uygulanmaz):

| Seçenek | Ölçüm | Hüküm |
|---|---|---|
| Bırak | Değerler `is_admin_user()` okuyucusuna açık kalır | Reddedilir |
| `UPDATE admin_audit_log` ile maskele (gizli kolonlar `{"dolu": b}`) | `admin_audit_log`'da UPDATE'i engelleyen tek tetik `admin_audit_log_cagiran_kapisi_tg` ve yalnız `cagiran_kaynak`'a bakar; `authenticated` için UPDATE politikası yok, `service_role` ve tablo sahibi yazabilir | Mümkün; ama `denetim-izi-standard.md` §3.1: sahip rolüyle yazım Recep kapısıdır; §6.1: geriye dönük satır imal edilmez (maskeleme imal değil, kanıt azaltmadır, yine de Recep kararı). Betik hazırlanır, koşmaz |
| `DELETE` | Kanıtı yok eder | Yasak |

Not (bilgi): `admin_audit_log` tablo yetkisi geniştir (`anon` dahil INSERT/UPDATE/DELETE/TRUNCATE); satır erişimini RLS daraltır, TRUNCATE `denetim-izi-standard.md` §3.1'de adıyla bilinen sınırdır. Bu planın konusu değil.

## 8. Test ve kapı değişiklikleri (dosya:satır)

Temel gerçek: ERP-1b dosyası değişmediğinden onu sabitleyen METİN testleri KIRILMAZ; kırılanlar zinciri SON HÂL olarak okuyan gölge satırlarıdır.

| Sabitleme | Durum | Yapılacak |
|---|---|---|
| `erp1b-cari-proje.test.ts:296-306` `DENETIM_TETIKLERI`, `:553-559` | M1 metnini okur; kırılmaz | Yoruma "ilk hâl; son hâl ALT-311 testinde" notu |
| `erp1b_cari_proje.sql:1351-1353` (2318) | Zincirin SON hâlini ölçer: M3 sonrası finans ve teminat tetikleri maskeli: KIRILIR | Beklenen dize dört maskeli tetiğe güncellenir |
| `erp1b_cari_proje.sql:1335` (2313) | `denetim_izi_yaz` md5 `b46118fd…` pini: gövde DEĞİŞİR: KIRILIR | Yeni md5 (uygulamada hesaplanır) pinlenir; eski md5 yalnız geri alma testinde "eski gövde" olarak kalır |
| `anon-definer-yetki.test.ts:412`, `:416-418` (21 fonksiyon), `:435-442` | M3 yeni fonksiyon eklemez, ACL aynı kalır: kırılmaz | Değişmez |
| `anon-definer-yetki.test.ts:444-448` | Başlık "ERP-1b gövdeye DOKUNMADI" artık yanlış; ACL beklentisi (`public`, `anon`, `authenticated` kapalı) geçerli | Başlık "ALT-311 gövdeyi değiştirdi, `anon`/`authenticated`/`public` kapalı KALDI" |
| M1 dosyası `:36` ("md5 sabit") | Tarihsel yorum; uygulanmış dosya | Dokunulmaz |

Gerçekte kırılan ve değişenler:

| Dosya:satır | Neden | Değişiklik |
|---|---|---|
| `scripts/db/checks/erp1b_cari_proje.sql:1331-1334` (2311, 2312) | `after ->> 'banka'` ile işaretçi ('Null IBAN', 'Kisa IBAN'); banka gizlenince kaybolur | Fixture `insert`'lerine (`:1298-1299`) açık `id` (`pg_temp.k(...)`) verilir; 2311/2312 `row_pk`'ye bağlanır (iban NULL satırı yalnız `row_pk` ile ayırt edilebilir) |
| aynı betik: yeni bölüm **K17** (`27xx`; K16 betikte `:25` ve pg testte `:18`/`:694` olarak zaten kullanımda) | M3 davranışı | Aşağıdaki kollar |
| aynı betik, başı | Eksik önkoşul: betik "M3 uygulanmamışken REDDEDER" (m1 için `:690`, m2 için `:706` benzeri var) | `denetim_izi_maskeli_yaz` gövdesi `acik:` içermiyorsa "once 20261215150000_alt311_finans_denetim_acik_kipi.sql golgede uygulanmali" |
| `erp1b-cari-proje-pg.test.ts:123-129` (`kurulumSql`) | Gölgede `admin_audit_log` RLS'siz kurulur (user ya da anon da okur), bu yüzden K17-4'ün "admin okur" yarısı ölçülemiyordu | Tabandan çekilir: `jwt_tenant_id` fonksiyonu (`baselines/2026-12-09_public_schema.sql:1692`), `ENABLE ROW LEVEL SECURITY` (`:11414`) ve `admin_audit_log_select_v2` (`:11421`) |
| aynı dosya `:48-58` GOREL, `:296` `Sabotaj.dosya`, `:285` | m3, geri3 | İki giriş; birlik `'m3'`; katalog `m3` |
| aynı dosya `:712-714`, `:754-755`, `:883-884`, `:893-894`, `:903-904`, `:916-918`, `:930-951`, `:959-960`, `:972-973`, `:994-995`, `:1013-1014` | Zincir uygulamaları m1+m2 | m3 eklenir (tek `zincirUygula(c)` yardımcısı); `:701-707` gibi yeni kol: "yalnız m1+m2 iken betik REDDEDER" |
| aynı dosya `:448-452`, `:459-473`, `:474-479` | Banka tetiği maskesiz, fail-open ve no-op sabotajları M3 tarafından ÖRTÜLÜR (banka tetiği ve gövde yeniden yaratılıyor): sabotaj uygulanır, betik yine yeşil | `dosya: 'm3'`'e taşınır; `cari` tetiği sabotajı (`:453-458`) M1'de kalır |
| aynı dosya, geri alma testi (`:928-951`) | Yeni yol | m1+m2+m3, `geri2`, `geri1` BAŞARILI kolu; ayrıca `geri3` onaysız reddeder, onayla gövdeler md5'e döner (`026f192e…`, `b46118fd…`) |
| aynı dosya `:281`, `:21-28` | Kol sayısı tabanı ve başlık | Taban yükseltilir; başlık güncellenir |
| `.github/workflows/siparis-tetik-pg.yml:59-60`, `:77-78`; `:39` yorumu | `paths` listesi geri alma dosyalarını sayar | `…150000…geri-al.sql` iki blokta eklenir; kol sayısı yorumu güncellenir |
| `src/__tests__/conformance/siparis-tetik-pg-is-akisi.test.ts:39-41` | yml `paths` listesini pinler | Yeni geri alma yolu eklenir |
| YENİ `src/__tests__/conformance/alt311-finans-denetim-migration.test.ts` | M3 metin bekçisi (veritabanı gerekmez) | Tetik argümanları aynen (beş `acik:` ve banka `maske:`); `exception when` yok (gövde ve yorum, iki fonksiyon); `search_path` ve `security definer` her iki fonksiyonda; ACL satırları; guard `encode(tgargs, 'escape')` kullanır, `convert_from` YOK; `denetim_izi_yaz` gövde aynası (eski gövde taban dosyasından aynen; M3 gövdesi = eski + yalnız izinli dal; emsal `erp1b-cari-proje.test.ts:646-700`); geri alma md5; sabotajlar |
| `docs/standards/denetim-izi-standard.md` yeni §9; `docs/plans/erp-1b-sema-plani-2026-12-15.md:133`, `:423`, `:432` | Cetvel ve plan düzeltmesi | §9 (bkz. §11); eski plana "DÜZELTME (ALT-311)" notları |

Yeni test dosyası eklenince test haritası (`scripts/ci/test-haritasi-uret.cjs`) yenilemesinin ve `git add`'in gerekip gerekmediği uygulamada ölçülür.

### K17 kolları (gölge betik), her biri `0 IHLAL` ile biter

1. `cari_finans` tohum INSERT satırı: `id`, `tenant_id`, `cari_id`, `created_at`, `updated_at` ham; yedi gizli kolon `{"dolu": b}`.
2. `cari_finans_yaz` ile canary değerler (örn. `risk_limiti` 7654321.1234, ayırt edici `blokaj_neden`, `muhasebe_kodu`, `tevkifat`): UPDATE satırında kolonlar `{"dolu": true}`, `<kolon>_degisti = true`, eski taraf `{"dolu": b}`.
3. **Canary tarama (K-3):** ham canary değerler `before::text || after::text || row_pk || comment` içinde HİÇBİR denetim satırında yok; arama hem düz benzersiz değer hem `"<kolon>": <değer>` anahtar:değer deseniyle yapılır (kısa sayıların rastlantısal eşleşmesi ve gizli kolon adının satırda ham değerle görünmesi ayrı yakalanır).
4. **Rolü düşürülmüş admin (kartın KANIT ölçütü):** gölgede RLS ve `select_v2` vardır (§8 `kurulumSql`). `authenticated` + claim `user_role=admin` (a) `user_profiles.role` düşürülmüş: `cari_finans_oku` 42501; `admin_audit_log`'dan satır sayısı **≥ 1** (pozitif kol: okuyabildiğini kanıtlar) ve okunan satırlarda finans değeri YOK; (b) `kullanici_rol` = `sales` varyantı (isteğe bağlı, §1 yol (b)). Claim `user_role=user`: `admin_audit_log` 0 satır (okuyamaz). Sabotaj S-A: politika `using (true)` olursa "user okuyamaz" kolu kırmızı.
5. **Yeni kolon otomatik gizli doğar (E1 kapanışı):** AYRI bir ifadede `alter table public.cari_finans add column iskonto numeric` (betik rollback'lidir; aynı ifadede denetim tablosunu okuyan sorgu 55006 verir), ardından canary değerli `insert`/`update`: denetim satırında `iskonto` = `{"dolu": true}`, canary hiçbir yerde yok. Sabotaj S-B kırmızı.
6. No-op UPDATE (yalnız `updated_at`) satır yazmaz (2307 kalıbı, `cari_finans` üzerinde).
7. DELETE (cari silinince CASCADE) satırında `before` gizli.
8. `cari_teminat` INSERT, UPDATE, DELETE: beş gizli kolon.
9. `cari_banka`: `banka`, `sube`, `para`, `birincil` gizli; `iban` hâlâ `TR33******************1326` (2309 korunur); 2311/2312 `row_pk` ile.
10. Maskeli yönerge hata kolları (2314 kalıbı): `acik:` (boş ad), aynı kolon iki kez, `acik`+`maske` çakışması, satırda olmayan `acik:` kolonu, `gizle:x` (artık tanımsız yönerge), `foo`: hepsi 22023; geçerli bildirim KABUL.
11. **`denetim_izi_yaz` bilinmeyen argüman (OPS ek şartı):** bilinmeyen argümanla kurulan tetik beklenen sonucu verir: `gizle:x`, `atlla:y`, `yontem:iste ` (sondaki boşluk), `yontem:foo`, `atla:` (boş ad) ilk yazımda 22023. Geçerli dört biçim (argümansız, `yontem:iste`, `atla:<kolon>`, `yontem:iste` + `atla:<kolon>`) KABUL ve eski gövdeyle AYNI satırı yazar (`yontem=BILINMIYOR` eki, atlanan kolon farkta yok).
12. Tetik envanteri (2318 yeni dize): finans tablolarında `tgfoid` ölçütüyle YALNIZ BİR denetim tetiği, fonksiyonu `denetim_izi_maskeli_yaz`; dokuz tablonun hepsinde denetim tetiği (2319 kalır).
13. FAIL-CLOSED: `admin_audit_log` reddederse `cari_finans` yazımı düşer (2315 ve 2316 kalıbı).
14. ACL ve md5: maskeli yazıcıda `public`, `anon`, `authenticated`, `service_role` EXECUTE yok; `denetim_izi_yaz` için `proacl`, `proowner`, `proconfig` M3 öncesi ve sonrası EŞİT (pg testi M3'ten önce kaydeder; gölge ACL'i prod'dakinden farklı olabileceğinden mutlak değer pinlenmez; prod'daki `{postgres=X/postgres,service_role=X/postgres}` canlı doğrulamada salt-SELECT ile bakılır) ve yeni md5 (2313).
15. Eşlik (K-9): aynı başlıklarla `cari_yetkili` (`denetim_izi_yaz`) ve `cari_finans` (maskeli) `comment` ekleri aynı biçimde.
16. K13 idempotency: M3 ikinci kez uygulanır, durum özeti değişmez.
17. Betik M3 uygulanmamışken REDDEDER (pg test kolu, §8 başı).

### Sabotaj kataloğu (before-proof; her tabloda en az bir, her biri beklenen sebepten kırmızı)

| No | Sabotaj | Beklenen kırmızı |
|---|---|---|
| S-A | Gölgede `select_v2` `using (true)`: user ya da anon okur | K17-4 "user okuyamaz" |
| S-B | Gizli kip kapanır (liste dışı kolon ham yazılır) | K17-5 yeni kolon, K17-3 canary |
| S-C | `cari_finans` tetiği `denetim_izi_yaz()`'a döner; ayrıca `denetim_izi_yaz('gizle:tutar')` ile yanlış bağlama | K17-12, K17-3; ikincisi ilk yazımda 22023 (K17-11) |
| S-D1 | Finans tetiğine `acik:blokaj_neden` eklenir | K17-3 (finans) |
| S-D2 | Teminat tetiğine `acik:aciklama` eklenir | K17-3 (teminat) |
| S-D3 | Banka tetiğine `acik:sube` eklenir; ayrı sabotaj: `maske:iban` düşer | K17-3 (banka); 2309/2310 |
| S-E | Guard `convert_from(tgargs, 'UTF8')` kullanır | Uygulama 22021 ile atomik düşer (nöbetçi kolu) |
| S-F | `geri1`'e M3'ü reddeden ön-guard eklenir | m1+m2+m3 → `geri2` → `geri1` kolu |
| S-G | `denetim_izi_yaz` bilinmeyen-argüman dalı düşer (sessiz yok sayma geri gelir) | K17-11 |
| S-H | `denetim_izi_yaz` `atla:`/`yontem:` ayrıştırması bozulur (öneki yanlış keser) | K17-11 eşlik kolu |
| S-I | Maskeli gövdeye hata yakalayıcı eklenir; `security definer` düşer | K17-13; son-guard |
| S-J | Teminat tablosuna ikinci denetim tetiği | K17-12 "yalnız bir" |

Yeni kapının kırmızı verdiği, bilerek bozulmuş girdiyle görülür; yalnız çalışma ağacında yapılır ve sha256 ile geri alınır.

Yerelde koşulacaklar (ilgili test): yeni metin testi, `erp1b-cari-proje.test.ts`, `anon-definer-yetki.test.ts`, `siparis-tetik-pg-is-akisi.test.ts`. PG davranış testi `VENTHUB_TEST_PG_URL` ister; çürütücü de yerelde koşturamadı, CI `postgres:16`.

## 9. CI

Yeni adım EKLENMEZ: mevcut "ERP-1b cari, yer ve proje davranisi testi" adımı (`siparis-tetik-pg.yml:154-156`) genişler. Gölge betik zincirin son hâlini ölçer ve M3 bu zincirin parçasıdır; ayrı adım ikinci bir şablon veritabanı demektir. `paths` süzgeci `supabase/migrations/**` içerdiğinden M3 adımı zaten tetikler; yalnız geri alma yolu eklenir (§8).

Ek ölçü: `denetim_izi_yaz` 49 canlı tetikte kullanıldığından gövde değişikliğini taşıyan her PR yalnız ERP-1b adımına güvenmez; ön-guard (§6.1) canlı tetik argümanlarını uygulama anında gramere karşı doğrular.

## 10. Okuyucu etkisi

`src/views/admin/AuditLogTableBody.tsx:46-47` `before` ve `after` kolonlarını `unknown` olarak çeker; `:248` `JsonDiffViewer` anahtarları gezer, nesne değeri `JSON.stringify` ile yazar (`src/components/admin/JsonDiffViewer.tsx:19-24`): `{"dolu":true}` olduğu gibi görünür, KIRILMAZ. Görünüm sınırı: UPDATE'te gizli kolon eski ve yeni tarafta aynı nesne olduğundan satır "değişmedi" gibi gri çizilir; değişim `<kolon>_degisti: true` satırında görünür. `resourceSearchers.ts:188-203` (`searchAudit`) yalnız `table_name`, `row_pk`, `comment` süzer ve gösterir: değer taşımaz. CSV dışa aktarım (`:121-131`) `before` ve `after`'ı hiç yazmaz. Okuyucu kodu değişmez. İsteğe bağlı iyileştirme (`_degisti`'yi alanın yanında göstermek, `dolu` için TR/EN etiket): ADMIN şeridinin alanı (`docs/roller/ADMIN.md:16`); bu işte yazılmaz.

## 11. Cetvel eşlemesi

| Cetvel | Bu işe bağı | Sonuç |
|---|---|---|
| `migration-safety-standard.md` | Atomik (INV-MIGRATION-1), 14 hane, tip ve taban maddesi, kural 13, preflight | Yıkıcı değil, ama `denetim_izi_yaz` gövdesi 49 canlı tetiği etkiler: preflight süpürme 2 (DB içi kod) bu planda ön-guard'dır (canlı tetik argümanları ve kolonları); guard şablonu E (gerçek çağrı) migration içinde yapılmaz, nedeni §6.5. Tip: değişmez. Taban: aynı gün |
| `denetim-izi-standard.md` | §1 iz düşer; §4 fail-closed; §6.1 geriye dönük satır imal edilmez; §3.1 sahip rolüyle yazım Recep kapısı; §7.1 kapsam; §8 fiyat tabloları | İz düşmeye devam eder (`dolu`, `_degisti`), fail-closed korunur, geçmiş satır sıfır. Yeni §9: **finans sınıfı** = M1 `:601` ölçütü (istemciye grant yok + restrictive yasak politikası + yalnız DEFINER RPC); bu sınıftaki tablolar `denetim_izi_maskeli_yaz` gizli kipinde denetlenir (`acik:` listesi dışı `{"dolu"}`); §8 fiyat tabloları bu sınıfta DEĞİLDİR (istemci okuyabilir, vitrin fiyatı) ve açık yazmaya devam eder: çelişki yok. §9 ayrıca `denetim_izi_yaz` bilinmeyen-argüman sözleşmesini (22023) yazar. Canlı kapı (`denetim-izi-tetik-kapisi.mjs`, KAPSAM 11 tablo) cari tabloları görmez; kapsamı ALT-310'dadır, ona not: `tgargs`'taki `acik:` listesini de sorgulamalı |
| `rls-yetki-karari-standard.md` | §1 yetki kararı `is_admin_user()`; §9 bayat rol penceresi; §10 hata kodları | Okuma politikası DEĞİŞMEZ (OPS). §9 penceresi kapanmaz; bu plan pencerenin finans değeri sızdırmasını kapatır. §10 tablosuna satır girmez: M3 RPC eklemez; tetikteki 22023 yapılandırma hatasıdır, kullanıcı girdisi değil (§10 kapsam dışı 3) |
| `legal-compliance-standard.md` §6 | Yeni yasal taahhüt sicile satır; mekanizma kaldırılırsa sicil 🔴 | Ölçüm: `src/views/legal/components/tr/{KvkkContent,PrivacyPolicyContent}.tsx` denetim izinin içeriği için taahhüt vermez (KVKK `:96` genel rol bazlı erişim; Gizlilik `:69` "erişim kayıtlarının tutulması", korunur). Yeni taahhüt yok, kaldırılan mekanizma yok: §1 sicile satır GİRMEZ. İlke §3.5 madde 6 (denetim izinde veri minimizasyonu) ile uyumludur. Hukukçu görüşünün yerine geçmez |

## 12. Riskler ve ölçülmeyenler

| Risk ya da boşluk | Durum |
|---|---|
| Eski değer kaybı kalıcıdır | Kabul (OPS kararı); Q5 |
| M1 ile M3 arasındaki pencere: M1 12:26 UTC'den beri tablolar açık | §7: sıfır ölçüldü, merge öncesi iki SELECT yeniden |
| `denetim_izi_yaz` değişikliği 49 canlı tetiği etkiler | Ön-guard (gramer ve kolon doğrulaması), K17-11 eşlik, geri alma `geri3`; taramada 49 tetiğin hiçbiri yeni 22023 yoluna düşmez |
| `create or replace` `security definer` ve `search_path`'i düşürür | A9, son-guard (`prosecdef`, `proconfig`, `proacl`), metin testi |
| `acik:` argümanları silinirse tetik eski açık kipe döner | §5.1 artık risk; üç kapı örter, ALT-310'a not |
| `acik:` listesindeki kolon sonradan düşürülürse finans yazımı 22023 ile düşer (fail-closed) | Kabul; kolon düşüren migration'ın preflight'ı tetiği de görmeli (migration-safety süpürme 2 bu tetikleri `pg_trigger`'dan okur) |
| `blokaj` ve `birincil` iki durumlu alanlardır: varsayılan `false` ve her `_degisti` bir geçiştir, yani geçiş sayısından güncel değer türetilebilir (çürütme K-7) | Bilgi: "değişti mi" yazılsın kararının doğal sonucu; bilgi olarak kayıtlı |
| Postgres sunucu günlüğü CHECK ihlalinde satır değerini yazabilir (örn. `tutar`) | ERP-1b planı `:433` a kabulü aynen geçerli, bu planın dışında |
| `cari` açık kipte: `cari.para`, `fatura_eposta`, `unvan` açık | Finans değeri değil (`fatura_eposta`: ALT-312) |
| Canlı kapı `KAPSAM` cari tabloları görmez | ALT-310 (backlog) |
| Gölge DB gerçek Supabase değil (RLS taklit, `auth.uid()` claim) | ERP-1b pg testi sınırları aynen; v2 `admin_audit_log` RLS'ini gölgeye ekler (§8) |
| Yerel PG: ALT-307 geçici PostgreSQL 17.4 kümesiyle koştu, CI `postgres:16` (ERP-1b planı §16 madde 5) | Bu çalışma kopyasında ve çürütmede yerel küme ölçülmedi; CI |
| Depo döküm kapısı R2 (`INV-DEPO-DOKUM-1`): `.sql` veri ifadesinde kişisel alan (`vergi_no`, `tckn`, `iban`, `customer_name`) dolu dize literal'i kırmızı; kapı itme öncesi iki kipte koşar (ağaç ve `--yeni-nesneler`; geçmişteki ihlalli blob'u sonradan düzeltme silmez) | K17 fixture'ı ERP-1b emsaliyle `INSERT ... SELECT` ve `pg_temp.s_sayi`/`s_iban` yardımcılarıyla, kişisel kolon öğesinde dize yok; ilk commit'ten temiz yazılır (ERP-1b planı §16 madde 11) |
| `create or replace` davranışı (ACL ve sahibin korunması) belgeden, yerelde ölçülmedi | Son-guard ve K17-14 ölçer |
| plan-challenger üçüncü tur | Yapılmadı; bu sürümden sonra |

## 13. Uygulama sırası

1. plan-challenger üçüncü tur (yalnız §5, §6, §8). 2. M3 + geri alma. 3. Gölge kurulum (`admin_audit_log` RLS), K17 ve 2311/2312/2313/2318 uyarlaması. 4. pg testi zinciri, sabotajlar, geri alma kolu. 5. Yeni metin testi, cetvel §9, eski plana düzeltme notları. 6. Yerel ilgili testler. 7. PR (`Kanban: ALT-311`, tip takibi: yok, MIGRATION satırı); ayrı küçük PR, ERP-2a'dan ÖNCE birleşir (OPS notu 15 Aralık 11:42: ERP-2a aynı tablolara dokunur). 8. Merge öncesi §7'deki iki SELECT ve §5.2 tarama sorgusu yeniden; Recep onayı (kural 13); merge sonrası aynı gün taban ve canlı salt-SELECT doğrulaması (md5, `pg_get_triggerdef`).
