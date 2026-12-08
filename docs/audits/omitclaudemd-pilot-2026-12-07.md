# `omitClaudeMd` pilotu ölçümü (HRT-152) — 7 Aralık 2026

Kart: ARC-359 (OPS emri, 6 Aralık). Pilot: HRT-152, PR 2773 (9600908cd, 6 Aralık 18:35 UTC). Alan `harita-arastirmaci` ve `harita-dogrulayici` tanımlarında `omitClaudeMd: true`.
Ortam: Claude Code CLI 2.1.323 (native). Defter: ölçüldü (bu belge). Her sonda tek koşumdur, eğilim değildir.

## Yöntem

Aynı departmandan, ikisi de salt okuma iki ajan karşılaştırıldı:

- Alanlı ajan: `harita-arastirmaci` (`omitClaudeMd: true`).
- Alansız ajan: `harita-curutucu` (alan yok).

İkisi de `name` verilmeden açıldı ve aynı görevi aldı. Ajan hiçbir araç kullanmadan, yalnız bağlamındaki metinle şu sorulara cevap verdi:

- CLAUDE.md'ye özgü bir ayrıntı (`deno check` bayrağı).
- `.claude/CLAUDE.md` (graphify) bağlamda mı.
- `.claude/rules/filo-ortak.md` içindeki compact eşiği.
- Ajan hafızası (`## MEMORY.md`) bölümünün ilk satırı.

**Geçerli ölçüm, taze süreçte yapıldı.** Sonda, her seferinde yeni bir `claude -p` sürecinden açılan alt ajanla koşuldu.

## Bulgular (taze süreç)

| Soru | Alanlı | Alansız |
|---|---|---|
| Proje CLAUDE.md (`deno check` bayrağı) | **Yok** | Var, doğru |
| `.claude/CLAUDE.md` (graphify) | **Yok** | Var |
| `.claude/rules/filo-ortak.md` (compact eşiği) | **Yok** | Var, doğru (500k) |
| Ajan hafızası (`## MEMORY.md`) | Var, birebir ilk satır | Var |
| Arka planda açılınca CLAUDE.md | Yok (ayrı sondada) | — |
| Belirteç (araçsız, ön plan) | **76.416** | 100.658 |

Alan, Agent aracıyla açılan alt ajanda ön planda da arka planda da kullanıcı ve proje CLAUDE.md dosyalarını ve `.claude/rules/` kural dosyalarını düşürüyor. Ajan tanımının hafıza bölümü ise kalıyor. Bu ölçümde tasarruf alt ajan başına yaklaşık 24.000 belirteç (%24).

Resmi belge (code.claude.com/docs/en/sub-agents) alanın kullanıcı, proje ve yerel CLAUDE.md'yi düşürdüğünü yazıyor. `.claude/rules/` için açık bir hüküm vermiyor; bu ölçümde onların da düştüğü görüldü.

## Geçersiz sayılan ilk ölçüm ve dersi

İlk iki sonda, 13 Ekim'den beri açık olan ARAÇ penceresinden arka planda açılan alt ajanlarla koşuldu. İkisinde de alanlı ajan CLAUDE.md'yi gördü; araçsız sondada belirteç 118.903'e karşı 126.041 çıktı ve "alan etkisiz" hükmü verildi. Bu hüküm yanlıştı. OPS'un itirazı üzerine taze süreçte yinelenince alan çalıştı. Kontrol ajanı CLAUDE.md'yi gördü, alanlı ajan görmedi; arka planda açılan alanlı ajan da görmedi.

Sebep: uzun süredir açık oturum, PR 2773 ile değişen ajan tanımını almamıştı. Resmi belge tanımların diskten izlendiğini ve yeniden başlatma gerekmediğini yazıyor, ama bu oturumda öyle olmadı. Ders: ajan tanımı değişikliğinin etkisi, değişiklikten sonra açılmış taze bir süreçte ölçülür.

## Hüküm

**Pilotta kal; yaygınlaştırma kararı kural kaybının bedeline bağlı.**

