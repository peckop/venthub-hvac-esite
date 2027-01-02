# Kanca ölçümü: son 30 gün (ARC-417)

Ölçüm: 16 Aralık 2026. Pencere: 16 Kasım 00:00 → 16 Aralık 23:59 (+03). Salt okuma (araştırmacı alt ajan); kanca ve ayar değiştirilmedi. Bu rapor **ölçümdür, gevşetme önerisi içermez**; gevşetme kararı sahibindir.

Kaynaklar: oturum dökümleri (1775 dosya, 4,47 milyon satır), `kanca-sayac.jsonl`, izin kayıtları, `done-kapisi.log`, `settings.json`. Bugün kayıtlı kanca 93 (ARC-320'de 77).

## Sınırlar (tablodan önce okunur)

- Döküm yalnız çıktı ya da hata üreten koşumu kaydeder; sessiz izin görünmez, tetik sayıları alt sınırdır. Tam tetik yalnız sayaçta kayıtlı 19 kanca için var.
- PreToolUse exit-2 reddi ve Stop blokları dökümde görünmüyor. "0 görünür", "karar yok" demek değil, "kanal görünmüyor" demektir.
- Sayaçta oturum kimliği `-` olan kayıtlar bağlama bağlanamadı. 17 isimsiz kanca sınıflandırılmadı.
- Gerçek / yanlış / belirsiz sınıfı durdurmadan sonraki eylemlere bakılarak verildi (tohumlu örnek, toplam 84). Kural metinleri okunmadı.
  - **Gerçek:** kapı olmasaydı kanıtsız, yanlış ya da zararlı durum oluşurdu ve sonraki eylemler eksiği kapattı.
  - **Yanlış:** eylem zararsız ya da yetkiliydi, ya da tetik eylemle ilgisizdi.
  - **Belirsiz:** bağlam yok ya da iki yorum da mümkün.

## Durduran, reddeden ve soran kancalar

| Kanca | 30 gün tetik | Durdurma | Örnek | Gerçek | Yanlış | Belirsiz | Not |
|---|---|---|---|---|---|---|---|
| izin-istegi-kapisi | 41 karar | 23 ret | 15 | 0 | 12 | 3 | 11 örnek oturum scratchpad'ine yazımın reddi |
| precompact-durum-kapisi | 1182 | 294 ret | 15 | 6 | 0 | 9 | 294 reddin tamamı tek oturumda (iki günde 66 + 228) |
| agir-komut-kilidi | 701 | 13 ret | 13 | 5 | 3 | 5 | gerçekler kilit çakışmasını önledi; yanlışlar hafif komutlar |
| pencere-kilidi-kapisi | 4424 | 9 ret | 9 | 0 | 0 | 9 | oturum kimliği yok |
| duzenleme-ani-lint | 3596 | 5 ret | 5 | 0 | 0 | 5 | oturum kimliği yok |
| sql-yazma-kapisi | 648 | 12 sor | 12 | 0 | 0 | 12 | sorgu metni ölçümde yok |
| done-kanit-kapisi | 700 | 52 ret | 15 | 12 | 0 | 3 | 12'si "verify raporu yok", 3'ü needs_human |
| push-kapisi | 30 (döküm) | görünmüyor | 0 | - | - | - | 28 çağrıda zaman aşımı, karar üretilmedi |
| bash-write-guard | 5 (döküm) | görünmüyor | 0 | - | - | - | 4 ReferenceError kaydı (`kabukDuzeyindeMi`); güncel dosyada tanım var, hangi sürüme ait ölçülmedi |
| kanban-kanit-yolu-kapisi | ölçülemedi | görünmüyor | 0 | - | - | - | ayrı günlük yok |
| son-soz-gate, kartsiz-beklenti-kapisi, soz-bekcisi (Stop) | döküm 1 / 9 / 6 | ölçülemedi | - | - | - | - | Stop blokları dökümde yok |
| gh-api-kapisi / env-yazma-kapisi / sensitive-path-guard | 23 / 21 / 180 | 23 / 21 / 13 sor | - | - | - | - | yalnız sayı |

## Uyarı-only kancalar (çıktı kaydı / uyarı sayısı)

defter-tazelik-satiri 2801 / 2217 · kart-numara-bildirimi 936 (sayaç) · board 783 / 688 · sabit-dersler 768 · soz-bekcisi-hatirlatma 702 / 0 (13 zaman aşımı) · sage-yazim-sayaci 643 / 627 · hafiza-yedek 639 / 56 · onceki-calisma-kapisi 554 / 379 · graphify arama kancası 483 (28 zaman aşımı) · kart-alani-kapisi 446 / 273 · gorev-tazelik-satiri 445 / 444 · sage-dosya-dersi 420 / 9 · olcum-satiri-uyarisi 213 / 0 · bash-write-audit 33 394 kayıt (çoğu stderr, modele gitmez).

## ARC-320 (7 gün, Kasım başı) ile kaba karşılaştırma

izin-istegi reddi 10 → 23; done-kanit reddi 24 → 52; sql-yazma-kapisi 0 eşleşme → 648 karar (matcher sonradan çalışmaya başladı). bash-write-guard (136), push-kapisi (85), son-soz-gate (22) ve kartsiz-beklenti (107) retleri bu ölçümde görünmüyor: kanal kaybı mı gerçek azalma mı ayrılamıyor. İki pencere uzunluğu farklıdır, sayılar oran olarak kıyaslanmaz.

## Ölçüm boşluğu ve sonraki adım adayları

1. Ret kanalları (exit 2, Stop bloku) sayaca yazılmadan bu kancalarda gerçek/yanlış oranı çıkmaz.
2. push-kapisi zaman aşımı ve precompact döngüsü ayrıca incelenmeli.
3. sql-yazma-kapisi sorgu metniyle yeniden ölçülmeli.
