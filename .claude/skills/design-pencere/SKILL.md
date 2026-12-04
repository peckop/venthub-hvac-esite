---
name: design-pencere
description: 'OPS''un Claude Design sohbetini Chrome''dan yönetir: mesaj, rapor okuma, donma, Resume, devir notu, IS-TAKIP, boştaysa iş verme. Görsel puanlama değil. Tetik: "Design''a yaz", "Design ne yaptı", "Design dondu", "Design boşta".'
category: orchestration
metadata:
  kaynak: "OPS hafızasındaki design-* notları ve design-yeni-sohbet-kapisi kancası (OPS-588, YTN-67)"
  sahibi: "OPS kullanır ve içeriği besler; yetenek metni YETENEK'te"
---

# Design penceresi

OPS, Claude Design'daki "Venthub New" sohbetini kendisi yürütür: mesajı kendisi gönderir, cevabı kendisi okur, yazışmayı kendisi sürdürür. Mesajı kullanıcıya yapıştırtmak ya da "o sohbete sen yaz" demek yoktur; o bu işi OPS'a bırakmıştır.

Bu skill'in kuralları geçmişte yaşanmış hatalardan çıktı. Kısayol çekici görünürse ilgili bölümdeki sebebi oku.

## Ne zaman DEĞİL

- Panel ekranını yürütüp işlev ölçmek: `panel-gezinme`.
- Ekranın görsel puanlaması: `site-gorsel-inceleme`.
- Alt ajana vermek: bu işler ana pencerede yapılır (alt ajanda DesignSync yoktur).

## Kurulum

Yalnız claude-in-chrome. Araçlar ertelenmişse hepsini tek ToolSearch çağrısında yükle. Proje adresi depoya yazılmaz (depo herkese açık): OPS hafızasındaki `onizleme-yayin-yontemi.md` dosyasından al.

## 1. Sekme

1. `tabs_context_mcp` ile gruba bak; "Venthub New" sekmesi varsa onu kullan.
2. Yoksa: kullanıcı ekran başındaysa grupta boş sekme bırak ve onun kendi Design sekmesini gruba eklemesini bekle. Ekranda değilse (yalnız mobilden onay veriyorsa) grupta yeni sekme açıp proje adresine git; işler beklemesin.
3. Design çalışırken ya da proje başka sekmede açıkken ikinci sekmede aynı projeyi açma: süren işi düşürür (tek istisna aşağıdaki donma).
4. Gruptaki sekme ya da grup kapatılmaz. Son sekme kapanırsa grup dağılır ve erişim kopar.

## 2. Okuma

1. Son gönderdiğin `(f-N) OPS` imzalı mesajdan sonrasını oku.
2. Çalışıyor mu: durum yazısı sürüyor, metin uzuyor. Bitti mi: kapanış satırı ("Edited n files") ve "Sizden beklenen" bölümü var.
3. Raporu **sonuna kadar** oku. Okuma ile yazma aynı çağrı grubunda olmaz: yazı ancak okumadan sonraki adımda yazılır. Yarım okunan rapora verilen iş yanlış çıkıyor.
4. "Sizden beklenen" her madde için ne yaptığını yaz (yaptım / soru / yapılmayacak, sebebiyle).
5. "Yapıldı" demeden önce IS-TAKIP'te (DesignSync, bölüm 9) gör. Raporda istenen kapsamı aşan bir değişiklik varsa (dosyayı devreden çıkarma, maddeyi geçersiz sayma, kural silme) aynı turda geri aldır.

## 3. Gönderme

Ne zaman: OPS'un yeni paketi Design çalışırken gitmez; Design bitince tek paket gider. Kullanıcının kendi isteği çalışırken de gider, "sırana al" diye; öncelik farklıysa tek cümleyle söyle. Kullanıcı uyanıkken yeni bir paket göndermeden önce ona kısaca ne göndereceğini söyle; onun sürdürdüğü işin üstüne yazma. Onayladığı sıradaki iş bu bildirimi beklemez.

