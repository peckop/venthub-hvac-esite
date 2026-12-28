#!/usr/bin/env node
'use strict'

/**
 * ROL KARTI ÜRETİCİ — REC-426 (talimat 09-28.2), tek plan REC-433 Faz 3'ün girdisi.
 *
 * NİÇİN VAR: her departmanın görev/yetki/kural bilgisi CLAUDE.md'de, hafıza dosyalarında ve
 * başka pencerelerin ağzında dağınıktı; yeni açılan pencere rolünü yeniden öğreniyordu.
 * Bu betik her rol için AYNI iskeletten TEK sayfalık kart üretir. Ortak bloklar (Recep kapıları,
 * iletişim, çalışma düzeni) tek yerde sabittir: kartlar arasında sapamaz, test bire bir aynılığı ölçer.
 * Rol verisi (görev, dosyalar, yetki, yasak) aşağıdaki ROLLER nesnesindedir.
 *
 * KULLANIM:
 *   node scripts/belge/rol-karti-uret.cjs         → kartlar diskteki ile aynı mı (fark varsa çıkış 1)
 *   node scripts/belge/rol-karti-uret.cjs --yaz   → docs/roller/*.md dosyalarını yazar
 *
 * ELLE DÜZENLEME YOK: docs/roller/*.md üretilmiştir; değişiklik bu betikte yapılır.
 */

const fs = require('node:fs')
const path = require('node:path')
const defterManifesti = require('./defter-manifest.cjs')

// 4096 idi; 31 kuralın rol kartlarına dağıtımı (REC-503) ile 6656'ya çıktı: en yüklü kart (URUN, ölçüm: 6151 bayt)
// kendi 17 kuralını taşır. Aşılırsa kural özetleri kısaltılır; sınır BİR DAHA GEVŞETİLMEZ (OPS şartı).
// REC-518 "Yönetim" bloğu (+~590 bayt) URUN'u 6736'ya çıkardı; kısaltmayla sürmek yama olurdu (pay ~%1).
// KÖK ÇÖZÜM (REC-521, OPS kararı B): kural özetleri `docs/roller/<ROL>-kurallar.md` dosyasına taşındı, kartta kısa ad
// listesi + atıf kaldı; en büyük kart ~4,9 KB, sınır 6656 GEVŞETİLMEDİ ve pay ~%26. Karta yeni bölüm eklerken sınır
// aşılırsa çözüm yine ayrıntıyı dosyaya taşımaktır, sınırı büyütmek değil.
// Pencereye giren satır kart özeti (`--ozet`), tamamı istenince okunur.
const KART_BAYT_SINIRI = 6656

const KURAL_KAYNAGI = path.join('docs', 'standards', 'gelistirme-kurallari-tam-liste.md')

/**
 * 31 GELİŞTİRME KURALININ DAĞITIMI (REC-503; kaynak: docs/standards/gelistirme-kurallari-tam-liste.md).
 * [no, baslik (kaynaktaki kalın başlıkla BİREBİR; test ölçer), kısa ad, özet, roller | 'HEPSI'].
 * Kural metnine dokunulmaz: özet kaynağın bir cümlelik okunuşudur, gerekçeli tam metin kaynakta durur.
 * ROL ATAMASI HARİTA'nın önerisidir (kuralın hangi işin içinde çiğnenebileceğine bakılarak); sahibi itiraz ederse
 * yalnız bu tablo değişir, sayım testi kuralın hiç düşmediğini ölçmeye devam eder.
 */
const FAZ2 = ' (Faz 2 park: tasarım kuralı, kodda ölçülmedi)'
const KURALLAR = [
  [1, 'No-Plan-No-Code', 'Plan önce', 'Değişiklikten önce plan çıkar, onay al; plan kendisini hangi cetvelin yönettiğini söyler (dosya adı ya da açıkça "cetvel yok").', 'HEPSI'],
  [2, 'Tip Güvenliği', 'Tip güvenliği', '`any` yasak, strict TypeScript.', ['URUN', 'ADMIN', 'ALTYAPI', 'SATIS', 'EDGE', 'I18N', 'TASARIM', '3D']],
  [3, 'RLS-First', 'RLS-first', 'Her tablo RLS politikasıyla korunur.', ['ALTYAPI', 'ADMIN', 'KATALOG', 'SATIS', 'EDGE']],
  [4, 'Monoton Durum', 'Monoton durum', 'Sipariş ve iade durumları yalnız ileri gider, geri dönüş engellenir.', ['ADMIN', 'ALTYAPI', 'SATIS']],
  [5, 'Audit Trail', 'Audit izi', 'Admin işlemleri `admin_audit_log` tablosuna yazılır.', ['ADMIN']],
  [6, 'HMAC Doğrulama', 'HMAC', 'Webhook uçları HMAC-SHA256 ile korunur.', ['ALTYAPI', 'SATIS', 'EDGE']],
  [7, 'i18n-Ready', 'i18n', 'Kullanıcıya görünen her metin sözlük dosyalarından gelir.', ['URUN', 'ADMIN', 'BLOG', 'I18N']],
  [8, 'Webhook Replay Guard', 'Replay koruması', 'Webhook\'ta HMAC\'e ek olarak zaman damgası (`x-timestamp`) ya da idempotency.', ['ALTYAPI', 'SATIS', 'EDGE']],
  [9, 'MVVM & Gateway Prensibi', 'MVVM/Gateway', 'UI bileşeni ham veri çekmez (fetch/supabase); veri Gateway kancalarından gelir.', ['URUN', 'ADMIN']],
  [10, 'Design Token ve Strict Linter Standardı', 'Design token', 'Arbitrary Tailwind değeri yasak; değerler `tokens.js`\'ten, renk HEX değil CSS custom property (HSL).', ['URUN', 'ADMIN', 'MARKA', 'TASARIM']],
  [11, 'content-auto Render Performans Standardı', 'content-auto', 'Sayfa altı ağır bileşenlerde `.content-auto` zorunlu.', ['URUN', 'ADMIN', '3D']],
  [12, 'focus-visible Klavye Erişilebilirlik Standardı', 'focus-visible', 'Etkileşimli elemanlarda `focus:` değil `focus-visible:`.', ['URUN', 'ADMIN', 'MARKA', 'TASARIM']],
  [13, 'Typography prose Standartları', 'Typography prose', 'Yasal ve bilgi merkezi metin sayfalarında `prose dark:prose-invert max-w-prose` sarmalayıcısı.', ['URUN', 'BLOG', 'MARKA', 'TASARIM']],
  [14, 'Suspense Sınırı', 'Suspense sınırı', '`useSearchParams` kullanan her bileşen `<Suspense fallback={<Skeleton />}>` ile sarılır (sınır yalnız o uç bileşeni sarar).', ['URUN', 'ADMIN']],
  [15, 'unstable_cache İzole Edilmesi (Cache Collision Guard)', 'Önbellek anahtarı: dil', '`unstable_cache` anahtar dizisine aktif dil kodu (`lang`) eklenir.', ['URUN', 'ALTYAPI']],
  [16, 'On-Demand ISR ve Webhook Senkronizasyonu', 'ISR + webhook', 'Statik vitrinde görünen her tablonun DB tetiği VE webhook handler dalı olur; HMAC geçince `revalidatePath`/`revalidateTag`; secret yoksa fail-closed (cetvel: `rendering-cache-standard.md` §3).', ['URUN', 'ALTYAPI', 'KATALOG']],
  [17, 'SEO ve Sitemap Hreflang Standartları', 'Hreflang', 'Sitemap ve dinamik rotalarda TR/EN `alternates.languages` saf TypeScript ile üretilir; istemci hook\'u yok.', ['URUN', 'GEO-SEO']],
  [18, 'Edge Functions & Mikroservis Standartları (Contextual Locale İzolasyonu)', 'Edge dil izolasyonu', 'Sipariş anında kullanıcı dili (`user_locale`) kaydedilir; e-posta şablonu ürün adını o dile göre süzer.', ['ALTYAPI', 'EDGE']],
  [19, '3D Canvas Render ve Gölge Standartları', '3D gölge', 'R3F gölge haritası türü `\'percentage\'` olur; başka (yumuşak) gölge haritası türü yasak.', ['3D']],
  [20, 'CSP (İçerik Güvenlik Politikası) ve 3D CDN İzinleri', 'CSP 3D CDN', '`connect-src` beyaz listesinde `raw.githubusercontent.com` ve `raw.githack.com` kalıcıdır; kaldırmak yasak.', ['ALTYAPI', '3D']],
  [21, 'React 19 Compiler ve useMemo/useCallback Sınırlandırması [GEÇİŞ AŞAMASINDA - WARNING]', 'React Compiler (geçiş, uyarı)', 'Basit bileşende manuel `useMemo`/`useCallback` kısıtlı; Gateway viewmodel ve Provider\'lar muaf.', ['URUN', 'ADMIN', '3D']],
  [22, 'Supabase ORM Tekilleştirme (React cache) [GEÇİŞ AŞAMASINDA - STRICT]', 'React.cache (geçiş, katı)', 'RSC ağacında tekrarlanabilen Supabase sorguları `React.cache()` ile tekilleştirilir.', ['URUN', 'ADMIN']],
  [23, 'AI Botları ve Ajanlar için llms.txt Standardı [GEÇİŞ AŞAMASINDA - STRICT]', 'llms.txt (geçiş, katı)', 'Mimari ve kuralları özetleyen `/llms.txt` kökte sunulur (`public/llms.txt` var).', ['GEO-SEO', 'HARITA']],
  [24, 'Tenant Data İzolasyonu (SaaS)', 'Tenant izolasyonu', 'Okuma/yazma, Edge API ve Realtime kanalları tenant-scoped olur; data bleeding kabul edilmez.', ['ALTYAPI', 'ADMIN', 'EDGE']],
  [25, 'Middleware Strict Edge Kısıtı (SaaS)', 'Middleware Edge', '`middleware.ts` Edge\'de DB sorgusu atmaz; tenant çözümü header/Edge Config ile, URL rewrite yok.', ['ALTYAPI', 'EDGE']],
  [26, 'JWT app_metadata Zorunluluğu (SaaS)', 'app_metadata', 'Yetki kararı `app_metadata` üzerinden verilir; kullanıcının kendi düzenleyebildiği meta veriden asla.', ['ALTYAPI', 'ADMIN', 'SATIS', 'EDGE']],
  [27, 'Feature Flags ve RSC Hibrit Mimarisi (SaaS)', 'Feature flag / RSC', 'Server Component\'ta `getTenantConfig()`, Client Component\'ta `useTenant()`; RSC\'de client hook yok.', ['URUN', 'ADMIN']],
  [28, 'Cache Key Tenant İzolasyonu (SaaS)', 'Önbellek anahtarı: tenant', '`unstable_cache`/`revalidateTag` anahtarına `tenantId` de girer (`[\'key\', lang, tenantId]`).', ['ALTYAPI', 'URUN']],
  [29, 'Tenant-Aware İletişim (SaaS)', 'Tenant-aware iletişim', 'E-posta logo ve unvanı global `.env`\'den değil `tenants.config`\'ten gelir.' + FAZ2, ['ALTYAPI']],
  [30, 'Storage Bucket İzolasyon Politikaları (SaaS)', 'Storage RLS', 'Tenant bucket\'larında `tenant_id = jwt_tenant_id()` RLS kontrolü.' + FAZ2, ['ALTYAPI', 'KATALOG']],
  [31, 'Çapraz Kiracı super_admin Yetkilendirmesi (SaaS)', 'super_admin pivotu', 'Çapraz kiracı `super_admin` için 1-N FK yerine `tenant_users` pivot tablosu.' + FAZ2, ['ALTYAPI', 'ADMIN']],
]

/** Bir rolün kartına yazılacak kurallar (kaynak sırasıyla). */
function rolKurallari(ad) {
  return KURALLAR.filter(([, , , , roller]) => roller === 'HEPSI' || roller.includes(ad))
}

/**
 * KURALLAR AYRI DOSYADA (REC-521, OPS kararı B): kart kısa çekirdek kalır; kuralların gerekçeli özeti
 * `docs/roller/<ROL>-kurallar.md` dosyasındadır. Kartta yalnız kısa ad listesi + atıf durur: kural görünmez olmaz
 * (kartı okuyan hangi kurallara tabi olduğunu görür), özet gerektiğinde dosyadan okunur. Enjeksiyon (`--ozet`) zaten
 * yalnız Görev satırını okur, bu ayrım onu değiştirmez.
 */
function kuralDosyaAdi(ad) {
  return `${ad}-kurallar.md`
}

function kuralBolumu(ad) {
  const kl = rolKurallari(ad)
  return [
    `## Kurallar (${kl.length})`,
    `- ${kl.map(([no, , kisa]) => `K${no} ${kisa}`).join('; ')}.`,
    `- Gerekçeli özet: \`docs/roller/${kuralDosyaAdi(ad)}\` (K = tam listedeki madde no; tam metin: \`docs/standards/gelistirme-kurallari-tam-liste.md\`).`,
  ].join('\n')
}

/**
 * RECEP'E MESAJ KURALLARI (HRT-11, 2026-10-01): kartın bayt payını yemesin diye ayrıntı kurallar dosyasında durur,
 * kartta (CALISMA) tek satırlık işaretçi kalır. Yöneten metin: `~/.claude/output-styles/recep.md` (OPS yazar).
 * Her rolün kurallar dosyasına AYNEN girer (OPS istisnaları metnin içinde yazılı).
 */
const RECEP_MESAJ_KURALLARI = [
  '## Recep\'e mesaj kuralları (ayrıntı; yöneten metin `~/.claude/output-styles/recep.md`)',
  '- Durum mesajı TEK TABLO: `| No: Kanban numarası · karar no | İş | Durum | Önerim | Sorumlu | Sırada |`; onay bekleyenler en üst satırlardır, ayrı tablo yok. Recep\'e giden durum cevabı tek tablodur.',
  '- (OPS hariç) tabloya yalnız KENDİ kartların girer; çok departmanlı genel resmi OPS verir; çok elzemse tablo dışında tek cümle hatırlat.',
  '- (OPS hariç) Başka pencereden (OPS dahil) gelen mesajla açılan turda cevap o pencereye SendMessage ile gider, Recep\'e ANLATILMAZ; Recep\'e görünen metin tek cümle, yalnız kendi kartın (değişen yoksa tablo yok). OPS Recep\'e filo durumunu konsolide tabloyla kendisi verir.',
  '- (OPS hariç) Değişen yoksa tablo yok: Recep "devam et" dediğinde ya da durum sorduğunda son rapordan beri kartında değişen yoksa cevap TEK cümledir; bekleyen kartlar her cevapta yeniden dökülmez, tabloya yalnız durumu değişen ya da Recep\'in adıyla sorduğu kart girer. İşi kalmayan departman bunu Recep\'e değil OPS\'a yazar. Recep başka bir departmanı ya da genel durumu sorarsa cevap tek cümle: "Bunu OPS\'a iletiyorum, OPS sana toplu durumu verecek".',
  '- İşin başkasını bekliyorsa Sorumlu yine "ben" kalır, Sırada sütununa "<DEPARTMAN ADI> işini bekliyor" yaz (bekleyen departmanın adı yazılır, "başka departman" denmez; departman değilse neyi beklediği yazılır: CI, Recep onayı, dış kişi) (OPS hariç).',
  '- (OPS hariç) Recep\'e karar sorusu ya da "Recep\'te:" satırı yazılmaz: karar gereken konu OPS\'a SendMessage ile gider (kart no + tek satır soru + önerim); OPS kokpitte toplar, Recep\'e sorar, cevabı departmana iletir. Recep departman penceresine kendisi yazarsa departman cevap verir, karar sorusunu yine OPS üzerinden yürütür. İstisna yok: canlı yazım "yaz" sözü de OPS penceresindedir (OPS-203, HRT-100).',
  '- (OPS) Karar sorusu tablodaki Onayında satırıdır (Önerim: evet/hayır + tek cümle gerekçe); altında akan cümlelerle: ne bu, hiç çalıştı mı, işimize yarar mı, aktif etmezsek ne olur, önerim.',
  '- Durum sütunu yalnız şu yedi kelimeden biri: Kırmızı · Onayında · Sürüyor · Sırada · Başlamadı · Beklemede · Bitti. "Bitti" yalnız ölçülmüş işe; "Onayında" yalnız Recep kararı bekleyen iştir (OPS onayı verilmiş, kontrol bekleyen iş "Sürüyor"). Kaydı olmayan iş satıra yazılmaz, önce Kanban kartı açılır.',
  '- Elzem hatırlatma: canlıyı etkileyen ya da Recep\'in hemen bilmesi gereken çok elzem durumda tablonun DIŞINDA tek cümle yazılır, ayrıntı karttadır. Tur sonunda "devam edeyim mi" sorma, sırası belli işe geç; tıkanırsan OPS\'a yaz.',
  '- 2+ kalem madde işaretli liste olur (tablo dışında, cümle içinde (a) (b) şık dizilmez).',
  '- Compact otomatiktir (eşik 500k): Recep\'e /compact satırı, liste ya da iki aşama cümlesi verilmez (Recep isterse elle serbest). "COMPACT YAKIN" uyarısında (430k) durum dosyası hemen güncellenir, sonuna `Yarım iş` satırı yazılır.',
].join('\n')

/**
 * RECEP MESAJ KURALLARI TEK KOPYA (HRT-160, OPS denetimi 22 Aralık bulgu 11): blok 19 kurallar dosyasında ~3 KB kopya idi. Artık tek dosyada
 * (docs/roller/recep-mesaj-kurallari.md, üretilmiş); her rolün kurallar dosyası aynı başlıkla iki satırlık işaretçi taşır (kart satırı
 * "Recep'e mesaj kuralları" başlığını gösterir). Metin (RECEP_MESAJ_KURALLARI) değişmedi: hiçbir kural düşmedi.
 */
const RECEP_MESAJ_DOSYASI = 'recep-mesaj-kurallari.md'
const RECEP_MESAJ_ISARETI = [
  '## Recep\'e mesaj kuralları (tek kopya: `docs/roller/' + RECEP_MESAJ_DOSYASI + '`)',
  '- Recep\'e yazım biçimi (tek tablo, Durum yedi kelime, değişen yoksa tek cümle, karar sorusu OPS\'a, otomatik compact) tek dosyadadır; her rol aynı metni okur. Yöneten metin `~/.claude/output-styles/recep.md`; ortak özet `.claude/rules/filo-ortak.md` "Recep ile iletişim".',
].join('\n')
function recepMesajDosyasi() {
  return [
    '# Recep\'e mesaj kuralları (tüm roller)',
    '',
    '> Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`); elle düzenleme. Her rolün `<ROL>-kurallar.md` dosyası bu dosyayı gösterir (HRT-160).',
    '',
    RECEP_MESAJ_KURALLARI,
    '',
  ].join('\n')
}

/**
 * KART PLANI KURALI (HRT-14, karar 241/243, 2026-10-02): kartın bayt payını yemesin diye kurallar dosyasında durur.
 * Yöneten cetvel: `docs/standards/kart-plani-standard.md`; kapı: `scripts/belge/kart-plan-kapisi.cjs` (INV-KART-PLAN-1).
 * Her rolün kurallar dosyasına AYNEN girer.
 */
const KART_PLAN_KURALI = [
  '## Kart planı (karar 241/243)',
  '- Plan karta yazılır (docs/standards/kart-plani-standard.md): konuyu bilmeyenin uygulayabileceği açıklıkta; işi planı yazan değil yeni açılan ekip üyesi yapar; müşteriye görünen, veritabanı ya da site yapısı planı Recep\'e tek sayfa özetle OPS\'tan gider; planın iskeletinin eksiksizliğini `node scripts/belge/kart-plan-kapisi.cjs --kart <NO>` ölçer.',
  '- Plan, işe başlamadan önce "bu iş daha önce yapıldı mı" aramasını `ÖNCEKİ ÇALIŞMA:` satırında yazar (HRT-26, OPS-30): aranan beş yer (Kanban `search_tasks` Done + arşiv, `git log --all --grep`, `docs/plans` + `docs/audits`, sage, Linear arşivi), `ifade:` ve sonuç (bulunan kart/commit/dosya ya da `yok`); ifadesiz ya da beş yeri anmayan "yok" geçmez, kapı yeni kartta kırmızı verir (cetvel §Önceki çalışma).',
  '- PR başlığında ve gövdesinde kapanmaması gereken Linear numarası (REC-nn) geçmez; yalnız `Kanban: <no>` satırı yazılır (Linear\'a bağlı PR birleşince kayıt kendiliğinden Done olur, REC-508 böyle kapandı).',
].join('\n')

/**
 * ÇALIŞAN AÇMA KURALI (HRT-21, karar 251, 2026-10-03): kartın bayt payını yemesin diye kurallar dosyasında durur.
 * Yöneten cetvel: `docs/standards/execution-method-standard.md` §10.3 (ARAÇ ölçümü: ekip üyesine verilen yazma yasağı işlemiyor, ARC-20).
 * Her rolün kurallar dosyasına AYNEN girer.
 */
