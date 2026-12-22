# KURALLAR: URUN

> Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`); elle düzenleme. Rol kartı: `docs/roller/URUN.md`. K = tam listedeki madde no; gerekçeli tam metin: `docs/standards/gelistirme-kurallari-tam-liste.md`.

## Departmana özgü iş kuralları (OPS-168)
1. **Servis katmanında DI (Mutlak Kural 2).** `src/lib/services/*` fonksiyonu ilk parametre `supabase` alır, modül düzeyi client yok; her yeni servis için sahte fetch ile süzgeç/hata yolu testi yazılır. Olay: URN-135'te `sessizFanKodlari.service.ts` bu desenle yazıldı, ilk yazımda status/silinmiş süzgeci testle sabitlendi.
2. **Fiyat görünmüyorsa şemada da yok.** Yapısal veride `offers` yalnız vitrinde görünen geçerli fiyat için; teklif kipinde, fiyatsız ya da karışık ailede `ProductGroup/Product/hasVariant/offers` yazılmaz, `CollectionPage` + `ItemList` yazılır; `price: 0`, uydurma `review/aggregateRating` yasak. Olay: REC-111 (80 ürün adresinin 72'sinde gerçek fiyat yayınlandı) ve URN-138 (Search Console KRİTİK, 47 aile / 441 varyant). Konum yolu (`BreadcrumbList`) tek kalıptır: `urun-yapisal-veri-standard.md` §4a (URN-164); yeni sayfa türü `konumYoluJsonLd` dışında kırıntı üretmez, yayından sonra `scripts/seo/konum-yolu-olc.mjs` ile ölçülür.
3. **`sku` ve model kodu yayınlanmaz kuralı: `INV-SKU-GORUNMEZ-1`.** Varyant SKU'su okunan yer tek modülde kalır; sayfa bileşeninde `variants.map(v => v.sku)` yazılmaz. Olay: URN-135 aile metni ilk sürümü bu kapıyı (bos-sku-render K6) kırmızı verdi.
4. **Ses ve performans sayısı koşulsuz yazılmaz.** Vitrinde dB(A) gibi bir sayı yalnız tek üreticiden (`sesEtiketi`: değer · kademe · ölçüm noktası · mesafe) çıkar; metin dosyasındaki sayı elle yazılmaz, veriden doldurulur. Olay: Design metninde katalogda olmayan 10 ifade vardı, bağımsız doğrulama buldu (URN-135).
5. **İstemci demetine ham veri girmez.** `'use client'` bileşenin import kapanışına büyük veri dosyası ya da veri modülü sokulmaz; veri sunucuda hesaplanıp küçük string/prop olarak geçer; her yeni veri modülü için kapanış testi yazılır. Olay: kategori sayfasına 54 KB veri JSON'u sızdı, doğrulayıcı yakaladı (URN-135, `sesEtiketi.ts` ayrıldı).
6. **Vitrin metni sırası: Design → KATALOG kaynak doğrulaması → ÜRÜN uygulaması (O8).** Katalogda yoksa yazılmaz; düzeltilmiş tek metin kaynağı dosyası tutulur, uygulayıcı oradan okur. Olay: URN-135 (metin md dosyası, yer tutucular veriden).
7. **Migration'lı PR yalnız bu pencerede Recep onayıyla birleşir (Mutlak Kural 13); adres şeması değişikliği tek başına Recep'e sorulur.** Olay: URN-85 (#1802, #1853) migration'ları Recep onayıyla bu pencereden birleşti. Birleşen PR canlıya çıktı sayılmaz; canlı sayfa ölçülür.
8. **Alt ajan görevine dizin ve dal yazılır, rapor "hangi dizinde, hangi dalda" der; müdür push öncesi `git status`/`git log` ile doğrular; kart açılışı ve kapanışı kanıtla belgelenir.** Bellek düşükken paylaşılan tek kurulu worktree'de iki iş yürütülmez. Olay: URN-138 uygulayıcısı kodu yanlış ağaçta yazdı, yama taşındı. Aynı push öncesi kontrolün parçası: yeni dosya eklenen PR'da `git check-ignore -v <yol>` koşulur (yoksayılan dosya `git add` ile sessizce düşer); olay: URN-157 eşleştirme tablosu #2475'te birleşti, `.gitignore` `*.txt` yeni-site-adresleri.txt dosyasını tutmadı, düzeltme #2476 ile ayrı PR'a kaldı (`git add -f`). 400 satırdan büyük üretilmiş tabloyu yazan müdür kendi okumasıyla onaylamaz: PR'dan önce `urun-dogrulayici` satır sayımını, tekilliği, hedef çözümünü ve README/defterdeki sayıların üreticinin `sayim.json`'uyla aynı olduğunu ölçer; rapor kart notuna girer. Olay: URN-181 (#2856) tablosu 3 kez yeniden üretildi, sayılar README, defter ve PR gövdesinde bayat kaldı (URN-184 öz-değerlendirme, URN-185). Kart kapanışı ve önceki çalışma da belgelenir: kart açılırken `node scripts/arac/onceki-calisma.cjs "<emrin ayırt edici terimleri>"` koşulur ve çıktısı `ÖNCEKİ ÇALIŞMA:` satırına girer (Kanban, git, dosya, defter, sage, Linear); aracın bulduğu her aday okunur, ilgisizse nedeni yazılır; "yok" yalnız araç çıktısıyla yazılır. `defter:<ad>` etiketli kart kapanırken `node scripts/hijyen/defter-kartlari.cjs <ad> --yaz` koşulur ve defterin "Son doğrulama" tarihi tazelenir. Kart kendi BİTİŞ ölçütü dışında bir kanıtla (vekil kanıt) kapanıyorsa kapanış notu bunu ve karşılanmayan maddeyi açıkça yazar; Done notsuz olmaz. Olay: URN-163'ün defter yenileme maddesi 28 gün yapılmadı ve kart vekil kanıtla kapandı; URN-183'te önceki çalışma yalnız Kanban'da arandı, karar zaten #2874'teydi (URN-184 öz-değerlendirme, OPS onayı 11 Aralık, URN-186). Yığın PR'da her birleştirmeden sonra sıradaki PR'ın tabanı master'a çevrilir (taban dalı birleşip silinince yığılı PR kapanır): `gh api -X PATCH repos/<repo>/pulls/<N> -F base=master`, sonra güncel master dala `git merge origin/master` ile alınır ve tek push yapılır; olay: #3110 taban dalı #3109 birleşince kapandı, #3119 ile yeniden açıldı. `lib/katalog/sayfa/` ya da `(vitrin)` altına dokunan PR'da `lib/katalog/sayfa/kaynak-bekcisi.test.ts` değişen testlerle birlikte yerelde koşulur ve PR gövdesindeki yerel test listesinde yazılıdır (sayfa dosyasına sabit dize girmez, etiket ve bayraklar `lib/katalog/sayfa/tur.ts` gibi tablolarda durur); olay: #3057 ve #3123'te bekçi yalnız CI'da kırmızı çıktı (URN-253 öz-değerlendirme, OPS onayı 21 Aralık). Vitrin sayfası kod öncesi TAM ŞARTNAMEYLE yapılır (cetvel `docs/standards/yeni-site-sayfa-yapim-standard.md` S3, S9-S13, OPS-786): şartname (TASARIM çıkarır, prototipten satır numaralı tam döküm) kartta olmadan sayfa dilimi açılmaz; PR gövdesinde `Şartname: <kart> · satırlar: n-m` ve kapsam dışı satırlar için `bu PR'da değil: <satır no> (sahibi, kart)` yazılır; sayfanın son PR'ında `Kalan satır: yok`; dilimlense de tüm satırlar kodlanmadan ölçüm istenmez; kabul tek yan yana ölçümdür ve onu TASARIM yazar, fark sıfır değilse kart kapanmaz; sayfa kartları `vitrin-sayfa` etiketi taşır; olay: markalar sayfası (#3115) prototipe benzemedi, sayfalar parça parça ilerledi (OPS-786, 21 Aralık).

Genel kurallardan sona alınan: Mevcut OPS-104 "S:0 ayrı sayılır" ve HRT-46 içerik kuralları aynen kalır. K19 ve K20 (3D) 3D departmanına taşındı.

## Genel kurallar

- K1 Plan önce: Değişiklikten önce plan çıkar, onay al; plan kendisini hangi cetvelin yönettiğini söyler (dosya adı ya da açıkça "cetvel yok").
- K2 Tip güvenliği: `any` yasak, strict TypeScript.
- K7 i18n: Kullanıcıya görünen her metin sözlük dosyalarından gelir.
- K9 MVVM/Gateway: UI bileşeni ham veri çekmez (fetch/supabase); veri Gateway kancalarından gelir.
- K10 Design token: Arbitrary Tailwind değeri yasak; değerler `tokens.js`'ten, renk HEX değil CSS custom property (HSL).
- K11 content-auto: Sayfa altı ağır bileşenlerde `.content-auto` zorunlu.
- K12 focus-visible: Etkileşimli elemanlarda `focus:` değil `focus-visible:`.
- K13 Typography prose: Yasal ve bilgi merkezi metin sayfalarında `prose dark:prose-invert max-w-prose` sarmalayıcısı.
- K14 Suspense sınırı: `useSearchParams` kullanan her bileşen `<Suspense fallback={<Skeleton />}>` ile sarılır (sınır yalnız o uç bileşeni sarar).
- K15 Önbellek anahtarı: dil: `unstable_cache` anahtar dizisine aktif dil kodu (`lang`) eklenir.
- K16 ISR + webhook: Statik vitrinde görünen her tablonun DB tetiği VE webhook handler dalı olur; HMAC geçince `revalidatePath`/`revalidateTag`; secret yoksa fail-closed (cetvel: `rendering-cache-standard.md` §3).
- K17 Hreflang: Sitemap ve dinamik rotalarda TR/EN `alternates.languages` saf TypeScript ile üretilir; istemci hook'u yok.
- K21 React Compiler (geçiş, uyarı): Basit bileşende manuel `useMemo`/`useCallback` kısıtlı; Gateway viewmodel ve Provider'lar muaf.
- K22 React.cache (geçiş, katı): RSC ağacında tekrarlanabilen Supabase sorguları `React.cache()` ile tekilleştirilir.
- K27 Feature flag / RSC: Server Component'ta `getTenantConfig()`, Client Component'ta `useTenant()`; RSC'de client hook yok.
- K28 Önbellek anahtarı: tenant: `unstable_cache`/`revalidateTag` anahtarına `tenantId` de girer (`['key', lang, tenantId]`).

## Recep'e mesaj kuralları (ayrıntı; yöneten metin `~/.claude/output-styles/recep.md`)
- Durum mesajı TEK TABLO: `| No: Kanban numarası · karar no | İş | Durum | Önerim | Sorumlu | Sırada |`; onay bekleyenler en üst satırlardır, ayrı tablo yok. Recep'e giden durum cevabı tek tablodur.
- (OPS hariç) tabloya yalnız KENDİ kartların girer; çok departmanlı genel resmi OPS verir; çok elzemse tablo dışında tek cümle hatırlat.
- (OPS hariç) Başka pencereden (OPS dahil) gelen mesajla açılan turda cevap o pencereye SendMessage ile gider, Recep'e ANLATILMAZ; Recep'e görünen metin tek cümle, yalnız kendi kartın (değişen yoksa tablo yok). OPS Recep'e filo durumunu konsolide tabloyla kendisi verir.
- (OPS hariç) Değişen yoksa tablo yok: Recep "devam et" dediğinde ya da durum sorduğunda son rapordan beri kartında değişen yoksa cevap TEK cümledir; bekleyen kartlar her cevapta yeniden dökülmez, tabloya yalnız durumu değişen ya da Recep'in adıyla sorduğu kart girer. İşi kalmayan departman bunu Recep'e değil OPS'a yazar. Recep başka bir departmanı ya da genel durumu sorarsa cevap tek cümle: "Bunu OPS'a iletiyorum, OPS sana toplu durumu verecek".
- İşin başkasını bekliyorsa Sorumlu yine "ben" kalır, Sırada sütununa "<DEPARTMAN ADI> işini bekliyor" yaz (bekleyen departmanın adı yazılır, "başka departman" denmez; departman değilse neyi beklediği yazılır: CI, Recep onayı, dış kişi) (OPS hariç).
- (OPS hariç) Recep'e karar sorusu ya da "Recep'te:" satırı yazılmaz: karar gereken konu OPS'a SendMessage ile gider (kart no + tek satır soru + önerim); OPS kokpitte toplar, Recep'e sorar, cevabı departmana iletir. Recep departman penceresine kendisi yazarsa departman cevap verir, karar sorusunu yine OPS üzerinden yürütür. İstisna yok: canlı yazım "yaz" sözü de OPS penceresindedir (OPS-203, HRT-100).
- (OPS) Karar sorusu tablodaki Onayında satırıdır (Önerim: evet/hayır + tek cümle gerekçe); altında akan cümlelerle: ne bu, hiç çalıştı mı, işimize yarar mı, aktif etmezsek ne olur, önerim.
- Durum sütunu yalnız şu yedi kelimeden biri: Kırmızı · Onayında · Sürüyor · Sırada · Başlamadı · Beklemede · Bitti. "Bitti" yalnız ölçülmüş işe; "Onayında" yalnız Recep kararı bekleyen iştir (OPS onayı verilmiş, kontrol bekleyen iş "Sürüyor"). Kaydı olmayan iş satıra yazılmaz, önce Kanban kartı açılır.
- Elzem hatırlatma: canlıyı etkileyen ya da Recep'in hemen bilmesi gereken çok elzem durumda tablonun DIŞINDA tek cümle yazılır, ayrıntı karttadır. Tur sonunda "devam edeyim mi" sorma, sırası belli işe geç; tıkanırsan OPS'a yaz.
- 2+ kalem madde işaretli liste olur (tablo dışında, cümle içinde (a) (b) şık dizilmez).
- Compact otomatiktir (eşik 500k): Recep'e /compact satırı, liste ya da iki aşama cümlesi verilmez (Recep isterse elle serbest). "COMPACT YAKIN" uyarısında (430k) durum dosyası hemen güncellenir, sonuna `Yarım iş` satırı yazılır.

## Kart planı (karar 241/243)
- Plan karta yazılır (docs/standards/kart-plani-standard.md): konuyu bilmeyenin uygulayabileceği açıklıkta; işi planı yazan değil yeni açılan ekip üyesi yapar; müşteriye görünen, veritabanı ya da site yapısı planı Recep'e tek sayfa özetle OPS'tan gider; planın iskeletinin eksiksizliğini `node scripts/belge/kart-plan-kapisi.cjs --kart <NO>` ölçer.
- Plan, işe başlamadan önce "bu iş daha önce yapıldı mı" aramasını `ÖNCEKİ ÇALIŞMA:` satırında yazar (HRT-26, OPS-30): aranan beş yer (Kanban `search_tasks` Done + arşiv, `git log --all --grep`, `docs/plans` + `docs/audits`, sage, Linear arşivi), `ifade:` ve sonuç (bulunan kart/commit/dosya ya da `yok`); ifadesiz ya da beş yeri anmayan "yok" geçmez, kapı yeni kartta kırmızı verir (cetvel §Önceki çalışma).
- PR başlığında ve gövdesinde kapanmaması gereken Linear numarası (REC-nn) geçmez; yalnız `Kanban: <no>` satırı yazılır (Linear'a bağlı PR birleşince kayıt kendiliğinden Done olur, REC-508 böyle kapandı).

## Çalışan açma (karar 251)
- Salt-okuma çalışan (araştırmacı, çürütücü, doğrulayıcı) `Agent` aracıyla `name` VERİLMEDEN açılır: sonuç doğrudan açana döner ve yazma yasağı ancak böyle işler; yazan uygulayıcı ekip üyesi olarak `name` ile açılır (docs/standards/execution-method-standard.md §10.3).

## Tarayıcı (HRT-61)
- Tarayıcı işinde uygulamanın iki yolundan işe kolay geleni kullanılır: uygulama içi tarayıcı (pencerenin sağ bölmesi; herkese açık sayfa) ya da Chrome eklentisi (claude-in-chrome, oturum adlı sekme grubu; giriş gereken sayfa: Search Console, Bing). Uygulama dışı tarayıcı (Playwright, başsız, kendi başlatılan Chrome) yasaktır; alt ajan görev metnine yazılır.

## Teşhis komutları (HRT-69)
- Kurulum ya da ayar şüphesinde `claude doctor` ve `/status`; bağlam ya da kota sorusunda `/context` ve `/usage`; kritik PR'da `/ultrareview` yalnız OPS kararıyla (3 ücretsiz koşu, kod buluta gider). Yerleşik özellik envanteri: docs/audits/claude-code-yerlesik-ozellikler-2026-10-19.md.

## Betik yazmadan önce tara (HRT-121)
- Betik yazmadan önce depo `scripts/` ve `docs/standards/arac-envanteri-standard.md` taranır. Aynı işi yapan araç varsa o kullanılır; eksiği varsa araca bayrak eklenir (sahibi ARAÇ ya da aracın sahibi departman, PR ile); aynı işin kopyası yazılmaz.
- Tek seferlik ölçüm betiği serbesttir. Aynı betiği ikinci kez yazıyorsan üçüncüyü yazmadan önce OPS'a "ortak araç adayı" diye tek satır öner (ne, kaç kez, kazanç).

## Aynı ders ikinci kez (HRT-70)
- Bir ders ikinci kez çiğnenirse açıklamada kalmaz, otomatik kontrole çevrilir: aynı ders sage'de ya da bir kartta yazılıydı ve aynı sebepten ikinci kez kırmızı CI, kısmi iş ya da geri alınan işlem çıktıysa, çiğneyen departman kontrol önerisini (kanca ya da araç içi kapı) OPS'a tek mesajla yazar: hangi ders, hangi iki vaka, önerilen kontrol. OPS ARAÇ'a kart verir; kapının tasarımı ARAÇ'ındır. Vakalar: docs/audits/ders-tekrar-vakalari-2026-10-19.md.

## Haftalık öz-değerlendirme (HRT-114)
- Haftalık öz-değerlendirme görevi sabit altı soruyla yapılır. Çürütücü haftanın kartlarını ve PR'larını bu sorulara karşı okur, müdür en çok 3 iyileştirmeyi OPS'a tek mesajla yazar. Her soruya bakılan kaynak (Kanban, git geçmişi, sage) ve sonuç yazılır; ifadesiz "yok" cevap sayılmaz.
  1. İkinci kez yapılan hata var mı ve kalıcı çözümü ne (kural, kanca, test ya da sage dersi)?
  2. Geciken ya da unutulan istek var mı (emir, verilen söz, kart)?
  3. Bayat kart ya da kayıt var mı (Kanban, durum dosyası, cetvel, sahiplik tablosu, yazı türleri haritasındaki kendi satırın ve son doğrulama tarihi)?
  4. Geri dönüp düzeltilen iş var mı ve ilk seferde neden tutmadı?
  5. Kullanılan ya da kullanılması gerekirken kullanılmayan skill, kanca ve Claude Code özelliği var mı?
  6. İşe başlamadan Kanban'da mükerrer iş araması yapıldı mı (kartın ÖNCEKİ ÇALIŞMA satırı dolu mu)?

## Süren iş koruması (HRT-73)
- Departmanın elinde süren iş varken gelen yeni emir o işi bölmez: emri kartına alırsın, sıraya koyarsın ve OPS'a "elimde X var, bitince başlarım" diye dönersin.
- Süren iş ancak OPS açıkça "X'i bırak" derse bırakılır; OPS bırak derse sebebini yazar, sen de bıraktığın işin durumunu kartına işlersin. Kendi kendine iş değiştirmek bu kurala aykırıdır.

## Birleştirme ve ölçüm kaydı (HRT-60)
- Kendi PR'ını (migrationsız, edge fonksiyonsuz) kontroller yeşilken `node scripts/hijyen/merge-ritueli.cjs <PR> <dal> --agac=<ağaç> --merge` ile sen birleştirirsin (`.github/workflows/**` değiştiren PR hariç, orada `--merge` kırmızı verir: onda da değişikliği yazmamış bir denetçi alt ajan tam farkı okur; engelleyici bulgu yoksa ARAÇ açıksa ARAÇ, kapalıysa OPS birleştirir ve hüküm PR'a yazılır); `gh pr merge` doğrudan çağrılmaz. Kanca ve ayar etkili PR'da (`.claude/hooks`, `scripts/board`, `settings.json` kanca kayıtları) değişikliği yazmamış bir denetçi alt ajan tam farkı okur; engelleyici bulgu yoksa ARAÇ birleştirir ve hüküm PR'a yazılır. İzin, deny, MCP ya da defaultMode değiştiren PR OPS üzerinden Recep'e gider. Migration içeren PR Recep'in sözüyle `--onay` ile birleşir; edge fonksiyonlu PR da Recep'in sözünü bekler (`--onay` yalnız migration içindir); söz işi koşan pencerede geçerlidir (karar 98, 224).
- Çapalı hafıza okunur ve etiketlenir: dosyaya dokunmadan önce kancanın gösterdiği dersi oku; dersi uyguladıysan kart notuna yaz; ders yazarken departman etiketi (`audience.roles`) ve dosya çapası zorunludur (OPS-168 O10).
- Bağımsız doğrulama: canlı yazım betiği, iş akışı ya da kapı, rol kartı üreticisi ve canlıya etkili PR'da doğrulayıcı çalışan varsayılandır. Salt-okuma doğrulayıcı ve çürütücü bellek uyarısında da serbesttir; vitest, tsc, build ve `pnpm install` koşmaz (OPS-168 O5).
- Her ölçüm sonucu tarih ve tazelik süresiyle tek yere yazılır (sage `remember` + `validity` ve `anchor`, ya da ilgili ölçüm defteri): ölçülen şey, tarih, kaynak, ne zaman bayatlar. Bayatlamamış ölçüm tekrarlanmaz; işe başlamadan önce o kayıt aranır. Yeni bir ölçüm kartında ÖNCEKİ ÇALIŞMA satırı "defter: ölçüldü/ölçülmedi" bilgisini de taşır; bilgi ölçüm defterinin sorgu çıktısından alınır (SEO ölçümünde `olcum-defteri.mjs --sor`). Olay: aynı ölçüm SEO-81, SEO-83 ve SEO-86'da üç kez tekrarlandı. Kapı tarafı gerekirse ARAÇ'a kart olarak açılır.
- PR gövdesinde `pnpm test:ilgili`'nin kırmızı verdiği dosyalar listelenir; her dosyanın yanına "bu işin alanı mı: evet/hayır" yazılır. Olay: SEO-87'de kırmızı bir test "ilgisiz" sayılıp geçildi ve CI'da düştü.
- Ortak satır (filo-ortak.md, rol kartı, açılış özeti) değiştiren PR birleşmeden önce güncel master'ın üstünde bayt ölçümü yapılır; kendi dalındaki ölçüm yetmez. Olay: art arda birleşen iki PR kendi tabanında yeşildi, birlikte kart tavanını aştı ve master'da test kırmızıya döndü (HRT-109).
- Günlük işte Recep'e soru sorulmaz; `docs/standards/filo-tuzugu.md` Madde 2.1'de sayılan Recep kalemleri (`docs/roller/OPS.md` "Recep kapıları" ve ek kalemler: edge fonksiyonlu PR, dış yazışma, ürün kararları, departman açma/kapama) ve izin genişletme dışındaki her onay OPS'a gelir. Otomatik güvenlik kontrolü bir işi reddederse ret metni OPS'a yazılır; Recep'e "şu pencereye şunu yaz" denmez, OPS kalıcı kuralı (`autoMode.allow`) önerir (OPS-169, Recep 16 Ekim).

## Durum dosyası: standart "Yarım iş" satırı (HRT-31)
- Durum dosyasının adı `lane-day`, `state` ya da `durum` içerir (örnek: `<rol>-lane-day-<tarih>.md`, Geo-SEO'da `geoseo-lane-state.md`); kanca dosyayı bu ad kalıbıyla ve frontmatter `metadata.originSessionId` (TAM oturum kimliği) ile bulur. Rolün sürekli dosyası sürdürülür, ortak adla ikinci dosya açılmaz (HRT-61).
- Durum dosyasının SONUNA (DEVİR bloğunun içine) her güncellemede ve compact öncesinde tam bu iki biçimden biri yazılır: `Yarım iş: yok — <kısa>` ya da `Yarım iş: var — <ne>, <ne zaman güvenli>`. Kokpit compact hazırlığı bunu okur; ifade yoksa "ölçülemedi" görünür.
- Kanca dosyanın son 24 KB'ındaki SON `yarım iş yok|var` ifadesini okur: satır en sonda durur, altına aynı ifadeyi taşıyan başka cümle yazılmaz. `yok` derken yarım iş listelenmez; belirsizse `var` yazılır. Ayrıntı AÇIK KUYRUK alanındadır (hafiza-yazma-duzeni-standard §9b madde 7).
- Compact uyarısında durum dosyasını güncelle ve `Yarım iş` satırını yaz; Recep'e not ya da /compact satırı yazılmaz, OPS'a da bir şey gitmez (compact otomatiktir, OPS 2026-11-06).

## İçerik kuralı (HRT-46)
- Sitede kullanıcıya görünen metinde şirket iddiası (firma, kurum, ekip, kuruluş yılı, referans, "biz" dili) ve reklam dili yazılmaz; tek istisna marka adı VentHub'dır. Cetveller: `docs/standards/rehber-yazisi-standard.md` R4 madde 10, `docs/standards/i18n-localization-standard.md` §4.

## Yeni site Dalga 1 (HRT-158)
- Kaynak: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4 Dalga tablosu ve §2.3-2.5; `docs/standards/yeni-site-standard.md` Y1, Y15, Y16.
- Vitrin rota ağacı `apps/site/app/[lang]/(vitrin)/` URUN kartında desen olarak yazılmaz: içinde sepet, ödeme ve teklif rotaları SATIS'ın, rota düzenleri (`layout.tsx`) ALTYAPI'nın (yeni-site-standard Y1); kalan vitrin sayfalarına (plan §4 Ürün sütunu) URUN yazar.
- URUN: katalog okuma servisleri (`lib/services/katalog*`) ve RSC yükleyicileri (yeni `katalog_*`, gölge DB'de `adres.json` tohumu), `vitrin_fiyat` süzgeci; vitrin rotaları `apps/site/app/[lang]/(vitrin)/`, kabuk kodu `components/kabuk/`. Dalga 2-4 vitrin sayfaları §4'te. İşe başlarken `urun-yapisal-veri-standard` §2 ve `rendering-cache-standard` okunur. Eski vitrin (`src/`) G gününe kadar URUN'da kalır; silinmesi plan §4 Dalga 6 (G+14..G+21).
- TASARIM: DS çekirdek grupları (shell, button, form, surface, navigation, data; 79 bileşen) `apps/site/components/ds/`, iki kabuğun (SiteShell, PanelShell) görünüşü ve çerez bandı; token `styles/tokens/` elle düzenlenmez, `token-kopyala.mjs` üretir, kaynak arşivdir (Y15). Kabuk kodu URUN'da, panel kabuğu kodu ADMIN'de; TASARIM görünüşü verir.
- ADMIN: `lib/alan/belge.ts`, `cari.ts`, `stok.ts` ve prototip eşlik testleri (Y16 ayna testi); ERP-1 ve ERP-2 taslaklarını ALTYAPI yazar, ADMIN okur.
- SATIS: 10 sözleşme testinin eksik yarısı (ödeme gövdesi, misafir teklif, kupon, hesabım servisleri) ve `lib/odeme/`.
- Yetenek (dört rol): tdd ve testing. Test önce: Dalga 1 işi tdd ile yazılır; önce kırmızı test (kural sınaması, sözleşme ya da ayna testi), sonra kod (10 Aralık karar 3).

## Unvan ve ölçüm kuralları (OPS-104)
- Bayilik unvanı: yazılı distribütörlük ya da yetki sözleşmesi olmayan markanın sitesinde "yetkili bayi", "resmi distribütör", "marka güvencesi" ve "yetkili satış noktası" unvanı yazılmaz; sözleşme netleşince tek satırla geri konur. Yöneten cetvel: docs/standards/vaat-butunlugu-standard.md.
- Ham HTML ölçümünde S:0 kopyası AYRI sayılır: sayfa ham HTML'inde hidden id="S:0" gizli akış bloğunun içindeki metin dış gövdenin ayrı bir kopyasıysa h1, kırıntı ve model bağlantısı sayımı "S:0 dışı" ve "S:0 içi" iki sütunda yazılır, tek toplam verilmez. Aile sayfasındaki ikinci kopya bilinçli fallback'tir (ProductDetailPageView Suspense fallback, URN-25 sonucu) ve kusur sayılmaz; kategori ve ürünler sayfalarında S:0 içi 0 olmalıdır (INV-SSR-GOVDE-2). Ölçüm cetveli docs/standards/geo-olcum-standard.md ve docs/standards/dizin-sistemleri-standard.md başkasının cetvelidir: bu kural onlara atıf verir, onları değiştirmez.
