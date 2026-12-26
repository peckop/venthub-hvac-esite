// @vitest-environment node
//
// Kapı saf Node'dur; DOM ortamı yalnız maliyet ve kırılganlıktır.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ARAC-1..3 — `scripts/hijyen/arac-envanteri.cjs`
 * Cetvel: `docs/standards/arac-envanteri-standard.md` (§2 kapı tanımı) · Kayıt: REC-185.
 *
 * NİÇİN VAR: cetvelin AXIOM 1'i "envantere yazılmayan araç YOKTUR" der. Cetvel tek başına
 * "hatırlarsam uygularım"dır ve ölçüm bunu AYNI GÜN çürüttü: envanter 2026-09-07 11:22Z'de
 * master'a indi; altı saat sonra dosya sistemiyle **28 yerde** ayrışmıştı (11 `.ts` betik
 * evrene hiç girmemiş · 1 karantina taşıması satırda eski yolla duruyor · 12 dosya o gün
 * doğmuş · envanter KENDİ CETVELİNİ yazmamış). Kimse ihmal etmedi; envanteri elle taze
 * tutmak insan işi değil. INV-ARAC-1 unutmayı mekanik olarak yakalar.
 *
 * ⛔BU DOSYADAKİ EN ÖNEMLİ TASARIM KARARI — İKİ KOL NİÇİN FİKSTÜRLE KOŞUYOR:
 * Gerçek belgede bugün **0 `sahipsiz` satır ve 0 `OLU-ADAY` satırı** var (ölçtüm). Yani
 * INV-ARAC-2 ve INV-ARAC-3'ün gerçek belge üzerindeki kolları **BOŞ EVREN** üzerinde koşar:
 * ölçüt tamamen bozuk olsa bile yeşil yanarlar ve hiçbir şey kanıtlamazlar (hafıza:
 * ayirt-etmeyen-gosterge-olcum-degildir · var-olmayan-kapi-pending-gorunmez). Bu yüzden
 * her ikisinin ölçütü AYRICA fikstür belgesiyle sınanır: fikstürde kırmızı vermeyen bir
 * ölçüt, gerçek belgede yeşil yanmayı hak etmez.
 */

const KOK = process.cwd()
const BETIK = path.join(KOK, 'scripts', 'hijyen', 'arac-envanteri.cjs')
const GERCEK_ENVANTER = 'docs/audits/arac-envanteri-2026-09-07.md'

type Cikti = { kod: number; stdout: string; stderr: string }

/** Betiği koşturur; çıkış kodunu ASLA yutmaz (kod da bir ölçümdür). */
function kostur(args: string[], hedef: string | Record<string, string> = KOK): Cikti {
  // ARC-139: ikinci argüman bir depo YOLU (geçici depoda koş) ya da ek ORTAM DEĞİŞKENLERİ (master, ARC-141) olabilir.
  const depo = typeof hedef === 'string' ? hedef : KOK
  const ekEnv = typeof hedef === 'string' ? {} : hedef
  try {
    const stdout = execFileSync(process.execPath, [BETIK, ...args], {
      cwd: depo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, VENTHUB_REPO: depo, ...ekEnv },
    })
    return { kod: 0, stdout, stderr: '' }
  } catch (e) {
    const h = e as { status?: number; stdout?: string; stderr?: string }
    return { kod: h.status ?? -1, stdout: String(h.stdout ?? ''), stderr: String(h.stderr ?? '') }
  }
}

/** Gerçek envanteri geçici bir dosyaya kopyalar; sabotaj ORİJİNALE DOKUNMAZ. */
function fiksturBelgesi(donustur: (metin: string) => string): string {
  const kaynak = path.join(KOK, GERCEK_ENVANTER)
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-arac-'))
  const hedef = path.join(dizin, 'arac-envanteri-2026-09-07.md')
  fs.writeFileSync(hedef, donustur(fs.readFileSync(kaynak, 'utf8')), 'utf8')
  return hedef
}

/**
 * ⭐GEÇİCİ DEPO (ARC-139, 14 Ekim): sabotaj kolları canlı `scripts/` dizinine dosya yazıp siliyordu; paralel koşan
 * `comment-scrubber-scheme-safety.test.ts` `scripts/`'i tarayıp silinmiş dosyayı ENOENT ile buluyordu (#1939 shard 4/4
 * kırmızı). Üretici kökü `VENTHUB_REPO`dan alır; kollar artık TEMP bir depo kurar: gerçek envanter kopyalanır, `--yaz`
 * ile tabana oturtulur (fark 0), sabotaj dosyası yalnız temp `scripts/`e yazılır. Canlı ağaca HİÇ yazılmaz.
 * Çağıran işi bitince `temizle()` çağırır.
 */
function geciciDepo(): { kok: string; belge: string; temizle: () => void } {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-arac-depo-'))
  fs.mkdirSync(path.join(kok, 'scripts'), { recursive: true })
  const belgeDizini = path.join(kok, 'docs', 'audits')
  fs.mkdirSync(belgeDizini, { recursive: true })
  const belge = path.join(belgeDizini, path.basename(GERCEK_ENVANTER))
  fs.copyFileSync(path.join(KOK, GERCEK_ENVANTER), belge)
  execFileSync('git', ['init', '-q'], { cwd: kok, stdio: 'ignore' })
  // Tabana oturt: kopya belgedeki satırların çoğu temp depoda yok (KAYIP); --yaz sonrası fark 0 olur.
  // Açık hedef şart: master'da (ARC-141) varsayılan hedefe yazma yalnız ARAÇ ağacında serbest; temp depo değildir.
  kostur(['--yaz', '--envanter', belge, '--bugun', '2026-09-07'], kok)
  return { kok, belge, temizle: () => fs.rmSync(kok, { recursive: true, force: true }) }
}

