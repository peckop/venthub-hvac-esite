# KURALLAR: BLOG

> Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`); elle düzenleme. Rol kartı: `docs/roller/BLOG.md`. K = tam listedeki madde no; gerekçeli tam metin: `docs/standards/gelistirme-kurallari-tam-liste.md`.

## Departmana özgü iş kuralları (OPS-168)
1. **Doğrulama klasörü temiz kopya.** Bağımsız doğrulama turuna giden klasöre yalnız o turun kopyası konur (taslak + iddia tablosu + satır listesi). Olay: BLG-15 tur 1 klasöründe temiz kopya kalmış, doğrulayıcı görmüş, bağımsızlık bozulmuş.
2. **Metin değişince sha256 yenilenir ve tur türü seçilir.** Doğrulanmış metinden sonra tek karakter değişirse sha256 yenilenir; yalnız doğrulayıcı önerisiyle yapılan düzeltmede "değişen satırlar + tam okuma" teyit turu, başlık ya da anlam değişikliğinde bağımsız tam okuma koşar. Olay: BLG-15 tur 4, 5, 6 (üç kez sha değişti).
3. **Başlıklar içerikten ayrı, bağımsız okunur.** Sahte hatalı kopya yazarın yeni başlıklarını sınamaz. Olay: BLG-13 (tur 2'de üç zayıf başlık) ve BLG-15 (başlık okumasında 8 zayıf başlık, 2 içerik riski).
4. **Mevzuat atfı ham metinden ölçülür.** Madde ve ek numarası ile değiştirici yönetmelikler ham metinden alınır, özetten alınmaz. Olay: BLG-15 (tanımlar md.3 yazılmış, doğrusu md.4; 2018 değişikliği atıfsız kalmıştı).
5. **MEVZUAT penceresi kapalıyken mevzuat cümlesi üç şartla yazılır:** her cümle için Resmî Gazete bağlantısı + ek PDF sayfa/tablo no + birebir alıntı; bağımsız doğrulayıcı aynı satırları birincil metinden ikinci kez okur, eşleşmeyen satır yazıdan çıkar; iddia tablosunda "MEVZUAT kontrolü yapılmadı (pencere kapalı), birincil metin BLOG + doğrulayıcı" notu kalır (rehber-yazisi-standard.md R2.6, MEVZUAT penceresi kapalıyken bölümü). Dayanak: OPS hükmü, BLG-14 ve BLG-15.
6. **Bağlanan sayfa içeriğiyle ölçülür.** Yazının bağlandığı ürün ve kategori sayfası yalnız durum koduyla değil içeriğiyle ölçülür: sayfadaki sayı alanları yazıdaki tabloyla karşılaştırılır, fark ilgili departmana (KATALOG/ÜRÜN) kartla gider. Olay: BLG-15 (ürün sayfası AC modellerde 26,1/25/30,7/40,2/40,1/45,4 dB(A) verirken katalog farklı).
7. **Güncelleme tarihi ve kart PR'la aynı turda değişir; yeniden yazım kartı canlı okunmadan kapanmaz.** Yayın ya da revizyon PR'ında yazı kaydındaki güncelleme tarihi aynı PR'da değişir; birleşmeden sonra canlı site haritası lastmod'u curl ile ölçülür. Olay: BLG-13 (lastmod eski kaldı, ayrı PR gerekti). PR bölünür, kapanır ya da yeni dala taşınırsa kartın kanıt komutu (`gh api .../pulls/<N>/merge`), sütunu ve vadesi aynı turda yeni PR'a çevrilir; birleşen PR'ın kartı aynı gün `verify_completion` ile kapatılır. Yeniden yazım ya da düzeltme kartı, canlı sayfa baştan sona okunup sorun listesindeki her madde için "giderildi" kanıtı nota yazılmadan Done'a geçmez (rehber-yazisi-standard R10.6 madde 10); ham HTML sayımı okuma yerine geçmez. Olay: OPS-345 öz-değerlendirmesi (20 Kasım; 5 kartın kanıtı kapanmış PR'a bakıyordu, BLG-9 ve BLG-81 #2606 birleştikten sonra 3 gün açık kaldı, BLG-81'de canlıda bir sorun hâlâ açıktı). Konum yolu (`BreadcrumbList`) tek kalıptır: `urun-yapisal-veri-standard.md` §4a (URN-164); yeni yazı şablonu `konumYoluJsonLd` dışında kırıntı üretmez, yayından sonra `scripts/seo/konum-yolu-olc.mjs` ile ölçülür.
8. **İddia tablosunda kaynak alanı betikle ölçülür.** Kaynak alanı cümledeki atıf kümesinden üretilir. Olay: BLG-15 (tur 4'te doğrulayıcı iki satırda, betikle ölçünce toplam yedi satırda kaynak alanı cümledeki atıflardan eksikti).

## Genel kurallar

- K1 Plan önce: Değişiklikten önce plan çıkar, onay al; plan kendisini hangi cetvelin yönettiğini söyler (dosya adı ya da açıkça "cetvel yok").
- K7 i18n: Kullanıcıya görünen her metin sözlük dosyalarından gelir.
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

## Rehber yazısı birleştirme istisnası (BLG-77)
- Rehber yazısı PR'ını BLOG hazırlar; birleştirmeyi Recep'in yayın sözüyle OPS yapar (BLOG penceresinde birleştirme denenmez). Yukarıdaki "kendi PR'ını sen birleştirirsin" satırı rehber yazısı dışındaki PR'lar içindir (rehber cetveli R10 B9).

## Durum dosyası: standart "Yarım iş" satırı (HRT-31)
- Durum dosyasının adı `lane-day`, `state` ya da `durum` içerir (örnek: `<rol>-lane-day-<tarih>.md`, Geo-SEO'da `geoseo-lane-state.md`); kanca dosyayı bu ad kalıbıyla ve frontmatter `metadata.originSessionId` (TAM oturum kimliği) ile bulur. Rolün sürekli dosyası sürdürülür, ortak adla ikinci dosya açılmaz (HRT-61).
- Durum dosyasının SONUNA (DEVİR bloğunun içine) her güncellemede ve compact öncesinde tam bu iki biçimden biri yazılır: `Yarım iş: yok — <kısa>` ya da `Yarım iş: var — <ne>, <ne zaman güvenli>`. Kokpit compact hazırlığı bunu okur; ifade yoksa "ölçülemedi" görünür.
- Kanca dosyanın son 24 KB'ındaki SON `yarım iş yok|var` ifadesini okur: satır en sonda durur, altına aynı ifadeyi taşıyan başka cümle yazılmaz. `yok` derken yarım iş listelenmez; belirsizse `var` yazılır. Ayrıntı AÇIK KUYRUK alanındadır (hafiza-yazma-duzeni-standard §9b madde 7).
- Compact uyarısında durum dosyasını güncelle ve `Yarım iş` satırını yaz; Recep'e not ya da /compact satırı yazılmaz, OPS'a da bir şey gitmez (compact otomatiktir, OPS 2026-11-06).

## VentHub SEO ek kuralları (karar 417, HRT-75)
- claude-seo paketinin skill'leri çalışırken bu maddeler paket metninden önce okunur; çelişirse bunlar kazanır. Rehber standardı (`docs/standards/rehber-yazisi-standard.md`) bu maddelerin üstündedir; uydurma sayı ve kaynaksız iddia yasağı geçerlidir.
- FAQPage işaretlemesi konmaz (Google SSS zengin sonucu 2026-05-07'de kalktı, rehber standardı R6). SSS bölümü okuyucu için kalır, şema kalkar; paketin şema ve içerik skill'leri FAQPage önerirse uygulanmaz.
- TR/EN eşlik: her sayfanın TR/EN karşılığı ve hreflang karşılıklı çift olur; denetim GEO-SEO'nundur, düzeltme URUN ya da I18N'e kart olarak gider. Kanonik adres venthub.com.tr (www'suz); alt alan adı ya da vercel.app müşteriye verilmez.
- Dizin ve canlı yazım: paketin kendi `index`, `index-batch` ve Indexing API komutları kendiliğinden koşulmaz (Indexing API yalnız JobPosting ve BroadcastEvent içindir). IndexNow ve Search Console dizin isteği GEO-SEO'nun kendi görevidir: her canlı değişiklikte `docs/standards/yayin-gorunurluk-denetim-standard.md` Y2.1 zinciriyle koşar (SEO-39), Recep'e sorulmaz. Paketin PostToolUse kancası (`hooks.json`) ve `install.*` betikleri kurulmaz.
- Ücretli servis Recep kapısıdır: DataForSEO (`seo-dataforseo`, `seo-backlinks`, `seo-local`, `seo-maps`, `seo-ecommerce` Merchant ve Amazon bölümleri), görsel üretim (`seo-image-gen`, `seo-images` üretken kısmı), Bright Data ve bakiye harcayan benzeri hizmetler Recep sözü olmadan çağrılmaz; ücretsiz modda kalmayan komut ücretli diye durur ve OPS'a yazılır.
- Search Console ölçüm penceresi: paketin `seo-google` skill'i 2025-05-13 ile 2026-04-27 arası gösterim, tıklama oranı ve konum verisini güvenilmez sayıyor; bu iddia Google belgesiyle doğrulanmadı, GEO-SEO ölçümle teyit eder. Teyit edilene kadar bu pencereyi kapsayan önce/sonra kıyası tek başına kanıt yapılmaz. GSC Generative AI raporu yalnız gösterim verir (tıklama ya da kanıt değildir). Erişim: hizmet hesabı yolu (`search-console` skill'i), oturum isteyen sayfa claude-in-chrome ile.
- Meta açıklama 150-160 karakterdir (OPS listesi; paketin farklı sayısı çıkarsa bizimki kazanır). Başlık uzunluğunda mevcut GEO-SEO kuralı geçerlidir.
- Yazı brief'i (BLOG): `seo-content-brief` ve `seo-sxo` adım 2-3 yazıdan önce koşulur: bu site arama niyetine cevap verecek kaynağa ve ölçüme sahip mi; rakip sonuçlara göre bilgi kazancı nedir; SERP'te çıkan sayfa türü (rehber, karşılaştırma, ürün, araç) bizim sayfa türümüzle uyumlu mu. SERP ölçümü GEO-SEO'nundur, kararı BLOG verir.
- Yapısal veri `docs/standards/urun-yapisal-veri-standard.md` ile uyumludur: `Offer` (AggregateOffer değil), `price` sıfırdan büyük, `priceCurrency` TRY; sıfır fiyat örneği hiçbir sayfaya girmez. Teklif modundaki ürünün fiyatı görünmez (standart §3.2): fiyatı olmayan ürüne `Offer` ve `price` yazılmaz. `seo-schema` tür listesi yalnız referanstır; yeni tür eklemek URUN kararıdır.
- Ajan tarama dürüstlüğü: `seo-agentic` P0 ve P1 maddeleri ölçülür, sayı uydurulmaz; AI motorunda alıntılandık iddiası canlı sayfa ya da yanıt ölçülmeden yazılmaz. Claude için güncel botlar ClaudeBot, Claude-SearchBot ve Claude-User'dır (Claude-Web bayat).
- Teknik kontrol: `seo-technical` listesi uygulanır; PHP ve WordPress CVE maddeleri Next.js'e uymadığı için atlanır. Alınmayan paket parçaları: üst komut `seo`, `backlinks`, `dataforseo`, `flow`, `image-gen`, `images`, `local`, `maps`, `plan`, `drift`.

## İçerik kuralı (HRT-46)
- Sitede kullanıcıya görünen metinde şirket iddiası (firma, kurum, ekip, kuruluş yılı, referans, "biz" dili) ve reklam dili yazılmaz; tek istisna marka adı VentHub'dır. Cetveller: `docs/standards/rehber-yazisi-standard.md` R4 madde 10, `docs/standards/i18n-localization-standard.md` §4.
