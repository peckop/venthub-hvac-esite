// @vitest-environment node
/**
 * ARC-469 (OPS haftalık öz-değerlendirme, 1 Ocak 2027) — üç sıkılaştırma, hepsi UYARI (engel değil).
 *  1) kartsiz-emir-uyarisi: prototip farkı düzeltme emri `GEÇMİŞ:` taşımıyorsa uyarı.
 *  2) pr-birlesti-kart / kart-kapat: PR başlığı ve gövdesindeki OPS-nnnn işareti; kanban-anlik `--tutarsiz` listeleri.
 *  3) commit-oncesi-uyarilar: yeni skill (§3.3) ve yeniden adlandırılan dosya için "envanter satırı yok" uyarısı.
 * Her uyarının kırmızı (yanar) ve yeşil (yanmaz) örneği vardır.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '..', '..', '..')

describe('ARC-469 madde 1 · prototip farkı emri GEÇMİŞ taşımalı', () => {
  const k = gerek(path.join(KOK, '.claude', 'hooks', 'kartsiz-emir-uyarisi.cjs')) as {
    gecmisEksik: (m: unknown) => boolean
    GECMIS_UYARISI: string
  }

  it('KIRMIZI: "prototipte yok" + düzelt/kaldır, GEÇMİŞ satırı yok → uyarı', () => {
    expect(k.gecmisEksik('OPS emri ARC-1: duyuru şeridi prototipte yok, kaldır.')).toBe(true)
    expect(k.gecmisEksik('OPS → TASARIM: prototipteki gibi düzelt (fark: rozet).')).toBe(true)
  })

  it('YEŞİL: GEÇMİŞ satırı dolu, sıradan "fark" sözü, OPS dışı gönderen ya da fiil yok → uyarı YOK', () => {
    expect(k.gecmisEksik('OPS emri: prototipte yok, kaldır.\nGEÇMİŞ: #4062 baktım, bilinçli fark değil.')).toBe(false)
    expect(k.gecmisEksik('OPS: iki rakam arasında fark var, düzelt.')).toBe(false)
    expect(k.gecmisEksik('ALTYAPI → OPS: prototipte yok, kaldır.')).toBe(false)
    expect(k.gecmisEksik('OPS: prototipte yok, görüyorum, not aldım.')).toBe(false)
  })

  it('düzeltme (denetçi): kartsız mesajda İKİ uyarı TEK additionalContext\'te birleşir; GEÇMİŞ dalı kartsız uyarıyı susturmaz', () => {
    const r = spawnSync(process.execPath, [path.join(KOK, '.claude', 'hooks', 'kartsiz-emir-uyarisi.cjs')], {
      input: JSON.stringify({
        tool_name: 'SendMessage',
        session_id: 'arc469-iki-' + Date.now(),
        tool_input: { to: 'TASARIM', message: 'OPS: prototipteki gibi düzelt.' },
      }),
      encoding: 'utf8',
    })
    expect(r.status).toBe(0)
    const cikti = JSON.parse(r.stdout.trim().split('\n').filter(Boolean).join('')) as { hookSpecificOutput: { additionalContext: string } }
    expect(cikti.hookSpecificOutput.additionalContext).toContain('GEÇMİŞ EKSİK')
    expect(cikti.hookSpecificOutput.additionalContext).toContain('KARTSIZ EMİR')
    expect(r.stdout.trim().split('\n')).toHaveLength(1)
  })

  it('sınır (denetçi): büyük harf ve "olmayan" kaçmaz; olumsuz emir ve bitmiş iş yanlış alarm vermez', () => {
    // KAÇIRMA: Türkçe küçültme I→ı yüzünden "PROTOTIPTE YOK" kaçıyordu
    expect(k.gecmisEksik('OPS: PROTOTIPTE YOK, KALDIR')).toBe(true)
    expect(k.gecmisEksik('OPS: prototipte olmayan şeridi sil')).toBe(true)
    // YANLIŞ ALARM
    expect(k.gecmisEksik('OPS: fark kalmadı, düzeltildi (prototipte yok diye bakmıştım).')).toBe(false)
    expect(k.gecmisEksik('OPS: prototipte yok ama KALDIRMA, bilinçli.')).toBe(false)
  })

  it('UYARI metni GEÇMİŞ satırını ve üç geri alınan vakayı söyler; yalnız uyarı (deny yok)', () => {
    expect(k.GECMIS_UYARISI).toContain('GEÇMİŞ:')
    const r = spawnSync(process.execPath, [path.join(KOK, '.claude', 'hooks', 'kartsiz-emir-uyarisi.cjs')], {
      input: JSON.stringify({
        tool_name: 'SendMessage',
        session_id: 'arc469-' + Date.now(),
        tool_input: { to: 'TASARIM', message: 'OPS emri ARC-1: kart prototipte yok, kaldır.' },
      }),
      encoding: 'utf8',
    })
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('GEÇMİŞ EKSİK')
    expect(r.stdout).not.toContain('deny')
  })
})

describe('ARC-469 madde 2 · OPS-nnnn işareti ve tutarsızlık listeleri', () => {
  const kk = gerek(path.join(KOK, 'scripts', 'board', 'kart-kapat.cjs')) as {
    ekOpsNumaralari: (b: string, g: string, k?: string[]) => string[]
    kartKapatSatirlari: (pr: number, g: string, d?: string, b?: string) => string[]
  }
  const ka = gerek(path.join(KOK, 'scripts', 'board', 'kanban-anlik.cjs')) as {
    tutarsizlar: (k: Record<string, unknown>[]) => {
      kararVerildiAcik: { no: string | null }[]
      ayniNumara: { no: string; kartlar: unknown[] }[]
    }
  }

  it('KIRMIZI: OPS-nnnn başlıkta ya da gövdede geçip Kanban: satırında yoksa işaret satırı basılır', () => {
    expect(kk.ekOpsNumaralari('OPS-1019: temizlik', 'gövde OPS-804 ve OPS-1019', ['ARC-469'])).toEqual(['OPS-1019', 'OPS-804'])
    const s = kk.kartKapatSatirlari(5, 'Kanban: ARC-469', undefined, 'ARC-469: x (OPS-1019)')
    expect(s.join('\n')).toContain('KART ISARETI')
    expect(s.join('\n')).toContain('OPS-1019')
    expect(s.join('\n')).toContain('KART KAPAT: ARC-469')
  })

  it('YEŞİL: numara Kanban: satırında zaten var ya da hiç yok, başka önek (LOPS-1) sayılmaz → işaret YOK', () => {
    expect(kk.ekOpsNumaralari('x', 'Kanban: OPS-7', ['OPS-7'])).toEqual([])
    expect(kk.ekOpsNumaralari('LOPS-1 ve BOPS-22', 'yok')).toEqual([])
    expect(kk.kartKapatSatirlari(5, 'Kanban: ARC-469', undefined, 'ARC-469: x').join('\n')).not.toContain('KART ISARETI')
    // geriye uyum: 3 argümanlı eski çağrı değişmez
    expect(kk.kartKapatSatirlari(5, 'Kanban: ARC-469')).toHaveLength(2)
  })

  it('düzeltme (denetçi): ritüelin ASIL yolu (kart-kapat-otomatik CLI) ve yedek yolu başlığı okur, işareti yinelemeden basar', () => {
    const ot = fs.readFileSync(path.join(KOK, 'scripts', 'board', 'kart-kapat-otomatik.cjs'), 'utf8')
    expect(ot).toContain("'body,title'")
    expect(ot).toContain('ekIsaretSatirlari(pr, pv.title, govde)')
    expect(ot).toContain("startsWith('KART ISARETI')")
    const mr = fs.readFileSync(path.join(KOK, 'scripts', 'hijyen', 'merge-ritueli.cjs'), 'utf8')
    expect(mr).toContain('kartKapatSatirlari(pr, pv.body, depo, pv.title)')
    const k2 = gerek(path.join(KOK, 'scripts', 'board', 'kart-kapat.cjs')) as {
      ekIsaretSatirlari: (pr: number, b: string, g: string) => string[]
    }
    expect(k2.ekIsaretSatirlari(9, 'ARC-5: x (OPS-77)', 'Kanban: ARC-5')).toHaveLength(1)
    expect(k2.ekIsaretSatirlari(9, 'ARC-5: x', 'Kanban: ARC-5')).toHaveLength(0)
  })

  it('tutarsizlar: karar-verildi etiketli açık kart ile aynı numaralı kartlar bulunur; kapalı ve tekil kart sayılmaz', () => {
    const kartlar = [
      { id: 'a', title: 'OPS-10: a', labels: ['karar-verildi'], columnId: 'todo', status: 'ready', pano: 'P' },
      { id: 'b', title: 'OPS-11: b', labels: ['karar-verildi'], columnId: 'done', status: 'completed', pano: 'P' },
      { id: 'c', title: 'OPS-12: c', labels: [], columnId: 'todo', status: 'ready', pano: 'P' },
      { id: 'd', title: 'OPS-12: c yine', labels: [], columnId: 'done', status: 'completed', pano: 'Q' },
      { id: 'e', title: 'Başlıksız kart', labels: [], columnId: 'todo', status: 'ready', pano: 'P' },
    ]
    const t = ka.tutarsizlar(kartlar)
    expect(t.kararVerildiAcik.map((x) => x.no)).toEqual(['ops-10'])
    expect(t.ayniNumara.map((x) => x.no)).toEqual(['ops-12'])
    expect(t.ayniNumara[0].kartlar).toHaveLength(2)
    expect(ka.tutarsizlar(kartlar.slice(1, 2))).toEqual({ kararVerildiAcik: [], ayniNumara: [] })
  })
})

describe('ARC-469 madde 3 · commit öncesi envanter uyarısı: skill ve yeniden adlandırma', () => {
  const BETIK = path.join(KOK, 'scripts', 'hijyen', 'commit-oncesi-uyarilar.cjs')

  function depo(): { tmp: string; g: (...a: string[]) => void } {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arc469-'))
    const g = (...a: string[]): void => {
      execFileSync('git', a, { cwd: tmp, stdio: 'pipe' })
    }
    g('init', '-q')
    g('config', 'user.email', 'x@y.z')
    g('config', 'user.name', 'x')
    fs.mkdirSync(path.join(tmp, 'docs', 'audits'), { recursive: true })
    fs.writeFileSync(
      path.join(tmp, 'docs', 'audits', 'arac-envanteri-2026-01-01.md'),
      '| no | ad | agac | acik |\n|---|---|---|---|\n| 1 | ilanli-yetenek | .claude | x |\n',
    )
    fs.mkdirSync(path.join(tmp, 'scripts'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'scripts', 'eski-betik.cjs'), '// x\n')
    fs.writeFileSync(path.join(tmp, 'temel.txt'), 'x')
    g('add', '.')
    g('commit', '-qm', 'taban')
    return { tmp, g }
  }
  const kos = (cwd: string): string => execFileSync(process.execPath, [BETIK], { cwd, encoding: 'utf8', stdio: 'pipe' })

  it('skill: envanterde satırı olan yetenek sessiz, olmayan yetenek UYARI verir', () => {
    const { tmp, g } = depo()
    try {
      for (const ad of ['ilanli-yetenek', 'ilansiz-yetenek']) {
        fs.mkdirSync(path.join(tmp, '.claude', 'skills', ad), { recursive: true })
        fs.writeFileSync(path.join(tmp, '.claude', 'skills', ad, 'SKILL.md'), '# x\n')
      }
      g('add', '.claude/skills/ilanli-yetenek/SKILL.md')
      expect(kos(tmp), 'ilan edilmiş skill için YANLIŞ ALARM').not.toContain('ilanli-yetenek')
      g('add', '.claude/skills/ilansiz-yetenek/SKILL.md')
      const kirli = kos(tmp)
      expect(kirli).toContain('ilansiz-yetenek')
      expect(kirli).toContain('INV-ARAC-1')
      // ağaç ayrımı: aynı ad .agent ağacında ilan edilmedi → uyarı (kimlik Ad × Ağaç)
      fs.mkdirSync(path.join(tmp, '.agent', 'skills', 'ilanli-yetenek'), { recursive: true })
      fs.writeFileSync(path.join(tmp, '.agent', 'skills', 'ilanli-yetenek', 'SKILL.md'), '# x\n')
      g('add', '.agent/skills/ilanli-yetenek/SKILL.md')
      expect(kos(tmp)).toContain('.agent/skills/ilanli-yetenek/SKILL.md')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('düzeltme (denetçi): skill adındaki nokta kaçışlıdır ("a.b" ilanlıysa "axb" ilan SAYILMAZ)', () => {
    const { tmp, g } = depo()
    try {
      fs.appendFileSync(path.join(tmp, 'docs', 'audits', 'arac-envanteri-2026-01-01.md'), '| 2 | a.b | .claude | x |\n')
      for (const ad of ['a.b', 'axb']) {
        fs.mkdirSync(path.join(tmp, '.claude', 'skills', ad), { recursive: true })
        fs.writeFileSync(path.join(tmp, '.claude', 'skills', ad, 'SKILL.md'), '# x\n')
        g('add', `.claude/skills/${ad}/SKILL.md`)
      }
      const c = kos(tmp)
      expect(c, 'ilanlı a.b için yanlış alarm').not.toContain('skills/a.b/')
      expect(c, '"a.b" satırı "axb" yi ilan etmiş sayıldı (nokta kaçışı bozuk)').toContain('skills/axb/')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('yeniden adlandırma: git mv ile gelen yeni betik yolu da uyarılır (yalnız A filtresi kaçırıyordu)', () => {
    const { tmp, g } = depo()
    try {
      g('mv', 'scripts/eski-betik.cjs', 'scripts/yeni-ad.cjs')
      const c = kos(tmp)
      expect(c).toContain('scripts/yeni-ad.cjs')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
