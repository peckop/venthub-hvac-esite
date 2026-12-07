import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-BASH-WRITE-1 · Bash ile yazma, şerit kapısından GEÇMELİ
 *
 * ÖLÇÜLMÜŞ KUSUR (2026-08-23): PreToolUse kancaları `matcher: "Edit|Write|MultiEdit"` ile
 * bağlıydı; Bash ile yazılan dosya hiçbir kapıdan geçmiyordu. Kapının kendisine sentetik yük
 * verilerek üç kollu ölçüldü: Edit + yabancı dosya BLOKLANDI · Bash + aynı dosyaya sed -i GEÇTİ
 * · Edit + kendi dosyam GEÇTİ. Yani kapı görüyordu ve Bash onu atlıyordu.
 *
 * ⚠ BU DOSYANIN ASIL KOLU YANLIŞ-POZİTİF KOLUDUR. "auto mode" talimatı her şeride Bash'i
 * dayatıyor ve komutların çoğu OKUMA. Yanlış pozitif veren bir kapı YEDİ ŞERİDİ BİRDEN durdurur —
 * yani bu kapının en olası arıza biçimi "kaçırmak" değil, "her şeyi reddetmek"tir. Aşağıdaki
 * masum komutlar kolu olmadan, "daima reddet" diyen bozuk bir uygulama da bu suite'i geçerdi.
 */

const require_ = createRequire(import.meta.url)

interface Cikti {
  yazmaVar: boolean
  hedefler: string[]
  cozulemeyen: string[]
  sebepler: string[]
}

const MODUL = path.resolve(__dirname, '../../../.claude/hooks/bash-write-targets.cjs')
const { yazmaHedefleri } = require_(MODUL) as { yazmaHedefleri: (k: string) => Cikti }

/** Kapının fiilî kararı: çözülemeyen yazma varsa REDDET, yoksa hedefleri şerit kapısına ver. */
const reddedilirMi = (k: string): boolean => yazmaHedefleri(k).cozulemeyen.length > 0