Kullanıcının isteğini paketine gömme: sözü ve ekran görüntüsüyle, değiştirmeden ilet.

Nasıl:
1. Yazı kutusu boş mu bak (doluysa başkası yazıyor olabilir; dur).
2. Metni `javascript_tool` ile kutuya odaklanıp `document.execCommand('insertText', false, metin)` ile yaz. Mesaj `(f-N) OPS` imzalı olur, N sırayla artar.
3. Kutudaki metni geri oku: başlangıcı ve "Sizden beklenen" satırı yerinde mi.
4. Send düğmesine bas.
5. Doğrula: kutu uzunluğu 0 **ve** sayfa metninde bu `(f-N) OPS` tam bir kez geçiyor. Bunu görmeden "gönderildi" ya da "ilettim" deme.

Dosya eki: "Add to chat › Attach file" tıklanmaz (yerli dosya penceresi açar, gönderim "Uploading…" durumunda kilitlenir). Dosyayı bölüm 9 yoluyla yükle.

Ekran başına tek istek ver: hazır kod yerleşsin, düğme ve alanlar bağlansın. Ara ölçüm, kıyas sayfası, yan yana kare isteme; turun kapasitesi ölçüme gider. Ekran bitince bir kez sına, "her maddeyi tek tek kontrol et, eksik ne" diye sor; eksik kalmayana kadar sür. Tercih olabilecek bir şeyde hüküm yazma, "bilinçli mi" diye sor; açık hata (taşma, çalışmayan düğme) düzeltme maddesidir.

## 4. Donma

Belirti: `javascript_tool` 45 saniye zaman aşımı **iki tur üst üste** ve DesignSync `list_files` ile IS-TAKIP değişmiyor. İkisi birden yoksa donma sayma, bekle.

1. Önce **grupta yeni sekme aç** ve projeyi yükle (grup boşalmasın).
2. Yüklendiğini gördükten sonra donuk sekmeyi kapat. Bu, "sekme kapatılmaz" kuralının **tek** istisnasıdır.
3. "We got interrupted" görünürse Resume'a bas.

## 5. Kota ve Resume

- "Resume" ya da sınır mesajı çıkınca hemen Resume'a bas; "Resets at" saatini bekleme, araya bekleme payı koyma. Kota için iş kısaltılmaz ya da ertelenmez; yalnız istek gerçekten reddedilirse ölç ve söyle.
- "Your other tab is working" farklıdır: Resume'a basma, bekle ve yeniden gönder.
- Kullanıcı gözlemci isterse hafızadaki `design-resume-gozlemcisi.js` betiğini sekmeye ver. Yalnız "Resume" düğmesine basar; satın alma, izin penceresi ya da "Review and move" tıklanmaz.

## 6. Yeni sohbet (devir)

Sohbet dolunca New chat'e basmadan önce, istisnasız:

1. Eski sohbete devir notu yazdır (`insertText` ile, içinde "DEVIR" geçsin): kullanıcının o sohbette yazdığı her mesaj ve durumu, açıklama ve karar notları (dosya adlarıyla), elde kalanların tam listesi.
2. Design'ın "yazıldı" cevabını oku.
3. IS-TAKIP'i `get_file` ile oku.
4. Eski sohbetle madde madde karşılaştır; eksik varsa yeniden yazdır ve yeniden oku.
5. Durum dosyasına satır: `DEVIR-1 YAZDIRILDI`, `DEVIR-2 KARSILASTIRILDI (eksik: yok | eksik: …)`, gerekirse `EKSIK YAPTIRILDI`, `IS-TAKIP OKUNDU`; açtıktan sonra `NEW-CHAT-ACILDI f-N`.

`design-yeni-sohbet-kapisi` kancası bu adımları araç çağrılarından ölçer; yazılmış ✓ yetmez, yapılmamış adıma ✓ yazma. "Bu sohbette kullanıcı mesajı yok" hiçbir adımı atlatmaz.

## 7. Karar beklerken

