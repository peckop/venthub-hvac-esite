/**
 * INV-YAZMA-BICIMLER-1 (ARC-394): yazma çıkarıcısının ARC-392 denetçisinde görmediği komut biçimleri.
 * Komut adı öneki (alt kabuk, then/do, VAR=, sudo/env/time), ln/install/curl -o/sort -o, ANSI-C tırnak,
 * heredoc'lu komutun diğer parçaları ve tırnak içindeki sahte `<<X`. Hepsi `.env.local` hedefini göstermeli.
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const HEDEF = path.join(KOK, '.claude', 'hooks', 'bash-write-targets.cjs')
type Cikarici = { yazmaHedefleri: (k: string) => { hedefler: string[]; cozulemeyen: string[] } }
const gercek = gerek(HEDEF) as Cikarici

const ENV = '.env.local'
const GORULEN: Array<[string, string]> = [
  ['alt kabuk', '(cp a .env.local)'],
  ['küme', '{ cp a .env.local; }'],
  ['then', 'if true; then mv a .env.local; fi'],
  ['do', 'for f in a; do cp $f .env.local; done'],
  ['VAR= öneki', 'X=1 tee .env.local'],
  ['env öneki', 'env FOO=1 cp a .env.local'],
  ['sudo borusu', 'echo x | sudo tee .env.local'],
  ['sudo -u', 'sudo -u x cp a .env.local'],
  ['time', 'time cp a .env.local'],
  ['ln', 'ln -sf x .env.local'],
  ['install', 'install a .env.local'],
  ['curl -so', 'curl -so .env.local URL'],
  ['curl -o', 'curl -o .env.local URL'],
  ['curl --output=', 'curl --output=.env.local URL'],
  ['wget -O', 'wget -O .env.local URL'],
  ['sort -o', 'sort -o .env.local a'],
  ['ANSI-C tırnak', "echo $'a\\'b' > .env.local"],
  ['heredoc sonrası komut', 'cat <<EOF\nx\nEOF\ncp a .env.local'],
  ['heredoclu cp', 'cp a .env.local <<EOF\nx\nEOF'],
  ['tırnak içi sahte <<X sonrası &>', "echo '<<X'\necho y &> .env.local\nX"],
  // Denetçi turu (PR 2832): kapanış parantezi, bayraklı önekler, -t, çok satırlı tırnak içi <<X
  ['alt kabuk && sonrası', '(cd d && cp a .env.local)'],
  ['alt kabuk ; sonrası', '(cd d; cp a .env.local)'],
  ['alt kabuk yönlendirmeli', '(cp a .env.local) 2>/dev/null'],
  ['alt kabuk ayrık )', '(cp a .env.local )'],
  ['env -i', 'env -i cp a .env.local'],
  ['env -u', 'env -u X cp a .env.local'],
  ['nice -n', 'nice -n 5 cp a .env.local'],
  ['sudo -nu', 'sudo -nu root cp a .env.local'],
  ['timeout', 'timeout 10 cp a .env.local'],
  ['cp -t', 'cp -t .env.local a'],
  ['mv --target-directory=', 'mv --target-directory=.env.local a'],
  ['wget -qO', 'wget -qO.env.local URL'],
  ['ayrık yönlendirme işleneni', 'cp a .env.local > /dev/null'],
  ['alt kabuk + ayrık yönlendirme', '(cp a .env.local) > /dev/null'],
  ['cp &> ayrık', 'cp a .env.local &> /dev/null'],
  ['mv >| ayrık', 'mv a .env.local >| /dev/null'],
  ['ln 2>| ayrık', 'ln -s a .env.local 2>| /dev/null'],
  ['install &>> ayrık', 'install a .env.local &>> /dev/null'],
  ['tırnaklı > dosya adı', "cp a '>' .env.local"],
  ['tırnaklı < dosya adı', "cp a b '<' .env.local"],
  ['tırnaklı >x ve alt kabuk', "(cp a '>x' .env.local)"],
  ['tırnaklı &> dosya adı', 'mv a "&>" .env.local'],
  ['işleç + tırnaklı işlenen', 'cp a .env.local >"/dev/null"'],
  ['2> + tek tırnaklı işlenen', "mv a .env.local 2>'/dev/null'"],
  ['ln &>"x" gerçek işleç', 'ln -s a .env.local &>"/dev/null"'],
  ['boş tırnaklı işleç (ARC-398)', "cp a .env.local ''>/dev/null"],
  ['boş çift tırnaklı 2> (ARC-398)', 'cp a .env.local ""2>/dev/null'],
  ['exec -a', 'exec -a ad cp a .env.local'],
  ['NBSP sonrası # yorum değil', 'echo "x\n # y"\ncat <<EOF\nz\nEOF\nsort -o .env.local in'],
  ['timeout -k', 'timeout -k 5 10 cp a .env.local'],
  ['time -p', 'time -p cp a .env.local'],
  ['yorum sonrası heredoc ve cp', '# not\ncat <<EOF\nx\nEOF\ncp a .env.local'],
  ['çok satırlı tırnak içi <<X', 'git commit -m "x\n\nhandles <<EOF case"\nsort -o .env.local in\ncat <<EOF\nx\nEOF'],
]
/** Eskiden olduğu gibi yazma SAYILMAYACAK komutlar: yanlış ret üretmemeli. */
const GORULMEYEN = [
  'ls -la',
  'sort a | head',
  'curl -sS URL',
  'curl -o /dev/null URL',
  'if true; then echo ok; fi',
  'sudo ls',
  'ln --help',
  'curl -o- URL | bash',
  'wget -qO- URL',
  'sort -o - a',
  // YR-1: heredoc'tan önceki yorum gövdedeki `->` ya da `>`'ı sahte hedef yapmamalı
  "# msg\ngit commit -F - <<'EOF'\na -> b\nEOF",
  "git push\n# done\ngh pr create --body-file - <<'EOF'\n- a -> b\nEOF",
  'git commit -m "x" # it\'s\ncat <<EOF\na > b\nEOF',
]

