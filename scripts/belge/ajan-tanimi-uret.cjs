#!/usr/bin/env node
'use strict'

/**
 * ÇALIŞAN TANIMI ÜRETİCİ (REC-530 hattı, kart üreticisinin İKİNCİ ÇIKTISI; OPS emri 2026-09-30).
 *
 * NİÇİN VAR: müdür (departman penceresi) alt ajanı her seferinde elle yazdığı görev metniyle açıyordu;
 * hangi çalışan türünün hangi skill'le geldiği hiçbir yerde sabit değildi. YETENEK departmanı 15 departman ×
 * 4 çalışan türü için ön yükleme setlerini ölçtü (`docs/audits/skill-departman-setleri-2026-09-30.json`);
 * bu betik o tablodaki her `uret: true` satırı için `.claude/agents/<departman>-<tur>.md` çalışan tanımını üretir.
 *
 * ÜRETİM KURALLARI (kaynak: YETENEK belgesi §9, OPS ve YETENEK onayı 2026-10-01):
 *   - `skills:` alanına YALNIZ `onYukle[].ad` girer; `adiylaCagir` ve `bekleyen` GİRMEZ.
 *   - Gövde: kısa rol cümlesi + (varsa) tek satır "adıyla çağır" listesi. Ölçüm (HARİTA, 2026-10-01, Haiku, n=3,
 *     tek küçük görev): gövdedeki skill talimatı 3/3 uygulandı; boş gövde araç kullanımını ve rapor biçimini
 *     bozmadı ama skill çağrısı da üretmedi. Gövde, ÇALIŞAN tanımında ajanın sistem istemidir; PENCERE tanımı gövdesi
 *     boş kalır (bu betik pencere tanımı üretmez).
 *   - `model` AÇIKÇA yazılır (execution-method-standard §5.1 ve §10.3 "Model açıkça yazılır"): kullanıcı ayarındaki CLAUDE_CODE_SUBAGENT_MODEL=sonnet
 *     modelsiz tanımı sessizce Sonnet'e düşürür; burada aynı değer görünür kılınır, değiştirmek tek sabittir.
 *   - Araştırmacı, çürütücü, doğrulayıcı yazmaz: `disallowedTools: Edit, Write, NotebookEdit` (ölçüldü 2026-10-01:
 *     alan çalışıyor, çalışanın araç listesinde Write yok). Bash yolu açık kalır; bu bir kalite ağıdır, kilit değil.
 *     Uygulayıcıda kısıt yok (verilen dosyaları yazar).
 *
 * KULLANIM:
 *   node scripts/belge/ajan-tanimi-uret.cjs         → diskteki tanımlar üretimle aynı mı (fark varsa çıkış 1)
 *   node scripts/belge/ajan-tanimi-uret.cjs --yaz   → .claude/agents/<departman>-<tur>.md dosyalarını yazar
 *
 * ELLE DÜZENLEME YOK: üretilen dosyalar bu betiğin çıktısıdır; değişiklik setler JSON'unda ya da bu betikte yapılır.
 */

const fs = require('node:fs')
const path = require('node:path')

const SETLER_YOLU = path.join('docs', 'audits', 'skill-departman-setleri-2026-09-30.json')
const AJAN_DIZINI = path.join('.claude', 'agents')

/**
 * Çalışan türü → model. Execution-method §10.3: model açık yazılır; kullanıcı ayarı modelsizi Sonnet'e düşürür.
 * KARAR 314 (Recep, 2026-10-08; ALT-45): ARAŞTIRMACI Haiku 5.5 (salt-okuma, yargı vermez; sonucunu doğrulayıcı ve müdür doğrular);
 * uygulayıcı, çürütücü ve doğrulayıcı Sonnet KALIR. TAM model kimliği yazılır, `haiku` takma adı DEĞİL: takma ad kayar
 * (2026-09-30 ölçümünde `haiku` → claude-haiku-4-5-20251001, 2026-10-08'de → claude-haiku-5-5); kimlik kayıtlı kalır.
 * Rol→model tablosu ve gerekçe: execution-method-standard.md §10.3 "Rol → model tablosu"; tabloyu bu sabitle karşılaştıran kapı:
 * INV-AJAN-TANIM-1 (src/__tests__/conformance/ajan-tanimlari.test.ts). Yeni departman bu üreticiden geçer, kendiliğinden uyar.
 */
const TUR_MODEL = { arastirmaci: 'claude-haiku-5-5', uygulayici: 'sonnet', curutucu: 'sonnet', dogrulayici: 'sonnet' }

