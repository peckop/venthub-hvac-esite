---
paths:
  - ".github/workflows/**"
  - ".github/dependabot.yml"
  - "package.json"
  - "pnpm-lock.yaml"
  - "scripts/ci/**"
  - "docs/standards/bagimlilik-kararlari.md"
---

# ALTYAPI: departmana özgü iş kuralları (başlıklar; yol kapsamlı, üretilmiş)

Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`, veri `scripts/belge/rol-is-kurallari.json`); elle düzenleme. Yukarıdaki yollardaki dosyaya dokununca yüklenir. Gerekçeli tam metin ve olaylar: `docs/roller/ALTYAPI-kurallar.md` "Departmana özgü iş kuralları"; ders listesi aynı dosyada "Aynı ders ikinci kez".

1. İzin, aksiyon ve sır. İş akışına `permissions:` yazılınca `contents: read` ZORUNLUDUR.
2. Tetik ve olay süzgeci.
3. Önbellekli taban.
4. Aynı PR'da üç parça. Yeni iş akışı ya da kapı betiği tek PR'da şunlarla gelir: sabotajlı test, `test-haritasi.json` satırı.
5. Birleştirme sırası ve sahibi. Araç envanteri ve `test-haritasi.json`'a dokunan PR'lar SIRAYLA birleşir; dal master'la çakışırsa master dala MERGE edilir, normal push.
6. Done kanıtı ve doğrulayıcı. Kanban `command` kontrolünde `pnpm` komutu doğrulayıcıda reddedilir.
7. Zamanlı betik ve gerçek bağlam. Zamanlı betik ya da başka ortamdan alınan bir değer düzeltildiyse ilk iş gerçek bağlamda koşudur.
8. Güvenlik kilidi ve ölçüm defteri işi. Kart açılırken işin yol tablosu karta yazılır.
