# docs/plans — Durum İndeksi

> **Amaç:** Bu klasördeki ~40 plan/brief'in hangisi CANLI, hangisi BİTMİŞ tarihsel evrak — tek bakışta.
> Kaynak: `docs/DURUM-TAKIP.md` panosu (anlatı SSOT). Yeni plan eklerken buraya satır ekle.
> NLM **kod hafızası** ikizine (235043eb) yalnız **CANLI/REFERANS** satırındakiler gider (`.cc_docs.yaml standalone_files`);
> **proje takip defterine** (a5f382a4) ise bu klasörün tamamı `docs/proje-takip/manifest.json` demet 03 ile gider
> (kural 2026-09-06 kapsam denetimiyle netleşti: iki defter, iki kapsam; bitmiş brief'ler orada "tarihçe" olarak durur, karar SSOT'u Linear).

## 🟢 CANLI (aktif iş / güncel SSOT)

| Dosya | Ne | Durum |
|---|---|---|
| `kademe2-clean-rebuild-2026-08-11.md` | Temiz yeniden kuruluş: şema-önce (PS W1-3) + tasfiye + CSV yükleme + kod dalgası | **F0-F5A BİTTİ** (374 ürün prod'da); kalan = F5-B |
| `f5b-family-architecture-plan.md` | Aile-tabanlı vitrin mimarisi (D0-D4 dalga programı, Opus mimar) | **AKTİF — sıradaki iş** |
| `catalog-commerce-pipeline-master-2026-06-20.md` | Katalog→ticaret hattının uçtan-uca panosu | **AKTİF SSOT** — D1-D5 çözüldü, Kademe-2 → clean-rebuild planında |
| `product-schema-master-implementation-plan.md` | Ürün şeması 6-dalga onarım yol haritası (PS-001…046) | **AKTİF** — dalga sırası: Split-Model → fiyat motoru |
| `slug-localization-2026-08-10.md` | Dile-göre-slug mimarisi + eşleme tablosu | **UYGULANDI** (PR #455-457) — kalıcı referans |
| `avensair-teslim-yol-haritasi-2026-06-15.md` | Ticari teslim sırası (P0 vitrin → P1 bayi → P2 CRM) | **AKTİF** yol haritası |
| `seo-transition-blueprint.md` | Eski siteden sıralama-koruyan geçiş planı | **BEKLİYOR** (canlıya geçişte devreye girer) |
| `faz2-admin-backlog.md` | Admin Faz-2 açık işleri | **AÇIK** backlog |
| `i18n-jsx-literals-cleanup-2026-06-14.md` | i18n literal temizliği makinesi (Workflow+merge3+keycheck) | **KISMEN** — admin bitti; rota süpürmesi + bayi kaldı |
| `odeme-bildirimi-yeniden-deneme-2026-11.md` | Ödeme onayı bildirimi yeniden deneme tasarımı (karne 2026-11 P7; önerilen: durum tabanlı süpürücü) | **TASLAK** — yalnız tasarım; uygulama dilimleri ayrı kart (OPS-225) |

| `departman-defter-duzeni-2026-11-09.md` | Departman yaşayan defter düzeni: ayrım, beş parça, manifest, dört bağlama noktası, pilot ve aday listesi (OPS-258) | **TASLAK** — yalnız tasarım; uygulama kartları onaydan sonra (HRT-124) |

## 📘 REFERANS (strateji/sözleşme — iş değil)

| Dosya | Ne |
|---|---|
| `venthub_saas_master_roadmap.md` | 4-fazlı SaaS ana yol haritası |
| `saas-funding-and-packaging-2026-06.md` | SaaS paketleme + fonlama hazırlığı |
| `faz0-kit-contract-2026-06-13.md` | DataTableKit arayüz sözleşmesi (kit yaşadıkça geçerli) |

## ✅ BİTTİ (tarihsel evrak — iş master'da; aşağıdaki dosyalar 24 Aralık 2026'da `docs/archive/` altına taşındı, HRT-165; `tasarim-kod-plani-v2-2026-09-25.md` ve `-v2.1-` de oraya gitti, yerine `tasarim-kod-plani-v2.2-2026-10-05.md` geçer)

| Dosya | Kapanış |
|---|---|
| `j1…j16-*-brief.md` (16 dosya) | Admin DataTableKit göçü + cila dalgaları — TÜMÜ merged (#387, #398-404, #408-421; pano: Controller #1 şeridi) |
| `admin-page-rewrites-brief.md` · `admin-cila-fan-out-2026-06-19.md` | §8 rewrite + cila dalgaları — merged |
| `admin-shell-e1-command-palette-brief.md` · `admin-shell-e2-notification-inbox-brief.md` | E1 #408 · E2 `49c9ca84` — merged |
| `admin-enterprise-roadmap-2026-06-13.md` | Yerini 06-17/06-18 cetvel skorlarına bıraktı (`docs/audits/`) |
| `3d-migration-waves-2026-06-17.md` · `3d-wave3-models-brief.md` | 3D conformance dalgaları bitti (görsel faz ayrı, pano: Controller #2) |
| `faz1-migration-playbook-2026-06-13.md` · `faz1-remaining-divided-2026-06-13.md` | Faz-1 kit göçü 9/9 bitti |
| `product-schema-standard-brief.md` | Ürünü (`docs/standards/product-schema-standard.md`) yazıldı |
| `venthub_hvac_unified_refactor_plan.md` · `venthub_saas_faz1_prompt.md` | Erken dönem planları — sonraki plan/cetvellerce kapsandı |
| `i18n-jsx-literals-cleanup` altındaki `j2` bağlantılı işler | (üstteki KISMEN satırına bakın) |

## ⚠️ ÖZEL DURUM

| Dosya | Not |
|---|---|
| `hvac_relations_migration_plan.md` | **Git'te YOK** (untracked, NLM danışman çıktısı yapıştırması). İçeriği `product-schema-master-implementation-plan.md` çapraz-doğrulamayla kapsadı → ya sil ya `docs/archive/`e commit'le. |
| `014-kategori-ssr-plan.md` vb. | Eski planların bir kısmı zaten `docs/archive/`te — yeni arşivlikler de oraya taşınabilir (link kırma riski nedeniyle taşıma ayrı/bilinçli iş). |
