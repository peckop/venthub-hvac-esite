# RLS Yetki Kararı Cetveli — bir politika "bu kullanıcı yönetici mi" sorusunu nereden okur

**Sürüm 1.1 · 2026-09-14 (§10 eklendi 2026-12-15; §1.1 ve §9 güncellendi 2026-12-25) · Şerit: ALTYAPI · Kaynak: REC-322 (REC-321 adım 1 ölçümünden çıktı); §10: ALT-307; §1.1/§9: ALT-445**

Bu cetvel tek bir soruya cevap verir: **bir RLS politikası ya da yetki yardımcısı,
uygulama rolünü (admin / moderator / user) hangi JWT talebinden okur.** Cetvel
yazılmadan önce bu sorunun yazılı tek kaynağı yoktu; iki fonksiyon iki farklı
yerden okuyordu ve hangisinin doğru olduğu yalnız birinin kod yorumunda yazıyordu.

## 1 · KURAL (tek satır)

> **Uygulama rolü kararı yalnız `public.is_admin_user()` üzerinden verilir** — `user_profiles`
> politikalarının `public.is_admin_claim()` istisnası ALT-445 ile kalkar (§1.1: artık aynı canlı karar).
> `request.jwt.claims ->> 'role'` **Postgres rolüdür** (`anon` / `authenticated` /
> `service_role`) ve **yetki kararı için okunmaz.**

### 1.1 · İSTİSNA: `user_profiles` politikaları (REC-355, karar 43, 2026-09-18)

**Kural:** yetki kararını veren fonksiyon, o kararın kullanıldığı tablonun kendisini **okuyamaz.**

`is_admin_user()` SECURITY INVOKER'dır ve JWT'de `user_role` yoksa yedek dalda `user_profiles`
okur. `user_profiles` politikaları onu çağırdığı sürece zincir kendine dönüyordu:
politika → fonksiyon → politika → **`54001 stack depth limit exceeded`**.