/** Canlı `scripts/` altında bu dosyanın yazdığı geçici (`zz-*.mjs`) dosyalar; temp depo kullanılıyorsa daima boş. */
function canliGeciciler(): string[] {
  return fs.readdirSync(path.join(KOK, 'scripts')).filter((a) => /^zz-.*\.mjs$/.test(a))
}

/** Markdown ayraç satırı (`|---|:--:|`) mı. */
const ayracMi = (satir: string): boolean => /^\s*\|[\s:|-]+\|?\s*$/.test(satir)

/**
 * Belgedeki ardışık `|` satırlarını öbeklere böler ve ayraç satırı OLMAYAN öbekleri
 * döndürür. Gerçek bir markdown tablosunun ikinci satırı daima ayraçtır; ayracı olmayan
 * bir `|` öbeği tablo değil ENKAZDIR.
 */
function enkazObekleri(satirlar: string[]): string[] {
  const enkaz: string[] = []
  let i = 0
  while (i < satirlar.length) {
    if (!satirlar[i].trimStart().startsWith('|')) {
      i++
      continue
    }
    let j = i
    while (j < satirlar.length && satirlar[j].trimStart().startsWith('|')) j++
    const obek = satirlar.slice(i, j)
    if (obek.length < 2 || !ayracMi(obek[1])) {
      enkaz.push(`satir ${i + 1}-${j} (${obek.length} satir, ilki ${obek[0].length} bayt)`)
    }
    i = j
  }
  return enkaz
}

const enkazMesaji = (enkaz: string[]): string =>
  'Ayraci OLMAYAN `|` obegi var — yani tablo gibi gorunen ama tablo OLMAYAN satirlar.\n' +
  'Bir elle duzenleme hucreleri satir basina/sonuna yigmis olabilir: #1185 te tam bu\n' +
  'oldu (belgenin 1. satiri 1968 bayta cikti) ve UC KOL DA 17/17 YESIL kaldi.\n' +
  'Enkaz: ' + enkaz.join(' · ')

/**
 * ⭐KOL SÜRESİ GENEL SINIRDAN AYRILDI (ARC-267, 7 Kasım ölçüldü): bu dosyanın kolları üreticiyi GERÇEK süreç olarak koşturur
 * (depo taraması). "YAZMA KIPI KORUR" kolu tek başına 3,0 sn; bellek %88-90'da ve tam pakette 31,0 sn sürüp genel 30 sn sınırında
 * düştü (HARİTA HRT-19 kapanışı Kanban doğrulayıcıda buna takıldı). Düşen kol `finally`ye varamadığı için canlı `scripts/` altında
 * `zz-*-gecici.*` artıkları da kalıyordu (ana ağaçta görüldü).
 * ⛔GENEL SINIR YÜKSELTİLMEDİ (gerçek askıyı gizler); süre yalnız süreç koşturan bu iki bloğa verilir. Emsal: ana-agac-tazelik.test.ts GIT_SURE.
 */
const SUREC_SURE = 120_000

