#!/usr/bin/env node
'use strict'
/**
 * LINEAR YENİ-YORUM SAYACI (REC-329) — kanca için tek amaçlı, süreçsiz.
 *
 * NİÇİN VAR (ölçülmüş olaylar): Design şeritleri kararlarını Linear PROJE yorumlarına
 * yazıyor ve o yüzey PASİF — kimse bakmazsa bekler. 2026-09-09'da iki Design mesajı
 * 1,5 saat geç görüldü; 2026-09-13 18:23Z'deki DESIGN-KATALOG teslim yorumları
 * 2026-09-14 07:4xZ'ye kadar (13+ saat) cevapsız kaldı. Emekli edilen gözcü üçlüsü
 * (REC-328) Linear'a hiç bakmıyordu; bu boşluk yeni değil, hiç kapatılmamıştı.
 *
 * ⭐MEKANİZMA SEÇİMİ, cetvel gereği (fleet-mechanism-standard v2.0):
 * PASİF kanal mekanizma ister, İTİCİ kanal istemez. Linear yorumu pasif bir kutudur,
 * o yüzden bir mekanizma hak ediyor — ama bu mekanizma GÖZCÜ DEĞİL: süreç kurmaz,
 * cron kurmaz, Monitor kurmaz. Zaten koşan bir kancanın içinde TEK sorgu, TEK satır.
 * "Linear yorum sayacı = kanca, gözcü değil."
 *
 * ⛔ANAHTAR HİÇBİR YERE BASILMAZ (depo PUBLIC). Varlığı yalnız uzunlukla ölçülür.
 *
 * FAIL-OPEN ve SESSİZ: anahtar yok → satır yok · ağ yok → satır yok · 3 sn aşıldı →
 * satır yok · Linear hata döndürdü → satır yok. Hiçbir durumda hata basmaz, çünkü bu
 * satır bir KAPI değil, bir HATIRLATMADIR; gürültüsü faydasından büyük olmamalı.
 */

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

/**
 * Sayılacak projeler: altı Design (MENU, KATALOG, MARKA, BELGE, 3D, ICERIK) + ALTYAPI'nın kendi projesi (OPS oraya emir yazıyor).
 * "Yeni yorum" sorgusu (cek) bu listeyle SUNUCUDA süzer: listede olmayan proje için zil çalmaz. --durum kipi ise
 * projeden bağımsızdır (aşağıya bak).
 */
const PROJELER = [
  { id: 'd160826f-9a6b-40c7-b9b5-2cc2e523daa3', kisa: 'MENU' },
  { id: '2301323a-ffa0-4f26-9b71-4f79648b3b4b', kisa: 'KATALOG' },
  { id: 'bf2506a2-6e9e-47e4-b271-d38a22374c7e', kisa: 'MARKA' },
  { id: 'af5831c7-92be-4cd6-95da-7a87b05427e9', kisa: 'BELGE' },
  { id: '414eb227-fa10-4f6e-ae62-27df23847ee5', kisa: '3D' },
  { id: '0f60f263-6ff2-44a2-9dc4-c6c6605224d4', kisa: 'ICERIK' },
  { id: '9c2ecb27-6e6c-48df-b4bb-85d188e0dfb6', kisa: 'ALTYAPI' },
]

const ZAMAN_ASIMI_MS = 3000

/**
 * ⭐DAMGA DOSYASININ YERİ — ölçümle seçildi, tahminle değil.
 *
 * `git rev-parse --git-common-dir` worktree'ler arasında PAYLAŞILAN `.git` dizinini
 * verir (ana kopya ve bütün worktree'ler aynı yolu görür), ve o dizinin içi git
 * tarafından İZLENMEZ — yani `.gitignore`'a satır eklemeye gerek yok.
 *
 * ⚠NİÇİN `docs/proje-takip/` DEĞİL: orası OPS şeridinin claim alanı; ALTYAPI orayı
 * OKUR, YAZMAZ. İş kaydı o yolu öneriyordu ama sahiplik sınırı öncelikli.
 * ⚠NİÇİN depo içinde izlenen bir dosya değil: damga her okumada değişir, yani
 * izlenen bir dosya olsa her turda kirli ağaç üretirdi.
 */
/**
 * ⭐ARC-241 (1 Kasım, OPS ölçümü): git BETİĞİN KENDİ DİZİNİNDE koşar, süreç cwd'sinde DEĞİL.
 * Kanca cwd'si git deposu değilse (kullanıcının projects klasörü, git deposu değil) eski kod %TEMP% altındaki bayat
 * damgaya (10-25) düşüyordu: aynı komut cwd'ye göre 0 ya da 9 yorum veriyordu. `--path-format=absolute`
 * ana ağaçta dönen göreli ".git"i de mutlak yapar (aksi halde damga cwd'ye göre farklı dosyaya giderdi).
 */
/**
 * ⭐ARC-273 (8 Kasım, Recep "sürekli hatalı bildirim"): git yanıt vermezse (2 sn zaman aşımı, bellek baskısı) eski kod
 * %TEMP% yedeğine düşüyordu ve oradaki BAYAT damgayı (10-25) gerçek sanıyordu: damga 11-06'dayken zil "en eski 10-25"
 * dedi. Çözüm: ortak .git dizini ÖNCE git'siz, dosya sisteminden bulunur (worktree'de `.git` bir dosyadır,
 * `gitdir: <ana>/.git/worktrees/<ad>` der); git yalnız ikinci yol; %TEMP% yedeği son çare ve damgası GÜVENİLMEZ sayılır.
 */
