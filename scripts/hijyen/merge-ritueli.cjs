#!/usr/bin/env node
/**
 * MERGE RİTÜELİ — beş maddelik self-merge ölçümü (ALTYAPI, REC-131).
 *
 * NİÇİN VAR
 * =========
 * 2026-09-04'te bir PR'ın kapı tablosu *"9 kapı, düşen 0"* dedi ve bu YANLIŞTI: PR çakışmalı
 * (`DIRTY`) olduğu için birleşme ref'i üretilemiyordu, `ci` **hiç doğmamıştı** ve izleyici
 * yalnız Vercel kapılarını görüp "bitti" ilan etti. **Var olmayan kapı "bekleyen" görünmez** —
 * yani *"bekleyen 0"* tek başına bir bitiş ölçütü DEĞİLDİR. O gün merge edilseydi hiç
 * ölçülmemiş bir PR inecekti.
 *
 * Ritüel elle koşulurken bir kez daha kurtardı: izleyici yeşil dedikten SONRA PR yeniden
 * `DIRTY` olmuştu. Ama betik `scratchpad/`te yaşıyordu — **oturum ölür, araç ölür.** Filo
 * standardı olan bir ölçüm aracının repo dışında yaşaması, "kural yazmak kuralı uygulamak
 * değildir" sınıfının araç tarafıdır.
 *
 * NİÇİN BETİK, NİÇİN "DİKKAT ET" DEĞİL
 * ====================================
 * Beş maddeyi hatırlamaya bırakmak, kuralı İNSANA gömmektir. Ev dersi (URUN, 2026-09-04):
 * *"beyan hatırlanması gereken bir şey, `git -C` hatırlanmayan bir şey."* Sırayı ben
 * hatırlamıyorum — araç soruyor.
 *
 * ⭐BEKLENEN KAPI KÜMESİ ELLE YAZILMAZ, TÜRETİLİR — ama NAİF türetme çalışmaz
 * ==========================================================================
 * Ölçüldü (2026-09-04): `pull_request` tetikli **9** workflow'da **18** job var, ama PR
 * #965'te gerçekten doğan kapı **9** (ikisi Vercel, yani hiçbir workflow dosyasında YOK).
 * "Tüm job'ları bekle" demek 18 kapı beklemek, 7'sini görmek ve **her koşuda yanlış alarm**
 * vermektir. Yanlış alarm veren kapı, bir süre sonra OKUNMAYAN kapıdır (§25).
 *
 * Bu yüzden türetilen küme "tüm job'lar" değil **ZORUNLU ÇEKİRDEK**. Bir job çekirdektedir ⇔
 *   · workflow `on.pull_request` ile tetiklenir, VE
 *   · `types:` ya hiç yok ya `synchronize` içerir — yoksa job yalnız PR AÇILIŞINDA doğar
 *     (ölçüldü: `auto-label` `[opened, edited]`, `auto-reviewer` `[opened]`), VE
 *   · `paths:`/`paths-ignore:` süzgeci YOK — varsa ilgisiz bir PR'da doğmaması DOĞRUdur
 *     (ölçüldü: `rls-guard`, `edge-shared-input-drift`), VE
 *   · job'da `if:` YOK — koşullu job `skipping` kovasına düşer ve **`skipping` düşen değildir**
 *     (ölçüldü: `gemini-dispatch`in 7 job'u — 2026-09-17 REC-353 ile silindi —, `db-advisor`ın 2 job'u).
 *
 * Bu kriterle türetilen küme PR #965'te doğan workflow kapılarının TAM OLARAK aynısı çıktı.
 *
 * ⚠KAPSAM SINIRI, ADIYLA (§21: kabul edilen boşluk SESSİZ olamaz)
 * ===============================================================
 *   · **Harici kapılar türetilemez** — entegrasyondur, hiçbir workflow dosyasında yoktur.
 *     Çekirdeğe KONMAZ; görüldüğü hâlde düşerse madde 3 onları sayar. TEK İSTİSNA:
 *     `EMEKLI_HARICI_KAPILAR` (tam ad; 15 Kasım 2026'dan beri Vercel, ALT-199) sayımdan çıkar ama
 *     detayda görünür kalır; işlevi `İmaj derle` + `ci` eşdeğeriyle korunur (madde 2).
 *   · **YAML düz regex ile okunur**, gerçek çözücüyle değil. Desteklenen biçimler ölçüldü:
 *     `types: [a, b]`, çok satırlı `types:` + `- a`, `paths:` blok, ve `on: pull_request`
 *     kısayolu. Bunların dışında bir biçim çıkarsa türetme O DOSYAYI atlamaz — `sinirlar`
 *     dizisine yazar ve çağıran bunu RAPOR EDER. Sessiz atlama yok.
 *   · Migration sayımı `origin/master...origin/<dal>` diff'inden okunur; PR dosya listesinden
 *     değil. İkisi ayrışırsa (ör. dal itilmemişse) madde 4 sha karşılaştırmasıyla yakalar.
 *
 * Yöneten cetvel: `docs/standards/fleet-mechanism-standard.md` §20 (self-merge ritüeli),
 * §21 (kabul edilen boşluk), §25 (gürültülü kapı okunmaz), §28 (`git -C`, konum).
 */

'use strict'

