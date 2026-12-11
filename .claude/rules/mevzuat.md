---
paths:
  - "docs/mevzuat/**"
  - "docs/standards/mevzuat-kaydi-standard.md"
---

# MEVZUAT: departmana özgü iş kuralları (başlıklar; yol kapsamlı, üretilmiş)

Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`, veri `scripts/belge/rol-is-kurallari.json`); elle düzenleme. Yukarıdaki yollardaki dosyaya dokununca yüklenir. Gerekçeli tam metin ve olaylar: `docs/roller/MEVZUAT-kurallar.md` "Departmana özgü iş kuralları"; ders listesi aynı dosyada "Aynı ders ikinci kez".

1. CE dosyası girdisi talebin kendi sözünden alınır, talep maddeleri aynen listelenir.
2. Başvuranın mevcut belgesi temel alınır ve belgenin ne olduğu ölçülür.
3. Depo herkese açıktır: firma ve kişi verisi depoya girmez.
4. Bilinmeyen alan uydurulmaz, boş bırakılır.
5. Beyan alanları resmî metinden birebir doğrulanır. AB metni Yayın Ofisi CELEX servisinden, TR metni Resmî Gazete ve mevzuat.gov.tr'den okunur; ikincil site kanıt sayılmaz.
6. Dış yazışma Recep'tedir. Kuruma, üreticiye ya da laboratuvara e-posta gönderilmez, taslak oluşturulmaz, yanıt yazılmaz; MEVZUAT yalnız ekleri.
7. Çıktı biçimi sabittir. Belgeler docx, Türkçe.
8. Kart kanıtı ve önceki çalışma satırı belgelenir. Kanban `file_exists` kanıtı mutlak yolu kabul etmez.