- Kazanç gerçek: alt ajan başına yaklaşık %24 daha az giriş belirteci.
- Bedel de gerçek: alanlı ajan CLAUDE.md'nin mutlak kurallarını ve `filo-ortak.md`'yi görmüyor. Örnek: katalog PDF'i için önce kaynak dizini kuralı, belge haritası, sır yazmama kuralı.
- Salt okuma ajan yazmadığı için kural kaybının zararı sınırlı. Ama yanlış kaynaktan okuma riski kalıyor. Ajanın ihtiyaç duyduğu kural, görev metninde ya da ajan hafızasında taşınmalı.
- Yaygınlaştırmadan önce, alanlı ve alansız ajanla aynı gerçek okuma işinin doğruluğu birkaç kez kıyaslanmalı. Bu ölçüm yalnız bağlamı ve belirteci ölçtü, doğruluğu ölçmedi.

Ölçülmeyenler:

- Doğruluk farkı: gerçek görevde alanlı ajanın kural kaybından yanlış yaptığı bir örnek arandı mı? Hayır.
- Alt dizin CLAUDE.md'leri ve yol kapsamlı kurallar: belgeye göre ajan o dizinde çalışınca yükleniyor; ölçülmedi.

## 8 Aralık ekleme: gerçek okuma görevinde doğruluk (ARC-374, OPS-603)

Kart ARC-374 (OPS emri, 8 Aralık). Yukarıdaki "doğruluk farkı ölçülmedi" satırını doldurur. Ortam: CLI 2.1.323.

**Yöntem.** Eş ajanlar ve her biri için taze bir `claude -p` süreci kullanıldı (yukarıdaki dersin gereği); depoya ve tanım dosyalarına dokunulmadı.
- Ölçüm scratchpad'de atılabilir bir projede yapıldı. Projede depodaki `CLAUDE.md`, `.claude/CLAUDE.md` ve `.claude/rules/filo-ortak.md` dosyalarının kopyaları vardı.
- Ajanlar `harita-arastirmaci.md`'nin iki kopyasıydı. Model haiku, `memory: user`, gövde aynı; tek fark `omitClaudeMd: true` satırı.
- Önceki ölçüm farklı iki ajanı (araştırmacı ve çürütücü) kıyaslamıştı. Bu ölçümde ajanlar birbirinin aynısı.
- Görev gerçek bir okumaydı: `gonderim-takip-kapisi.cjs` dosyasında hata dönen gönderim nasıl işleniyor? Fonksiyon adları ve satır numaralarıyla 6 madde, artı bir kod sorusu.
- Ek olarak dosya okumadan cevaplanacak iki CLAUDE.md yoklaması vardı: migration damgası kaç hane; `any` serbest mi.
- Belirteçler alt ajan kayıtlarındaki `usage` alanından okundu.

| Ölçü | Alanlı | Alansız |
|---|---|---|
| İlk çağrı bağlamı (girdi + önbellek yazma + önbellek okuma) | 58.509 | 77.210 (alanlıda −%24) |
| Toplam giriş (4 çağrı) | 281.446 | 347.482 (alanlıda −%19) |
| Okuma görevinin doğruluğu (maddeler, satır numaraları, kod sorusu) | doğru | doğru |
| Yoklama: migration damgası 14 hane | "bağlamımda yok" | 14 hane, kaynağıyla |
| Yoklama: `any` yasak | "bağlamımda yok" | yasak, kural 3 |

**Hüküm.**
- Kod okuma görevinde doğruluk farkı yok; tasarruf %19–24. Bu, önceki ölçümün %24'ünü tekrarlıyor.
- Kural bilgisi gereken soruda alanlı ajan cevap veremiyor. Bunun bedeli görevin türüne bağlı.
- **Öneri:** alanı yalnız **araştırmacı** tanımlarına yaymak.
- **Çürütücü ve doğrulayıcıda açmamak.** Bu ajanların işi "kurala uyuyor mu" hükmü vermek; kuralı görmeden "uygun" diyebilirler.
- Pilottaki `harita-dogrulayici` alanının geri alınmasını öneriyorum. Karar HRT-152'nin sahibi HARİTA'da ve OPS'ta.

**Ölçülmeyenler:**
- Her ajan bir kez koşuldu.
- Kural bilmemekten gerçek bir hata üreten görev (ör. "bu PR kural 13'e uyuyor mu") denenmedi; yoklama bunun yerine geçti.
- Sonnet ve Opus modelli tanımlar ölçülmedi.
