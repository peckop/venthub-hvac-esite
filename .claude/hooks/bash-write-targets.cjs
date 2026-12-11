'use strict'

/**
 * .claude/hooks/bash-write-targets.cjs — bir Bash komutundan YAZMA HEDEFLERİNİ çıkarır.
 *
 * NİÇİN VAR — ölçülmüş kusur (2026-08-23; URUN buldu, OPS iş emri verdi, ALTYAPI ölçtü):
 * `lane-guard.cjs` ve `protect-config.cjs` PreToolUse kancaları `matcher: "Edit|Write|MultiEdit"`
 * ile bağlıydı. Bash ile yazılan dosya HİÇBİR kapıdan geçmiyordu. Üstelik "auto mode" talimatı
 * herkese açıkça "dosyaları sed/heredoc ile düzenle, Edit yerine Bash kullan" diyor — yani kapı,
 * en çok kullanılan yolda kapalı değil YOK'tu. URUN'un cümlesiyle: bu bir kapı değil, bir tavsiye.
 *
 * ÜÇ KOLLU ÖLÇÜM (kapının kendisine sentetik yük verilerek koşuldu):
 *   Edit + başka şeridin dosyası -> exit 2 BLOKLANDI   (kapı görüyor)
 *   Bash + aynı dosyaya sed -i   -> exit 0 GEÇTİ       (kusur)
 *   Edit + kendi dosyam          -> exit 0 GEÇTİ       (kapı vacuous değil)
 *
 * KUSUR İKİ KATMANLI — ve ikincisi sahte-yeşil üretir:
 *   (a) matcher'da Bash yok;
 *   (b) kancalar `tool_input.file_path` okuyor, Bash yükünde o alan YOK. Yani matcher'a yalnızca
 *       "Bash" eklemek hiçbir şeyi değiştirmez: kanca sessizce exit 0 döner ve kapı KURULMUŞ SANILIR.
 *
 * SINIRINI ADIYLA YAZIYORUM — bu modül deliği KAPATMAZ, DARALTIR:
 * Bir komut metni yalnızca kendi gösterdiği kadarını ele verir. `node betik.cjs` biçimindeki bir
 * çağrının içindeki yazma STATİK OLARAK GÖRÜLEMEZ. Mekanik güvenceyi PostToolUse'taki "git status
 * ile claim dışı değişiklik" alarmı taşır; burası ön eleme katmanıdır. Bunu yazıyorum çünkü
 * "kapıyı Bash'e de bağladım" cümlesi, vermediği bir güvenceyi verdiğini sandırır.
 */

/** parcala: tamamı tırnaklı, işleç gibi başlayan literal sözcüğün önü. NUL içerir, bir kabuk sözcüğünde bulunamaz. */
const QUOTED_ISARET = String.fromCharCode(0) + 'q'

/** Yazma hedefi sayılmayan yollar — bunları bloklamak filoyu durdurur ve hiçbir şey korumaz. */
const HEDEF_SAYILMAZ = new Set(['/dev/null', '/dev/stdout', '/dev/stderr', 'nul', 'NUL', '&1', '&2'])

