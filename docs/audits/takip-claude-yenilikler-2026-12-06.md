# TAKIP: Claude güncellemesi (6 Aralık 2026 akşamı), 2.1.323 sonrası

Kart: TKP-4. Önceki ölçüm: `takip-claude-yenilikler-2026-11-11.md` (2.1.322'ye kadar) ve TKP-3 (15 Kasım, 2.1.323/325). Bu belge onun üstüne tarihli ektir; envanter baştan çıkarılmadı. Kaynak: resmî CHANGELOG (`anthropics/claude-code`, 6 Aralık'ta `gh api` ile indirildi; 2.1.324 numarası CHANGELOG'da yok), `claude --version`, `npm view`, masaüstü kurulum dizini.

## 1. Sürümler (ölçüldü, 6 Aralık 19:16 TSİ)

| Parça | Sürüm | Nasıl ölçüldü |
|---|---|---|
| Terminal Claude Code (`~/.local/bin/claude`) | 2.1.323 | `claude --version` |
| npm'deki son sürüm | 2.1.337 | `npm view @anthropic-ai/claude-code version` (terminal 14 sürüm geride) |
| Masaüstü uygulaması (Windows paketi) | 18.35363.2 | `Get-AppxPackage Claude`, claude.exe dosya sürümü aynı |
| Masaüstüne gömülü Claude Code | 2.1.335 | `%APPDATA%\Claude\claude-code\2.1.335` klasörü 6 Aralık 19:02'de oluştu; öncekisi 2.1.334 (2 Aralık) |

Sınır: gömülü sürüm klasör adından okundu, çalışan sürecin kendisinden değil. Pencereler uygulama yeniden açılınca 2.1.335'e geçer; açık pencerenin hangi sürümde koştuğu ölçülmedi. 11 Kasım'da masaüstü 2.1.321'di.

## 2. 2.1.323 sonrası: ne çıktı · bize faydası · risk · kime iş

| Ne çıktı (sürüm) | Bize faydası | Risk | Kime |
|---|---|---|---|
| Otomatik sıkıştırma "yaklaşık 400K"ya iniyor, 1M modellerde, `-p` ve SDK dahil, kademeli açılıyor; `/config`'te Auto-compact penceresi satırı (2.1.334); masaüstü Code sekmesi 200K altı `CLAUDE_CODE_AUTO_COMPACT_WINDOW` değerini yok sayıyor (2.1.332) | Etkili eşiği görüp ölçebiliriz | Kural metnimiz 500k/470k diyor; kullanıcı env'inde `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50` var. Eşik fiilen 400K ise "COMPACT YAKIN" uyarısı geç gelir | ARAÇ: eşiği `/config`'ten ölç; HARİTA: ölçüme göre kural metni |
| `Interrupt` kanca olayı (kesen kişi mi, başka oturum mu, sistem mi) (2.1.335) | Pencere kesilince durum dosyası yazdıran kanca mümkün | Yeni olay; kanca sözleşmesine eklenmedi | ARAÇ |
| `PreSkillShellCommand` kanca olayı, yetenek açılırken içindeki kabuk komutunu reddedebilir (2.1.332) | Yetenek içi komutlara kapı | 2.1.331 ve eski sürümde bu adı yazan ayar dosyası açılışta diyalog açıyor (terminal 2.1.323 hâlâ eski) | ARAÇ |
| Kanca çıktısı sonsuz akınca donma ve bellek şişmesi giderildi; 50.000 karakter üstü kanca günlüğü kısaltılıyor; çok jokerli izin kuralında donma giderildi (2.1.332) | 80 kancalı kurulumda en gerçekçi kilitlenme sebepleri kapanıyor | Yok | bilgi |
| Windows'ta uzun Bash komutları Git Bash'e eksik gidiyordu, artık bütün gidiyor ya da açık mesajla reddediliyor; `disableWindowsBashCommandSplit` yönetilen ayar (2.1.335, Pro ve Max) | Windows + Git Bash kurulumumuzda doğrudan etkili | Davranış değişti, uzun komut artık sessizce kırpılmaz | ARAÇ: uzun kanca komutlarını dene |
| Silinen işlemlerin Windows'ta sürmesi giderildi (2.1.336) | Takılı `rm` gibi artıklar azalır | Yok | bilgi |
| Başka oturumdan gelen bekleyen mesaj sorusuna "Always deliver" seçeneği (2.1.332); oturumlar arası mesajlaşma notları iyileşti (2.1.328, 2.1.327) | 5 Aralık'taki "mesaj sessizce düşebilir" ve `crossSessionInbound` maddesine yerleşik cevap | İzin davranışı; ayar değişikliği Recep kararı | OPS (Recep'e) |
| Paralel worktree ajanlarında "commondir" hatası giderildi (2.1.335), worktree başlangıç dalı hataları giderildi (2.1.334), worktree'ye geçince CLAUDE.md'nin iki kez yüklenmesi giderildi (2.1.332) | Uygulayıcıya ayrı çalışma kopyası pilotunun önündeki engeller kalkıyor | Yok | ARAÇ |
| Yetenekler MCP sunucusundan gelebiliyor, beta (2.1.332); `/plugin install <git adresi>` (2.1.337); kancalara `built_in` MCP bilgisi (2.1.337) | Şimdilik kullanım yok | Dış kaynaktan eklenti kurmak kapı gerektirir (arac-envanteri-standard dört kapı) | bilgi |
| Sıkıştırma "vazgeçti" satırı, özet çıktı sınırını aşınca kısa özet isteme, "Prompt is too long" döngüsü giderildi (2.1.332, 2.1.336) | Sıkıştırma sürprizleri azalır | Yok | bilgi |
| Okuma, @-anma ve sıkıştırmanın yazan olmayan adlandırılmış boruda takılması 20 sn'de bitiyor (2.1.332) | Gizli anahtar yöneticisinden bağlanan `.env` takılmaz | Yok | bilgi |
| Yalnız yönetici kuruluşlarında: yerel MCP sunucularını durdurma, hooks ve durum satırını konsoldan dağıtma, `allowedAdminConsoleOrgUUIDs` (2.1.335, 2.1.336); yönetilen pazar yeri otomatik güncelleme 30 Kasım'dan sonra varsayılan (2.1.331) | Bize doğrudan yok | Kuruluş yönetimi kullandığımız doğrulanmadı; kullanmıyorsak etkisiz | bilgi |
| IDE eklentisi ve masaüstü yardımcı süreçleri `/list-agents` ve `claude agents` listesinde oturum gibi görünüyordu, giderildi (2.1.337) | Pencere sayımı daha doğru | Yok | bilgi |