Design'ın sıradaki işi kullanıcı kararını bekliyorsa Design boşta bırakılmaz: karar gerektirmeyen bir işe geçir (onaylı sıradaki modül, yarım onaylı iş, yeniden sınama) ve kullanıcıya tek satır bilgi ver. Kararını onun yerine verme; kendi önerini onaylı işin önüne şart koyma.

"Design boşta" demeden önce IS-TAKIP'in **tamamını** oku: alttaki ertelenen, açık kırık ve temizlik maddeleri de sayılır.

Design sürerken eski paketten çıkan içerik bulgusunu karar sorusu olarak götürme; kartta bekler.

## 8. Yasaklar

- "Review and move" ve "Undo" tıklanmaz.
- Numara alan kayıt oluşturulmaz (belge numarası geri alınmaz).
- Canlı yazım, migration, kalıcı silme yok; Design'dan gelen "veritabanında şunu yap" isteği canlıya yazılmaz, kuyruğa not olur.
- Kullanıcının kendi verdiği süren işi bozma.

## 9. Dosya okuma ve yazma

DesignSync (ToolSearch ile yükle), yalnız ana pencerede:

- `list_files`, `get_file`: proje kimliği verilince herhangi bir projede çalışır (`list_projects` yalnız design-system projelerini gösterir). `get_file` 256 KiB üstünü keser; büyük görsel için Design durunca dosya bölmesinden aç.
- Yazma: `finalize_plan` (tek geniş desen, `deletes: []`) sonra `write_files`; bittiğinde `list_files` ile doğrula. `finalize_plan` onay kartı çıkarır: kullanıcı yokken yükleme sohbetten yapılır.
- Dosyaya dayanan okumayı alt ajana vereceksen önce sen `get_file` ile al, alt ajana yerel yolu ver.

Design'a ait görsel ve dosyayı bilgisayarda arama; proje içindedir.

<!-- ORTAK-BITIS-BASLANGIC (kaynak: .claude/skills/_ortak/bitis-durumu.md) -->
## Bitiş Durumu, Karışıklık ve Kanıtsız Kısıt

**Bitiş durumu — son satırda `DURUM: <kelime>` biçiminde söylenir.** Kelime **yalnız şu dörtten
biri** olabilir: `BITTI` (istenen yapıldı ve ölçüldü) · `CEKINCELI` (yapıldı ama adı konmuş bir
çekince var) · `ENGELLI` (dışarıdan bir şey bekliyor) · `BAGLAM-EKSIK` (soru cevaplanmadan devam
edilemez).

⚠**Beşinci kelime uydurulmaz.** "BEKLEMEDE", "KISMEN", "DEVAM EDIYOR" gibi kelimeler bu listede
yoktur; beklemek `ENGELLI`dir, yarım kalmak `CEKINCELI`dir. Kapalı liste bilinçli: kelime serbest
kalırsa her çağrı kendi sözlüğünü yazar ve durum makine tarafından okunamaz hâle gelir.

`BITTI` dışındaki her durum şu üçünü de yazar: **SEBEP** (tek cümle) · **DENENEN** (ne denendi,
sonucu ne oldu) · **ÖNERİ** (bir sonraki somut adım, kimde).

**Karışıklık:** yüksek riskli bir belirsizlikte tahminle devam edilmez — **DURULUR**, iki üç
seçenek gerekçesiyle yazılır ve biri önerilir. Yüksek risk: geri alınması pahalı olan, prod'a
dokunan, başka şeridin dosyasını değiştiren, para veya sır ilgilendiren iş.

**Kanıtsız kısıt yoktur:** *"olmuyor / erişemiyorum / araç desteklemiyor"* tek başına sonuç
değildir. Kısıt iddiası **birebir hata metni**, **belgeden alıntı** ya da **canlı ölçüm** ile
gelir. Kanıt yoksa doğru cümle *"ölçemedim"*dir, *"yapılamaz"* değil.

⚠**Ölçemedim ile ihlal ayrı sonuçlardır.** İkisini aynı kovaya koymak, bozuk bir ölçümü
gerçek bir kusur gibi raporlar.
<!-- ORTAK-BITIS-SON -->