function ortakGitDizini(baslangic = __dirname, fsm = fs) {
  let dizin = path.resolve(baslangic)
  for (let i = 0; i < 12; i++) {
    const aday = path.join(dizin, '.git')
    try {
      const st = fsm.statSync(aday)
      if (st.isDirectory()) return aday
      if (st.isFile()) {
        const m = /^gitdir:\s*(.+)$/m.exec(fsm.readFileSync(aday, 'utf8'))
        if (m) {
          const gd = path.resolve(dizin, m[1].trim())
          // <ana>/.git/worktrees/<ad> -> <ana>/.git ; commondir dosyası varsa o kazanır.
          try {
            const c = fsm.readFileSync(path.join(gd, 'commondir'), 'utf8').trim()
            if (c) return path.resolve(gd, c)
          } catch {
            /* commondir yok: yol biçimine bak */
          }
          if (path.basename(path.dirname(gd)) === 'worktrees') return path.dirname(path.dirname(gd))
          return gd
        }
      }
    } catch {
      /* bu seviyede .git yok */
    }
    const ust = path.dirname(dizin)
    if (ust === dizin) break
    dizin = ust
  }
  return null
}

/** `{ yol, yedek }`: yedek=true ise %TEMP% son çaresidir ve içindeki damga güvenilmez. */
function damgaKonumu() {
  const fsYolu = ortakGitDizini()
  if (fsYolu) return { yol: path.join(fsYolu, 'venthub-linear-son-okuma.json'), yedek: false }
  try {
    const ortak = execFileSync('git', ['-C', __dirname, 'rev-parse', '--path-format=absolute', '--git-common-dir'], {
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    if (ortak) return { yol: path.join(path.resolve(ortak), 'venthub-linear-son-okuma.json'), yedek: false }
  } catch {
    /* git yok ya da depo değil: aşağıdaki yedeğe düş */
  }
  return { yol: path.join(os.tmpdir(), 'venthub-linear-son-okuma.json'), yedek: true }
}

function damgaYolu() {
  return damgaKonumu().yol
}

const YEDEK_PENCERE_MS = 24 * 60 * 60 * 1000

/**
 * Damga dosyasının içeriğinden eşiği çıkarır (saf; testte sahte dosya verilir).
 * Dosya yoksa/bozuksa 24 saat öncesi (ilk kurulumda tsunami olmasın). `yedek` (%TEMP%) konumunda damga GÜVENİLMEZ:
 * bayat olabilir (ARC-273: 10-25 damgası 11-06'da okunduğu hâlde gerçek sanıldı), eşik en fazla 24 saat geriye gider.
 */
function esikHesapla(ham, yedek, simdiMs = Date.now()) {
  const varsayilan = new Date(simdiMs - YEDEK_PENCERE_MS).toISOString()
  if (!ham || typeof ham.damga !== 'string' || Number.isNaN(Date.parse(ham.damga))) return varsayilan
  if (yedek) return Date.parse(ham.damga) > simdiMs - YEDEK_PENCERE_MS ? ham.damga : varsayilan
  return ham.damga
}

/** Son okuma damgasını okur. */
function sonOkuma() {
  const { yol, yedek } = damgaKonumu()
  let ham = null
  try {
    ham = JSON.parse(fs.readFileSync(yol, 'utf8'))
  } catch {
    /* yok ya da bozuk: varsayılan pencere */
  }
  return esikHesapla(ham, yedek)
}

/**
 * ⭐ŞERİT İMZASINI GÖVDENİN SON SATIRINDAN ÇIKARIR — ve niçin SON satır, ölçüldü.
 *
 * 2026-09-14 ölçümü: DESIGN-KATALOG projesindeki 18 yorumun HEPSİNİN `author.name`
 * alanı "recep varlık". Tek Linear hesabı var; Design, OPS ve ALTYAPI aynı API
 * anahtarıyla yazıyor. Yani iş kaydındaki "yazarı OPS olmayan" süzgeci
 * UYGULANAMAZ — ölçüm bunu gösterdi, tahmin değil.
 *
 * Uygulanabilir ayırt edici: gövdenin sonundaki İMZA. Ölçüm: 10 yorum
 * "— DESIGN-KATALOG (Opus) …", 8 yorum "— OPS …" ile bitiyor; bu bizim yazılı
 * imza kuralımız (proje açıklamalarında da yazılı).
 *
 * ⚠TUZAK, ÖLÇÜLDÜ: metin ORTASINDA da tire geçiyor ("— OPS hükmü: …", "— KATALOG bu
 * turda …"). Bu yüzden imza YALNIZ gövdenin SON imza-benzeri satırından alınır;
 * herhangi bir geçiş sayılmaz. Anchor olmadan sayaç kendi kayıtlarımızı yanlış
 * sınıflandırırdı.
 */
function imzaSerit(govde) {
  if (typeof govde !== 'string' || !govde.trim()) return null
  const satirlar = govde
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  for (let i = satirlar.length - 1; i >= 0; i--) {
    const m = /^[—–-]{1,2}\s*([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9-]{1,20})\b/.exec(satirlar[i])
    if (m) return m[1]
  }
  return null
}

/** OPS'un kendi yazdığı yorum sayılmaz — hatırlatma OPS İÇİN üretiliyor. */
function opsMu(serit) {
  return serit === 'OPS'
}

/**
 * ⭐İKİNCİ KAYNAK: GÖVDENİN İLK SATIRINDAKİ BAŞLIK (kart ARC-51, olay 2026-10-04).
 *
 * OLAY: tek Linear hesabı olduğu için şerit ayrımı yalnız imza satırına dayanıyordu. Vitrin 15A (MENU)
 * projesindeki son 12 yorumun 8'i OPS'un kendi emriydi (başlık "**OPS → Design #13 …**") ama son satırları
 * içerik ya da madde ("- Hesap, sepet, ödeme …", "Çıktıyı bu dizide …") olduğundan imza çıkmadı: sayaç
 * OPS'un kendi emirlerini Design'dan gelmiş sayıp "LINEAR: 8 yeni yorum" yazdı. Aynı anda zil ve --durum
 * "Design son yorumu 23 saat önce" diyordu: iki ölçüm birbirini yalanlıyordu.
 *
 * Başlık kuralımızın parçası: "**<GÖNDEREN> → <ALICI> …**" (OPS → Design #22, DESIGN-MENU → OPS, HARİTA → OPS).
 * Gönderen = oktan ÖNCEKİ büyük harfli ad. Yalnız İLK satıra bakılır (metin ortasındaki oklar sayılmaz).
 */
const BASLIK_DESENI = /^[\s*_#>]*([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9-]{1,20})\s*(?:→|->|—>|=>)/

function baslikSerit(govde) {
  if (typeof govde !== 'string') return null
  const ilk = govde
    .split('\n')
    .map((s) => s.trim())
    .find(Boolean)
  if (!ilk) return null
  const m = BASLIK_DESENI.exec(ilk)
  return m ? m[1] : null
}

/**
 * Bilinen şerit adları. İmza çıkarımı gürültülüdür ("- SSS'deki …" satırından `SSS`, "PNG", "INSERT", "AMA"
 * sahte imzalar çıkıyor): çelişki yalnız İKİ KAYNAK DA bilinen bir şeritse sayılır; bilinmeyen imza başlıkla
 * çelişmez, başlık kazanır.
 */
const BILINEN_SERITLER = new Set([
  'OPS', 'ALTYAPI', 'HARİTA', 'HARITA', 'ARAÇ', 'ARAC', 'URUN', 'ÜRÜN', 'ADMIN', 'KATALOG', 'EDGE', 'I18N',
  'SATIS', 'SATIŞ', 'MEVZUAT', 'MUHASEBE', 'TASARIM', 'BLOG', 'GEO-SEO', 'YETENEK', 'SEO',
])

function bilinenSerit(ad) {
  return typeof ad === 'string' && (BILINEN_SERITLER.has(ad) || ad.startsWith('DESIGN'))
}

/** Aynı şerit mi? DESIGN-MENU ile DESIGN-KATALOG aynı aileden (Design) sayılır. */
function ayniSerit(a, b) {
  return a === b || (a.startsWith('DESIGN') && b.startsWith('DESIGN'))
}

/**
 * ⭐ŞERİT TANIMA: imza + başlık birlikte. Dönüş: `{ serit, kaynak, celiski }`.
 * - ikisi de var, bilinen ve aynı aile → imza · ikisi de var, bilinen, FARKLI → `celiski` (serit null)
 * - imza bilinmeyen/sahte + başlık var → başlık · yalnız biri var → o · hiçbiri → serit null
 * Çelişen yorum "belirsiz"dir: ne OPS'un ne Design'ın sayılır, yeni de sayılmaz; ayrıca gösterilir.
 */
function seritTani(govde) {
  const imza = imzaSerit(govde)
  const baslik = baslikSerit(govde)
  if (imza && baslik) {
    if (bilinenSerit(imza) && bilinenSerit(baslik)) {
      return ayniSerit(imza, baslik) ? { serit: imza, kaynak: 'imza+baslik', celiski: false } : { serit: null, kaynak: 'celiski', celiski: true, imza, baslik }
    }
    return bilinenSerit(imza) ? { serit: imza, kaynak: 'imza', celiski: false } : { serit: baslik, kaynak: 'baslik', celiski: false }
  }
  if (imza) return { serit: imza, kaynak: 'imza', celiski: false }
  if (baslik) return { serit: baslik, kaynak: 'baslik', celiski: false }
  return { serit: null, kaynak: 'yok', celiski: false }
}

/**
 * Sayımı tek satıra çevirir. Hiç yeni yorum yoksa `null` döner (satır BASILMAZ).
 * Biçim: `LINEAR: 3 yeni yorum (KATALOG 2 · MENU 1), en eski 18:23Z`
 */
function ozetle(kalemler, belirsiz = 0) {
  // ⭐Yalnız belirsiz yorum varsa satır BASILMAZ: yüklü zil boş olmayan her çıktıyı "Design yeni yorum yazdı" sayar.
  // Belirsiz sayısı yalnız yeni yorum da varsa satıra eklenir; tek başına `--durum` çıktısında görünür.
  if (!Array.isArray(kalemler) || kalemler.length === 0) return null
  const sayac = new Map()
  let enEski = null
  for (const k of kalemler) {
    const ad = k.proje || '?'
    sayac.set(ad, (sayac.get(ad) || 0) + 1)
    if (!enEski || k.createdAt < enEski) enEski = k.createdAt
  }
  const dagilim = [...sayac.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr'))
    .map(([ad, n]) => `${ad} ${n}`)
    .join(' · ')
  // ⭐Gün de basılır (ARC-241): yalnız saat yazınca bir haftalık yorum "gelecekten" geliyormuş gibi okundu.
  const saat = enEski ? `${enEski.slice(5, 10)} ${enEski.slice(11, 16)}Z` : '?'
  const belirsizYazi = belirsiz > 0 ? ` · belirsiz ${belirsiz} (imza ile başlık çelişiyor)` : ''
  return `LINEAR: ${kalemler.length} yeni yorum (${dagilim})${belirsizYazi}, en eski ${saat} — okudum: node scripts/board/linear-okundu.cjs`
}

/**
 * TEK GraphQL sorgusu, SÜZGEÇ SUNUCUDA.
 *
 * ⚠İLK YAZIMIM SESSİZCE BOŞ DÖNÜYORDU ve bu kayda geçti: `project(id:…){ comments }`
 * alanı HTTP 200 + `errors` YOK + `nodes: []` veriyor, oysa o projede 18 yorum var.
 * Yani sorgu yanlış alanı okuyordu ve hata BASMIYORDU — "yeni yorum yok" ile "sorgu
 * kör" hâlleri AYIRT EDİLEMİYORDU. Doğrusu KÖK `comments` sorgusu + proje süzgeci
 * (ölçüldü 2026-09-14: aynı proje için 5 düğüm döndü).
 *
 * ⭐Bu yüzden `--tani` kipi var: sessizliğin sebebini her zaman sorabilmek için.
 * Sessiz bir fail-open'ın bedeli, sessizliğin TEŞHİS EDİLEBİLİR olmamasıdır.
 *
 * Süzgeç (proje + `createdAt > eşik`) SUNUCUDA uygulanıyor: yük küçük, cevap hızlı.
 */
const SORGU = `query($ids: [ID!], $esik: DateTimeOrDuration!) {
  comments(first: 50, filter: { project: { id: { in: $ids } }, createdAt: { gt: $esik } }) {
    nodes { id createdAt body project { id } }
  }
}`

/** Ham sorgu. `{ hata }` döner ya da `{ kalemler }`. Teşhis bunun üstüne kurulu. */
async function cek() {
  const anahtar = process.env.LINEAR_API_KEY
  // ⛔Varlık yalnızca UZUNLUKLA ölçülür; değer hiçbir yere yazılmaz/basılmaz.
  if (!anahtar || anahtar.length < 10) return { hata: 'anahtar yok' }

  const esik = sonOkuma()
  const kontrol = new AbortController()
  const saat = setTimeout(() => kontrol.abort(), ZAMAN_ASIMI_MS)
  try {
    const cevap = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: anahtar },
      body: JSON.stringify({
        query: SORGU,
        variables: { ids: PROJELER.map((p) => p.id), esik },
      }),
      signal: kontrol.signal,
    })
    if (!cevap.ok) return { hata: `HTTP ${cevap.status}`, esik }
    const veri = await cevap.json()
    if (veri && veri.errors) return { hata: 'GraphQL hatasi', esik }
    const dugumler = veri?.data?.comments?.nodes
    if (!Array.isArray(dugumler)) return { hata: 'beklenen alan yok (comments.nodes)', esik }

    const harita = new Map(PROJELER.map((p) => [p.id, p.kisa]))
    const kalemler = []
    let belirsiz = 0
    for (const d of dugumler) {
      if (!d || typeof d.createdAt !== 'string') continue
      const tani = seritTani(d.body)
      // İmza ile başlık çelişiyorsa yeni SAYILMAZ (yanlış alarm gerçek Design cevabını örter), ama ayrıca sayılır.
      if (tani.celiski) {
        belirsiz++
        continue
      }
      if (opsMu(tani.serit)) continue
      kalemler.push({ proje: harita.get(d.project?.id) || '?', createdAt: d.createdAt, serit: tani.serit, kaynak: tani.kaynak })
    }
    return { kalemler, belirsiz, esik, hamSayi: dugumler.length }
  } catch (e) {
    return { hata: e && e.name === 'AbortError' ? `zaman asimi (${ZAMAN_ASIMI_MS}ms)` : 'ag/cozumleme' , esik }
  } finally {
    clearTimeout(saat)
  }
}

/**
 * ⭐`--durum` KİPİ (ARC kartı 6edd47ed, olay 2026-10-04) — "ölçülemedi" ile "haber yok"u AYIRIR.
 *
 * OLAY: Design'dan Linear'a 21 saat hiçbir şey gelmedi (son yorum 10-03 12:55Z, arkasından OPS yorumları
 * cevapsız), zil "Okunmamış yorum yok" gösterdi. Sebep iki katmandı: (1) `satir()` anahtar yok / ağ hatası /
 * HTTP hatası / istisna durumlarında `null` döner ve çağıran bunu "yeni yorum yok"tan AYIRAMAZ; (2) sayaç
 * yalnız "okunmamış yeni yorum" sayar, "Design uzun süredir sessiz" bilgisi hiçbir yerde üretilmez.
 *
 * ⭐GERİYE UYUM: varsayılan çıktı (`satir()` / boş çıktı = yok) DEĞİŞMEZ; yüklü zil boş olmayan her
 * çıktıyı "yeni yorum" sayar, yani yeni bir metin o çıktıya EKLENSEYDİ yanlış alarm verirdi. Bu yüzden yeni
 * bilgi AYRI bayrakla (`--durum`) ve TEK satır JSON olarak verilir.
 *
 * ⭐PROJEDEN BAĞIMSIZ: sorgu proje listesine (PROJELER) bakmaz; çalışma alanının son yorumlarını çeker ve
 * Design/OPS ayrımını İMZADAN yapar. Yeni bir Design projesi açılsa bile kör kalmaz.
 *
 * ⭐DESIGN İMZASI = `DESIGN` ile başlayan şerit (DESIGN-MENU, DESIGN-KATALOG…). Ölçüm (2026-10-04): imza
 * çıkarımı gürültülüdür (SSS, PNG, INSERT, AMA gibi sahte "imza"lar çıkıyor), bu yüzden yalnız `DESIGN*` ve
 * `OPS` tanınır, geri kalanı yok sayılır.
 *
 * ⭐PROJE BAŞINA DEĞERLENDİRME: bir projede en az bir Design yorumu varsa o proje "Design kanalı"dır; onun
 * son Design yorumundan SONRA yazılmış OPS yorumları "yanıtsız"dır. Design yorumu olmayan proje (ör. OPS'un
 * emir yazdığı ALTYAPI projesi) kanal sayılmaz, yoksa her OPS yorumu sahte "yanıtsız" olurdu.
 *
 * ⚠SINIR, ADIYLA: pencere son 100 yorumdur. Bir projede pencere içinde hiç Design yorumu yoksa o proje
 * kanal sayılmaz. Hiçbir projede Design yorumu yoksa sonuç "belirsiz"dir, "sessiz" DEĞİL.
 */
const DURUM_SORGU = `query {
  comments(first: 100, orderBy: createdAt) {
    nodes { id createdAt body parent { id } project { id name } }
  }
}`

/**
 * ⭐KAPANIŞ YANITI YANITSIZ SAYILMAZ (ARC-51 kök sebebi, ölçüm 2026-10-11, canlı veri).
 *
 * "Yanıtsız" = Design'ın son yorumundan SONRA yazılmış OPS yorumları. Bu tanım, OPS'un Design'a verdiği
 * CEVABI da (konuşmanın kapanışı) Design'ın cevaplamadığı bir istek sayıyordu. Canlı ölçüm: DESIGN-MARKA'da
 * Design 12:16Z'de yazdı, OPS 12:18Z'de AYNI KONUYA thread yanıtı verdi ("**OPS → DESIGN-MARKA:** …"); 24 saat
 * sonra `--durum` "OPS 1 yorum yanıtsız (en eski 2 gün)" ve KIRMIZI verdi: OPS'un kendi kapanış yanıtı
 * sayıldı (OPS 10-09 20:30: "sayaç OPS'un kendi yorumlarını sayıyor"; zil 02:5x'te üç kez aynı alarm).
 * Sınıflandırma (imza + başlık) kusursuzdu: son 40 yorumun 40'ı tanındı, `serit=null` 0.
 *
 * KURAL: bir OPS yorumu, kendi thread'inde HEMEN ÖNCEKİ yorum bir DESIGN yorumuysa Design'a verilmiş
 * yanıttır ve yanıtsız sayılmaz. (Linear thread'leri düzdür: yanıtların `parent`'ı kök yorumdur; MENU'de
 * Design'ın thread yanıtına OPS'un "alındı" yanıtı bu yüzden "ebeveyni Design" ölçüsüyle kaçıyordu.)
 * İSTİSNA: gövdede açık işaret `CEVAP BEKLİYOR` varsa (büyük/küçük harf fark etmez) bu yanıt da yeni bir
 * istektir ve sayılır. Üst düzey yorum, kimliksiz düğüm ve thread kökü pencerede olmayan yanıt eskisi gibi
 * sayılır (bilinmeyeni sessiz geçmek yerine eski, daha temkinli davranış).
 * ⚠SINIR, ADIYLA: Design'a thread içinde yeni iş veren bir yanıt işaretsizse sessizlik uyarısı vermez;
 * işaret OPS'un yazım kuralıdır (cetvel: bu başlık).
 */
const CEVAP_BEKLIYOR = /CEVAP\s+B[Eİ]KL[Iİ]YOR/i

/** Yanıtsız OPS yorumu için eşikler: 6 saatten sonra amber, 24 saatten sonra kırmızı. */
const ESIK_AMBER_MS = 6 * 60 * 60 * 1000
const ESIK_KIRMIZI_MS = 24 * 60 * 60 * 1000

function seritTuru(govde) {
  const s = seritTani(govde).serit
  if (!s) return null
  if (s === 'OPS') return 'ops'
  if (s.startsWith('DESIGN')) return 'design'
  return null
}

/** "5 dk", "21 saat", "3 gün" — okunur yaş. */
function yasYaz(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '?'
  const dk = Math.floor(ms / 60000)
  if (dk < 60) return `${dk} dk`
  const saat = Math.floor(dk / 60)
  if (saat < 48) return `${saat} saat`
  return `${Math.floor(saat / 24)} gün`
}

/**
 * Saf hesap: yorum düğümlerinden durumu çıkarır. Ağ yok, saat DIŞARIDAN verilir (test edilebilir).
 * Dönüş: `{ durum: 'olculdu', seviye, ozet, ... }` ya da `{ durum: 'belirsiz', seviye: 'belirsiz', ... }`.
 */
function durumHesapla(dugumler, simdiMs, okumaMs = null) {
  const projeler = new Map()
  // ⭐İmza ile başlığı çelişen yorumlar ne OPS'un ne Design'ın sayılır; son okumadan SONRA yazılanlar "belirsiz N" diye ayrı gösterilir.
  let belirsizSayi = 0
  // ⭐Kapanış yanıtı tespiti: Linear thread'leri DÜZDÜR (yanıtların `parent`'ı thread'in KÖK yorumudur, bir önceki
  // yanıt değil; canlı ölçüm 10-11). Bu yüzden "ebeveyn Design mı" değil, "thread içinde HEMEN ÖNCEKİ yorum
  // Design mı" ölçülür. Kimliksiz düğüm thread'e girmez (eski şekil davranışı değişmez).
  const konular = new Map()
  for (const d of Array.isArray(dugumler) ? dugumler : []) {
    if (!d || typeof d.id !== 'string' || typeof d.createdAt !== 'string') continue
    const z = Date.parse(d.createdAt)
    if (!Number.isFinite(z)) continue
    const kok = d.parent && typeof d.parent.id === 'string' ? d.parent.id : d.id
    if (!konular.has(kok)) konular.set(kok, [])
    konular.get(kok).push({ id: d.id, zaman: z, tur: seritTuru(d.body) })
  }
  const oncekiTur = new Map() // yorum kimliği → thread'de hemen önceki yorumun türü ('design' | 'ops' | null)
  for (const liste of konular.values()) {
    liste.sort((a, b) => a.zaman - b.zaman)
    for (let i = 1; i < liste.length; i++) oncekiTur.set(liste[i].id, liste[i - 1].tur)
  }
  for (const d of Array.isArray(dugumler) ? dugumler : []) {
    if (!d || typeof d.createdAt !== 'string' || !d.project || !d.project.id) continue
    const zaman = Date.parse(d.createdAt)
    if (!Number.isFinite(zaman)) continue
    const tani = seritTani(d.body)
    if (tani.celiski) {
      if (okumaMs === null || zaman > okumaMs) belirsizSayi++
      continue
    }
    const tur = seritTuru(d.body)
    if (!tur) continue
    // ⭐OPS'un thread'de Design'ın HEMEN ARDINDAN verdiği yanıt konuşmayı KAPATIR: yanıtsız sayılmaz
    // (açık "CEVAP BEKLİYOR" hariç). Üst düzey yorum thread'in kökü olduğu için "önceki" yoktur: sayılır.
    if (
      tur === 'ops' &&
      typeof d.id === 'string' &&
      oncekiTur.get(d.id) === 'design' &&
      !CEVAP_BEKLIYOR.test(String(d.body))
    ) {
      continue
    }
    let p = projeler.get(d.project.id)
    if (!p) {
      p = { ad: d.project.name || '?', design: [], ops: [] }
      projeler.set(d.project.id, p)
    }
    p[tur].push(zaman)
  }

  const kanallar = []
  for (const [id, p] of projeler) {
    if (p.design.length === 0) continue
    const sonDesign = Math.max(...p.design)
    const yanitsiz = p.ops.filter((z) => z > sonDesign).sort((a, b) => a - b)
    kanallar.push({
      id,
      ad: p.ad,
      sonDesignMs: sonDesign,
      sonDesignYas: simdiMs - sonDesign,
      yanitsizSayi: yanitsiz.length,
      enEskiYanitsizYas: yanitsiz.length > 0 ? simdiMs - yanitsiz[0] : null,
    })
  }

  const belirsizYazi = belirsizSayi > 0 ? ` · belirsiz ${belirsizSayi} yorum (imza ile başlık çelişiyor)` : ''

  if (kanallar.length === 0) {
    return {
      durum: 'belirsiz',
      seviye: 'belirsiz',
      ozet: 'Design yorumu son 100 yorumda yok: sessizlik ölçülemedi' + belirsizYazi,
      belirsizSayi,
    }
  }

  // ⭐SEVİYE YALNIZ ETKİN KANALA BAĞLIDIR (en son Design yorumu olan proje). Ölçüm (2026-10-04): MARKA
  // kanalında OPS en son yazmış ve 5 gündür cevap yok; o eski konuşma seviyeyi kalıcı kırmızı yapıp zili
  // gürültüye çevirirdi. Diğer kanallar BİLGİ olarak ozet'e yazılır, seviyeyi etkilemez.
  const enSon = kanallar.reduce((a, b) => (b.sonDesignMs > a.sonDesignMs ? b : a))
  const digerleri = kanallar.filter((k) => k !== enSon && k.yanitsizSayi > 0)

  let seviye = 'iyi'
  if (enSon.enEskiYanitsizYas !== null && enSon.enEskiYanitsizYas >= ESIK_KIRMIZI_MS) seviye = 'kirmizi'
  else if (enSon.enEskiYanitsizYas !== null && enSon.enEskiYanitsizYas >= ESIK_AMBER_MS) seviye = 'amber'

  let ozet = `Design son yorum: ${yasYaz(enSon.sonDesignYas)} önce (${kisaAd(enSon.ad)})`
  if (enSon.yanitsizSayi > 0) {
    ozet += ` · OPS ${enSon.yanitsizSayi} yorum yanıtsız (en eski ${yasYaz(enSon.enEskiYanitsizYas)})`
  }
  if (digerleri.length > 0) {
    ozet += ` · eski kanal: ${digerleri.map((k) => `${kisaAd(k.ad)} ${k.yanitsizSayi} yanıtsız (${yasYaz(k.enEskiYanitsizYas)})`).join(', ')}`
  }

  ozet += belirsizYazi

  return {
    durum: 'olculdu',
    seviye,
    ozet,
    belirsizSayi,
    sonDesignYasMs: enSon.sonDesignYas,
    sonDesignProje: enSon.ad,
    yanitsizSayi: enSon.yanitsizSayi,
    enEskiYanitsizYasMs: enSon.enEskiYanitsizYas,
    eskiKanallar: digerleri.map((k) => ({ ad: k.ad, yanitsizSayi: k.yanitsizSayi, enEskiYanitsizYasMs: k.enEskiYanitsizYas })),
  }
}

/** "Vitrin 15A Yeniden Tasarım (DESIGN-MENU)" → "DESIGN-MENU"; parantez yoksa adın ilk 24 harfi. */
function kisaAd(ad) {
  const m = /\(([^)]+)\)\s*$/.exec(String(ad))
  return m ? m[1] : String(ad).slice(0, 24)
}