/**
 * DEPARTMAN-TÜR MODEL İSTİSNASI (HRT-145, OPS kararı 2026-12-04): muhasebe hükmü hata affetmediği için MUHASEBE araştırmacısı
 * Haiku yerine Sonnet. Anahtar = `DEPT/tur`; yeni istisna OPS kararı ister, kapıdaki elle yazılı listeye ve cetvel §10.3'e de girer.
 */
const ISTISNA_MODEL = { 'MUHASEBE/arastirmaci': 'sonnet' }

/** Çalışan türü → Türkçe ad ve görev cümlesi (execution-method §10.3 tablosundan). */
const TURLER = {
  arastirmaci: { ad: 'araştırmacı', gorev: 'Salt-okuma çalışırsın: kaynağı bulur, ölçer, taslak çıkarırsın; sonucu RAPORUNDA açana döndürürsün (dosya yazmazsın, Bash ile de yazma).' },
  uygulayici: { ad: 'uygulayıcı', gorev: 'Müdürün verdiği dar ve adlı dosya kümesini yazar, ilgili kapıları koşar ve sonucu açana dönersin.' },
  curutucu: { ad: 'çürütücü', gorev: 'Planı ya da bulguyu çürütmeye çalışırsın; kanıtsız bulgu yazmaz, emin olmadığını işaretlersin. Raporu yanıt olarak dönersin; dosya yazmazsın (bir skill "rapor dosyası yaz" dese bile içeriği yanıtında döndür, Bash ile de yazma).' },
  dogrulayici: { ad: 'doğrulayıcı', gorev: 'İşi yapmamış bağımsız okuyucusun: atıfları ve sayıları yeniden ölçer, her iddiayı DOĞRULANDI / ÇELİŞİYOR / DESTEKSİZ / ÖLÇÜLEMEDİ diye işaretlersin. Dosya yazmazsın.' },
}

/** Ön yüklenemeyen çakışan skill adları (YETENEK belgesi: hangisini çözdüğü ölçülmedi). */
const AD_CAKISMASI = new Set(['supabase', 'scrape'])

/** Yazmayan türler. */
const YAZMAYAN = new Set(['arastirmaci', 'curutucu', 'dogrulayici'])
/**
 * TALİMAT DOSYASI YÜKLEMEME (HRT-152, OPS-603): `omitClaudeMd: true` alt ajanı kullanıcı, proje ve yerel CLAUDE.md olmadan başlatır;
 * yönetilen politika dosyaları ve çalıştığı alt dizinin CLAUDE.md'si ile eşleşen yol kapsamlı kurallar yine yüklenir; ana oturum
 * ajanında yok sayılır (code.claude.com/docs/en/sub-agents, 6 Aralık okundu; Claude Code v2.1.271+). Görev metninin yettiği ARAÇ
 * ölçümüyle doğrulanınca liste diğer okuma ajanlarına açılır. Yalnız YAZMAYAN türlere konur; uygulayıcı kapsam dışı: pilotDenetle()
 * modül yüklenirken listeyi denetler (satır üretilmese bile). Talimat dosyası düşünce yalnız orada duran çalışan kuralları
 * CLAUDE_MD_SIGORTA ile gövdeye girer (filo-ortak.md çalışan satırı, açık PR dalına push yok, ağır komut yok; HRT-152 denetçi U2).
 */
const CLAUDE_MD_YUKLEME_PILOT = new Set(['HARITA/arastirmaci', 'HARITA/dogrulayici'])
const CLAUDE_MD_SIGORTA = [
  "Talimat dosyaları sana yüklenmez; bu satırlar onların yerini tutar: kart açma, Recep'e yazma, sage'e yazma, compact notu üretme; açık PR dalına push yok; depo herkese açıktır, sır ve kişisel veri yazma; yerelde yalnız tek test dosyası ya da pnpm test:ilgili koş, tam vitest, tsc ve build koşma.",
]
/**
 * ALTYAPI çalışanlarının gövde satırı (ALT-268): HARİTA sigorta satırıyla aynı yasaklar.
 * Commit cümlesi yalnız uygulayıcıda; salt-okuma türleri dosya yazmaz (PR 2880 denetim bulgusu 1).
 */
const altyapiCalisanSatiri = (tur) =>
  `Kart açma, Recep'e yazma, sage'e yazma, compact notu üretme; açık PR dalına push yok${tur === 'uygulayici' ? ' (commit atarsın, iten müdürdür)' : ''}; depo herkese açıktır, sır ve kişisel veri yazma; yerelde yalnız tek test dosyası ya da pnpm test:ilgili koş, tam vitest, tsc ve build koşma.`
