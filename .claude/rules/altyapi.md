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

1. İzin, aksiyon ve sır: `contents: read` zorunlu, `uses:` 40 haneli commit'e sabit, sır ve self-hosted yok.
2. Tetik ve olay süzgeci: bloklamayacak kapıya `pull_request` yok; `deployment_status` ortam ve duruma süzülür.
3. Önbellekli taban.
4. Aynı PR'da üç parça. Yeni iş akışı ya da kapı betiği tek PR'da şunlarla gelir: sabotajlı test, `test-haritasi.json` satırı.
5. Birleştirme sırası ve sahibi: workflow PR'ını müdür birleştirmez ve birleştirmeyi denemez.
6. Done kanıtı ve doğrulayıcı. Kanban `command` kontrolünde `pnpm` komutu doğrulayıcıda reddedilir.
7. Zamanlı betik ve gerçek bağlam. Zamanlı betik ya da başka ortamdan alınan bir değer düzeltildiyse ilk iş gerçek bağlamda koşudur.
8. Güvenlik kilidi ve ölçüm defteri: hüküm değiştiren düzeltme PR'ı çürütücü okumadan birleşmez.