/** Komut metninde "burada bir yazma var" diyen imzalar (yorumlayıcı gövdeleri için). */
const YAZMA_IMZASI =
  /writeFileSync|appendFileSync|createWriteStream|copyFileSync|renameSync|unlinkSync|rmSync|mkdirSync|\.write\s*\(|open\s*\([^)]*['"][wa]/

/** Kabuk sözcüklerine ayırır; tırnak içindeki boşlukları BÖLMEZ. */
function parcala(segment) {
  const tokenlar = []
  let cari = ''
  let tirnak = null
  let tirnakli = false // sözcükte tırnak içi karakter var
  let disarida = false // sözcükte tırnak DIŞI karakter var
  // Bir sözcük YALNIZ tamamı tırnak içindeyse literaldir: `'>'`, `"<"`, `'2>x'` dosya adı ya da argümandır, işleç değil
  // (ARC-398/399). Kısmen tırnaklı (`''>x`, `'2'>x`, `>"x"`) gerçek işleçtir. İşleç gibi başlayan literal sözcüğe
  // QUOTED_ISARET önü konur; önek hiçbir işleç desenine uymaz, ekle() yola yazarken soyar.
  const it = () => {
    // ARC-401 (denetçi): kısmen tırnaklı `<'&'` / `<">"` bash'te `<` + dosya adı `&` demektir (işlenen AYNI sözcükte); ham `<&` gibi
    // ayrık işleç sayılırsa sıradaki komut adı işlenen sanılıp atılır. Sona işaret konur: bitişik biçim olur, işlenen aramaz.
    const kismenGirdi = tirnakli && disarida && /^[({]*\d*<[&>]$/.test(cari)
    tokenlar.push(tirnakli && !disarida && /^(?:\d*[<>]|&>)/.test(cari) ? QUOTED_ISARET + cari : kismenGirdi ? cari + QUOTED_ISARET : cari)
    cari = ''
    tirnakli = false
    disarida = false
  }
  for (const ch of String(segment)) {
    if (tirnak) {
      if (ch === tirnak) tirnak = null
      else {
        cari += ch
        tirnakli = true
      }
      continue
    }
    if (ch === '"' || ch === "'") {
      tirnak = ch
      continue
    }
    if (/\s/.test(ch)) {
      if (cari) it()
      tirnakli = false
      disarida = false
      continue
    }
    cari += ch
    disarida = true
  }
  if (cari) it()
  return tokenlar
}

/**
 * Komutu segmentlere böler. Heredoc varsa BÖLMEZ: heredoc gövdesindeki `;` ve `|` kabuk ayracı
 * değildir; bölmek yanlış segment üretir ve yanlış karar doğurur.
 */
function segmentle(komut, bolucu = ayracBol) {
  const k = String(komut)
  if (k.includes('<<')) return { segmentler: [k], heredoc: true }
  return { segmentler: bolucu(k).filter((s) => s.trim()), heredoc: false }
}

/** Eski (ARC-349 öncesi) düz bölme: tırnağa bakmaz. Yalnız ikinci geçişte, gizlenen yazma olmasın diye. */
// Tek `&` BİLEREK yok (ARC-363 denetçi ENGEL-1): bu geçiş, tırnak bilen bölme yanıldığında (`$'..\'..'`) master'ın
// gördüğü yazmayı korumak içindir; `&` ile bölmek tırnaklı `"a & b" >> f`yi ortadan keser ve yazmayı gizler.
// Tek `&` kazancını ayracBol taşır.
const duzBol = (k) => k.split(/&&|\|\||[;\n|]/)

/**
 * `&&`, `||`, `;`, `|` ve satır sonunda böler; tırnak içindekiler AYRAÇ DEĞİLDİR (ARC-349, 7 Aralık ölçümü).
 * Eski düz `split` tırnak içinde de bölüyordu: `sed -i 's/a/b/; s/c/d/' dosya` "hedef çıkarılamadı" diye
 * reddediliyordu, `echo 'a;b' > dosya` ise yazma olarak hiç görülmüyordu (bölünen parçada tırnak kapanmadığı için).
 * Tırnak dışında `\` sonraki karakteri kaçırır; tek tırnak içinde kaçış yoktur (bash gibi).
 */
function ayracBol(k) {
  const parcalar = []
  let cari = ''
  let tirnak = null
  // Kelime başı: önceki karakter KAÇIŞSIZ boşluk ya da kabuk işleci (bash'te `#` yalnız burada yorum açar; `a\ #` yorum değildir).
  let kelimeBasi = true
  for (let i = 0; i < k.length; i++) {
    const ch = k[i]
    const basta = kelimeBasi
    kelimeBasi = false
    if (tirnak) {
      // `"..."` içinde `\` kaçırır; `'...'` içinde kaçış yoktur. ANSI-C `$'..'` modellenmez: yazmaHedefleri tutucu birleşime düşer.
      if (ch === '\\' && tirnak === '"' && i + 1 < k.length) {
        cari += ch + k[++i]
        continue
      }
      if (ch === tirnak) tirnak = null
      cari += ch
      continue
    }
    if (ch === '\\' && i + 1 < k.length) {
      // `\` + satır sonu satır devamıdır: ikisi de düşer, kelime başı durumu korunur (güvenlik incelemesi 7).
      if (k[i + 1] === '\n') {
        i++
        kelimeBasi = basta
        continue
      }
      cari += ch + k[++i]
      continue
    }
    // Yorum (bash gibi: tırnak dışında, kelime başındaki `#`): satır sonuna kadar atlanır; içindeki tırnak sayılmaz.
    if (ch === '#' && basta) {
      while (i + 1 < k.length && k[i + 1] !== '\n') i++
      continue
    }
    if (ch === '"' || ch === "'") {
      tirnak = ch
      cari += ch
      continue
    }
    const iki = k.slice(i, i + 2)
    if (iki === '&&' || iki === '||') {
      parcalar.push(cari)
      cari = ''
      i++
      kelimeBasi = true
      continue
    }
    // Tek `&` arka plan ayracıdır (ARC-363); `2>&1`, `<&`, `&>` akış işlecidir, ayraç değildir.
    const tekAmp = ch === '&' && k[i - 1] !== '>' && k[i - 1] !== '<' && k[i + 1] !== '>'
    // `>|` noclobber aşan yönlendirmedir, boru değildir (ARC-392).
    if (ch === ';' || (ch === '|' && k[i - 1] !== '>') || ch === '\n' || tekAmp) {
      parcalar.push(cari)
      cari = ''
      kelimeBasi = true
      continue
    }
    // Yalnız boşluk ve sekme: bash NBSP, \r, \f, \v'yi kelime ayıracı saymaz (denetçi, 399e8aa7b).
    kelimeBasi = /[ \t&()<>]/.test(ch)
    cari += ch
  }
  parcalar.push(cari)
  parcalar.acikTirnak = tirnak !== null
  return parcalar
}

const bayrakMi = (t) => t.startsWith('-')

/**
 * Yönlendirme sözcüklerini (2>/dev/null, &>x, <y) atar; kalan yol sözcükleridir. Ayrık işlenen (`> x`'teki x) ATLANMAZ:
 * parcala tırnağı attığı için `'>' gizli.md` de `>` + yol görünür; atlamak gerçek hedefi saklardı (güvenlik incelemesi).
 * Kalan işlenen yol sayılır; /dev/null HEDEF_SAYILMAZ'da elenir, gerçek dosya zaten yönlendirme hedefidir (tutucu).
 */
function yonlendirmesiz(tokenlar) {
  return tokenlar.filter((t) => !/^\d*(?:&>>?|>>?&?|<&?)/.test(t))
}

/**
 * Komut ikamesi gövdeleri: $(...) ve ters tırnak (ARC-363 G2). Tek tırnak içi düz metindir, atlanır; çift tırnak içi
 * ikame çalışır, alınır. $(( aritmetiktir, atlanır. Kapanmayan gövde sonuna kadar alınır (tutucu).
 */
/**
 * Metnin sonu kabuk düzeyinde mi (tırnak ya da yorum içinde değil)? Karakter yürüyüşü: tek tırnak, çift tırnak, kaçış ve
 * $( iç içeliği bir yığında izlenir; $( yeni bağlam açar (çift tırnak içinde de), ) kapatır. Yorum görülürse false.
 * Güvenlik incelemesi 3. tur: lastIndexOf('$(') tek tırnak içindeki '$(' ile kandırılıyordu.
 */
function kabukDuzeyindeMi(s) {
  const yigin = [null] // her çerçeve: o bağlamın açık tırnağı (null | "'" | '"')
  let basta = true
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    const t = yigin[yigin.length - 1]
    if (t === "'") {
      if (ch === "'") yigin[yigin.length - 1] = null
      continue
    }
    if (ch === '\\') {
      i++
      basta = false
      continue
    }
    if (ch === '$' && s[i + 1] === '(') {
      // $(( ve (( aritmetiktir: içindeki << kaydırmadır, heredoc değil → çerçeve 'A' (sonda açıksa false)
      yigin.push(s[i + 2] === '(' ? 'A' : null)
      i++
      basta = true
      continue
    }
    if (t === 'A') {
      if (ch === ')') yigin.pop()
      continue
    }
    if (t === '"') {
      if (ch === '"') yigin[yigin.length - 1] = null
      continue
    }
    if (ch === '(' && s[i + 1] === '(') {
      yigin.push('A')
      i++
    } else if (ch === ')' && yigin.length > 1) yigin.pop()
    else if (ch === "'" || ch === '"') yigin[yigin.length - 1] = ch
    else if (ch === '#' && basta) {
      // Yorum satır sonunda biter; sonraki satırlar yine kabuk düzeyidir (çok satırlı metinde ARC-394 YR-1). Satır sonu yoksa
      // metin yorumun içinde bitiyor: false.
      const n = s.indexOf('\n', i)
      if (n < 0) return false
      i = n - 1
    }
    basta = /[ \t\n;&|()]/.test(ch) // bash gibi: NBSP ve \r kelime ayıracı değildir, sonrasındaki # yorum açmaz (ARC-394)
  }
  // Kaçışlı \<< heredoc değildir; aritmetik çerçeve açıksa da değildir (güvenlik incelemesi 3. tur).
  const kacis = (s.match(/\\*$/) || [''])[0].length % 2 === 1
  // Aritmetik çerçeve tepedeyse yigin sonu 'A' olur, false döner.
  return !kacis && yigin[yigin.length - 1] === null
}

function heredocGovdesiz(k) {
  // Yalnız TIRNAKLI sınırlayıcının (<<'EOF', <<"EOF", <<\EOF) gövdesi düz metindir ve atlanır; tırnaksız gövdede bash
  // $()'u çalıştırır, taranır. Sonlandırıcıdan sonraki satırlar taranır. Sonlandırıcı bulunamazsa (ör. '<<EOF' tırnak
  // içinde) bütün metin taranır: FAIL-CLOSED (ARC-363 güvenlik incelemesi 2. tur). <<< ve 1<<3 heredoc değildir.
  const satirlar = k.split('\n')
  const kalan = []
  for (let i = 0; i < satirlar.length; i++) {
    const satir = satirlar[i]
    kalan.push(satir)
    const re = /(?<!<)<<(?!<)(-?)\s*(['"]?)(\\?)([A-Za-z_][\w-]*)\2/g
    let m
    while ((m = re.exec(satir))) {
      // İşaret tırnak ya da yorum içindeyse gerçek heredoc değildir: gövde atlanmaz, bütün metin taranır (fail-closed;
      // güvenlik incelemesi 3. tur: echo "<<'EOF'" + satırlarda $(... > f) + EOF yazmayı gizliyordu).
      if (!kabukDuzeyindeMi(satir.slice(0, m.index))) return k
      const tirnakli = !!(m[2] || m[3])
      const son = m[4]
      let j = i + 1
      while (j < satirlar.length && (m[1] ? satirlar[j].replace(/^\t+/, '') : satirlar[j]).trim() !== son) j++
      if (j >= satirlar.length) return k
      if (!tirnakli) kalan.push(...satirlar.slice(i + 1, j))
      i = j
    }
  }
  return kalan.join('\n')
}

function ikameGovdeleri(k) {
  const govdeler = []
  let tek = false
  let cift = false
  for (let i = 0; i < k.length; i++) {
    const ch = k[i]
    if (tek) {
      if (ch === "'") tek = false
      continue
    }
    if (ch === '\\') {
      i++
      continue
    }
    if (ch === '"') cift = !cift
    else if (ch === "'" && !cift) tek = true
    else if (ch === '$' && k[i + 1] === '(' && k[i + 2] !== '(') {
      let d = 1
      let j = i + 2
      for (; j < k.length && d > 0; j++) {
        if (k[j] === '(') d++
        else if (k[j] === ')') d--
      }
      govdeler.push(k.slice(i + 2, d === 0 ? j - 1 : k.length))
      i = j - 1
    } else if (ch === '`') {
      const j = k.indexOf('`', i + 1)
      govdeler.push(k.slice(i + 1, j > i ? j : k.length))
      i = j > i ? j : k.length
    }
  }
  return govdeler.filter((g) => g.trim())
}

/** `>`, `>>`, `1>`, `2>>` biçimlerinin hedefi. `2>&1` akış birleştirmesidir, hedef değildir. */
function yonlendirmeHedefleri(tokenlar) {
  const bulunan = []
  for (let i = 0; i < tokenlar.length; i++) {
    const m = /^\d*>>?(.*)$/.exec(tokenlar[i])
    if (!m) continue
    if (m[1]) bulunan.push(m[1])
    else if (tokenlar[i + 1]) {
      bulunan.push(tokenlar[i + 1])
      i++
    }
  }
  return bulunan
}

/** Bütün heredoc gövdelerini atar (ek tarayıcı için; gövdedeki `->`, `<a>` yönlendirme değildir). Sonlandırıcı yoksa atmaz. */
function heredocsuz(k) {
  const l = k.split('\n')
  const kalan = []
  for (let i = 0; i < l.length; i++) {
    kalan.push(l[i])
    const m = /(?<!<)<<(?!<)-?\s*['"]?\\?([A-Za-z_][\w-]*)/.exec(l[i])
    // Tırnak ya da yorum içindeki `<<X` heredoc değildir; gövde atılırsa sonraki satırlar ek taramadan gizlenir (ARC-394).
    // Önceki satırlardan açık kalan tırnak da sayılır: `-m "a\n<<EOF"` ikinci satırda kabuk düzeyi değildir (denetçi B2).
    if (!m || !kabukDuzeyindeMi(kalan.slice(0, -1).concat(l[i].slice(0, m.index)).join('\n'))) continue
    let j = i + 1
    while (j < l.length && l[j].trim() !== m[1]) j++
    if (j < l.length) i = j
  }
  return kalan.join('\n')
}

/**
 * Tırnak DIŞINDAKİ her `>` işlecinin hedefi (ARC-392): `&>`, `&>>`, `>|`, `>&dosya`, `2>&1>dosya` ve bitişik `x>dosya`
 * sözcük tabanlı çıkarıcıya görünmüyordu, `.env.local` yazımı sorulmadan geçiyordu. Ek geçiştir: yalnız hedef EKLER.
 * `>&2`, `>&-` akış kopyasıdır; `>(` süreç ikamesidir.
 */
function tirnaksizYonlendirmeler(s) {
  const hedefler = []
  let tirnak = null
  let ansiTirnak = false
  // Kelime başı ayracBol'daki gibi izlenir: `a \<satır sonu>#b` yorum değildir, satır devamı durumu korur. Yorum içindeki
  // satır sonu `\` devam ETTİRMEZ; bu yüzden devam çiftleri baştan silinmez (güvenlik incelemesi, 7f7f76410).
  let basta = true
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (tirnak) {
      if (c === '\\' && (tirnak === '"' || ansiTirnak)) i++
      else if (c === tirnak) tirnak = null
      continue
    }
    if (c === '\\' && s[i + 1] === '\n') {
      i++
      continue
    }
    const ansi = c === "'" && s[i - 1] === '$' // ANSI-C `$'a\'b'`: içinde `\` kaçırır (ARC-394)
    const kelimeBasi = basta
    basta = /[ \t\n;&|()<>]/.test(c)
    if (c === '\\') i++
    else if (c === '"' || c === "'") {
      tirnak = c
      ansiTirnak = ansi
    } else if (c === '#' && kelimeBasi) {
      while (i + 1 < s.length && s[i + 1] !== '\n') i++
    } else if (c === '>') {
      let j = i + 1
      if (s[j] === '>') j++
      const kopya = s[j] === '&'
      if (kopya || s[j] === '|') j++
      while (s[j] === ' ' || s[j] === '\t') j++
      let sozcuk = ''
      let q = null
      for (; j < s.length; j++) {
        // Kaçış bash gibi çözülür: `.env\.local` → `.env.local`; çift tırnakta yalnız $ ` " \ kaçar; `\`+satır sonu düşer.
        if (s[j] === '\\' && j + 1 < s.length && q !== "'" && (!q || /[$`"\\\n]/.test(s[j + 1]))) {
          if (s[++j] !== '\n') sozcuk += s[j]
        } else if (q) {
          if (s[j] === q) q = null
          else sozcuk += s[j]
        } else if (s[j] === '"' || s[j] === "'") q = s[j]
        else if (/[\s;&|<>()]/.test(s[j])) break
        else sozcuk += s[j]
      }
      if (sozcuk && !(kopya && /^(\d+-?|-)$/.test(sozcuk))) hedefler.push(sozcuk)
      i = j - 1
    }
  }
  return hedefler
}

/**
 * @returns {{yazmaVar:boolean, hedefler:string[], cozulemeyen:string[], sebepler:string[]}}
 *   yazmaVar    : komutta yazma KALIBI görüldü mü (okuma komutlarında daima false)
 *   hedefler    : statik olarak çıkarılabilen yollar
 *   cozulemeyen : yazma var ama hedef çıkarılamadı — çağıran taraf FAIL-CLOSED davranmalı
 */
function yazmaHedefleri(komut, derinlik = 0) {
  // İKİ GEÇİŞ (ARC-349 güvenlik incelemesi): tırnak bilen bölme, kapanmamış tırnak (ör. yorumdaki `don't`) ya da
  // `$'..'` yüzünden eski düz bölmenin gördüğü bir yazmayı GİZLEYEBİLİR. Yazma ve hedef iki geçişin BİRLEŞİMİDİR;
  // ret (cozulemeyen) yalnız tırnak bilen geçişten gelir. Böylece yeni bölme yalnız yanlış reddi kaldırır, yazma gizlemez.
  const yeni = tekGecis(komut, ayracBol)
  const eski = tekGecis(komut, duzBol)
  // Kapanmamış tırnak: tırnak bilen bölme güvenilmez (ör. `# don't\nnode -e "...writeFileSync"`); eski geçişin retleri
  // de sayılır = eski davranışa FAIL-CLOSED dönüş. Kapanmış tırnakta ret yalnız yeni geçişten gelir (gevşetme budur).
  // Ayrışma: eski geçiş çözülemeyen yazma bulmuş, yeni geçiş HİÇ yazma görmemişse de eski ret sayılır (güvenlik incelemesi 3).
  // `<<` istisnası yok: heredoc'ta segmentle iki geçişte de bölmez, iki geçiş aynıdır; birleşim zararsızdır.
  // Ters tırnak, `$(` ve ANSI-C `$'`: ayracBol modellemez → tutucu birleşim (güvenlik incelemesi 4 ve 5; `$$'..'` gibi
  // girdilerde `$'` tanımaya çalışmak yeni bir ayrıştırma farkı doğurdu).
  // `yeni.yazmaVar` tek başına güven ölçüsü değildir (`2>/dev/null` da onu true yapar); asıl koruma ayracBol'un bash'e sadakatidir.
  const acik =
    ayracBol(String(komut)).acikTirnak ||
    /`|\$\(|\$'/.test(String(komut)) ||
    (!yeni.yazmaVar && eski.cozulemeyen.length > 0)
  const cozulemeyen = acik ? [...new Set([...yeni.cozulemeyen, ...eski.cozulemeyen])] : yeni.cozulemeyen
  const eskiSebep = acik ? eski.sebepler : eski.sebepler.filter((s) => !/cikarilamadi|govdesinde/.test(s))
  const sonuc = {
    yazmaVar: yeni.yazmaVar || eski.yazmaVar,
    hedefler: [...new Set([...yeni.hedefler, ...eski.hedefler])],
    cozulemeyen,
    sebepler: [...new Set([...yeni.sebepler, ...eskiSebep])],
  }
  for (const h of tirnaksizYonlendirmeler(heredocsuz(String(komut)))) {
    if (HEDEF_SAYILMAZ.has(h)) continue
    sonuc.yazmaVar = true
    if (!sonuc.hedefler.includes(h)) sonuc.hedefler.push(h)
    if (!sonuc.sebepler.includes('yonlendirme')) sonuc.sebepler.push('yonlendirme')
  }
  // İkame gövdesindeki yazma da yazmadır (ARC-363 G2): echo "$(echo x > dosya)" kapıya görünmüyordu. Heredoc gövdesi düz
  // metin olabilir ('EOF'): `<<` varsa yalnız ondan sonraki ilk satır sonuna KADARKİ kısım taranır (gövde atlanır).
  // Böylece tırnak içindeki ya da yorumdaki bir `<<` taramayı kapatamaz (güvenlik incelemesi). Derinlik iç içeyi sınırlar.
  if (derinlik < 3) {
    const k = String(komut)
    for (const g of ikameGovdeleri(heredocGovdesiz(k))) {
      const ic = yazmaHedefleri(g, derinlik + 1)
      sonuc.yazmaVar = sonuc.yazmaVar || ic.yazmaVar
      sonuc.hedefler = [...new Set([...sonuc.hedefler, ...ic.hedefler])]
      sonuc.cozulemeyen = [...new Set([...sonuc.cozulemeyen, ...ic.cozulemeyen])]
      sonuc.sebepler = [...new Set([...sonuc.sebepler, ...ic.sebepler])]
    }
  }
  return sonuc
}

/** Çıktı yönlendirme işleci: `>`, `>>`, `2>`, `>|`, `>&`, `&>`, `&>>`. BASLI sözcük işleçle başlar; ISLECI sözcük yalnız işleçtir (işleneni sonraki sözcük). */
const YONLENDIRME_BASLI = /^(?:\d*>>?[&|]?|&>>?)/
const YONLENDIRME_ISLECI = /^(?:\d*>>?[&|]?|&>>?)$/

/** Komut adından önce gelen sözcükler: (ARC-394) bunlar komut değildir, soyulur. */
const ONEK_SOZCUK = /^(?:then|do|else|elif|if|while|until|!|time|nohup|exec|command|builtin|sudo|doas|env|nice|timeout)$/
/** sudo/doas bayraklarından değer alanlar (`sudo -u x cp ...`). */
const ONEK_DEGERLI = /^-[A-Za-z]*[ughprtCDRTU]$/

/**
 * Komut adının önündeki `(`, `{`, then/do/else/if, `VAR=x`, sudo/env/time soyulur; girdi yönlendirmeleri (`<<EOF`, `< dosya`)
 * atılır. Geri dönen dizinin ilk sözcüğü gerçek komuttur. Sonda `)`/`}` yalnız başta `(`/`{` varsa soyulur.
 */
// ARC-401: işlenen alan AYRIK girdi işleçleri: `<`, `<<`, `<<<`, `<<-` ve fd kopyası `<&`, okuma-yazma `<>` (`<& 3`, `<> f`). Bitişik biçimler
// (`<&3`, `<>f`, `<x`) tek jetondur, ayrı işlenen aramaz.
const GIRDI_AYRIK = /^\d*(?:<{1,3}-?|<[&>])$/

function soy(tokenlar) {
  const t = [...tokenlar]
  let kapanis = false
  while (t.length) {
    const s = t[0]
    if (/^[({]+$/.test(s)) {
      kapanis = true
      t.shift()
    } else if (/^[({]+./.test(s)) {
      kapanis = true
      t[0] = s.replace(/^[({]+/, '')
    } else if (ONEK_SOZCUK.test(s)) {
      t.shift()
      // Bayraklı önekler (denetçi B3): sudo -nu root, env -i / -u X, nice -n 5, timeout 10.
      if (/^(?:sudo|doas|env)$/.test(s)) while (t.length && t[0].startsWith('-')) t.splice(0, ONEK_DEGERLI.test(t[0]) ? 2 : 1)
      else if (s === 'nice') while (t.length && t[0].startsWith('-')) t.splice(0, t[0] === '-n' ? 2 : 1)
      else if (s === 'timeout') {
        while (t.length && t[0].startsWith('-')) t.splice(0, /^-[ks]$/.test(t[0]) ? 2 : 1)
        if (t.length && /^\d/.test(t[0])) t.shift()
      } else if (/^(?:time|command|builtin|exec|nohup)$/.test(s)) {
        // `exec -a ad cmd`: -a değer alır.
        while (t.length && /^-[a-zA-Z]+$/.test(t[0])) t.splice(0, s === 'exec' && /a$/.test(t[0]) ? 2 : 1)
      }
    } else if (GIRDI_AYRIK.test(s)) {
      // ARC-400: komuttan ÖNCE tırnaksız ayrık girdi yönlendirmesi (`< x sudo rm f`, `0< x exec ...`): işleneniyle birlikte
      // soyulur, önek soyma devam eder. Tırnaklı `"<"` işaretli olduğu için buraya girmez (argüman kalır).
      t.splice(0, 2)
    } else if (/^\d*<{1,3}\S/.test(s)) t.shift() // bitişik: `<x`, `<<EOF`, `0<x`
    else if (/^[A-Za-z_]\w*=/.test(s)) t.shift()
    else break
  }
  // Kapanış `)`/`}`: `(cd d && cp a x)` bölününce `(` önceki segmentte kalır, bu yüzden `kapanis` tek başına yetmez (ARC-394
  // denetçi B1). Yönlendirme olmayan SON sözcükten soyulur; `file(1).txt` gibi kendi `(`'i olan ve `${X}` korunur.
  let son = t.length - 1
  while (son >= 0 && (/^(?:\d*[<>]|&>)/.test(t[son]) || (son > 0 && YONLENDIRME_ISLECI.test(t[son - 1])))) son--
  if (son >= 0) {
    const s = t[son]
    if (kapanis || !s.includes('(')) t[son] = s.replace(/\)+$/, '')
    if (!t[son].includes('${')) t[son] = t[son].replace(/\}+$/, '')
  }
  const sonuc = []
  for (let i = 0; i < t.length; i++) {
    // Tırnaksız ayrık `<` / `<<` / `0<` işleneniyle birlikte atılır (`cp a .env.local < /dev/null`); tırnaklı `"<"` önekli
    // olduğu için bu desene uymaz ve argüman kalır (`cp a b "<" hedef`, ARC-394 4. tur). Bitişik `<<EOF` / `<dosya` düşer.
    if (GIRDI_AYRIK.test(t[i])) i++
    else if (!/^\d*<{1,3}\S/.test(t[i]) && t[i] !== '') sonuc.push(t[i])
  }
  // Ayrık kapanış sözcüğü (`(cp a x )`) komut değildir.
  return sonuc.filter((x) => !/^[)}]+$/.test(x))
}

/** `-o X`, `-oX`, `-so X` (kısa grup sonu), `--output X`, `--output=X` değerleri. */
function secenekDegerleri(t, kisa, uzun) {
  const v = []
  const kisaGrup = new RegExp(`^-[A-Za-z]*${kisa}$`)
  for (let i = 0; i < t.length; i++) {
    if (t[i] === `--${uzun}`) t[i + 1] && v.push(t[++i])
    else if (t[i].startsWith(`--${uzun}=`)) v.push(t[i].slice(uzun.length + 3))
    else if (kisaGrup.test(t[i])) t[i + 1] && v.push(t[++i])
    else if (new RegExp(`^-[A-Za-z]*${kisa}.`).test(t[i])) v.push(t[i].replace(new RegExp(`^-[A-Za-z]*?${kisa}`), ''))
  }
  return v.filter((y) => y !== '-') // `-O-` / `-o -` standart çıktıdır
}

function tekGecis(komut, bolucu) {
  const hedefler = []
  const cozulemeyen = []
  const sebepler = []
  let yazmaVar = false

  const secim = segmentle(komut, bolucu)
  const heredoc = secim.heredoc
  // Heredoc'lu komut tek parça kalır (yorumlayıcı gövdesi imzası için); komut adı kolları için gövdesiz hâli ayrıca bölünür.
  // Yoksa `cat <<E ... E` sonrası ya da `cp a f <<E` komutu yalnız ilk sözcükten okunurdu (ARC-394).
  const segmentler = heredoc
    ? [...secim.segmentler, ...bolucu(heredocsuz(String(komut))).filter((s) => s.trim())]
    : secim.segmentler

  for (const segment of segmentler) {
    const tokenlar = soy(parcala(segment))
    if (!tokenlar.length) continue

    const komutAdi = (tokenlar[0].split(/[\\/]/).pop() || '').toLowerCase()
    const digerleri = tokenlar.slice(1)
    // Ayrık yönlendirme işleneni (`> dosya`, `2> dosya`) yol değildir: "son bayraksız sözcük" olup gerçek hedefi gölgelerdi
    // (`cp a .env.local > /dev/null`, ARC-394 K-1). Hedefi yonlendirmeHedefleri ayrıca ekler.
    const bayraksiz = digerleri.filter((t, i) => !bayrakMi(t) && !YONLENDIRME_BASLI.test(t) && !YONLENDIRME_ISLECI.test(digerleri[i - 1] || ''))

    const ekle = (yol, sebep) => {
      yazmaVar = true
      const temiz = String(yol).replace(QUOTED_ISARET, '').trim()
      // 2>&1 ve 2>/dev/null sebep sayılmaz: geri alma muafiyetini düşürüyordu (ARC-376, ARC-363 B2). yazmaVar korunur.
      if (!temiz || HEDEF_SAYILMAZ.has(temiz)) return
      sebepler.push(sebep)
      hedefler.push(temiz)
    }
    const cozulemedi = (sebep) => {
      yazmaVar = true
      sebepler.push(sebep)
      cozulemeyen.push(segment.trim())
    }

    for (const y of yonlendirmeHedefleri(tokenlar)) ekle(y, 'yonlendirme')

    if (komutAdi === 'sed' && digerleri.some((t) => t === '-i' || t.startsWith('-i') || t === '--in-place')) {
      // sed -i <script> <dosya...> — ilk bayraksız token script, kalanı dosyadır.
      if (bayraksiz.length < 2) cozulemedi('sed -i hedefi cikarilamadi')
      else bayraksiz.slice(1).forEach((y) => ekle(y, 'sed -i'))
    } else if (komutAdi === 'tee') {
      if (!bayraksiz.length) cozulemedi('tee hedefi cikarilamadi')
      else bayraksiz.forEach((y) => ekle(y, 'tee'))
    } else if (komutAdi === 'cp' || komutAdi === 'mv') {
      // `-t DIR` / `--target-directory=DIR` hedefi bayrak değeridir (denetçi B3); bayraksız son sözcük kaynak olur.
      secenekDegerleri(digerleri, 't', 'target-directory').forEach((y) => ekle(y, komutAdi))
      if (bayraksiz.length >= 2) {
        ekle(bayraksiz[bayraksiz.length - 1], komutAdi)
        // mv kaynağı da siler: kaynaklar da hedeftir (ARC-392). Kaynaklar segmentin İLK komutundan okunur: ayracBol yorumu
        // tırnak bilerek atar (tırnaklı "#ad" kaynaktır), bölünmeyen heredoc segmentinde gövde sözcükleri girmez.
        if (komutAdi === 'mv') {
          for (const y of soy(parcala(ayracBol(segment).find((s) => s.trim()) || '')).slice(1)) {
            if (!bayrakMi(y) && !/^\d*[<>]/.test(y)) ekle(y, komutAdi)
          }
        }
      } else if (bayraksiz.length) cozulemedi(komutAdi + ' hedefi cikarilamadi')
    } else if (komutAdi === 'ln' || komutAdi === 'install') {
      // Son bayraksız sözcük hedeftir (ARC-394). `ln -t DIR` / `--target-directory` hedefi bayrak değeridir.
      const t = secenekDegerleri(digerleri, 't', 'target-directory')
      if (t.length) t.forEach((y) => ekle(y, komutAdi))
      else if (bayraksiz.length >= 2) ekle(bayraksiz[bayraksiz.length - 1], komutAdi)
      else if (bayraksiz.length) cozulemedi(komutAdi + ' hedefi cikarilamadi')
    } else if (komutAdi === 'curl' || komutAdi === 'wget' || komutAdi === 'sort') {
      // Çıktıyı dosyaya yazan seçenekler: curl -o/--output, wget -O/--output-document, sort -o/--output (ARC-394).
      const degerler =
        komutAdi === 'wget'
          ? secenekDegerleri(digerleri, 'O', 'output-document')
          : secenekDegerleri(digerleri, 'o', 'output')
      degerler.forEach((y) => ekle(y, komutAdi + ' -o'))
    } else if (komutAdi === 'dd') {
      const of = digerleri.find((t) => t.startsWith('of='))
      if (of) ekle(of.slice(3), 'dd of=')
    } else if (komutAdi === 'truncate') {
      bayraksiz.forEach((y) => ekle(y, 'truncate'))
    } else if (komutAdi === 'rm') {
      // Silme de yazmadır: başka şeridin dosyasını silmek, ona yazmaktan beterdir.
      if (!bayraksiz.length) cozulemedi('rm hedefi cikarilamadi')
      else bayraksiz.forEach((y) => ekle(y, 'rm'))
    } else if (komutAdi === 'git') {
      const ayrac = digerleri.indexOf('--')
      if (digerleri[0] === 'checkout' && ayrac > -1) {
        yonlendirmesiz(digerleri.slice(ayrac + 1)).forEach((y) => ekle(y, 'git checkout --'))
      } else if (digerleri[0] === 'restore') {
        // --staged/-S CALISMA KOPYASINI DEGIL INDEXI degistirir: HEAD e dondurme degil,
        // ayri bir is. Sebep AYRI isaretlenir ki geri-alma muafiyeti bunu KAPSAMASIN.
        const stagedMi = digerleri.some((t) => t === '--staged' || t === '-S')
        yonlendirmesiz(digerleri.slice(1))
          .filter((t) => !bayrakMi(t))
          .forEach((y) => ekle(y, stagedMi ? 'git restore --staged' : 'git restore'))
      }
    } else if (/^(node|python|python3|perl|ruby|pwsh|powershell)$/.test(komutAdi)) {
      const satirIci = digerleri.some((t) => t === '-e' || t === '-c' || t === '-Command')
      // ARC-349 KAPSAM DIŞI, eski davranış korunur: imza, eski düz bölmenin gördüğü İLK parçada aranır. Tırnak bilen
      // bölme çok satırlı gövdeyi tek segment yapar; doğrudan bakmak 10 günde 1528 yeni ret doğururdu (sıkılaştırma, ayrı karar).
      const imzaAlani = heredoc ? segment : segment.split(/&&|\|\||[;\n|]/)[0]
      if ((satirIci || heredoc) && YAZMA_IMZASI.test(imzaAlani)) {
        // Gövdedeki yol çoğu zaman değişken/ifadedir — statik çıkarım YAPILAMAZ, TAHMİN EDİLMEZ.
        cozulemedi('yorumlayici govdesinde yazma')
      }
    }
  }

  // Heredoc gövdesi bir dosyaya akıtılıyorsa yönlendirme kolu zaten yakalar; yakalamadıysa
  // ve gövdede yazma imzası varsa çözülemeyen sayılır — sessizce geçirmeyiz.
  if (heredoc && YAZMA_IMZASI.test(komut) && !cozulemeyen.length && !hedefler.length) {
    yazmaVar = true
    sebepler.push('heredoc govdesinde yazma')
    cozulemeyen.push(String(komut).trim())
  }

  return { yazmaVar, hedefler, cozulemeyen, sebepler }
}

module.exports = { yazmaHedefleri, parcala, segmentle, ayracBol, duzBol, ikameGovdeleri, yonlendirmesiz, YAZMA_IMZASI, HEDEF_SAYILMAZ }