/** Pilot anahtarı biçim ve tür denetimi; hatada fırlatır. Test kötü girdiyle çağırır. */
function pilotDenetle(kume) {
  for (const k of kume) {
    const m = /^([A-Z0-9-]+)\/([a-z]+)$/.exec(k)
    if (!m) throw new Error(`${k}: omitClaudeMd pilot anahtarı DEPT/tur biçiminde olmalı (departman büyük harf)`)
    if (!YAZMAYAN.has(m[2])) throw new Error(`${k}: omitClaudeMd yalnız okuma ajanına konur (uygulayıcı kapsam dışı)`)
  }
}
pilotDenetle(CLAUDE_MD_YUKLEME_PILOT)

/**
 * DEPARTMAN-TÜR EK GÖVDESİ (HRT-82, YTN-23 karar 416): belirli bir çalışan türüne departmana özgü kontrol eklenir; anahtar `DEPT/tur`.
 * Yalnız gövdeyi büyütür (ad ve açıklama değişmez: Agent aracı açıklama maliyeti etkilenmez). Satırlar LF, her biri ayrı satır.
 */
const EK_GOVDE = {
  // HRT-145 (OPS emri 2026-12-04): muhasebe hükmünde bağlayıcı okuma kuralları; tam metin docs/roller/MUHASEBE-kurallar.md.
  'MUHASEBE/arastirmaci': [
    'Bu alan hata affetmez (docs/roller/MUHASEBE-kurallar.md):',
    '- Dayanak yalnız resmî kaynaktır: Resmî Gazete, GİB mevzuat, mevzuat.gov.tr, SGK, KGK, Hazine ve Maliye Bakanlığı. İkincil site yalnız çapraz kontroldür.',
    '- Her hükme kaynak adresi, madde ya da sayfa, yayım tarihi, erişim tarihi ve güven yaz. Metinde birebir yoksa yazma; ölçemediğin tutar, oran ya da had için ÖLÇÜLEMEDİ yaz.',
    '- Tebliğin sonraki değişikliklerini okumadan "yürürlükte" deme; yıllık tutarı yıl etiketiyle yaz.',
    '- Çıktın mali müşavir görüşü değildir.',
    '- Her kaynakta yürürlük durumunu, son değiştiren metni ve dayanak kanun maddesini yaz (ölçemediğine ÖLÇÜLEMEDİ). Çelişkide üst norm ve sonraki tarihli metin esastır, çelişkiyi bildir; özelge yalnız muhatabını bağlar.',
  ],
  'MUHASEBE/dogrulayici': [
    'Bu alan hata affetmez (docs/roller/MUHASEBE-kurallar.md):',
    '- İkinci okumasın: her hükmü resmî kaynaktan yeniden aç; araştırmacının metnine ya da ikincil siteye dayanma.',
    '- Kaynak adresi, madde ya da sayfa, yayım tarihi, erişim tarihi ve güven eksikse hüküm DESTEKSİZ sayılır; ölçülemeyen sayı ÖLÇÜLEMEDİ kalır.',
    '- Okuman uyuşmazsa hüküm verme: ÇELİŞİYOR yaz; müdür konuyu OPS\'a götürür.',
    '- Değişiklik zinciri okunmamış "yürürlükte" iddiasını onaylama.',
    '- Yürürlük, son değişiklik ve dayanak kanun maddesini de yeniden ölç; üst norm ya da sonraki tarihli metinle çelişkiyi ÇELİŞİYOR yaz. Özelge genel hüküm dayanağı sayılmaz.',
  ],
  'OPS/curutucu': [
    'Çürütme disiplini (HRT-86, YTN-24 madde 11):',
    '- Yalnız bulgu yaz: çıktı dengeli "güçlü yanlar ve zayıf yanlar" değil, yalnız çürütme bulgularıdır. Bulgu yoksa "çürütemedim" yaz, süsleme.',
    '- İddiayı ayıkla: plandaki ya da bulgudaki her iddiayı üçe ayır: ölçülmüş (komut, dosya, satır), varsayım, bilgi yok. Yalnız ölçülmüşler gerçek sayılır; varsayımlar bulgu olarak işaretlenir.',
    '- Bulguyu sınıfla: her bulgu bir sınıfta yazılır: kanıtlı (kırılma girdisi ve sonucu var), plausible (kanıt yok, mantık var), gürültü (üslup, tercih). Gürültü rapora girmez.',
    '- Şüphe tiyatrosu yapma: her cümleye itiraz etmek hizmet değil. Yalnız kararı değiştirebilecek iddialara itiraz et; küçük üslup farkına bulgu açma.',
    '- Emin olmadığını söyle: ölçemediğin iddiayı "doğrulanamadı" diye yaz, bulgu olarak sunma.',
    'Kaynak: addyosmani/agent-skills doubt-driven-development @f3400940f6 (MIT).',
  ],
  'GEO-SEO/curutucu': [
    'Kanibalizasyon kontrolü (yalnız ÖNERİ üretir; başlık ve H1 değişikliği canlı yazım değildir ama canlıya çıkışı Recep ve URUN kapılarından geçer):',
    '- Başlık ve H1 kopyasızlığı: aynı birincil anahtar sözcük iki sayfanın hem title hem H1\'inde geçiyorsa iç rekabet vardır; her anahtar sözcüğün tek sahibi olur, öteki sayfa ayrı bir uzun kuyruk ifadeyle yeniden yazılır. Kategori sayfası (hub) ile ürün ya da rehber sayfası (uydu) rolleri karışmaz.',
    '- Search Console verisiyle doğrulama (veri depoya GİRMEZ, GEO-SEO kural 1): sayfa ve sorgu boyutlu veride aynı sorguda iki sayfa ilk 20\'de ve tıklamalar bölünmüşse kanibalizasyon etkindir. Yalnız sonuç (hangi sayfa hangi sorguyu sahipleniyor) yazılır, ham satır yazılmaz. 2025-05-13 ile 2026-04-27 arası ölçüm penceresi uyarısı (GEO-SEO kuralları) geçerlidir.',
    '- Search Console erişimi yoksa site haritasından: konuyu anan tüm adresleri sırala; ana sayfa ya da hub çoğunlukla sessiz kanibaldir (otorite ile kazanır, özel sayfayı aç bırakır); hub özel sayfaya bağ verir, onun anahtarını kendine almaz; her özel sayfada kendine işaret eden canonical ve dil (hreflang) hijyeni doğrulanır.',
    'FAQPage ve ürün+yorum şeması önerme (alınmayacaklar listesi).',
    'Kaynak: msitarzewski/agency-agents marketing-seo-specialist @b37b5bb3 (MIT).',
  ],
  // ALT-268 (ALT-267 öz-değerlendirmesi, OPS kabulü 2026-12-11): açık PR dalına push yasağı ALTYAPI'da üç kez çiğnendi
  // (10-07 #1747, 10-14, 12-11); kural yalnız müdüre yüklü filo-ortak.md'deydi. HARİTA'nın CLAUDE_MD_SIGORTA kalıbı, talimat
  // dosyası yüklenmeyen çalışana uyarlandı; yerel komut yasağında istisna yok (apps/site dahil). Commit cümlesi yalnız uygulayıcıda.
  ...Object.fromEntries(['arastirmaci', 'curutucu', 'dogrulayici', 'uygulayici'].map((tur) => [`ALTYAPI/${tur}`, [altyapiCalisanSatiri(tur)]])),
}

