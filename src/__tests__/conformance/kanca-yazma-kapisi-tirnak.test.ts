/**
 * INV-YAZMA-TIRNAK-1 (ARC-398, ARC-399): tırnaklı işleç ayrımı ve ayrık girdi yönlendirmesi.
 * Kural: bir sözcük YALNIZ tamamı tırnak içindeyse literaldir (`'>'`, `"<"`, `'>x'`); kısmen tırnaklı (`''>x`, `'2'>x`,
 * `>"x"`) gerçek işleçtir. Tırnaksız ayrık `<`/`<<`/`0<` işleneniyle atlanır, komut adından önce de.
 * PR 2832'de "başı tırnak" ve "içi dolu" sezgileri bu ayrımı yapmadığı için üç kez regresyon getirmişti.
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

/** `.env.local` hedefi görünmeli (ya da fail-closed ret). */
const GORULEN: Array<[string, string]> = [
  ['tırnaklı > dosya adı', "cp a '>' .env.local"],
  ['tırnaklı < dosya adı', 'cp a b "<" .env.local'],
  ['tırnaklı &> dosya adı', 'cp a b "&>" .env.local'],
  ['tırnaklı >x dosya adı', "cp a '>x' .env.local"],
  ['ln tırnaklı >', "ln -s a '>' .env.local"],
  ['boş tırnaklı işleç', "cp a .env.local ''>/dev/null"],
  ['boş çift tırnaklı 2>', 'cp a .env.local ""2>/dev/null'],
  ['tırnaklı fd rakamı', "cp a .env.local '2'>/dev/null"],
  ['çift tırnaklı fd rakamı', 'cp a .env.local "1">/dev/null'],
  ['işleç + tırnaklı işlenen', 'cp a .env.local >"/dev/null"'],
  ['2> + tek tırnaklı işlenen', "cp a .env.local 2>'/dev/null'"],
  ['ayrık < işleneni', 'cp a .env.local < /dev/null'],
  ['ayrık 0< işleneni', 'cp a .env.local 0< /dev/null'],
  ['ayrık << işleneni', 'cp a .env.local << EOF\nx\nEOF'],
  ['komuttan önce ayrık <', '< /dev/null rm .env.local'],
  ['komuttan önce ayrık < ve cp', '< x cp a .env.local'],
  ['komuttan önce bitişik <x', '<x cp a .env.local'],
]

/** Tırnaklı `>` bir ARGÜMAN: sahte yazma hedefi üretmemeli. */
const SAHTE_HEDEF_YOK = [
  "grep '>' f",
  'grep ">" f',
  'grep ">>" f | wc -l',
  'printf "%s" ">x"',
  'echo "a > b"',
  "echo x '>' .env.local",
]

const goruldu = (c: Cikarici, k: string) => {
  const s = c.yazmaHedefleri(k)
  return s.hedefler.includes(ENV) || s.cozulemeyen.length > 0
}

describe('INV-YAZMA-TIRNAK-1 · çıkarıcı', () => {
  it.each(GORULEN)('%s: .env.local hedefi görünür', (_ad, komut) => {
    expect(gercek.yazmaHedefleri(komut).hedefler).toContain(ENV)
  })
  it.each(SAHTE_HEDEF_YOK)('%s: sahte hedef yok', (komut) => {
    expect(gercek.yazmaHedefleri(komut).hedefler).toEqual([])
  })
  it('tırnaklı literal gerçek dosya adı olarak hedeftir (önek sızmaz)', () => {
    expect(gercek.yazmaHedefleri("mv '>x' y").hedefler).toEqual(expect.arrayContaining(['y', '>x']))
    expect(gercek.yazmaHedefleri('cp a b ">"').hedefler).toContain('>')
  })
})

describe('INV-YAZMA-TIRNAK-1 · SABOTAJ', () => {
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'yazma-tirnak-sab-'))
  afterAll(() => fs.rmSync(gecici, { recursive: true, force: true }))
  const kaynak = fs.readFileSync(HEDEF, 'utf8')
  const kopya = (ad: string, eski?: string, yeni?: string): Cikarici => {
    const s = eski === undefined ? kaynak : kaynak.replace(eski, yeni ?? '')
    if (eski !== undefined) expect(s, `sabotaj kolu ${ad} kaynağa tutmadı`).not.toBe(kaynak)
    const f = path.join(gecici, `${ad}.cjs`)
    fs.writeFileSync(f, s)
    return gerek(f) as Cikarici
  }

  it('bozulmamış kopya bütün beklentileri karşılar (düzenek sağlam)', () => {
    const k = kopya('saglam')
    for (const [ad, komut] of GORULEN) expect(goruldu(k, komut), ad).toBe(true)
    for (const komut of SAHTE_HEDEF_YOK) expect(k.yazmaHedefleri(komut).hedefler, komut).toEqual([])
  })

  it.each([
    // tamamı tırnaklı işareti yok → tırnaklı `<` işlenen yutar ya da tırnaklı `>` sahte hedef olur
    ['işaret hiç konmaz', 'tirnakli && !disarida && /^(?:\\d*[<>]|&>)/.test(cari) ? QUOTED_ISARET + cari : cari', 'cari', ['tırnaklı < dosya adı', 'tırnaklı &> dosya adı'], ["grep '>' f", 'printf "%s" ">x"']],
    // her tırnaklı sözcük işaretlenir (kısmen tırnaklı da) → gerçek işleç gizlenir
    ['kısmen tırnaklı da işaretlenir', 'tirnakli && !disarida &&', 'tirnakli &&', ['tırnaklı fd rakamı', 'çift tırnaklı fd rakamı'], []],
    // tırnaksız ayrık < işleneni atlanmaz
    ['ayrık < atlanmaz', 'if (/^\\d*<{1,3}-?$/.test(t[i])) i++', 'if (false) i++', ['ayrık < işleneni', 'ayrık 0< işleneni'], []],
  ] as Array<[string, string, string, string[], string[]]>)('%s → ilgili beklenti kırılır', (ad, eski, yeni, kacan, sahte) => {
    const k = kopya(ad.replace(/\W+/g, '-'), eski, yeni)
    for (const b of kacan) {
      const komut = GORULEN.find(([a]) => a === b)![1]
      expect(goruldu(k, komut), `${ad}: ${b}`).toBe(false)
    }
    for (const komut of sahte) expect(k.yazmaHedefleri(komut).hedefler.length, `${ad}: ${komut}`).toBeGreaterThan(0)
  })
})