describe('INV-ARAC-1..3: arac envanteri gercekle esit, sahipli ve taze', { timeout: SUREC_SURE }, () => {
  it('betik ve envanter belgesi VAR (kapi KOR kosmasin)', () => {
    expect(fs.existsSync(BETIK), 'kapi betigi yok — kapi hicbir sey olcmuyor ama yesil yanardi').toBe(true)
    expect(fs.existsSync(path.join(KOK, GERCEK_ENVANTER)), 'envanter belgesi yok').toBe(true)
  })

  /**
   * ⭐BELGE YAPISI SAĞLAM — 2026-09-14'te SAHADA ölçülen bir boşluk.
   *
   * #1185 (REC-327, alt-ajan) belgenin BİRİNCİ SATIRINA yedi tablo parçası yazdı ve
   * `# Araç Envanteri` başlığını o satırın SONUNA itti. Satır 1968 bayta çıktı. Üç kapı
   * kolu da (INV-ARAC-1..3) 17/17 YEŞİL kaldı, çünkü hepsi `### 3.x` bölümlerinin İÇİNİ
   * ölçüyor — belgenin GÖVDESİNE bakan hiçbir kol yoktu.
   *
   * Üretici bunu yapamaz (satırı daima başlık genişliğine tamamlar, `durumuDegistir`
   * hücre sayısı yetmezse satıra DOKUNMAZ ve yazma indeksleri ayrıştırılmış tablo
   * aralığından gelir) — yani bu bir ELLE düzenleme kazasıydı. Kapının işi kazanın
   * KİM yaptığını değil, BELGENİN BOZULDUĞUNU yakalamaktır.
   *
   * İki şey ölçülür: (a) ilk satır gerçekten başlık mı, (b) her `|` satırı GERÇEK bir
   * tabloya mı ait.
   *
   * ⚠(b)'nin ilk yazımı yanlıştı ve bunu yazarken ölçtüm: "`|` ile başlayan satırı muaf
   * tut, gerisinde boru arayan" bir ölçüt kurmuştum — oysa asıl arıza satırı `|` İLE
   * BAŞLIYORDU, yani kolum tam olarak yakalaması gereken şeyi muaf tutuyordu. Doğru
   * ölçüt: ardışık `|` satırları bir ÖBEK sayılır ve her öbeğin İKİNCİ satırı markdown
   * ayraç satırı (`|---|---|`) olmalıdır. Belgenin başına düşen tek satırlık bir enkaz
   * öbeğinin ayracı yoktur ve bu ölçütten KAÇAMAZ.
   */
  it('BELGE YAPISI SAGLAM: ilk satir baslik ve her tablo satiri gercek bir tabloya ait', () => {
    const satirlar = fs.readFileSync(path.join(KOK, GERCEK_ENVANTER), 'utf8').split(/\r?\n/)

    expect(satirlar[0], 'Belgenin ilk satiri `# Arac Envanteri` basligi OLMALI.').toMatch(
      /^# Araç Envanteri/,
    )

    expect(enkazObekleri(satirlar), enkazMesaji(enkazObekleri(satirlar))).toEqual([])
  })

  it('SABOTAJ 4 — bozuk belge basi BELGE YAPISI kolunu KIRMIZI yapar (FIKSTUR)', () => {
    // Kol kendi ölçütünü kanıtlar: gerçek arızanın ta kendisi taklit edilir — hücreler
    // belgenin BİRİNCİ satırına yığılır ve başlık o satırın SONUNA itilir.
    const bozukSatirlar = (() => {
      const s = fs.readFileSync(path.join(KOK, GERCEK_ENVANTER), 'utf8').split(/\r?\n/)
      s[0] = '| a | KAYIP (onceki: X) | b |' + s[0]
      return s
    })()

    expect(bozukSatirlar[0], 'fikstur gercekten bozuk olmali').not.toMatch(/^# Araç Envanteri/)
    expect(
      enkazObekleri(bozukSatirlar),
      'SABOTAJ TUTMADI: belgenin basina yigilan hucreler enkaz sayilmadi — kol KOR.',
    ).not.toEqual([])
  })

  // ───────────────────────────────────────────────────────────────────────────
  // INV-ARAC-1 — evren eşitliği
  // ───────────────────────────────────────────────────────────────────────────

  it('INV-ARAC-1: dosya sistemi ile envanter arasinda fark 0', () => {
    const r = kostur(['--bugun', '2026-09-07'])
    expect(
      r.kod,
      'Envanter ile disk ayrismis. Cetvel AXIOM 1: envantere yazilmayan arac YOKTUR.\n' +
        'Onarim: node scripts/hijyen/arac-envanteri.cjs --yaz\n' + r.stdout,
    ).toBe(0)
  })

  /**
   * ⭐ASIL SABOTAJ (emirdeki 1. kabul ölçütü). Bu kol düşerse kapının varlık sebebi ölmüştür:
   * yeni bir betik envantere yazılmadan PR'a girer ve hiçbir şey görmez.
   */
  it('SABOTAJ 1 — yeni betik envantere yazilmazsa INV-ARAC-1 KIRMIZI', () => {
    const depo = geciciDepo() // canlı ağaca yazılmaz (ARC-139)
    try {
      expect(kostur(['--bugun', '2026-09-07'], depo.kok).kod, 'temp depo tabana oturmadi').toBe(0)
      const sahte = path.join(depo.kok, 'scripts', 'zz-sabotaj-gecici.mjs')
      fs.writeFileSync(sahte, '// gecici sabotaj dosyasi (INV-ARAC-1 kolu)\n', 'utf8')
      // ⭐ARC-139 kanıtı: sabotaj dosyası ANDA canlı `scripts/` dizininde YOK (paralel tarayıcı görmez).
      expect(canliGeciciler(), 'sabotaj dosyasi CANLI agaca yazilmis (paralel tarayici testle ENOENT yarisi)').toEqual([])
      const r = kostur(['--bugun', '2026-09-07'], depo.kok)
      expect(r.kod, 'envantere YAZILMAMIS yeni betik kapidan GECTI — kapi fail-open').toBe(1)
      expect(r.stdout, 'kirmizi verdi ama SEBEBI yazmadi (okuyan neyi onaracagini bilemez)').toContain(
        'scripts/zz-sabotaj-gecici.mjs',
      )
      expect(r.stdout).toContain('INV-ARAC-1 KIRMIZI')
      // ⭐SABOTAJIN GERİ ALINDIĞI DA ÖLÇÜLÜR: temizlenmemiş sabotaj sonraki kolları kirletir.
      fs.unlinkSync(sahte)
      expect(kostur(['--bugun', '2026-09-07'], depo.kok).kod, 'sabotaj geri alindi ama kapi hala kirmizi').toBe(0)
    } finally {
      depo.temizle()
    }
    // Canlı ağaç hiç kirlenmedi.
    expect(fs.existsSync(path.join(KOK, 'scripts', 'zz-sabotaj-gecici.mjs')), 'canli agaca sabotaj dosyasi yazilmis').toBe(false)
  })

  /**
   * ⭐KİMLİK TUZAĞI — bu kapının en pahalı kusuru burada yaşardı.
   * Tablolar bölüm bölüm FARKLI biçimde yazılmış: §3.1/3.2/3.4 backtick'li TAM yol,
   * §3.5 backtick'li YALNIZ taban ad (`ci.yml`), §3.6 backtick'siz ve UZANTISIZ
   * (`3d-scene-lighting-research`), §3.3'te kimlik yol değil (Ad × Ağaç). Tek bir "yolu oku"
   * kuralı yazılsaydı §3.6'nin 67 satırı KAYIP + 67 dosya YENİ görünür, kapı ilk gününde
   * 134 sahte bulguyla gürültüye boğulur ve kapatılırdı (hafıza: olcut-keskin-ama-evren-yanlis).
   * Bu kol her bölümün GERÇEKTEN eşleştiğini ölçer — yani hiçbir bölüm "hepsi yeni" demiyor.
   */
  it('AYIRT EDER: her bolum kendi kimlik bicimiyle eslesiyor (hicbiri toptan YENI/KAYIP degil)', () => {
    const r = kostur(['--json', '--bugun', '2026-09-07'])
    const j = JSON.parse(r.stdout) as {
      bolumler: Array<{
        bolum: string
        tur: string
        envanterSatir: number
        uclasmisSatir: number
        fsAdet: number
      }>
    }
    expect(j.bolumler.length, 'alti bolumun hepsi ayristirilmadi').toBe(6)
    for (const b of j.bolumler) {
      expect(b.envanterSatir, `bolum ${b.bolum} (${b.tur}) HIC satir ayristirilamadi`).toBeGreaterThan(0)
      /**
       * ⭐DEĞİŞMEZ, TARİHÇE SATIRLARI DÜŞÜLEREK YAZILIR. İlk yazımda `envanterSatir === fsAdet`
       * demiştim; kol §3.2'de "142 satır ↔ 141 dosya" ile düştü. Sebep kimlik okuma DEĞİL:
       * KAYIP/SİLİNDİ satırı envanterde tarihçe olarak DURUR ama karşılığı diskte OLMAZ
       * (cetvel AXIOM 3). Düzeltilmemiş değişmez, doğru kapıyı yanlış yerde kızartıyordu.
       */
      expect(
        b.envanterSatir - b.uclasmisSatir,
        `bolum ${b.bolum} (${b.tur}): envanter ${b.envanterSatir} satir (${b.uclasmisSatir} tarihce), ` +
          `fs ${b.fsAdet} arac — kimlik bicimi yanlis okunuyor olabilir (backtick / uzanti / taban-ad farki)`,
      ).toBe(b.fsAdet)
    }
  })

  // ───────────────────────────────────────────────────────────────────────────
  // INV-ARAC-2 — sahip zorunlu (gerçek evren BOŞ → fikstür şart)
  // ───────────────────────────────────────────────────────────────────────────

  it('INV-ARAC-2: gercek belgede sahipsiz satir 0', () => {
    const r = kostur(['--bugun', '2026-09-07'])
    expect(r.stdout, 'sahipsiz satir bulundu').not.toContain('INV-ARAC-2 KIRMIZI')
  })

  it('SABOTAJ 2 — sahip alani bosaltilirsa INV-ARAC-2 KIRMIZI (FIKSTUR: gercek evren BOS)', () => {
    // `.claude/hooks/accumulate-edits.cjs` satirinin `sahip` hucresini bozuyoruz.
    const belge = fiksturBelgesi((m) =>
      m.replace(
        /(\| `\.claude\/hooks\/accumulate-edits\.cjs` \| hook \| [^|]*\| )ALTYAPI( \|)/,
        '$1sahipsiz$2',
      ),
    )
    // ⭐SABOTAJIN ETKİLİ OLDUĞU AYRICA ÖLÇÜLÜR: uygulanmayan sabotajın yeşili "kapı geçti"
    // diye okunur. Bugün bunu iki kez yaşadım (etkisiz sabotaj "geçti" sayıldı).
    expect(fs.readFileSync(belge, 'utf8'), 'SABOTAJ UYGULANMADI — bu kol hicbir sey olcmuyor').toContain(
      '| sahipsiz |',
    )
    const r = kostur(['--envanter', belge, '--bugun', '2026-09-07'])
    expect(r.kod, '"sahipsiz" degeri kapidan GECTI — cetvel AXIOM 2 ihlali gorulmuyor').toBe(1)
    expect(r.stdout).toContain('INV-ARAC-2 KIRMIZI')
    expect(r.stdout, 'hangi satir oldugu yazilmadi').toContain('.claude/hooks/accumulate-edits.cjs')
  })

  // ───────────────────────────────────────────────────────────────────────────
  // INV-ARAC-3 — ölü aday tazeliği (gerçek evren BOŞ → fikstür şart)
  // ───────────────────────────────────────────────────────────────────────────

  it('INV-ARAC-3: gercek belgede bayat OLU-ADAY yok', () => {
    const r = kostur([])
    expect(r.stdout, 'bayat olu aday bulundu').not.toContain('INV-ARAC-3 KIRMIZI')
  })

  it('SABOTAJ 3 — 14 gunden eski OLU-ADAY satiri INV-ARAC-3 KIRMIZI (FIKSTUR)', () => {
    const belge = fiksturBelgesi((m) =>
      m.replace(
        // §3.1 satırı 8 sütun: yol | tur | ne_yapar | sahip | tetik | kanıt | kapı | durum
        // → `durum`dan önce ALTI hücre var. İlk yazımda {5} demiştim ve sabotaj UYGULANMADI;
        // "sabotaj uygulandı mı" kolu olmasaydı bu, sessizce YEŞİL bir sahte kanıt olurdu.
        /(\| `\.claude\/hooks\/board-release\.cjs` \|(?:[^|]*\|){6} )KAL( \|)/,
        '$1OLU-ADAY 2026-08-01$2',
      ),
    )
    expect(fs.readFileSync(belge, 'utf8'), 'SABOTAJ UYGULANMADI — kol hicbir sey olcmuyor').toContain(
      'OLU-ADAY 2026-08-01',
    )
    const r = kostur(['--envanter', belge, '--bugun', '2026-09-07'])
    expect(r.kod, '37 gunluk OLU-ADAY kapidan GECTI').toBe(1)
    expect(r.stdout).toContain('INV-ARAC-3 KIRMIZI')
    expect(r.stdout, 'yas yazilmadi — okuyan sayinin nereden geldigini goremez').toMatch(/3[0-9] gun/)
  })

  /**
   * ⭐AYIRT ETME KOLU: aynı satır TAZE tarihle kırmızı VERMEMELİ. Yoksa ölçüt "OLU-ADAY
   * kelimesi var mı"ya çöker ve her ölü aday, daha o gün yazılmışken kapıyı kızartır —
   * takvimle kızaran kapı (hafıza: takvimle-kirmiziya-donen-kapi).
   */
  it('AYIRT EDER: TAZE OLU-ADAY (2 gunluk) kirmizi VERMEZ', () => {
    const belge = fiksturBelgesi((m) =>
      m.replace(
        // §3.1 satırı 8 sütun: yol | tur | ne_yapar | sahip | tetik | kanıt | kapı | durum
        // → `durum`dan önce ALTI hücre var. İlk yazımda {5} demiştim ve sabotaj UYGULANMADI;
        // "sabotaj uygulandı mı" kolu olmasaydı bu, sessizce YEŞİL bir sahte kanıt olurdu.
        /(\| `\.claude\/hooks\/board-release\.cjs` \|(?:[^|]*\|){6} )KAL( \|)/,
        '$1OLU-ADAY 2026-09-05$2',
      ),
    )
    expect(fs.readFileSync(belge, 'utf8')).toContain('OLU-ADAY 2026-09-05')
    const r = kostur(['--envanter', belge, '--bugun', '2026-09-07'])
    expect(r.stdout, 'iki gunluk olu aday BAYAT sayildi — olcut tarihi degil kelimeyi okuyor').not.toContain(
      'INV-ARAC-3 KIRMIZI',
    )
    expect(r.kod, 'taze olu aday kapiyi kizartti').toBe(0)
  })

  // ───────────────────────────────────────────────────────────────────────────
  // FAIL-CLOSED — "ölçemedim" asla "geçti" değildir
  // ───────────────────────────────────────────────────────────────────────────

  it('FAIL-CLOSED: envanter belgesi YOKSA kapi KIRMIZI (cikis 2), sessizce gecmez', () => {
    const yok = path.join(os.tmpdir(), 'inv-arac-boyle-bir-belge-yok', 'arac-envanteri-2026-09-07.md')
    const r = kostur(['--envanter', yok, '--bugun', '2026-09-07'])
    expect(r.kod, 'belge yokken kapi GECTI — olcemedigi hal "fark yok" diye okundu').toBe(2)
    expect(r.stderr).toContain('OLCULEMEDI')
  })

  it('FAIL-CLOSED: tablo bozulursa (ayrac satiri silinirse) kapi KIRMIZI', () => {
    /**
     * ⭐BELGE CRLF'Lİ. İlk yazımda deseni `\n|---|...|\n` diye yazmıştım ve HİÇBİR ŞEY
     * eşleşmedi: dosyada satır sonu `\r\n`. Sabotaj uygulanmadığı için kapı doğal olarak
     * yeşil kaldı ve kol "kapı fail-open" diye kırmızı verdi — yani hata kapıda değil
     * sabotajdaydı. Ders (bugün üçüncü kez): ETKİSİZ SABOTAJIN YEŞİLİ, KAPININ GEÇMESİ
     * DEĞİLDİR; o yüzden aşağıda sabotajın uygulandığı AYRICA ölçülüyor.
     */
    const ayrac = /\r?\n\|---\|---\|---\|---\|---\|---\|---\|---\|\r?\n/
    const sayHepsi = /\r?\n\|---\|---\|---\|---\|---\|---\|---\|---\|\r?\n/g
    const kaynak = fs.readFileSync(path.join(KOK, GERCEK_ENVANTER), 'utf8')
    const onceAdet = (kaynak.match(sayHepsi) || []).length
    const belge = fiksturBelgesi((m) => m.replace(ayrac, '\n'))
    const sonraAdet = (fs.readFileSync(belge, 'utf8').match(sayHepsi) || []).length
    /**
     * ⭐SABOTAJIN ETKİSİ SAYIYLA ÖLÇÜLÜR, VARLIK/YOKLUK'LA DEĞİL. İlk yazımda "artık hiç
     * 8 sütunlu ayraç kalmadı" diye ölçmüştüm ve kol düştü — oysa sabotaj UYGULANMIŞTI:
     * belgede iki tane 8 sütunlu ayraç var (§3.1 ve §6 sayım tablosu), `replace` ilkini
     * siliyor, ikincisi duruyordu. Ölçütüm sabotajı değil belgenin başka bir yerini
     * ölçüyordu — "ölçüt keskin, evren yanlış"ın küçük bir yüzü, kendi testimde.
     */
    expect(onceAdet, 'kaynak belgede 8 sutunlu ayrac YOK — kol bos evrende kosuyor').toBeGreaterThan(0)
    expect(sonraAdet, 'SABOTAJ UYGULANMADI — ayrac satiri sayisi degismedi').toBe(onceAdet - 1)
    const r = kostur(['--envanter', belge, '--bugun', '2026-09-07'])
    expect(r.kod, 'ayristirilamayan tablo kapidan GECTI').toBe(2)
    expect(r.stderr).toContain('OLCULEMEDI')
  })

  // ───────────────────────────────────────────────────────────────────────────
  // YAZMA KİPİ — kabul ölçütü: elle yazılan alanlar KAYBOLMUYOR
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * ⭐EMRIN 2. KABUL ÖLÇÜTÜ: "envanter betikten yeniden üretildiğinde OPS'un elle yazdığı
   * alanlar kaybolmuyor (diff 0)". Bunu sağlayan tasarım kararı: betik satırları ayrıştırıp
   * GERİ YAZMAZ; dokunmadığı satırın metnine hiç dokunmaz. Ayrıştır-ve-geri-yaz tasarımı
   * italik notları (`OPS *(devir adayı: URUN)*`), kaçışlı boruları ve hizalamayı sessizce yer.
   */
  it('YAZMA KIPI IDEMPOTENT: fark 0 iken --yaz belgeyi BIR BAYT degistirmez', () => {
    const belge = fiksturBelgesi((m) => m)
    const once = fs.readFileSync(belge, 'utf8')
    const r = kostur(['--yaz', '--envanter', belge])
    expect(r.kod).toBe(0)
    expect(r.stdout).toContain('fark YOK')
    expect(fs.readFileSync(belge, 'utf8'), 'fark yokken belge degisti — diff 0 vaadi bozuldu').toBe(once)
  })

  it('YAZMA KIPI KORUR: yeni satir eklenirken MEVCUT satirlar bayt bayt ayni kalir', () => {
    const belge = fiksturBelgesi((m) => m)
    const oncekiSatirlar = fs.readFileSync(belge, 'utf8').split(/\r?\n/)
    /**
     * ⛔UZANTI `.ps1`, VE BU BİR TERCİH DEĞİL ZORUNLULUK — ÖLÇÜLDÜ (2026-09-15, REC-336 adım 3).
     *
     * Bu kol, üreticinin YENİ bir araç görmesi için canlı `scripts/` dizinine gerçek bir dosya
     * yazmak zorunda (üretici `scripts` kökünü sabit tarıyor, fikstür kökü almıyor). Dosya
     * `.mjs` iken **kardeş bir kapıyı rastgele düşürüyordu:**
     * `render-revalidation-contract.test.ts` modül yüklenirken
     * `import.meta.glob('/scripts/**\/*.{js,mjs,cjs,ts,json,txt,sql}', {eager:true})` çalıştırıyor.
     * İki dosya aynı koşumda paralel gidince glob geçici dosyayı LİSTEDE görüyor, okumaya
     * geldiğinde dosya `finally` ile silinmiş oluyor → `ENOENT` → o paket HİÇ toplanamıyor
     * (0 test) ve koşum kırmızı. Sıraya bağlı olduğu için bazen geçiyor: yani KIRILGAN bir kapı.
     *
     * ⭐NİÇİN UZANTI ÇÖZÜYOR: üretici `.cjs .mjs .js .py .ps1 .sh .ts` tarıyor; kardeş kapının
     * globu `.ps1` İÇERMİYOR. Yani dosya üretici için hâlâ "yeni araç", kardeş kapı için hiç
     * yok. Kolun ölçtüğü şey değişmedi, yalnız çakışma kalktı.
     *
     * ⚠KIRILGAN KAPI, OLMAYAN KAPIDAN KÖTÜDÜR: rastgele kırmızı, ekibi "bir daha koştur"
     * alışkanlığına iter ve o alışkanlık gerçek kırmızıyı da yutar.
     */
    // ARC-139: bu kol CANLI ağaçta `.ps1` ile KALDI, bilerek: satırların bayt bayt korunduğunu ölçüyor ve temp depoda gerçek
    // satırların çoğu dosyası olmadığı için KAYIP'a döner (korunma ölçülemez). Yarışı çıkaran `.mjs` kolları (SABOTAJ 1,
    // HUKUM) temp depoya taşındı; bu kolun uzantısı kardeş tarayıcıların globunda yok (yukarıdaki ölçüm).
    const sahte = path.join(KOK, 'scripts', 'zz-koruma-gecici.ps1')
    fs.writeFileSync(sahte, '// gecici koruma kolu dosyasi\n', 'utf8')
    try {
      const r = kostur(['--yaz', '--envanter', belge])
      expect(r.kod).toBe(0)
      const sonrakiSatirlar = fs.readFileSync(belge, 'utf8').split(/\r?\n/)
      expect(sonrakiSatirlar.length, 'yeni satir EKLENMEDI — yazma kipi calismiyor').toBeGreaterThan(
        oncekiSatirlar.length,
      )
      // Elle yazilan zengin alanlar (italik devir notu) aynen duruyor mu?
      const sonrakiMetin = sonrakiSatirlar.join('\n')
      const ornekler = oncekiSatirlar.filter((s) => s.includes('*(devir adayı:')).slice(0, 20)
      expect(ornekler.length, 'fikstur "devir adayi" satiri icermiyor — kol bos evrende').toBeGreaterThan(0)
      for (const s of ornekler) {
        expect(sonrakiMetin, 'elle yazilan italik devir notu KAYBOLDU: ' + s.slice(0, 80)).toContain(s)
      }
    } finally {
      fs.unlinkSync(sahte)
    }
  })

  /**
   * ⛔BETİK HÜKÜM VERMEZ. Cetvel AXIOM 3'e göre KAL/OLU-ADAY/KARANTINA hükmü insanındır;
   * betik yalnız gözlemi (`YENI`) yazar. Bu kol düşerse betik sessizce karar veren bir şeye
   * dönüşmüştür ve envanterin "insan hükmeder" ilkesi ölmüştür.
   */
  it('BETIK HUKUM VERMEZ: eklenen satirin durumu daima YENI', () => {
    const belge = fiksturBelgesi((m) => m)
    const depo = geciciDepo() // canlı ağaca yazılmaz (ARC-139: paralel tarayıcı testle ENOENT yarışı)
    const sahte = path.join(depo.kok, 'scripts', 'zz-hukum-gecici.mjs')
    fs.writeFileSync(sahte, '// gecici hukum kolu dosyasi\n', 'utf8')
    try {
      expect(canliGeciciler(), 'hukum kolu dosyasi CANLI agaca yazilmis').toEqual([])
      kostur(['--yaz', '--envanter', belge], depo.kok)
      const satir = fs
        .readFileSync(belge, 'utf8')
        .split(/\r?\n/)
        .find((s) => s.includes('zz-hukum-gecici.mjs'))
      expect(satir, 'yeni satir eklenmedi').toBeTruthy()
      expect(satir, 'betik KAL/OLU-ADAY gibi bir HUKUM yazdi — karar insanin').toMatch(/\|\s*YENI\s*\|$/)
      expect(satir, '"olcemedim" yerine "yok" yazilmis — olculmemis yokluk iddia ediliyor').toContain(
        'olculemedi',
      )
    } finally {
      depo.temizle()
    }
  })

  /**
   * ARC-442: paralel PR'lar aynı tablonun SON satırının altına ekleyip çakışıyordu. Yeni satır aynı klasördeki alfabetik komşusunun
   * altına girer; sıra adından bağımsız olarak iki yeni satır aynı yere düşmez ve belge sırası kararlıdır.
   */
  it('ARC-442: yeni satırlar tablonun sonuna değil aynı klasördeki alfabetik komşunun altına girer (çakışmasız ekleme)', () => {
    const belge = fiksturBelgesi((m) => m)
    const depo = geciciDepo()
    const a = path.join(depo.kok, 'scripts', 'dd-sira-b-gecici.mjs')
    const b = path.join(depo.kok, 'scripts', 'dd-sira-a-gecici.mjs')
    fs.writeFileSync(a, '// gecici\n', 'utf8')
    fs.writeFileSync(b, '// gecici\n', 'utf8')
    try {
      kostur(['--yaz', '--envanter', belge], depo.kok)
      const satirlar = fs.readFileSync(belge, 'utf8').split(/\r?\n/)
      const ia = satirlar.findIndex((s) => s.includes('scripts/dd-sira-a-gecici.mjs'))
      const ib = satirlar.findIndex((s) => s.includes('scripts/dd-sira-b-gecici.mjs'))
      expect(ia, 'yeni satir eklenmedi').toBeGreaterThan(0)
      expect(ib, 'ikinci yeni satir eklenmedi').toBe(ia + 1) // a, b alfabetik ve bitişik
      const yol = (s: string) => /`(scripts\/[^`/]+)`/.exec(s)?.[1] ?? ''
      const onceki = yol(satirlar[ia - 1])
      expect(onceki, 'komsu satir scripts/ kokunden bir betik degil (sona eklenmis olabilir)').not.toBe('')
      expect(onceki.toLowerCase() <= 'scripts/dd-sira-a-gecici.mjs', 'alfabetik komsunun ALTINA girmedi').toBe(true)
      expect(satirlar[ib + 1].trimStart().startsWith('|'), 'satir tablonun SONUNA eklenmis (eski davranis)').toBe(true)
    } finally {
      depo.temizle()
    }
  })

  /**
   * ⭐ANILMAK ≠ ÇAĞRILMAK. `tetik` sütunu bir denetim belgesindeki ANMAYI çağıran sayarsa,
   * ölü betik "çağıranı var" görünür ve kapı fail-open olur. İlk yazımda tam bunu yapıyordu:
   * `scripts/db/migrations/*.ts` satırları `docs/audits/vibe-coding-...md` dosyasını çağıran
   * gösteriyordu. Hüküm `cagiran-yok` kalmalı, anma yanına BİLGİ olarak yazılmalı.
   */
  it('AYIRT EDER: denetim belgesindeki ANMA cagiran sayilmaz', () => {
    const req = createRequire(import.meta.url)
    const mod = req(BETIK) as { cagiranSinifi: (y: string) => string }
    const f = mod.cagiranSinifi
    expect(f('docs/audits/vibe-coding-20-madde-denetimi-2026-08-13.md'), 'denetim belgesi cagiran sayildi').toBe(
      'anma',
    )
    expect(f('docs/plans/rec168-migration-taslagi-2026-09-06.md')).toBe('anma')
    expect(f('registry/P04/plan.json')).toBe('anma')
    // Gerçek çağıran kanalları (cetvel AXIOM 3) anma sayılmamalı — ölçüt ters yöne kaymasın.
    expect(f('package.json'), 'package.json anma sayildi — gercek cagiran kanali kor kaldi').toBe('cagiran')
    expect(f('.github/workflows/ci.yml')).toBe('cagiran')
    expect(f('.claude/settings.json')).toBe('cagiran')
    expect(f('docs/standards/arac-envanteri-standard.md')).toBe('cagiran')
    expect(f('scripts/hijyen/merge-ritueli.cjs')).toBe('cagiran')
  })

  /**
   * ⛔KAPI AĞA VE DEPO DIŞINA ÇIKMAZ. Pano JSONL (`C:/tmp/venthub-board`) ve
   * `gh workflow list` bilerek kapsam dışı: ilki CI'da yok, ikincisi ağ ister. Kapı onlara
   * bağlanırsa CI'da sessizce "iz yok" der ve makineye bağlanır — bugün defter-bayatlık
   * kancasında tam bu yüzden üç kol kırmızı verdi.
   */
  it('KAPI AGA CIKMAZ ve PANOYA BAKMAZ (kaynak taramasi)', () => {
    const kaynak = fs.readFileSync(BETIK, 'utf8')
    const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(kod, 'kapi ag istegi yapiyor — konformans testi aga cikamaz').not.toMatch(/\bfetch\s*\(|https?:\/\//)
    expect(kod, "kapi pano dizinine bakiyor — CI'da o dizin YOK, kapi makineye baglanir").not.toMatch(
      /venthub-board|VENTHUB_BOARD_DIR/,
    )
    expect(kod, 'kapi `gh` cagiriyor — ag ve kimlik gerektirir').not.toMatch(/['"]gh['"]/)
  })

  it('CIKTI DETERMINISTIK: ayni agacta iki kosum ayni ciktiyi verir', () => {
    const a = kostur(['--json', '--bugun', '2026-09-07']).stdout
    const b = kostur(['--json', '--bugun', '2026-09-07']).stdout
    expect(b, 'ciktida zaman damgasi ya da sirasiz kume olabilir').toBe(a)
  })
})

/**
 * INV-ARAC-4 — SERIT KORUMASI (ARC-146, 16 Ekim). Envanter belgesi ARAC seridinin dosyasidir; GEO-SEO kendi
 * worktree'sinde `--yaz` kosunca o dosyayi degistirdi (bash-write-audit alarmi, kapi geri almayi reddetti).
 * Kural: `--yaz` VARSAYILAN hedefe yalniz ARAC penceresinin agacinda yazar; baska agacta ya da pencere disinda
 * ACIK `--envanter <yol>` gerekir. Rol `VENTHUB_PENCERE_AGENT` ile sabitlenir (testler gercek worktree'den bagimsiz).
 *
 * ⛔Reddeden kollar gercek belgeye YAZMAZ (reddedilmezse bile bayt karsilastirmasi yakalar); "ARAC yazar" kolu
 * saf fonksiyonla sinanir (surec kolu canli belgeye yazma riski tasirdi).
 */
describe('INV-ARAC-4: --yaz varsayilan hedefe yalniz ARAC agacinda yazar', { timeout: SUREC_SURE }, () => {
  const yazma = (rol: string, args: string[] = ['--yaz']): Cikti => kostur(args, { VENTHUB_PENCERE_AGENT: rol })
  const gercekBayt = (): string => fs.readFileSync(path.join(KOK, GERCEK_ENVANTER), 'utf8')

  it('KARAR TABLOSU: ARAC serbest · baska rol/pencere disi RED · acik hedef herkese serbest', () => {
    const { yazimaIzinliMi } = createRequire(import.meta.url)(BETIK) as {
      yazimaIzinliMi: (g: { verilen: string | null; rol: string }) => { izin: boolean; sebep: string }
    }
    expect(yazimaIzinliMi({ verilen: null, rol: 'ARAC' }).izin).toBe(true)
    expect(yazimaIzinliMi({ verilen: null, rol: 'GEO-SEO' }).izin, 'baska seridin agaci yazdi').toBe(false)
    expect(yazimaIzinliMi({ verilen: null, rol: '' }).izin, 'kimligi olculemeyen "ARAC" sayildi').toBe(false)
    expect(yazimaIzinliMi({ verilen: 'x/y.md', rol: 'GEO-SEO' }).izin, 'acik hedef serbest olmali').toBe(true)
    expect(yazimaIzinliMi({ verilen: null, rol: 'GEO-SEO' }).sebep).toContain('GEO-SEO')
  })

  it('SABOTAJ — baska seridin agacinda varsayilan --yaz: cikis 2, hicbir sey yazilmaz, belge BAYT ayni', () => {
    const once = gercekBayt()
    const r = yazma('geo-seo-pencere')
    expect(r.kod, 'baska seridin agacinda --yaz reddedilmedi').toBe(2)
    expect(r.stderr).toContain('REDDEDILDI')
    expect(r.stderr).toContain('GEO-SEO')
    expect(r.stderr, 'red mesaji "satiri kendi PR\'ina ekle" demiyor (ARC-149)').toContain("KENDI PR'ina ekle")
    expect(gercekBayt(), 'reddedilen --yaz yine de belgeyi degistirdi').toBe(once)
  })

  it('pencere olmayan kosu (rol yok) varsayilan hedefe yazamaz: fail-closed', () => {
    const once = gercekBayt()
    const r = yazma('')
    expect(r.kod).toBe(2)
    expect(r.stderr).toContain('taninmadi')
    expect(gercekBayt()).toBe(once)
  })

  it('ACIK HEDEFLE herkes yazabilir (bilincli secim): baska rol + --envanter fikstur → cikis 0', () => {
    const belge = fiksturBelgesi((m) => m)
    const r = yazma('geo-seo-pencere', ['--yaz', '--envanter', belge])
    expect(r.kod, r.stderr).toBe(0)
    expect(r.stdout).toContain('fark YOK')
  })

  it('--kontrol (varsayilan kip) rol sormaz: baska rol da OLCER', () => {
    const r = kostur(['--bugun', '2026-09-07'], { VENTHUB_PENCERE_AGENT: 'geo-seo-pencere' })
    expect(r.kod, r.stdout + r.stderr).toBe(0)
  })
})
