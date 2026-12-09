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

  it.each([
    ['önek soyma yok', 'const tokenlar = soy(parcala(segment))', 'const tokenlar = parcala(segment)', ['alt kabuk', 'then', 'VAR= öneki', 'sudo borusu']],
    ['ln/install yok', "komutAdi === 'ln' || komutAdi === 'install'", "komutAdi === 'ln-yok'", ['ln', 'install']],
    ['curl/sort yok', "komutAdi === 'curl' || komutAdi === 'wget' || komutAdi === 'sort'", "komutAdi === 'curl-yok'", ['curl -so', 'wget -O', 'sort -o']],
    ['heredoc parçaları yok', '...bolucu(heredocsuz(String(komut))).filter((s) => s.trim())', '', ['heredoc sonrası komut', 'heredoclu cp']],
    ['ANSI-C yok', "const ansi = c === \"'\" && s[i - 1] === '$'", 'const ansi = false', ['ANSI-C tırnak']],
    ['sahte << koruması yok', '!m || !kabukDuzeyindeMi(l[i].slice(0, m.index))', '!m', ['tırnak içi sahte <<X sonrası &>']],
  ] as Array<[string, string, string, string[]]>)('%s → ilgili biçim kaçar', (ad, eski, yeni, beklenenKacan) => {
    const k = kopya(ad.replace(/\W+/g, '-'), eski, yeni)
    for (const b of beklenenKacan) {
      const komut = GORULEN.find(([a]) => a === b)![1]
      expect(goruldu(k, komut), `${ad}: ${b}`).toBe(false)
    }
  })
})
