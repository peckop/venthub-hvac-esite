# KURALLAR: KATALOG

> Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`); elle düzenleme. Rol kartı: `docs/roller/KATALOG.md`. K = tam listedeki madde no; gerekçeli tam metin: `docs/standards/gelistirme-kurallari-tam-liste.md`.

## Departmana özgü iş kuralları (OPS-168)
1. **Baskı tazeliği.** Canlı değer doğrulanmadan ya da yazılmadan önce kaynağın üreticideki SON baskısı `kaynak-dizini/katalog-envanteri.json`'dan okunur (`yerine_gecer`, `uretici_son_baski`); DB değerinin hangi baskıdan geldiği karta yazılır; eski baskı ile güncel baskı çelişirse güncel baskı kazanır. Olay: Radon CA-RM (KTL-48) canlı değerleri kaynaksız şablondu; Lineo Quiet'te (KTL-50) 12 ses değerinin 12'si Aralık 2020 baskısındandı, Şubat/Mayıs 2026 baskısı farklı yayımlıyor.
2. **Alan değişmeden önce okuyanlar taranır.** Bir `technical_specs` anahtarının değeri değişmeden, kaldırılmadan ya da başka alana taşınmadan önce `src/` ve başka departmanların veri dosyalarında (ör. `src/data/sessizFan`) onu okuyan yerler aranır ve karta listelenir; okuyan varsa alan yerinde düzeltilir, taşıma ayrı karardır. Olay: sessiz fan sihirbazı yalnız `noise_level_db_a` okuyor ve kapsamı tam Lineo Quiet'in 12 modeli; alanı yeni ada taşımak 12 modelin ses puanını boşaltırdı (KTL-50).
3. **Aynı sayı metinde de olabilir.** Bir sayısal özellik düzeltilince aynı sayının `description_i18n` (TR/EN), aile açıklaması ve rehber verisinde geçip geçmediği aranır. Sayıdan türeyen cümlede yalnız sayıyı KATALOG düzeltir (cümle kalıbı aynı kalır, kalıp eşleşmezse betik durur); cümlenin yapısı değişecekse iş İçerik'e (Design) gider (OPS-168 d). Olay: Lineo ses sayısı ürün açıklama cümlesinde de duruyordu (KTL-50).
4. **Sütun ya da koşul belirsizse tahminle yazılmaz.** Kaynak aynı ölçüt için birden çok sütun veriyorsa (emme / üfleme / gövde Lp; 4/6/8/10 V) hepsi manifestte kayıtlı tutulur, yazılan sütun mevcut anlama göre seçilir ve karara açıkça yazılır; kaynak kendi içinde tutarsızsa değer yazılmaz, üretici sorusuna eklenir. Olay: CA-RM 160 ES Lp satırı katalog içinde tutarsız, yazılmadı (KTL-48); Lineo'da emme/üfleme gövdeden 6-13 dB yüksek, "sessizlik" beyanı için hangi sütun gösterilir sorusu OPS'a gitti (KTL-50).
5. **Canlı yazım betiği ve ingestor ağacı kalıbı.** İngestor ana ağacında değişiklikten önce worktree + PR; tek dosyalık küçük işte yedek + ff-only istisnası, sapma YÖNTEM notuna yazılır (KTL-93). Kuru koşum varsayılan; bayatlık kapısı (canlı değer ölçümden sonra değiştiyse hiç yazmaz); geri alma envanteri yazımdan ÖNCE; yazım sonrası yeniden okuyup doğrulama ve bozuksa kendi yazdığını geri alma; sayı tablosunu bağımsız doğrulayıcı kaynaktan yeniden ölçer (OPS-168 O5, canlı yazım betiğinde varsayılan). Betiği KATALOG hazırlar, OPS koşar (Recep kapısı 4). Olay: KTL-48 ve KTL-50 aynı kalıpla teslim edildi; kalıp ilk Radon betiğinde kuruldu.
6. **Önceki çalışma araması içerik anahtarıyla yapılır.** Arama alan adı ve model koduyla, kart notları dahil yapılır; yalnız kart başlığına bakmak "yok" demek için yetmez. Olay: Lineo ses bulgusu KTL-33'ün notunda 13 Ekim'de ölçülmüştü; KTL-50 açılırken "aynı iş yok" yazıldı.
7. **Kanıt mekaniği.** Ölçüm dosyaları proje kökü dışında tutulursa doğrulayıcı okuyamaz: karta manuel kanıt (neyi nasıl ölçtüğü notta) ve birleşme için `command` kanıtı (`gh api repos/peckop/venthub-hvac-esite/pulls/<N>/merge`) konur; pano yönetilen kipte olmadığından Done `update_task` ile `completed` yapılır (`transition_task` reddeder). Olay: KTL-48 kapanışı.
8. **Düzeltme planında editör notu taşınmaz.** Eski→yeni düzeltme planı üretilirken tablo ya da rapor hücresinden YENİ metin alınıyorsa yalnız müşteriye gösterilecek metin sütunu alınır; üretici betik yeni metinde editör notu işaretlerini (KALKTI, KALKAR, SİLİNİR, parantezli açıklama) reddeder; her kuru koşum çıktısının YENİ satırları gözle okunur ve kart notuna yazılır. Olay: 9 Ekim hava perdesi düzeltme planı (HRT-45).

Genel kurallardan sona alınan: İşe uymayan genel kurallar silinmez, sona alınır: K3 RLS-first, K30 Storage RLS (Faz 2 park).

## Genel kurallar

- K1 Plan önce: Değişiklikten önce plan çıkar, onay al; plan kendisini hangi cetvelin yönettiğini söyler (dosya adı ya da açıkça "cetvel yok").
- K3 RLS-first: Her tablo RLS politikasıyla korunur.
- K16 ISR + webhook: Statik vitrinde görünen her tablonun DB tetiği VE webhook handler dalı olur; HMAC geçince `revalidatePath`/`revalidateTag`; secret yoksa fail-closed (cetvel: `rendering-cache-standard.md` §3).
- K30 Storage RLS: Tenant bucket'larında `tenant_id = jwt_tenant_id()` RLS kontrolü. (Faz 2 park: tasarım kuralı, kodda ölçülmedi)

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

## ERP araştırma kaydı (HRT-153)
- ERP ekranı ya da özelliği hakkında iş veya karar → önce ERP araştırma kaydının (`docs/research/erp-modul-arastirmalari.md`) ilgili modül satırını oku; yeni araştırma yaparsan kayda ekle.
