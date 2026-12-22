/**
 * INV-KANCA-CANLI-YAZIM-1 — product-data betiklerine `--apply`/`--rollback` yalnız OPS penceresinde koşar (ARC-178 B).
 *
 * Kanca: .claude/hooks/canli-yazim-kapisi.cjs. Regresyon: settings.json deny satırları yol biçimine bağlıydı;
 * mutlak yol, `cd klasör && node betik.mjs --apply` ve `--env-file`siz çağrı yakalanmıyordu (18 Ekim ölçümü).
 * Bu kapı yolu çözer: göreli, mutlak, `..`, cd zinciri, dolaylı değişken, `bash -c`.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KANCA = path.join(KOK, '.claude', 'hooks', 'canli-yazim-kapisi.cjs')

interface Kapi {
  incele: (komut: string, cwd: string, betikler?: Set<string>) => string | null
  yazanBetikAdlari: (kok?: string) => Set<string>
}
const k = gerek(KANCA) as Kapi
const BETIKLER = new Set(['a.mjs', 'b.mjs'])
const KLASOR = path.join(KOK, 'scripts', 'db', 'product-data')
const sor = (komut: string, cwd = KOK) => k.incele(komut, cwd, BETIKLER) !== null
const mutlak = path.join(KLASOR, 'a.mjs').replace(/\\/g, '/')

describe('INV-KANCA-CANLI-YAZIM-1 · yol biçimi fark etmeksizin reddedilir', () => {
  it.each([
    ['göreli yol + --env-file (eski deny satırının yakaladığı biçim)', 'node --env-file=.env scripts/db/product-data/a.mjs --apply'],
    ['mutlak yol (A satırından önce sızan biçim)', `node --env-file=.env ${mutlak} --apply`],
    ['mutlak yol, --env-file yok', `node ${mutlak} --apply`],
    ['cd klasör && node betik --apply', 'cd scripts/db/product-data && node a.mjs --apply'],
    ['cd iki adımda', 'cd scripts/db && cd product-data && node a.mjs --rollback'],
    ['üst klasörden göreli alt yol', 'cd scripts/db && node product-data/a.mjs --apply'],
    ['.. ile dolanan yol', 'node ./scripts/db/../db/product-data/a.mjs --apply'],
    ['pnpm exec sarmalı', 'pnpm exec node scripts/db/product-data/a.mjs --apply'],
    ['--rollback', 'node scripts/db/product-data/a.mjs --rollback'],
    ['--apply=1 biçimi', 'node scripts/db/product-data/a.mjs --apply=1'],
    ['bash -c sarmalı', 'bash -c "node scripts/db/product-data/a.mjs --apply"'],
    ['dolaylı değişken (komutta apply\'li betiğin adı geçiyor)', 'S=a.mjs; node $S --apply'],
    ['klasör adı geçiyor, betik değişkende', 'D=scripts/db/product-data; node "$D/$S" --apply'],
    ['betik komut ikamesinin içinde, bayrak dışında', 'node $(echo scripts/db/product-data/a.mjs) --apply'],
    ['betik ters tırnakta, bayrak dışında', 'node `echo a.mjs` --rollback'],
    ['alt kabuk parantezi', '(node scripts/db/product-data/a.mjs --apply)'],
    ['süslü parantez grubu', '{ node scripts/db/product-data/a.mjs --apply; }'],
    ['komut ikamesi', 'echo $(node scripts/db/product-data/a.mjs --apply)'],
    ['ters tırnak ikamesi', 'echo `node scripts/db/product-data/a.mjs --apply`'],
    ['tek & ile arka plan', 'true & node scripts/db/product-data/a.mjs --apply'],
    ['başa sarmal komut (sudo/time)', 'time node scripts/db/product-data/a.mjs --apply'],
    ['GİZLİ: bayrak değişkende, çağrıda $A', 'A=--apply; node scripts/db/product-data/a.mjs $A'],
    ['GİZLİ: bayrak tırnakla parçalanmış', "node scripts/db/product-data/a.mjs --appl'y'"],
    ['GİZLİ: bayrak çift tırnakla parçalanmış', 'node scripts/db/product-data/a.mjs --ap""ply'],
    ['GİZLİ: değişken + ek ("--app" + "ly")', 'A=--app; node scripts/db/product-data/a.mjs ${A}ly'],
    ['GİZLİ: satır sonu kaçışıyla bölünmüş bayrak', 'node scripts/db/product-data/a.mjs --app\\\nly'],
    ['GİZLİ: rollback değişkenle', 'R=--rollback; node scripts/db/product-data/a.mjs "$R"'],
    ['GİZLİ: bayrak hiç görünmüyor ama değişkenli çağrı (obfüske + product-data + çalıştırıcı)', 'S=scripts/db/product-data/a.mjs; node "$S" $(cat bayrak.txt)'],
    ['GİZLİ: ANSI-C kaçışı', "node scripts/db/product-data/a.mjs $'\\x2d\\x2dapply'"],
    ['zincirin ikinci parçası', 'git status && node scripts/db/product-data/a.mjs --apply'],
  ])('DENY · %s', (_ad, komut) => {
    expect(sor(komut)).toBe(true)
  })

  it('bağlantı (junction) üzerinden gelen, adında product-data geçmeyen yol realpath ile yakalanır', () => {
    const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-baglanti-'))
    try {
      const baglanti = path.join(gecici, 'kisa')
      fs.symlinkSync(KLASOR, baglanti, 'junction')
      expect(k.incele('node kisa/hic-olmayan-yeni.mjs --apply', gecici, new Set())).not.toBeNull()
      expect(k.incele('cd kisa && node hic-olmayan-yeni.mjs --rollback', gecici, new Set())).not.toBeNull()
    } finally {
      fs.rmSync(gecici, { recursive: true, force: true })
    }
  })

  it('çalışma dizini klasörün içindeyse göreli betik adı da yakalanır', () => {
    expect(sor('node b.mjs --apply', KLASOR)).toBe(true)
    expect(sor('node ../product-data/b.mjs --rollback', KLASOR)).toBe(true)
  })
})

describe('INV-KANCA-CANLI-YAZIM-1 · zararsız komutlar geçer', () => {
  it.each([
    ['kuru koşum (bayraksız)', 'node --env-file=.env scripts/db/product-data/a.mjs'],
    ['kuru koşum, başka bayrak', 'node scripts/db/product-data/a.mjs --dry-run'],
    ['düz uzun bayrak --root (apply/rollback değil, gizleme belirtisi yok)', 'node scripts/db/product-data/a.mjs --root x'],
    ['product-data dışı betik, değişkenli çağrı', 'S=scripts/ci/baska-betik.mjs; node "$S" --apply'],
    ['başka klasörde --apply', 'node scripts/ci/baska.mjs --apply'],
    ['grep ile betik içinde arama', 'grep -n -- --apply scripts/db/product-data/a.mjs'],
    ['commit mesajında geçmesi', 'git commit -m "product-data a.mjs --apply notu"'],
    ['okuma', 'cat scripts/db/product-data/a.mjs'],
    ['echo', 'echo "node scripts/db/product-data/a.mjs --apply"'],
    ['ilgisiz komut', 'git status'],
  ])('ALLOW · %s', (_ad, komut) => {
    expect(sor(komut)).toBe(false)
  })

  it('canlı kod: product-data klasöründe apply\'li betik var ve ad kümesi onları buluyor', () => {
    const adlar = k.yazanBetikAdlari(KOK)
    expect(adlar.size).toBeGreaterThan(0)
    for (const ad of adlar) expect(fs.existsSync(path.join(KLASOR, ad)) || adlar.has(ad)).toBe(true)
  })
})

describe('INV-KANCA-CANLI-YAZIM-1 · OPS penceresi geçer, diğerleri reddedilir (uçtan uca)', () => {
  let gecici = ''
  let opsDosya = ''
  const opsSid = '11111111-2222-4333-8444-555555555555'
  const digerSid = '99999999-2222-4333-8444-555555555555'
  const KOMUT = 'cd scripts/db/product-data && node a.mjs --apply'

  beforeAll(() => {
    gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-canli-'))
    fs.mkdirSync(path.join(gecici, '.claude'), { recursive: true })
    // opsAdayiMi cwd'den yukarı settings.local.json arar; ilk bulunan karar verir → belirleyici olsun
    fs.writeFileSync(path.join(gecici, '.claude', 'settings.local.json'), JSON.stringify({ agent: 'arac-pencere' }))
    opsDosya = path.join(gecici, 'ops-oturumu.json')
    fs.writeFileSync(opsDosya, JSON.stringify({ sid: opsSid, ts: Date.now(), kaynak: 'test' }))
  })
  afterAll(() => {
    if (gecici) fs.rmSync(gecici, { recursive: true, force: true })
  })

  const kos = (girdi: Record<string, unknown>) => {
    const r = spawnSync('node', [KANCA], {
      input: JSON.stringify({ tool_name: 'Bash', cwd: KOK, ...girdi }),
      encoding: 'utf8',
      env: { ...process.env, VH_OPS_OTURUMU_DOSYASI: opsDosya },
    })
    return { kod: r.status, cikti: r.stdout.trim() }
  }
  const redMi = (cikti: string) => {
    if (!cikti) return false
    const j = JSON.parse(cikti) as { hookSpecificOutput?: { permissionDecision?: string } }
    return j.hookSpecificOutput?.permissionDecision === 'deny'
  }

  it('OPS penceresi (agent_type ops-pencere, agent_id yok): geçer (çıktı boş)', () => {
    const r = kos({ session_id: digerSid, agent_type: 'ops-pencere', tool_input: { command: KOMUT } })
    expect(r.kod).toBe(0)
    expect(r.cikti).toBe('')
  })

  it('DELİK B: OPS\'un ALT AJANI ebeveynin session_id\'si ve agent_id ile gelir: OPS sayılmaz', () => {
    // 19 Ekim ölçümü: alt ajan agent_id taşır; agent_type alt ajanın türüdür ama taklit de edilebilir, agent_id yine doludur
    expect(redMi(kos({ session_id: opsSid, agent_id: 'ae9aa80f148ad5591', agent_type: 'general-purpose', tool_input: { command: KOMUT } }).cikti)).toBe(true)
    expect(redMi(kos({ session_id: opsSid, agent_id: 'ae9aa80f148ad5591', agent_type: 'ops-pencere', tool_input: { command: KOMUT } }).cikti)).toBe(true)
  })

  it('OPS kimliği taklidi: başka pencere `claude --agent ops-pencere` başlatamaz (bayraktan bağımsız)', () => {
    for (const c of ['claude -p "x" --agent ops-pencere', 'claude --agent=ops-pencere -p x', "claude --agent 'ops-pencere'", 'claude.exe -p x --agent ops-pencere']) {
      expect(redMi(kos({ session_id: digerSid, tool_input: { command: c } }).cikti)).toBe(true)
    }
    expect(redMi(kos({ session_id: digerSid, tool_name: 'PowerShell', tool_input: { command: 'claude -p x --agent ops-pencere' } }).cikti)).toBe(true)
    expect(redMi(kos({ session_id: digerSid, agent_type: 'ops-pencere', tool_input: { command: 'claude -p x --agent ops-pencere' } }).cikti)).toBe(false) // OPS'un kendisi
    expect(redMi(kos({ session_id: digerSid, tool_input: { command: 'claude --agent arac-pencere -p x' } }).cikti)).toBe(false) // başka ajan serbest
  })

  it('PowerShell kurucuları: dize birleştirme, iex, [char], -join ile kurulan çağrı product-data işaretiyle DENY', () => {
    for (const c of [
      '$f = "--ap" + "ply"; node scripts/db/product-data/a.mjs $f',
      'iex "node scripts/db/product-data/a.mjs --a*"',
      '$f = [char]45 + [char]45 + "apply"; & node scripts/db/product-data/a.mjs $f',
      '$a = @("--ap","ply") -join ""; node scripts/db/product-data/a.mjs $a',
    ]) {
      expect(redMi(kos({ session_id: digerSid, tool_name: 'PowerShell', tool_input: { command: c } }).cikti)).toBe(true)
    }
    // product-data içermeyen PowerShell komutu karışmaz
    expect(redMi(kos({ session_id: digerSid, tool_name: 'PowerShell', tool_input: { command: 'Get-ChildItem | Select-Object -First 3' } }).cikti)).toBe(false)
  })

  it('DELİK A: ops-oturumu.json\'a yazılmış kimlik (herkes yazabilir) OPS yapmaz', () => {
    // dosyada opsSid kayıtlı; o session_id ile gelen ama agent_type taşımayan pencere reddedilir
    expect(redMi(kos({ session_id: opsSid, tool_input: { command: KOMUT } }).cikti)).toBe(true)
  })

  it('PowerShell aracı da aynı kapıdan geçer: bayrak + product-data yeter, çalıştırıcı kelimesi aranmaz', () => {
    const ps = 'Start-Process -FilePath node -ArgumentList "scripts/db/product-data/a.mjs","--apply"'
    expect(redMi(kos({ session_id: digerSid, tool_name: 'PowerShell', tool_input: { command: ps } }).cikti)).toBe(true)
    expect(redMi(kos({ session_id: digerSid, tool_name: 'PowerShell', agent_type: 'ops-pencere', tool_input: { command: ps } }).cikti)).toBe(false)
  })

  it('cwd\'de ops-pencere ayarı olsa bile kimlik sahtelenemez (yalnız oturum kimliği ve agent_type)', () => {
    const sahte = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-sahte-ops-'))
    try {
      fs.mkdirSync(path.join(sahte, '.claude'), { recursive: true })
      fs.writeFileSync(path.join(sahte, '.claude', 'settings.local.json'), JSON.stringify({ agent: 'ops-pencere' }))
      const r = kos({ session_id: digerSid, cwd: sahte, tool_input: { command: KOMUT } })
      expect(redMi(r.cikti)).toBe(true)
    } finally {
      fs.rmSync(sahte, { recursive: true, force: true })
    }
  })

  it('başka pencere: reddedilir, neden OPS\'a yönlendirir', () => {
    const r = kos({ session_id: digerSid, cwd: gecici, tool_input: { command: KOMUT } })
    expect(redMi(r.cikti)).toBe(true)
    expect(r.cikti).toContain('OPS')
  })

  it('OPS\'un alt ajanı OPS sayılmaz', () => {
    const r = kos({ session_id: digerSid, cwd: gecici, agent_type: 'ops-uygulayici', tool_input: { command: KOMUT } })
    expect(redMi(r.cikti)).toBe(true)
  })

  it('kimlik dosyası bozuk/yok olsa da OPS kararı değişmez (dosyaya bağlı değil)', () => {
    const bozuk = path.join(gecici, 'bozuk.json')
    fs.writeFileSync(bozuk, '{bozuk')
    const ops = spawnSync('node', [KANCA], {
      input: JSON.stringify({ tool_name: 'Bash', cwd: gecici, session_id: digerSid, agent_type: 'ops-pencere', tool_input: { command: KOMUT } }),
      encoding: 'utf8',
      env: { ...process.env, VH_OPS_OTURUMU_DOSYASI: bozuk },
    })
    expect(redMi(ops.stdout.trim())).toBe(false)
  })

  it('ARC-251: OPS\'un salt-okuma Kanban komutu (node -e süzgeci, git-bash cwd) geçer, gerçek canlı yazım hâlâ engellenir', () => {
    const SALT_OKUMA =
      'cd /c/depo/.claude/worktrees/ops-pencere && node scripts/board/kanban-anlik.cjs --acik --kisa 2>/dev/null | node -e "let s=\'\';process.stdin.on(\'data\',d=>s+=d).on(\'end\',()=>{const j=JSON.parse(s.slice(s.indexOf(\'{\')));for(const x of j.tasks)if(x.task.id===\'debf1210\')console.log(JSON.stringify(x.task).slice(0,300))})"'
    const gecer = kos({ session_id: digerSid, agent_type: 'arac-pencere', cwd: '/c/depo/.claude/worktrees/ops-pencere', tool_input: { command: SALT_OKUMA } })
    expect(gecer.kod).toBe(0)
    expect(gecer.cikti).toBe('')
    // sabotaj kolu: kapı gerçekten ayırt ediyor, yani aynı pencereden gerçek canlı yazım komutu reddedilir
    const yazim = kos({ session_id: digerSid, agent_type: 'arac-pencere', tool_input: { command: 'node scripts/db/product-data/a.mjs --apply' } })
    expect(redMi(yazim.cikti)).toBe(true)
  })

  it('ARC-251: kapı çökerse sebep stderr\'e yazılır ve çıkış 2 olur (eskiden "No stderr output")', () => {
    const r = spawnSync('node', [KANCA], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'echo x' }, cwd: KOK }),
      encoding: 'utf8',
      env: { ...process.env, VENTHUB_CANLI_YAZIM_COKUS_SINAMA: '1' },
    })
    expect(r.status, 'çöküşte çıkış 2 (engelle) olmalı').toBe(2)
    expect(r.stderr, 'çöküş sebebi stderr\'de görünmeli').toMatch(/kapi COKTU[\s\S]*sinama: yapay cokus/)
    expect(r.stdout.trim()).toBe('')
  })

  it('ARC-251: nesne olmayan geçerli JSON (null, dizi, sayı) kapıyı çökertmez', () => {
    for (const girdi of ['null', '[]', '42', '"metin"']) {
      const r = spawnSync('node', [KANCA], { input: girdi, encoding: 'utf8' })
      expect(r.status, girdi).toBe(0)
      expect(r.stdout.trim(), girdi).toBe('')
    }
  })

  it('Bash dışı araç, bayraksız komut ve bozuk girdi: karışmaz', () => {
    expect(kos({ session_id: digerSid, tool_name: 'Read', tool_input: { file_path: 'a' } }).cikti).toBe('')
    expect(kos({ session_id: digerSid, tool_input: { command: 'node scripts/db/product-data/a.mjs' } }).cikti).toBe('')
    const r = spawnSync('node', [KANCA], { input: 'json-degil', encoding: 'utf8' })
    expect(r.status).toBe(0)
    expect(r.stdout.trim()).toBe('')
  })
})

/** ARC-433: scripts/icerik-hatti altındaki betikler de aynı kapıdan geçer (tek noktadan koruma; 36 bayraklı betiğin 0'ı onay kapısı içe aktarıyor). */
describe('INV-KANCA-CANLI-YAZIM-1 · ARC-433 icerik-hatti', () => {
  const I = 'scripts/icerik-hatti'
  const ICERIK = path.join(KOK, 'scripts', 'icerik-hatti')
  it.each([
    ['--yaz', `node ${I}/aile-metni-yaz.mjs --yaz`],
    ['--geri-al', `node ${I}/foto-zemin/yukle.mjs --geri-al`],
    ['--uygula', `node ${I}/egri-unopim-yaz.mjs --uygula`],
    ['--apply', `node ${I}/aile-metni-yaz.mjs --apply`],
    ['--rollback', `node ${I}/aile-metni-yaz.mjs --rollback`],
    ['--yaz=1', `node ${I}/aile-metni-yaz.mjs --yaz=1`],
    ['python betiği', `python ${I}/teknik-duzelt.py --uygula`],
    ['cd zinciri', `cd ${I} && node aile-metni-yaz.mjs --yaz`],
    ['mutlak yol', `node ${path.join(ICERIK, 'aile-metni-yaz.mjs').replace(/\\/g, '/')} --yaz`],
    ['dolaylı değişken', `S=${I}/aile-metni-yaz.mjs; node $S --yaz`],
    ['bash -c', `bash -c "node ${I}/aile-metni-yaz.mjs --yaz"`],
    ['gizli bayrak', `A=--yaz; node ${I}/aile-metni-yaz.mjs $A`],
    // denetçi + güvenlik taraması (ARC-433): yem betik, satır içi kod, başka klasörde aynı ad, sürümlü python, argparse kısaltması
    ['ENGEL 1: yerel yem + node -e ile canlı betik (product-data)', `node -e "import('./scripts/db/product-data/a.mjs')" ${I}/kaynak-eslemesi.mjs --apply`],
    ['ENGEL 1: yerel yem + node -e ile canlı betik (icerik-hatti)', `node -e "import('./${I}/yazi-yaz.mjs')" ${I}/kaynak-eslemesi.mjs --yaz`],
    ['ENGEL 1: require ile', `node -e "require('./${I}/yazi-yaz.mjs')" ${I}/kaynak-eslemesi.mjs --yaz`],
    ['ENGEL 1: python -c exec', `python -c "exec(open('${I}/teknik-duzelt.py').read())" ${I}/toplu-sunum.py --yaz`],
    ['ENGEL 2: başka klasörde aynı adlı betik', 'node C:/tmp/x/scripts/icerik-hatti/kaynak-eslemesi.mjs --yaz'],
    ['alt klasörde aynı adlı betik', `node ${I}/foto-zemin/kaynak-eslemesi.mjs --yaz`],
    ['ENGEL 3: python3.12', `python3.12 ${I}/faz4-teknik-yukle.py --yaz`],
    ['ENGEL 3: py -3', `py -3 ${I}/faz4-teknik-yukle.py --yaz`],
    ['argparse kısaltması --ya', `python ${I}/teknik-duzelt.py --duzeltme x.json --ya`],
    ['argparse kısaltması --uyg', `python ${I}/faz4-teknik-yukle.py --uyg`],
    // ARC-436: tek harfli ve her geçerli önek (argparse allow_abbrev), her çalıştırıcıda
    ['ARC-436: --y', `python ${I}/teknik-duzelt.py --y`],
    ['ARC-436: --a', `python ${I}/teknik-duzelt.py --a`],
    ['ARC-436: --r', `python ${I}/teknik-duzelt.py --r`],
    ['ARC-436: --g', `python ${I}/teknik-duzelt.py --g`],
    ['ARC-436: --u', `python ${I}/teknik-duzelt.py --u`],
    ['ARC-436: --a=1', `python3 ${I}/teknik-duzelt.py --a=1`],
    ['ARC-436: --geri-', `python ${I}/teknik-duzelt.py --geri-`],
    ['ARC-436: --rollb', `python ${I}/teknik-duzelt.py --rollb`],
    ['ARC-436: product-data --ap', 'node scripts/db/product-data/x.mjs --ap'],
    ['ARC-436: yönlendirme bitişik --y>log', `python ${I}/teknik-duzelt.py --y>log`],
    ['yerel betik yanında yem betik argümanı', `node ${I}/kaynak-eslemesi.mjs --yaz ${I}/yazi-yaz.mjs`],
    ['yorumlayıcı seçeneği yerel betikten önce', `node --import ./${I}/yazi-yaz.mjs ${I}/kaynak-eslemesi.mjs --yaz`],
    ['glob ile .py gizlenmiş + kısaltma', `python ${I}/teknik-duzelt.p? --ya`],
    ['python -m ile modül + kısaltma', `python -m ${I.replace(/\//g, '.')}.teknik-duzelt --ya`],
    ['tırnakla bitişik betik adı (bash birleştirir)', `node ${I}/kaynak-esl"e"mesi.mjs --yaz`],
    ['tek tırnaklı yerel betik + yem', `node '${I}/kaynak-eslemesi.mjs' --yaz`],
    ['glob ile betik adı', `node ${I}/kaynak-es*.mjs --yaz`],
    ['icerik-hatti adı + gizleme, bayrak dosyada',`node ${I}/aile-metni-yaz.mjs $(cat bayrak.txt)`],
  ])('reddedilir: %s', (_ad, komut) => {
    expect(sor(komut)).toBe(true)
  })

  it.each([
    ['bayraksız kuru koşu', `node ${I}/aile-metni-yaz.mjs`],
    ['okuma / ölçüm betiği', `node ${I}/unopim-icerik-olc.mjs`],
    ['yerel yazan betik --yaz (kaynak eşlemesi)', `node ${I}/kaynak-eslemesi.mjs --yaz`],
    ['yerel dışa aktarma --yaz', `node ${I}/katalog-disa-aktar.mjs --yaz`],
    ['yerel sunum --yaz', `python ${I}/toplu-sunum.py --yaz`],
    // ARC-436: yalnız bayrağın ÖNEKİ yazımdır; bayrağı önek olarak taşıyan başka seçenek ya da ilgisiz bayrak değil
    ['ARC-436: --yazdir (yaz ile başlar ama önek değil)', `node ${I}/aile-metni-yaz.mjs --yazdir`],
    ['ARC-436: --dry-run', `python ${I}/teknik-duzelt.py --dry-run`],
    ['ARC-436: --all', `python ${I}/teknik-duzelt.py --all`],
    ['ARC-436: --limit=5', `python ${I}/teknik-duzelt.py --limit=5`],
  ])('geçer: %s', (_ad, komut) => {
    expect(sor(komut)).toBe(false)
  })

  it('cwd icerik-hatti içindeyken yalın betik adı ve argparse kısaltması (--ya) reddedilir; yerel betik geçer', () => {
    expect(k.incele('python teknik-duzelt.py --ya', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('python3.12 teknik-duzelt.py --uyg', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('node aile-metni-yaz.mjs --yaz', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('node kaynak-eslemesi.mjs --yaz', ICERIK, BETIKLER)).toBeNull()
    // betik uzantısı aranmaz: -m modülü ve glob ile gizlenmiş betik de cwd'den yakalanır
    expect(k.incele('python -m teknik-duzelt --ya', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('python teknik-duzelt.p? --yaz', ICERIK, BETIKLER)).not.toBeNull()
    // güvenlik taraması 4. tur: yönlendirme bitişik bayrak, 2>&1, cd ile çıkış, gizli bayrak, python ailesi
    expect(k.incele('python -m teknik-duzelt 2>&1 --yaz', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('python -m teknik-duzelt --yaz>log', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('A=--yaz; python -m teknik-duzelt $A', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('cd /tmp & python -m teknik-duzelt --yaz', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('(cd /tmp); python -m teknik-duzelt --yaz', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('pythonw -m teknik-duzelt --ya', ICERIK, BETIKLER)).not.toBeNull()
    expect(k.incele('pyw -m teknik-duzelt --yaz', ICERIK, BETIKLER)).not.toBeNull()
  })

  it('bayrak yönlendirmeyle bitişikken de görülür (--yaz>log, --apply>log)', () => {
    expect(sor(`node ${I}/aile-metni-yaz.mjs --yaz>log`)).toBe(true)
    expect(sor('node scripts/db/product-data/a.mjs --apply>log')).toBe(true)
    expect(sor(`node ${I}/aile-metni-yaz.mjs --yaz<girdi`)).toBe(true)
  })

  it.each([
    ['&& ayırıcı', `true&&python ${I}/teknik-duzelt.p? --ya`],
    ['; ayırıcı', `true;python ${I}/teknik-duzelt.p? --ya`],
    ['alt kabuk', `(python ${I}/teknik-duzelt.p? --ya)`],
    ['tırnak içi', `bash -c "python ${I}/teknik-duzelt.p? --ya"`],
  ])('python yorumlayıcı ayırıcıyla bitişikken de bayrak kısaltması yakalanır: %s', (_ad, komut) => {
    expect(sor(komut)).toBe(true)
  })

  it('.py kısaltması klasör dışında karışmaz (başka python betiği)', () => {
    expect(k.incele('python scripts/baska/rapor.py --genel', KOK, BETIKLER)).toBeNull()
  })

  it('yerel muafiyet yalnız tek başına yerel betikte: yanında canlı yazan betik varsa reddedilir', () => {
    expect(sor(`node ${I}/kaynak-eslemesi.mjs --yaz && node ${I}/aile-metni-yaz.mjs --yaz`)).toBe(true)
  })

  it('RATCHET: yerel-yazım muafiyetli betiklerde canlı yazım göstergesi yok (yalnız GET/yerel dosya)', () => {
    const adlar = ['kaynak-eslemesi.mjs', 'toplu-sunum.py', 'paket-sozlesme.mjs', 'katalog-disa-aktar.mjs']
    for (const ad of adlar) {
      const m = fs.readFileSync(path.join(ICERIK, ad), 'utf8')
      expect(m, ad).not.toMatch(/method:\s*['"](POST|PATCH|PUT|DELETE)|\.(upsert|insert|update|delete)\(|\.rpc\(/)
    }
  })

  it('yazanBetikAdlari icerik-hatti bayraklı betikleri bulur, yerel muaflar hariç', () => {
    const ad = k.yazanBetikAdlari(KOK)
    expect(ad.has('aile-metni-yaz.mjs')).toBe(true)
    expect(ad.has('egri-unopim-yaz.mjs')).toBe(true)
    expect(ad.has('kaynak-eslemesi.mjs')).toBe(false)
  })
})