/** Ham sorgu, `cek()` ile AYNI hata sözlüğü. `{ hata }` ya da `{ dugumler }`. */
async function cekDurum() {
  const anahtar = process.env.LINEAR_API_KEY
  if (!anahtar || anahtar.length < 10) return { hata: 'anahtar yok' }

  const kontrol = new AbortController()
  const saat = setTimeout(() => kontrol.abort(), ZAMAN_ASIMI_MS)
  try {
    const cevap = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: anahtar },
      body: JSON.stringify({ query: DURUM_SORGU }),
      signal: kontrol.signal,
    })
    if (!cevap.ok) return { hata: `HTTP ${cevap.status}` }
    const veri = await cevap.json()
    if (veri && veri.errors) return { hata: 'GraphQL hatasi' }
    const dugumler = veri?.data?.comments?.nodes
    if (!Array.isArray(dugumler)) return { hata: 'beklenen alan yok (comments.nodes)' }
    return { dugumler }
  } catch (e) {
    return { hata: e && e.name === 'AbortError' ? `zaman asimi (${ZAMAN_ASIMI_MS}ms)` : 'ag/cozumleme' }
  } finally {
    clearTimeout(saat)
  }
}

/**
 * `--durum` çıktısı: HER durumda bir sonuç döner, asla boş değil.
 * `olculemedi` (anahtar/ağ/HTTP/şema hatası) ile `belirsiz` ile `olculdu` birbirinden AYRIDIR.
 */