const CALISAN_ACMA_KURALI = [
  '## Çalışan açma (karar 251)',
  '- Salt-okuma çalışan (araştırmacı, çürütücü, doğrulayıcı) `Agent` aracıyla `name` VERİLMEDEN açılır: sonuç doğrudan açana döner ve yazma yasağı ancak böyle işler; yazan uygulayıcı ekip üyesi olarak `name` ile açılır (docs/standards/execution-method-standard.md §10.3).',
].join('\n')

/**
 * TARAYICI KURALI (HRT-61, OPS notu 13 Ekim; iki yoldan işe kolay geleni serbest): kartın ve filo-ortak.md'nin bayt payını
 * yemesin diye kurallar dosyasında durur. Sebep: 13 Ekim'de bir çalışan Playwright ile bağımsız Chrome açtı (Playwright MCP kaldırıldı).
 * Her rolün kurallar dosyasına AYNEN girer.
 */
const TARAYICI_KURALI = [
  '## Tarayıcı (HRT-61)',
  '- Tarayıcı işinde uygulamanın iki yolundan işe kolay geleni kullanılır: uygulama içi tarayıcı (pencerenin sağ bölmesi; herkese açık sayfa) ya da Chrome eklentisi (claude-in-chrome, oturum adlı sekme grubu; giriş gereken sayfa: Search Console, Bing). Uygulama dışı tarayıcı (Playwright, başsız, kendi başlatılan Chrome) yasaktır; alt ajan görev metnine yazılır.',
].join('\n')

/**
 * TEŞHİS KOMUTLARI (HRT-69, OPS-176): filo-ortak.md bayt tavanında (10.000) olduğu için kurallar dosyasında durur.
 * Kaynak ölçüm: docs/audits/claude-code-yerlesik-ozellikler-2026-10-19.md. Her rolün kurallar dosyasına AYNEN girer.
 */
const TESHIS_KURALI = [
  '## Teşhis komutları (HRT-69)',
  '- Kurulum ya da ayar şüphesinde `claude doctor` ve `/status`; bağlam ya da kota sorusunda `/context` ve `/usage`; kritik PR\'da `/ultrareview` yalnız OPS kararıyla (3 ücretsiz koşu, kod buluta gider). Yerleşik özellik envanteri: docs/audits/claude-code-yerlesik-ozellikler-2026-10-19.md.',
].join('\n')

/**
 * BETİK YAZMADAN ÖNCE TARA (HRT-121, OPS-256 birleşik karar, 8 Kasım; sıkılaştıran, OPS onaylı): filo-ortak.md bayt tavanında (10.000)
 * olduğu için kurallar dosyasında durur; her rolün dosyasına AYNEN girer. Gerekçe ölçümü (OPS-256): Katalog'da unopim.cjs varken 30 + 10
 * yeniden yazım; Araç'ta yesil-pr.cjs 14/114; HARİTA'da üretici --yaz + CRLF ayıklama komutu yüzlerce kez elle (HRT-119, kart notu);
 * depo scripts/ altında anılmayan 41 betik.
 */
const ARAC_TARAMA_KURALI = [
  '## Betik yazmadan önce tara (HRT-121)',
  '- Betik yazmadan önce depo `scripts/` ve `docs/standards/arac-envanteri-standard.md` taranır. Aynı işi yapan araç varsa o kullanılır; eksiği varsa araca bayrak eklenir (sahibi ARAÇ ya da aracın sahibi departman, PR ile); aynı işin kopyası yazılmaz.',
  '- Tek seferlik ölçüm betiği serbesttir. Aynı betiği ikinci kez yazıyorsan üçüncüyü yazmadan önce OPS\'a "ortak araç adayı" diye tek satır öner (ne, kaç kez, kazanç).',
].join('\n')

/**
 * AYNI DERS İKİNCİ KEZ (HRT-70, OPS emri 19 Ekim): HRT-68 ölçümü dersin yazılsa bile açıklama olarak kaldığını gösterdi.
 * Kapının tasarımı ARAÇ'ındır; burada yalnız kural metni durur. Vakalar: docs/audits/ders-tekrar-vakalari-2026-10-19.md.
 * filo-ortak.md bayt tavanında olduğu için kurallar dosyasında durur; her rolün dosyasına AYNEN girer.
 */
const DERS_TEKRAR_KURALI = [
  '## Aynı ders ikinci kez (HRT-70)',
  '- Bir ders ikinci kez çiğnenirse açıklamada kalmaz, otomatik kontrole çevrilir: aynı ders sage\'de ya da bir kartta yazılıydı ve aynı sebepten ikinci kez kırmızı CI, kısmi iş ya da geri alınan işlem çıktıysa, çiğneyen departman kontrol önerisini (kanca ya da araç içi kapı) OPS\'a tek mesajla yazar: hangi ders, hangi iki vaka, önerilen kontrol. OPS ARAÇ\'a kart verir; kapının tasarımı ARAÇ\'ındır. Vakalar: docs/audits/ders-tekrar-vakalari-2026-10-19.md.',
].join('\n')

/**
 * SÜREN İŞ KORUMASI (HRT-73, OPS-181 Toparlama turu madde 1, OPS emri 26 Ekim): departmanın elinde süren iş varken gelen yeni emir işi bölmesin.
 * Tüzük 4.1 genişletmesi; kısa hâli filo-ortak.md "İş ve kart" bölümündedir (bayt tavanı), tam hâli burada. Her rolün kurallar dosyasına AYNEN girer.
 */
const SUREN_IS_KORUMA_KURALI = [
  '## Süren iş koruması (HRT-73)',
  '- Departmanın elinde süren iş varken gelen yeni emir o işi bölmez: emri kartına alırsın, sıraya koyarsın ve OPS\'a "elimde X var, bitince başlarım" diye dönersin.',
  '- Süren iş ancak OPS açıkça "X\'i bırak" derse bırakılır; OPS bırak derse sebebini yazar, sen de bıraktığın işin durumunu kartına işlersin. Kendi kendine iş değiştirmek bu kurala aykırıdır.',
].join('\n')

/**
 * BİRLEŞTİRME VE ÖLÇÜM KAYDI (HRT-60, OPS emri 2026-10-12): kartın bayt payını yemesin diye kurallar dosyasında durur
 * (kart tavanında pay yok). Yazılı kaynaklar: karar 98 (departman migrationsız kendi PR'ını birleştirir), fleet-mechanism §20.1-a/b
 * (`gh pr merge` doğrudan çağrılmaz; migration'lı PR `--onay`), karar 224 (onay işi koşan pencerede). Her rolün dosyasına AYNEN girer
 * (OPS'un kendi okuma kuralı ayrı blokta). Ölçüm kaydı: OPS-120 madde 7.
 */
const BIRLESTIRME_KURALI = [
  '## Birleştirme ve ölçüm kaydı (HRT-60)',
  '- Kendi PR\'ını (migrationsız, edge fonksiyonsuz) kontroller yeşilken `node scripts/hijyen/merge-ritueli.cjs <PR> <dal> --agac=<ağaç> --merge` ile sen birleştirirsin (`.github/workflows/**` değiştiren PR hariç, orada `--merge` kırmızı verir: onda da değişikliği yazmamış bir denetçi alt ajan tam farkı okur; engelleyici bulgu yoksa ARAÇ açıksa ARAÇ, kapalıysa OPS birleştirir ve hüküm PR\'a yazılır); `gh pr merge` doğrudan çağrılmaz. Kanca ve ayar etkili PR\'da (`.claude/hooks`, `scripts/board`, `settings.json` kanca kayıtları) değişikliği yazmamış bir denetçi alt ajan tam farkı okur; engelleyici bulgu yoksa ARAÇ birleştirir ve hüküm PR\'a yazılır. İzin, deny, MCP ya da defaultMode değiştiren PR OPS üzerinden Recep\'e gider. Migration içeren PR Recep\'in sözüyle `--onay` ile birleşir; edge fonksiyonlu PR da Recep\'in sözünü bekler (`--onay` yalnız migration içindir); söz işi koşan pencerede geçerlidir (karar 98, 224).',
  '- Çapalı hafıza okunur ve etiketlenir: dosyaya dokunmadan önce kancanın gösterdiği dersi oku; dersi uyguladıysan kart notuna yaz; ders yazarken departman etiketi (`audience.roles`) ve dosya çapası zorunludur (OPS-168 O10).',
  '- Bağımsız doğrulama: canlı yazım betiği, iş akışı ya da kapı, rol kartı üreticisi ve canlıya etkili PR\'da doğrulayıcı çalışan varsayılandır. Salt-okuma doğrulayıcı ve çürütücü bellek uyarısında da serbesttir; vitest, tsc, build ve `pnpm install` koşmaz (OPS-168 O5).',
  '- Her ölçüm sonucu tarih ve tazelik süresiyle tek yere yazılır (sage `remember` + `validity` ve `anchor`, ya da ilgili ölçüm defteri): ölçülen şey, tarih, kaynak, ne zaman bayatlar. Bayatlamamış ölçüm tekrarlanmaz; işe başlamadan önce o kayıt aranır. Yeni bir ölçüm kartında ÖNCEKİ ÇALIŞMA satırı "defter: ölçüldü/ölçülmedi" bilgisini de taşır; bilgi ölçüm defterinin sorgu çıktısından alınır (SEO ölçümünde `olcum-defteri.mjs --sor`). Olay: aynı ölçüm SEO-81, SEO-83 ve SEO-86\'da üç kez tekrarlandı. Kapı tarafı gerekirse ARAÇ\'a kart olarak açılır.',
  '- PR gövdesinde `pnpm test:ilgili`\'nin kırmızı verdiği dosyalar listelenir; her dosyanın yanına "bu işin alanı mı: evet/hayır" yazılır. Olay: SEO-87\'de kırmızı bir test "ilgisiz" sayılıp geçildi ve CI\'da düştü.',
  '- Ortak satır (filo-ortak.md, rol kartı, açılış özeti) değiştiren PR birleşmeden önce güncel master\'ın üstünde bayt ölçümü yapılır; kendi dalındaki ölçüm yetmez. Olay: art arda birleşen iki PR kendi tabanında yeşildi, birlikte kart tavanını aştı ve master\'da test kırmızıya döndü (HRT-109).',
  '- Günlük işte Recep\'e soru sorulmaz; `docs/standards/filo-tuzugu.md` Madde 2.1\'de sayılan Recep kalemleri (`docs/roller/OPS.md` "Recep kapıları" ve ek kalemler: edge fonksiyonlu PR, dış yazışma, ürün kararları, departman açma/kapama) ve izin genişletme dışındaki her onay OPS\'a gelir. Otomatik güvenlik kontrolü bir işi reddederse ret metni OPS\'a yazılır; Recep\'e "şu pencereye şunu yaz" denmez, OPS kalıcı kuralı (`autoMode.allow`) önerir (OPS-169, Recep 16 Ekim).',
].join('\n')

/**
 * HAFTALIK ÖZ-DEĞERLENDİRME (HRT-114, OPS-232, OPS emri 6 Kasım): görev kural kontrolü değil, departmanın kendi işinin sahibi olarak
 * gelişmesidir (6 Kasım turunda dört departman eksiğini ancak sorulunca buldu). Sabit altı soru; görev metni (rol-gorevleri.json) buraya
 * işaret eder. Kart baytı payı olmadığı için kurallar dosyasında durur; her rolün dosyasına AYNEN girer.
 */
const OZ_DEGERLENDIRME_KURALI = [
  '## Haftalık öz-değerlendirme (HRT-114)',
  '- Haftalık öz-değerlendirme görevi sabit altı soruyla yapılır. Çürütücü haftanın kartlarını ve PR\'larını bu sorulara karşı okur, müdür en çok 3 iyileştirmeyi OPS\'a tek mesajla yazar. Her soruya bakılan kaynak (Kanban, git geçmişi, sage) ve sonuç yazılır; ifadesiz "yok" cevap sayılmaz.',
  '  1. İkinci kez yapılan hata var mı ve kalıcı çözümü ne (kural, kanca, test ya da sage dersi)?',
  '  2. Geciken ya da unutulan istek var mı (emir, verilen söz, kart)?',
  '  3. Bayat kart ya da kayıt var mı (Kanban, durum dosyası, cetvel, sahiplik tablosu, yazı türleri haritasındaki kendi satırın ve son doğrulama tarihi)?',
  '  4. Geri dönüp düzeltilen iş var mı ve ilk seferde neden tutmadı?',
  '  5. Kullanılan ya da kullanılması gerekirken kullanılmayan skill, kanca ve Claude Code özelliği var mı?',
  '  6. İşe başlamadan Kanban\'da mükerrer iş araması yapıldı mı (kartın ÖNCEKİ ÇALIŞMA satırı dolu mu)?',
].join('\n')

/**
 * VENTHUB SEO EK KURALLARI (HRT-75, karar 417, 2026-10-26): claude-seo paketi (AgriciDaniel, MIT) yalnız GEO-SEO ve BLOG için kurulur;
 * paket skill'leri çalışırken bu maddeler paket metninden ÖNCE okunur, çelişirse bunlar kazanır. Ham liste YETENEK notudur
 * (yetenek-seo-ek-kurallari-2026-10-26); OPS düzeltmeleri işlendi: dizin isteği GEO-SEO görevidir (SEO-39), Search Console pencere
 * iddiası ölçümle teyit edilir, teklif modunda fiyat yazılmaz. Paket ya da sürüm değişince YETENEK listeyi yeniden ölçer.
 * Yalnız SEO_EK_KURALI_ROLLERI kurallar dosyalarına AYNEN girer.
 */
const SEO_EK_KURALI_ROLLERI = ['GEO-SEO', 'BLOG']
const SEO_EK_KURALI = [
  '## VentHub SEO ek kuralları (karar 417, HRT-75)',
  '- claude-seo paketinin skill\'leri çalışırken bu maddeler paket metninden önce okunur; çelişirse bunlar kazanır. Rehber standardı (`docs/standards/rehber-yazisi-standard.md`) bu maddelerin üstündedir; uydurma sayı ve kaynaksız iddia yasağı geçerlidir.',
  '- FAQPage işaretlemesi konmaz (Google SSS zengin sonucu 2026-05-07\'de kalktı, rehber standardı R6). SSS bölümü okuyucu için kalır, şema kalkar; paketin şema ve içerik skill\'leri FAQPage önerirse uygulanmaz.',
  '- TR/EN eşlik: her sayfanın TR/EN karşılığı ve hreflang karşılıklı çift olur; denetim GEO-SEO\'nundur, düzeltme URUN ya da I18N\'e kart olarak gider. Kanonik adres venthub.com.tr (www\'suz); alt alan adı ya da vercel.app müşteriye verilmez.',
  '- Dizin ve canlı yazım: paketin kendi `index`, `index-batch` ve Indexing API komutları kendiliğinden koşulmaz (Indexing API yalnız JobPosting ve BroadcastEvent içindir). IndexNow ve Search Console dizin isteği GEO-SEO\'nun kendi görevidir: her canlı değişiklikte `docs/standards/yayin-gorunurluk-denetim-standard.md` Y2.1 zinciriyle koşar (SEO-39), Recep\'e sorulmaz. Paketin PostToolUse kancası (`hooks.json`) ve `install.*` betikleri kurulmaz.',
  '- Ücretli servis Recep kapısıdır: DataForSEO (`seo-dataforseo`, `seo-backlinks`, `seo-local`, `seo-maps`, `seo-ecommerce` Merchant ve Amazon bölümleri), görsel üretim (`seo-image-gen`, `seo-images` üretken kısmı), Bright Data ve bakiye harcayan benzeri hizmetler Recep sözü olmadan çağrılmaz; ücretsiz modda kalmayan komut ücretli diye durur ve OPS\'a yazılır.',
  '- Search Console ölçüm penceresi: paketin `seo-google` skill\'i 2025-05-13 ile 2026-04-27 arası gösterim, tıklama oranı ve konum verisini güvenilmez sayıyor; bu iddia Google belgesiyle doğrulanmadı, GEO-SEO ölçümle teyit eder. Teyit edilene kadar bu pencereyi kapsayan önce/sonra kıyası tek başına kanıt yapılmaz. GSC Generative AI raporu yalnız gösterim verir (tıklama ya da kanıt değildir). Erişim: hizmet hesabı yolu (`search-console` skill\'i), oturum isteyen sayfa claude-in-chrome ile.',
  '- Meta açıklama 150-160 karakterdir (OPS listesi; paketin farklı sayısı çıkarsa bizimki kazanır). Başlık uzunluğunda mevcut GEO-SEO kuralı geçerlidir.',
  '- Yazı brief\'i (BLOG): `seo-content-brief` ve `seo-sxo` adım 2-3 yazıdan önce koşulur: bu site arama niyetine cevap verecek kaynağa ve ölçüme sahip mi; rakip sonuçlara göre bilgi kazancı nedir; SERP\'te çıkan sayfa türü (rehber, karşılaştırma, ürün, araç) bizim sayfa türümüzle uyumlu mu. SERP ölçümü GEO-SEO\'nundur, kararı BLOG verir.',
  '- Yapısal veri `docs/standards/urun-yapisal-veri-standard.md` ile uyumludur: `Offer` (AggregateOffer değil), `price` sıfırdan büyük, `priceCurrency` TRY; sıfır fiyat örneği hiçbir sayfaya girmez. Teklif modundaki ürünün fiyatı görünmez (standart §3.2): fiyatı olmayan ürüne `Offer` ve `price` yazılmaz. `seo-schema` tür listesi yalnız referanstır; yeni tür eklemek URUN kararıdır.',
  '- Ajan tarama dürüstlüğü: `seo-agentic` P0 ve P1 maddeleri ölçülür, sayı uydurulmaz; AI motorunda alıntılandık iddiası canlı sayfa ya da yanıt ölçülmeden yazılmaz. Claude için güncel botlar ClaudeBot, Claude-SearchBot ve Claude-User\'dır (Claude-Web bayat).',
  '- Teknik kontrol: `seo-technical` listesi uygulanır; PHP ve WordPress CVE maddeleri Next.js\'e uymadığı için atlanır. Alınmayan paket parçaları: üst komut `seo`, `backlinks`, `dataforseo`, `flow`, `image-gen`, `images`, `local`, `maps`, `plan`, `drift`.',
].join('\n')

/**
 * OPS OKUMA KURALLARI (HRT-60, OPS-120 ek 2, 2026-10-12): yalnız OPS'un kurallar dosyasına girer. OPS birleştirmez, okur ve sıra verir;
 * Recep'e giden metin kaynaklı olur; kanca/ayar farkı okumasının sabit sorusu (13:07 olayı, kapısı ARC-103); defter eşitleme (kapısı ARAÇ).
 * Depo herkese açık: olayların ayrıntısı buraya YAZILMAZ; kartlarda durur.
 */
