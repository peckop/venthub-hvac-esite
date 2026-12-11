# Yeni site Dalga 2: uygulayıcı setleri için skill yükü ölçümü (YTN-74)

Tarih: 12 Aralık 2026. Sahibi: YETENEK. Değişiklik yok, yalnız ölçüm ve öneri; tavan kararı OPS'ta.

## Kaynak ve yöntem

- İhtiyaç çıkarımı: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4, Dalga 2 satırı (Ürün 14 vitrin sayfası, Tasarım DS kalan 76 bileşen ve 16 PDF şablonu, Admin 8 panel ekranı, Satış 7 ekran).
- Boyutlar: `docs/audits/skill-departman-setleri-2026-09-30.json` içindeki `kb` değerleri (YTN-70 sonrası hâli). Tavan: set başına ön yükleme 35 KB, en çok 8 skill.
- **Bu çıkarım plandan yapıldı, ölçülmedi.** Dalga 1'de iki uygulayıcı çağrısı vardı (URN-188 D1-D3 ve D4, YTN-71 notu): ikisinde de tdd, testing, react-modern ön yüklü geldi, ama ikisi de sayfasız veri katmanıydı. Dalga 2'nin gerçek ihtiyacı ilk sayfa çağrısında yeniden ölçülmeli.

## Bugünkü durum (uygulayıcı setleri)

| Departman | Ön yüklü | Toplam KB | Pay KB |
|---|---|---|---|
| Ürün | tdd 3,5 + testing 17,4 + react-modern 13,7 | 34,6 | 0,4 |
| Tasarım | tdd 3,5 + testing 17,4 + venthub-tasarim-dili 12,4 | 33,3 | 1,7 |
| Admin | tdd 3,5 + testing 17,4 + typescript-strict 10,2 | 31,1 | 3,9 |
| Satış | tdd 3,5 + testing 17,4 + payments-webhooks 9,0 | 29,9 | 5,1 |

## Dalga 2'nin istediği küme (plandan çıkarım) ve sığıp sığmadığı

| Departman | İstenen küme | Neden | Toplam KB | Sığar mı (35) |
|---|---|---|---|---|
| Ürün | tdd, testing, react-modern, i18n-conventions | 14 RSC sayfası; her sayfada metin sözlükten (kural 7, plan §2.7) | 51,4 | Hayır, 16,4 aşım |
| Tasarım | tdd, testing, tasarim-dili, react-modern | 76 bileşen React; PDF şablon için pdf (8,2) ayrıca | 47,0 (pdf ile 55,2) | Hayır, 12,0 aşım |
| Admin | tdd, testing, typescript-strict, react-modern, i18n-conventions | 8 panel ekranı; yetki ekranlarında supabase-security (16,3) ayrıca | 61,6 (güvenlikle 77,9) | Hayır, 26,6 aşım |
| Satış | tdd, testing, payments-webhooks, react-modern, i18n-conventions | TeklifFormu ve 6 panel ekranı | 60,4 | Hayır, 25,4 aşım |

Dört set de, Dalga 1'in dört KB'lık küçük payıyla, Dalga 2'nin sayfa işini taşıyamaz. Ortak kalem testing: 17,4 KB, dört setin yarısı.

## Seçenekler

**Seçenek 1 (önerilen): testing ön yüklemesi çıkar, adıyla çağrılır; tdd kalır.** Tavan değişmez.

| Departman | Ön yüklü | Toplam KB | Pay KB | Adıyla çağrılır |
|---|---|---|---|---|
| Ürün | tdd, react-modern, i18n-conventions | 34,0 | 1,0 | testing, supabase-security (yalnız Giris ve SifreYenile) |
| Tasarım | tdd, tasarim-dili, react-modern | 29,6 | 5,4 | testing, pdf (şablonlar) |
| Admin | tdd, typescript-strict, react-modern | 27,4 | 7,6 | testing, i18n-conventions, supabase-security |
| Satış | tdd, payments-webhooks, react-modern | 26,2 | 8,8 | testing, i18n-conventions |

Dayanak: tdd (3,5 KB) test-önce disiplinini taşıyor, bunu Dalga 1 çağrısı kanıtladı (URN-188 D1-D3'te sabotaj yakalandı ve geri alındı). testing'in 17,4 KB'lık ön yüklemesinin ek getirisi ölçülmedi. Risk: uygulayıcı testing'i çağırmayı unutabilir; ilk Dalga 2 çağrısında testing'in Skill aracıyla çağrılıp çağrılmadığı ölçülür, çağrılmıyorsa Seçenek 2'ye geçilir.

Admin ve Satış'ta i18n-conventions adıyla kalıyor çünkü ön yükleme payı yetmiyor (27,4 + 16,8 = 44,2; 26,2 + 16,8 = 43,0). İsteğe bağlı: Admin'de typescript-strict çıkarılıp i18n-conventions ön yüklenirse 34,0 KB olur, ama alan mantığında tip sıkılığı kaybolur; önerilmez.

**Seçenek 2: tavan kararı.** Dört set için en az 62 KB gerekir (Admin güvenlik hariç 61,6). Maliyet: her alt ajan çağrısı bu kadar ek bağlam taşır; paralel maestro dalgalarında çarpılır. Jeton karşılığı ölçülmedi. Tavan artışı Recep kararıdır; yalnız Seçenek 1'in pilotu testing eksikliğini gösterirse önerilir.

**Seçenek 3: gövde budama.** testing (17,4) ve i18n-conventions (16,8) skill-creator ile yarıya yakın budanır; tavan sabit. Tek başına yetmez: Ürün'de tdd 3,5 + react-modern 13,7 + i18n 10 + testing 10 = 37,2 hâlâ aşar. Seçenek 1 ile birleştirilebilir (testing adıyla çağrılırken küçük gövde daha ucuz yüklenir). Eval seti (YTN-73: testing 12/8) regresyonu ölçer.

## Önerim

Seçenek 1. Setler bu raporla değişmiyor; OPS onay verirse YETENEK ayrı bir uygulama kartı açar (set JSON ve ajan tanımı üreticisiyle, ilk Dalga 2 sayfa çağrısından önce). Tavan kararı gerekmez. Ölçüm tetiği: ilk Dalga 2 çağrısında testing'in adıyla çağrılıp çağrılmadığı ve çağrılan skill'lerin sıklığı (Dalga 1 ölçümündeki yöntemle, oturum dökümünden).

## Sınırlar

- İhtiyaç plandan çıkarıldı; Dalga 1 çağrıları sayfasızdı.
- Jeton maliyeti ölçülmedi, yalnız KB.
- Tasarım PDF şablonları ve Admin yetki ekranları için ek skill (pdf, supabase-security) adıyla çağrıya bırakıldı; eval komşu negatifleri bu raporda koşulmadı.