describe('INV-BASH-WRITE-1 · Bash yazma hedefi çıkarımı', () => {
  it('YANLIŞ-POZİTİF KOLU: masum OKUMA komutları ne reddedilir ne hedef üretir', () => {
    const masum = [
      'git status --porcelain',
      'git log --oneline -1',
      'grep -rn "foo" src/',
      'ls -la scripts/board/',
      'cat package.json',
      'pnpm test -- --run',
      'node -e "console.log(1 + 1)"',
      'node --check .claude/hooks/bash-write-targets.cjs',
      'gh pr view 786 --json state',
      'wc -l src/app/layout.tsx',
    ]
    for (const k of masum) {
      const r = yazmaHedefleri(k)
      expect(r.cozulemeyen, `REDDEDİLDİ ama masum bir okuma komutu: ${k}`).toEqual([])
      expect(r.hedefler, `hedef uydurdu: ${k}`).toEqual([])
    }
  })

  it('AKIŞ BİRLEŞTİRME ve /dev/null hedef SAYILMAZ — bunları bloklamak filoyu durdurur', () => {
    // `2>&1` bir dosya değildir; `> /dev/null` hiçbir şeyi korumaz. İkisi de günlük kullanımda.
    expect(yazmaHedefleri('pnpm lint 2>&1').hedefler).toEqual([])
    expect(yazmaHedefleri('grep -c foo dosya.txt > /dev/null').hedefler).toEqual([])
    expect(reddedilirMi('pnpm build > /dev/null 2>&1')).toBe(false)
  })

  it('YÖNLENDİRME hedefi çıkarılır — bitişik ve boşluklu yazım', () => {
    expect(yazmaHedefleri('echo x > src/i18n/sort.ts').hedefler).toContain('src/i18n/sort.ts')
    expect(yazmaHedefleri('echo x >>src/i18n/sort.ts').hedefler).toContain('src/i18n/sort.ts')
  })

  it('sed -i · tee · cp · mv · dd · truncate · rm hedefleri çıkarılır', () => {
    expect(yazmaHedefleri("sed -i 's/a/b/' src/lib/rbac.ts").hedefler).toContain('src/lib/rbac.ts')
    expect(yazmaHedefleri('cat x | tee src/lib/rbac.ts').hedefler).toContain('src/lib/rbac.ts')
    expect(yazmaHedefleri('cp yeni.ts src/lib/rbac.ts').hedefler).toContain('src/lib/rbac.ts')
    expect(yazmaHedefleri('mv yeni.ts src/lib/rbac.ts').hedefler).toContain('src/lib/rbac.ts')
    expect(yazmaHedefleri('dd if=/dev/zero of=src/lib/rbac.ts').hedefler).toContain('src/lib/rbac.ts')
    expect(yazmaHedefleri('truncate -s 0 src/lib/rbac.ts').hedefler).toContain('src/lib/rbac.ts')
    // Silme de bir yazmadır: başka şeridin dosyasını silmek, ona yazmaktan beterdir.
    expect(yazmaHedefleri('rm -f src/lib/rbac.ts').hedefler).toContain('src/lib/rbac.ts')
  })

  it('git checkout -- ve git restore çalışma ağacına YAZAR, hedefi çıkarılır', () => {
    // Ölçülmüş vaka: `git checkout -- <dosya>` INDEX'ten geri yazar; sessizce başkasının
    // düzenlemesini ezebilir. Kapı bunu bir yazma saymazsa boşluk açık kalır.
    expect(yazmaHedefleri('git checkout -- src/lib/rbac.ts').hedefler).toContain('src/lib/rbac.ts')
    expect(yazmaHedefleri('git restore src/lib/rbac.ts').hedefler).toContain('src/lib/rbac.ts')
  })

  it('KOMPOZİT komutta hedef kaybolmaz (cd X && sed -i ...)', () => {
    const r = yazmaHedefleri("cd C:/repo && sed -i 's/a/b/' src/lib/rbac.ts && echo bitti")
    expect(r.hedefler, 'kompozit komutta hedef kayboldu — && ile bölünmüyor').toContain('src/lib/rbac.ts')
  })

  it('FAIL-CLOSED: yorumlayıcı gövdesindeki yazma ÇÖZÜLEMEZ sayılır, TAHMİN EDİLMEZ', () => {
    // Yol değişken/ifade olduğu için statik çıkarım yapılamaz. Doğru davranış tahmin değil REDDİR.
    expect(reddedilirMi('node -e "require(\'fs\').writeFileSync(hedef, veri)"')).toBe(true)
    expect(reddedilirMi('python -c "open(yol, \'w\').write(x)"')).toBe(true)
  })

  it('FAIL-CLOSED: heredoc gövdesindeki yazma da çözülemez sayılır', () => {
    const komut = ['node <<JS', "require('fs').writeFileSync(p, s)", 'JS'].join('\n')
    expect(reddedilirMi(komut), 'heredoc içindeki yazma sessizce geçti').toBe(true)
  })

  it('HEREDOC BÖLÜNMEZ: gövdedeki ; ve | kabuk ayracı sayılmamalı', () => {
    // Bölünürse gövde parçaları komut sanılır ve karar yanlış zeminde verilir.
    const komut = ['cat <<TXT > notlar.md', 'a; b | c', 'TXT'].join('\n')
    expect(yazmaHedefleri(komut).hedefler).toContain('notlar.md')
  })

  it('ARC-349 TIRNAK İÇİ AYRAÇ DEĞİL: tırnaklı ; ve | taşıyan sed hedefi çıkarılır, reddedilmez', () => {
    // Eski düz bölme `s/a/b/; s/c/d/` içinde bölüyordu → "sed -i hedefi çıkarılamadı" (10 günde 336 gerçek komut).
    for (const k of ["sed -i 's/a/b/; s/c/d/' C:/tmp/x.md", "sed -i 's/a\\|b/c/' C:/tmp/x.md", 'sed -i "s/a/b/;s/c/d/" C:/tmp/x.md']) {
      expect(reddedilirMi(k), k).toBe(false)
      expect(yazmaHedefleri(k).hedefler, k).toEqual(['C:/tmp/x.md'])
    }
  })

  it('ARC-349 DELİK KAPANDI: tırnakta ; ya da | olan echo yönlendirmesi görülür', () => {
    // Eski: bölünen parçada tırnak kapanmadığı için `>` tırnak içinde sanılıyor, yazmaVar=false → kapı hiç koşmuyordu.
    expect(yazmaHedefleri("echo 'a;b' > src/lib/x.ts")).toMatchObject({ yazmaVar: true, hedefler: ['src/lib/x.ts'] })
    expect(yazmaHedefleri('echo "a|b" >> notlar.md').hedefler).toEqual(['notlar.md'])
  })

  it('ARC-349 İKİ GEÇİŞ: kapanmamış tırnak (yorumdaki kesme işareti) yazmayı GİZLEYEMEZ', () => {
    // Güvenlik incelemesi: tek geçişte `'` sonraki satırı tırnak içi sayar, `>` görünmezdi; düz geçiş birleşimi yakalar.
    expect(yazmaHedefleri("# don't touch\necho x > src/lib/x.ts").hedefler).toContain('src/lib/x.ts')
    // Kapanmamış tırnakta eski geçişin reddi de sayılır (güvenlik incelemesi 2): yorumlayıcı yazması gizlenemez.
    expect(reddedilirMi("# don't\nnode -e \"require('fs').writeFileSync(p, 1)\"")).toBe(true)
    // Yeni geçiş bir yazma GÖRÜYOR (yönlendirme) ama açık tırnak ikinci satırı yutuyor: ret yine düşmemeli.
    expect(reddedilirMi("echo a > C:/tmp/o.txt # don't\nnode -e \"require('fs').writeFileSync(p, 1)\"")).toBe(true)
    // Güvenlik incelemesi 4: yorum içindeki kesme işaretleri DENGELİ olsa da tırnak açmaz (bash yorumu tanır).
    expect(reddedilirMi("ls 2>/dev/null # it's\nnode -e \"require('fs').writeFileSync(p, 1)\" # it's")).toBe(true)
    // ANSI-C `$'..'` içinde `\'` kaçıştır, tırnağı kapatmaz.
    expect(reddedilirMi("echo $'it\\'s' 2>/dev/null\nnode -e \"require('fs').writeFileSync(p, 1)\"")).toBe(true)
    // ANSI-C `$'..'` modellenmez, tutucu birleşime düşer: `\'` tırnağı kapatmış sayılsa da ikinci satır yutulamaz.
    // (Önce `2>/dev/null`: yeni geçiş bir yazma görsün ki yalnız bu kol ayırt etsin.)
    expect(reddedilirMi("ls 2>/dev/null; echo $'it\\'s'\nnode -e require(0).writeFileSync(p,1) # '")).toBe(true)
    // Güvenlik incelemesi 5: `$$` süreç numarasıdır, ardındaki `'` düz tırnaktır; `$'` sanmak yazmayı gizliyordu.
    expect(reddedilirMi("ls 2>/dev/null; echo $$'\\'\nnode -e require(0).writeFileSync(p,1) # '")).toBe(true)
    // Kapanmamış tırnak: tırnak bilen bölme güvenilmez, eski geçişin reddi sayılır (fail-closed).
    expect(reddedilirMi('ls 2>/dev/null; echo "a\nnode -e require(0).writeFileSync(p,1)')).toBe(true)
    // `$(` / ters tırnak: ayracBol iç bağlamı modellemez; eski geçişin reddi bilerek korunur (tutucu yol).
    expect(reddedilirMi("sed -i 's/a/b/;s/c/d/' C:/tmp/x.md && v=$(date)")).toBe(true)
    // Güvenlik incelemesi 6: kaçışlı boşluktan sonraki `#` yorum değildir; yorum sanmak `;` sonrasını yutuyordu.
    expect(reddedilirMi('ls 2>/dev/null; echo a\\ # ; node -e require(0).writeFileSync(p,1)')).toBe(true)
    // Güvenlik incelemesi 7: `\`+satır sonu satır devamıdır; ardındaki `#` hâlâ kelime başındaysa yorumdur.
    expect(reddedilirMi("ls 2>/dev/null \\\n# it's\nnode -e require(0).writeFileSync(p,1) # it's")).toBe(true)
    // Denetçi (399e8aa7b): NBSP ve \r bash'te kelime ayırmaz; ardındaki `#` yorum değildir, `;` sonrası koşar.
    for (const b of [' ', '\r', '\f']) {
      expect(reddedilirMi(`ls 2>&1\necho a${b}#; node -e require(0).writeFileSync(p,1)`), JSON.stringify(b)).toBe(true)
    }
    // `&` sonrası kelime başıdır: `#` yorumdur, içindeki kesme işareti tırnak açmaz.
    expect(reddedilirMi("ls 2>/dev/null &# it's\nnode -e require(0).writeFileSync(p,1) # it's")).toBe(true)
    // Kelime içi `#` yorum değildir: tırnaklı sed kazancı korunur.
    expect(reddedilirMi("sed -i 's#a;b#c#' C:/tmp/x.md")).toBe(false)
  })

  it('ARC-349 TIRNAK DIŞINDA ayraçlar yine böler (kompozit hedef kaybolmaz)', () => {
    expect(yazmaHedefleri("cat a.md; sed -i 's/x/y/' src/a.ts").hedefler).toEqual(['src/a.ts'])
    expect(yazmaHedefleri('ls | tee liste.txt').hedefler).toEqual(['liste.txt'])
    expect(yazmaHedefleri("grep 'a;b' x.md || echo yok > sonuc.txt").hedefler).toEqual(['sonuc.txt'])
  })

  it('ARC-349 KAPSAM DIŞI, eski davranış: çok satırlı yorumlayıcı gövdesinde imza yalnız ilk satırda aranır', () => {
    // Bu kural ayrı karardır; tırnak bilen bölme onu sessizce sıkılaştırmasın (aksi 10 günde 1528 yeni ret).
    expect(reddedilirMi('python -c "\nopen(yol, \'w\').write(x)\n"')).toBe(false)
    expect(reddedilirMi('python -c "open(yol, \'w\').write(x)"')).toBe(true)
  })

  it('ARC-349 GERÇEK KANCA SÜRECİ: depo dışı tırnaklı sed GEÇER, korunan dosyaya tırnaklı echo RED', () => {
    const kapi = (komut: string) =>
      spawnSync(process.execPath, [path.resolve(__dirname, '../../../.claude/hooks/bash-write-guard.cjs')], {
        input: JSON.stringify({ session_id: 'test-sid', tool_name: 'Bash', tool_input: { command: komut }, cwd: process.cwd() }),
        encoding: 'utf8',
        timeout: 20_000,
      })
    expect(kapi("sed -i 's/a/b/; s/c/d/' C:/tmp/arc349-yok.md").status).toBe(0)
    // Denetçi B1 girdileri: master'da çıkış 2; yorumdaki kesme işareti / $'..' yorumlayıcı retini GİZLEYEMEZ.
    for (const k of [
      "ls # don't\nnode -e \"require('fs').writeFileSync(p,'b')\"",
      "echo $'\\'' ; python -c \"open(p,'w').write(x)\"",
      "# Recep'in notu\nnode -e \"require('fs').rmSync(p)\"",
      // Güvenlik incelemesi 4: yorumdaki ÇİFT kesme işareti tırnağı satır ötesine taşıyıp kapatır; `2>/dev/null` yazmaVar'ı doldurur.
      "ls 2>/dev/null # it's\nnode -e \"require('fs').writeFileSync(p,1)\" # it's",
      // `$(` içi yeni tırnak bağlamıdır: tutucu birleşim.
      "x=\"$(echo ')\" ; node -e \"require('fs').writeFileSync(p,1)\" # '",
    ]) {
      expect(kapi(k).status, k).toBe(2)
    }
    const red = kapi("echo 'a;b' > eslint.config.cjs")
    expect(red.status).toBe(2)
    expect(red.stderr).toContain('BLOKLANDI')
  })

  it('KAPI AYIRT EDİCİ: aynı dosya, okuma GEÇER — yazma YAKALANIR', () => {
    // Vacuous karşıtı: modül yolu tanıdığı için değil, FİİLİ yazma olduğu için işaretlemeli.
    const yol = 'src/lib/rbac.ts'
    expect(yazmaHedefleri(`cat ${yol}`).hedefler).toEqual([])
    expect(yazmaHedefleri(`sed -i 's/a/b/' ${yol}`).hedefler).toContain(yol)
  })
})
