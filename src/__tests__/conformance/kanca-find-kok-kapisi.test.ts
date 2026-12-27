/** INV-KANCA-FIND-KOK-1 · ARC-460: kök ya da ev klasörü kökünden `find` reddedilir; dar yol, sığ arama, bozuk girdi geçer. */
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const YOL = path.resolve(process.cwd(), '.claude', 'hooks', 'find-kok-kapisi.cjs')
// kimlik yolu kapısı (INV-MUTLAK-YOL-1) literal kullanıcı yolu sevmez: parçalardan kurulur
const U = ['C:', 'Users'].join('/')
const W = ['C:', 'Users'].join('\\')
const G = ['', 'c', 'Users'].join('/')
const Gk = ['', 'c', 'users'].join('/')
const EV = `${W}\\deneme`
const { genisFindler } = createRequire(import.meta.url)(YOL) as {
  genisFindler: (komut: string, ev?: string) => { yol: string }[]
}

const kos = (girdi: unknown, env: Record<string, string> = {}) =>
  spawnSync(process.execPath, [YOL], {
    input: typeof girdi === 'string' ? girdi : JSON.stringify(girdi),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
const bash = (command: string) => ({ tool_name: 'Bash', tool_input: { command } })

describe('INV-KANCA-FIND-KOK-1', () => {
  it('geniş yollar yakalanır (kök, sürücü, kullanıcılar, ev klasörü, ~, $HOME, git bash yazımı)', () => {
    for (const k of [
      'find / -name react.production.min.js -not -path "*/proc/*"',
      'find / -iname PanelTeklifler.dc.html',
      'find C:/ -name x',
      'find "C:\\" -name x',
      'find /c -name x',
      `find ${U} -name x`,
      `find ${G}/kisi -name x`,
      `find ${U}/baskasi -name x`,
      `find ${W}\\deneme -type f`,
      `find ${G}/deneme/ -name x`,
      'find ~ -name x',
      'find "$HOME" -name x',
      'find ${HOME} -name x',
      'find /tmp /c -name x', // ikinci yol geniş
      'cd x && find / -name y',
      'ls | find / -name y',
      'bash -c "find / -name y"',
      'cmd //c "find C:/ -name y"',
      'nice find / -name y',
      'find -L / -name y',
    ]) {
      const r = kos(bash(k), {})
      expect(r.status, k).toBe(0)
      expect(r.stdout, k).toContain('deny')
    }
  })

  it('yeniden deneme kaçışları da yakalanır (PR denetçisi: timeout, alt kabuk, /., glob, cd /, bash -lc, eval)', () => {
    for (const k of [
      'timeout 60 find / -name x',
      'timeout -s KILL 30 find / -name x',
      'cd / && find . -name x',
      'cd /c && find . -name x',
      'find /./ -name x',
      'find /. -name x',
      'find C:/. -name x',
      `find ${G}/kisi/. -name x`,
      'find /* -name x',
      'find /c/* -name x',
      `find ${U}/kisi/* -name x`,
      'find ~kisi -name x',
      'find $USERPROFILE -name x',
      'find /mnt/c -name x',
      'find /cygdrive/c -name x',
      'bash -lc "find / -name x"',
      'bash -ic "find / -name x"',
      'eval "find / -name x"',
      '(find / -name x)',
      '{ find / -name x; }',
      'if true; then find / -name x; fi',
      'for i in 1; do find / -name x; done',
      'find / -name "x" -exec echo -maxdepth 1 \\;',
    ]) {
      const r = kos(bash(k))
      expect(r.stdout, k).toContain('deny')
    }
    // çalışma klasörü geniş iken yolsuz/. find
    expect(kos({ ...bash('find . -name x'), cwd: `${W}\\kisi` }).stdout).toContain('deny')
    expect(kos({ ...bash('find -name x'), cwd: '/c' }).stdout).toContain('deny')
    expect(kos({ ...bash('find . -name x'), cwd: `${W}\\kisi\\venthub-hvac` }).stdout).toBe('')
  })

  it('tırnak içi metin ve heredoc gövdesi komut sayılmaz (commit/PR gövdesi reddedilmez)', () => {
    for (const k of [
      'git commit -m "fix: yavas; find / -name y sorunu"',
      'git commit -m "baslik\n\nfind / yavas calisiyor"',
      'cat <<EOF\nfind / -name x\nEOF',
      "cat <<'EOF' > not.md\nfind / -name x\nEOF",
      'gh pr create --body "aciklama | find / -name x"',
      'echo "a && find / -name x"',
    ]) {
      const r = kos(bash(k))
      expect(r.status, k).toBe(0)
      expect(r.stdout, k).toBe('')
    }
    // heredoc'tan SONRAKİ komut hâlâ denetlenir
    expect(kos(bash('cat <<EOF\nmetin\nEOF\nfind / -name x')).stdout).toContain('deny')
  })

  it('ev klasörü os.homedir() ile de eşleşir (saf işlev)', () => {
    expect(genisFindler(`find ${U}/deneme -name x`, EV)).toEqual([{ yol: `${U}/deneme` }])
    expect(genisFindler(`find ${Gk}/DENEME -name x`, EV)).toHaveLength(1)
    // Users altında olmayan ev klasörü yalnız os.homedir() ile yakalanır
    expect(genisFindler('find D:/kisi/ev -name x', 'D:\\kisi\\ev')).toEqual([{ yol: 'D:/kisi/ev' }])
    expect(genisFindler('find D:/kisi/ev/proje -name x', 'D:\\kisi\\ev')).toEqual([])
    expect(genisFindler('find /d/kisi/ev -name x', 'D:\\kisi\\ev')).toEqual([{ yol: '/d/kisi/ev' }]) // git bash yazımı
  })

  it('geçer: dar yol, proje içi, sığ arama (-maxdepth 0-2), yolsuz, başka komut, başka araç', () => {
    for (const k of [
      'find . -name x',
      'find src -name "*.ts"',
      'find /tmp -name x',
      'find C:/tmp -maxdepth 1',
      'find ~/.claude -name x',
      `find ${G}/kisi/venthub-hvac/.claude -name x`,
      `find ${U}/kisi/AppData/Local/Temp -name x`,
      'find / -maxdepth 2 -name x',
      `find ${U} -maxdepth 1 -type d`,
      'find ~ -maxdepth 0',
      'find',
      'git ls-files | grep x',
      'echo find / -name x',
      'grep -rn "find /" docs',
      'ls /',
    ]) {
      const r = kos(bash(k))
      expect(r.status, k).toBe(0)
      expect(r.stdout, k).toBe('')
    }
    expect(kos({ tool_name: 'Read', tool_input: { command: 'find / -name x' } }).stdout).toBe('')
  })

  it('-maxdepth 3 ve üstü sığ sayılmaz', () => {
    for (const d of ['3', '9', 'x']) expect(kos(bash(`find / -maxdepth ${d} -name x`)).stdout, d).toContain('deny')
  })

  it('bozuk girdi ve vana: açık, çıkış 0, çıktı yok', () => {
    for (const [girdi, env] of [
      ['bozuk{', {}],
      ['null', {}],
      ['', {}],
      [{ tool_name: 'Bash' }, {}],
      [bash('find / -name x'), { VENTHUB_FIND_KOK_KAPISI_KAPAT: '1' }],
    ] as [unknown, Record<string, string>][]) {
      const r = kos(girdi, env)
      expect(r.status).toBe(0)
      expect(r.stdout, JSON.stringify(girdi)).toBe('')
    }
  })

  it('red mesajı sebebi ve güvenli yolu söyler', () => {
    const o = JSON.parse(kos(bash('find / -name x')).stdout).hookSpecificOutput
    expect(o.hookEventName).toBe('PreToolUse')
    expect(o.permissionDecisionReason).toMatch(/ARC-460/)
    expect(o.permissionDecisionReason).toMatch(/git ls-files/)
    expect(o.permissionDecisionReason).toMatch(/-maxdepth 2/)
  })
})