async function durum(simdiMs = Date.now()) {
  try {
    const c = await cekDurum()
    if (c.hata) {
      return { durum: 'olculemedi', seviye: 'olculemedi', sebep: c.hata, ozet: `ölçülemedi: ${c.hata}` }
    }
    // "Belirsiz" sayısı son okumadan sonrakilerle sınırlı: eski çelişkili yorumlar sonsuza dek alarm vermesin.
    return durumHesapla(c.dugumler, simdiMs, Date.parse(sonOkuma()))
  } catch {
    return { durum: 'olculemedi', seviye: 'olculemedi', sebep: 'istisna', ozet: 'ölçülemedi: istisna' }
  }
}

/**
 * ⭐ÖNBELLEK — niçin var: bu satır HER TURDA koşan bir kancanın içinden çağrılıyor ve
 * canlı ölçüm bir sorgunun ~1,3 sn sürdüğünü gösterdi. Her tura 1,3 sn eklemek, bu
 * satırın faydasından büyük bir bedeldir; üstüne üstlük hızlı ard arda turlarda aynı
 * cevabı yeniden sormak boşa istek demektir.
 *
 * 60 saniyelik önbellek bu bedeli neredeyse sıfıra indiriyor ve KURAL BOZULMUYOR:
 * süreç yok, cron yok, gözcü yok — yalnız zaten koşan bir kancanın kendi sonucunu
 * kısa süre hatırlaması. "Linear yorum sayacı = kanca, gözcü değil."
 *
 * ⚠SINIR, ADIYLA: en fazla 60 saniyelik gecikme. 13 saatlik gecikmeyi onarmak için
 * yazılmış bir araçta 60 saniye önemsizdir; ama önemsiz OLDUĞU yazılmalı, sessizce
 * kabul edilmemeli.
 */