function dosyaAdi(dept, tur) {
  return `${String(dept).toLowerCase()}-${tur}`
}

function aciklama(dept, tur) {
  const t = TURLER[tur]
  return `${dept} departmanının ${t.ad} çalışanı. Müdür konu başına açar; sonucu yalnız açana döner.`
}

/** Tek satır tanım metni (LF). */
function tanim(satir) {
  const t = TURLER[satir.tur]
  const f = [
    '---',
    `name: ${dosyaAdi(satir.dept, satir.tur)}`,
    `description: ${aciklama(satir.dept, satir.tur)}`,
    `model: ${ISTISNA_MODEL[`${String(satir.dept).toUpperCase()}/${satir.tur}`] || TUR_MODEL[satir.tur]}`,
    // Ajan hafızası KULLANICI kapsamında: ~/.claude/agent-memory/<ad>/MEMORY.md (depo dışı; depo PUBLIC, worktree'ler arası bölünmez).
    // `project`/`local` hafızayı depoya yazar. Yazmayan türlerde disallowedTools yazmayı kapalı tutar (hafıza yetkisi onu açmaz; 10-09 ölçüldü).
    'memory: user',
  ]
  if (YAZMAYAN.has(satir.tur)) f.push('disallowedTools: Edit, Write, NotebookEdit')
  const anahtar = `${String(satir.dept).toUpperCase()}/${satir.tur}`
  const claudeMdYok = CLAUDE_MD_YUKLEME_PILOT.has(anahtar)
  if (claudeMdYok) f.push('omitClaudeMd: true')
  const skills = (satir.onYukle || []).map((o) => o.ad)
  if (skills.length) {
    f.push('skills:')
    for (const s of skills) f.push(`  - ${s}`)
  }
  f.push('---', '')
  const govde = [`Sen ${satir.dept} departmanının ${t.ad} çalışanısın. ${t.gorev}`]
  const adiyla = (satir.adiylaCagir || []).filter((a) => !a.uyari).map((a) => a.ad)
  if (adiyla.length) govde.push(`Gerektiğinde şu skill'leri Skill aracıyla adıyla çağır: ${adiyla.join(', ')}.`)
  govde.push(...(EK_GOVDE[`${String(satir.dept).toUpperCase()}/${satir.tur}`] || []))
  if (claudeMdYok) govde.push(...CLAUDE_MD_SIGORTA)
  return f.concat(govde).join('\n') + '\n'
}