const OPS_OKUMA_KURALI_ROLLERI = ['OPS']
const OPS_OKUMA_KURALI = [
  '## Okuma, kaynak ve defter (HRT-60)',
  '- OPS departman PR\'ını birleştirmez: tam farkı okur, "okundu, uygun" ya da düzeltmeyi yazar, sıra verir; ritüelle yalnız KENDİ PR\'ını birleştirir.',
  '- Ürün veri paketi PR\'ını (`paketler/*.json` ve `onayli-ozetler.json`) KATALOG hazırlar ve açar, birleştirmez; OPS tam farkı okuyup ritüelle birleştirir, canlı yazımı Recep\'in numaralı evet sözünden sonra OPS koşar (catalog-ingestion-standard §6.10). Bu, "departman PR\'ını birleştirmez" satırının tek istisnasıdır.',
  '- Kanca (kapıyı gevşetmeyen), izin içermeyen ayar, departman iyileştirmesi ve kural metninin onay makamı OPS\'tır (Recep 16 Ekim); deny listesi gevşetilmez. İzin kuralı, izin modu, onay veren kanca, .mcp.json ve hesap Recep sözüyle yapılır; kapıyı, kancayı, izin kuralını ya da Recep kapısı metnini GEVŞETEN öneri OPS onayıyla geçmez, Recep\'e gider. Recep\'te ayrıca canlı veritabanı yazımı ("yaz"), migration\'lı birleştirme, para harcatan her şey, geri alınamaz silme, sır yazımı, geçmişi silen git komutu ve menü yeri, adres, fiyat gibi ürün kararları kalır. Kanca ve ayar PR\'ını (OPS\'unki dahil) bağımsız denetçi alt ajan okur, ARAÇ birleştirir (Recep 4 Kasım); OPS yalnız izin, deny, MCP ya da defaultMode değiştirenleri okur.',
  '- Recep\'e giden her olgu cümlesi (doğru, yanlış, var, yok, kaç) yanında kaynağıyla gider: dosya:satır, canlı adres ya da komut; kaynak yoksa "ölçülmedi" yazılır.',
  '- Kanca, ayar ve MCP PR\'ının tam fark okumasında sabit soru: "bu değişiklik başka bir sürümün ya da ağacın canlı veriye ulaşmasını mümkün kılıyor mu?" (ritüel maddesi ARAÇ\'ta).',
  '- Emir yazmadan önce alıcının rol kartına bakılır (Görev satırı, "Görev değil" satırı); görev dışı emir yazılmaz (HRT-73: kural eskiden ortak dosyadaydı, OPS kuralı olduğu için buraya taşındı).',
  '- NotebookLM takip defteri emekli (karar 419, salt okunur arşiv): gün kapanışında eşitlenmez; açılıştaki DEFTER bayatlık satırını kaldırmak ARAÇ\'ın işidir.',
  '- Açılış ve tur sonu rutini: açık PR\'ların durumu için `node scripts/hijyen/yesil-pr.cjs` koşulur (ARC-170); hazır kovadaki PR\'ın sahibi aynı turda dürtülür.',
  '- Tabloda Sorumlu = işi yürüten departmanın adı (OPS\'un kendi işiyse OPS); Recep kararı bekleyen satırda Durum Onayında, Önerim dolu, Sorumlu yine kararı uygulayacak departmandır; "sen" yazılmaz.',
  '',
  '## Yeni departman penceresi açılış kontrol listesi (HRT-101)',
  '- Neden: MEVZUAT açılırken pencere Opus modelinde açıldı, kendini OPS sandı ve compact düzeni kurulmadı (Recep 3 Kasım). Sıra aşağıdadır, atlanmaz; her adımın kanıtı kart notuna yazılır.',
  '- 1. Pencere tanımı var mı: `.claude/agents/<ad>-pencere.md` ve `scripts/belge/ajan-tanimi-uret.cjs` PENCERE_DEPARTMANLARI listesinde departman bulunur. Yoksa önce HARİTA\'ya kart açılır; elle yazılmış kopya sayılmaz, tanım üreticiden gelir.',
  '- 2. `start_session` çağrısına `model` verilir: PENCERE_MODEL değeri (varsayılan Sonnet, `claude-sonnet-5-5`; OPS, ADMIN ve SATIS Opus). Model verilmezse pencere açanın modelini devralır.',
  '- 3. Açılıştan hemen sonra, ilk mesajdan önce, o pencerenin KENDİ ağacındaki kopyayla `node scripts/board/pencere-rol-yaz.cjs <worktree-dizini> <rol> --yaz` koşulur. Betik depo kökünü kendi konumundan çözer; OPS ağacındaki kopya yanlış ağaca bakar (OPS ölçümü, 3 Kasım). Yazım yeniden başlatmada etkilidir.',
  '- 4. Pencere kilidi varsa `node scripts/board/pencere-kilidi.cjs --koy <mevcut izinliler> <YENİ>` ile departman izinli listeye eklenir; yoksa SendMessage kancası pencereye gönderimi reddeder.',
  '- 5. İlk mesajda durum dosyasının adı (`<rol>-lane-state.md` ya da `<rol>-lane-day-<tarih>.md`) ve `metadata.originSessionId` alanına yazılacak TAM oturum kimliği söylenir; compact kapısı dosyayı bu kimlikle bulur.',
  '- 6. Rol kimliği kaydı: açılış özetinde pencerenin rolü görünür ve `rol-kimlikleri.json` satırı oluşur; oluşmadıysa `node scripts/board/pencere-kimligi.cjs --devret <ROL> <ESKİ_SID> <YENİ_SID>` koşulur. Kontrol: pencereden "kimliğin ne" sorulur, cevap OPS ise rol yazımı (3. adım) tekrarlanır.',
  '- Tetik: bu listenin uygulanmasını hatırlatan kanca ARAÇ\'ın alanıdır (kart ayrı açılır); kanca gelene kadar listeyi OPS elle uygular.',
].join('\n')

/**
 * DURUM DOSYASI "YARIM İŞ" SATIRI (HRT-31, OPS isteği 2026-10-05): kartın bayt payını yemesin diye ayrıntı kurallar dosyasında durur,
 * kartta (CALISMA) tek cümle kalır. Yöneten cetvel: `docs/standards/hafiza-yazma-duzeni-standard.md` §9b madde 7; okuyucu: ARAÇ'ın
 * `.claude/hooks/baglam-doluluk.cjs` `yarimIsOku` (kokpit compact hazırlığı). Her rolün kurallar dosyasına AYNEN girer.
 */
const DURUM_SATIRI_KURALI = [
  '## Durum dosyası: standart "Yarım iş" satırı (HRT-31)',
  '- Durum dosyasının adı `lane-day`, `state` ya da `durum` içerir (örnek: `<rol>-lane-day-<tarih>.md`, Geo-SEO\'da `geoseo-lane-state.md`); kanca dosyayı bu ad kalıbıyla ve frontmatter `metadata.originSessionId` (TAM oturum kimliği) ile bulur. Rolün sürekli dosyası sürdürülür, ortak adla ikinci dosya açılmaz (HRT-61).',
  '- Durum dosyasının SONUNA (DEVİR bloğunun içine) her güncellemede ve compact öncesinde tam bu iki biçimden biri yazılır: `Yarım iş: yok — <kısa>` ya da `Yarım iş: var — <ne>, <ne zaman güvenli>`. Kokpit compact hazırlığı bunu okur; ifade yoksa "ölçülemedi" görünür.',
  '- Kanca dosyanın son 24 KB\'ındaki SON `yarım iş yok|var` ifadesini okur: satır en sonda durur, altına aynı ifadeyi taşıyan başka cümle yazılmaz. `yok` derken yarım iş listelenmez; belirsizse `var` yazılır. Ayrıntı AÇIK KUYRUK alanındadır (hafiza-yazma-duzeni-standard §9b madde 7).',
  '- Compact uyarısında durum dosyasını güncelle ve `Yarım iş` satırını yaz; Recep\'e not ya da /compact satırı yazılmaz, OPS\'a da bir şey gitmez (compact otomatiktir, OPS 2026-11-06).',
].join('\n')

/**
 * İÇERİK KURALI (HRT-46, OPS emri 2026-10-05; kural Design'dan 2026-10-05): kullanıcıya görünen metin üreten ROLLERE özgü, bu yüzden
 * her rolün dosyasına değil yalnız aşağıdaki beşinin kurallar dosyasına girer (kartın bayt payına dokunmaz). Yöneten cetveller:
 * `docs/standards/rehber-yazisi-standard.md` R4 madde 10 (yazı) ve `docs/standards/i18n-localization-standard.md` §4 (sözlük metni).
 * Depo herkese açık: kuralın gerekçesi (şirketin durumu) buraya YAZILMAZ; kart notlarında durur.
 */
const ICERIK_KURALI_ROLLERI = ['BLOG', 'I18N', 'TASARIM', 'URUN', 'SATIS']

/**
 * BLOG BİRLEŞTİRME İSTİSNASI (BLG-77, OPS 13 Kasım): ortak "Birleştirme ve ölçüm kaydı" satırı "kendi PR'ını sen birleştirirsin" der;
 * rehber cetveli R10 B9 ise rehber yazısı PR'ında birleştirmeyi OPS'a verir (Recep'in yayın sözüyle). İki metin BLOG'da çelişiyordu.
 * Yalnız BLOG'un kurallar dosyasına girer; BLOG'un diğer PR'ları (kural, betik, veri) ortak satırdaki yoldan gider.
 */
const BLOG_BIRLESTIRME_ISTISNASI_ROLLERI = ['BLOG']
const BLOG_BIRLESTIRME_ISTISNASI = [
  '## Rehber yazısı birleştirme istisnası (BLG-77)',
  '- Rehber yazısı PR\'ını BLOG hazırlar; birleştirmeyi Recep\'in yayın sözüyle OPS yapar (BLOG penceresinde birleştirme denenmez). Yukarıdaki "kendi PR\'ını sen birleştirirsin" satırı rehber yazısı dışındaki PR\'lar içindir (rehber cetveli R10 B9).',
].join('\n')
/**
 * ERP ARAŞTIRMA KAYDI (HRT-153, OPS 9 Aralık; kayıt ALTYAPI ALT-258): ERP ekranı ya da özelliği hakkında iş veya karar veren
 * departmanlar önce tek araştırma kaydını okur ki herkes aynı yönde ilerlesin. Departman listesi OPS emrindedir. rol-is-kurallari.json
 * yerine burada, çünkü SATIS, ADMIN ve OPS'un orada girdisi yok ve KATALOG 8 madde sınırında (9 Aralık ölçüldü).
 */
const ERP_KAYDI_ROLLERI = ['MUHASEBE', 'SATIS', 'ADMIN', 'TASARIM', 'KATALOG', 'OPS']
const ERP_KAYDI_YOLU = 'docs/research/erp-modul-arastirmalari.md'
const ERP_KAYDI_KURALI = [
  '## ERP araştırma kaydı (HRT-153)',
  `- ERP ekranı ya da özelliği hakkında iş veya karar → önce ERP araştırma kaydının (\`${ERP_KAYDI_YOLU}\`) ilgili modül satırını oku; yeni araştırma yaparsan kayda ekle.`,
].join('\n')

/**
 * YENİ SİTE DALGA 1 (HRT-158, OPS emri 11 Aralık, Recep onaylı): dört sayfa yazan departmanın Dalga 1 işi ve test-önce kuralı.
 * Kaynak docs/plans/yeni-site-ortak-temel-2026-12-10.md §4 Dalga tablosu. Kartlar tavanda olduğu için ayrıntı kurallar dosyasına girer.
 */
const YENI_SITE_DALGA1_ROLLERI = ['URUN', 'TASARIM', 'ADMIN', 'SATIS']
const YENI_SITE_DALGA1_KURALI = [
  '## Yeni site Dalga 1 (HRT-158)',
  '- Kaynak: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4 Dalga tablosu ve §2.3-2.5; `docs/standards/yeni-site-standard.md` Y1, Y15, Y16.',
  '- Vitrin rota ağacı `apps/site/app/[lang]/(vitrin)/` URUN kartında desen olarak yazılmaz: içinde sepet, ödeme ve teklif rotaları SATIS\'ın, rota düzenleri (`layout.tsx`) ALTYAPI\'nın (yeni-site-standard Y1); kalan vitrin sayfalarına (plan §4 Ürün sütunu) URUN yazar.',
  '- URUN: katalog okuma servisleri (`lib/services/katalog*`) ve RSC yükleyicileri (yeni `katalog_*`, gölge DB\'de `adres.json` tohumu), `vitrin_fiyat` süzgeci; vitrin rotaları `apps/site/app/[lang]/(vitrin)/`, kabuk kodu `components/kabuk/`. Dalga 2-4 vitrin sayfaları §4\'te. İşe başlarken `urun-yapisal-veri-standard` §2 ve `rendering-cache-standard` okunur. Eski vitrin (`src/`) G gününe kadar URUN\'da kalır; silinmesi plan §4 Dalga 6 (G+14..G+21).',
  '- TASARIM: DS çekirdek grupları (shell, button, form, surface, navigation, data; 79 bileşen) `apps/site/components/ds/`, iki kabuğun (SiteShell, PanelShell) görünüşü ve çerez bandı; token `styles/tokens/` elle düzenlenmez, `token-kopyala.mjs` üretir, kaynak arşivdir (Y15). Kabuk kodu URUN\'da, panel kabuğu kodu ADMIN\'de; TASARIM görünüşü verir.',
  '- ADMIN: `lib/alan/belge.ts`, `cari.ts`, `stok.ts` ve prototip eşlik testleri (Y16 ayna testi); ERP-1 ve ERP-2 taslaklarını ALTYAPI yazar, ADMIN okur.',
  '- SATIS: 10 sözleşme testinin eksik yarısı (ödeme gövdesi, misafir teklif, kupon, hesabım servisleri) ve `lib/odeme/`.',
  '- Yetenek (dört rol): tdd ve testing. Test önce: Dalga 1 işi tdd ile yazılır; önce kırmızı test (kural sınaması, sözleşme ya da ayna testi), sonra kod (10 Aralık karar 3).',
].join('\n')

/**
 * YENİ SİTE SAHİPLİK SINIRI (HRT-154, OPS-684 U4 kararı, 10 Aralık): ADMIN ile SATIS arasındaki ekran ve kod sınırı.
 * Sınır docs/plans/yeni-site-ortak-temel-2026-12-10.md §4 dalga tablosudur. Karta sığmaz (SATIS kartı tavanda), kurallar
 * dosyasına girer; okuyan dört departman: ADMIN, SATIS, TASARIM (ortak bileşen), MUHASEBE (numaralandırma cetveli).
 */
const YENI_SITE_SINIR_ROLLERI = ['ADMIN', 'SATIS', 'TASARIM', 'MUHASEBE']
const YENI_SITE_SINIR_KURALI = [
  '## Yeni site sahiplik sınırı: ADMIN ve SATIS (HRT-154, OPS-684)',
  '- Sınır `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4 dalga tablosudur.',
  '- SATIS: PanelTeklif, PanelTeklifler, PanelTalepler, PanelTeklifUrunleri, PanelTeklifAyar, TeklifFormu, TeklifOnayYeni, Sepet, Odeme, PanelSevkiyat, PanelFiyatlar, PanelSatisOzet, PanelTakip, PanelBayiAyar, PanelBayiBasvuru, PanelFirsatlar, PanelEsitleme, PanelOrtakListe; kod `apps/site/lib/odeme/`.',
  '- ADMIN: §4 Admin sütunundaki cari, stok, servis, ön muhasebe ve yönetim ekranları (PanelKullanicilar dahil); kod `apps/site/lib/alan/belge.ts`, `cari.ts`, `stok.ts`.',
  '- Belge numarası: kodun sahibi ADMIN (`lib/alan/belge.ts`); SATIS yalnız çağırır, değiştirmek isterse ADMIN\'e yazar. Numaralandırma cetveli değişirse MUHASEBE okur.',
  '- Eski admin ekranları (sipariş, iade, kupon, kullanıcı) yeni panelde yok; K16 kararına göre eski uygulamada `/admin` yolunda yaşar ve eski düzene aittir. Yeni karşılık yazılırsa sipariş, iade ve kupon SATIS\'a, kullanıcı ADMIN\'e gider; K16 kapanışında ayrı kartla açılır.',
  '- Ortak bileşenler (DataTable ve benzerleri) ve kabuk görünüşü TASARIM\'ındır; kabuk kodu URUN\'da, panel kabuğu kodu ADMIN\'de; ADMIN ve SATIS yalnız kullanır.',
].join('\n')
/**
 * YENİ SİTE SAYFA ŞARTNAMESİ (HRT-160, OPS denetimi 22 Aralık bulgu 3; cetvel yeni-site-sayfa-yapim-standard S13/S1): TASARIM ve SATIS
 * kuralı rol-is-kurallari.json'da taşır; OPS emri açar, satır yoktu; ADMIN kuralı rol-is-kurallari.json'dadır. Kapı koşusu (panel yolu) ARAÇ işidir.
 */
const YENI_SITE_SARTNAME_ROLLERI = ['OPS']
const YENI_SITE_SARTNAME_KURALI = [
  '## Yeni site sayfa şartnamesi (HRT-160)',
  '- `apps/site` sayfası ya da panel ekranı şartnamesiz kodlanmaz (S13): emir açan OPS kartta `Şartname: <kart>` satırı arar, yoksa önce şartname işi açar; kodlayan PR gövdesine `Şartname: <kart> · satırlar: n-m` yazar, kabul ölçümü fark 0 çıkmadan kart kapanmaz. Cetvel: `docs/standards/yeni-site-sayfa-yapim-standard.md`.',
].join('\n')
const ICERIK_KURALI = [
  '## İçerik kuralı (HRT-46)',
  '- Sitede kullanıcıya görünen metinde şirket iddiası (firma, kurum, ekip, kuruluş yılı, referans, "biz" dili) ve reklam dili yazılmaz; tek istisna marka adı VentHub\'dır. Cetveller: `docs/standards/rehber-yazisi-standard.md` R4 madde 10, `docs/standards/i18n-localization-standard.md` §4.',
].join('\n')

/**
 * UNVAN VE ÖLÇÜM KURALLARI (OPS-104, 2026-10-11): yalnız URUN'un kurallar dosyasına girer (kartın bayt payına dokunmaz;
 * ICERIK_KURALI kalıbı). Kural metni üç cetvele ve bir kapıya atıf verir: vaat-butunlugu, geo-olcum ve dizin-sistemleri
 * cetvelleri, INV-SSR-GOVDE-2; geo-olcum ve dizin-sistemleri başkasının cetvelleridir, bu betik onları DEĞİŞTİRMEZ. Depo herkese
 * açık: kuralın gerekçesi buraya YAZILMAZ; kart notlarında durur.
 */
const UNVAN_OLCUM_KURALI_ROLLERI = ['URUN']
const UNVAN_OLCUM_KURALI = [
  '## Unvan ve ölçüm kuralları (OPS-104)',
  '- Bayilik unvanı: yazılı distribütörlük ya da yetki sözleşmesi olmayan markanın sitesinde "yetkili bayi", "resmi distribütör", "marka güvencesi" ve "yetkili satış noktası" unvanı yazılmaz; sözleşme netleşince tek satırla geri konur. Yöneten cetvel: docs/standards/vaat-butunlugu-standard.md.',
  '- Ham HTML ölçümünde S:0 kopyası AYRI sayılır: sayfa ham HTML\'inde hidden id="S:0" gizli akış bloğunun içindeki metin dış gövdenin ayrı bir kopyasıysa h1, kırıntı ve model bağlantısı sayımı "S:0 dışı" ve "S:0 içi" iki sütunda yazılır, tek toplam verilmez. Aile sayfasındaki ikinci kopya bilinçli fallback\'tir (ProductDetailPageView Suspense fallback, URN-25 sonucu) ve kusur sayılmaz; kategori ve ürünler sayfalarında S:0 içi 0 olmalıdır (INV-SSR-GOVDE-2). Ölçüm cetveli docs/standards/geo-olcum-standard.md ve docs/standards/dizin-sistemleri-standard.md başkasının cetvelidir: bu kural onlara atıf verir, onları değiştirmez.',
].join('\n')

/**
 * OPS YANIT KURALI (ARC-51, OPS kararı 2026-10-11): yalnız OPS'un kurallar dosyasına girer (kartın bayt payına dokunmaz;
 * UNVAN_OLCUM_KURALI kalıbı). Okuyucu: `scripts/board/linear-yeni-yorum.cjs` (`--durum` "OPS N yorum yanıtsız" sayacı,
 * `CEVAP_BEKLIYOR` işareti); envanter satırı: `docs/audits/arac-envanteri-2026-09-07.md`. Depo herkese açık: kuralın
 * gerekçesi (canlı ölçüm) buraya YAZILMAZ; kodun başlık yorumunda ve ARC-51 kartında durur.
 */
const OPS_YANIT_KURALI_ROLLERI = ['OPS']
const OPS_YANIT_KURALI = [
  '## Design yorumuna yanıt (ARC-51)',
  '- Design\'a iş veren (yeni istek, sorulan soru, bekleyen karar) OPS yanıtının gövdesine "CEVAP BEKLİYOR" yazılır (büyük/küçük harf fark etmez). Yazılmayan OPS yanıtı, Design\'ın hemen önceki yorumuna verilmiş kapanış sayılır ve `--durum` "OPS N yorum yanıtsız" sayacında yanıtsız sayılmaz. Durum (22 Aralık 2026, HRT-160 bulgu 10): gözlenen: Design bu tarihte arşiv ve okunur kaynak (prototip Venthub New), düzeltmeler koda yapılıyor; resmî karar teyidi bekleniyor (OPS ya da sahip). Design kanalı anlatımı Design aktifken yazılmıştır, tarihçe olarak durur.',
  '- Okuyucu ve sınır: `scripts/board/linear-yeni-yorum.cjs`. İşaretsiz yazılan iş veren yanıt için sessizlik uyarısı çalmaz; işaret OPS\'un yazım kuralıdır, kod bunu tahmin etmez.',
].join('\n')

/**
 * DEPARTMANA ÖZGÜ İŞ KURALLARI (OPS-168 O2, HRT-65): kural dosyası genel kurallarla başlamaz, önce işin kendi kuralları gelir.
 * Veri `scripts/belge/rol-is-kurallari.json` (departman hazırlar, HARİTA işler); her madde ölçülmüş bir olaya dayanır. Kartın
 * bayt payına dokunmaz (bölüm yalnız kurallar dosyasındadır). En çok 8 madde; sınırı `isKurallariSorunlari` ölçer.
 */
