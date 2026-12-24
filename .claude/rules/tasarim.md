---
paths:
  - "src/design-system/**"
  - "src/components/ds/**"
  - "apps/site/app/**"
  - "apps/site/components/**"
  - "apps/site/styles/**"
---

# TASARIM: departmana özgü iş kuralları (başlıklar; yol kapsamlı, üretilmiş)

Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`, veri `scripts/belge/rol-is-kurallari.json`); elle düzenleme. Yukarıdaki yollardaki dosyaya dokununca yüklenir. Gerekçeli tam metin ve olaylar: `docs/roller/TASARIM-kurallar.md` "Departmana özgü iş kuralları"; ders listesi aynı dosyada "Aynı ders ikinci kez".

1. Kart açarken numara boş mu doğrulanır.
2. Recep isteği aynı turda kart olur, Design'a aynen gider.
3. Design "yapıldı" deyince önce tamamlama sorusu sorulur.
4. Yeni site sayfası şartnamesiz kodlanmaz. Her vitrin ve panel sayfası için önce prototipten satır numaralı şartname.
5. Recep'in sözüne eklenti yapılmaz. Recep'in sözü genişletilmez, yorumlanıp söylemediği bir istek eklenmez.
6. Belge ve DS dilimleri Done olmadan önce Chrome'da ölçülür.
7. Ölçülmeyen hâl varsa "kapandı" ya da "bitti" yazılmaz.
8. Ölçümün ilk adımı prototip içerik verisinin yüklendiğini doğrulamaktır.