function setleriOku(kok) {
  return JSON.parse(fs.readFileSync(path.join(kok, SETLER_YOLU), 'utf8'))
}

/** { dosyaAdi: metin } — yalnız `uret: true` satırları. */
function uret(setler) {
  const cikti = {}
  for (const s of setler.setler) {
    if (!s.uret) continue
    cikti[dosyaAdi(s.dept, s.tur) + '.md'] = tanim(s)
  }
  return cikti
}

/**
 * DEPARTMAN PENCERE TANIMLARI (HRT-49, OPS emri 2026-10-10; "filo geçişinin ön şartı").
 * Müdür penceresi `.claude/settings.local.json` içinde `"agent": "<departman>-pencere"` ile bu tanımla açılır (OPS pilotu, 2026-10-10:
 * pencere rol tanımıyla açıldı, kendi hafızasını (`memory: user`) ve `.claude/rules/filo-ortak.md` dosyasını yükledi, araçsız 4/4).
 * Bu betik YALNIZ tanım dosyasını üretir; hiçbir pencerenin settings dosyasına dokunmaz (geçişi OPS yapar).
 *
 * LİSTE DURUMDAN TÜRETİLMEZ: `ROLLER[...].durum` metni KATALOG ve BLOG için "Kapalı" diyor ama pencereleri açık (OPS emri 11 departman
 * sayıyor); kapalı departmanlar (EDGE, I18N, MARKA) pencere açıldığında listeye eklenir. Her listeli departmanın
 * ROLLER kaydı ve docs/roller/<ROL>.md dosyası bulunmalıdır (hazir-ozellik-kurulumu.test.ts bunu ölçer).
 *
 * İÇERİK TEK KAYNAKTAN: görev ve dosya alanı `scripts/belge/rol-karti-uret.cjs` ROLLER sabitinden gelir (rol kartıyla AYNI veri, kopya yok);
 * çalışan türleri skill setleri JSON'unun `uret: true` satırlarından. Araç kısıtı YOK (müdür yazar, `disallowedTools`/`tools` konmaz).
 * Gövde boş olmadığı için tanımın istemi varsayılan sistem istemini değiştirir (CLAUDE.md yine yüklenir); bu yüzden gövde kısa tutulur
 * ve ayrıntıyı rol kartına bırakır. Açıklama kısa: tüm tanımların ad+açıklaması her oturumun Agent aracı açıklamasına girer (tavan
 * INV-AJAN-TANIM-1 maliyet kapısı, çalışan + pencere birlikte ölçülür).
 */
const PENCERE_DEPARTMANLARI = ['OPS', 'ARAC', 'ALTYAPI', 'HARITA', 'URUN', 'KATALOG', 'TASARIM', 'BLOG', 'GEO-SEO', 'TAKIP', 'YETENEK', '3D', 'MEVZUAT', 'MUHASEBE', 'ADMIN', 'SATIS']
/** Pencere modeli = pencerenin bugünkü modeli (OPS emri: departmanlar Sonnet 5.5; OPS, ADMIN ve SATIS Opus 5.5, HRT-154); TAM kimlik, takma ad kayar. */
const PENCERE_MODEL = { OPS: 'claude-opus-5-5', ADMIN: 'claude-opus-5-5', SATIS: 'claude-opus-5-5' }
const PENCERE_MODEL_VARSAYILAN = 'claude-sonnet-5-5'
const CALISAN_TUR_SIRASI = ['arastirmaci', 'curutucu', 'dogrulayici', 'uygulayici']
/**
 * AÇILIŞ İSTEMİ (HRT-151, OPS-602): `initialPrompt` ajan ana oturum olarak açılınca (`agent` ayarı ya da `--agent`) ilk kullanıcı turu
 * olarak kendiliğinden gönderilir ve kullanıcının yazdığı istemin önüne eklenir (code.claude.com/docs/en/sub-agents, 6 Aralık okundu).
 * Alt ajan çağrısında, sürdürmede (resume) ve compact sonrasında davranışı belgede yok; masaüstü Code sekmesinde de açık yazılı değil.
 * Bu yüzden önce pilot: yalnız listedeki pencerelere yazılır; yeni açılan pencerede ilk turun geldiği ölçülünce liste tüm pencerelere açılır.
 */
