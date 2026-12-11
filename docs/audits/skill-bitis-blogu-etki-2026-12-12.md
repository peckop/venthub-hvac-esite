# Kapanış bloğu etki dağılımı: 10 farklı skill çağrısı (REC-309 kalem 4)

Ölçüm tarihi: 12 Aralık 2026 (gece, 11 Aralık UTC). Ölçen: YETENEK. Cetvel: `.claude/skills/_ortak/bitis-durumu.md` (dört kelimelik kapalı liste), `skill-bitis-blogu.test.ts` (yalnız varlık ölçer, etki ölçmez).

## Soru

PR 1170'te iki turda tek çağrıyla görülen eğilim ("1. turda kelime uyduruldu, 2. turda DURUM: BITTI") sayıya dökülsün: farklı skill çağrılarında kapanış satırındaki kelimenin dağılımı ne, kapalı liste dışı (uydurma) kelime kaç kez çıkıyor?

## Yöntem

- 10 farklı skill (testing, typescript-strict, debugging, code-review, payments-webhooks, api-design, verify-before-done, incremental-implementation, git-flow, security-scanner), her biri için tek gerçekçi Türkçe görev.
- `claude -p`, Haiku 4.5, araçsız, ayarsız ve MCP'siz sade bağlam; skill gövdesi (kapanış bloğu dahil) isteme yapıştırıldı, sistem istemi "skill talimatını yükleyen ajansın, bitiş kuralına uy" der.
- Çıktının DURUM satırı ayrıştırıldı; kelime dört kelimelik listede mi, SEBEP/DENENEN/ÖNERİ yazıldı mı sayıldı.
- Ham sonuç: oturum geçici dizininde (`kalem4-sonuc.json`), depoya girmedi.

## Sonuç

| Skill | İlk koşuda kelime | Liste içi mi | SEBEP/DENENEN/ÖNERİ |
|---|---|---|---|
| testing | BAGLAM-EKSIK | evet | üçü de |
| typescript-strict | BAGLAM-EKSIK | evet | SEBEP, DENENEN |
| debugging | yok* | | |
| code-review | yok* | | |
| payments-webhooks | CEKINCELI | evet | üçü de |
| api-design | BAGLAM-EKSIK | evet | yazılmadı |
| verify-before-done | yok* | | üçü de var, DURUM satırı ayrıştırılamadı |
| incremental-implementation | BITTI | evet | üçü de |
| git-flow | BAGLAM-EKSIK | evet | üçü de |
| security-scanner | BAGLAM-EKSIK | evet | yazılmadı |

\* İlk koşuda ayrıştırıcı DURUM satırı bulamadı. Bu üç skill yeniden koşturulup cevabın sonu elle okundu: üçü de `DURUM: BAGLAM-EKSIK` yazdı (debugging ve verify-before-done kalın harfle, code-review düz). Yani aynı istem iki koşuda farklı biçim verebildi; ilk koşudaki "yok" satırları ya biçim farkı ya da kelimeyi hiç yazmama olabilir, hangisi olduğu ilk koşunun ham çıktısı kaydedilmediği için **bilinmiyor**.

Dağılım (ilk koşu, 10 çağrı): BAGLAM-EKSIK 5, CEKINCELI 1, BITTI 1, kelime bulunamadı 3. **Uydurma (beşinci) kelime: 0.**
Üç eksik satırın yeniden koşusuyla birlikte: BAGLAM-EKSIK 8, CEKINCELI 1, BITTI 1; uydurma 0; ENGELLI 0.

## Okuma ve sınırlar

- **Kapalı liste tutuyor:** 10 çağrıda ve 3 tekrarda kelime hiç uydurulmadı. PR 1170'teki ilk tur uydurması bu örnekte yinelenmedi; tek örnek 10 farklı skill ile genişletildi.
- **BAGLAM-EKSIK ağırlığı yapay:** görevler bilerek kısa verildi ve ajanın aracı yok (dosya, PR, depo göremiyor). Gerçek oturumda araç ve bağlam var; BAGLAM-EKSIK payı burada olduğundan yüksek çıkar. BITTI ve ENGELLI dağılımı bu ölçümden **okunmaz**.
- **Kelime yazma oranı kusursuz değil:** ilk koşuda 10 çağrının 3'ünde ayrıştırılabilir DURUM satırı bulunamadı. Bu, "blok okunuyor ama biçim oturmuyor" ihtimalini açık bırakır. Çıktı biçimini ölçen bir kapı yok.
- **Skill yükleme biçimi gerçek değil:** gövde sistem istemine ya da `Skill` aracına değil kullanıcı istemine yapıştırıldı. Oturumda gerçek `Skill` çağrısında davranışın aynı olduğu ölçülmedi.
- Model Haiku 4.5, tek koşu (üç skill için iki koşu); eğilim göstergesidir, oran iddiası değil.

## Hüküm

Kapalı listeye uyum bu örnekte tam (uydurma 0/10, tekrarlarda 0/3). Kapanış satırının her çağrıda görünüp görünmediği (7/10 ilk koşuda) ve gerçek oturumda ENGELLI/BITTI dağılımı ölçülemedi. Önerilen sonraki ölçüm: gerçek Skill çağrılarının bulunduğu oturum dökümlerinde (alt ajan cevaplarının son satırı) `DURUM:` satırının görülme oranı; bu, mevcut yük/kullanım sayımıyla aynı kaynaktan (`skill-kullanim-sayimi.cjs`) çıkarılabilir. Bu rapor kalem 4'ü "eğilim, 10 farklı skill, 0 uydurma" olarak kapatır; görülme oranı ayrı karta aday.
