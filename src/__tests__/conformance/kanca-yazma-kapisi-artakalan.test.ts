/**
 * INV-YAZMA-ARTAKALAN-1 (ARC-363): ARC-349 denetçi ve güvenlik incelemesinden kalan dört kalem.
 *  B2 · 2>&1 / 2>/dev/null "yonlendirme" sebebi üretip geri alma muafiyetini düşürmesin.
 *  B3 · env kapısı tırnak içindeki ; yüzünden .env yazmasını kaçırmasın.
 *  G2 · komut ikamesi ($(...), ters tırnak) içindeki yazma görülsün.
 *  &  · tek & arka plan ayracı olsun (2>&1, &>, <& değil).
 *  S3/S4 · ayracBol doğrudan sınanır (tırnak dışı ters bölü, satır sonu ayracı).
 */
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
interface Sonuc {
  yazmaVar: boolean
  hedefler: string[]
  cozulemeyen: string[]
  sebepler: string[]
}
const t = gerek(path.join(KOK, '.claude', 'hooks', 'bash-write-targets.cjs')) as {
  yazmaHedefleri: (k: string) => Sonuc
  ayracBol: (k: string) => string[]
  duzBol: (k: string) => string[]
  ikameGovdeleri: (k: string) => string[]
  yonlendirmesiz: (t: string[]) => string[]
}
const env = gerek(path.join(KOK, '.claude', 'hooks', 'env-yazma-kapisi.cjs')) as {
  incele: (komut: string, cwd: string, ana: string | null) => string | null
}
const TT = String.fromCharCode(96)
const BS = String.fromCharCode(92)
const NODE_YAZ = 'node -e "require(0).writeFileSync(p,1)"'
const dolu = (a: string[]) => a.map((s) => s.trim()).filter(Boolean)