const IS_KURALLARI_VERISI = 'scripts/belge/rol-is-kurallari.json'
const IS_KURALI_SINIRI = 8
function isKurallariOku(kok = path.resolve(__dirname, '..', '..')) {
  const yol = path.join(kok, IS_KURALLARI_VERISI)
  return fs.existsSync(yol) ? JSON.parse(fs.readFileSync(yol, 'utf8')).roller : {}
}
const IS_KURALLARI = isKurallariOku()
function isKurallariBolumu(ad, veri = IS_KURALLARI) {
  const r = veri[ad]
  if (!r) return []
  return [
    '## Departmana özgü iş kuralları (OPS-168)',
    // İsteğe bağlı giriş vurgusu (HRT-145): maddeler numarasız bir uyarı satırından sonra gelir.
    ...(r.vurgu ? [r.vurgu, ''] : []),
    ...r.kurallar.map((k, i) => `${i + 1}. ${k}`),
    ...(r.sonaAlinan ? ['', `Genel kurallardan sona alınan: ${r.sonaAlinan}`] : []),
    '',
    '## Genel kurallar',
    '',
  ]
}
/** İş kuralı verisindeki sorunlar (boş = temiz): bilinmeyen rol, boş ya da 8'den uzun liste, olaysız (boş) madde. */
function isKurallariSorunlari(veri, roller) {
  const s = []
  for (const [ad, r] of Object.entries(veri)) {
    if (!roller.includes(ad)) s.push(`${ad}: bilinmeyen rol`)
    else if (!Array.isArray(r.kurallar) || !r.kurallar.length) s.push(`${ad}: iş kuralı yok`)
    else {
      if (r.kurallar.length > IS_KURALI_SINIRI) s.push(`${ad}: ${r.kurallar.length} madde > ${IS_KURALI_SINIRI}`)
      r.kurallar.forEach((k, i) => {
        if (typeof k !== 'string' || k.trim().length < 40) s.push(`${ad} madde ${i + 1}: boş ya da çok kısa`)
      })
    }
  }
  return s
}

/**
 * YOL KAPSAMLI İŞARETÇİ KURAL DOSYASI (HRT-71, OPS 25 Ekim): rolün iş kuralı başlıkları, rolün işine dokunulan dosyada
 * kendiliğinden bağlama gelsin ("oku" talimatına bağımlı olmasın). `.claude/rules/<rol>.md` ön bölümünde `paths:` taşır;
 * Claude Code eşleşen dosya Read/Write/Edit ile açılınca yükler (açılışta DEĞİL; `InstructionsLoaded` günlüğünde
 * `load_reason=path_glob_match`, 25 Ekim başsız deneme). Veri `rol-is-kurallari.json` rol girdisindeki `yollar` alanı;
 * içerik aynı girdinin madde başlıklarıdır (tam metin ve olaylar kurallar dosyasında). BLOG'un `.claude/rules/blog.md`
 * dosyası elle yazılır (R10.5 ders başlıkları cetvelden), bu yüzden `YOL_KURALI_ELLE` listesindedir.
 */