Ölçüm (2026-09-18, ikisi de rollback'li): canlıda claim'siz `authenticated` ile arama
`display_price → is_user_admin → user_profiles politikası → is_admin_user → …` zinciriyle 54001
verdi; gölgede claim'siz üç jeton şekli de 54001 verdi. Sonuç **kararsızdı** — aynı jeton canlıda
`super_admin` için çalışıp normal kullanıcı için patlıyordu, çünkü özyineleme ancak yedek dalın
kendi satırını `id = auth.uid()` kolundan görebildiği hâlde duruyor.

Bu yüzden `user_profiles`ın dört politikası **`is_admin_claim()`** çağırır: yalnız
`claims ->> 'user_role'` ve `claims -> 'app_metadata' ->> 'user_role'` okur, **tablo okuması
yoktur**, dolayısıyla hiçbir politikadan döngü doğuramaz. `user_metadata` burada da **yasak**
(kural 12). EXECUTE yüzeyi dardır: `PUBLIC` ve `anon` geri alınır, yalnız `authenticated` ve
`service_role`.

`is_admin_user()` **değişmedi** ve diğer tabloların mercii olarak kalır; onarımdan sonra yedek
dalının okuduğu politika artık onu çağırmadığı için o dal da döngüsüz çalışır. Aynı sebeple
`is_user_admin(uuid)` üzerinden geçen 20 politika (`coupons`, `product_prices`, `price_lists`,
`order_notes`, `order_attachments`, `inventory_movements`, `inventory_settings`) ve
`security_invoker` görünümler (`view_admin_orders`, `admin_users`,
`view_admin_uninvoiced_orders`) de döngüsüzleşir.

**Ölçülmüş takas (Recep kararı 43 ile kabul edildi):** claim'siz bir yönetici jetonu
`user_profiles` üzerinde artık yönetici sayılmaz — yalnız kendi satırını görür, silme reddedilir.
Karşılığında claim'siz normal kullanıcı hata almaz. Hook biçimli jetonlarda (bugünkü normal akış)
davranış birebir aynıdır.

**ALT-445 güncellemesi (25 Aralık 2026, migration `20261225170000_rol_yazma_sertlestirme.sql`, Recep onayıyla birleşince geçerli):** yukarıdaki
takas ve `is_admin_claim()` ayrımı **kalkar.** `is_admin_user()` jeton claim'ine bakmaz; karar canlı profilden verilir
(`panel_yonetici_kiracisi() = jwt_tenant_id()`, service_role TRUE, oturumsuz FALSE). Okuma `SECURITY DEFINER` olan
`panel_yonetici_kiracisi()` ile yapıldığı için `user_profiles` politikaları da aynı kararı çağırır ve özyineleme (54001) doğmaz;
`is_admin_claim()` bu kararın takma adıdır (ikinci karar mercii kalmaz). Hook biçimli ve claim'siz jetonlar artık aynı sonucu verir.
Davranış kanıtı: `scripts/db/alt445-golge-sinama.sql` (30 sınama) `src/__tests__/conformance/rol-yazma-pg.test.ts` içinde, CI'da
`siparis-tetik-pg.yml` zorunlu kipinde koşar.

**Kapılar:** `INV-AUTH-YETKI-DONGUSU-1` (migration metni + bu cetvel) · migration içindeki
`DO $guard$` bloğu · `scripts/db/checks/arama-davranisi.mjs` `authenticated-iddiasiz` kolu.
⚠`INV-AUTH-ROLE-2` bu sapmayı **görmez** (dedektörü `->> 'role'` arar), yani yazılı tek fren bu
bölümdür.

## 2 · NİÇİN — ölçülmüş olay

`public.jwt_role()` şunu yapıyordu:

```sql
SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'role'
```

Supabase'de bu talep Postgres rolünü taşır. Dolayısıyla
`jwt_role() IN ('admin','moderator')` biçimindeki bir koşul **normal bir kullanıcı
için hiçbir zaman doğru olmaz.** `public.is_admin_user()` ise doğru kaynağı okur:

```sql
user_role := COALESCE(claims ->> 'user_role', claims -> 'app_metadata' ->> 'user_role')
-- `user_metadata` BİLEREK YOK: kullanıcı onu yazabilir (CLAUDE.md kural 12).
```

**Ölçüm (2026-09-13, canlı, salt-okuma):** depoda `jwt_role` geçen 21 dosya (18'i
migration); canlıda `jwt_role()` **çağıran politika 0**; aynı kalıbı satır içi
taşıyan politika **3** (`storage.objects`, hepsi `roles = {public}`).

## 3 · ⚠ASIL DERS: "uyuyan kapı" — yazıldığı gün değil, başka bir işin yan etkisiyle açılır

Üç politika bugün zararsızdı çünkü koşulları asla doğru olmuyordu. Ama
`roles = {public}` demek **`anon` dahil tüm roller** demektir. Biri ileride JWT'ye
özel bir `role` talebi eklerse (custom access token hook ile mümkün), o üç politika
**aynı anda canlanır** ve oturum açmamış kullanıcıyı da kapsayan bir yazma/silme
yolu açar.

**Sınıf adı: "yeşil görünen ölü kapı."** Ölü bir politika yalnız yer kaplamaz;
**şartlı bir bomba** bırakır. Bu yüzden kural şudur: *bir politika hiçbir şey
vermiyorsa kaldırılır, "zararsız" diye bırakılmaz.*

## 4 · AYNI AD, FARKLI TABLO — silmeden önce şema/tablo yazılır

REC-322 uygulanırken ölçülen tuzak: `product_images_insert_admin`,
`product_images_update_admin`, `product_images_delete_admin` adları **iki farklı
tabloda** yaşıyor.

| Tablo | Durum | Kim yazdı |
|---|---|---|
| `storage.objects` | **ölü** (`roles={public}`, koşul asla doğru değil) | `20250908_storage_product_images.sql` |
| `public.product_images` | **çalışıyor** | `20250909_product_images_rls_reset.sql`, sonra 20260119 / 20260120 / 20260224 |

→ **Kural:** `DROP POLICY` ifadesi **daima** şema ve tabloyla yazılır. Yalnız
politika adına dayanan bir silme, aynı adı taşıyan çalışan bir politikayı siler.
Bu, "ad ölçüt değildir" dersinin RLS'teki hâlidir.

## 5 · FONKSİYON EMEKLİ EDİLİRKEN `CASCADE` YAZILMAZ

`drop function ... cascade` bağlı politikaları da **sessizce** siler. `cascade`
olmadan ise bağımlılık varsa migration **kırmızı yanar**.

→ **Kural:** bir yetki yardımcısı emekli edilirken `cascade` **kullanılmaz.**
Böylece "canlıda çağıran yok" varsayımı yanlışsa sonuç **sessiz yetki kaybı değil,
gürültülü hata** olur. Ölçüme güvenmek yerine **ölçüm yanlışsa kapanan** bir yol
seçilir (fail-closed).

## 5.1 · ⭐DÖRT YAZIM ARANIR — tek yazımı aramak ölçüm değildir

JWT'den `role` talebini okumanın **en az dört** yazımı var. Kapının ilk hâli yalnız
ikisini arıyordu ve Supabase'in **en yaygın kısayolu** sessizce geçiyordu:

| # | Yazım | Durum |
|---|---|---|
| 1 | `current_setting('request.jwt.claims', …)::jsonb ->> 'role'` | aranıyordu |
| 2 | `… jwt.claims ->> 'role'` | aranıyordu |
| 3 | **`auth.jwt() ->> 'role'`** | **kaçıyordu** — depoda gerçek örneği var |
| 4 | **`current_setting('request.jwt.claim.role', …)`** (eski tekil GUC) | **kaçıyordu** |

→ **Kural:** bu sınıfta bir ölçüm yaparken **dört yazım da ayrı ayrı aranır.** Bu,
projedeki *"çağıranı yok iddiası dört kalıbı arar"* dersinin RLS'teki karşılığıdır.

## 5.2 · ⚠EN DERİN KÖR NOKTA: dinamik politika + ikilenmiş tırnak

Bazı migration'lar politikayı **dinamik** üretiyor — ifadeyi bir **metin** olarak bir
yardımcıya veriyor:

```sql
perform public._create_select_policy_if_absent(
  'public','inventory_movements','p_admin_read_inventory',
  'auth.jwt() ->> ''role'' = ''admin'''   -- ⚠tırnaklar İKİLENMİŞ
);
```

SQL metin literalinde tırnak **ikilenir**, yani desen ham metinde `->> ''role''`
olarak görünür ve tek tırnak arayan bir ölçüm onu **görmez.**

⭐**Bu, iki bağımsız ölçümün aynı kör noktayı paylaşmasına örnektir:** bağımsız çürütme
dosyayı buldu, ama **benim ilk ölçümüm de 0 demişti** ve sebebi ben ölçtüm. *İki
bağımsız ölçümün aynı sonucu vermesi, ikisi de aynı kör noktayı paylaşıyorsa
doğrulama değildir.*

→ **Kural:** migration metni ölçülürken **iki normalizasyon** yapılır: yorumlar
çıkarılır **ve** ikilenmiş tırnaklar düzleştirilir.

## 5.3 · ⚠GEREKÇE DÜZELTMESİ — gerçek yükleme yolu `service_role`

İlk yazımda "üç politikayı kaldırmak işlev kaybı üretmez çünkü
`product_images_*_tenant` politikaları taşıyor" demiştim. **Bu gerekçe yanlış
temellendirilmişti.** Bağımsız çürütmede ölçüldü: `product-images` kovasına yazan
kod yolu `src/` altında **yok**; gerçek yükleme iki toplu betikte ve
**`SUPABASE_SERVICE_ROLE_KEY`** ile yapılıyor. O rolde `bypassrls = true`, yani
**hiçbir RLS politikası değerlendirilmiyor** — ne eski admin üçlüsü, ne yeni tenant
üçlüsü.

**Sonuç değişmiyor** (kaldırmak güvenli, hatta daha kuvvetli gerekçeyle: o politikalar
zaten hiçbir akışta kullanılmıyor), ama **gerekçe** düzeltildi. Bir hükmü doğru
sebeple vermek, doğru hükmü yanlış sebeple vermekten farklıdır: yanlış sebep bir
sonraki kararda yanlış yere götürür.

## 6 · KAPI VE SINIRI (adıyla)

**Kapı:** `INV-AUTH-ROLE-2` — `src/__tests__/conformance/rls-yetki-karari.test.ts`.
Hiçbir migration ifadesinde `jwt.claims ->> 'role'` kalıbının **yetki kararı olarak**
geçmemesini arar.

⚠**Kapının ölçüm yüzeyi `supabase/migrations/*.sql` METNİDİR, canlı veritabanı
DEĞİL.** CI'da veritabanı kimliği yok. Yani bu kapı "depoya yeni bir yanlış politika
girmesin" der; **"canlıda yanlış politika yok" DEMEZ.** Canlı taraf ancak elle,
salt-okuma bir `pg_policies` sorgusuyla ölçülür ve o ölçüm bu kapının kapsamı
dışındadır.

## 7 · BORÇ SATIRININ SINIFI — "canlı temiz" borcu KAPATMAZ, SINIFINI değiştirir

Borç defteri (`docs/rls-yetki-karari-borc-ilani.json`) **depo metnini** ölçer; canlı
veritabanı **başka bir yüzeydir** (§6). Bu yüzden canlıda temiz çıkan bir kalemin
satırı defterden **SİLİNMEZ**: silmek kapının bayatlık kolunu (R2) kırmızı yakar ve
dahası kapıyı o dosya için **KÖR** bırakır — silinen ad, kaçak taramasından boşuna
muaf kalır.

Doğru hareket satırı silmek değil, **sınıfını** değiştirmektir. İki sınıf vardır:

| Sınıf | Ne demek | Kapanma yolu |
|---|---|---|
| `ACIK-BORC` | Desen depo metninde duruyor **ve** canlıda yürürlükte. | Düzeltici migration. |
| `TARIHSEL-ILAN` | Desen depo metninde duruyor (tarihsel migration dosyası asla değişmez) ama canlıda yürürlükte **değil**. | Yapılacak bir şey yok; satır yalnız kapıyı kör bırakmamak için durur. |

⚠**`TARIHSEL-ILAN` bir ilan değil bir ÖLÇÜM SONUCUDUR.** Kapının **R4** kolu bu sınıfın
`canli_durumu` alanında `CANLIDA TEMIZ` ibaresini arar; ölçüm yapılmadan sınıf verilemez.
R4'ün sınırı da adıyla yazılı: kol **ölçümün yapıldığı İDDİASINI** ölçer, canlıyı ölçmez
(CI'da kimlik yok) — canlı kanıt ayrı bir belgede durur (`canli_olcum_kaydi` alanı).

## 8 · CANLI ÖLÇÜM YAPILDI (2026-09-14, REC-335)

Recep 2026-09-14'te prod veritabanına salt-okuma izni verdi ve altı borcun tamamı
canlıda ölçüldü: **altısı da `TARIHSEL-ILAN`.** Tam tablo ve yöntem:
`docs/audits/rec335-rls-yetki-borclari-canli-olcum-2026-09-14.md`.

§7'nin önceki hâlinde "ölçülmedi" diye duran iki madde şöyle kapandı:

- **Üç depo politikasının çelişkisi çözüldü:** `storage.objects` üzerinde
  `product_images_insert_admin` / `_update_admin` / `_delete_admin` adlı politika
  **YOKTUR.** Aynı adlardan yalnız `product_images_update_admin`, `public.product_images`
  tablosunda ayaktadır ve gövdesi `user_profiles.role` okur — JWT talebi okumaz. Yani
  2026-09-13 ölçümü **tablo ayırt etmeden ada bakmış**: §4'ün dersi (aynı ad farklı tablo)
  bu kez bir silme tuzağı değil bir **ölçüm** tuzağı olarak işledi.
- **"Bu iş bir şey değiştirdi mi" sorusu cevaplandı: hayır.** REC-322 migration'ının üç
  `drop policy if exists` satırı var olmayan politikaları düşürmeye çalıştı ve sessizce
  geçti. `IF EXISTS` fail-closed niyetiyle **doğru** yazılmıştı; yanlış olan, geçmenin
  değişiklik kanıtı sayılmasıydı.

⚠Hâlâ ölçülmemiş olan: **canlı token denemesi.** Yukarıdaki hüküm `pg_policies` ve
`pg_proc` katalog okumasına dayanır, gerçek bir `anon` / `authenticated` token'ıyla
`select` denemesine dayanmaz. ⛔`service_role` ile yapılan deneme **kanıt sayılmaz** —
o rolde `bypassrls = true`, yani politikalar hiç değerlendirilmez.

⚠Bir yardımcıyı **çağırmak**, doğru kaynağı **okumak** demek değildir: bir politikanın
`is_admin_user()` çağırması tek başına yeşil hükmü vermez, çünkü karar o fonksiyonun
içinde verilir. O yüzden karar mercii hâline gelmiş yardımcıların **tam gövdesi** ayrı
okundu. `is_admin_user` yalnız `claims ->> 'user_role'` ve `app_metadata ->> 'user_role'`
dallarını okuyor, `user_metadata`'yı bilerek okumuyor (CLAUDE.md kural 12).

## 9 · BAYAT ROL: `is_admin_user()` token'dan okur (ALT-74 hükmü, 2026-10-12)

Otomatik güvenlik taraması (12 Ekim) `is_admin_user()` için "rol JWT claim'inden okunuyor, `user_profiles`
ile karşılaştırılmıyor; rolü düşürülen kullanıcının eski oturumu token süresi dolana kadar yetkili kalır"
dedi. **Hüküm: mekanizma gerçek, bugünkü zarar sıfır, sınıf `ilk satıştan önce`.**

| Soru | Ölçüm (2026-10-12, canlı salt okuma + kaynak) |
|---|---|
| Fonksiyon neyi okuyor? | Önce `claims ->> 'user_role'`, sonra `app_metadata ->> 'user_role'` (access-token hook'u token üretirken yazar); claim yoksa (tetik/betik bağlamı) `user_profiles`. Canlı gövde `20260818081500_role_source_single_authority.sql` ile aynı. Claim VARSA tabloya bakılmaz. |
| Kim getirdi? | Karar 95 / #1852 değil. Bu davranış T047'den (18 Ağustos) beri; #1852 yalnız 16 politikayı bu fonksiyona bağladı. |
| Bayat pencere ne kadar? | Rolün düşürüldüğü an ile kullanıcının access token'ının süresi dolması arası. Süre ölçülmedi (`supabase/config.toml`'da `jwt_expiry` satırı yok; Supabase varsayılanı 1 saattir, proje ayarı panelden okunmalı). Token yenilenince hook yeniden koşar ve yeni rol claim'e girer. |
| Oturum iptal yolu var mı? | Hayır. Uygulamadaki rol değiştirme yolu: yönetim paneli toplu "Rol Değiştir" → `setUserAdminRole` (`src/config/admin.ts`) → `set_user_admin_role` RPC'si (DEFINER; kapı: çağıranın `user_profiles` rolü admin/super_admin, tablodan okunur). RPC yalnız `user_profiles` satırını yazar; `auth.sessions` temizliği ya da `signOut` yok (`git grep`, migrations + src + functions: 0). |
| Bugünkü zarar? | Yok: `user_profiles` dağılımı `super_admin` 2, `user` 1; `admin`, `moderator`, `warehouse` 0. Düşürülecek rolü taşıyan hesap yok. |

**Kapanış seçenekleri (kazanç / bedel):**

| Seçenek | Kazanç | Bedel |
|---|---|---|
| A · Rolü düşürürken aynı anda o kullanıcının oturumları kapatılır: ya elle prosedür (Supabase panelinden oturum kapatma), ya `set_user_admin_role` gövdesine `auth.sessions` temizliği eklenir | Pencere token ömrünün tamamından "yenileme anına" iner (refresh token da iptal edilirse yeni token alınamaz) | Elle prosedür unutulabilir; gövdeye eklemek migration'dır (kural 13, Recep onayı) ve DEFINER fonksiyonun `auth` şemasına yazma yetkisini sorgulatır |
| B · Kısa token ömrü (panel ayarı) | Pencere token ömrüyle sınırlı, kod değişmez | Daha sık yenileme; ayar paneldedir (OPS), repoda izi yok |
| C · Kritik yazmalarda tabloyla çift kontrol (fonksiyonu `user_profiles`'a her çağrıda da bakar hâle getirmek) | Pencere 0 | Fonksiyonun güven duruşu değişir (`20260818081500` migration notundaki W2 / plan §7 E2 ayrı kararı), her RLS değerlendirmesinde ek okuma, migration = kural 13 (Recep onayı) |

**Öneri:** A'nın elle prosedürü şimdi (bugün rolü düşürülecek hesap yok, prosedür yazılı dursun); gövdeye ekleme ve C çok
kiracılı faz ile birlikte (kural 12, Faz 2 PARK). B yalnız Recep isterse.

**Yan bulgu (hüküm yok, bilgi):** `set_user_role(uuid, text)` DEFINER ve gövdesinde HİÇ yetki kapısı yok; yalnız ACL
koruyor (canlı ölçüm: EXECUTE yalnız `postgres` ve `service_role`; `anon` ve `authenticated` false). Bugün kapalı;
bir `GRANT` ya da `CREATE OR REPLACE` ile ACL sıfırlanırsa kapı gövdede yok. Gövdeye kapı eklenmesi ADMIN/ALTYAPI işi.

**Aynı taramanın üç DEFINER fonksiyonu (canlı gövdeler okundu):**

- `adjust_stock` (iki imza): kapıyı `user_profiles.role`'den **tablodan** okur (bayat değil); rol listesinde `warehouse` ve
  `moderator` var; `UPDATE products` kiracı süzgeçsiz (`id` ile). Tek kiracıda etki yok.
- `admin_list_all_users`: kapı `user_profiles` tablosundan; listede `moderator` var ve `auth.users` e-postalarını
  döndürür, kiracı süzgeci yok. Moderatör rolü bugün 0 hesapta; karar 95'in (moderatör satın alma maliyetini görmez) kişisel
  veri karşılığı sorulacak: moderatör tüm kullanıcı e-postalarını görmeli mi (ADMIN/Recep kararı).
- `anonymize_user_personal_data`: kapısı `is_admin_user()` (bu bölümün bayat pencereli kaynağı), `p_user_id` için
  kiracı denetimi yok; silme/anonimleştirme geri alınamaz. Tek kiracıda yönetici zaten tüm veriyi yönetir; ikinci kiracı
  geldiği gün kiracılar arası silme riski doğar → Faz 2 (çok kiracı) işi, `ilk satıştan önce` değil.
  **ALT-355 (22 Aralık 2026, migration `20261222160000_alt355_anonymize_kiraci_kapisi.sql`, Recep onayıyla birleşince geçerli):**
  kiracı kapısı eklendi (hedef kullanıcının profili ya da herhangi bir tenant_id taşıyan verisi başka kiracıdaysa `forbidden`; profilsiz kullanıcının
  projesi varsa kiracısı bilinemez, `forbidden`), talep eşleşme kapısı ve satır süzgeçleri eklendi; gölge sınaması (17 kol + 7 mutant) PR yorumunda; sınama betiği depoda değildir, depo döküm kapısı R2 kişisel alanlı INSERT içeren .sql'i reddeder (OPS kararı bekliyor).
  Kalan sınır: `service_role` çağrısında kiracı her zaman varsayılan kiracıdır (claim yok); çok kiracılı service_role için çağıran sunucu kodu kiracıyı
  açıkça doğrulamalıdır (Faz 2, ayrı kayıt). `user_projects`'te `tenant_id` kolonu yok.

**ALT-445 (25 Aralık 2026, `20261225170000_rol_yazma_sertlestirme.sql`, Recep onayıyla birleşince geçerli):** yukarıdaki bayat pencere
seçenek C ile kapanır: `is_admin_user()` token claim'i yerine canlı profili okur, rol düşürülen hesap bir sonraki sorguda yönetici sayılmaz
(oturum iptali gerekmez). Aynı migration `user_profiles` doğrudan yazma yetkisini `anon` ve `authenticated`'dan alır (yazma yalnız
`SECURITY DEFINER` işlevler ve service_role), `enforce_role_change` aktörün canlı rolünü denetler, son super_admin'in silinmesini
engelleyen tetik ekler ve `set_user_admin_role`'u tek denetim satırına indirir. Geri alma: `scripts/db/geri-alma/20261225170000_rol_yazma_sertlestirme.geri-al.sql`.

⚠Bu bölüm **ölçüm ve hüküm**dür; 12 Ekim ölçümü sırasında hiçbir fonksiyon değiştirilmedi (değişiklik ALT-445'te, yukarıda). Değişiklik gerektiren seçenekler (C ve üç fonksiyonun
rol listesi/kiracı süzgeci) migration olduğundan kural 13 ve karar sahibi Recep/ADMIN'dir.

## 10 · RPC HATA KODLARI — istemcinin ayırt edebileceği yedi SQLSTATE (ALT-307 ERP-1b, 2026-12-15)

**Cetvel sahibi: ALTYAPI.** Yetki kapısı olan DEFINER RPC'ler (ERP-1b: `cari_finans_*`, `cari_banka_*`, `cari_teminat_*`, `cari_blokaj_mi`,
`cari_risk_ozet_oku`, `cari_kimlik_oku`; kaynak: `supabase/migrations/20261215130000_erp1b_cari_proje_yer.sql`) hata iletisini değil
**SQLSTATE'i** sözleşme sayar: istemci kodu iletiye bakmaz, kodla dallanır. Yeni bir ERP RPC'si bu tablodaki anlamların dışında bir
anlam yüklemeden önce tabloya satır eklenir (aynı SQLSTATE'e ikinci bir anlam yüklemek aşağıdaki 40001 çakışmasının sebebidir).

**RPC içindeki denetim sırası (her RPC aynı sırayı izler):** kiracı çözülür (42501) → kapı (42501) → argüman, önce zorunlu NULL (22004)
sonra değer (22023) → veri (P0002 ya da 40001). Kapı argümandan ÖNCE olduğu için yetkisiz çağıran, argüman hatasından kuralın
varlığını öğrenemez.

| SQLSTATE | Anlam | Kim fırlatır | İstemcinin yapması gereken |
|---|---|---|---|
| `42501` | Yetki yok ya da kiracı çözülemedi (oturumsuz, kiracısız, modül/eylem yetkisi eksik, yabancı kiracı) | Her RPC'nin ilk iki adımı; ağaç tetiği kiracı kapısı | "Yetkiniz yok" iletisi; yeniden denemez, yetki kararı değişmeden sonuç değişmez |
| `22023` | Geçersiz argüman DEĞERİ (negatif vade, tanımsız ödeme türü, aralık dışı limit, boş ya da çok uzun metin, geçersiz IBAN) | RPC içi doğrulama (CHECK'in aynası; ihlal veritabanı günlüğüne satır dökmeden bu kodla döner) | Alan hatası olarak gösterir; kullanıcı değeri düzeltir |
| `22004` | Zorunlu argüman NULL (`p_beklenen`, `p_blokaj`, `p_cari_id`...) | RPC içi doğrulama | Programlama hatasıdır (form zorunlu alanı vermemiş): kullanıcıya genel hata gösterilir, hata günlüğüne yazılır |
| `P0002` | Yazma ya da silme hedefi bu kiracıda YOK (olmayan kimlik ile başka kiracının kimliği AYNI kodu alır; varlık sızdırılmaz) | Yazma ve silme RPC'leri | "Kayıt bulunamadı"; listeyi yeniler. **Okuma RPC'leri bu kodu fırlatmaz:** yabancı ya da olmayan kimlik okumada 0 satır, `cari_blokaj_mi`'de NULL döner |
| `40001` | İyimser kilit: `p_beklenen` (milisaniyeye kırpılmış `updated_at`) satırın güncel değeriyle uyuşmuyor, yani aynı kayıt arada değişti | Finans, banka ve teminat yazma RPC'leri (`for update` satır kilidiyle) | Kaydı **yeniden okur**, kullanıcıya "başkası değiştirdi" der; otomatik tekrar YOK (tekrar, başkasının yazısını ezerdi) |
| `23505` | Tekillik ihlali: kayıt kodu kopyası, `cari.kullanici_id` kiracıda ikinci cari, birincil banka ya da yetkili yarışı | Tablo kısıtı (RPC çevirmez) | Yeniden okuyup dener (RPC çevirmez) |
| `23514` | CHECK ya da tetik kuralı: kod değiştirilemez, kod 9 haneyi aştı, cari/yer ağacında döngü, proje `kazanildi` durumundan çıkış, bağlı kullanıcı bu kiracıda değil | Tetikler (`erp_kod_tetigi`, `erp_agac_dongu_kapisi`, `erp_proje_durum_tetigi`, `erp_kullanici_kiraci_kapisi`) ve CHECK'ler | Kuralı ileti metnine bakmadan kullanıcıya "bu işlem kurala aykırı" olarak gösterir; ileti yalnız Sentry içindir |

**⚠40001 ÇAKIŞMASI (açık yazılır):** `maliyet_yenile` (`denetim-izi-standard.md` "Yarım yenileme yok" satırı) AYNI SQLSTATE'i başka anlamda
kullanır: "yazılan satır sayısı beklenenden az, TÜM parti geri alındı". İki anlam bugün **hangi RPC çağrıldığına göre** ayrışır, ileti metnine
göre değil: `maliyet_yenile`'de 40001 = parti geri alındı (hiçbir satır yazılmadı); cari yazmalarında 40001 = belirteç bayat, önce yeniden
oku, aynı yükü körlemesine tekrarlama. İki anlam tek bir ortak yakalayıcıda birleştirilmez; istemci hata ayıklayıcısı RPC adıyla dallanır.
Üçüncü bir 40001 anlamı gerekirse önce bu çakışma çözülür (ör. cari yazmalarına özel bir kod, yeni bir kod yükleme = bu tablonun güncellenmesi).

**Kapsam dışı (adıyla):** (1) `P0001` migration zamanı nöbetçisinin kodudur (`erp1b guard: ...`); istemci hiç görmez. (2) Tablo yolundaki
`23503` (bileşik FK) ve `23502` (NOT NULL) istemci yazma yolunun hatalarıdır, RPC sözleşmesi değil. (3) Bu tablo yalnız ERP-1b RPC'lerini
ve `maliyet_yenile` çakışmasını ölçer; diğer RPC'lerin (`katalog_yukle`, `submit_contact_message` vb.) kod kümesi bu cetvele KARIŞTIRILMADI.
(4) Tablonun doğruluk ölçüsü gölge betiğidir (`scripts/db/checks/erp1b_cari_proje.sql`, "HATA <sqlstate>" kolları); bu bölüm metindir, çalıştırılan
şey betiktir.
