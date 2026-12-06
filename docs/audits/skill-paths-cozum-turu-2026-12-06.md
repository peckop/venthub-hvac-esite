# Yola bağlı skill çözüm turu: on aday tek tek — 2026-12-06

Kart: YTN-68 (YETENEK panosu), OPS emri: "bulunamama sebebi verilen yolsa çözülsün". Önceki ölçüm: `skill-paths-olcumu-2026-12-06.md` (aynı gün; açılış listesi 27 008 bayt, yola bağlanabilir 10 skill 2 807 bayt, beş koşulu davranış deneyi). Yazan: YETENEK.

## KAYNAK / CETVEL

- Belge: code.claude.com/docs/en/skills (frontmatter tablosu ve "Skill paths don't match"). `paths` virgüllü tek dize ya da YAML liste kabul eder, desen birincil çalışma dizinine görelidir. Yollu skill'i adla çağrılabilir tutan alan ya da ayar **belgede yok**.
- Oturum dökümleri: `~/.claude/projects/*venthub*` altında 5 363 döküm (ana oturum + alt ajan), her Skill çağrısından önce aynı dökümde Read/Edit/Write edilen dosyalar.
- Ön yükleme: `.claude/agents/*.md` `skills:` listeleri.
- Deney ortamı: Claude Code 2.1.323, Haiku 4.5, `claude -p`; ölçüm döküm ekinden (`skill_listing`), modelin beyanından değil.

## 1. Davranış deneyi, ek koşular

İlk beş koşuya (rapor 1) üç koşu eklendi:

| Koşu | Durum | Sonuç |
|---|---|---|
| 6 | YAML listede iki desen (`alt/**`, `veri/*.sql`), ikinci desene uyan dosya okundu | Skill listeye girdi: **birden çok desen çalışıyor** |
| 7 | Alt ajan tanımında `skills: [yollu-deneme]` (yollu skill) | Alt ajan gövdeyi **almadı** ("YOK"; dökümde skill adı hiç geçmiyor) |
| 8 | Aynı alt ajan, `skills: [yolsuz-deneme]` (kontrol) | Gövde geldi (işaret satırı aynen yazıldı) |

**Sonuç:** `paths` alt ajan ön yüklemesini de kapatıyor. Ön yüklenen bir skill yola bağlanırsa o ajan skill'i hiç görmez.

Adla çağrı (madde 4 sorusu): belgede alan yok; deneyde hem Skill aracıyla adla çağrı (koşu 4) hem kullanıcının eğik çizgisi (koşu 5) eşleşme olmadan başarısız. Çözüm sunan bir ayar bulunamadı.

## 2. On aday tek tek

| Skill | Liste baytı | Ön yükleyen ajan | Gerçek Skill çağrısı | Çağrıdan önce desene uyan dosya okunmuş | Sınıf | Neden |
|---|---|---|---|---|---|---|
| i18n-conventions | 528 | 4 | 1 | 0 / 1 | Bağlanamaz | Ön yükleme düşer (koşu 7); tek gerçek çağrı hiç dosya okumamış alt ajanda |
| venthub-architecture | 425 | 5 | 0 | — | Bağlanamaz | Ön yükleme düşer |
| database-migrations | 317 | 0 | 0 | — | Bağlanamaz | Senaryo testi: 3/3 kayıp (aşağıda) |
| payments-webhooks | 275 | 0 | 0 | — | Bağlanamaz | Senaryo testi: 3/3 kayıp |
| supabase | 259 | 0 | 0 | — | Bağlanamaz | Senaryo testi: 3/3 kayıp |
| threejs-webgl-performance | 240 | 1 | 0 | — | Bağlanamaz | Ön yükleme düşer |
| create-migration | 238 | 3 | 14 | 11 / 14 | Bağlanamaz | Ön yükleme düşer; 14 gerçek çağrının 3'ünde önce yalnız plan ve durum dosyası okunmuştu (`supabase/**` ve `src/types/database.types.ts` desenleriyle de), 2'si hiç dosya okumamış alt ajan |
| supabase-security | 229 | 6 | 0 | — | Bağlanamaz | Ön yükleme düşer |
| react-modern | 149 | 1 | 1 | 0 / 1 | Bağlanamaz | Ön yükleme düşer; tek gerçek çağrı dosya okumamış alt ajanda ("useEffect") |
| typescript-strict | 147 | 0 | 1 | 0 / 1 | Bağlanamaz | Tek gerçek çağrı dosya okumamış alt ajanda ("tip hatası"); `src/**, scripts/**` desenleri onu kapsamaz |