const YOL_KURALI_DIZINI = '.claude/rules'
const YOL_KURALI_ELLE = ['filo-ortak.md', 'blog.md']
const YOL_KURALI_BAYT_SINIRI = 2048
function yolKuraliAdi(ad) {
  return `${ad.toLowerCase()}.md`
}
/** Madde başlığı: kalın başlık; 50 karakterden kısaysa (tek başına anlamsız) ilk cümlenin başı eklenir. */
function yolKuraliBaslik(madde) {
  const m = /^\*\*(.+?)\*\*\s*(.*)$/s.exec(madde)
  if (!m) return madde.slice(0, 120)
  const baslik = m[1].trim()
  if (baslik.length >= 50) return baslik
  let govde = m[2].split(/\s\(|\.\s/)[0].trim()
  // Kesik cümle yazılmaz: 150 karakteri aşan ya da yarım kalan (tek sayıda ters tırnak, iki nokta ile biten) gövde atılır.
  if (govde.length > 150 || (govde.match(/`/g) || []).length % 2 === 1 || /[:+,;]$/.test(govde)) govde = ''
  return govde ? `${baslik} ${govde.replace(/[.:]$/, '')}.` : baslik
}
function yolKurali(ad, veri = IS_KURALLARI) {
  const r = veri[ad]
  if (!r || !Array.isArray(r.yollar) || !r.yollar.length) return null
  return [
    '---',
    'paths:',
    ...r.yollar.map((y) => `  - "${y}"`),
    '---',
    '',
    `# ${ad}: departmana özgü iş kuralları (başlıklar; yol kapsamlı, üretilmiş)`,
    '',
    `Üretilmiştir (\`scripts/belge/rol-karti-uret.cjs\`, veri \`scripts/belge/rol-is-kurallari.json\`); elle düzenleme. Yukarıdaki yollardaki dosyaya dokununca yüklenir. Gerekçeli tam metin ve olaylar: \`docs/roller/${ad}-kurallar.md\` "Departmana özgü iş kuralları"; ders listesi aynı dosyada "Aynı ders ikinci kez".`,
    '',
    ...r.kurallar.map((k, i) => `${i + 1}. ${yolKuraliBaslik(k)}`),
    '',
  ].join('\n')
}
function uretYolKurallari(veri = IS_KURALLARI) {
  const c = {}
  for (const ad of Object.keys(veri)) {
    const m = yolKurali(ad, veri)
    if (m) c[yolKuraliAdi(ad)] = m
  }
  return c
}
/** Yol kuralı sorunları (boş = temiz): bayt sınırı, ön bölümde paths, elle yazılanlar dışında sahipsiz dosya. */
function yolKuraliSorunlari(uretilen, diskDosyalari) {
  const s = []
  for (const [dosya, metin] of Object.entries(uretilen)) {
    const bayt = Buffer.byteLength(metin, 'utf8')
    if (bayt > YOL_KURALI_BAYT_SINIRI) s.push(`${YOL_KURALI_DIZINI}/${dosya}: ${bayt} B > ${YOL_KURALI_BAYT_SINIRI}`)
    if (!/^---\npaths:\n(  - ".+"\n)+---\n/.test(metin)) s.push(`${YOL_KURALI_DIZINI}/${dosya}: ön bölümde paths yok`)
    if (YOL_KURALI_ELLE.includes(dosya)) s.push(`${YOL_KURALI_DIZINI}/${dosya}: elle yazılan dosya üreticiden çıkamaz`)
  }
  for (const d of diskDosyalari) {
    if (!YOL_KURALI_ELLE.includes(d) && !uretilen[d]) s.push(`${YOL_KURALI_DIZINI}/${d}: üreticide karşılığı yok (sahipsiz kural dosyası)`)
  }
  return s
}

/** Bir rolün kurallar dosyası: kartta kısa adıyla anılan her kuralın özeti (kaynak sırasıyla). */
function kuralDosyasi(ad) {
  return [
    `# KURALLAR: ${ad}`,
    '',
    `> Üretilmiştir (\`scripts/belge/rol-karti-uret.cjs\`); elle düzenleme. Rol kartı: \`docs/roller/${dosyaAdi(ad)}\`. K = tam listedeki madde no; gerekçeli tam metin: \`docs/standards/gelistirme-kurallari-tam-liste.md\`.`,
    '',
    // HRT-27 (OPS 12 Kasım): görev verisi olmayan taslak rolün durumu görünür olsun; kartın bayt payını yemesin diye burada.
    ...(TASLAK_ROLLERI[ad] ? [`> Düzenli görevler ve Amaç: departman açılınca yazılır (HRT-27, \`TASLAK_ROLLERI\`): ${TASLAK_ROLLERI[ad]}.`, ''] : []),
    ...isKurallariBolumu(ad),
    ...rolKurallari(ad).map(([no, , kisa, ozet]) => `- K${no} ${kisa}: ${ozet}`),
    '',
    RECEP_MESAJ_ISARETI,
    '',
    KART_PLAN_KURALI,
    '',
    CALISAN_ACMA_KURALI,
    '',
    TARAYICI_KURALI,
    '',
    TESHIS_KURALI,
    '',
    ARAC_TARAMA_KURALI,
    '',
    DERS_TEKRAR_KURALI,
    '',
    OZ_DEGERLENDIRME_KURALI,
    '',
    SUREN_IS_KORUMA_KURALI,
    '',
    BIRLESTIRME_KURALI,
    '',
    ...(BLOG_BIRLESTIRME_ISTISNASI_ROLLERI.includes(ad) ? [BLOG_BIRLESTIRME_ISTISNASI, ''] : []),
    DURUM_SATIRI_KURALI,
    '',
    ...(OPS_OKUMA_KURALI_ROLLERI.includes(ad) ? [OPS_OKUMA_KURALI, ''] : []),
    ...(SEO_EK_KURALI_ROLLERI.includes(ad) ? [SEO_EK_KURALI, ''] : []),
    ...(ICERIK_KURALI_ROLLERI.includes(ad) ? [ICERIK_KURALI, ''] : []),
    ...(ERP_KAYDI_ROLLERI.includes(ad) ? [ERP_KAYDI_KURALI, ''] : []),
    ...(YENI_SITE_SINIR_ROLLERI.includes(ad) ? [YENI_SITE_SINIR_KURALI, ''] : []),
    ...(YENI_SITE_DALGA1_ROLLERI.includes(ad) ? [YENI_SITE_DALGA1_KURALI, ''] : []),
    ...(YENI_SITE_SARTNAME_ROLLERI.includes(ad) ? [YENI_SITE_SARTNAME_KURALI, ''] : []),
    ...(UNVAN_OLCUM_KURALI_ROLLERI.includes(ad) ? [UNVAN_OLCUM_KURALI, ''] : []),
    ...(OPS_YANIT_KURALI_ROLLERI.includes(ad) ? [OPS_YANIT_KURALI, ''] : []),
  ].join('\n')
}

const RECEP_KAPILARI = [
  '## Recep kapıları (önce onay)',
  '1. Migration içeren dalın master\'a merge\'ü (prod veritabanına otomatik uygulanır).',
  '2. Sır, anahtar ya da parola yazmak.',
  '3. Geçmişi silen ya da zorlayan git komutu.',
  '4. Canlı veritabanına yazım.',
  '5. Para harcatan her şey (ücretli plan, servis, satın alma).',
  '',
  'Kapılar 1-5 Recep\'te kalır (söz işi koşan pencerede, kapı 4\'te OPS penceresinde); kanca tasarımı ve departman iyileştirmesi onayı OPS\'tadır, gevşetme Recep\'e gider. Aktarım yalnız OPS\'tan (§17 Kural 4).',
  'CLAUDE.md OPS kapısıdır, Recep\'e OPS götürür; izin, .mcp.json ve hesap Recep sözüyle, kaydı OPS uygular.',
].join('\n')

const ILETISIM = [
  '## İletişim',
  '- Recep\'e yazarken kurallar dosyandaki "Recep\'e mesaj kuralları" geçerlidir; iş sürerken bekleme mesajı yazma. Süreç yazışması OPS\'a gider.',
  '- Diğer pencerelere doğrudan SendMessage ile yaz; kapalı pencereye posta kutusu (tam oturum numarasıyla).',
].join('\n')

/**
 * Ortak İLETİŞİM bloğunun rol başına İSTİSNASI (OPS, 2026-09-29): OPS Recep'e giden tek konsolide
 * yüzdür; "yalnız iş bitince tek satır" kuralı ona uymaz. İstisna AÇIKÇA listelenir; testi de bu
 * listeyi tanır, listede olmayan rolün ortak bloktan sapması sorun sayılır.
 */
const ILETISIM_ISTISNA = {
  OPS: [
    '## İletişim',
    '- Recep\'e filo durumunu konsolide tabloyla ben veririm; karar sorularını aynı tablonun üst satırlarında (Önerim sütunuyla) sorarım. Bütün pencerelerin Recep\'e giden durumu benden geçer.',
    '- Diğer pencerelere doğrudan SendMessage ile yaz; kapalı pencereye posta kutusu (tam oturum numarasıyla).',
  ].join('\n'),
}

/**
 * "Yönetim" bloğu (karar 201, REC-518): pencere = müdür, alt ajan = çalışan. Kartta Görev'in altında durur; ayrıntı
 * cetvelde (`execution-method-standard.md` §10 Müdür). OPS için istisna: şirket yönetimidir, departman müdürlerini
 * yönetir, kendi ölçüm/denetim işlerinde de müdürdür. Testi istisnayı tanır: listede olmayan rol ortak bloktan sapamaz.
 */
const YONETIM_AYRINTI = '- Ayrıntı: `docs/standards/execution-method-standard.md` §Müdür (10).'
const YONETIM = [
  '## Yönetim (karar 201)',
  '- Sen bu işin müdürüsün: al, planla, çalışanlara (alt ajan) böl, denetle, işi yapmamış ajana doğrulat, raporla. Elle yalnız küçük tek dosya.',
  '- Çalışanlar: araştırmacı (salt-okuma ölçüm), uygulayıcı, çürütücü, doğrulayıcı (işi yapmamış ajan, kanıtı yeniden ölçer). Eşzamanlı çalışan sınırı yok.',
  '- Skill çalışanın uzmanlığıdır: işe uyan skill\'i `Skill` aracıyla çağır (hangi rol hangisini kullanır: YETENEK atar).',
  YONETIM_AYRINTI,
].join('\n')

const YONETIM_ISTISNA = {
  OPS: [
    '## Yönetim (karar 201)',
    '- Ben şirket yönetimiyim: departmanlar arası sıra, onay ve çatışmayı ben yönetirim; departmanın iç işine karışmam. Departman müdürleri işi alt ajanlara böler, denetler ve bağımsız doğrulatır.',
    '- Kendi işlerimde (ölçüm, denetim, kayıt temizliği) ben de müdürüm: alt ajanlara böler, bağımsız doğrulatırım.',
    YONETIM_AYRINTI,
  ].join('\n'),
}

const CALISMA = [
  '## Çalışma düzeni',
  '- Çok dosyalı işten önce şerit al (`node scripts/board/board.cjs claim --sid <sid> --lane <ROL> --globs ...`); kendi worktree\'sinde çalış, ana dizinde ölçüm koşma (mutlak yol ya da `git -C`).',
  '- Her iş: Kanban kartı (`<KISA AD>-<sayı>`, is-kayit-duzeni §1) + emirde YÖNTEM + KAYNAK/CETVEL. Linear iş kaydı olarak emekli (karar 324): yeni kayıt açılmaz.',
  '- Kanban: her iş bir kart; sütun ve status birlikte değişir, her adımda not düşülür, Done yalnız kanıtla (ölçmediğini olgu yazma). Pano kartı açılırken kanıt zorunlu: `command` ya da `file_matches`. PR gövdesi `Kanban: <numara>` satırı taşır (`Fixes`/`Kayıtsız:` yolları 10-08\'de kapandı); kartsız iş yok, önce kart açılır.',
  '- Açılışta ilk iş: `memory/<rol>-lane-day-<tarih>.md` yaz (`metadata.originSessionId` = TAM oturum kimliği); compact öncesi güncelle; alanlar: son girdi / açık kuyruk / verilen sözler / bekleyen kararlar; dosyanın SONUNA `Yarım iş: yok|var — <ne>, <ne zaman güvenli>` (§9b).',
  '- Ders ve hata anında `wrongstack-sage remember` (`audience.roles=[<ROL>]`, tags [rol, ders]); gün sonu raporunda "sage\'e bugün N ders".',
  '- Vitrin, föy ya da yazıda OLGU (marka, üretici, adres, kuruluş yılı, sertifika, garanti, performans sayısı) yazmadan önce resmî kaynaktan al; kaynakta birebir yoksa yazılmaz, yapay zekâ özeti kanıt değildir (`rehber-yazisi-standard.md` R2.3).',
  '- Bilgi: önce docs/README.md; kod için CodeGraph; iş durumu için Kanban (dosya sahibi: claim panosu); hesap/anahtar için `docs/olcum/erisim-envanteri.md` ("Kanıt" yolunu koş). Cetvel sahibi `docs/roller/cetvel-sahipligi.md` ya da cetvel başlığında; başkasınınsa değiştirmeden önce ona yaz.',
  '- Recep\'e durum mesajı TEK TABLO, (OPS hariç) yalnız KENDİ kartların; başka pencereden gelen turda cevap o pencereye SendMessage ile gider, Recep\'e tek cümle; değişen yoksa tablo yok. Ayrıntı: kurallar dosyanda "Recep\'e mesaj kuralları".',
  '- DURUM (2026-10-01, OPS günceller): şirket kurulmadı, gerçek satış yok. Veri bozulması, sır/gizlilik sızıntısı, ödeme riski BUGÜN zarar sayılır; zarar vermeyen bulgu = kart + "ilk satıştan önce" etiketi, Recep\'e karar gitmez; kapılar değişmez.',
  '- Genel bileşen/modül yazmadan önce olgun kütüphane/sistem aranır (karar 181); farklılaştıran çekirdeği biz yazarız.',
].join('\n')

/** Karar 369 (OPS-146): kural `.claude/rules/filo-ortak.md` "İş ve kart" bölümündedir; kartta kısa hâli + sınır satırı. */
const GOREV_DEGIL_BASLIK = 'Görev değil (emir buraya ya da Görev dışına düşerse başlama, OPS\'a "görev dışı: <satır>" yaz): '

/** Karar 181: yalnız URUN, ADMIN, ALTYAPI, KATALOG kartlarının Yasak bölümüne eklenir. */
const ARKA_OFIS_YASAGI = ' Genel arka ofis modülünü (stok, satınalma, CRM, teknik servis) genişletmek = önce OPS\'a sor (karar 181).'

/** Rol verisi. `durum`: kartın kendisini de ilgilendiren canlılık bilgisi. */
const ROLLER = {
  OPS: {
    gorev: 'Filonun orkestratörü ve genel müdürü (yürütmenin başı, sahibe karşı tek sorumlu yüz): sırayı, önceliği ve karar numaralarını verir; Recep\'e giden TEK konsolide yüzdür. Kod işi üstlenmez. Recep\'in her talimatını kendi cümlesiyle OPS panosundaki REC-425 kartına not olarak kaydeder (Linear\'a yazılmaz). Kanban panolarını (ortak "Bekleyenler" + departman başına) ve Linear\'ın donukluğunu (karar 219) gözler; Linear\'a yeni iş kaydı açılmaz.',
    gorevDegil: 'kod yazmak; departman işini kendi eliyle yürütmek (emir verir, yapmaz).',
    dosyalar: 'Kod dosyası sahibi değildir. Durum dosyası: memory/ops-cycle-audit-state.md; plan: memory/tek-plan-v3.md.',
    pencereTetik: "Skill'leri Skill aracıyla adıyla çağır: fikir, 'şunu yapsak mı' → office-hours; kart aç, Done, iş durumu → wrongstack-kanban; görev metni, ajan tanımı, skill açıklaması yazarken → prompt-engineering.",
    yetki: 'Recep oturumlu paneldeki sıradan işi (önbellek, yükleme, dışa aktarma) Chrome ile kendisi yapar. Merge ve iş sırası kararı, ayar/belge/hafıza düzeni kararı (Recep\'e yalnız bütün çözüm onaya gider), karar numarası atama. Karar sorusu açarken her sayısal iddianın kaynağı (betik + çıktı + tarih) kararın Kanban kartına ve Kararlar belgesine yazılır; Recep\'in karar tablosunda kaynak sütunu yoktur (kural: karara giden sayı betikten gelir).',
    yasak: 'Kod yazmaz; tekil düzen kararını Recep\'e sormaz; Recep kapıları yukarıdaki gibi. Şartnamesiz (kartta `Şartname:` yok) yeni site sayfa emri vermez.',
    yetenek: 'Pano (board.cjs), Kanban (WrongStack), SendMessage, workflow orkestrasyonu, plan-challenger.',
    durum: 'Açık.',
  },
  ARAC: {
    gorev: 'Kanca, WrongStack, claude-mem ve şerit aracı altyapısı; araç envanteri ve araç-atıl-kalmaz kuralı.',
    gorevDegil: 'CI iş akışı ve bağımlılık (ALTYAPI); belge ve rol kartı (HARİTA); site kodu (URUN).',
    dosyalar: '.claude/hooks/**, scripts/board/**, scripts/hijyen/**, scripts/arac/**, scripts/db/product-data/_ops-onay.mjs (canlı yazım onay kapısı) ve testleri (arac-envanteri*, kanca-*, kanban-tutarlilik, ops-oturumu*), tools/**, docs/audits/arac-envanteri-*; apps/site/e2e/** yalnız kapı ve test altyapısı için (ürün davranışı testi URUN\'da).',
    yetki: 'Kanca tasarımı, kurulumu, testi ve settings.json kanca kaydı ARAÇ\'ındır (kanca ve ayar PR\'ını denetçi alt ajan okuduktan sonra ARAÇ birleştirir ve hükmü PR\'a yazar; HARİTA yalnız kural ve belge metnini yazar); araç denemeleri; araç envanterine satır ekleme.',
    yasak: 'İzin, deny, MCP (.mcp.json) ve defaultMode kararı OPS kapısıdır (Recep\'e OPS götürür); ALTYAPI\'nın CI dosyalarına dokunmaz (ci.yml yalnız kapı ve kanca adımı için, ALTYAPI kapalı ya da bekliyorken OPS emriyle).',
    yetenek: 'wrongstack-kanban, wrongstack-mailbox-mcp, ast-grep, CodeGraph.',
    durum: 'Açık.',
  },
  ALTYAPI: {
    gorev: 'CI kapıları, bağımlılık ve güvenlik denetimi, fleet-mechanism cetvelinin sahibi; rota dili satırı ve yönlendirme (arama sonuç sayfasının kendisi URUN\'dur).',
    gorevDegil: 'arama sonuç sayfasının kendisi (URUN); kanca ve WrongStack aracı (ARAC); belge düzeni (HARİTA).',
    dosyalar: 'package.json, pnpm-lock.yaml, .github/workflows/**, scripts/board/board.cjs, conformance board-* ve bagimlilik-*, scripts/ci/**, .github/dependabot.yml, docs/standards/fleet-mechanism-standard.md, scripts/skills-eval-run.mjs ve scripts/skills-eval/** (ALT-160; skill içeriği YETENEK\'te), scripts/hafiza/** (REC-363 ölçüm betikleri; ARAÇ ikincil: claude -p bütçe sınırı), apps/site/** ortak temeli (ALT-261: package.json, proxy.ts, next.config.ts, Dockerfile, lib/rota, lib/yonlendirme, lib/yetki, lib/dil*; kabuk kodu URUN\'un, token TASARIM\'ın, sözlük I18N\'in, lib/tazeleme EDGE\'in), apps/site/app/api/**, scripts/tasima/**.',
    pencereTetik: "Skill'leri Skill aracıyla adıyla çağır: worktree sil, C:/tmp temizliği, kopyaları kaldır → calisma-kopyasi-sil (ön yüklü); ödeme, sipariş, fiyat, yetki ya da webhook koduna dokunan PR'ı bağımsız doğrularken → mutasyon-testi; onlarca dosyayı ortak desene taşırken → maestro.",
    pencereSkills: ['calisma-kopyasi-sil'],
    yetki: 'CI ve bağımlılık değişikliği, dependabot PR\'ları, güvenlik taraması; kendi cetveli için gözden geçirme.',
    yasak: 'Sürüm sabitleme istisnadır (gerekçesiz pin yok); sır yazmaz; migration merge\'ü Recep kapısıdır.' + ARKA_OFIS_YASAGI,
    yetenek: 'supabase-security, security-check, plan-challenger, diff-review.',
    durum: 'Açık.',
  },
  HARITA: {
    gorev: 'Belge ve hafıza düzeni: CLAUDE.md, AGENTS.md, docs/README.md haritası, belge yönetimi cetveli; rol kartı ve ajan tanımı üreticileri, departman açma ve kapatma kaydı; kanca için yalnız kural ve belge metni (tasarım ARAC).',
    gorevDegil: 'uygulama kodu ve CI (ALTYAPI, ARAC); sahibi başkasının cetvelini değiştirmek; içeriğini doğrulamadığı belgeye "Son doğrulama" tarihi yazmak.',
    dosyalar: 'CLAUDE.md, AGENTS.md, docs/README.md, docs/standards/belge-yonetimi-standard.md, scripts/belge/**, scripts/board/pencere-adlari.cjs, .claude/agents/**, .claude/rules/filo-ortak.md, rol kartı testleri (rol-kartlari*, ajan-tanimlari*, departman-ac-kapat*), docs/roller/**, docs/archive/**, docs/defter/**, docs/standards/departman-defter-standard.md, docs/plans/** (belge ve harita planları).',
    yetki: 'Belge temizliği ve emeklilik, rol kartı üretimi (üretici ve departman değişikliğinde PR öncesi harita-dogrulayici), tazelik göstergesi ölçümü (kurulum ARAÇ\'ta).',
    yasak: 'CLAUDE.md değişikliği OPS kapısıdır; içeriğini doğrulamadığı belgeye "Son doğrulama" tarihi yazmaz.',
    yetenek: 'plan-challenger, diff-review, alt ajan çürütme, docs/README.md haritası.',
    durum: 'Açık.',
  },
  URUN: {
    gorev: 'Vitrin: ürün, kategori ve marka sayfaları, arama sonuç sayfası (v3 ARAMA adresi), adres yönlendirmeleri, REC-300 adres paketi, yapısal veri (JSON-LD) üreticisi (GEO-SEO ölçer). Arama sayfasının rota dili satırı ve yönlendirmesi ALTYAPI\'da kalır. Yeni site vitrini Dalga 1-4 (kurallar dosyası).',
    gorevDegil: '3d/** (3D); çeviri altyapısı ve toplu göç (I18N, vitrin içeriğinin sözlük girişi ÜRÜN\'dür); token, yazı tipi, DS (TASARIM); ürün verisi (KATALOG); CI (ALTYAPI).',
    dosyalar: 'src/components/products/** (3d/** hariç: 3D), src/views/category/**, src/data/brands.ts, src/config/markaYonlendirmeleri.mjs, next.config.mjs, docs/plans/rec-300*, src/lib/seo/jsonld.ts, src/lib/seo/indexnow.ts, src/app/_components/aileSayfasi.tsx, src/app/_components/ProductDetailPageView.tsx, src/data/sessizFan/**, src/lib/services/sessizFanKodlari.service.ts, src/components/category/sections/silent-fan/**, apps/site/components/kabuk/**, apps/site/lib/services/katalog*.',
    yetki: 'Vitrin kodu ve yönlendirme; yayın sonrası canlı ölçüm.',
    yasak: 'Adres şeması değişikliği tek başına Recep\'e sorulur (paketlenmez); canlı veri yazımı Recep kapısıdır.' + ARKA_OFIS_YASAGI,
    yetenek: 'rendering-cache cetveli, i18n-conventions, tarayıcı ölçümü.',
    durum: 'Açık.',
  },
  ADMIN: {
    // HRT-154 (OPS-684, 10 Aralık): yeni sitede panel (ERP) ekranları; bölüşüm docs/plans/yeni-site-ortak-temel-2026-12-10.md §4.
    gorev: 'Yeni sitede kiracı paneli (ERP): cari, stok, ürün, ön muhasebe, servis ve yönetim ekranları ile alan kuralları (belge, cari, stok), yeni-site-ortak-temel planı §4. Eski yönetici paneli G günü sonrası kapanana dek bakımda.',
    gorevDegil: 'vitrin sayfaları (URUN); teklif, talep, sevkiyat, fiyat, bayi, fırsat, eşitleme ve satış özeti ekranları (SATIS); DS bileşeni ve görünüş (TASARIM); migration, ortak kalıp ve dalga kapısı (ALTYAPI); muhasebe kuralı (MUHASEBE okur); Edge fonksiyonları (EDGE); ürün verisi hattı (KATALOG).',
    dosyalar: 'Panel satış ekranları hariç (SATIS), apps/site/app/[lang]/(panel)/panel/**, apps/site/lib/alan/**, apps/site/components/kabuk/panel-shell.tsx, panel servisleri; src/ altı eski panel (G sonrası; süresi ALT-260 §6, Recep kararı bekliyor), src/views/admin/**, src/components/admin/**, src/app/admin/**, src/hooks/useAdminTable*, src/lib/services/admin*/**.',
    yetki: 'Admin arayüzü ve servis katmanı değişikliği (DI kuralı geçerli).',
    yasak: 'Admin işlemleri admin_audit_log\'a yazılır; yetki kararı yalnız app_metadata\'dan; canlı veri yazımı Recep kapısıdır.' + ARKA_OFIS_YASAGI,
    yetenek: 'i18n-conventions, useAdminTable kiti, vitest + axe, tdd, testing.',
    durum: 'Açık; işler OPS\'tan gelir.',
  },
  KATALOG: {
    gorev: 'Resmî katalog ve föyleri bulmak, indirmek, kaynak dizinine almak; CSV içe/dışa aktarım, fiyat ve şema cetvelleri; Design\'ın çıkardığı veriyi kaynağa karşı doğrulayıp canlı yazım hazırlığı.',
    gorevDegil: 'PDF\'ten veri çıkarımı, açıklama metni, eğri sayısallaştırma, sayfa içeriği Design\'ın (yalnız sayıdan türeyen cümlede sayıyı düzeltmek KATALOG\'dadır, cümle yapısı değişecekse Design\'a gider).',
    dosyalar: 'scripts/icerik-hatti/**, scripts/db/product-data/**, catalog-ingestion / csv-import-export / pricing / product-schema standartları; kardeş depo venthub-pdf-ingestor.',
    yetki: 'Kaynak dizininden okuma ve veri hazırlama; PDF\'i doğrudan taramaz (KAYNAK DİZİNİ önce).',
    yasak: 'Canlı ürün/fiyat yazımı Recep kapısıdır; uydurma kimlik üretmez; ErP kararı çıkana kadar dondurulmuş liste değişmez.' + ARKA_OFIS_YASAGI,
    yetenek: 'supabase, kaynak dizini betikleri, csv-import-export cetveli.',
    durum: 'Açık (karar 165 dondurması kalktı).',
  },
  'GEO-SEO': {
    gorev: 'Arama motoru ve yapay zekâ görünürlüğü ölçümü; yayın görünürlük denetimi ve pazar ölçümü.',
    gorevDegil: 'içerik yazımı (BLOG); sayfa ve robots kodu (URUN, ALTYAPI); canlı içeriğe yazmak.',
    dosyalar: 'scripts/seo/**, public/llms.txt, docs/standards/{geo-olcum,yayin-gorunurluk-denetim,pazar-olcum,dizin-sistemleri}-standard.md, docs/audits/geo-*, docs/audits/seo-*.',
    yetki: 'Salt-okuma ölçüm ve rapor; ölçüm betikleri; durum dosyası geoseo-lane-state.md.',
    yasak: 'Canlı içeriğe yazmaz; ölçüm kotaları (Gemini, Claude) aşılmaz; para harcatan servis Recep kapısıdır.',
    yetenek: 'Search Console (arayüz ve URL Inspection API), Bing Webmaster API (GetUrlInfo, SubmitUrlBatch), Yandex Webmaster (arayüz, yeniden tarama), Google Trends (çapa kuralı), claude-seo:seo-geo ajanı (yalnız yerel, Y2.3), scripts/seo/dizin-takip.mjs, PageSpeed, seo-audit.',
    durum: 'Açık (asli görev).',
  },
  BLOG: {
    gorev: 'Rehber yazıları: taslak, kaynak ve mevzuat girdisi, yayın kalıbı denetimi. İşe başlarken rehber-yazisi-standard R10.1 şemasını, R2.6, R5, R10.5 (ders listesi), R10.6 (yayın öncesi kontrol) ve R11\'i oku.',
    gorevDegil: 'arama görünürlük ölçümü (GEO-SEO); sayfa kodu (URUN); mevzuat hükmü üretmek (MEVZUAT).',
    dosyalar: 'docs/standards/rehber-yazisi-standard.md, scripts/rehber/**, rehber yazı taslakları (REC-369), src/data/bilgiMerkezi/yazilar.ts (yalnız yazı kaydı: B8\'de sayılan tüm alanlar, H1, ozet, urunler, ilgiliKategoriler dahil; liste ve rota kodu URUN), yazıyla değişen fikstür ve testler (src/lib/bilgiMerkezi/__tests__/sahteKaynak.ts, kartNosnippet.test.tsx, kartGuncellemeTarihi.test.tsx; src/app/__tests__/fixtures/sitemapAltin.json, sitemapAdresUret.test.ts; conformance/fikstur/rota-dili-kapali-2-oncesi.json), src/config/bilgiMerkeziYonlendirmeleri.mjs (yönlendirme betiği), public/llms.txt (yalnız rehber yazısı sayısı satırı; dosyanın sahibi GEO-SEO).',
    // Pilot (YTN-47, OPS onaylı): pencere tanımına tetik metni ve ön yükleme; yalnız ajan tanımına girer, kart baytını etkilemez.
    pencereTetik: "Skill'leri Skill aracıyla adıyla çağır: yazı yayınlanıyor, dizine ekle, yayın sonrası zincir → rehber-yayin (ön yüklü); kart aç, Done, iş durumu → wrongstack-kanban; commit at, PR aç → git-commit.",
    pencereSkills: ['rehber-yayin'],
    yetki: 'Taslak yazma, kaynak ve mevzuat paketi isteme (MEVZUAT girdisi), kalıp kapısı.',
    yasak: 'Recep görmeden içerik onayı istenmez (karar 98); yayın Recep onayıyla; mevzuat iddiası kaynaksız yazılmaz.',
    yetenek: 'rehber-yazisi cetveli, kaynak dizini, görsel ihtiyaç listesi.',
    durum: 'Açık (BLG işleri).',
  },
  MARKA: {
    gorev: 'Marka kimliği: logo, palet, yazı tipi ve belge sistemi (Design-MARKA projesi).',
    gorevDegil: 'canlıya uygulama (URUN); token ve bileşen kodu (TASARIM).',
    dosyalar: 'Design-MARKA proje çıktıları ve yorumları; markanın belge sistemi.',
    yetki: 'Tasarım kararı önerisi ve marka kılavuzu; Linear proje yorumları tasarım yüzeyidir (karar 219 Design istisnası, karar 324 ile kalıcı).',
    yasak: 'Tasarım = hedef, canlı = eski: canlıya uygulama URUN işidir; para harcatan tasarım aracı Recep kapısıdır.',
    yetenek: 'venthub-tasarim-dili, design-dna, tipografi ve erişilebilirlik skill\'leri.',
    durum: 'Kapalı (iş dondurma).',
  },
  // REC-522: kartı olmayan altı departman. İçerik 5 salt-okuma araştırmacı taslağından; işi yapmamış bağımsız
  // doğrulayıcı atıfları yeniden ölçtü (8 düzeltme kalemi, kartlara düzeltilmiş hâliyle yazıldı). Ölçülmeyen "ölçülmedi" der.
  MEVZUAT: {
    gorev: 'Teknik mevzuat ve standart kaydı: ürünlere dokunan AB tüzük/direktif, TR yönetmelik/tebliğ ve EN/ISO/IEC hükümlerini kanıtlı tutmak; KATALOG, BLOG ve SATIS\'a ürün ailesi × hüküm paketi vermek. Firma ürünü için CE uygunluk dosyası: beyan taslağı, risk çerçevesi, eksik belge listesi, kurum yazısına cevap ekleri; imza üreticide ya da Recep\'tedir. İnternet satışı ve kişisel veri mevzuatı (tüketici kanunu, Mesafeli Sözleşmeler Yönetmeliği: cayma hakkı, süresi, iade süresi; e-ticaret ve ticari ileti izni; KVKK): hükmü maddesiyle verir, yasal metin ve ödeme adımı onaylarını denetler.',
    gorevDegil: 'ürün sayfası ve veri yazımı (KATALOG); fatura, vergi, defter kaydı (MUHASEBE); dış yazışma, taslak mail ya da yanıt (Recep); beyan imzalamak, test raporu/risk sonucu uydurmak.',
    dosyalar: 'docs/standards/mevzuat-kaydi-standard.md, docs/mevzuat/{kayit.json,kanit/**,ce-dosyasi-sablonlari/}; firma dosyaları depo dışında ~/mevzuat-calisma/<is-adi>/.',
    yetki: 'Kayda kalem ekler/günceller; aile bazlı kapsamda/kapsam dışı/belirsiz hükmü verir; BLOG mevzuat cümlelerini kontrol eder; kayıt değişince ilgili departmana bildirir; "ilk anlatan" konu önerir, sırayı Recep belirler.',
    yasak: 'Standarttan cümle/tablo/sayı kopyalamaz; tarih tahmin etmez (null); kanıtsız hüküm vermez; ürün sayfasını KATALOG değiştirir, canlıya yazılmaz; "ErP Uyumlu" ifadesi yalnız M6.0 kuralıyla; fatura kapsam dışıdır; hukukçu görüşü yerine geçmez, belirsiz hükmü hukukçuya sorulacak diye işaretler, metni siteye kendisi yazmaz.',
    yetenek: 'Yayın Ofisi CELEX + SPARQL; RG, mevzuat.gov.tr, kvkk.gov.tr, danistay.gov.tr.',
    durum: 'Açık.',
  },
  MUHASEBE: {
    gorev: 'ERP panelinin muhasebe kurallarının sahibi: hesap planı (Tek Düzen, 7/A ve 7/B), kayıt mantığı (borç/alacak, fatura, masraf fişi, bordro, dekont), KDV, kanunen kabul edilmeyen giderler, stopaj, dönem sonu, maliyet, e-fatura/e-defter; internet satışının belge, vergi ve kayıt yönü (e-Arşiv zorunlu alanları, iade sonrası belge, KDV düzeltmesi ve kaydı, fatura alanları, tahsilat ve komisyon kaydı, tacirler arası gecikme faizi; kesişim: defter B-17, B-32, K-13, MD-55). Design\'ın muhasebeye dokunan her işini teslimden önce kurala karşı denetler, OPS\'a raporlar.',
    gorevDegil: 'ürün/teknik mevzuat ve müşteri hakkı, yasal metin, onay (MEVZUAT); kod yazımı; canlı yazım; Recep\'e doğrudan karar sorusu (OPS üzerinden).',
    dosyalar: 'docs/muhasebe/**; ortak okuma: docs/olcum/e-fatura-muhasebe-erp.md (sahip OPS).',
    yetki: 'Muhasebe kuralını yazar ve hüküm verir; Design işini teslimden önce denetler; vergi ve muhasebe mevzuatını resmî kaynaktan okur.',
    yasak: 'Resmî kaynakta olmayan oran, tutar ya da hesap kodu yazılmaz; kod yazmaz; canlıya yazmaz; Recep\'e doğrudan karar sormaz. Müşterinin hakkı ve sitenin müşteriye onaylattığı metin MEVZUAT\'tır; ortak metin değişikliğinde sahibi MEVZUAT, belge yönünü MUHASEBE denetler.',
    yetenek: 'Resmî Gazete, GİB, mevzuat.gov.tr, SGK, KGK, Hazine ve Maliye Bakanlığı. Skill: research-web, pdf.',
    durum: 'Yeni (HRT-145, OPS-587; 4 Aralık). İlk iş: defter künyesini tamamlayıp çift okumak, ardından f-134 denetimi.',
    // Yalnız pencere tanımına girer: yol kuralı (docs/muhasebe/**) Design denetiminde kendiliğinden yüklenmeyebilir.
    pencereTetik: 'Design denetiminden ve her muhasebe hükmünden önce docs/roller/MUHASEBE-kurallar.md dosyasını oku.',
  },
  SATIS: {
    // HRT-154 (OPS-684, 10 Aralık): yeni sitede teklif, sepet, ödeme ve panelin satış ekranları; bölüşüm yeni-site-ortak-temel §4.
    gorev: 'Teklif modülü (RFQ, yayım, numara), sipariş numarası ve ödeme yetkileri, müşteri e-postaları, KVKK ve roller (uygulama; hüküm MEVZUAT); satış kipi şirket kurulana dek kapalı-hazır; yeni sitede bunların ve sepet ekranları.',
    gorevDegil: 'vitrin katalog ve e-posta şablonu (URUN); panel cari, stok, servis (ADMIN); bildirim cetveli (ALTYAPI); KVKK cetveli (OPS); canlı ödeme anahtarı (Recep).',
    dosyalar: 'apps/site/lib/odeme/**, teklif, sepet, ödeme ve panel satış rotaları. Eski: migration `*quote*`, `*anon_definer*`; edge `quote-notification-webhook`, `quote-request-guest`; `quoteService.ts`, `adminQuoteService.ts`, `src/views/admin/quotes/**`; INV-QUOTE-YAYIM-1, INV-AUTH-DEFINER-ANON-1. Cetveller: checkout-payment, payment-ledger, satis-kipi-gecis, quote-standard (ADMIN ikincil), document-numbering.',
    yetki: 'Migration planı, gölge veritabanı kanıtı, çürütme; teklif servisini bağlama; konformans kapısı ve cetvel yazımı; birleştirme sonrası canlı salt-okuma ölçüm; migrationsız karar 98 sınıfı PR\'ı ritüelle kendisi birleştirir.',
    yasak: 'Kırmızı CI\'da birleştirme yok; yeni fonksiyonda anon\'a REVOKE; migration/DEFINER PR\'ında birleştirmeden önce diff-review + security-reviewer; test teklifi alıcısı Recep; birleştirme saati ALTYAPI\'ya yazılır; satış kipi yalnız `scripts/kip/satis-kipine-gec.mjs` ile. Bildirim cetveli ALTYAPI, e-posta şablonu URUN, KVKK cetveli OPS: sahibi başkasıysa değiştirmeden önce ona yaz.',
    yetenek: 'plan-challenger (iki tur), create-migration, diff-review ve security-reviewer, gölge DB betiği, Supabase MCP salt-okuma, canlı e2e.',
    durum: 'Açık. Kuyruk: Edge deploy, istemci yayım çağrısı kaldırma, REC-295, canlı doğrulama.',
  },
  TASARIM: {
    gorev: 'Tasarımın sahibi: Claude Design ile site ve kiracı paneli (ERP) arasındaki köprü. Design kararlarını kayda geçirir; tasarım sistemini (token, yazı tipi, temel bileşen) koda taşır; site, ürün sayfaları ve kiracı panelinin deneyimini (yerleşim, kabuk, gezinme, etkileşim, süreç akışı, iş aşaması görünürlüğü, görsel tutarlılık) tarayıcıda kullanıcı gözüyle sınar, raporu Design\'a geri bildirim olarak hazırlar, düzeltince yeniden sınar.',
    gorevDegil: 'sayfa, rota, adres, veri, SEO ve kabuk KODU (URUN); yönetici paneli KODU (ADMIN); marka kimliği (MARKA). Bu alanlarda kod yazmaz, tasarım ve deneyim değerlendirmesi yapar.',
    dosyalar: '`src/design-system/**`, `src/components/ds/**`, `src/index.css`, `tailwind.config.js`, `src/app/layout.tsx` (yazı tipi + `data-gorunum` + `body` sınıfı), `apps/site/styles/**`, apps/site/components/ds/**, `docs/plans/tasarim-kod-plani-v2*`; Design Venthub New `surec/` deneme istek ve rapor dosyaları (depo dışı). Cetvel: marka token eşlemesi; storefront-design URUN\'da.',
    yetki: 'Faz 2a (token köprüsü), Faz 2b ve Faz 3 (DS bileşenleri) kodu; Faz 1 ve 4 için yalnız ölçüm. Design önerisi "öneri"dir, karar sayılmaz.',
    yasak: 'Adres şemasını değiştirmez (karar 118); Faz 2b ve K36 karar 271 kapsamında, bayrak arkasında merge edilir; canlı AÇILIŞ Recep önizleme kabulüyle (Cuma); yeni renk kaynağı açmaz.',
    yetenek: 'venthub-tasarim-dili, design-dna (yalnız Faz 1-2), plan-challenger, typography, accessibility; claude-in-chrome, DesignSync (OPS ve TASARIM; izin değil).',
    durum: 'Açık; K36 karar 271 ile kararlı.',
  },
  EDGE: {
    gorev: 'Supabase Edge Function katmanı (`supabase/functions/**`, 29 fonksiyon + `_shared/`): güvenlik duruşu, deploy hattı, repo↔prod sapma denetimi; her fonksiyon çağıran sınıfına (a/b/c/d) yazılı bağlanır.',
    gorevDegil: 'ödeme ve bildirim iş kuralı (ALTYAPI kayıtları); e-posta şablonu kodu (URUN); CI (ALTYAPI).',
    dosyalar: '`supabase/functions/**`, `supabase/config.toml`, `deploy-functions.yml`, `edge-shared-input-drift.yml`, `scripts/edge/*`, `edge-security.test.ts`, `apps/site/lib/tazeleme/**`, edge-function-security-standard.md (cetvel EDGE).',
    yetki: 'Edge fonksiyon kodu, CORS/getUser(jwt)/rol kapısı, HMAC + replay koruması, `_shared/**`; fonksiyon başına çağıran sınıfı yorumu; INV-EDGE-* ve INV-KOKEN-* kapıları.',
    yasak: 'Argümansız `auth.getUser()`; CORS başlığı olmayan elle cevap; fonksiyon başına ayrı `supabase.toml`; imzasız JWT\'yi `atob` ile çözmek; sınıfı yazılmamış yeni fonksiyon; ham hata gövdesi dönmek (REC-355); "PROD İLERİ" raporuna bakmadan toplu deploy. Sınır: ödeme ve bildirim fonksiyonları ALTYAPI kayıtlarıyla (REC-355, REC-368) değişir, e-posta koduna URUN de commit atıyor (son 30 günde 16 commit: 11 ALTYAPI, 4 URUN): değiştirmeden önce o pencereye yaz. EDGE penceresi kapalıyken cetvel değişikliği OPS onayıyla.',
    yetenek: 'supabase, supabase-security, plan-challenger (ödeme yolunda zorunlu), diff-review, venthub-20-eksen-denetimi; `scripts/edge/drift-check.mjs`, `deno check --node-modules-dir=none`.',
    durum: 'Açık (asli görev). Bilinen bayat kayıt: cetvel §3.9 "E12 resolveTenantId ihlal" diyor, kodda fonksiyon silinmiş (T026-VH) ve E12 kapıları baseline BOŞ; düzeltmeyi cetvel sahibi yapar. Hafıza kaynakları 34-46 gün yaşlı.',
  },
  I18N: {
    gorev: 'TR/EN dil katmanı: sözlükler (tr.ts kaynak, en.ts sadık çeviri), literal→t() göçü, para/sayı/tarih/kasa/rota yardımcıları ve bunları koruyan i18n kapıları; EN deyim pası ve TR yüzeyde İngilizce sızıntı taraması dahil.',
    gorevDegil: 'çevrilecek içeriğin üretimi (KATALOG, BLOG); sayfa düzeni (URUN).',
    dosyalar: '`src/i18n/**`, `apps/site/i18n/**`,`src/__tests__/conformance/i18n-*.test.ts`, docs/standards/i18n-localization-standard.md (cetvel sahibi I18N, OPS 09-30), `docs/plans/i18n-jsx-literals-cleanup-2026-06-14.md`. Paylaşılan: i18n-ters-yon ve kategori-adlandirma cetvelleri URUN\'da; tr.ts\'i fiilen düzenleyen URUN.',
    yetki: 'Sözlük ve i18n yardımcı değişikliği, yeni INV-x kapısı, çok dosyalı literal göçü (ajanlar sözlüğe yazmaz, müdür merkezi birleştirir), EN deyim pası, "meşru aynılık" listesine sınıf + gerekçeyle ekleme.',
    yasak: 'Sabit metin, elle `/${lang}/`, ham `Intl.*` / `toLocale*String`, noktalı düz anahtar, mevcut anahtarı körce yeniden tanımlama, `toLocaleLowerCase(\'tr\')`; dile bağlı DB metni için sütun/migration değil `metadata.<alan>_i18n`; canlılığı gösterilmeyen "KAPALI" ilanı yok.',
    yetenek: 'i18n-conventions skill\'i, maestro (çok dosyalı dalga), `pnpm run test:i18n`, `pnpm run type-check` (en: typeof tr mührü), ESLint react/jsx-no-literals.',
    durum: 'Açık (asli görev; iş azlığı kapatma sebebi değildir). İşler OPS\'tan gelir. Son şerit günü notu 2026-08-28; Linear\'da I18N etiketli kayıt yok. Admin (~256) ve legal (~235) literal sayıları Haziran ölçümü, bayat.',
  },
  YETENEK: {
    gorev: 'Skill\'leri amaca göre departmana ve iş türüne bağlamak, gerçekten kullanılıp kullanılmadığını ölçmek; skill\'in ne işe yaradığını, hangi departmanın hangi işte hangisini kullanacağını ve skill kusurlarını bilen tek yer olmak. Skill yazımı ve değişikliği yalnız skill-creator ile yapılır.',
    gorevDegil: 'departmanın kendi işini ölçmesi (departman); settings.json ve .mcp.json (OPS); elle SKILL.md yazmak.',
    dosyalar: '`docs/audits/skill-*`, `docs/audits/skills-*`, `.claude/skills/**`; skill PR\'ında skill-yuku-butcesi ve diff-review-taban testleri, envanterde skill satırı (tavan: Recep kararı). Rol kartlarındaki skill listesinin içeriği YETENEK\'ten gelir, kartı üretici yazar.',
    yetki: 'Skill atama haritasını ve emirlerdeki YÖNTEM satırı skill adlarını önerir; skill kusurlarını (bayat yol/araç adı, yanlış çıktı yeri, kural çelişkisi) kaynağıyla kaydeder, `.claude/skills/**` düzeltmesini ayrı PR\'la yapar; haftalık kullanım ölçümü (atanmış ama kullanılmayan kırmızı); amaca bağlanamayan skill\'i kapatır (silmez).',
    yasak: '`.agent/skills` çift ağacı kasıtlıdır, birleştirme/silme önerilmez; settings.json ve .mcp.json (skillOverrides dahil) OPS kapısıdır; "aynı iş" iddiası yan yana koşum olmadan, skill hükmü SKILL.md okunmadan yazılmaz; Bright Data denemesi bitene kadar ona dokunulmaz; departmanın ihtiyaç kararını departman verir.',
    yetenek: 'plan-challenger, verify-before-done, skills-creator (kısmen: `.agent`\'e yazar), find-skills (dış kurulum onaylı), diff-review; transkript sayım betiği, `pnpm skills:verify`, skills-gate iş akışı.',
    durum: 'Açık. Skill atama tablosunu bu rol doldurur (kapılar: INV-SKILL-BAGLI-1).',
  },
  // HRT-35 (karar 322, OPS-93, 2026-10-09): tek işi takip; kod yazmaz, işi az olsun ki her zaman açık tutulabilsin.
  TAKIP: {
    gorev: 'Tek işi takip: Claude Code, WrongStack (en sıkı izlenen araç) ve notebooklm-py sürümleri, MCP bağlantı sağlığı, bağımlılık güncelleme PR sayısı (hüküm ve işlem ALTYAPI\'nın düzenli görevidir) ve işimize yarayan yeni özellikler. Her gün "ne çıktı · bize faydası · risk · kime iş" raporunu OPS\'a verir; bulduğu işi sahibine kart olarak açar. Kod yazmaz.',
    gorevDegil: 'kod, ayar, sürüm yükseltme ve PR birleştirme (ALTYAPI, ARAC).',
    dosyalar: 'docs/audits/takip-* (salt-okuma raporları), docs/olcum/wrongstack-ozellik-envanteri.md ("bize ne" satırı). Kod dosyası sahibi değildir.',
    yetki: 'Salt-okuma ölçüm ve rapor; güncelleme PR sayısını raporlama; bulduğu işi sahibine kart açma (yükseltmeyi ALTYAPI ya da ARAÇ yapar); WrongStack 3 sürümü geçince ARAÇ\'a kart.',
    yasak: 'Kod, ayar ve bağımlılık değişikliği yazmaz; PR birleştirmez, sürüm yükseltmez; sayı/sürüm hükmü betikle doğrulanmadan yazılmaz; para harcatan servis Recep kapısıdır.',
    yetenek: 'wrongstack-kanban, research-web, security-scanner, bagimlilik-guvenlik-yukseltme cetveli.',
    durum: 'Açık (karar 322, OPS-93). "VentHub TAKİP" panosu var (TKP-1, TKP-2); çalışan tanımları takip-arastirmaci, takip-curutucu ve takip-dogrulayici üreticiden gelir (HRT-134).',
  },
  // HRT-62 (karar 372, OPS-150, 2026-10-15): Claude Design'da üretilen 3D ürün modelleri ve R3F parça fabrikası URUN'dan ayrıldı.
  '3D': {
    gorev: 'Claude Design\'da üretilen 3D ürün modellerini siteye taşımak; R3F parametrik parça fabrikası (src/components/products/3d) bakımı; model kalite ve performans bütçesi (3d-webgl-standard); gerektiğinde Blender ile model düzeltmek.',
    gorevDegil: 'ürün verisi ve metni (KATALOG, Design); sayfa düzeni (URUN); tasarım dili (TASARIM).',
    dosyalar: 'src/components/products/3d/**, docs/standards/3d-webgl-standard.md.',
    yetki: 'R3F bileşen kodu, model dosyası düzeltmesi ve performans bütçesi ölçümü; Blender kullanımı kurulumdan sonra (kurulum ilk işte Recep\'le konuşulur).',
    yasak: 'Saf Three.js DOM yok (yalnız R3F + Drei); gölge yalnız \'percentage\'; CSP 3D CDN beyaz listesi kalkmaz; ürün verisi, sayfa düzeni ve tasarım dili başkasınındır (dokunma, ölç); canlı veri yazımı Recep kapısıdır.',
    yetenek: 'threejs-webgl-performance, venthub-architecture, web-performance, codegraph.',
    durum: 'Açık (karar 372, OPS-150); ilk iş Recep\'le konuşulur: Design\'daki model → siteye taşıma, Blender kurulumu.',
  },
}

/**
 * PLANLI DEPARTMANLAR (HRT-35, karar 315, OPS-92, 2026-10-09): kurulması planlı ama KAPALI olan departman rol kartı olmaz
 * (ROLLER'e girmez: INV-ROL-1 sayımı, kurallar dosyası, pencere adı tablosu yalnız açılabilir rolleri sayar). Yine de departman
 * haritasında görünür ki OPS işi dağıtırken olmayan bir departmana iş yazmasın ve Recep "eklenmemiş" demesin.
 * Adı kesinleşince ROLLER'e kart olarak taşınır ve buradan çıkar. Açılış yolu YOK: `departman-ac` bu adı tanımaz.
 */
const PLANLI = {
  'MÜHENDİSLİK': {
    gorev: 'Hesap çekirdeği (06-21 kararı: tek çekirdek), katsayılar ve üç katmanlı seçim (karar 316); çekirdek iki yerde çatallı: venthub-pdf-ingestor/src/hvac_solver_core.py ve src/lib/hvac/ductFanSelection.ts',
    alan: 'hvac_solver_core.py, ductFanSelection.ts',
    durum: 'planlı, kapalı: ad kesinleşmedi (karar 315 ertelendi, OPS-92); kesinleşince rol kartı açılır',
  },
}

/**
 * AMAÇ VE DÜZENLİ GÖREVLER (OPS-27, HRT-24, 2026-10-03): "Görev" tek cümledir; departman asli işini kendiliğinden
 * koşmuyordu (örnek: SEO boşluğu). Veri `scripts/belge/rol-gorevleri.json` (rol başına amaç + görev satırları);
 * kartta yalnız kısa "Amaç" ve tablo atfı durur, tablo `docs/roller/<ROL>-gorevler.md` dosyasındadır (kurallar
 * dosyası gibi: kartın bayt payını yemesin). Yöneten cetvel: `docs/standards/duzenli-gorevler-standard.md`.
 * Verisi olmayan rolün kartında bölüm yoktur; eksik roller `gorevEksikRoller()` ile sayılır (zorunluluk OPS onayından sonra).
 */
const GOREV_VERISI = 'scripts/belge/rol-gorevleri.json'
const GOREV_CETVELI = 'docs/standards/duzenli-gorevler-standard.md'
const SIKLIKLAR = { 'her-dagitim': 'her dağıtım', 'her-dagitim-gunluk': 'her dağıtım + günde bir', haftalik: 'haftalık', aylik: 'aylık', olay: 'olay' }
const TETIKLER = { actions: 'Actions', 'istem-tazelik': 'istem satırı tazelik', 'kart-kapisi': 'kart kapısı' }
const BAGLILAR = ['evet', 'hayir']
/** Kardeş depo öneki: `bagli: evet` tetiği başka depodaysa (venthub-pdf-ingestor) yol bu önekle başlar. */
const KARDES_DEPO = 'venthub-pdf-ingestor/'
const AMAC_SINIRI = 260

/** Veri dosyasını okur: { ROL: { amac, gorevler: [...] } } (dosya yoksa {}). */
function gorevVerisiOku(kok = path.resolve(__dirname, '..', '..')) {
  const p = path.join(kok, ...GOREV_VERISI.split('/'))
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')).roller || {} : {}
}

const GOREVLER = gorevVerisiOku()

function gorevDosyaAdi(ad) {
  return `${ad}-gorevler.md`
}

function gorevSayilari(g) {
  return { toplam: g.gorevler.length, bagli: g.gorevler.filter((x) => x.bagli === 'evet').length }
}

/**
 * Kart bayt tavanı (testlerdeki fiilî sınır: `< floor(KART_BAYT_SINIRI × 0.94)`). Amaç cümlesi karta sığmazsa (HRT-66, tüzük Madde 3:
 * "kartta yer yoksa alan görev dosyasında durur, kart ona işaret eder") kartta yalnız işaret kalır; eşik oynatılmaz.
 */
const KART_AMAC_TAVANI = Math.floor(KART_BAYT_SINIRI * 0.94) - 1
const amacKarttaOnbellek = new Map()

/** Amaç metni kartın içinde mi (true) yoksa yalnız görev dosyasında mı (false) durur. */
function amacKarttaMi(ad) {
  if (!GOREVLER[ad]) return true
  if (!amacKarttaOnbellek.has(ad)) {
    amacKarttaOnbellek.set(ad, Buffer.byteLength(kart(ad, ROLLER[ad], true), 'utf8') <= KART_AMAC_TAVANI)
  }
  return amacKarttaOnbellek.get(ad)
}

/** Kartta kısa "Amaç" bölümü (verisi olmayan rolde boş dize). `kartta` false ise yalnız görev dosyasına işaret eder. */
function amacBolumu(ad, veri = GOREVLER, kartta = true) {
  const g = veri[ad]
  if (!g) return ''
  return ['## Amaç', kartta ? g.amac : `Amaç ve Nasıl: \`docs/roller/${gorevDosyaAdi(ad)}\`.`].join('\n')
}

/** Kartta "Düzenli görevler" işaretçisi: sayılar + tablo dosyası atfı (verisi olmayan rolde boş dize). */
function gorevBolumu(ad, veri = GOREVLER) {
  const g = veri[ad]
  if (!g) return ''
  const { toplam, bagli } = gorevSayilari(g)
  return [
    '## Düzenli görevler',
    `- ${toplam} görev, tetiğe bağlı ${bagli}: \`docs/roller/${gorevDosyaAdi(ad)}\`.`,
  ].join('\n')
}

/** Departman defterleri (HRT-126, OPS-258): manifest bir kez okunur; okunamazsa kart satırı üretilmez, yapı testi KIRMIZI verir. */
const DEFTER_MANIFESTI = defterManifesti.oku()

/** Kartta "Sürekli defterler" bölümü (yalnız o rolün görünen durumdaki defteri varsa; yoksa boş dize). */
function defterBolumu(ad, manifest = DEFTER_MANIFESTI) {
  return defterManifesti.kartBolumu(ad, manifest)
}

function hucre(s) {
  return String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
}

/** Bir rolün görev tablosu dosyası (yalnız verisi olan roller için çağrılır). */
function gorevDosyasi(ad, veri = GOREVLER) {
  const g = veri[ad]
  const { toplam, bagli } = gorevSayilari(g)
  const bekleyen = {}
  for (const x of g.gorevler) if (x.bagli !== 'evet') bekleyen[x.baglayacak] = (bekleyen[x.baglayacak] || 0) + 1
  const bekleyenMetin = Object.entries(bekleyen).map(([r, n]) => `${r} ${n}`).join(' · ')
  return [
    `# DÜZENLİ GÖREVLER: ${ad}`,
    '',
    `> Üretilmiştir (\`scripts/belge/rol-karti-uret.cjs\`, veri: \`${GOREV_VERISI}\`); elle düzenleme. Yöneten cetvel: \`${GOREV_CETVELI}\`. Rol kartı: \`docs/roller/${dosyaAdi(ad)}\`.`,
    '',
    '## Amaç',
    g.amac,
    '',
    '## Nasıl',
    g.nasil || 'Yazılmadı (tüzük Madde 3: docs/standards/ altından cetvel adı ya da "cetvel yok — yazımı kapsamda").',
    '',
    '## Görevler',
    '| Görev | Sıklık | Tetik | Bağlı mı | Çıktı | Eşik |',
    '|---|---|---|---|---|---|',
    ...g.gorevler.map(
      (x) =>
        `| ${hucre(x.gorev)}${x.komut ? ` (\`${x.komut}\`)` : ''} | ${SIKLIKLAR[x.siklik]} | ${TETIKLER[x.tetik]}: ${hucre(x.tetikAyrinti)} | ${x.bagli === 'evet' ? 'evet' : `hayır (kuracak: ${x.baglayacak})`} | ${hucre(x.cikti)} | ${hucre(x.esik)} |`,
    ),
    '',
    `${toplam} görev, tetiğe bağlı ${bagli}.${bekleyenMetin ? ` Tetiğin kurulmasını bekleyen: ${bekleyenMetin}.` : ''}`,
    '',
  ].join('\n')
}

/** Tüm görev dosyaları (yalnız verisi olan roller): { 'GEO-SEO': '...metin...' } */
function uretGorevler(veri = GOREVLER) {
  const cikti = {}
  for (const ad of Object.keys(ROLLER)) if (veri[ad]) cikti[ad] = gorevDosyasi(ad, veri)
  return cikti
}

/** Verisi olmayan roller (OPS-27 ölçümü: 15 kartta 0). Zorunluluk OPS onayından sonra açılır. */
function gorevEksikRoller(veri = GOREVLER) {
  return Object.keys(ROLLER).filter((ad) => !veri[ad])
}

/**
 * Görev verisindeki sorunlar (boş = temiz). `varMi(yol)`: depoda dosya var mı; `oku(yol)`: dosya metni;
 * `isAkislari`: .github/workflows altındaki dosyaların metinleri. "Bağlı: evet" kanıtsız yazılamaz (tetik
 * dosyası var ve komutu çağırıyor), "bağlı: hayır" bayat kalamaz (iş akışı komutu çağırıyorsa evet yazılmalı).
 * Ayırt edicilik testi bu işlevi bilerek bozulmuş veriyle çağırır.
 */
function gorevSorunlari(veri, roller, varMi, oku, isAkislari = [], kardesOku = () => null) {
  const s = []
  for (const [ad, g] of Object.entries(veri)) {
    if (!roller.includes(ad)) {
      s.push(`${ad}: bilinmeyen rol`)
      continue
    }
    if (typeof g.amac !== 'string' || !g.amac.trim()) s.push(`${ad}: amaç yok`)
    else if (g.amac.length > AMAC_SINIRI || g.amac.includes('\n')) s.push(`${ad}: amaç ${AMAC_SINIRI} karakteri ya da tek paragrafı aşıyor`)
    else if (/[.!?…]\s+\S/.test(g.amac)) s.push(`${ad}: amaç tek cümle olmalı (kart bayt payı)`)
    if (!Array.isArray(g.gorevler) || !g.gorevler.length) {
      s.push(`${ad}: düzenli görev yok`)
      continue
    }
    const gorulen = new Set()
    g.gorevler.forEach((x, i) => {
      const n = `${ad} görev ${i + 1}`
      for (const alan of ['gorev', 'tetikAyrinti', 'cikti', 'esik']) {
        if (typeof x[alan] !== 'string' || !x[alan].trim()) s.push(`${n}: ${alan} yok`)
      }
      if (gorulen.has(x.gorev)) s.push(`${n}: aynı görev iki kez`)
      gorulen.add(x.gorev)
      if (!SIKLIKLAR[x.siklik]) s.push(`${n}: sıklık geçersiz (${x.siklik})`)
      if (!TETIKLER[x.tetik]) s.push(`${n}: tetik geçersiz (${x.tetik})`)
      if (!BAGLILAR.includes(x.bagli)) s.push(`${n}: bağlı alanı geçersiz (${x.bagli})`)
      if (x.komut !== undefined && !varMi(x.komut)) s.push(`${n}: komut dosyası yok: ${x.komut}`)
      if (x.taslak && !String(x.esik).startsWith('TASLAK')) s.push(`${n}: taslak görevin eşiği TASLAK ile başlamalı`)
      const adim = x.komut ? path.posix.basename(x.komut) : ''
      if (x.bagli === 'hayir') {
        if (!roller.includes(x.baglayacak)) s.push(`${n}: bağlı değil ama tetiği kuracak rol (baglayacak) yok ya da bilinmiyor`)
        if (x.tetik === 'actions' && adim && isAkislari.some((m) => m.includes(adim))) {
          s.push(`${n}: bir iş akışı ${adim} komutunu çağırıyor; bağlı: evet yazılmalı (kayıt bayat)`)
        }
      }
      if (x.bagli === 'evet') {
        const yol = String(x.tetikAyrinti || '').split(/\s/)[0]
        if (yol.startsWith(KARDES_DEPO)) {
          // Kardeş depodaki tetik (HRT-65, KATALOG): dosya bu depoda yoktur. Kardeş depo bu makinede varsa içerik ölçülür,
          // yoksa (CI) doğrulanamaz ve sorun sayılmaz; "bağlı: evet" iddiası o depodaki CI dosyasına dayanır.
          const metin = kardesOku(yol)
          if (metin !== null && adim && !metin.includes(adim)) s.push(`${n}: bağlı: evet ama ${yol} içinde ${adim} çağrılmıyor`)
        } else if (!varMi(yol)) s.push(`${n}: bağlı: evet ama tetik dosyası yok: ${yol}`)
        else if (adim && !oku(yol).includes(adim)) s.push(`${n}: bağlı: evet ama ${yol} içinde ${adim} çağrılmıyor`)
      }
    })
  }
  return s
}

/**
 * TASLAK ROLLER (HRT-66, filo tüzüğü Madde 3): penceresi kapalı ya da hiç açılmamış departmanın Amaç, Ne zaman ve Nasıl alanları
 * boş olabilir; kapı bunları muaf tutar, sahibi ilk açılışta doldurur. Değer: muafiyet nedeni (boş olamaz). Dolduran rol buradan
 * silinir ve `rol-gorevleri.json`'a girer; kapı ikisini birden tutmaya izin vermez.
 */
const TASLAK_ROLLERI = {
  ADMIN: 'pencere açılıyor (HRT-154); sahibi ilk açılışta Amaç, Ne zaman ve Nasıl alanlarını yazar',
  EDGE: 'pencere kapalı; sahibi ilk açılışta Amaç, Ne zaman ve Nasıl alanlarını yazar',
  I18N: 'pencere kapalı; sahibi ilk açılışta Amaç, Ne zaman ve Nasıl alanlarını yazar',
  MARKA: 'departman kapalı (iş dondurma); açılışta sahibi Amaç, Ne zaman ve Nasıl alanlarını yazar',
  SATIS: 'pencere açılıyor (HRT-154); sahibi ilk açılışta Amaç, Ne zaman ve Nasıl alanlarını yazar',
  MUHASEBE: 'yeni departman (HRT-145); sahibi ilk açılışta Amaç, Ne zaman ve Nasıl alanlarını yazar',
}

/** Nasıl alanı geçerli mi: docs/standards altında gerçekten var olan en az bir cetvel adı ya da "cetvel yok — yazımı kapsamda". */
function nasilGecerliMi(nasil, varMi) {
  if (typeof nasil !== 'string' || !nasil.trim()) return false
  if (/^cetvel yok — yazımı kapsamda/.test(nasil.trim())) return true
  const adlar = nasil.match(/(?<![\w./-])[a-z0-9][a-z0-9-]*\.md(?![\w.])/g) || []
  return adlar.some((a) => varMi(`docs/standards/${a}`))
}

/**
 * 5N1K kapısı (tüzük Madde 3): her rol kartında Kim, Ne, Ne zaman, Nerede, Nasıl, Neden bulunur. Kim = müdür pencere (kart başlığı),
 * Ne = Görev, Nerede = Dosyalar, Neden = Amaç, Ne zaman = en az bir düzenli görev, Nasıl = geçerli cetvel adı. `taslak` rolleri muaftır.
 * Boş dizi = temiz. Ayırt edicilik testi bu işlevi bilerek bozulmuş veriyle çağırır.
 */
function altiAlanSorunlari(kartlar, veri, roller, varMi, taslak = TASLAK_ROLLERI) {
  const s = []
  for (const [ad, neden] of Object.entries(taslak)) {
    if (!roller.includes(ad)) s.push(`${ad}: taslak listesinde ama bilinmeyen rol`)
    else if (typeof neden !== 'string' || !neden.trim()) s.push(`${ad}: taslak muafiyetinin nedeni yazılmamış`)
    else if (veri[ad]) s.push(`${ad}: verisi var ama hâlâ taslak listesinde (muafiyet kalkmalı)`)
  }
  for (const ad of roller) {
    if (taslak[ad]) continue
    const metin = kartlar[ad] || ''
    const bolum = (b) => {
      const i = metin.indexOf(`## ${b}\n`)
      if (i < 0) return ''
      const son = metin.indexOf('\n## ', i + 1)
      return metin.slice(i + b.length + 4, son < 0 ? undefined : son).trim()
    }
    if (!/^# ROL KARTI: \S+/m.test(metin)) s.push(`${ad}: Kim (kart başlığı) eksik`)
    if (!bolum('Görev')) s.push(`${ad}: Ne (Görev) eksik`)
    if (!bolum('Dosyalar')) s.push(`${ad}: Nerede (Dosyalar) eksik`)
    const g = veri[ad]
    if (!g || typeof g.amac !== 'string' || !g.amac.trim()) s.push(`${ad}: Neden (Amaç) eksik`)
    if (!g || !Array.isArray(g.gorevler) || !g.gorevler.length) s.push(`${ad}: Ne zaman (düzenli görev) eksik`)
    if (!g || !nasilGecerliMi(g.nasil, varMi)) s.push(`${ad}: Nasıl eksik (docs/standards altında var olan cetvel adı ya da "cetvel yok — yazımı kapsamda")`)
  }
  return s
}

/**
 * Rol kartı. "Sürekli defterler" satırı (HRT-126) bayt payına göre yer alır: Amaç metni geri çekilebiliyorsa (verisi olan rol,
 * `amacKartta` true) önce o karar verilir (`amacKarttaMi` kartı satırla ölçer); geri çekilecek bir şey kalmadıysa ve kart yine
 * fiilî tavanı (KART_AMAC_TAVANI) aşıyorsa satır kartta DÜŞER. Düşen satır sessiz kayıp değildir: manifest, açılış satırı
 * (ARAÇ) ve PR kapısı (ALTYAPI) asıl kaynaktır; kart yalnız bir işarettir (tüzük Madde 3).
 */
function kart(ad, r, amacKartta = amacKarttaMi(ad), defterler = DEFTER_MANIFESTI) {
  const bolum = defterBolumu(ad, defterler)
  const tam = kartGovdesi(ad, r, amacKartta, bolum)
  if (!bolum) return tam
  const geriCekilebilir = Boolean(GOREVLER[ad]) && amacKartta === true
  if (geriCekilebilir || Buffer.byteLength(tam, 'utf8') <= KART_AMAC_TAVANI) return tam
  return kartGovdesi(ad, r, amacKartta, '')
}

/**
 * Defter satırı bayt payı yüzünden kartta DÜŞEN roller (OPS kararı 9 Kasım: kartlara pay açılmaz, düşme sessiz olmaz).
 * Her rol için gerçek akış: önce Amaç kartta mı (satırla ölçülür), sonra satır kartta kaldı mı.
 */
function defterDusenRoller(manifest = DEFTER_MANIFESTI) {
  return Object.keys(ROLLER).filter((ad) => {
    const bolum = defterBolumu(ad, manifest)
    if (!bolum) return false
    const amacKartta = Buffer.byteLength(kart(ad, ROLLER[ad], true, manifest), 'utf8') <= KART_AMAC_TAVANI
    return !kart(ad, ROLLER[ad], amacKartta, manifest).includes(bolum)
  })
}

function kartGovdesi(ad, r, amacKartta, defterBolumMetni) {
  return [
    `# ROL KARTI: ${ad}`,
    '',
    '> Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`); elle düzenleme. Yürürlükte — REC-433 Recep onayı 2026-09-29.',
    '',
    '## Görev',
    r.gorev,
    GOREV_DEGIL_BASLIK + r.gorevDegil,
    '',
    YONETIM_ISTISNA[ad] || YONETIM,
    '',
    ...(GOREVLER[ad] ? [amacBolumu(ad, GOREVLER, amacKartta), '', gorevBolumu(ad), ''] : []),
    ...(defterBolumMetni ? [defterBolumMetni, ''] : []),
    '## Dosyalar',
    r.dosyalar,
    '',
    ...(ad === 'OPS' ? [HARITA_ISARETCISI, ''] : []),
    '## Yetki',
    r.yetki,
    '',
    '## Yasak ve sınır',
    r.yasak,
    '',
    '## Yetenek ve araç',
    r.yetenek,
    '',
    kuralBolumu(ad),
    '',
    '## Durum',
    r.durum,
    '',
    RECEP_KAPILARI,
    '',
    ILETISIM_ISTISNA[ad] || ILETISIM,
    '',
    CALISMA,
    '',
  ].join('\n')
}

function dosyaAdi(ad) {
  return `${ad}.md`
}

/** Tüm kartları üretir: { 'OPS': '...metin...', ... } */
function uret() {
  const cikti = {}
  for (const [ad, r] of Object.entries(ROLLER)) cikti[ad] = kart(ad, r)
  return cikti
}

/**
 * Bir kart kümesindeki sorunları döndürür (boş dizi = temiz). Test bunu hem gerçek kartlara
 * hem bilerek bozulmuş kopyalara uygular: bozuk kopyada sorun bulunmazsa kapı kördür.
 */
function sorunlar(kartlar) {
  const s = []
  for (const [ad, metin] of Object.entries(kartlar)) {
    const bayt = Buffer.byteLength(metin, 'utf8')
    // Fiilî tavan testlerle aynı (HRT-120): 6656 sert sınır kalır (KART_BAYT_SINIRI), ama kontrol testin kabul ettiği değeri kabul eder.
    if (bayt > KART_AMAC_TAVANI) s.push(`${ad}: ${bayt} bayt > ${KART_AMAC_TAVANI} (fiilî tavan; sert sınır ${KART_BAYT_SINIRI})`)
    for (const blok of [RECEP_KAPILARI, ILETISIM_ISTISNA[ad] || ILETISIM, YONETIM_ISTISNA[ad] || YONETIM, CALISMA]) {
      if (!metin.includes(blok)) s.push(`${ad}: ortak blok eksik/değişmiş: ${blok.split('\n')[0]}`)
    }
    for (const baslik of ['## Görev', '## Yönetim (karar 201)', '## Dosyalar', '## Yetki', '## Yasak ve sınır', '## Yetenek ve araç', '## Kurallar', '## Durum']) {
      if (!metin.includes(baslik)) s.push(`${ad}: başlık eksik: ${baslik}`)
    }
    // Her kartta "Görev değil" satırı bulunur (karar 369, OPS-146): sınırı olmayan görev tanımı eksiktir.
    if (!metin.includes(GOREV_DEGIL_BASLIK)) s.push(`${ad}: "Görev değil" satırı eksik/değişmiş`)
    // Kartta kural özeti değil kısa adı ve dosya atfı bulunur (REC-521).
    if (!metin.includes(kuralBolumu(ad))) s.push(`${ad}: kural bölümü eksik/değişmiş (kısa ad listesi ve atıf)`)
    // OPS kartı Departman haritası işaretçisini taşır (HRT-29): harita ayrı dosyada, kartta yalnız yol bulunur.
    if (ad === 'OPS' && !metin.includes(HARITA_ISARETCISI)) s.push('OPS: Departman haritası işaretçisi eksik/değişmiş')
    // Verisi olan rolün kartında Amaç ve Düzenli görevler bölümü bire bir bulunur (OPS-27, HRT-24).
    if (GOREVLER[ad]) {
      for (const blok of [amacBolumu(ad, GOREVLER, amacKarttaMi(ad)), gorevBolumu(ad)]) {
        if (!metin.includes(blok)) s.push(`${ad}: ${blok.split('\n')[0]} bölümü eksik/değişmiş`)
      }
    }
  }
  return s
}

/** Tüm kurallar dosyalarını üretir: { 'OPS': '...metin...', ... } */
function uretKurallar() {
  const cikti = {}
  for (const ad of Object.keys(ROLLER)) cikti[ad] = kuralDosyasi(ad)
  return cikti
}

/** Kurallar dosyalarındaki sorunlar (boş = temiz): rolün her kuralının satırı bire bir orada olmalı. */
function kuralDosyaSorunlari(kurallarDosyalari) {
  const s = []
  for (const ad of Object.keys(ROLLER)) {
    const metin = kurallarDosyalari[ad]
    if (typeof metin !== 'string') {
      s.push(`${ad}: kurallar dosyası yok`)
      continue
    }
    for (const [no, , kisa, ozet] of rolKurallari(ad)) {
      if (!metin.includes(`- K${no} ${kisa}: ${ozet}`)) s.push(`${ad}: kural satırı eksik/değişmiş: K${no}`)
    }
    // Durum dosyası "Yarım iş" satırı bloğu (HRT-31): kokpit compact hazırlığı bu biçime bağlı, blok düşerse biçim unutulur.
    if (!metin.includes(DURUM_SATIRI_KURALI)) s.push(`${ad}: kurallar dosyasında "Yarım iş" satırı bloğu eksik/değişmiş (HRT-31)`)
    if (!metin.includes(TARAYICI_KURALI)) s.push(`${ad}: kurallar dosyasında Tarayıcı bloğu eksik/değişmiş (HRT-61)`)
    if (!metin.includes(TESHIS_KURALI)) s.push(`${ad}: kurallar dosyasında Teşhis komutları bloğu eksik/değişmiş (HRT-69)`)
    if (!metin.includes(ARAC_TARAMA_KURALI)) s.push(`${ad}: kurallar dosyasında "Betik yazmadan önce tara" bloğu eksik/değişmiş (HRT-121)`)
    if (BLOG_BIRLESTIRME_ISTISNASI_ROLLERI.includes(ad) && !metin.includes(BLOG_BIRLESTIRME_ISTISNASI)) s.push(`${ad}: kurallar dosyasında "Rehber yazısı birleştirme istisnası" bloğu eksik/değişmiş (BLG-77)`)
    if (!BLOG_BIRLESTIRME_ISTISNASI_ROLLERI.includes(ad) && metin.includes('## Rehber yazısı birleştirme istisnası')) s.push(`${ad}: "Rehber yazısı birleştirme istisnası" yalnız BLOG kurallar dosyasına girir (BLG-77)`)
    if (!metin.includes(SUREN_IS_KORUMA_KURALI)) s.push(`${ad}: kurallar dosyasında "Süren iş koruması" bloğu eksik/değişmiş (HRT-73)`)
    if (SEO_EK_KURALI_ROLLERI.includes(ad) && !metin.includes(SEO_EK_KURALI)) s.push(`${ad}: kurallar dosyasında "VentHub SEO ek kuralları" bloğu eksik/değişmiş (HRT-75)`)
    if (!SEO_EK_KURALI_ROLLERI.includes(ad) && metin.includes('## VentHub SEO ek kuralları')) s.push(`${ad}: "VentHub SEO ek kuralları" yalnız GEO-SEO ve BLOG kurallar dosyasına girer (HRT-75)`)
    if (!metin.includes(DERS_TEKRAR_KURALI)) s.push(`${ad}: kurallar dosyasında "Aynı ders ikinci kez" bloğu eksik/değişmiş (HRT-70)`)
    if (!metin.includes(OZ_DEGERLENDIRME_KURALI)) s.push(`${ad}: kurallar dosyasında "Haftalık öz-değerlendirme" sabit altı soru bloğu eksik/değişmiş (HRT-114)`)
  }
  return s
}

/** Kaynak listedeki numaralı kurallar: [{ no, baslik }] (kalın başlık, sondaki iki nokta hariç). */
function kuralKaynagiOku(kok) {
  const metin = fs.readFileSync(path.join(kok, KURAL_KAYNAGI), 'utf8').replace(/\r\n/g, '\n')
  const kurallar = []
  for (const satir of metin.split('\n')) {
    const m = /^(\d+)\. \*\*(.+?):?\*\*/.exec(satir)
    if (m) kurallar.push({ no: Number(m[1]), baslik: m[2] })
  }
  return kurallar
}

/**
 * Kural dağıtımındaki sorunlar (boş = temiz): kaynakla sayı/numara/başlık uyuşmazlığı, bilinmeyen rol,
 * hiçbir kurallar dosyasında bulunmayan (DÜŞMÜŞ) kural. `kaynak` = kuralKaynagiOku çıktısı,
 * `kartlar` = uretKurallar() çıktısı (kural satırları artık `<ROL>-kurallar.md` dosyalarındadır, REC-521).
 * Ayırt edicilik testi bu fonksiyonu bilerek bozulmuş girdilerle çağırır.
 */
function kuralSorunlari(kaynak, kartlar, kurallar = KURALLAR) {
  const s = []
  if (kaynak.length !== kurallar.length) s.push(`kaynakta ${kaynak.length} kural, dağıtımda ${kurallar.length}`)
  const kaynakNo = new Map(kaynak.map((k) => [k.no, k.baslik]))
  for (const [no, baslik, , , roller] of kurallar) {
    if (!kaynakNo.has(no)) s.push(`K${no}: kaynakta yok`)
    else if (kaynakNo.get(no) !== baslik) s.push(`K${no}: başlık kaynaktan sapmış (${kaynakNo.get(no)})`)
    if (roller !== 'HEPSI') {
      if (!roller.length) s.push(`K${no}: hiçbir role atanmamış`)
      for (const r of roller) if (!ROLLER[r]) s.push(`K${no}: bilinmeyen rol ${r}`)
    }
  }
  for (const { no } of kaynak) if (!kurallar.some((k) => k[0] === no)) s.push(`K${no}: dağıtımda yok (kural düşmüş)`)
  const kartlarda = new Set()
  for (const metin of Object.values(kartlar)) for (const m of metin.matchAll(/^- K(\d+) /gm)) kartlarda.add(Number(m[1]))
  for (const { no } of kaynak) if (!kartlarda.has(no)) s.push(`K${no}: hiçbir kartta yok (kurallar dosyalarında)`)
  return s
}

const SAHIPLIK_BELGESI = 'cetvel-sahipligi.md'
const SAHIPLIK_VERISI = path.join('scripts', 'belge', 'cetvel-sahipligi.json')

/** Sahiplik haritasını okur: { 'docs/standards/x.md': { sahip, dogrulanacak, dayanak } } (dosya yoksa {}). */
function sahiplikOku(kok) {
  const p = path.join(kok, SAHIPLIK_VERISI)
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')).cetveller || {} : {}
}

/**
 * Sahiplik haritasındaki sorunlar (boş = temiz): bilinmeyen rol, docs/standards dışı yol, var olmayan dosya.
 * `varMi` test için değiştirilebilir (bozuk kopyayla ayırt edicilik).
 */
function sahiplikSorunlari(harita, varMi) {
  const s = []
  for (const [dosya, v] of Object.entries(harita)) {
    if (!ROLLER[v.sahip]) s.push(`${dosya}: bilinmeyen rol ${v.sahip}`)
    if (!dosya.startsWith('docs/standards/')) s.push(`${dosya}: docs/standards dışında`)
    else if (!varMi(dosya)) s.push(`${dosya}: dosya yok`)
  }
  return s
}

/** Üretilmiş sahiplik tablosu (docs/roller/cetvel-sahipligi.md). */
function sahiplikTablosu(harita) {
  const sirali = Object.entries(harita).sort((a, b) => a[1].sahip.localeCompare(b[1].sahip) || a[0].localeCompare(b[0]))
  const sayi = {}
  for (const [, v] of sirali) sayi[v.sahip] = (sayi[v.sahip] || 0) + 1
  return [
    '# Cetvel sahipliği (rol kartlarından türetilmiş)',
    '',
    '> Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`, veri: `scripts/belge/cetvel-sahipligi.json`); elle düzenleme. Sahibi cetvel başlığında yazılı olanlar burada değildir.',
    '> **Sahip (doğrulanacak)** = düşük güvenli atama: sahip pencere ilk dokunuşta teyit eder.',
    '',
    `Rol başına: ${Object.entries(sayi).map(([r, n]) => `${r} ${n}`).join(' · ')}`,
    '',
    '| Cetvel | Sahip | Durum | Dayanak |',
    '|---|---|---|---|',
    ...sirali.map(([d, v]) => `| ${d.replace('docs/standards/', '')} | ${v.sahip} | ${v.dogrulanacak ? 'Sahip (doğrulanacak)' : 'teyitli'} | ${v.dayanak} |`),
    '',
  ].join('\n')
}

const OZET_SINIRI = 300

/**
 * Kartın "Görev" bölümünden TEK satırlık özet (kanca için: SessionStart çıktısındaki "ROL KARTI:" satırı).
 * Yeni satır içermez; sınırı aşarsa "…" ile kırpılır. Metin diskteki karttan değil ÜRETİLEN karttan
 * okunur: kanca fail-open olduğu için dosya okuma hatası riski yok, ama bayat kart da özet vermez.
 */
function ozet(ad) {
  const r = ROLLER[String(ad).toUpperCase()]
  if (!r) return ''
  const satir = String(r.gorev).replace(/\s+/g, ' ').trim()
  return satir.length <= OZET_SINIRI ? satir : satir.slice(0, OZET_SINIRI - 1).trimEnd() + '…'
}

/**
 * DEPARTMAN HARİTASI (HRT-29, OPS-27 eki): OPS işi dağıtırken 16 departmanın görevini, dosya alanını ve AÇILIŞ YOLUNU tek
 * yerde görsün. Tam harita `docs/roller/DEPARTMAN-HARITASI.md` (üretilmiş, Görev ve Dosyalar bölümleri rol kartlarından
 * aynen); açılışa (session-board, rol OPS) `--harita-ozet` ile ≤ HARITA_OZET_SINIRI baytlık kısa özet girer.
 * BAYATLIK KAPSAMI (OPS denetimi, #1690 bulgu 3): TAM harita dosyası bayat kalamaz (üretilmiş metinle bayt bayt karşılaştırılır).
 * KISA satırlar (HARITA_KISA) elle yazılır ve karttan türemez; bağ iki yerden ölçülür: her rolün satırı olmalı ve satırdaki
 * dosya alanı parçalarının her biri rolün kart Dosyalar metninde geçmelidir (`haritaSorunlari`). Görev cümlesi özet olduğu için
 * metin olarak kartla eşlenmez; kart Görev'i değişince özet satırı elle gözden geçirilir.
 * Açılış yolu ELLE yazılmaz: `scripts/board/pencere-adlari.cjs` tablosundaki rol `departman-ac` ile terminalden açılabilir
 * (T), değilse yalnız masaüstü (ölçüm 2026-10-05: tabloda olmayan rolde departman-ac "rol taninmiyor" verir).
 */
const HARITA_DOSYASI = 'DEPARTMAN-HARITASI.md'
const HARITA_OZET_SINIRI = 2048
/** OPS kartına giren işaretçi (tam harita ayrı dosyada kalır: kart bayt payı korunur). */
const HARITA_ISARETCISI = [
  '## Departman haritası',
  'Tam harita: `docs/roller/DEPARTMAN-HARITASI.md` (üretilmiş; her departman için görev, dosya alanı ve açılış yolu). Kart açmadan önce işin hangi departmana düştüğüne oradan bak; pencere açılışında kısa özeti gelir.',
].join('\n')
const HARITA_KISA = {
  OPS: ['Orkestratör: sıra, öncelik, karar no; Recep\'e tek yüz', 'kod dosyası sahibi değil'],
  ARAC: ['Kanca, WrongStack, araç envanteri', 'hooks, scripts/board, tools'],
  ALTYAPI: ['CI, bağımlılık, güvenlik denetimi', 'package.json, .github/workflows'],
  HARITA: ['Belge ve hafıza düzeni, rol kartları', 'CLAUDE.md, docs/README, scripts/belge, docs/roller'],
  URUN: ['Vitrin: ürün, kategori, marka, arama sonucu, adresler','components/products, views/category, next.config'],
  ADMIN: ['Kiracı paneli (ERP)', 'apps/site/lib/alan, views/admin'],
  KATALOG: ['Ürün verisi hattı: PDF, CSV, fiyat','scripts/icerik-hatti, scripts/db/product-data'],
  'GEO-SEO': ['Arama ve yapay zekâ görünürlüğü ölçümü', 'scripts/seo, docs/audits/geo-*'],
  BLOG: ['Rehber yazıları', 'rehber-yazisi-standard, taslaklar'],
  MARKA: ['Marka kimliği: logo, palet, yazı tipi', 'Design-MARKA proje çıktıları'],
  MEVZUAT: ['Mevzuat ve standart kaydı (kanıtlı)', 'docs/mevzuat/**, mevzuat-kaydi-standard'],
  MUHASEBE: ['Muhasebe kuralı', 'docs/muhasebe/**'],
  SATIS: ['Teklif, sepet, ödeme', 'lib/odeme, *quote*'],
  TASARIM: ['Design ↔ site köprüsü: token, yazı tipi, bileşen', 'src/design-system, tailwind.config'],
  EDGE: ['Edge Function katmanı ve deploy', 'supabase/functions, scripts/edge'],
  I18N: ['TR/EN sözlükler ve i18n kapıları', 'src/i18n, i18n-*.test.ts'],
  YETENEK: ['Skill bağlama ve ölçme', 'docs/audits/skill-*, .claude/skills'],
  TAKIP: ['Güncelleme takibi, günlük rapor', 'docs/audits/takip-*'],
  '3D': ['3D ürün modelleri, R3F bileşenleri', 'products/3d, 3d-webgl-standard'],
}

/** Rol `departman-ac` ile terminalden açılabilir mi: pencere adı tablosunda (şerit adıyla) var mı. */
function terminaldenAcilir(ad, tablo = require(path.join(__dirname, '..', 'board', 'pencere-adlari.cjs')).TABLO) {
  return tablo.some((satir) => satir[0] === ad)
}

/** Kısa özet: bir departman = bir satır; açılış harfi M (masaüstü) ya da M/T (T = ekip modu için terminal). */
function haritaOzet(roller = ROLLER, kisa = HARITA_KISA, tablo, planli = PLANLI) {
  const satirlar = Object.keys(roller).map((ad) => {
    const [gorev, alan] = kisa[ad] || ['(kısa satır yok)', '']
    return `${ad} · ${gorev} · ${alan} · ${terminaldenAcilir(ad, tablo) ? 'M/T' : 'M'}`
  })
  // Planlı, kapalı departman: açılış harfi yok ("açılış yok"); iş yazılmaması için görünür kalır.
  const planliSatirlar = Object.entries(planli).map(([ad, p]) => `${ad} · PLANLI, KAPALI (${p.gorev.split(' (')[0]}) · ${p.alan} · açılış yok`)
  return [
    'DEPARTMAN HARİTASI (ad · görev · alan · açılış; tam: docs/roller/DEPARTMAN-HARITASI.md)',
    'Açılış: M = masaüstü; T = ekip modu için terminal (scripts\\board\\departman-ac.cmd <AD>). T yoksa terminalden AÇILAMAZ.',
    ...satirlar,
    ...planliSatirlar,
    '',
  ].join('\n')
}

/** Tam harita dosyası: Görev ve Dosyalar bölümleri rol tablosundan aynen; açılış sütunu tablodan türetilir. */
function haritaDosyasi(roller = ROLLER, tablo, planli = PLANLI) {
  const satirlar = Object.entries(roller).map(([ad, r]) => {
    const acilis = terminaldenAcilir(ad, tablo)
      ? 'masaüstü, ya da ekip modu gerekiyorsa terminal: `scripts\\board\\departman-ac.cmd ' + ad + '`'
      : 'yalnız masaüstü (terminal: YOK, pencere adı tablosunda yok)'
    return `| ${ad} | ${hucre(r.gorev)} | ${hucre(r.dosyalar)} | ${acilis} |`
  })
  for (const [ad, p] of Object.entries(planli)) {
    satirlar.push(`| ${ad} (${p.durum.split(':')[0]}) | ${hucre(p.gorev)} | ${hucre(p.alan)} | açılış yok: ${hucre(p.durum.split(': ').slice(1).join(': '))} |`)
  }
  return [
    '# DEPARTMAN HARİTASI',
    '',
    '> Üretilmiştir (`scripts/belge/rol-karti-uret.cjs`); elle düzenleme. Kaynak: rol kartlarının Görev ve Dosyalar bölümleri ve `scripts/board/pencere-adlari.cjs` tablosu. HRT-29, OPS 2026-10-04.',
    '',
    'Açılış yolu kuralı: ekip modu gerekiyorsa departman terminalden `departman-ac` ile açılır, gerekmiyorsa masaüstünden; iki yolda içerik aynıdır (tek kaynak rol kartları). Terminalde açılmış pencereye `/desktop` yazılırsa ekip modu kaybolur.',
    '',
    '| Departman | Görev | Dosya alanı | Açılış yolu |',
    '|---|---|---|---|',
    ...satirlar,
    '',
  ].join('\n')
}

/** Karşılaştırma biçimi: küçük harf, glob yıldızı ve ters tırnak atılır, boşluklar tekleşir. */
function haritaNorm(metin) {
  return String(metin).toLowerCase().replace(/[*`]/g, '').replace(/\s+/g, ' ').trim()
}

/** Harita sorunları (boş = temiz): her rolün kısa satırı var, dosya alanı kart Dosyalar metninde geçiyor, özet bütçede. */
function haritaSorunlari(roller = ROLLER, kisa = HARITA_KISA, tablo, planli = PLANLI) {
  const s = []
  // Planlı departman: görev, alan ve durum dolu olmalı; rol kartı olursa (ROLLER) ya da açılabilirse artık planlı değildir.
  for (const [ad, p] of Object.entries(planli)) {
    if (!p.gorev || !p.alan || !p.durum) s.push(`harita: planlı ${ad} için görev/alan/durum eksik`)
    if (!/^planlı, kapalı/.test(p.durum || '')) s.push(`harita: planlı ${ad} durumu "planlı, kapalı" ile başlamalı`)
    if (roller[ad] || Object.keys(roller).some((r) => r.toLocaleUpperCase('tr') === ad.toLocaleUpperCase('tr'))) s.push(`harita: ${ad} hem planlı hem rol kartı var (planlıdan çıkarılmalı)`)
    if (terminaldenAcilir(ad, tablo)) s.push(`harita: planlı ${ad} pencere adı tablosunda (açılabilir, kapalı değil)`)
  }
  for (const ad of Object.keys(roller)) {
    const k = kisa[ad]
    if (!k || !k[0] || !k[1]) {
      s.push(`harita: ${ad} için kısa görev/alan satırı yok`)
      continue
    }
    const kart = haritaNorm(roller[ad].dosyalar)
    for (const parca of k[1].split(',').map(haritaNorm).filter(Boolean)) {
      if (!kart.includes(parca)) s.push(`harita: ${ad} kısa dosya alanı "${parca}" kart Dosyalar metninde yok (kart değişti, kısa satır bayat)`)
    }
  }
  for (const ad of Object.keys(kisa)) if (!roller[ad]) s.push(`harita: ${ad} rol tablosunda yok`)
  const ozetMetin = haritaOzet(roller, kisa, tablo, planli)
  const bayt = Buffer.byteLength(ozetMetin, 'utf8')
  if (bayt > HARITA_OZET_SINIRI) s.push(`harita: kısa özet ${bayt} bayt > ${HARITA_OZET_SINIRI}`)
  return s
}

/** .github/workflows altındaki iş akışı dosyalarının metinleri (bağlı: hayir kaydının bayatlığını ölçmek için). */
function isAkisiMetinleri(kok) {
  const dizin = path.join(kok, '.github', 'workflows')
  if (!fs.existsSync(dizin)) return []
  return fs
    .readdirSync(dizin)
    .filter((f) => /\.ya?ml$/.test(f))
    .map((f) => fs.readFileSync(path.join(dizin, f), 'utf8'))
}

function main() {
  const oi = process.argv.indexOf('--ozet')
  if (oi !== -1) {
    // Bilinmeyen/eksik rol: boş çıktı + çıkış 0 (kanca çağıranı bozmaz).
    process.stdout.write(ozet(process.argv[oi + 1] || ''))
    process.exit(0)
  }
  if (process.argv.includes('--harita-ozet')) {
    // Kanca (session-board, rol OPS) için kısa harita özeti; hata olursa kanca fail-open olduğundan çıkış yine 0'dır.
    process.stdout.write(haritaOzet())
    process.exit(0)
  }
  const kok = path.resolve(__dirname, '..', '..')
  const dizin = path.join(kok, 'docs', 'roller')
  const kartlar = uret()
  const yaz = process.argv.includes('--yaz')
  let fark = 0
  if (yaz) fs.mkdirSync(dizin, { recursive: true })
  for (const [ad, metin] of Object.entries(kartlar)) {
    const yol = path.join(dizin, dosyaAdi(ad))
    if (yaz) {
      fs.writeFileSync(yol, metin, 'utf8')
    } else if (!fs.existsSync(yol) || fs.readFileSync(yol, 'utf8') !== metin) {
      fark++
      console.error(`FARK: docs/roller/${dosyaAdi(ad)}`)
    }
  }
  const kurallarDosyalari = uretKurallar()
  for (const [ad, metin] of Object.entries(kurallarDosyalari)) {
    const yol = path.join(dizin, kuralDosyaAdi(ad))
    if (yaz) {
      fs.writeFileSync(yol, metin, 'utf8')
    } else if (!fs.existsSync(yol) || fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n') !== metin) {
      fark++
      console.error(`FARK: docs/roller/${kuralDosyaAdi(ad)}`)
    }
  }
  const gorevDosyalari = uretGorevler()
  for (const [ad, metin] of Object.entries(gorevDosyalari)) {
    const yol = path.join(dizin, gorevDosyaAdi(ad))
    if (yaz) {
      fs.writeFileSync(yol, metin, 'utf8')
    } else if (!fs.existsSync(yol) || fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n') !== metin) {
      fark++
      console.error(`FARK: docs/roller/${gorevDosyaAdi(ad)}`)
    }
  }
  const recepMesajMetin = recepMesajDosyasi()
  const recepMesajYol = path.join(dizin, RECEP_MESAJ_DOSYASI)
  if (yaz) {
    fs.writeFileSync(recepMesajYol, recepMesajMetin, 'utf8')
  } else if (!fs.existsSync(recepMesajYol) || fs.readFileSync(recepMesajYol, 'utf8').replace(/\r\n/g, '\n') !== recepMesajMetin) {
    fark++
    console.error(`FARK: docs/roller/${RECEP_MESAJ_DOSYASI}`)
  }
  const yolKurallari = uretYolKurallari(isKurallariOku(kok))
  const kuralDizini = path.join(kok, YOL_KURALI_DIZINI)
  if (yaz) fs.mkdirSync(kuralDizini, { recursive: true })
  for (const [dosya, metin] of Object.entries(yolKurallari)) {
    const yol = path.join(kuralDizini, dosya)
    if (yaz) {
      fs.writeFileSync(yol, metin, 'utf8')
    } else if (!fs.existsSync(yol) || fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n') !== metin) {
      fark++
      console.error(`FARK: ${YOL_KURALI_DIZINI}/${dosya}`)
    }
  }
  const haritaMetin = haritaDosyasi()
  const haritaYol = path.join(dizin, HARITA_DOSYASI)
  if (yaz) {
    fs.writeFileSync(haritaYol, haritaMetin, 'utf8')
  } else if (!fs.existsSync(haritaYol) || fs.readFileSync(haritaYol, 'utf8').replace(/\r\n/g, '\n') !== haritaMetin) {
    fark++
    console.error(`FARK: docs/roller/${HARITA_DOSYASI}`)
  }
  const harita = sahiplikOku(kok)
  const tablo = sahiplikTablosu(harita)
  const tabloYol = path.join(dizin, SAHIPLIK_BELGESI)
  if (yaz) {
    fs.writeFileSync(tabloYol, tablo, 'utf8')
  } else if (!fs.existsSync(tabloYol) || fs.readFileSync(tabloYol, 'utf8').replace(/\r\n/g, '\n') !== tablo) {
    fark++
    console.error(`FARK: docs/roller/${SAHIPLIK_BELGESI}`)
  }
  const s = [
    ...sorunlar(kartlar),
    ...haritaSorunlari(),
    ...sahiplikSorunlari(harita, (d) => fs.existsSync(path.join(kok, d))),
    ...kuralDosyaSorunlari(kurallarDosyalari),
    ...kuralSorunlari(kuralKaynagiOku(kok), kurallarDosyalari),
    ...gorevSorunlari(
      GOREVLER,
      Object.keys(ROLLER),
      (d) => fs.existsSync(path.join(kok, d)),
      (d) => fs.readFileSync(path.join(kok, d), 'utf8'),
      isAkisiMetinleri(kok),
      (d) => {
        const k = path.resolve(kok, '..', d)
        return fs.existsSync(k) ? fs.readFileSync(k, 'utf8') : null
      },
    ),
    ...isKurallariSorunlari(isKurallariOku(kok), Object.keys(ROLLER)),
    ...yolKuraliSorunlari(
      yolKurallari,
      fs.existsSync(kuralDizini) ? fs.readdirSync(kuralDizini).filter((d) => d.endsWith('.md')) : [],
    ),
    ...altiAlanSorunlari(kartlar, GOREVLER, Object.keys(ROLLER), (d) => fs.existsSync(path.join(kok, d))),
  ]
  for (const x of s) console.error(`SORUN: ${x}`)
  if (yaz) {
    console.log(`${Object.keys(kartlar).length} kart + ${Object.keys(kurallarDosyalari).length} kurallar dosyası + ${Object.keys(gorevDosyalari).length} görev dosyası + sahiplik tablosu yazıldı`)
    console.log(`düzenli görev verisi eksik rol: ${gorevEksikRoller().length}/${Object.keys(ROLLER).length}`)
  }
  process.exit(fark || s.length ? 1 : 0)
}

module.exports = {
  GOREV_DEGIL_BASLIK,
  ROLLER,
  DURUM_SATIRI_KURALI,
  TARAYICI_KURALI,
  TESHIS_KURALI,
  ARAC_TARAMA_KURALI,
  DERS_TEKRAR_KURALI,
  OZ_DEGERLENDIRME_KURALI,
  SUREN_IS_KORUMA_KURALI,
  SEO_EK_KURALI,
  SEO_EK_KURALI_ROLLERI,
  CALISMA,
  haritaOzet,
  haritaDosyasi,
  haritaSorunlari,
  terminaldenAcilir,
  HARITA_DOSYASI,
  HARITA_KISA,
  PLANLI,
  HARITA_OZET_SINIRI,
  HARITA_ISARETCISI,
  uret,
  uretGorevler,
  gorevDosyaAdi,
  gorevDosyasi,
  gorevSorunlari,
  gorevEksikRoller,
  altiAlanSorunlari,
  nasilGecerliMi,
  TASLAK_ROLLERI,
  KART_AMAC_TAVANI,
  defterBolumu,
  defterDusenRoller,
  kart,
  amacKarttaMi,
  gorevVerisiOku,
  isAkisiMetinleri,
  amacBolumu,
  gorevBolumu,
  GOREVLER,
  GOREV_VERISI,
  GOREV_CETVELI,
  AMAC_SINIRI,
  uretKurallar,
  RECEP_MESAJ_DOSYASI,
  RECEP_MESAJ_ISARETI,
  RECEP_MESAJ_KURALLARI,
  recepMesajDosyasi,
  kuralDosyaAdi,
  kuralDosyasi,
  kuralDosyaSorunlari,
  sorunlar,
  ozet,
  sahiplikOku,
  sahiplikSorunlari,
  sahiplikTablosu,
  kuralKaynagiOku,
  kuralSorunlari,
  rolKurallari,
  KURALLAR,
  SAHIPLIK_BELGESI,
  ROLLER,
  KART_BAYT_SINIRI,
  OZET_SINIRI,
  dosyaAdi,
  ILETISIM,
  ILETISIM_ISTISNA,
  YONETIM,
  YONETIM_ISTISNA,
  IS_KURALLARI,
  IS_KURALLARI_VERISI,
  IS_KURALI_SINIRI,
  isKurallariOku,
  isKurallariBolumu,
  isKurallariSorunlari,
  YOL_KURALI_BAYT_SINIRI,
  YOL_KURALI_ELLE,
  yolKurali,
  yolKuraliAdi,
  uretYolKurallari,
  yolKuraliSorunlari,
}

if (require.main === module) main()
