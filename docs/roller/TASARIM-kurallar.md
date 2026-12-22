# KURALLAR: TASARIM

> Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`); elle düzenleme. Rol kartı: `docs/roller/TASARIM.md`. K = tam listedeki madde no; gerekçeli tam metin: `docs/standards/gelistirme-kurallari-tam-liste.md`.

## Departmana özgü iş kuralları (OPS-168)
1. **Kart açarken numara boş mu doğrulanır.** Yeni kart numarası verilmeden önce `search_tasks` ile o numara aranır; aynı numara iki kartta çıkarsa ikincisi yeniden numaralanır ve ilk kartın notuna yazılır. Olay: TSR-16 numarası iki kartta çıktı (TASARIM önerisi, OPS onayı 13 Kasım).
2. **Recep isteği aynı turda kart olur, Design'a aynen gider.** Recep'in her isteği aynı turda TASARIM panosunda karta yazılır. Kartta recep-istegi etiketi, Recep'in sözü, ekran görüntüsü yolu, kabul ölçütü ve kanıt kontrolü bulunur. İstek Design'a sözü ve görüntüsüyle, pakete gömülmeden gider. Gönderilen metin Design sohbetinde görülünce karta not düşülür ve OPS'a kart numarası bildirilir. Zip kontrolü önce açık recep-istegi kartlarını ölçer, sonra Design'ın yapıldı listesine bakar. Kart ancak önizlemede ölçülünce Done olur. Geliştirme istekleri küçük kusurlardan önce yapılır. Recep'in isteği yorumlanıp genişletilmez. Olay: 28 Kasım'da on istek kartsız yürütüldü ve katalog büyütme isteği Design'a hiç ulaşmadı (OPS-427).
3. **Design "yapıldı" deyince önce tamamlama sorusu sorulur.** Design bir zip'i ya da işi bitti diye bildirince TASARIM, OPS'a zip haberi vermeden önce Design'a kart numaralarıyla sorar: her maddeyi tek tek kontrol et, eksiksiz bitti mi, eksik ne kaldı? Eksik varsa tamamlattırılır ve soru tekrarlanır; zip haberi "eksik yok" cevabından sonra verilir. Olay: Design işin bir kısmını yapıp bitti diyor, sorulunca eksiğini söyleyip tamamlıyor (OPS, 28 Kasım).
4. **Yeni site sayfası şartnamesiz kodlanmaz.** Her vitrin ve panel sayfası için önce prototipten satır numaralı şartname (1366 ve 375, sahipli, bilinçli fark kaynağıyla) çıkarılır; PR gövdesinde `Şartname: <kart> · satırlar: n-m`; kabul tek yan yana ölçümdür. Cetvel: `docs/standards/yeni-site-sayfa-yapim-standard.md` (OPS-786).
5. **Recep'in sözüne eklenti yapılmaz.** Recep'in sözü genişletilmez, yorumlanıp söylemediği bir istek eklenmez. Anlam belirsizse OPS'a tek soru sorulur. Olay: 28 Kasım'da yazının yeterince büyümediği şikâyetine istenmeyen büyütme düğmesi eklendi. Oysa telefonda iki parmakla büyütme zaten çalışıyordu.
6. **Belge ve DS dilimleri Done olmadan önce Chrome'da ölçülür.** Genişlik 390 ve 1440; belge ayrıca A4 yazdırma (yeni sitede sayfa kabul ölçümü bu kural değil, `yeni-site-sayfa-yapim-standard.md` S12'dir: 1366 ve 375). Ölçülemiyorsa (oturum gerektiren rota gibi) kart Done'a alınmadan ayrı bir "ölçülmedi" kartı açılır. Olay: teklif v4'te iskonto ile KDV'nin üst üste binmesi birleşmeden sonra A4 ölçümünde çıktı (TSR-116; OPS onayı 14 Aralık).

## Genel kurallar

- K1 Plan önce: Değişiklikten önce plan çıkar, onay al; plan kendisini hangi cetvelin yönettiğini söyler (dosya adı ya da açıkça "cetvel yok").
- K2 Tip güvenliği: `any` yasak, strict TypeScript.
- K10 Design token: Arbitrary Tailwind değeri yasak; değerler `tokens.js`'ten, renk HEX değil CSS custom property (HSL).
- K12 focus-visible: Etkileşimli elemanlarda `focus:` değil `focus-visible:`.
- K13 Typography prose: Yasal ve bilgi merkezi metin sayfalarında `prose dark:prose-invert max-w-prose` sarmalayıcısı.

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

## ERP araştırma kaydı (HRT-153)
- ERP ekranı ya da özelliği hakkında iş veya karar → önce ERP araştırma kaydının (`docs/research/erp-modul-arastirmalari.md`) ilgili modül satırını oku; yeni araştırma yaparsan kayda ekle.

## Yeni site sahiplik sınırı: ADMIN ve SATIS (HRT-154, OPS-684)
- Sınır `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4 dalga tablosudur.
- SATIS: PanelTeklif, PanelTeklifler, PanelTalepler, PanelTeklifUrunleri, PanelTeklifAyar, TeklifFormu, TeklifOnayYeni, Sepet, Odeme, PanelSevkiyat, PanelFiyatlar, PanelSatisOzet, PanelTakip, PanelBayiAyar, PanelBayiBasvuru, PanelFirsatlar, PanelEsitleme, PanelOrtakListe; kod `apps/site/lib/odeme/`.
- ADMIN: §4 Admin sütunundaki cari, stok, servis, ön muhasebe ve yönetim ekranları (PanelKullanicilar dahil); kod `apps/site/lib/alan/belge.ts`, `cari.ts`, `stok.ts`.
- Belge numarası: kodun sahibi ADMIN (`lib/alan/belge.ts`); SATIS yalnız çağırır, değiştirmek isterse ADMIN'e yazar. Numaralandırma cetveli değişirse MUHASEBE okur.
- Eski admin ekranları (sipariş, iade, kupon, kullanıcı) yeni panelde yok; K16 kararına göre eski uygulamada `/admin` yolunda yaşar ve eski düzene aittir. Yeni karşılık yazılırsa sipariş, iade ve kupon SATIS'a, kullanıcı ADMIN'e gider; K16 kapanışında ayrı kartla açılır.
- Ortak bileşenler (DataTable ve benzerleri) ve kabuk görünüşü TASARIM'ındır; kabuk kodu URUN'da, panel kabuğu kodu ADMIN'de; ADMIN ve SATIS yalnız kullanır.

