// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-DB-ADVISOR-SIRA-1 (OPS-780 / ALT-332, ALT-361): DB Advisor canlı veritabanına Supavisor ile doğrudan SQL atar. Aynı dalın eski PR
 * koşusu iptal edilmeli (yoksa her push yeni tam koşu açar); master push koşusu TEK grupta ve iptalli olmalı: her birleşme için ayrı koşu
 * kuyruğu canlı veritabanını boğuyordu (22 Aralık, 11+ kuyruk), yalnız en yeni commit koşar. Zamanlı ve elle koşu run_id grubunda kalır,
 * kimseyi iptal etmez (ALT-348).
 */
const yaml = fs.readFileSync(path.join(process.cwd(), '.github/workflows/db-advisor.yml'), 'utf8').replace(/\r\n/g, '\n')

const IYI =
  /^concurrency:\n {2}group: db-advisor-\$\{\{ github\.event_name == 'push' && 'master' \|\| github\.event_name == 'pull_request' && github\.ref \|\| github\.run_id \}\}\n {2}cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \|\| github\.event_name == 'push' \}\}$/m

describe('INV-DB-ADVISOR-SIRA-1', () => {
  it('PR: dal başına iptalli; master push: tek grup, iptalli (yalnız en yeni commit); zamanlı/elle: run_id, iptal etmez', () => {
    expect(yaml).toMatch(IYI)
  })

  it('master push yol süzgecinden GEÇMEZ: iptalli grupta ara commit düşer, süzgeç yalnız son commit farkını görürdü (ilgili commit denetimsiz kalırdı)', () => {
    const adim = yaml.slice(yaml.indexOf('id: karar'), yaml.indexOf('ITME_ONCESI'))
    expect(adim).toMatch(/\n {8}if: github\.event_name == 'pull_request'\n/)
    expect(adim).not.toMatch(/if: github\.event_name == 'pull_request' \|\| github\.event_name == 'push'/)
  })

  it('sabotaj: blok silinir, iptal her koşuda true olur, master SHA başına bölünür ya da grup sabit olursa kırmızı', () => {
    expect(yaml.replace(/^concurrency:\n.*\n.*\n/m, '')).not.toMatch(IYI)
    expect(yaml.replace("github.event_name == 'pull_request' || github.event_name == 'push' }}", 'true }}')).not.toMatch(IYI)
    expect(yaml.replace("github.event_name == 'push' && 'master'", "github.event_name == 'push' && github.sha")).not.toMatch(IYI)
    expect(yaml.replace("github.event_name == 'pull_request' && github.ref || github.run_id", 'github.ref')).not.toMatch(IYI)
    expect(yaml.replace("cancel-in-progress: ${{ github.event_name == 'pull_request' || github.event_name == 'push' }}", 'cancel-in-progress: false')).not.toMatch(IYI)
  })
})