Sınıf sayımı: **güvenli 0, geniş desenle güvenli 0, bağlanamaz 10.**

Desen genişletmenin neden yetmediği: kayıp, desenin darlığından değil sıradan geliyor. İstek bir cümleyle geliyor ("migration yaz", "tip hatası"), skill o anda gerekli, ama henüz hiçbir dosya okunmamış. Alt ajan da boş başlıyor. Desen ne kadar geniş olursa olsun, okunmamış dosya eşleşme üretmez.

## 3. Senaryo testi: ön yüklemesiz üç aday

Ön yüklemesi olmayan üç aday için gerçekçi üçer istek, iki kolda (geçici depoda `src/lib/services`, `supabase/migrations`, `supabase/functions` ve `src/types/database.types.ts` dosyaları vardı):

- Kol A: skill'in gerçek açıklaması, `paths` yok.
- Kol B: aynı açıklama + geniş desen (database-migrations: `supabase/**`, `src/types/database.types.ts`; payments-webhooks: `supabase/functions/**`, `src/lib/**`, `src/app/api/**`; supabase: `supabase/**`, `src/lib/**`).

| Ölçüt | Kol A (yolsuz) | Kol B (yollu) |
|---|---|---|
| Skill açılış listesinde (9 koşu) | 9 / 9 | 0 / 9 |
| Koşu içinde sonradan listeye girdi | — | 0 / 9 |
| Model bir dosyayı Read ile okudu | — | 0 / 9 (Glob/Grep var, Read yok) |
| Model skill'i çağırdı | 0 / 9 | 0 / 9 |

Örnek istekler: "orders.status kolonunu enum yapmak istiyorum, şema değişikliğini adım adım nasıl yaparız", "aynı ödeme webhook'u iki kez gelirse sipariş iki kez onaylanıyor", "Supabase'den sipariş listesini çeken yeni servis fonksiyonu yaz". Hiçbirinde model eşleşen bir dosyayı Read ile açmadı; yollu kolda skill koşunun hiçbir anında görünmedi.

**Sınır (açıkça):** Haiku yolsuz kolda da skill'i çağırmadı; yani "çağrı sayısı" iki kolu ayırmadı. Ayıran ölçüt görünürlük: yolsuz kolda skill her an seçilebilir durdu, yollu kolda hiç seçilemedi. Emrin ölçütü ("bir senaryoda bile kaybolan bağlanmaz") görünürlük üzerinden 9/9 kayıpla karşılanmadı.

## 4. Sonuç

| | Değer |
|---|---|
| Güvenle bağlanan skill | 0 |
| Uygulanan kazanç | 0 bayt |
| Bağlanmayan | 10 (6'sı ön yükleme düştüğü için, 4'ü dosya okunmadan gerektiği için) |
| Skill değişikliği | Yok |

Kazanç küçük kalsa da güvenli olan uygulanacaktı; güvenli aday çıkmadı. Bu turdan iki yeni ölçülmüş olgu kaldı: `paths` alt ajan ön yüklemesini kapatıyor ve birden çok desen YAML listeyle çalışıyor.

Yeniden açılma koşulu: Claude Code yollu skill'i adla, eğik çizgiyle ya da alt ajan ön yüklemesiyle erişilebilir hâle getirirse (sürüm notu), bu tablo tekrar koşulur. Deney betikleri depo dışında (oturum geçici dizini); yöntem rapor 1'de ve yukarıda yazılı.