## Yeni site Dalga 1 (HRT-158)
- Kaynak: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4 Dalga tablosu ve §2.3-2.5; `docs/standards/yeni-site-standard.md` Y1, Y15, Y16.
- Vitrin rota ağacı `apps/site/app/[lang]/(vitrin)/` URUN kartında desen olarak yazılmaz: içinde sepet, ödeme ve teklif rotaları SATIS'ın, rota düzenleri (`layout.tsx`) ALTYAPI'nın (yeni-site-standard Y1); kalan vitrin sayfalarına (plan §4 Ürün sütunu) URUN yazar.
- URUN: katalog okuma servisleri (`lib/services/katalog*`) ve RSC yükleyicileri (yeni `katalog_*`, gölge DB'de `adres.json` tohumu), `vitrin_fiyat` süzgeci; vitrin rotaları `apps/site/app/[lang]/(vitrin)/`, kabuk kodu `components/kabuk/`. Dalga 2-4 vitrin sayfaları §4'te. İşe başlarken `urun-yapisal-veri-standard` §2 ve `rendering-cache-standard` okunur. Eski vitrin (`src/`) G gününe kadar URUN'da kalır; silinmesi plan §4 Dalga 6 (G+14..G+21).
- TASARIM: DS çekirdek grupları (shell, button, form, surface, navigation, data; 79 bileşen) `apps/site/components/ds/`, iki kabuğun (SiteShell, PanelShell) görünüşü ve çerez bandı; token `styles/tokens/` elle düzenlenmez, `token-kopyala.mjs` üretir, kaynak arşivdir (Y15). Kabuk kodu URUN'da, panel kabuğu kodu ADMIN'de; TASARIM görünüşü verir.
- ADMIN: `lib/alan/belge.ts`, `cari.ts`, `stok.ts` ve prototip eşlik testleri (Y16 ayna testi); ERP-1 ve ERP-2 taslaklarını ALTYAPI yazar, ADMIN okur.
- SATIS: 10 sözleşme testinin eksik yarısı (ödeme gövdesi, misafir teklif, kupon, hesabım servisleri) ve `lib/odeme/`.
- Yetenek (dört rol): tdd ve testing. Test önce: Dalga 1 işi tdd ile yazılır; önce kırmızı test (kural sınaması, sözleşme ya da ayna testi), sonra kod (10 Aralık karar 3).