describe('INV-YAZMA-ARTAKALAN-1 · ayracBol doğrudan (S3/S4)', () => {
  it('tırnak dışı ters bölü ayracı kaçırır; satır sonu ve tek & ayraçtır; akış işleçleri ayraç değildir', () => {
    expect(dolu(t.ayracBol('echo a' + BS + ';b'))).toEqual(['echo a' + BS + ';b'])
    expect(dolu(t.ayracBol('echo a\necho b'))).toEqual(['echo a', 'echo b'])
    expect(dolu(t.ayracBol('ls & echo b'))).toEqual(['ls', 'echo b'])
    expect(dolu(t.ayracBol('ls 2>&1 | head'))).toEqual(['ls 2>&1', 'head'])
    expect(dolu(t.ayracBol('ls &> log'))).toEqual(['ls &> log'])
    expect(dolu(t.ayracBol('cat <&3'))).toEqual(['cat <&3'])
    expect(dolu(t.ayracBol("echo 'a;b' | x"))).toEqual(["echo 'a;b'", 'x'])
  })
  it('düz bölme tek &\'la BÖLMEZ: tırnak bilen bölme yanılınca master\'ın gördüğü yazma gizlenmez (denetçi ENGEL-1)', () => {
    expect(dolu(t.duzBol('ls & echo b'))).toEqual(['ls & echo b'])
    const ansi = 'echo $' + "'it" + BS + "'s' ; echo \"a & b\" >> eslint.config.cjs"
    expect(t.yazmaHedefleri(ansi).hedefler).toContain('eslint.config.cjs')
    expect(env.incele('echo $' + "'it" + BS + "'s' ; echo \"a & b\" >> .env.local", 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).not.toBeNull()
  })
})

describe('INV-YAZMA-ARTAKALAN-1 · akış işleçleri (ARC-392: hedef görünmüyordu, .env yazımı sorulmuyordu)', () => {
  const ISLECLER = ['&>', '&>>', '>|', '>&', '2>&1>', '>& ', '>| ']
  it.each(ISLECLER)('`%s` hedefi çıkarılır ve .env yazımı sorulur', (op) => {
    const r = t.yazmaHedefleri(`echo x ${op}docs/y.md`)
    expect(r.hedefler).toContain('docs/y.md')
    expect(r.sebepler).toContain('yonlendirme')
    expect(env.incele(`echo K=1 ${op}.env.local`, 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).not.toBeNull()
  })
  it('kaçışlı hedef bash gibi çözülür; satır devamından sonraki # yorum sayılmaz', () => {
    const BS = String.fromCharCode(92)
    expect(t.yazmaHedefleri(`echo x &>.env${BS}.local`).hedefler).toContain('.env.local')
    expect(t.yazmaHedefleri(`echo a${BS}\n#b &>docs/y.md`).hedefler).toContain('docs/y.md')
    // Yorumdaki satır sonu `\` devam ettirmez: sonraki satır gizlenemez.
    expect(t.yazmaHedefleri(`# not ${BS}\necho x &>docs/y.md`).hedefler).toContain('docs/y.md')
  })
  it('bitişik yönlendirme ve mv kaynağı görülür', () => {
    expect(t.yazmaHedefleri('echo x>docs/y.md').hedefler).toContain('docs/y.md')
    expect(t.yazmaHedefleri('mv docs/y.md /tmp/y.md').hedefler).toContain('docs/y.md')
    expect(t.yazmaHedefleri('cp docs/y.md /tmp/y.md').hedefler).not.toContain('docs/y.md')
  })
  it('yanlış alarm yok: tırnak içi `>`, akış kopyası, yorum, /dev/null ve heredoc gövdesi hedef değildir', () => {
    const temiz = ['echo "a>b" 2>&1', "grep '->' f &>/dev/null", 'ls >&2', 'cat <<EOF\n<a>x</a> -> y\nEOF', 'echo # x>docs/y.md']
    for (const k of temiz) expect(t.yazmaHedefleri(k).hedefler, k).toEqual([])
    // `>&-` kapatmadır: ek tarama `-` diye bir dosya üretmez (eski çıkarıcının `&-` çöpü aynen kalır).
    expect(t.yazmaHedefleri('ls >&-').hedefler).not.toContain('-')
    // `> 2` gerçek dosyadır (akış kopyası değil).
    expect(t.yazmaHedefleri('echo x>2').hedefler).toContain('2')
  })
  it('mv: yorum ve heredoc gövdesindeki sözcükler kaynak sayılmaz', () => {
    expect(t.yazmaHedefleri('mv a.txt b.txt # src/lib/x.ts eski').hedefler).not.toContain('src/lib/x.ts')
    expect(t.yazmaHedefleri('mv a b && cat >> n <<ZZ\nsrc/lib/x.ts\nZZ').hedefler).not.toContain('src/lib/x.ts')
    // Kaynak gizlenemez (güvenlik incelemesi, 15cf78d8a): tırnaklı "#ad" yorum değildir; <<< ve '<<' heredoc değildir.
    expect(t.yazmaHedefleri('mv "#taslak" docs/y.md /tmp/d').hedefler).toContain('docs/y.md')
    expect(t.yazmaHedefleri('mv docs/y.md /tmp/y <<< e').hedefler).toContain('docs/y.md')
    expect(t.yazmaHedefleri("mv docs/y.md '/tmp/<<'").hedefler).toContain('docs/y.md')
    // Boş ilk parça (baştaki satır sonu / ;) kaynakları düşürmez.
    expect(t.yazmaHedefleri('\n; mv docs/y.md /tmp/y <<E\nx\nE').hedefler).toContain('docs/y.md')
  })
})

describe('INV-YAZMA-ARTAKALAN-1 · sahte hedef (B2\'den ayrılan parça)', () => {
  it('git checkout -- / restore yönlendirme sözcüğünü yol saymaz; akış birleştirme sebep üretmez, gerçek yönlendirme üretir (ARC-376)', () => {
    // Karışık komut: akış birleştirme + gerçek yönlendirme. Gerçek yazmanın sebebi korunur (ARC-376 denetçi Ç2;
    // "komutta 2> varsa sebebi atla" mutantını öldürür).
    const k = t.yazmaHedefleri('git checkout -- docs/x.md 2>/dev/null > docs/y.md')
    expect(k.sebepler).toContain('yonlendirme')
    expect(k.hedefler).toContain('docs/y.md')
    const r = t.yazmaHedefleri('git checkout -- docs/x.md 2>/dev/null')
    expect(r.hedefler).toEqual(['docs/x.md'])
    // ARC-376: akış birleştirme sebep üretmez, geri alma muafiyeti düşmez
    expect(r.sebepler).toEqual(['git checkout --'])
    expect(t.yazmaHedefleri('git checkout -- docs/x.md && echo "a;b" 2>&1').sebepler).toEqual(['git checkout --'])
    expect(t.yazmaHedefleri('git restore docs/x.md 2>&1').sebepler).toEqual(['git restore'])
    expect(t.yazmaHedefleri('git checkout -- docs/x.md > out.txt').sebepler).toContain('yonlendirme')
    expect(t.yazmaHedefleri('git restore docs/x.md 2>&1').hedefler).toEqual(['docs/x.md'])
    expect(t.yazmaHedefleri('git checkout -- docs/x.md > out.txt').hedefler).toContain('out.txt')
  })
  it('yonlendirmesiz yalnız yönlendirme sözcüğünü atar; ardından gelen sözcüğü ATLAMAZ (tırnaklı > gerçek yolu saklayamaz)', () => {
    expect(t.yonlendirmesiz(['a.md', '2>/dev/null', 'b.md', '>', 'x', '&>y'])).toEqual(['a.md', 'b.md', 'x'])
    expect(t.yazmaHedefleri("git checkout -- '>' docs/gizli.md").hedefler).toContain('docs/gizli.md')
  })
})

describe('INV-YAZMA-ARTAKALAN-1 · B3 env kapısı', () => {
  it('tırnak içinde ; olan .env yazması sorulur', () => {
    expect(env.incele("echo 'KEY=a;b' >> .env.local", 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).not.toBeNull()
    expect(env.incele("echo 'KEY=a|b' > .env", 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).not.toBeNull()
  })
})

describe('INV-YAZMA-ARTAKALAN-1 · G2 komut ikamesi', () => {
  it('çift tırnak içi $() ve ters tırnak içindeki yazma görülür', () => {
    expect(t.yazmaHedefleri('echo "$(echo x > docs/y.md)"').hedefler).toContain('docs/y.md')
    expect(t.yazmaHedefleri('echo "' + TT + 'echo x > docs/y.md' + TT + '"').hedefler).toContain('docs/y.md')
    expect(t.yazmaHedefleri('echo "$(' + NODE_YAZ + ')"').cozulemeyen.length).toBeGreaterThan(0)
  })
  it('heredoc: yalnız tırnaklı gövde atlanır; tırnaksız gövde ve sonlandırıcı sonrası taranır; çözülemezse hepsi taranır', () => {
    expect(t.yazmaHedefleri("cat > /tmp/a <<'EOF'\n$(echo x > docs/govde.md)\nEOF").hedefler).not.toContain('docs/govde.md')
    expect(t.yazmaHedefleri('cat > /tmp/a <<EOF\n$(echo x > docs/govde.md)\nEOF').hedefler).toContain('docs/govde.md')
    expect(t.yazmaHedefleri("cat > /tmp/a <<'EOF'\nmetin\nEOF\necho \"$(echo x > docs/sonra.md)\"").hedefler).toContain('docs/sonra.md')
    expect(t.yazmaHedefleri('echo "$(echo x > docs/y.md)" # <<').hedefler).toContain('docs/y.md')
    expect(t.yazmaHedefleri("echo '<<EOF'\necho \"$(echo x > docs/z.md)\"").hedefler).toContain('docs/z.md')
    expect(t.yazmaHedefleri('cat <<< x\necho "$(echo x > docs/w.md)"').hedefler).toContain('docs/w.md')
    // tırnak ya da yorum içindeki sahte işaret gövdeyi atlatamaz (güvenlik incelemesi 3. tur)
    expect(t.yazmaHedefleri("echo \"<<'EOF'\"\necho \"$(echo x > docs/s1.md)\"\nEOF").hedefler).toContain('docs/s1.md')
    expect(t.yazmaHedefleri("ls # <<'EOF'\necho \"$(echo x > docs/s2.md)\"\nEOF").hedefler).toContain('docs/s2.md')
    expect(t.yazmaHedefleri('cat <<EOF\necho "$(echo x > docs/u.md)"').hedefler).toContain('docs/u.md')
    expect(t.yazmaHedefleri("echo \"$(x)<<'EOF'\"\necho \"$(echo x > docs/s3.md)\"\nEOF").hedefler).toContain('docs/s3.md')
    expect(t.yazmaHedefleri('git commit -m "$(cat <<\'EOF\'\nmesaj > not.md\nEOF\n)"').hedefler).not.toContain('not.md')
    // kaçışlı ve aritmetik << heredoc değildir
    expect(t.yazmaHedefleri('echo ' + BS + "<<'EOF'\necho \"$(echo x > docs/s5.md)\"\nEOF").hedefler).toContain('docs/s5.md')
    expect(t.yazmaHedefleri("echo $((1<<EOF))\necho \"$(echo x > docs/s6.md)\"\nEOF").hedefler).toContain('docs/s6.md')
    // tek tırnak içindeki '$(' bağlam açmaz: ardındaki gerçek tırnaklı heredoc gövdesi atlanır
    expect(t.yazmaHedefleri("echo '$(' ; cat > /tmp/a <<'EOF'\n$(echo x > docs/g2.md)\nEOF").hedefler).not.toContain('docs/g2.md')
    // aritmetik içindeki $( heredoc'u tutucu taranır (fail-closed)
    expect(t.yazmaHedefleri("echo $(( $(cat <<'EOF'\n$(echo x > docs/s7.md)\nEOF\n) ))").hedefler.some((h) => h.startsWith('docs/s7.md'))).toBe(true)
    // tek tırnak içindeki '$(' bağlam açmaz (güvenlik incelemesi 3. tur)
    expect(t.yazmaHedefleri("echo '$(' \"<<'EOF'\"\necho \"$(echo x > docs/s4.md)\"\nEOF").hedefler).toContain('docs/s4.md')
  })
  it('env kapısı: rm/cp muafiyeti ikame gövdesinden gelen .env hedefine uygulanmaz', () => {
    expect(env.incele('rm x "$(echo K=1 >> .env.local)"', 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).not.toBeNull()
    expect(env.incele('cp .env.local "$(echo K=1 >> .env.local)"', 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).not.toBeNull()
    expect(env.incele('rm x >> .env.local', 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).not.toBeNull()
    expect(env.incele('rm .env.local & echo K >> .env.local', 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).not.toBeNull()
    // fd yönlendirmesi dosyaya yazmaz: worktree temizliği muaf kalır
    expect(env.incele('rm -f C:/tmp/vh-ornek-wt/.env.local 2>/dev/null', 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).toBeNull()
    expect(env.incele('rm C:/tmp/vh-ornek-wt/.env.local 2>&1', 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).toBeNull()
    expect(env.incele('rm x >/dev/nullx .env.local', 'C:/tmp/vh-ornek-wt', 'C:/depo/ana')).not.toBeNull()
  })
  it('tek tırnak içi, aritmetik ve yazmasız ikame yazma sayılmaz', () => {
    expect(t.ikameGovdeleri("grep '$(echo x > y)' f")).toEqual([])
    expect(t.ikameGovdeleri('echo $((1+2))')).toEqual([])
    expect(t.yazmaHedefleri('X=$(git rev-parse HEAD) && echo "$X"').yazmaVar).toBe(false)
  })
})

describe('INV-YAZMA-ARTAKALAN-1 · tek & ayracı', () => {
  it('arka plana atılan komutun ardındaki yorumlayıcı yazması görülür', () => {
    expect(t.yazmaHedefleri('ls & ' + NODE_YAZ).cozulemeyen.length).toBeGreaterThan(0)
  })
})