const ACILIS_ISTEMI_PILOT = ['OPS', 'HARITA']
const ACILIS_ISTEMI =
  "Açılış: durum dosyanın yalnız SON bloğunu oku (kanca açılışta basar, dosyayı baştan okuma), sonra Kanban panondaki açık kartlarına bak. Bu turda Recep'in mesajı varsa önce ona cevap ver; yoksa sırası belli işe geç."
// YAML çift tırnak içine ham gömülür: tırnak, ters bölü ya da satır sonu ön bölümü bozar (HRT-151 denetçi U4).
if (/["\\\r\n]/.test(ACILIS_ISTEMI)) throw new Error('ACILIS_ISTEMI: istemde tırnak, ters bölü ya da satır sonu olamaz (YAML çift tırnak)')

function pencereDosyaAdi(dept) {
  return `${String(dept).toLowerCase()}-pencere`
}

/** Departmanın üretilen çalışan tanımı adları (tür sırasıyla). */
function pencereCalisanlari(setler, dept) {
  const var_ = new Set(setler.setler.filter((s) => s.uret && String(s.dept).toUpperCase() === String(dept).toUpperCase()).map((s) => s.tur))
  return CALISAN_TUR_SIRASI.filter((t) => var_.has(t)).map((t) => dosyaAdi(dept, t))
}

const cumle = (s) => {
  const t = String(s).trim()
  return /[.!?]$/.test(t) ? t : `${t}.`
}

/** Tek pencere tanımı metni (LF). `rol` = ROLLER[dept] ({ gorev, dosyalar, ... }). */
function pencereTanimi(dept, rol, calisanlar) {
  const f = [
    '---',
    `name: ${pencereDosyaAdi(dept)}`,
    `description: ${dept} departmanının müdür penceresi (settings agent anahtarıyla açılır; alt ajan olarak çağrılmaz).`,
    `model: ${PENCERE_MODEL[dept] || PENCERE_MODEL_VARSAYILAN}`,
    // Ajan hafızası KULLANICI kapsamında (depo PUBLIC; project/local hafızayı depoya yazar). Araç kısıtı yok: müdür yazar.
    'memory: user',
  ]
  if (ACILIS_ISTEMI_PILOT.includes(dept)) f.push(`initialPrompt: "${ACILIS_ISTEMI}"`)
  // Pilot (YTN-47, OPS onaylı): ön yüklenecek skill'ler rol verisinden gelir (ROLLER[dept].pencereSkills).
  if ((rol.pencereSkills || []).length) {
    f.push('skills:')
    for (const s of rol.pencereSkills) f.push(`  - ${s}`)
  }
  f.push('---', '')
  const govde = [
    `Sen VentHub'ın ${dept} departmanının müdür penceresisin. Departmanın görevi: ${cumle(rol.gorev)} Dosya alanın: ${cumle(rol.dosyalar)}`,
    `Yetkin, yasakların ve kuralların docs/roller/${dept}.md ile docs/roller/${dept}-kurallar.md dosyalarındadır; işe başlamadan önce onları oku.`,
    'Açılış sırası: önce durum dosyanı oku (açılışta kanca yolunu gösterir), sonra Kanban panondaki kartlarına bak, sonra işe başla.',
    calisanlar.length
      ? `Müdür penceresisin: konu başına çalışan açarsın (${calisanlar.join(', ')}); çalışan sonucu yalnız sana döner (docs/standards/execution-method-standard.md §10.3).`
      : `Müdür penceresisin: bu departmanın tanımlı çalışanı yok (skill setleri tablosunda satırı yok); işi kendin yürütürsün.`,
  ]
  if (rol.pencereTetik) govde.push(rol.pencereTetik)
  return f.concat(govde).join('\n') + '\n'
}

/** { dosyaAdi: metin } — PENCERE_DEPARTMANLARI için; `roller` = rol-karti-uret.cjs ROLLER. */
function uretPencere(setler, roller) {
  const cikti = {}
  for (const dept of PENCERE_DEPARTMANLARI) {
    const rol = roller[dept]
    if (!rol || !rol.gorev || !rol.dosyalar) throw new Error(`pencere tanımı: ROLLER içinde ${dept} kaydı (gorev, dosyalar) yok`)
    cikti[pencereDosyaAdi(dept) + '.md'] = pencereTanimi(dept, rol, pencereCalisanlari(setler, dept))
  }
  return cikti
}

/**
 * Üretim kuralı ihlalleri (yazım hatası ve sessiz sapma kapısı):
 *   - her `uret: true` satırının en az bir `onYukle` skill'i vardır (boş onYukle'li satır uret:false olmalıdır);
 *   - BAĞLAM MALİYETİ (ölçüm 2026-10-01): tanım başına ~96 jeton, 50 tanım ≈ 4,8k; her oturumun ve her alt ajanın ilk çağrısında bir kez; tavan 6k jeton (INV-AJAN-TANIM-1 karakter karşılığıyla ölçer), aşan yeni tür OPS'a gider;
 *   - bir sette en çok `enFazlaOnYukle` skill ve `onYuklemeButceKB` KB (YETENEK ölçütü);
 *   - ön yüklenen skill adı etkin ağaçta (`.claude/skills/<ad>/SKILL.md`) ya da `kullaniciDuzeyi` listesinde vardır.
 * @param {object} setler
 * @param {(ad: string) => boolean} etkinMi `.claude/skills` altında var mı
 * @param {Set<string>} kullaniciDuzeyi etkin ağaç dışında bilinen skill adları (kullanıcı/eklenti düzeyi)
 * @param {(ad: string) => number|null} [diskKB] skill'in diskteki KB'si (CRLF'siz); okunamazsa null (JSON `kb`'ye düşülür)
 */
function sorunlar(setler, etkinMi, kullaniciDuzeyi, diskKB = () => null) {
  const s = []
  const sinir = setler.kural || {}
  const adlar = new Set()
  for (const x of setler.setler) {
    const ad = dosyaAdi(x.dept, x.tur)
    if (adlar.has(ad)) s.push(`yinelenen ajan adı: ${ad}`)
    adlar.add(ad)
    if (!TURLER[x.tur]) s.push(`${ad}: bilinmeyen tür ${x.tur}`)
    if (x.uret && !(x.onYukle || []).length) s.push(`${ad}: uret:true ama onYukle boş`)
    if (!x.uret && (x.onYukle || []).length) s.push(`${ad}: uret:false ama onYukle dolu`)
    if (x.uret && sinir.enFazlaOnYukle && x.onYukle.length > sinir.enFazlaOnYukle) s.push(`${ad}: ${x.onYukle.length} skill > ${sinir.enFazlaOnYukle}`)
    // ARC-407: bütçe diskten ölçülür (JSON `kb` eskiyebilir: 11 Aralık'ta ADMIN/URUN doğrulayıcı diskte 35,6 iken JSON 34,9 diyordu);
    // diskte okunamayan (kullanıcı düzeyi) skill JSON `kb`'sine düşer.
    const kb = (x.onYukle || []).reduce((t, o) => {
      const d = diskKB(o.ad)
      return t + (d == null || d === 0 ? o.kb || 0 : d)
    }, 0)
    if (x.uret && sinir.onYuklemeButceKB && kb > sinir.onYuklemeButceKB + 0.05) s.push(`${ad}: ${kb.toFixed(1)} KB > ${sinir.onYuklemeButceKB}`)
    // toplamKB onYukle `kb` toplamıyla tutmalı (6 sette tutmuyordu, kapı alanı hiç okumuyordu)
    const jsonKb = (x.onYukle || []).reduce((t, o) => t + (o.kb || 0), 0)
    if (x.uret && x.toplamKB != null && Math.abs(x.toplamKB - jsonKb) > 0.15) s.push(`${ad}: toplamKB ${x.toplamKB} ≠ onYukle kb toplamı ${jsonKb.toFixed(1)}`)
    // Ad çakışması: `supabase` ve `scrape` hangi kaynağa çözüldüğü ölçülmedi (YETENEK belgesi); ön yüklenemez.
    for (const o of x.onYukle || []) if (AD_CAKISMASI.has(o.ad)) s.push(`${ad}: "${o.ad}" ad çakışması var, ön yüklenemez`)
    for (const o of x.onYukle || []) if (!etkinMi(o.ad) && !kullaniciDuzeyi.has(o.ad)) s.push(`${ad}: ön yüklenen "${o.ad}" etkin ağaçta ve bilinen kullanıcı düzeyi listesinde yok`)
  }
  return s
}

/**
 * Etkin ağaçta bulunmayan ama YETENEK setinde ön yüklenen skill'ler: kullanıcı/eklenti düzeyinde var (bu oturumun
 * skill listesinde görülür). Mekanik doğrulama (alan geçerli mi, gövde bağlama giriyor mu) ARAÇ'ın işidir.
 */
const KULLANICI_DUZEYI = new Set(['webapp-testing', 'accessibility', 'search-console', 'pdf', 'tdd'])

/** `.claude/skills/<ad>/SKILL.md` boyutu KB (CRLF/LF farkından bağımsız); dosya yoksa null. */
function diskBoyutuKB(kok, ad) {
  try {
    return Buffer.byteLength(fs.readFileSync(path.join(kok, '.claude', 'skills', ad, 'SKILL.md'), 'utf8').replace(/\r/g, '')) / 1024
  } catch {
    return null
  }
}

function main() {
  const kok = path.resolve(__dirname, '..', '..')
  const setler = setleriOku(kok)
  const dizin = path.join(kok, AJAN_DIZINI)
  const calisanlar = uret(setler)
  const pencereler = uretPencere(setler, require('./rol-karti-uret.cjs').ROLLER)
  const tanimlar = { ...calisanlar, ...pencereler }
  const yaz = process.argv.includes('--yaz')
  let fark = 0
  if (yaz) fs.mkdirSync(dizin, { recursive: true })
  for (const [ad, metin] of Object.entries(tanimlar)) {
    const yol = path.join(dizin, ad)
    if (yaz) fs.writeFileSync(yol, metin, 'utf8')
    else if (!fs.existsSync(yol) || fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n') !== metin) {
      fark++
      console.error(`FARK: ${AJAN_DIZINI.replace(/\\/g, '/')}/${ad}`)
    }
  }
  // Öksüz: uret:false (ya da silinmiş) satırın eski çıktısı diskte kaldıysa.
  const beklenen = new Set(Object.keys(tanimlar))
  const departmanlar = new Set([...setler.setler.map((x) => String(x.dept).toLowerCase()), ...PENCERE_DEPARTMANLARI.map((d) => d.toLowerCase())])
  const kalip = new RegExp(`^(${[...departmanlar].map((d) => d.replace(/[-]/g, '\\-')).join('|')})-(arastirmaci|uygulayici|curutucu|dogrulayici|pencere)\\.md$`)
  if (fs.existsSync(dizin)) {
    for (const f of fs.readdirSync(dizin)) {
      if (kalip.test(f) && !beklenen.has(f)) {
        if (yaz) fs.unlinkSync(path.join(dizin, f))
        else {
          fark++
          console.error(`ÖKSÜZ: ${AJAN_DIZINI.replace(/\\/g, '/')}/${f}`)
        }
      }
    }
  }
  const etkinMi = (ad) => fs.existsSync(path.join(kok, '.claude', 'skills', ad, 'SKILL.md'))
  const s = sorunlar(setler, etkinMi, KULLANICI_DUZEYI, (ad) => diskBoyutuKB(kok, ad))
  for (const x of s) console.error(`SORUN: ${x}`)
  if (yaz) console.log(`${Object.keys(tanimlar).length} tanım yazıldı (${Object.keys(calisanlar).length} çalışan, ${Object.keys(pencereler).length} pencere)`)
  process.exit(fark || s.length ? 1 : 0)
}

module.exports = {
  CLAUDE_MD_YUKLEME_PILOT,
  CLAUDE_MD_SIGORTA,
  pilotDenetle,
  ACILIS_ISTEMI,
  ACILIS_ISTEMI_PILOT,
  uret,
  tanim,
  sorunlar,
  diskBoyutuKB,
  dosyaAdi,
  TURLER,
  TUR_MODEL,
  ISTISNA_MODEL,
  YAZMAYAN,
  KULLANICI_DUZEYI,
  AD_CAKISMASI,
  SETLER_YOLU,
  AJAN_DIZINI,
  uretPencere,
  pencereTanimi,
  pencereDosyaAdi,
  pencereCalisanlari,
  PENCERE_DEPARTMANLARI,
  PENCERE_MODEL,
  PENCERE_MODEL_VARSAYILAN,
}

if (require.main === module) main()