## 3. 5 Aralık özetindeki 60 özellik: durum farkı

60 satır tek tek yeniden sınanmadı; sürüm notlarından yalnız etkilenen satırlar işaretlendi. Sayım (17 tam · 18 kısmen · 19 hiç · 6 ölçülemedi) bizim kurulumdan değişmediği için aynen duruyor. Değişen kurulum ölçülmedi: `settings.json` 6 Aralık 19:03'te başkası tarafından değişti, farkı okunmadı.

| Satır | Önceki durum | Değişiklik |
|---|---|---|
| Etkili sıkıştırma eşiği (ölçülemedi) | belge 400K'dan söz ediyor | 2.1.334 CHANGELOG'u ve `/config` satırı doğruluyor; hâlâ bizdeki gerçek değer ölçülmedi |
| Oturumlar arası mesajı kabul etme (`crossSessionInbound`) | Recep kararı bekliyor | "Always deliver" seçeneği geldi, karar seçenekleri genişledi |
| Kancalar: olay seti | `Interrupt` yoktu | yeni olay (2.1.335) |
| Kancalar: yetenek kabuk komutu | yoktu | `PreSkillShellCommand` (2.1.332) |
| Uygulayıcıya ayrı çalışma kopyası (hiç) | engel: paralel başlatma hatası | engel giderildi (2.1.335), kullanım hâlâ 0 |
| Windows Git Bash (satır yok) | uzun komut kırpılıyordu | düzeltildi (2.1.335) |
| Ekip modu (deneysel) | ayar açık, kullanılmıyor | CHANGELOG'da yeni bilgi yok; "adlı alt ajan sessizce ekip üyesi olur" davranışı kalktı mı ölçülmedi |
| "Okuyucunun ölçemedikleri": CHANGELOG 2.1.302–2.1.325 | okunmamıştı | 2.1.323'ten sonrası bu belgede okundu; 2.1.302–2.1.322 aralığı 11 Kasım raporunda var, arada 2.1.324 numarası CHANGELOG'da yok |
| Kalkan özellik | | sürüm notlarında 2.1.323 sonrası listede kalkan yerleşik özellik görülmedi; `pluginDigests` ayarı 2.1.325'te kullanımdan kalktı ve yok sayılıyor, bizde kullanım aranmadı |

## 4. Açık kalanlar

- Terminal CLI 2.1.323'te kaldı; yükseltme ARAÇ'ın yükseltme planına tabidir (pencereler kapalıyken, zamanı Recep ve OPS belirler).
- Gömülü sürümün çalışan süreçten doğrulanması, açık pencerelerin hangi sürümde koştuğu, `settings.json` farkı ölçülmedi.