const ONBELLEK_MS = 60 * 1000

function onbellekYolu() {
  return damgaYolu().replace(/\.json$/, '-onbellek.json')
}

function onbellektenOku() {
  try {
    const o = JSON.parse(fs.readFileSync(onbellekYolu(), 'utf8'))
    if (!o || typeof o.zaman !== 'number') return undefined
    if (Date.now() - o.zaman > ONBELLEK_MS) return undefined
    // `satir` null da olabilir (N=0) — o da geçerli bir önbellek değeridir.
    return { satir: typeof o.satir === 'string' ? o.satir : null }
  } catch {
    return undefined
  }
}

function onbellegeYaz(s) {
  try {
    fs.writeFileSync(onbellekYolu(), JSON.stringify({ zaman: Date.now(), satir: s }) + '\n')
  } catch {
    /* yazılamadı: bir dahaki tur yeniden sorar, zararsız */
  }
}

/** Kancadan çağrı için: hiçbir hata dışarı sızmaz, dönen şey ya satır ya `null`. */
async function satir() {
  try {
    // ⭐ANAHTAR KONTROLÜ ÖNBELLEKTEN ÖNCE — ve niçin, kabul sınavı bunu buldu:
    // önbellek anahtarın gidip gitmediğini BİLMEZ. Anahtar kaldırıldıktan sonra
    // sayaç 60 saniye boyunca eski satırı basmaya devam ediyordu, yani
    // "anahtar yok → satır yok" kabul maddesi önbellek penceresinde SAĞLANMIYORDU.
    // Doğru sıra: önce yetki, sonra önbellek.
    const anahtar = process.env.LINEAR_API_KEY
    if (!anahtar || anahtar.length < 10) return null

    const onbellek = onbellektenOku()
    if (onbellek !== undefined) return onbellek.satir

    const s = await cek()
    if (s.hata) {
      // ⚠HATA ÖNBELLEĞE YAZILMAZ: ağ bir saniye kopmuşsa 60 saniye boyunca kör
      // kalmayı seçmek, sessiz fail-open'ı gereksizce uzatmak olurdu.
      return null
    }
    const cikti = ozetle(s.kalemler, s.belirsiz)
    onbellegeYaz(cikti)
    return cikti
  } catch {
    return null
  }
}