const { execFileSync, spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')

/** `skipping` DÜŞEN DEĞİLDİR: koşulu tutmayan ajan workflow'ları bu kovaya düşer ve onları
 *  düşen saymak günde altı yanlış alarm okutturdu (2026-09-03 ölçümü). */
const DUSEN_KOVALARI = ['fail']
const BEKLEYEN_KOVALARI = ['pending']

/**
 * ⭐EMEKLİ HARİCİ KAPILAR (ALT-199, OPS onaylı DEĞİŞİM — gevşetme değil).
 * 15 Kasım 2026'da site DigitalOcean + Coolify'a taşındı; Vercel hesabı engelli, her PR'da commit durumu
 * `Vercel: failure — Account is blocked` düşüyor (16 Kasım ölçümü, #2571: 19 kapı SUCCESS/SKIPPED, yalnız Vercel
 * failure, mergeStateStatus=UNSTABLE). Bu kapı artık kod hakkında HİÇBİR ŞEY söylemez.
 *
 * KURAL: yalnız TAM AD eşleşmesi (alt dize/regex YOK) ve yalnız bu listedeki adlar; liste dışı hiçbir harici kapı
 * muaf olmaz. Muaf kapı SESSİZ düşmez: madde 3 ve 4 detayında "emekli kapi sayilmadi: Vercel(fail)" görünür.
 * Listeye ad eklemek bilinçli güncelleme ister (ratchet: merge-ritueli.test.ts literal küme sayar).
 * Vercel'in işlevi (önizleme derlemesi kırık mı) kaldırılmadı, EŞDEĞERİNE devredildi: bkz. `imajKapisiTuret`.
 */
const EMEKLI_HARICI_KAPILAR = Object.freeze([
  Object.freeze({
    ad: 'Vercel',
    tarih: '2026-11-15',
    gerekce: 'Site Coolify\'a tasindi, Vercel hesabi engelli (Account is blocked); eslegi: ci + Imaj derle (ALT-187, ALT-199)',
  }),
  Object.freeze({
    ad: 'Vercel Preview Comments',
    tarih: '2026-11-15',
    gerekce: 'Vercel on izleme yorum entegrasyonu; ayni hesapla birlikte emekli (ALT-187, ALT-199)',
  }),
])

/** Tam ad eşleşmesi: `Set.has`. `includes`/regex KULLANILMAZ ('Vercel' içeren her ad muaf OLMAZ). */
const EMEKLI_AD_KUMESI = new Set(EMEKLI_HARICI_KAPILAR.map((k) => k.ad))
function emekliMi(ad) {
  return EMEKLI_AD_KUMESI.has(ad)
}

/**
 * ⭐TEK emeklilik ölçütü (madde 3 süzgeci, `emekliNot`, madde 4 `sorunlu.every` HEPSİ bunu kullanır).
 * Ad sahteciliği kapatıldı: bir Actions job'ına `name: Vercel` yazan workflow muaf OLMAZ. Gerçek harici Vercel
 * durumu canlıda `{name:'Vercel',bucket:'fail',event:'',workflow:''}` (16 Kasım ölçümü, #2571); Actions kapılarında
 * `workflow` dolu. KATI: yalnız `workflow === ''` (undefined/başka değer = muaf DEĞİL, fail-closed) VE tam ad.
 */
function emekliKapi(c) {
  return Boolean(c) && c.workflow === '' && emekliMi(c.name)
}

// ─────────────────────────────────────────────────────────────────────────────
// TÜRETME — saf: girdi bir DİZİN, çıktı kapı adları + adıyla yazılmış sınırlar.
// Saf olması fikstür kurulabilmesi içindir (§25): kol kendi workflow dizinini yazar.
// ─────────────────────────────────────────────────────────────────────────────

/** `on:` bloğunun gövdesini döndürür; `on: pull_request` kısayolunu da tanır. */
function onBlogu(metin) {
  const kisayol = /^on:[ \t]*(\S.*)$/m.exec(metin)
  if (kisayol) return { govde: kisayol[1], kisayolMu: true }
  const blok = /^on:[ \t]*\r?\n([\s\S]*?)(?=^\S)/m.exec(metin)
  return { govde: blok ? blok[1] : '', kisayolMu: false }
}

/** `pull_request:` alt bloğu — kendisinden daha girintili satırlar. */
function pullRequestBlogu(onGovde) {
  const bas = /^([ \t]*)pull_request:[ \t]*\r?\n?/m.exec(onGovde)
  if (!bas) return null
  const girinti = bas[1].length
  const satirlar = onGovde.slice(bas.index + bas[0].length).split(/\r?\n/)
  const govde = []
  for (const s of satirlar) {
    if (s.trim() === '') { govde.push(s); continue }
    const g = s.length - s.trimStart().length
    if (g <= girinti) break
    govde.push(s)
  }
  return govde.join('\n')
}

/**
 * ARC-466: iş içindeki `strategy.matrix` tek eksenli düz listeyi (`eksen: [1, 2, 3]` ya da `- değer` blok) çözer.
 * cur.matris: {eksen, degerler, cozulemez}. include/exclude/fromJSON/çok eksen/ifade = cozulemez (fail-closed).
 */
function matrisSatiri(cur, satir) {
  if (satir.trim() === '' || /^\s*#/.test(satir)) return
  const girinti = satir.length - satir.trimStart().length
  if (girinti <= 4) { cur.matrisIci = false; return }
  const mk = /^ {6}matrix:[ \t]*(.*)$/.exec(satir)
  if (mk) {
    cur.matris = { eksen: null, degerler: [], cozulemez: mk[1].trim() !== '' }
    cur.matrisIci = true
    cur.blokEksen = false
    return
  }
  if (girinti <= 6) { cur.matrisIci = false; return }
  if (!cur.matrisIci) return
  const m = cur.matris
  const temiz = (v) => v.trim().replace(/^['"]|['"]$/g, '')
  const eksen = /^ {8}([A-Za-z0-9_-]+):[ \t]*(.*?)[ \t]*$/.exec(satir)
  if (eksen) {
    cur.blokEksen = false
    if (m.eksen !== null || /^(include|exclude)$/.test(eksen[1])) { m.cozulemez = true; return }
    m.eksen = eksen[1]
    const v = eksen[2]
    if (v === '') { cur.blokEksen = true; return }
    const dz = /^\[(.*)\]$/.exec(v)
    if (!dz) { m.cozulemez = true; return }
    m.degerler = dz[1].split(',').map(temiz).filter((x) => x !== '')
    return
  }
  const oge = /^ {10}-[ \t]*(.+?)[ \t]*$/.exec(satir)
  if (oge && cur.blokEksen) { m.degerler.push(temiz(oge[1])); return }
  m.cozulemez = true // tanınmayan matris satırı: atlanmaz
}

/**
 * ARC-466: işin çalışma anında doğan kapı adlarını verir. Matris yoksa tek ad; çözülemezse ham ad + sinir.
 * @returns {{adlar:string[], sinir:string|null}}
 */
function isAdlari(j) {
  const ham = j.ad || j.id
  const m = j.matris
  if (!m) return { adlar: [ham], sinir: /\$\{\{/.test(ham) ? 'is adi ifade iceriyor: ' + ham : null }
  const bozuk = m.cozulemez || m.eksen === null || m.degerler.length === 0
  const adlar = bozuk ? [] : m.degerler.map((v) => {
    if (!j.ad) return j.id + ' (' + v + ')'
    return j.ad
      .replace(/\$\{\{\s*matrix\.([A-Za-z0-9_-]+)\s*\}\}/g, (t, e) => (e === m.eksen ? v : t))
      .replace(/\$\{\{\s*strategy\.job-total\s*\}\}/g, String(m.degerler.length))
  })
  if (bozuk || adlar.some((a) => /\$\{\{/.test(a))) {
    return { adlar: [ham], sinir: 'matris COZULEMEDI (' + j.id + '): include/exclude/fromJSON/cok eksen ya da bilinmeyen ifade' }
  }
  return { adlar, sinir: null }
}

/**
 * Bir workflow dosyasını çözer.
 * @returns {{tetikli:boolean, sychronizeVar:boolean, pathsVar:boolean, joblar:Array, sinir:string|null}}
 */
function workflowCoz(metin) {
  const { govde, kisayolMu } = onBlogu(metin)
  if (!/pull_request(?![_\w])/.test(govde)) {
    return { tetikli: false, sychronizeVar: false, pathsVar: false, joblar: [], sinir: null }
  }
  let sinir = null
  let synchronizeVar = true // `types` YOKSA tüm tipler ateşler → synchronize dahil
  let pathsVar = false

  if (!kisayolMu) {
    const pr = pullRequestBlogu(govde)
    if (pr === null) {
      sinir = 'pull_request adı `on:` içinde görüldü ama alt blok çözülemedi'
    } else {
      pathsVar = /^[ \t]*paths(-ignore)?:/m.test(pr)
      const tipSatiri = /^[ \t]*types:[ \t]*(.*)$/m.exec(pr)
      if (tipSatiri) {
        const satirIci = tipSatiri[1].trim()
        if (satirIci !== '') {
          // `types: [opened, synchronize]`
          synchronizeVar = /\bsynchronize\b/.test(satirIci)
        } else {
          // çok satırlı: `types:` + `  - opened`
          const kalan = pr.slice(tipSatiri.index + tipSatiri[0].length)
          const liste = []
          for (const s of kalan.split(/\r?\n/)) {
            const m = /^[ \t]*-[ \t]*(\S+)/.exec(s)
            if (m) { liste.push(m[1]); continue }
            if (s.trim() !== '') break
          }
          if (liste.length === 0) {
            sinir = '`types:` bulundu ama listesi çözülemedi — türetme bu dosyada KÖRDÜR'
            synchronizeVar = false // fail-closed: çözemediğim tipi "vardır" saymam
          } else {
            synchronizeVar = liste.includes('synchronize')
          }
        }
      }
    }
  }

  const joblar = []
  const jm = /^jobs:[ \t]*\r?\n([\s\S]*)/m.exec(metin)
  if (jm) {
    let cur = null
    for (const satir of jm[1].split(/\r?\n/)) {
      const id = /^ {2}([A-Za-z0-9_.-]+):[ \t]*$/.exec(satir)
      if (id) { cur = { id: id[1], ad: null, kosullu: false }; joblar.push(cur); continue }
      if (!cur) continue
      const ad = /^ {4}name:[ \t]*(.+?)[ \t]*$/.exec(satir)
      if (ad && cur.ad === null) { cur.ad = ad[1].replace(/^['"]|['"]$/g, ''); continue }
      if (/^ {4}if:/.test(satir)) { cur.kosullu = true; continue }
      matrisSatiri(cur, satir)
    }
  } else if (joblar.length === 0) {
    sinir = sinir || '`jobs:` bloğu bulunamadı'
  }

  return { tetikli: true, sychronizeVar: synchronizeVar, pathsVar, joblar, sinir }
}

/**
 * `.github/workflows` altından ZORUNLU ÇEKİRDEĞİ türetir.
 * @param {string} kok repo kökü
 * @returns {{kapilar:string[], sinirlar:string[], okunanDosya:number}}
 */
function turetCekirdek(kok) {
  const dizin = path.join(kok, '.github', 'workflows')
  let dosyalar = []
  try {
    dosyalar = fs.readdirSync(dizin).filter((f) => /\.ya?ml$/i.test(f)).sort()
  } catch (e) {
    return { kapilar: [], sinirlar: ['workflow dizini OKUNAMADI: ' + String(e.message).slice(0, 100)], okunanDosya: 0 }
  }
  return cekirdekCoz(dosyalar, (f) => fs.readFileSync(path.join(dizin, f), 'utf8'))
}

/**
 * ALT-201: çekirdek TABANDAN (origin/master) türetilir, PR ağacından DEĞİL. PR ağacından türetilince bir PR çekirdek
 * bir işi silerek/yeniden adlandırarak/`if:` ekleyerek çekirdeği küçültebilir ve küçülmüş çekirdekle yeşil alırdı
 * (ci.yml sınıflayıcısı bilerek tabandan okur; ritüel okumuyordu). Taban çekirdeği KALDIRILMIŞ bir iş tabloda
 * bulunmayacağı için madde 2 KIRMIZI verir: çekirdeği bilerek değiştiren PR OPS/ARAÇ yolundan (elle) geçer.
 * `listele()` tabandaki workflow dosya adlarını, `oku(ad)` bir dosyanın metnini verir; ikisi de HATA FIRLATIRSA
 * fail-closed: çekirdek BOŞ döner ve madde 2 "CEKIRDEK BOS" ile KIRMIZI olur.
 * @param {() => string[]} listele
 * @param {(ad:string) => string} oku
 */
function turetCekirdekTabandan(listele, oku) {
  let dosyalar
  try {
    dosyalar = listele().map((d) => String(d).split(/[\\/]/).pop()).filter((f) => /\.ya?ml$/i.test(f)).sort()
  } catch (e) {
    return { kapilar: [], sinirlar: ['taban (origin/master) workflow listesi OKUNAMADI: ' + String(e.message).slice(0, 100)], okunanDosya: 0 }
  }
  return cekirdekCoz(dosyalar, oku)
}

/** Ortak çözümleyici: dosya adları + metin okuyucudan çekirdek kapıları üretir. SAF (okuyucu dışarıdan). */
function cekirdekCoz(dosyalar, oku) {
  const kapilar = []
  const sinirlar = []
  for (const f of dosyalar) {
    let metin
    try {
      metin = oku(f)
    } catch (e) {
      sinirlar.push(f + ': okunamadi (' + String(e.message).slice(0, 60) + ')')
      continue
    }
    const c = workflowCoz(metin)
    if (c.sinir) sinirlar.push(f + ': ' + c.sinir)
    if (!c.tetikli) continue
    if (!c.sychronizeVar || c.pathsVar) continue
    for (const j of c.joblar) {
      if (j.kosullu) continue
      const r = isAdlari(j)
      if (r.sinir) sinirlar.push(f + ': ' + r.sinir)
      kapilar.push(...r.adlar)
    }
  }
  return { kapilar: [...new Set(kapilar)].sort(), sinirlar, okunanDosya: dosyalar.length }
}

/** Yayın imajı workflow'u (Vercel önizleme derlemesinin eşdeğeri). Yollar bu dosyadan TÜRETİLİR. */
const IMAJ_WORKFLOW_DOSYASI = 'yayin-imaji.yml'

/**
 * `yayin-imaji.yml` metninden imaj kapısını türetir. SAF.
 * @returns {{ad:string, yollar:string[]}|{hata:string}}
 */
function imajKapisiCoz(metin) {
  const { govde, kisayolMu } = onBlogu(metin)
  if (kisayolMu) return { hata: 'on: kisayol bicimi — paths: okunamaz' }
  const pr = pullRequestBlogu(govde)
  if (pr === null) return { hata: 'on.pull_request blogu bulunamadi' }
  const yollar = []
  const bas = /^[ \t]*paths:[ \t]*(.*)$/m.exec(pr)
  if (!bas) return { hata: 'on.pull_request.paths bulunamadi' }
  const satirIci = bas[1].trim()
  if (satirIci.startsWith('[')) {
    for (const p of satirIci.replace(/^\[|\]$/g, '').split(',')) {
      const t = p.trim().replace(/^['"]|['"]$/g, '')
      if (t) yollar.push(t)
    }
  } else {
    for (const s of pr.slice(bas.index + bas[0].length).split(/\r?\n/)) {
      const m = /^[ \t]*-[ \t]*(\S.*?)[ \t]*$/.exec(s)
      if (m) { yollar.push(m[1].replace(/^['"]|['"]$/g, '')); continue }
      // Yorum satırı listeyi KESMEZ (ALT-261 denetçi B2: liste içi yorum 7 yolun 3'ünü sessizce düşürüyordu).
      if (/^[ \t]*#/.test(s)) continue
      if (s.trim() !== '') break
    }
  }
  if (yollar.length === 0) return { hata: 'paths: listesi bos/cozulemedi' }
  // Desteklenmeyen glob karakteri fail-closed: yanlış eşleşen desen "imaj yolu değişmedi" diyip kapıyı düşürebilir.
  const desteksiz = yollar.find((p) => /^!|[?[{]/.test(p))
  if (desteksiz) return { hata: 'desteklenmeyen glob karakteri (? [ { ya da bas ! ) paths icinde: ' + desteksiz }
  const c = workflowCoz(metin)
  const is = c.joblar.find((j) => j.ad) || c.joblar[0]
  if (!is) return { hata: 'jobs: icinde job bulunamadi' }
  // Üst düzey workflow adı (gh pr checks `workflow` alanı: canlıda "Yayın İmajı (GHCR)", 16 Kasım #2571). Yoksa fail-closed.
  const wm = /^name:[ \t]*(\S.*?)[ \t]*\r?$/m.exec(metin)
  const workflow = wm ? wm[1].replace(/^['"]|['"]$/g, '') : ''
  if (!workflow) return { hata: 'ust duzey workflow `name:` bulunamadi' }
  return { ad: is.ad || is.id, workflow, yollar }
}

/**
 * Repo kökünden imaj kapısını türetir. Okunamaz/çözülemezse `null` + sınır (çağıran fail-closed KIRMIZI verir).
 * @param {string} kok repo kökü (`metinOku` verilmezse dosya buradan okunur)
 * @param {() => string} [metinOku] verilirse yayin-imaji.yml metnini bu işlev döndürür (CLI: tabandan `git show`)
 * @returns {{kapi:{ad:string,yollar:string[]}|null, sinir:string|null}}
 */
function imajKapisiTuret(kok, metinOku) {
  let metin
  try {
    // ⭐CLI `metinOku`yu TABANDAN (git show origin/master:...) verir: yollar PR'ın kendi ağacından okunsaydı PR, kendi
    // zorunlu kapısını `paths:` listesini daraltarak kaldırabilirdi. Varsayılan (enjeksiyon yok) kök altındaki dosyadır.
    metin = typeof metinOku === 'function'
      ? metinOku()
      : fs.readFileSync(path.join(kok, '.github', 'workflows', IMAJ_WORKFLOW_DOSYASI), 'utf8')
    if (typeof metin !== 'string' || metin.trim() === '') throw new Error('bos metin')
  } catch (e) {
    return { kapi: null, sinir: IMAJ_WORKFLOW_DOSYASI + ' OKUNAMADI: ' + String(e.message).slice(0, 80) }
  }
  const c = imajKapisiCoz(metin)
  if (c.hata) return { kapi: null, sinir: IMAJ_WORKFLOW_DOSYASI + ': ' + c.hata }
  return { kapi: c, sinir: null }
}

/** Basit glob → regex (`**`, `*`); düz yollar tam eşleşir. SAF. */
function yolDeseniEslesir(desen, yol) {
  const d = String(desen).replace(/\\/g, '/')
  const y = String(yol).replace(/\\/g, '/')
  // `**/` SIFIR dizin de eşler (GitHub gibi): `**/Dockerfile` ≙ `Dockerfile`, `a/**/b` ≙ `a/b`.
  const re = '^' + d.replace(/[.+^${}()|[\]\\?]/g, '\\$&')
    .replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*')
    .replace(/\u0001/g, '(?:.*/)?').replace(/\u0000/g, '.*') + '$'
  return new RegExp(re).test(y)
}

// ─────────────────────────────────────────────────────────────────────────────
// DEĞERLENDİRME — saf: ölçülmüş girdiler → beş madde. Ağ/disk YOK, fikstür kurulabilir.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @param {{pv:object|null, pvHata?:string, kapilar:Array<{name:string,bucket:string,workflow?:string}>|null,
 *          cekirdek:string[], uzakSha:string|null, migrationlar:string[]|null,
 *          mergeCommitSha:string|null}} girdi
 *   `mergeCommitSha`: REST'ten okunan `merge_commit_sha`. `null` = OKUNAMADI (fail-closed),
 *   `''` = GitHub üretmemiş. `gh pr view --json mergeCommit` bu ölçüm için KULLANILMAZ:
 *   açık PR'da her zaman null döner ve ayırt etmeyi bırakır.
 * @returns {{maddeler:Array<{no:number,ad:string,gecti:boolean,detay:string}>, kirmizi:number}}
 */
/** `--onay` metninin en kısa kabul uzunluğu. Sebep aşağıda, `onayGecerli` başlığında. */
const ONAY_ASGARI = 20

/**
 * ⭐ONAY GECERLILIGI — TEK UYGULAMA. Hem çekirdek hem CLI buradan sorar; iki yerde iki
 * eşik yazmak bu depoda ölçülmüş bir hata sınıfıdır ("aynı ölçüt iki uygulama").
 *
 * NİÇİN UZUNLUK EŞİĞİ: onay metni bir KANITTIR, bayrak değil. `--onay=ok` ya da `--onay=evet`
 * hiçbir şeyi kanıtlamaz — kimin, nerede, ne zaman dediğini taşımaz ve PR'a yazıldığında
 * okuyana hiçbir şey söylemez. 20 karakter, *"Recep · <yer> · <tarih>"* biçimindeki en kısa
 * gerçek alıntının altına düşmez. Eşik metnin DOĞRULUĞUNU ölçmez (ölçemez); yalnız
 * refleks-onayı pahalılaştırır: yazmak zorunda kalan, ne yazdığına bakar.
 */
function onayGecerli(ham) {
  if (ham === undefined || ham === null) return { gecerli: false, sebep: 'verilmedi', metin: '' }
  // Tek satıra indirilir: PR yorumuna "> " ile yazılan çok satırlı onayın 2. satırı çıplak kalır ve madde 7'nin bulgu/kapanış
  // işaretini taşıyabilir (denetçi, ARC-262).
  const metin = String(ham).replace(/\s*[\r\n\u2028\u2029]+\s*/g, ' ').trim()
  if (!metin) return { gecerli: false, sebep: 'BOS', metin: '' }
  if (metin.length < ONAY_ASGARI) {
    return {
      gecerli: false,
      metin,
      sebep: metin.length + ' karakter (asgari ' + ONAY_ASGARI + ') — onay bir KANIT olmali: ' +
        'kimin sozu, nerede, ne zaman',
    }
  }
  return { gecerli: true, sebep: '', metin }
}

function degerlendir(girdi) {
  const maddeler = []
  const ekle = (no, ad, gecti, detay) => maddeler.push({ no, ad, gecti, detay: detay || '' })

  // ÖLÇEMEMEK GEÇMEK DEĞİLDİR — PR okunamadıysa hepsi kırmızı, tek tek uydurulmaz.
  if (!girdi.pv) {
    ekle(0, 'PR OKUNDU', false,
      'pr view basarisiz: ' + (girdi.pvHata || 'sebep yok') +
      ' — OLCULEMEDI, "gecti" DEGIL (fail-closed)')
    return { maddeler, kirmizi: 1 }
  }
  const pv = girdi.pv

  // 1 — İKİ ölçüm: durum ETİKETİ (dolaylı) + birleşme sha'sının VARLIĞI (yapısal).
  // ⚠Niçin ikisi: §20'nin ölçümü, `gh pr view --json mergeCommit`in AÇIK PR'da HER ZAMAN
  // `null` döndüğünü gösterdi — o alana bakan biri her açık PR'ı "çakışık" sanır. Bugün
  // (2026-09-04) ölçüldü: açık PR #966'da `mergeCommit=null` ama REST `merge_commit_sha`
  // gerçek bir sha. Yani birleşme ref'inin varlığı YALNIZ REST'ten okunur; `mergeStateStatus`
  // ise ayırt ediyor (DIRTY→MERGEABLE geçişi aynı gün ölçüldü). İkisi ayrı eksen, ikisi de aranır.
  if (pv.mergeStateStatus === 'DIRTY') {
    ekle(1, 'BIRLESME REF\'I VAR', false,
      'PR CAKISMALI (mergeStateStatus=DIRTY). Birlesme ref\'i uretilemez -> kapilar DOGMAZ, ' +
      'kapi tablosu (yesil dahil) ANLAMSIZDIR. Cozum: taban-tazele.cjs, sonra it.')
  } else if (girdi.mergeCommitSha === null) {
    ekle(1, 'BIRLESME REF\'I VAR', false,
      'REST merge_commit_sha OKUNAMADI — olculemedi, "var" sayilmaz (fail-closed). ' +
      'Olcum: gh api repos/{owner}/{repo}/pulls/{n} -> merge_commit_sha')
  } else if (girdi.mergeCommitSha === '') {
    ekle(1, 'BIRLESME REF\'I VAR', false,
      'merge_commit_sha BOS — GitHub birlesme ref\'ini URETMEMIS. Kapilar planlanmaz; ' +
      'durum etiketi DIRTY olmasa bile bu hâlde merge SIFIR KAPIYLA yapilir.')
  } else {
    ekle(1, 'BIRLESME REF\'I VAR', true,
      'mergeStateStatus=' + pv.mergeStateStatus + ', merge_commit_sha=' +
      String(girdi.mergeCommitSha).slice(0, 8))
  }

  // 2 — türetilen çekirdeğin HER üyesi listede
  const kapilar = girdi.kapilar
  if (kapilar === null) {
    ekle(2, 'ZORUNLU CEKIRDEK LISTEDE', false, 'kapi tablosu OKUNAMADI — olculemedi')
  } else {
    const adlar = new Set(kapilar.map((c) => c.name))
    const eksik = girdi.cekirdek.filter((g) => !adlar.has(g))
    if (girdi.cekirdek.length === 0) {
      ekle(2, 'ZORUNLU CEKIRDEK LISTEDE', false,
        'CEKIRDEK BOS — turetme hicbir kapi bulamadi. Bos beklenti her seyi gecirir, ' +
        'yani bu KIRMIZIDIR (bos kume ile olcum yapilmis SAYILMAZ).')
    } else if (kapilar.length === 0) {
      ekle(2, 'ZORUNLU CEKIRDEK LISTEDE', false, 'HIC kapi yok — olcum YAPILMAMIS')
    } else if (eksik.length) {
      ekle(2, 'ZORUNLU CEKIRDEK LISTEDE', false,
        'EKSIK: ' + eksik.join(', ') + '  (gorulen ' + kapilar.length + ': ' +
        [...adlar].sort().join(', ') + ')  — var olmayan kapi "bekleyen" GORUNMEZ')
    } else {
      ekle(2, 'ZORUNLU CEKIRDEK LISTEDE', true,
        kapilar.length + ' kapi gorundu, cekirdegin ' + girdi.cekirdek.length + ' uyesi VAR')
    }
  }

  // 2b — EŞDEĞER KAPI (ALT-199): Vercel'in işlevi "önizleme derlemesi kırık mı" idi. Emekli edildi ama işlev DÜŞMEDİ:
  // PR imaj yolunu (yayin-imaji.yml `on.pull_request.paths`'ten TÜRETİLEN) değiştiriyorsa `İmaj derle` kapısı tabloda
  // VAR ve SUCCESS (`pass`) olmak ZORUNDA. Yolu değişmeyen PR'da yokluk sorun değil (workflow zaten tetiklenmez).
  // `undefined` = çağıran bu ölçümü vermedi (eski fikstürler); `null` = türetilemedi/okunamadı → fail-closed.
  // ⚠`ci` (Lint-Build) ayrıca çekirdekte: ama `Build (blocking)` adımı dar sınıfta (belge/edge/betik/karma) ATLANIR (ci.yml,
  // ALT-38c); imaj kapısı bu yüzden yalnız imaj yolu değişince değil, ürün derlemesi için `ci`nin kendi kararına bırakılır.
  if (girdi.imajKapisi !== undefined) {
    const m2 = maddeler.find((m) => m.no === 2)
    const iptal = (neden) => { if (m2) { m2.gecti = false; m2.detay = (m2.detay ? m2.detay + ' · ' : '') + neden } }
    if (girdi.imajKapisi === null) {
      iptal('IMAJ KAPISI TURETILEMEDI (yayin-imaji.yml paths/job okunamadi) — olculemedi, fail-closed')
    } else if (!Array.isArray(girdi.degisenDosyalar)) {
      iptal('PR degisen dosya listesi OKUNAMADI — imaj yolu degisti mi bilinmiyor, fail-closed')
    } else {
      const imajYoluDegisti = girdi.degisenDosyalar.some((d) =>
        girdi.imajKapisi.yollar.some((desen) => yolDeseniEslesir(desen, d)))
      if (!imajYoluDegisti) {
        if (m2 && m2.gecti) m2.detay += ' · imaj yolu degismedi, "' + girdi.imajKapisi.ad + '" beklenmez'
      } else if (kapilar === null) {
        iptal('imaj yolu degisti ama kapi tablosu OKUNAMADI')
      } else {
        // Ad + WORKFLOW birlikte: baska bir workflow'daki ayni adli job imaj kapisi SAYILMAZ.
        const imaj = kapilar.filter((c) => c.name === girdi.imajKapisi.ad && c.workflow === girdi.imajKapisi.workflow)
        if (imaj.length === 0) {
          iptal('IMAJ YOLU DEGISTI ama "' + girdi.imajKapisi.ad + '" kapisi (workflow "' + girdi.imajKapisi.workflow +
            '") tabloda YOK — Vercel\'in yerini tutan derleme hic kosmamis (var olmayan kapi "bekleyen" gorunmez)' +
            (kapilar.some((c) => c.name === girdi.imajKapisi.ad) ? '; ayni adli kapi BASKA workflow\'da, sayilmadi' : ''))
        } else if (!imaj.every((c) => c.bucket === 'pass')) {
          iptal('IMAJ YOLU DEGISTI ve "' + girdi.imajKapisi.ad + '" SUCCESS degil (' +
            imaj.map((c) => c.bucket).join(',') + ')')
        } else if (m2 && m2.gecti) {
          m2.detay += ' · imaj yolu degisti, "' + girdi.imajKapisi.ad + '" VAR ve SUCCESS (Vercel eslegi)'
        }
      }
    }
  }

  // 3 — emekli harici kapılar (Vercel) düşen/bekleyen sayımından ÇIKAR ama detayda GÖRÜNÜR kalır (sessiz değil).
  const emekliNot = (liste) => liste.length
    ? 'emekli kapi sayilmadi: ' + liste.map((c) => c.name + '(' + c.bucket + ')').join(', ')
    : ''
  if (kapilar === null) {
    ekle(3, 'DUSEN 0 VE BEKLEYEN 0', false, 'kapi tablosu OKUNAMADI')
  } else {
    // ARC-431: pass, skipping ve BEKLEYEN dışındaki HER kova düşendir (fail, cancel ve BİLİNMEYEN kova dahil). Eskiden yalnız DUSEN_KOVALARI
    // ('fail') sayılıyordu: 3290'da ci, kapi, yeni-site, test-shard 2-4 "cancel" iken madde 3 "DUSEN 0" ve sonuç YEŞİL dedi.
    const dusenHepsi = kapilar.filter((c) => !['pass', 'skipping', ...BEKLEYEN_KOVALARI].includes(c.bucket))
    const bekleyenHepsi = kapilar.filter((c) => BEKLEYEN_KOVALARI.includes(c.bucket))
    const dusen = dusenHepsi.filter((c) => !emekliKapi(c))
    const bekleyen = bekleyenHepsi.filter((c) => !emekliKapi(c))
    const emekliler = [...dusenHepsi, ...bekleyenHepsi].filter((c) => emekliKapi(c))
    const not = emekliNot(emekliler)
    if (dusen.length || bekleyen.length) {
      ekle(3, 'DUSEN 0 VE BEKLEYEN 0', false,
        'dusen ' + dusen.length + ' [' + dusen.map((c) => c.name + (DUSEN_KOVALARI.includes(c.bucket) ? '' : '(' + c.bucket + ')')).join(',') + '] · bekleyen ' +
        bekleyen.length + ' [' + bekleyen.map((c) => c.name).join(',') + ']' + (not ? ' · ' + not : ''))
    } else {
      ekle(3, 'DUSEN 0 VE BEKLEYEN 0', true, 'skipping DUSEN sayilmadi' + (not ? ' · ' + not : ''))
    }
  }

  // 4 — `UNSTABLE` YALNIZ şu koşulda kabul (ALT-199): mergeable=MERGEABLE VE kapı tablosunda düşen/bekleyen en az bir
  // kapı var VE hepsi emekli harici listesinde (GitHub'ın UNSTABLE'ı yalnız emekli Vercel'den geliyor). Düşen/bekleyen
  // emekli-dışı kapı varsa, tablo okunamadıysa ya da UNSTABLE'ı AÇIKLAYAN emekli kapı yoksa KIRMIZI (açıklanamayan UNSTABLE geçmez).
  // DIRTY/BEHIND/UNKNOWN/HAS_HOOKS vb. önceki kuralla aynı: CLEAN ve BLOCKED dışı kırmızı.
  let unstableEmekliden = false
  if (pv.mergeable === 'MERGEABLE' && pv.mergeStateStatus === 'UNSTABLE' && kapilar !== null) {
    // HER kapi ya pass/skipping ya emekli olmali: fail, pending, cancel ve BILINMEYEN kova emekli degilse sorunludur
    // (cancel hicbir sayima girmediginden eskiden UNSTABLE'a gizlenebiliyordu — ARC-331).
    const sorunlu = kapilar.filter((c) => !['pass', 'skipping'].includes(c.bucket))
    unstableEmekliden = sorunlu.length > 0 && sorunlu.every((c) => emekliKapi(c))
  }
  // ARC-431: BLOCKED + pass/skipping/emekli dışı kapı = açıklanamayan yeşil olamaz (3290: iptal edilmiş kapılar BLOCKED'a düşmüştü).
  const blockedSorunlu = pv.mergeStateStatus === 'BLOCKED' && kapilar !== null
    ? kapilar.filter((c) => !['pass', 'skipping'].includes(c.bucket) && !emekliKapi(c))
    : []
  if (blockedSorunlu.length) {
    ekle(4, 'MERGEABLE + hesaplanmis durum', false,
      'state=BLOCKED ve kapi tablosunda sorunlu kapi var: ' + blockedSorunlu.map((c) => c.name + '(' + c.bucket + ')').join(', '))
  } else if (pv.mergeable !== 'MERGEABLE' || (!['CLEAN', 'BLOCKED'].includes(pv.mergeStateStatus) && !unstableEmekliden)) {
    ekle(4, 'MERGEABLE + hesaplanmis durum', false,
      'mergeable=' + pv.mergeable + ' state=' + pv.mergeStateStatus +
      (pv.mergeable === 'UNKNOWN' || pv.mergeStateStatus === 'UNKNOWN'
        ? '  (GitHub HESAPLIYOR — TEKRAR OLC, VARSAYMA)' : ''))
  } else if (girdi.uzakSha === null) {
    ekle(4, 'MERGEABLE + hesaplanmis durum', false, 'uzak dal sha OKUNAMADI')
  } else if (pv.headRefOid !== girdi.uzakSha) {
    ekle(4, 'MERGEABLE + hesaplanmis durum', false,
      'PR head ' + String(pv.headRefOid).slice(0, 8) + ' ile uzak dal ' +
      String(girdi.uzakSha).slice(0, 8) + ' AYRISIYOR — kapilar BASKA commit\'i olcmus olabilir')
  } else {
    ekle(4, 'MERGEABLE + hesaplanmis durum', true,
      'state=' + pv.mergeStateStatus + ', sha ' + String(girdi.uzakSha).slice(0, 8) + ' eslesiyor' +
      (unstableEmekliden ? ' · UNSTABLE yalniz emekli Vercel\'den (pass/skipping disindaki kapilarin — fail, pending, cancel, bilinmeyen — TAMAMI emekli listesinde)' : '') +
      (pv.mergeStateStatus === 'BLOCKED' ? ' · BLOCKED: kapi tablosu temiz ama GitHub dal korumasi (zorunlu onay ya da kontrol) engelliyor olabilir; merge reddedilirse sebep budur, ritüel bunu OLCEMEZ' : ''))
  }

  // 5
  const onay = onayGecerli(girdi.onay)
  if (girdi.migrationlar === null) {
    // ⛔ONAY OLCULEMEYENI ACMAZ. Onay "n migration'i biliyorum ve kabul ediyorum" demektir;
    // n bilinmiyorken verilen onay NEYIN onayi oldugunu soylemez. Fail-closed korunur.
    ekle(5, 'MIGRATION 0', false, 'migration diff\'i OKUNAMADI — olculemedi' +
      (girdi.onay ? '  (--onay verildi ama SAYI BILINMEDEN onay ACMAZ)' : ''))
  } else if (girdi.migrationlar.length) {
    if (onay.gecerli) {
      ekle(5, 'MIGRATION ' + girdi.migrationlar.length + ' — RECEP ONAYI KANITLI', true,
        onay.metin)
    } else {
      ekle(5, 'MIGRATION 0', false,
        girdi.migrationlar.length + ' migration — MERGE RECEP KAPISI (kural 13: merge = prod\'a ' +
        'OTOMATIK uygulama). Serit KENDI indirmez.' +
        (girdi.onay !== undefined && girdi.onay !== null ? '  ⚠--onay REDDEDILDI: ' + onay.sebep : ''))
    }
  } else if (girdi.onay !== undefined && girdi.onay !== null &&
    !(Array.isArray(girdi.functionsDegisen) && girdi.functionsDegisen.length)) {
    // (Edge değişikliği varsa onay madde 6'nın; burada "gereksiz" denmez.)
    // Migration YOKKEN onay: kapiyi acmaz (zaten acik), ama SESSIZ de gecmez — gereksiz onay,
    // "onay aliskanligi" doguracak ilk adimdir ve bir sonraki sefer migration'li PR'da refleks olur.
    ekle(5, 'MIGRATION 0', true, '⚠--onay GEREKSIZ verildi: migration 0, acilacak kapi yok')
  } else {
    ekle(5, 'MIGRATION 0', true)
  }

  // 6 — EDGE FUNCTIONS (ARC-259, OPS 6 Kasım): supabase/functions/** değişikliği EDGE/OPS tam okuma ister.
  // `undefined` = çağıran ölçmedi (eski fikstürler); `null` = OKUNAMADI (fail-closed); dizi = ölçüldü.
  if (girdi.functionsDegisen === null) {
    ekle(6, 'EDGE FUNCTIONS 0', false, 'functions diff\'i OKUNAMADI — olculemedi (fail-closed)')
  } else if (Array.isArray(girdi.functionsDegisen)) {
    if (girdi.functionsDegisen.length) {
      const dosyalar = girdi.functionsDegisen.length + ' dosya: ' +
        girdi.functionsDegisen.slice(0, 3).join(', ') + (girdi.functionsDegisen.length > 3 ? ' …' : '')
      if (onay.gecerli) {
        // ARC-262: Recep onaylı Edge değişikliği de ritüelden geçer (madde 5 ile aynı --onay kuralı, tek ölçüt).
        ekle(6, 'EDGE FUNCTIONS ' + girdi.functionsDegisen.length + ' — RECEP ONAYI KANITLI', true,
          onay.metin + ' · ' + dosyalar)
      } else {
        ekle(6, 'EDGE FUNCTIONS 0', false,
          'Edge degisikligi: EDGE/OPS tam okuma · ' + dosyalar +
          '  (autoMode kurali functions degisikligini reddeder; #2272 bu bosluktan gecmisti)' +
          (girdi.onay !== undefined && girdi.onay !== null ? '  ⚠--onay REDDEDILDI: ' + onay.sebep : ''))
      }
    } else {
      ekle(6, 'EDGE FUNCTIONS 0', true)
    }
  }

  // 7 — AÇIK İNCELEME BULGUSU (ARC-259): kapanmamış "DÜZELTME GEREKİR" / MEDIUM-HIGH bulgusu son commit'ten SONRA.
  if (girdi.inceleme === null) {
    ekle(7, 'ACIK INCELEME BULGUSU 0', false, 'PR yorumlari/commit tarihi OKUNAMADI — olculemedi (fail-closed)')
  } else if (girdi.inceleme !== undefined) {
    const acik = acikIncelemeBulgusu(girdi.inceleme)
    ekle(7, 'ACIK INCELEME BULGUSU 0', !acik.acik, acik.acik ? acik.detay : '')
  }

  // 8 — TABAN TAZELIGI (ALT-200): `git fetch origin master` basarisizsa origin/master bayat olabilir; bayat tabanla
  // alinan her fark/kapi olcumu "gecmis" dedirtebilir. `undefined` = cagiran olcmedi (eski fikstur) -> madde eklenmez;
  // yalniz `false` KIRMIZI verir (fetch denendi ve patladi). Basarili fetch'te madde gorunmez (7 maddelik cikti degismez).
  if (girdi.fetchTamam === false) {
    ekle(8, 'TABAN TAZE (fetch)', false,
      'git fetch origin master BASARISIZ — origin/master BAYAT olabilir, migration/edge/imaj farki ve kapi tablosu ' +
      'guvenilmez (fail-closed). Aga/kimlige bak, sonra ritueli tekrar kos.')
  }

  // 9 — WORKFLOW DOKUNUSU (ALT-203, ARC-334): PR kapinin KENDI tanimini degistirebilir (`if: false` skipping gecer,
  // ayni adla baska workflow'a tasima, ici bosaltma). Cekirdek tabandan turese de bu uc yol acik kalir; kok neden tek:
  // `.github/workflows/**` degisiyor. ISTISNA YOK: workflow PR'i = kapi PR'i, birlestirme OPS-192 yolundan (tam fark okunur,
  // ARAC hukmu, elle gh pr merge). `undefined` = cagiran olcmedi (eski fikstur) -> madde eklenmez; `null` = OKUNAMADI
  // (fail-closed KIRMIZI); bos dizi = dokunmuyor -> madde GORUNMEZ (cikti degismez).
  if (girdi.workflowDegisen === null) {
    ekle(9, 'WORKFLOW DOKUNUSU 0', false, 'degisen dosya listesi OKUNAMADI — olculemedi (fail-closed)')
  } else if (Array.isArray(girdi.workflowDegisen) && girdi.workflowDegisen.length) {
    ekle(9, 'WORKFLOW DOKUNUSU 0', false,
      'kapi TANIMI/kurulumu degisikligi (.github/workflows|actions|ci-bagimliliklari) = kapi degisikligi · ' + girdi.workflowDegisen.length + ' dosya: ' +
      girdi.workflowDegisen.slice(0, 3).join(', ') + (girdi.workflowDegisen.length > 3 ? ' …' : '') +
      '  — birlestirme OPS-192 yolundan: tam fark okunur, ARAC hukmu, elle gh pr merge (--admin YOK). Istisna yok.')
  }

  // 10 — KART DURUMU TAZE (ALT-326): PR, bekleyen menü sayfası listesine ya da kart-durum.json'a dokunuyorsa dosya panonun ŞİMDİKİ
  // okumasıyla karşılaştırılır (`kart-durum.cjs --dogrula`). `undefined` = çağıran ölçmedi (eski fikstür) → madde eklenmez;
  // `null` = dokunuş OKUNAMADI (fail-closed KIRMIZI); `{gerekli:false}` = dokunmuyor → madde GÖRÜNMEZ (çıktı değişmez).
  // Gerekli ise: doğrulayıcı betik PR'da değiştiyse KIRMIZI (kendi kendini doğrulayamaz; OPS-192 yolundan), çıkış 0 dışı KIRMIZI;
  // 3 = ÖLÇÜLEMEDİ de KIRMIZI ("geçti" değildir). Ölçüm `kartDurumuOlc` ile git BLOB'larından yapılır (çalışma ağacı ölçülmez:
  // kirli ağaç ne yeşile ne kırmızıya çevirebilir). Detaya bekleyen listeden eklenen/çıkarılan adres sayısı yazılır (denetçi görsün).
  if (girdi.kartDurum === null) {
    ekle(10, 'KART DURUMU TAZE', false, 'degisen dosya listesi OKUNAMADI — kart-durum.json\'a dokunuluyor mu bilinmiyor, olculemedi (fail-closed)')
  } else if (girdi.kartDurum && girdi.kartDurum.gerekli === true) {
    const k = girdi.kartDurum
    const ozet = (k.ozet || '').split('\n').filter(Boolean).slice(0, 3).join(' | ')
    // Detay eki: adres sayısı + dosya yaşı + okunan pano (HEPSİ yalnız BİLGİ: karar `kod` ve doğrulayıcı değişikliğinden gelir, bunlardan değil).
    const adresEki = Number.isInteger(k.eklenen) && Number.isInteger(k.cikarilan) ? ' · bekleyen adres: +' + k.eklenen + ' -' + k.cikarilan : ''
    const sayiEki = adresEki + kartDurumBilgiEki(k)
    if (k.dogrulayiciDegisti) {
      ekle(10, 'KART DURUMU TAZE', false,
        'scripts/board/kart-durum.cjs bu PR\'da DEGISIYOR — dogrulayici kendi kendini dogrulayamaz. Birlestirme OPS-192 yolundan: ' +
        'tam fark okunur, ARAC hukmu, elle gh pr merge (--admin YOK).' + sayiEki)
    } else if (k.kod === 0) {
      ekle(10, 'KART DURUMU TAZE', true, (ozet || 'kart-durum.json panoyla ayni') + sayiEki)
    } else if (k.kod === 3) {
      ekle(10, 'KART DURUMU TAZE', false, 'OLCULEMEDI (pano dosyasi yok/okunamadi) — "gecti" DEGIL (fail-closed): ' + ozet + sayiEki)
    } else if (k.kod === 1) {
      ekle(10, 'KART DURUMU TAZE', false, 'FARK/BOZUK — pano dosyadan farkli ya da dosya elle duzenlenmis: ' + ozet + '  — node scripts/board/kart-durum.cjs --yaz, commit' + sayiEki)
    } else {
      ekle(10, 'KART DURUMU TAZE', false, 'dogrulayici CALISMADI (cikis ' + String(k.kod) + ') — olculemedi (fail-closed): ' + ozet + sayiEki)
    }
  }

  return { maddeler, kirmizi: maddeler.filter((m) => !m.gecti).length }
}

/**
 * Kart durumu ölçümünü tetikleyen yollar (ALT-326). TAM yol eşitliği (ön ek değil): bekleyen menü listesi, onun kart durumu dosyası,
 * listeyi tüketen canlı menü testi (menu.e2e.ts: karar çağrısını söküp kapıyı sessizce kapatmak da bir kapı değişikliğidir) ve
 * doğrulayıcı betik. Değişiklik bunlardan birine dokunuyorsa madde 10 koşar; dokunmuyorsa koşmaz (ilgisiz PR'ı pano hareketi
 * kilitlemesin: kart başka yerde Done olunca HER PR kırmızı olurdu, gürültülü kapı okunmaz, §25).
 */
const KART_DURUM_JSON = 'apps/site/e2e/kart-durum.json'
const KART_DURUM_LISTE = 'apps/site/e2e/bekleyen-menu.ts'
const KART_DURUM_MENU_E2E = 'apps/site/e2e/menu.e2e.ts'
const KART_DURUM_DOGRULAYICI = 'scripts/board/kart-durum.cjs'
const KART_DURUM_YOLLARI = [KART_DURUM_JSON, KART_DURUM_LISTE, KART_DURUM_MENU_E2E, KART_DURUM_DOGRULAYICI]

/**
 * Dosya yaşı BİLGİ eşikleri (saat). Canlı menü testi dosyayı `yaş > 3 gün` olunca bayat sayar (apps/site/e2e/bekleyen-menu.ts
 * KART_DURUM_BAYATLIK_MS); ritüel 48 saati geçince "yakında bayat", 72 saati geçince "3 gün sınırı AŞILDI" der. Madde KIRMIZI OLMAZ:
 * tazelik ölçümü canlı testtedir, buradaki satır yalnız birleştiren kişi yenilemenin yaklaştığını görsün diyedir.
 */
const KART_DURUM_YAKIN_SAAT = 48
const KART_DURUM_BAYAT_SAAT = 72

/**
 * Madde 10 detayına eklenen BİLGİ parçaları (yaş, pano); karar vermez. SAF. `yasSaat`: undefined = çağıran ölçmedi (ek yok), null = okunamadı;
 * `pano`: { ad (yalnız dosya adı, yol YAZILMAZ), mtime (ISO, saniye), ezildi } ya da yok. `ezildi` = pano --db ya da VENTHUB_KANBAN_DB ile
 * varsayılan ana depo panosundan başka bir dosyaya yöneltilmiş: sahte bir panoyla alınan "yeşil" gerçek panoyu yansıtmaz, birleştiren görsün.
 * @param {{ yasSaat?: number|null, pano?: { ad: string, mtime: string|null, ezildi: boolean }|null }} k
 * @returns {string}
 */
function kartDurumBilgiEki(k) {
  const parca = []
  if (k.yasSaat === null) {
    parca.push('dosya yaşı okunamadı')
  } else if (typeof k.yasSaat === 'number' && Number.isFinite(k.yasSaat)) {
    let s = 'dosya yaşı ' + Math.floor(k.yasSaat) + ' sa'
    if (k.yasSaat > KART_DURUM_BAYAT_SAAT) s += ' (3 gün sınırı AŞILDI: canlı menü testi dosyayı bayat sayar, yenile)'
    else if (k.yasSaat > KART_DURUM_YAKIN_SAAT) s += ' (yakında bayat: 2 günü geçti)'
    parca.push(s)
  }
  const p = k.pano
  if (p && typeof p.ad === 'string') {
    parca.push('pano ' + p.ad + ', son değişiklik ' + (p.mtime ? p.mtime : 'okunamadı'))
    if (p.ezildi === true) {
      parca.push('UYARI: pano ezilmiş (VENTHUB_KANBAN_DB ya da --db varsayılan ana depo panosundan başka dosya): ' + p.ad + ' gerçek panoyu yansıtmayabilir')
    }
  }
  return parca.length ? ' · ' + parca.join(' · ') : ''
}

/** Pano yolu karşılaştırma anahtarı: gerçek yol (dosya yoksa üst dizini), düz bölü, Windows'ta küçük harf. */
function panoYoluAnahtari(yol) {
  let y = path.resolve(String(yol))
  try {
    y = fs.realpathSync(y)
  } catch {
    try { y = path.join(fs.realpathSync(path.dirname(y)), path.basename(y)) } catch { /* çözülemeyen yol olduğu gibi karşılaştırılır */ }
  }
  y = y.replace(/\\/g, '/').replace(/\/+$/, '')
  return process.platform === 'win32' ? y.toLowerCase() : y
}

/** kart-durum.json blob'unun yaşı (saat, 2 ondalık); generatedAt bozuksa ya da ölçüm anı geçersizse null. */
function kartDurumDosyaYasi(metin, simdi) {
  try {
    const olusma = Date.parse(JSON.parse(metin).generatedAt)
    const an = simdi === undefined ? Date.now() : new Date(simdi).getTime()
    if (!Number.isFinite(olusma) || !Number.isFinite(an)) return null
    return Math.round(((an - olusma) / 3600000) * 100) / 100
  } catch {
    return null
  }
}

/**
 * PR kart durumu ölçümünü gerektiriyor mu? SAF. Girdi `--no-renames` listesidir; ters bölü normalleştirilir.
 * @param {string[]|null|undefined} dosyalar
 * @returns {{ gerekli: boolean, dogrulayiciDegisti: boolean, tetikleyen: string[] }}
 */
function kartDurumGerekli(dosyalar) {
  const ad = (dosyalar || []).map((d) => String(d).replace(/\\/g, '/'))
  const tetikleyen = ad.filter((d) => KART_DURUM_YOLLARI.includes(d))
  return { gerekli: tetikleyen.length > 0, dogrulayiciDegisti: tetikleyen.includes(KART_DURUM_DOGRULAYICI), tetikleyen }
}

/**
 * Madde 10 ölçümü (ALT-326, O3). ÇALIŞMA AĞACINI OKUMAZ: birleşecek olan şey `origin/<dal>` ucundaki blob'lardır; ağaçtaki commit'e
 * girmemiş bir düzeltme ölçümü yeşile, commit'e girmemiş bir kirlilik kırmızıya çevirirdi (ikisi de yanlış). Üç dosya geçici
 * dizine `git show` ile çıkarılır: bekleyen menü ve kart durumu DAL ucundan, doğrulayıcı betik `origin/master`'dan (PR kendi
 * gevşetilmiş doğrulayıcısıyla kendini geçiremesin). Doğrulayıcı `--menu/--cikti/--db` ile koşar; geçici dizin HER yolda silinir.
 * Ek olarak bekleyen listenin master'a göre eklenen/çıkarılan (adres, kart) çiftleri sayılır (denetçi PR'ın liste etkisini görsün).
 *
 * @param {(args: string[]) => string} git  HAM çıktı veren git (`-C <ağaç>`); trim ETMEZ (blob baytları aynen)
 * @param {string} dal  PR dalı (`origin/<dal>` yerelde olmalı)
 * @param {{ db?: string|null, tmpKok?: string, simdi?: string|number|Date }} [secenek]  db: pano sqlite yolu (yoksa VENTHUB_KANBAN_DB, sonra git-common-dir'den ana depo);
 *   simdi: dosya yaşı için ölçüm anı (yalnız testler; varsayılan Date.now())
 * @returns {{ kod: number|null, ozet: string, eklenen: number|null, cikarilan: number|null, yasSaat?: number|null, pano?: { ad: string, mtime: string|null, ezildi: boolean } }}
 *   kod null = okunamadı/çalışmadı (fail-closed). yasSaat/pano BİLGİdir (madde 10 detayına yazılır, karar vermez); okunamadan dönen yollarda yok.
 */
function kartDurumuOlc(git, dal, secenek = {}) {
  const bilgi = { yasSaat: undefined, pano: undefined }
  const sonuc = (kod, ozet, eklenen = null, cikarilan = null) => ({ kod, ozet, eklenen, cikarilan, yasSaat: bilgi.yasSaat, pano: bilgi.pano })
  let dizin = null
  try {
    dizin = fs.mkdtempSync(path.join(secenek.tmpKok || process.env.RUNNER_TEMP || process.env.TMPDIR || process.env.TEMP || '/tmp', 'kart-durum-ritual-'))
    const oku = (ref, yol) => {
      try { return { metin: git(['show', ref + ':' + yol]) } } catch (e) {
        const neden = e && e.stderr ? ' (' + String(e.stderr).split('\n')[0].slice(0, 120) + ')' : ''
        return { hata: 'okunamadi: ' + ref + ':' + yol + ' blob\'u okunamadi' + neden }
      }
    }
    const betik = oku('origin/master', KART_DURUM_DOGRULAYICI)
    if (betik.hata) return sonuc(null, betik.hata + ' — dogrulayici PR\'dan degil origin/master\'dan alinir')
    const json = oku('origin/' + dal, KART_DURUM_JSON)
    if (json.hata) return sonuc(null, json.hata)
    bilgi.yasSaat = kartDurumDosyaYasi(json.metin, secenek.simdi)
    const liste = oku('origin/' + dal, KART_DURUM_LISTE)
    if (liste.hata) return sonuc(null, liste.hata)
    const betikYolu = path.join(dizin, 'kart-durum.cjs')
    const jsonYolu = path.join(dizin, 'kart-durum.json')
    const listeYolu = path.join(dizin, 'bekleyen-menu.ts')
    fs.writeFileSync(betikYolu, betik.metin)
    fs.writeFileSync(jsonYolu, json.metin)
    fs.writeFileSync(listeYolu, liste.metin)

    // Liste etkisi: master listesi yoksa (ilk PR) boş sayılır; blok bulunamazsa sayı null (katı ayrıştırma doğrulayıcıdadır ve zaten
    // kırmızı verir; burası yalnız sayar). Doğrulayıcıyı require etmeyiz: modül yalnız yerleşik modül ister (INV-RITUEL-5).
    let eklenen = null
    let cikarilan = null
    try {
      const ciftler = (metin) => {
        const blok = /export const BEKLEYEN_MENU[^\n]*\{\n([\s\S]*?)\n\}/.exec(String(metin).replace(/\r\n/g, '\n'))
        if (!blok) throw new Error('BEKLEYEN_MENU blogu yok')
        return new Set([...blok[1].matchAll(/^[ \t]*'(\/[^'\n]+)':[ \t]*'(URN-\d{1,5})'/gm)].map((m) => m[1] + ' ' + m[2]))
      }
      const eski = oku('origin/master', KART_DURUM_LISTE)
      const onceki = eski.hata ? new Set() : ciftler(eski.metin)
      const sonraki = ciftler(liste.metin)
      eklenen = [...sonraki].filter((c) => !onceki.has(c)).length
      cikarilan = [...onceki].filter((c) => !sonraki.has(c)).length
    } catch { /* sayı bilgi satırıdır, ölçüt değil */ }

    // Pano: elle verilen (--db / VENTHUB_KANBAN_DB) ya da ana depodaki varsayılan. Elle verilen varsayılandan FARKLIYSA `ezildi`.
    const acikDb = secenek.db || process.env.VENTHUB_KANBAN_DB || null
    let varsayilanDb = null
    try {
      const ortak = git(['rev-parse', '--path-format=absolute', '--git-common-dir']).trim()
      if (ortak) varsayilanDb = path.join(path.dirname(ortak), '.wrongstack', 'kanbans', '_kanban.sqlite')
    } catch { /* doğrulayıcı kendi çözümüne düşer; pano yoksa çıkış 3 */ }
    const db = acikDb || varsayilanDb
    if (db) {
      let mtime = null
      try { mtime = fs.statSync(db).mtime.toISOString().slice(0, 19) + 'Z' } catch { /* pano yok: doğrulayıcı çıkış 3 verir */ }
      bilgi.pano = {
        ad: path.basename(db),
        mtime,
        ezildi: Boolean(acikDb) && (varsayilanDb === null || panoYoluAnahtari(acikDb) !== panoYoluAnahtari(varsayilanDb)),
      }
    }
    const r = spawnSync(process.execPath,
      [betikYolu, '--dogrula', '--menu', listeYolu, '--cikti', jsonYolu, ...(db ? ['--db', db] : [])],
      { cwd: dizin, encoding: 'utf8', timeout: 60000, windowsHide: true })
    return sonuc(r.status, String(r.stdout || '') + String(r.stderr || ''), eklenen, cikarilan)
  } catch (e) {
    return sonuc(null, 'okunamadi: olcum kurulamadi — ' + String((e && e.message) || e).slice(0, 160))
  } finally {
    if (dizin) { try { fs.rmSync(dizin, { recursive: true, force: true }) } catch { /* geçici dizin; bir sonraki koşuda yeni ad */ } }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ARC-259 — Edge functions ve açık inceleme bulgusu (saf yardımcılar)
// ─────────────────────────────────────────────────────────────────────────────

/** İnceleme yorumundaki bulgu işareti: "DÜZELTME GEREKİR" ya da satır başında MEDIUM/HIGH başlığı. */
const BULGU_ISARETI = /D[ÜUüu]ZELTME GEREK[İIiı]R/i
/** Denetçi sözlüğü: ENGELLEYİCİ-VAR yalnız satır başında bulgudur (hüküm yorumu cümle içinde andığında tetiklemesin). */
const ENGELLEYICI_VAR = /^[\s>*#|\-\d.)[(]*\**\s*ENGELLEY[İIiı]C[İIiı]-VAR/i
/** Satır başında (liste/numara/köşeli parantez/tablo/kalın süsünden sonra) MEDIUM ya da HIGH; ya da "Bulgu 1 (HIGH)". */
const SIDDET_BASLIGI = /^[\s>*#|\-\d.)[(]*\**\s*(MEDIUM|HIGH)\b|^[^.\n]{0,30}\((MEDIUM|HIGH)\)/
/** "yok / bulunmadı / 0" geçen şiddet satırı bulgu değildir ("HIGH: yok", "MEDIUM/HIGH bulgu yok"). */
const OLUMSUZ = /(?<![\p{L}\d])(yok|bulunmuyor|bulunmad[ıi]|s[ıi]f[ıi]r|0)(?![\p{L}\d])/iu
/**
 * Bulguların kapandığını bildiren yorum işareti: SATIR BAŞINDA olmalı. Sebep: ritüelin KIRMIZI mesajı bu ifadeyi
 * cümle ortasında taşır; çıktı PR'a yapıştırılırsa kendi bulgusunu kapatmasın. "KAPANDI DEĞİL" kapatmaz.
 */
const KAPANIS_ISARETI = /^[\s>*#-]*(?:[İIiı]NCELEME KAPAND[İIiı]|B[UuÜüİIiı]LGULAR G[İIiı]DER[İIiı]LD[İIiı])(?!\s*DE[ĞG][İIiı]L)/im

/** Yorum gövdesi bulgu içeriyor mu? NBSP/NFD normalleştirilir; şiddet başlığı satır satır ve olumsuzluk dışlanarak ölçülür. */
function bulguVarMi(govde) {
  const metin = String(govde || '').normalize('NFC').replace(/ /g, ' ')
  if (BULGU_ISARETI.test(metin)) return true
  return metin.split(/\r?\n/).some((s) => ENGELLEYICI_VAR.test(s) || (SIDDET_BASLIGI.test(s) && !OLUMSUZ.test(s)))
}

/**
 * Edge değişikliği: `supabase/functions/` altındaki yollar. SAF.
 * @param {string[]|null|undefined} dosyalar
 */
function edgeDegisiklikleri(dosyalar) {
  return (dosyalar || []).filter((d) => String(d).replace(/\\/g, '/').startsWith('supabase/functions/'))
}

/**
 * Workflow dokunuşu (ALT-203): `.github/workflows/` altındaki yollar. SAF. Girdi `--no-renames` listesidir
 * (taşınan dosyanın ESKİ yolu da görünür). Ters bölü normalleştirilir.
 * @param {string[]|null|undefined} dosyalar
 */
function workflowDegisiklikleri(dosyalar) {
  return (dosyalar || []).filter((d) => {
    const ad = String(d).replace(/\\/g, '/').toLowerCase()
    return KAPI_TANIM_ONEKLERI.some((onek) => ad.startsWith(onek))
  })
}

/**
 * Kapının TANIMINI ya da kurulumunu taşıyan dizinler (ALT-203 + ARC-335 düzeltmesi). Küçük harfe indirilmiş karşılaştırılır
 * (`.github/Workflows/` gibi biçimler de görünür). KABUL EDİLEN SINIR: kapıların ÇAĞIRDIĞI `scripts/ci/**`,
 * `scripts/db/checks/**` ve package.json komutları bu listede DEĞİL (her PR'ı OPS-192'ye iterdi); cetvel §20.1.
 */
const KAPI_TANIM_ONEKLERI = ['.github/workflows/', '.github/actions/', '.github/ci-bagimliliklari/']

/**
 * NUL ayraçlı (`git ... -z`) çıktıyı ad dizisine çevirir. SAF. ARC-335: `-z` OLMAZSA git ASCII dışı ya da `"`/`\` içeren
 * yolları TIRNAKLI + sekizlik kaçışlı verir (`".github/workflows/\303\247i.yml"`) ve `startsWith` süzgeçleri onu KAÇIRIR.
 */
function adListesiCoz(ham) {
  return String(ham || '').split('\0').filter(Boolean)
}

/**
 * Değişen dosya adları: `diff -z --name-only --no-renames origin/master...origin/<dal> [-- yol]`. `git` bir
 * `(args) => string` çalıştırıcıdır (CLI'da `-C <ağaç>` ile sarılı, testte sahte). Dört süzgeç (migration, Edge, workflow,
 * okuma sorusu) TEK buradan okur: bir yerde `-z` unutulursa o süzgeç tırnaklı yolu kaçırır.
 */
function degisenAdlari(git, dal, yol) {
  const args = ['diff', '-z', '--name-only', '--no-renames', 'origin/master...origin/' + dal]
  if (yol) args.push('--', yol)
  return adListesiCoz(git(args))
}

/**
 * Açık inceleme bulgusu mu? SAF.
 * @param {{yorumlar:Array<{govde:string,tarih:string}>, sonCommit:string}} girdi
 *   `yorumlar`: PR yorumları + inceleme gövdeleri; `sonCommit`: son commit tarihi (ISO). Satır içi (diff) inceleme
 *   iş parçacıkları `gh pr view --json` ile gelmez: bu ölçümün bilinen sınırıdır.
 * Kural: bulgu işaretli yorum son commit'ten SONRAYSA (düzeltme gelmemiş) ve ondan sonra kapanış yorumu yoksa AÇIK.
 */
function acikIncelemeBulgusu(girdi) {
  const son = Date.parse(girdi.sonCommit)
  if (!Number.isFinite(son)) return { acik: true, detay: 'son commit tarihi OKUNAMADI (fail-closed)' }
  const yorumlar = (girdi.yorumlar || [])
    .map((y) => ({ govde: String(y.govde || ''), t: Date.parse(y.tarih) }))
    .filter((y) => Number.isFinite(y.t))
  for (const y of yorumlar) {
    if (y.t <= son || !bulguVarMi(y.govde)) continue
    const kapandi = yorumlar.some((k) => k.t > y.t && KAPANIS_ISARETI.test(k.govde.normalize('NFC').replace(/ /g, ' ')))
    if (!kapandi) {
      return {
        acik: true,
        detay: 'son commit\'ten SONRA yazilmis kapanmamis inceleme bulgusu (' + new Date(y.t).toISOString() +
          '): once duzelt ve it, ya da yeni bir yorumun BIRINCI satirina kapanis ifadesini yaz (docs/roller/ARAC-kurallar.md)',
      }
    }
  }
  return { acik: false, detay: '' }
}

// ─────────────────────────────────────────────────────────────────────────────
// OKUMA SORUSU (ARC-110, OPS-120 madde 2) — MADDE DEĞİL, hatırlatma.
// ─────────────────────────────────────────────────────────────────────────────
// 2026-10-12 13:07 olayı: kanca/MCP PR'ı farkı okunurken "başka sürümün canlı sage.db'ye
// ulaşması" sorusu HİÇ sorulmadı; kod kapısı (ARC-103) sonradan korudu, gözden geçirme sorusu
// yoktu. Ritüelin beş maddesi ÖLÇER; okuyanın aklına gelmesi gereken soru ölçülmez. Bu yüzden
// değişen dosyalar kanca / ayar / MCP sınıfındaysa çıktıya SABİT bir soru satırı basılır.
// Kırmızı VERMEZ (merge kararını değiştirmez), yalnız okuyana hatırlatır; sınıf dışında basılmaz.

/** Sorunun sorulacağı yol sınıfı: önek eşleşir (`.claude/settings*` için ad öneki). */
const OKUMA_SORUSU_YOLLARI = [
  '.claude/hooks/',
  '.claude/settings',
  '.mcp.json',
  'tools/wrongstack-mcp/',
  'scripts/board/',
]

const OKUMA_SORUSU_METNI =
  'OKUMA SORUSU: bu degisiklik baska surumun/agacin canli veriye ulasmasini mumkun kiliyor mu? ' +
  '(cevap PR govdesine yazilir)'

/** Değişen yollardan en az biri kanca/ayar/MCP sınıfındaysa true. Saf fonksiyon. */
function okumaSorusuGerekli(dosyalar) {
  if (!Array.isArray(dosyalar)) return false
  return dosyalar.some((d) => typeof d === 'string' &&
    OKUMA_SORUSU_YOLLARI.some((onek) => d.replace(/\\/g, '/').startsWith(onek)))
}

/**
 * ARC-428: imaj koşusu İPTAL uyarısı. YENİ SİTE imajı (`Yeni site imajı (GHCR)`, yeni-site-imaj.yml) master'daki her itmede başlar ve
 * eşzamanlılık grubu yenisi gelince eskisini iptal eder; 22 Aralık'ta art arda birleştirmeler koşuyu 7 kez iptal etti, yayın gecikti.
 * UYARI satırıdır: madde DEĞİL, kırmızı sayısına girmez, çıkış kodunu ve birleştirmeyi ETKİLEMEZ; ölçülemezse "ölçülemedi" der.
 * Saf: değişen dosyalar + master'da `in_progress` imaj koşuları (`gh run list --json headSha,databaseId`) alır, satır dizisi döndürür.
 * @param {string[]|null} dosyalar  PR'ın değişen dosyaları; null = okunamadı
 * @param {Array<{headSha?:string}>|null} kosular  master'da süren imaj koşuları; null = okunamadı
 * @returns {string[]}
 */
function imajIptalUyarisi(dosyalar, kosular, yollar) {
  if (!Array.isArray(dosyalar)) return ['  bilgi   imaj iptal uyarisi: OLCULEMEDI (degisen dosyalar okunamadi); birlestirme durmaz']
  // Yollar yeni-site-imaj.yml'in tetik listesinden gelir (lock, workspace, src/types dahil); okunamazsa yalnız apps/ (shortcut: eksik yol, yml okunamazsa).
  const desenler = Array.isArray(yollar) && yollar.length > 0 ? yollar : ['apps/**']
  const apps = dosyalar.some((d) => typeof d === 'string' && desenler.some((p) => yolDeseniEslesir(p, d)))
  if (!apps) return []
  if (!Array.isArray(kosular)) return ['  bilgi   imaj iptal uyarisi: OLCULEMEDI (gh run list okunamadi, ag/yetki); birlestirme durmaz']
  return kosular.map((k) => {
    const sha = typeof k.headSha === 'string' && k.headSha ? k.headSha.slice(0, 9) : '?'
    return '  ⚠UYARI imaj koşusu ' + sha + ' sürüyor, birleştirirsen iptal olur; toplu birleştir ya da yayını bekle (engellemez)'
  })
}

/**
 * ÖZ-DOĞRULAMA (ARC-194 öneri 3b, Recep OPS-198): `--merge` YALNIZ master'daki betikle koşar. İzin kuralı ritüeli
 * ADIYLA güveniyor; oturumda düzenlenmiş (kapıyı gevşetmiş) bir kopya aynı adla koşmasın. Saf: iki metin alır.
 * CRLF/LF farkı sayılmaz (Windows checkout'u). master metni yoksa (çevrimdışı/okunamadı) fail-closed.
 * @returns {{tamam:boolean, sebep:string}}
 */
function ozDogrulama(yerelMetin, masterMetin) {
  if (typeof masterMetin !== 'string' || masterMetin.length === 0) {
    return { tamam: false, sebep: 'origin/master\'daki betik okunamadi (cevrimdisi mi?) — fail-closed' }
  }
  const norm = (s) => String(s).replace(/\r\n/g, '\n').trimEnd() // git() cikisi kirpilmis gelir
  if (norm(yerelMetin) === norm(masterMetin)) return { tamam: true, sebep: '' }
  return {
    tamam: false,
    sebep: 'bu betik origin/master\'dakinden FARKLI (oturumda duzenlenmis ya da ritueli degistiren bir dalda). ' +
      '--merge reddedildi; ritueli degistiren PR\'i OPS-192 yolundan (OPS tam fark UYGUN) gh pr merge ile birlestir',
  }
}

module.exports = {
  ozDogrulama, imajIptalUyarisi,
  kartDurumGerekli, KART_DURUM_YOLLARI, kartDurumuOlc,
  turetCekirdek, turetCekirdekTabandan, workflowCoz, workflowDegisiklikleri, KAPI_TANIM_ONEKLERI, adListesiCoz, degisenAdlari, degerlendir, onayGecerli, okumaSorusuGerekli, edgeDegisiklikleri, acikIncelemeBulgusu,
  imajKapisiCoz, imajKapisiTuret, yolDeseniEslesir, emekliMi, emekliKapi, EMEKLI_HARICI_KAPILAR,
  DUSEN_KOVALARI, BEKLEYEN_KOVALARI, ONAY_ASGARI, OKUMA_SORUSU_YOLLARI, OKUMA_SORUSU_METNI,
}

// ─────────────────────────────────────────────────────────────────────────────
// CLI
// ─────────────────────────────────────────────────────────────────────────────

if (require.main === module) {
  const argv = process.argv.slice(2)
  const [pr, dal] = argv.filter((a) => !a.startsWith('--'))
  const agacBayragi = argv.find((a) => a.startsWith('--agac='))
  // 2026-09-06 (Katalog ihlal bildirimi): `ritual | tail && gh pr merge` kalibi cikis kodunu
  // YUTTU, KIRMIZI'ya ragmen merge oldu. Kapi ile eylem ayni surecte olmali: --merge verilirse
  // merge'i BU betik yapar, yalniz kirmizi === 0 ise. Ayri "gh pr merge" cagrisi YASAK (cetvel §20.1).
  const MERGE = argv.includes('--merge')
  // --onay="<Recep'in sozu · yer · tarih>": migration'li PR'da madde 5'i ACAN TEK yol.
  // Kural 13 kalkmiyor — kapi hala Recep'te; degisen sey, onayin AGIZDAN degil YAZIDAN
  // gecmesi ve PR'da KALMASI. (2026-09-06, REC-156/#1032: Recep "sen merge et" dedi, betik
  // kirmizi verdi, is istisnayla `gh pr merge` ile indi — yani kapi dolanildi. Bir daha olmasin.)
  const onayBayragi = argv.find((a) => a.startsWith('--onay='))
  const ONAY = onayBayragi ? onayBayragi.slice('--onay='.length) : null
  if (!pr || !dal) {
    process.stderr.write(
      'MERGE RITUELI — bes maddelik self-merge olcumu.\n\n' +
      'KULLANIM\n  node scripts/hijyen/merge-ritueli.cjs <PR> <dal> [--agac=<yol>] [--merge] [--onay="..."]\n' +
      '  --merge : bes madde YESIL ise merge\'i bu betik yapar (gh pr merge --squash --delete-branch).\n' +
      '            Kapi ve eylem AYNI surecte; pipe/&& zincirine kapi konmaz (cikis kodu yutulur).\n' +
      '  --onay  : migration\'li PR\'da madde 5\'i, supabase/functions degisen PR\'da madde 6\'yi acar (ARC-262). Metin RECEP\'IN KENDI SOZU olmali\n' +
      '            (kim · nerede · ne zaman), asgari ' + ONAY_ASGARI + ' karakter. --merge ile\n' +
      '            birlikte verilirse metin PR\'a YORUM olarak yazilir (kanit PR\'da kalir).\n' +
      '            Diger dort madde kirmizi ise --onay HICBIR SEYI acmaz.\n\n' +
      'CIKIS\n  0 = bes madde saglandi (self-merge serbest / --merge ile merge YAPILDI)\n' +
      '  1 = saglanmadi ya da OLCULEMEDI (fail-closed; --merge verilse de merge YAPILMAZ)\n' +
      '  2 = kullanim hatasi\n  3 = --merge: kapi yesil ama gh pr merge basarisiz\n',
    )
    process.exit(2)
  }
  // Bicimsel ret CLI'da ve ERKEN: gecersiz onayla olcume girip "kirmizi" gormek, kullaniciya
  // sebebi soylemez. Olcut TEK yerden sorulur (onayGecerli), burada yalniz CAGRILIR.
  if (onayBayragi) {
    const kontrol = onayGecerli(ONAY)
    if (!kontrol.gecerli) {
      process.stderr.write('merge-ritueli: --onay REDDEDILDI — ' + kontrol.sebep + '\n' +
        '  Ornek: --onay="Recep, kendi penceresinde: \'1032 icin merge et\' · 2026-09-06"\n')
      process.exit(2)
    }
  }
  // Sabit yol YAZILMAZ (depo PUBLIC, INV-MUTLAK-YOL-1): agac bayraktan ya da cwd'den.
  const AGAC = agacBayragi ? agacBayragi.slice('--agac='.length) : process.cwd()

  /** git DAİMA `-C` ile: beyan hatırlanır, `-C` hatırlanmaz (§28). */
  const git = (args) => execFileSync('git', ['-C', AGAC, ...args], { encoding: 'utf8', timeout: 120000 }).trim()
  const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', cwd: AGAC })
  const yaz = (s) => process.stdout.write(s + '\n')

  yaz('== MERGE RITUELI — PR #' + pr + ' / ' + dal + ' ==')

  // ALT-200: fetch patlarsa origin/master BAYAT olabilir; "uyari yaz, devam et" bayat tabanla YESIL verdirirdi. Madde 8 KIRMIZI.
  let fetchTamam = true
  try { git(['fetch', 'origin', 'master', '-q']) } catch { fetchTamam = false; yaz('  ⚠fetch basarisiz — olcum BAYAT olabilir (madde 8 KIRMIZI)') }

  // ÖZ-DOĞRULAMA (ARC-194 3b): --merge yalniz master'daki betikle. Okuma olcumunden ONCE, eylemden hep once.
  if (MERGE) {
    let masterMetin = null
    try { masterMetin = git(['show', 'origin/master:scripts/hijyen/merge-ritueli.cjs']) } catch { /* fail-closed asagida */ }
    const oz = ozDogrulama(fs.readFileSync(__filename, 'utf8'), masterMetin)
    if (!oz.tamam) {
      yaz('  KIRMIZI OZ-DOGRULAMA: ' + oz.sebep)
      yaz('SONUC: KIRMIZI — --merge verildi ama MERGE YAPILMADI.')
      process.exit(1)
    }
  }

  // ARC-443 (OPS kararı B + zorunlu işaret): tek kartlı PR'da "Kanban: <no> (kapatır)" ya da "(sürüyor)" yoksa BİRLEŞTİRMEDEN dur;
  // kartsız, çok kartlı ve dependabot PR'ı bugünkü davranışta. Gövde okunamazsa kapalı düşer (ölçülemeyen kapı açılmış sayılmaz).
  if (MERGE) {
    // Güvenlik taraması (ARC-443): öz-doğrulama yalnız bu betiği master'la eşler; birleştirmeden ÖNCE require edilen kardeş modüller de
    // master'daki metinle birebir olmalı, yoksa PR dalındaki değiştirilmiş modül kapıyı açtırabilir. Okunamazsa ya da farklıysa KIRMIZI.
    // kart-no.cjs (ARC-412): kart-kapat.cjs'in require ettiği kalıp modülü; master'da henüz yoksa ve yerelde de yoksa (geçiş PR'ı) atlanır,
    // yalnız biri varsa ya da farklıysa aşağıdaki kural KIRMIZI verir.
    for (const ortak of ['scripts/board/kart-kapat-otomatik.cjs', 'scripts/board/kart-kapat.cjs', 'scripts/board/kart-no.cjs']) {
      let masterOrtak = null
      let yerelOrtak = null
      try { masterOrtak = git(['show', 'origin/master:' + ortak]) } catch { /* fail-closed asagida */ }
      try { yerelOrtak = fs.readFileSync(path.join(__dirname, '..', 'board', path.basename(ortak)), 'utf8').trim() } catch { /* fail-closed */ }
      if (ortak.endsWith('kart-no.cjs') && masterOrtak === null && yerelOrtak === null) continue
      if (masterOrtak === null || yerelOrtak === null || masterOrtak.replace(/\r\n/g, '\n') !== yerelOrtak.replace(/\r\n/g, '\n')) {
        yaz('  KIRMIZI KARDES MODUL (ARC-443): ' + ortak + ' origin/master ile ayni degil ya da okunamadi; ritueli master ile ayni agactan kos (git fetch + dali master uzerine al).')
        yaz('SONUC: KIRMIZI — --merge verildi ama MERGE YAPILMADI.')
        process.exit(1)
      }
    }
    let on = null
    try { on = JSON.parse(gh(['pr', 'view', pr, '--json', 'body,author,headRefName'])) } catch { on = null }
    let karar = { dur: true, mesaj: 'PR gövdesi okunamadı (gh pr view); kart işareti ölçülemedi.' }
    if (on) {
      try { karar = require(path.join(__dirname, '..', 'board', 'kart-kapat-otomatik.cjs')).isaretKapisi(on.body, on.author && on.author.login, on.headRefName) } catch (e) { karar = { dur: true, mesaj: 'işaret kapısı çalışmadı: ' + String(e.message).slice(0, 100) } }
    }
    if (karar.dur) {
      yaz('  KIRMIZI KART ISARETI (ARC-443): ' + karar.mesaj)
      yaz('SONUC: KIRMIZI — --merge verildi ama MERGE YAPILMADI.')
      process.exit(1)
    }
    // ARC-444: benzer betik kapisi kardes modulleri de master ile birebir olmali (ARC-443 ile ayni ilke); master'da yoksa kapi henuz canli degil, atlanir.
    let benzerHazir = true
    for (const ortak of ['scripts/hijyen/benzer-betik.cjs', 'scripts/hijyen/benzer-betik-kurallari.json']) {
      let masterOrtak = null
      try { masterOrtak = git(['show', 'origin/master:' + ortak]) } catch { benzerHazir = false; break }
      let yerelOrtak = null
      try { yerelOrtak = fs.readFileSync(path.join(__dirname, '..', '..', ortak), 'utf8') } catch { /* fail-closed */ }
      if (yerelOrtak === null || masterOrtak.replace(/\r\n/g, '\n').trim() !== yerelOrtak.replace(/\r\n/g, '\n').trim()) {
        yaz('  KIRMIZI KARDES MODUL (ARC-444): ' + ortak + ' origin/master ile ayni degil ya da okunamadi; ritueli master ile ayni agactan kos.')
        yaz('SONUC: KIRMIZI — --merge verildi ama MERGE YAPILMADI.')
        process.exit(1)
      }
    }
    // ARC-444: benzer betik kapisi. Ayri surec (bagimsiz modul); kirmizi = cikis 1, olculemezse yesil sayilmaz ama durdurmaz (fail-open).
    try {
      if (!benzerHazir) throw new Error('kapi master\'da henuz yok')
      const b = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'benzer-betik.cjs'), '--pr', pr], { encoding: 'utf8', timeout: 120000, windowsHide: true })
      const cikti = String(b.stdout || '').trim()
      if (cikti) yaz('  ' + cikti.split('\n').join('\n  '))
      if (b.status === 1) {
        yaz('SONUC: KIRMIZI — benzer betik kapisi (ARC-444); --merge verildi ama MERGE YAPILMADI.')
        process.exit(1)
      }
    } catch { /* fail-open: kapi calismadi */ }
  }

  let pv = null
  let pvHata
  try {
    pv = JSON.parse(gh(['pr', 'view', pr, '--json', 'mergeable,mergeStateStatus,headRefOid,state']))
  } catch (e) { pvHata = String(e.message).slice(0, 120) }

  let kapilar = null
  // `workflow` ALANI ŞART (ALT-199): emeklilik `workflow === ''` ister; Actions job'ı aynı adı taşısa muaf olmaz.
  try { kapilar = JSON.parse(gh(['pr', 'checks', pr, '--json', 'name,bucket,workflow'])) } catch { kapilar = null }

  // Birleşme ref'inin VARLIĞI yalnız REST'ten okunur (§20 dersi 3 + 2026-09-04 ölçümü).
  let mergeCommitSha = null
  try {
    const depo = JSON.parse(gh(['repo', 'view', '--json', 'nameWithOwner'])).nameWithOwner
    const rest = JSON.parse(gh(['api', 'repos/' + depo + '/pulls/' + pr]))
    mergeCommitSha = rest.merge_commit_sha === null || rest.merge_commit_sha === undefined
      ? '' : String(rest.merge_commit_sha)
  } catch { mergeCommitSha = null }

  // ALT-201: çekirdek TABANDAN (origin/master) türetilir; PR ağacı çekirdeği küçültemez. `--no-pager` ve ağaç `git()` ile.
  const { kapilar: cekirdek, sinirlar, okunanDosya } = turetCekirdekTabandan(
    () => adListesiCoz(git(['ls-tree', '-z', '--name-only', 'origin/master', '.github/workflows/'])),
    (ad) => git(['show', 'origin/master:.github/workflows/' + ad]),
  )

  let uzakSha = null
  try { uzakSha = git(['rev-parse', 'origin/' + dal]) } catch { uzakSha = null }

  let migrationlar = null
  try {
    // --no-renames (ALT-200): migration/functions disina TASINAN dosyanin ESKI yolu da listede gorunsun; yoksa
    // supabase/migrations/x.sql -> baska/yol.sql tasimasi migration sayacini atlatir.
    migrationlar = degisenAdlari(git, dal, 'supabase/migrations/')
  } catch { migrationlar = null }

  // ARC-259: Edge functions değişikliği + açık inceleme bulgusu. Ölçülemezse null (fail-closed, KIRMIZI).
  let functionsDegisen = null
  try {
    functionsDegisen = edgeDegisiklikleri(degisenAdlari(git, dal, 'supabase/functions/'))
  } catch { functionsDegisen = null }

  let inceleme = null
  try {
    const j = JSON.parse(gh(['pr', 'view', pr, '--json', 'comments,reviews,commits']))
    const yorumlar = [
      ...(j.comments || []).map((c) => ({ govde: c.body, tarih: c.createdAt })),
      ...(j.reviews || []).map((r) => ({ govde: r.body, tarih: r.submittedAt })),
    ]
    const sonCommit = (j.commits || []).map((c) => c.committedDate).filter(Boolean).sort().pop()
    inceleme = sonCommit ? { yorumlar, sonCommit } : null
  } catch { inceleme = null }

  // ALT-199: imaj kapisi yayin-imaji.yml'den TURETILIR; degisen dosyalar tek yerden okunur (okuma sorusu da kullanir).
  // Yollar ve is adi TABANDAN (origin/master) okunur, PR agacindan degil: PR kendi zorunlu kapisini daraltamasin.
  const imaj = imajKapisiTuret(AGAC, () => git(['show', 'origin/master:.github/workflows/' + IMAJ_WORKFLOW_DOSYASI]))
  let degisenDosyalar = null
  try {
    // --no-renames: tasinan dosyanin ESKI yolu da listede gorunsun (Dockerfile -> baska ad tasimasi imaj yolunu atlatamaz).
    degisenDosyalar = degisenAdlari(git, dal)
  } catch { degisenDosyalar = null }

  yaz('  turetme: ' + okunanDosya + ' workflow okundu (TABANDAN origin/master), zorunlu cekirdek ' + cekirdek.length +
    ' kapi: ' + (cekirdek.join(', ') || '(BOS)'))
  // §21: kabul edilen boşluk SESSİZ olamaz.
  yaz('  ⚠sinir : harici kapilar TURETILEMEZ, cekirdege konmaz; yalniz EMEKLI listesindekiler (tam ad: ' +
    EMEKLI_HARICI_KAPILAR.map((k) => k.ad + ' ' + k.tarih).join(', ') + ') madde 3/4 sayimindan cikar ' +
    've detayda gorunur; liste disi harici kapi duserse madde 3 KIRMIZI.')
  yaz('  bilgi   imaj kapisi (Vercel eslegi): ' + (imaj.kapi
    ? '"' + imaj.kapi.ad + '" — yollar: ' + imaj.kapi.yollar.join(', ')
    : 'TURETILEMEDI (' + imaj.sinir + ') — imaj yolu degisen PR\'da fail-closed'))
  for (const s of sinirlar) yaz('  ⚠sinir : ' + s)

  // ALT-326 madde 10: PR bekleyen menü listesine/kart durumu dosyasına/canlı menü testine dokunuyorsa dosya panoyla karşılaştırılır.
  // Ölçüm ÇALIŞMA AĞACINI okumaz (O3): `kartDurumuOlc` üç dosyayı `git show` ile çıkarır (menü ve json origin/<dal> ucundan, doğrulayıcı
  // origin/master'dan); AGAC'ın hangi dalda/ne kadar kirli olduğu sonucu değiştirmez. Doğrulayıcı PR'da değişse bile sayı eki için ölçülür.
  const gitHam = (args) => execFileSync('git', ['-C', AGAC, ...args], { encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
  let kartDurum
  if (degisenDosyalar === null) {
    kartDurum = null
  } else {
    const g = kartDurumGerekli(degisenDosyalar)
    kartDurum = { gerekli: g.gerekli, dogrulayiciDegisti: g.dogrulayiciDegisti }
    if (g.gerekli) {
      const o = kartDurumuOlc(gitHam, dal)
      kartDurum.kod = o.kod
      kartDurum.ozet = o.ozet
      kartDurum.eklenen = o.eklenen
      kartDurum.cikarilan = o.cikarilan
      kartDurum.yasSaat = o.yasSaat
      kartDurum.pano = o.pano
    }
  }

  const { maddeler, kirmizi } = degerlendir({
    pv, pvHata, kapilar, cekirdek, uzakSha, migrationlar, mergeCommitSha, onay: ONAY, functionsDegisen, inceleme,
    imajKapisi: imaj.kapi, degisenDosyalar, fetchTamam,
    workflowDegisen: degisenDosyalar === null ? null : workflowDegisiklikleri(degisenDosyalar),
    kartDurum,
  })
  for (const m of maddeler) {
    yaz((m.gecti ? '  YESIL   ' : '  ⛔KIRMIZI ') + m.no + '. ' + m.ad + (m.detay ? '  — ' + m.detay : ''))
  }

  try {
    const geride = git(['rev-list', '--count', 'origin/' + dal + '..origin/master'])
    yaz('  bilgi   geride ' + geride + ' commit' + (geride !== '0' ? '  ⚠taban tazelemesi gerekebilir' : ''))
  } catch { /* bilgi satırı, ölçüt değil */ }

  // ARC-110: kanca/ayar/MCP sınıfı PR'da sabit okuma sorusu. Madde DEĞİL: kırmızı sayısına
  // girmez, çıkış kodunu değiştirmez; ölçülemezse sessizce atlanır (hatırlatma, kapı değil).
  try {
    const degisen = degisenAdlari(git, dal)
    if (okumaSorusuGerekli(degisen)) yaz('  ' + OKUMA_SORUSU_METNI)
  } catch { /* hatırlatma, ölçüt değil */ }

  // ARC-256: alan kapısı (UYARI, madde değil): PR'ın dosyaları, PR'ı açan rolün kartındaki Dosyalar satırının dışında mı.
  // Kırmızı sayısına girmez, çıkış kodunu değiştirmez; ölçülemezse sessizce atlanır (denetlenen roller: alan-kapisi.cjs).
  try {
    // Kardes modul kurali (ARC-443/444 ile ayni ilke): PR agacindaki alan-kapisi.cjs yalniz origin/master ile BIREBIR ise calistirilir;
    // master'da yoksa (kapi henuz canli degil) ya da farkliysa atlanir. PR'in kendi kodu operatorun yetkisiyle burada calismaz.
    let alanHazir = false
    try {
      const masterAlan = git(['show', 'origin/master:scripts/hijyen/alan-kapisi.cjs'])
      const yerelAlan = fs.readFileSync(path.join(__dirname, 'alan-kapisi.cjs'), 'utf8')
      alanHazir = masterAlan.replace(/\r\n/g, '\n').trim() === yerelAlan.replace(/\r\n/g, '\n').trim()
    } catch { alanHazir = false }
    if (degisenDosyalar !== null && alanHazir) {
      const alan = require('./alan-kapisi.cjs')
      const r = alan.alanKontrol(dal, degisenDosyalar, alan.kartOkuyucu(path.join(__dirname, '..', '..')))
      if (r.durum === 'uyari') {
        yaz('  ⚠ALAN (ARC-256): ' + r.disarida.length + ' dosya ' + r.rol + ' kartindaki Dosyalar satirinin disinda (uyari, engel degil): ' +
          r.disarida.slice(0, 6).join(', ') + (r.disarida.length > 6 ? ', ...' : ''))
      }
    }
  } catch { /* uyari, olcut degil */ }

  // ARC-428: master'da yeni site imajı koşusu sürerken apps/** birleştirmesi onu iptal eder (UYARI, madde değil).
  {
    let kosular = null
    let imajYollari = null
    try {
      const c = imajKapisiCoz(git(['show', 'origin/master:.github/workflows/yeni-site-imaj.yml']))
      if (!c.hata) imajYollari = c.yollar
    } catch { imajYollari = null }
    try {
      kosular = JSON.parse(gh(['run', 'list', '--workflow', 'yeni-site-imaj.yml', '--branch', 'master', '--status', 'in_progress', '--json', 'headSha,databaseId']))
    } catch { kosular = null }
    for (const s of imajIptalUyarisi(degisenDosyalar, kosular, imajYollari)) yaz(s)
  }

  yaz('')
  yaz(kirmizi === 0
    ? 'SONUC: YESIL — maddeler saglandi (5 + Edge functions + acik inceleme bulgusu), self-merge serbest.'
    : 'SONUC: ⛔KIRMIZI — ' + kirmizi + ' madde saglanmadi. MERGE ETME.')
  if (kirmizi !== 0) {
    // Kirmizi STDERR'e de yazilir: `| tail` ile kirpilan stdout'ta kaybolmasin.
    process.stderr.write('merge-ritueli: KIRMIZI (' + kirmizi + ' madde)' +
      (MERGE ? ' — --merge verildi ama MERGE YAPILMADI.' : '') + '\n')
    process.exit(1)
  }
  if (MERGE) {
    // ⭐KANIT MERGE'DEN ONCE PR'A YAZILIR. Sebep: merge sonrasi yazilan bir kanit, merge
    // patlarsa hic yazilmaz — oysa onayin verildigi o zaman da dogrudur. Ayrica bu yorum
    // "merge edildi" DEMEZ, "onay sudur" der; sirasi yuzunden yanlis bir sey iddia etmez.
    // ⚠Yorum YALNIZ --merge ile yazilir: --onay tek basina bir OLCUMDUR, eylem degil.
    const edgeSayisi = Array.isArray(functionsDegisen) ? functionsDegisen.length : 0
    if (onayGecerli(ONAY).gecerli && ((migrationlar && migrationlar.length) || edgeSayisi)) {
      try {
        gh(['pr', 'comment', pr, '--body',
          (migrationlar && migrationlar.length
            ? 'MIGRATION ONAYI (merge-ritueli.cjs --onay) — ' + migrationlar.length +
              ' migration bu PR ile prod\'a OTOMATIK uygulanacak (kural 13).'
            : '') +
          (edgeSayisi ? (migrationlar && migrationlar.length ? '\n' : '') +
            'EDGE ONAYI (merge-ritueli.cjs --onay) — ' + edgeSayisi + ' supabase/functions dosyasi degisiyor.' : '') +
          '\n\n> ' + onayGecerli(ONAY).metin +
          '\n\nBu satir betik tarafindan, merge\'den ONCE yazildi; kanit PR\'da kalir.'])
        yaz('  bilgi   onay metni PR\'a yorum olarak yazildi')
      } catch (e) {
        // Kanit yazilamiyorsa MERGE ETME: kanitsiz acilan kapi, acilmamis sayilir.
        process.stderr.write('merge-ritueli: onay yorumu PR\'a YAZILAMADI, merge IPTAL: ' +
          String(e.message).slice(0, 160) + '\n')
        process.exit(3)
      }
    }
    // Kapi ve eylem AYNI surecte: kirmizi burada olamaz (yukarida cikildi).
    try {
      // Ilk gercek kosum (#1029) olctu: worktree icinden `--delete-branch` yerel master'i checkout
      // etmeye kalkiyor ve "master is already used by worktree" ile patliyor. Merge uzakta olur:
      // cwd depo DISI (os.tmpdir) + --repo, gh yerel git'e dokunmaz.
      const depo = JSON.parse(gh(['repo', 'view', '--json', 'nameWithOwner'])).nameWithOwner
      const cikti = execFileSync('gh',
        ['pr', 'merge', pr, '--squash', '--delete-branch', '--repo', depo],
        { encoding: 'utf8', cwd: require('os').tmpdir() })
      yaz('MERGE YAPILDI (bu betik, --merge, uzak dal silindi): ' + (cikti.trim().split('\n')[0] || depo + '#' + pr))
      // ⭐GERÇEK MERGE COMMIT'İ AYRICA BASILIR (2026-09-21, iki kez ölçüldü): 1. maddedeki
      // `merge_commit_sha` GitHub'ın birleştirme ÖNİZLEME ref'idir (refs/pull/N/merge) —
      // birleştirmeden ÖNCEKİ sınama commit'i. Squash merge master'da BAŞKA bir commit üretir.
      // #1276'da 2571399f ≠ b26dbce8, #1277'de 38051b8c ≠ 24b0959c; ikisinde de ritüelin
      // çıktısı "merge commit" diye akrana ve karta yanlış SHA taşıttı. Okunamazsa yazılır.
      try {
        const mc = JSON.parse(gh(['pr', 'view', pr, '--repo', depo, '--json', 'mergeCommit'])).mergeCommit
        yaz('MERGE COMMIT (master\'daki gercek commit — 1. maddedeki on-izleme ref\'i DEGIL): ' +
          (mc && mc.oid ? mc.oid.slice(0, 9) : 'OKUNAMADI'))
      } catch (e) {
        yaz('MERGE COMMIT: OKUNAMADI — ' + String(e.message).split('\n')[0].slice(0, 120))
      }
      // ARC-235: PR birleşince kartı kapatmayı tetikleyen adım yoktu. Satır YALNIZ hatırlatır (otomatik Done yok);
      // ayrı try: bu blok patlarsa "gh pr merge BASARISIZ" demesin, merge zaten yapıldı.
      try {
        // ARC-443: hatırlatma yetmedi (196 kart birleşmiş PR'la açık kaldı); tek kartlı PR'ın kartı burada KAPANIR.
        // Ayrı süreç + zaman aşımı: Kanban sunucusu takılırsa birleşme çıktısı bozulmaz; patlarsa eski hatırlatma satırına düşer.
        let otomatik = ''
        try {
          otomatik = execFileSync(process.execPath, [path.join(__dirname, '..', 'board', 'kart-kapat-otomatik.cjs'), pr, depo],
            { encoding: 'utf8', timeout: 150000, cwd: AGAC, windowsHide: true })
        } catch { otomatik = '' }
        if (otomatik.trim()) {
          for (const s of otomatik.trim().split('\n')) yaz(s)
        } else {
          const pv = JSON.parse(gh(['pr', 'view', pr, '--repo', depo, '--json', 'body,title']))
          for (const s of require(path.join(__dirname, '..', 'board', 'kart-kapat.cjs')).kartKapatSatirlari(pr, pv.body, depo, pv.title)) yaz(s)
        }
      } catch (e) {
        yaz('KART KAPAT: OLCEMEDI — ' + String(e.message).split('\n')[0].slice(0, 120) + ' (PR govdesindeki Kanban: satirina elle bak)')
      }
    } catch (e) {
      process.stderr.write('merge-ritueli: kapi YESIL ama gh pr merge BASARISIZ: ' +
        String(e.message).slice(0, 200) + '\n')
      process.exit(3)
    }
    // ANA AĞAÇ İLERİ SARMA (REC-345, karar 44, cetvel §20.2). Kancalar/CLAUDE.md/.mcp.json ana
    // ağaçtan yüklenir; 09-17'de ana ağaç 50 commit gerideydi ve dört merge'lü düzenek hiçbir
    // pencerede etkin değildi. Merge ZATEN yapıldı: buradaki hiçbir sonuç çıkış kodunu değiştirmez,
    // ama sonuç her koşulda GÖRÜNÜR yazılır. Yalnız ff-only; stash/reset/checkout yok.
    try {
      const tazelik = require(path.join(__dirname, 'ana-agac-tazelik.cjs'))
      // ARC-272 (OPS 7 Kasım): ff HER birleştirmeden sonra yapılır, yalnız ayar yoluna değen PR'dan sonra değil. Eskiden
      // belge PR'ında ana ağaç geride kalıyor, ana ağaçtan okunan file_exists kanıtı kartı sahte kırmızıya düşürüyordu (ARC-120).
      // Kirli ağaçta/ff olmazsa ileriSar durur; satır ⚠ ile uyarır, zorlamaz.
      let ayar = false
      try { ayar = tazelik.ayarYolunaDeger(JSON.parse(gh(['pr', 'view', pr, '--json', 'files'])).files.map((f) => f.path)) } catch { /* ipucu yalnız mesajdır */ }
      let fetchTamam = true
      try { git(['fetch', 'origin', 'master', '-q']) } catch { fetchTamam = false }
      // fetch patlarsa bayat origin/master "güncel" dedirtir (ARC-120 deseni): ileri sarma denenmez, ölçülemedi yazılır.
      yaz(fetchTamam
        ? tazelik.anaAgacSatiri(tazelik.ileriSar(tazelik.anaAgacYolu(AGAC)), ayar)
        : '⚠ANA AGAC: OLCEMEDI — fetch basarisiz, ana agac ileri sarilmadi; elle: git fetch + ana-agac-tazelik --ileri-sar (merge etkilenmedi)')
    } catch (e) {
      yaz('⚠ANA AGAC: OLCEMEDI — ' + String((e && e.message) || e).slice(0, 160) + ' (merge etkilenmedi)')
    }
  }
  process.exit(0)
}
