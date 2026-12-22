// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-DB-ADVISOR-SIRA-1 (OPS-780 / ALT-332): DB Advisor canlı veritabanına Supavisor ile doğrudan SQL atar; aynı dalın eski PR
 * koşusu iptal edilmeli (yoksa her push yeni tam koşu açar), master push koşusu ise SHA başına ve iptalsiz olmalı (ci.yml ALT-161).
 */
const yaml = fs.readFileSync(path.join(process.cwd(), '.github/workflows/db-advisor.yml'), 'utf8').replace(/\r\n/g, '\n')

const IYI = /^concurrency:\n {2}group: db-advisor-\$\{\{ github\.event_name == 'push' && github\.sha \|\| github\.event_name == 'pull_request' && github\.ref \|\| github\.run_id \}\}\n {2}cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}$/m

describe('INV-DB-ADVISOR-SIRA-1', () => {
  it('PR: dal başına iptalli; master push: SHA başına iptalsiz', () => {
    expect(yaml).toMatch(IYI)
  })

  it('sabotaj: blok silinir, cancel her koşuda true olur ya da grup sabit olursa kırmızı', () => {
    expect(yaml.replace(/^concurrency:\n.*\n.*\n/m, '')).not.toMatch(IYI)
    expect(yaml.replace("cancel-in-progress: ${{ github.event_name == 'pull_request' }}", 'cancel-in-progress: true')).not.toMatch(IYI)
    expect(yaml.replace("github.event_name == 'pull_request' && github.ref || github.run_id", 'github.ref')).not.toMatch(IYI)
  })
})