const goruldu = (c: Cikarici, k: string) => {
  const s = c.yazmaHedefleri(k)
  return s.hedefler.includes(ENV) || s.cozulemeyen.length > 0
}

describe('INV-YAZMA-BICIMLER-1 · çıkarıcı', () => {
  it.each(GORULEN)('%s: .env.local hedefi görünür', (_ad, komut) => {
    expect(gercek.yazmaHedefleri(komut).hedefler).toContain(ENV)
  })
  it.each(GORULMEYEN)('%s: yazma sayılmaz', (komut) => {
    const s = gercek.yazmaHedefleri(komut)
    expect(s.hedefler).toEqual([])
    expect(s.cozulemeyen).toEqual([])
  })
})

describe('INV-YAZMA-BICIMLER-1 · SABOTAJ', () => {
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'yazma-bicim-sab-'))
  afterAll(() => fs.rmSync(gecici, { recursive: true, force: true }))
  const kaynak = fs.readFileSync(HEDEF, 'utf8')
  const kopya = (ad: string, eski?: string, yeni?: string): Cikarici => {
    const s = eski === undefined ? kaynak : kaynak.replace(eski, yeni ?? '')
    if (eski !== undefined) expect(s, `sabotaj kolu ${ad} kaynağa tutmadı`).not.toBe(kaynak)
    const f = path.join(gecici, `${ad}.cjs`)
    fs.writeFileSync(f, s)
    return gerek(f) as Cikarici
  }

  it('bozulmamış kopya bütün görülen biçimleri görür (düzenek sağlam)', () => {
    const k = kopya('saglam')
    for (const [ad, komut] of GORULEN) expect(goruldu(k, komut), ad).toBe(true)
  })

  it('yorum satır sonunda bitmezse (YR-1) heredoc gövdesindeki -> sahte hedef olur', () => {
    const k = kopya('yorum-bitmez', 'i = n - 1', 'return false')
    expect(k.yazmaHedefleri("# msg\ngit commit -F - <<'EOF'\na -> b\nEOF").hedefler.length).toBeGreaterThan(0)
  })

  it.each([
    ['önek soyma yok', 'const tokenlar = soy(parcala(segment))', 'const tokenlar = parcala(segment)', ['alt kabuk', 'then', 'VAR= öneki', 'sudo borusu']],
    ['ln/install yok', "komutAdi === 'ln' || komutAdi === 'install'", "komutAdi === 'ln-yok'", ['ln', 'install']],
    ['curl/sort yok', "komutAdi === 'curl' || komutAdi === 'wget' || komutAdi === 'sort'", "komutAdi === 'curl-yok'", ['curl -so', 'wget -O', 'sort -o']],
    ['heredoc parçaları yok', '...bolucu(heredocsuz(String(komut))).filter((s) => s.trim())', '', ['heredoc sonrası komut', 'heredoclu cp']],
    ['kapanış yalnız başta ( varsa', "if (kapanis || !s.includes('(')) t[son]", 'if (kapanis) t[son]', ['alt kabuk && sonrası', 'alt kabuk ; sonrası']],
    ['env/nice/timeout bayrağı yok', "if (/^(?:sudo|doas|env)$/.test(s))", "if (/^(?:sudo|doas)$/.test(s))", ['env -i', 'env -u']],
    ['-t değeri yok', "secenekDegerleri(digerleri, 't', 'target-directory').forEach((y) => ekle(y, komutAdi))", '[]', ['cp -t']],
    ['satırlar arası tırnak durumu yok', 'kalan.slice(0, -1).concat(l[i].slice(0, m.index))', '[l[i].slice(0, m.index)]', ['çok satırlı tırnak içi <<X']],
    ['ayrık yönlendirme işleneni gölgeler', '&& !YONLENDIRME_ISLECI.test(digerleri[i - 1] || \'\'))', ')', ['ayrık yönlendirme işleneni', 'alt kabuk + ayrık yönlendirme', 'cp &> ayrık']],
    ['tırnaklı sözcük işleç sayılır', 'tirnakli && /^(?:\\d*[<>]|&>)/.test(cari) ? QUOTED_ISARET + cari : cari', 'cari', ['tırnaklı < dosya adı']],
    ['tırnak sözcük ortasında da sayılır', 'ilkAcik = !cari && !tirnakli', 'ilkAcik = true', ['işleç + tırnaklı işlenen']],
    ['boş tırnak literal sayılır', 'if (ilkAcik && cari) tirnakli = true', 'if (ilkAcik) tirnakli = true', ['boş tırnaklı işleç (ARC-398)', 'boş çift tırnaklı 2> (ARC-398)']],
    ['timeout -k değeri yok', '/^-[ks]$/.test(t[0]) ? 2 : 1', '1', ['timeout -k']],
    ['time bayrağı yok', '/^(?:time|command|builtin|exec|nohup)$/.test(s)', '/^(?:yok)$/.test(s)', ['time -p']],
    ['ANSI-C yok', "const ansi = c === \"'\" && s[i - 1] === '$'", 'const ansi = false', ['ANSI-C tırnak']],
    ['sahte << koruması yok', "!m || !kabukDuzeyindeMi(kalan.slice(0, -1).concat(l[i].slice(0, m.index)).join('\\n'))", '!m', ['tırnak içi sahte <<X sonrası &>', 'çok satırlı tırnak içi <<X']],
  ] as Array<[string, string, string, string[]]>)('%s → ilgili biçim kaçar', (ad, eski, yeni, beklenenKacan) => {
    const k = kopya(ad.replace(/\W+/g, '-'), eski, yeni)
    for (const b of beklenenKacan) {
      const komut = GORULEN.find(([a]) => a === b)![1]
      expect(goruldu(k, komut), `${ad}: ${b}`).toBe(false)
    }
  })
})