module.exports = {
  imzaSerit,
  baslikSerit,
  seritTani,
  ozetle,
  opsMu,
  satir,
  cek,
  damgaYolu,
  damgaKonumu,
  ortakGitDizini,
  esikHesapla,
  PROJELER,
  ZAMAN_ASIMI_MS,
  SORGU,
  durum,
  durumHesapla,
  seritTuru,
  yasYaz,
  ESIK_AMBER_MS,
  ESIK_KIRMIZI_MS,
}

if (require.main === module) {
  const tani = process.argv.includes('--tani')
  const bilinmeyen = process.argv.slice(2).filter((a) => !['--tani', '--durum'].includes(a))
  if (bilinmeyen.length > 0) {
    // ARC-273: yardım/bilinmeyen bayrak sayaç sorgusu KOŞMAZ (sessiz yan etki olmasın).
    console.log('kullanim: node scripts/board/linear-yeni-yorum.cjs [--durum | --tani]   (bayraksiz: kanca satiri)')
  } else if (process.argv.includes('--durum')) {
    // Tek satır JSON; çıkış kodu HER ZAMAN 0 (ölçülemedi de bir sonuçtur, çağıran kendi hatasıyla karıştırmasın).
    durum().then((d) => console.log(JSON.stringify(d)))
  } else if (!tani) {
    satir().then((s) => {
      if (s) console.log(s)
    })
  } else {
    cek().then((s) => {
      const a = process.env.LINEAR_API_KEY
      // ⛔Anahtarın DEĞERİ değil, yalnız uzunluğu.
      console.log(`[tani] anahtar    : ${a ? `uzunluk=${a.length}` : 'YOK'}`)
      console.log(`[tani] damga yolu : ${damgaYolu()}`)
      console.log(`[tani] esik       : ${s.esik || '(okunamadi)'}`)
      if (s.hata) {
        console.log(`[tani] SONUC      : SESSIZ KALDI — sebep: ${s.hata}`)
        return
      }
      console.log(`[tani] sunucudan  : ${s.hamSayi} yorum (proje + tarih suzgeci SUNUCUDA)`)
      console.log(`[tani] OPS disi   : ${s.kalemler.length} (belirsiz, imza/baslik celisen: ${s.belirsiz})`)
      for (const k of s.kalemler) console.log(`         ${k.proje.padEnd(8)} ${k.createdAt} serit=${k.serit} kaynak=${k.kaynak}`)
      console.log(`[tani] SATIR      : ${ozetle(s.kalemler, s.belirsiz) || '(yok — N=0, satir BASILMAZ)'}`)
    })
  }
}
