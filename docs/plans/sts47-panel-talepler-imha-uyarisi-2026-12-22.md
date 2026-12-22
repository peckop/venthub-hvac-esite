# STS-47 — Panelde "Siteden gelen talepler" listesi + imha cron uyarısı (plan)

Tarih: 22 Aralık 2026 · Sahip: SATIŞ (OPS emri, SATIS-kurallar yeni-site sahiplik satırı) · Cetvel: docs/standards/yeni-site-sayfa-yapim-standard.md (S1, S13, §7), docs/roller/SATIS-kurallar.md, data-governance (kişisel veri loglanmaz), rendering-cache (panel dinamik). Önceki çalışma: Kanban STS-46 planı (§4), STS-48 (imha günlüğü), araştırmacı haritası 22 Aralık.

## Kapsam
1. `/panel/talepler`: salt okunur tablo (referans, tür, ad/firma, iletişim, ürün sayısı/ihtiyaç özeti, durum, tarih), satır açılınca tam içerik, tür + durum süzgeci, türetme düğmeleri pasif.
2. İmha uyarısı: `satis_talep_imha_gunlugu` son koşum zamanı 36 saatten eskiyse ya da hiç kayıt yoksa uyarı; okunamazsa "ölçülemedi" (yeşil değil). Yalnız talepler sayfasında.
3. Migration YOK (iki tablo da SELECT RLS ile okunur). Yeni uç yok. Canlıya dokunan adım yok; PR-D (gönderimin açılması) bu PR birleşmeden açılmaz.

## Kararlar
- Veri yalnız oturumlu sunucu istemcisiyle (`supabaseSunucuIstemcisi`), service_role yok, kişisel veri loglanmaz, dışa aktarma yok.
- Kapı: sayfa ilk satırda `panelKapisi()`; panel rol kümesi admin + super_admin. RLS ise sales'i de okutur: sales panele giremez. Güvenli yön korunur; OPS'a ayrı soru (sales girişi PANEL_ROLLERI değişikliğidir, bu PR'ın dışı).
- "Kayıt yok" ile "okunamadı" ayrı durum: sorgu hata verirse (migration uygulanmamış, yetki yok) boş liste değil hata durumu gösterilir. RLS 0 satır döndürürse ayırt edilemez; sayfada bu sınır yazılır.
- Tip: `satis_talep` Row tip dosyasında var; `satis_talep_imha_gunlugu` yok (Altyapı tip yenilemesi birleşmeden sonra) → apps/site içinde dar elle tip, any yok; yenilenince kaldırılır (kart notu).
- Metin: sözlükten (INV-YENI-SITE-SOZLUK-3), istemci bileşeni tam sözlük almaz, metin prop ile gelir.
- Prototip dosyası depoda yok; kolonlar STS-46 planı §4'ten, küme değerleri DB CHECK'lerinden (tür teklif/geri-arama; durum alindi/teklif_hazirlaniyor/teklif_gonderildi/reddedildi/kapandi). Prototip karşılaştırması ölçülemedi.

## Dosyalar
- `apps/site/app/[lang]/(panel)/panel/talepler/page.tsx` (+ test)
- `apps/site/lib/satis-talep/okuma.ts`, `imha-uyarisi.ts` (saf, `now` enjekte, 36 saat), `tipler.ts` (+ testler)
- sözlük anahtarları (TR/EN), gerekirse küçük istemci bileşeni (süzgeç + satır açma).

## Test
imha-uyarisi sınırları (35s59 / 36s / hiç kayıt / hata), okuma sahte istemciyle (hata → ölçülemedi), sayfa render (boş / dolu / hata), kişisel verinin log'a girmediği, kapı çağrısı (kaynak-kapisi.test.ts).

## Bilinen sınırlar
Sales panele giremez; cron'un kendisi kurulmadıysa günlük yoktur ve uyarı "hiç koşmadı" der (doğru yön); prototip karşılaştırması yok; canlı ölçüm yok (iki migration birleşip uygulanmadan sayfa "ölçülemedi" gösterir).
