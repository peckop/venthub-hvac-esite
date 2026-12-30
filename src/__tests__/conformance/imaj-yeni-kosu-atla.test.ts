// @vitest-environment node
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-IMAJ-YENI-KOSU-1 (ALT-425): master'da sırası gelen imaj derlemesi, AYNI iş akışının daha yeni bir master koşusu hâlâ bekliyorsa derlemez ve kendini
 * İPTAL eder (başarılı sayılmaz). Ölçülen değişmezler:
 *  1. Karar (saf): en yeni koşu ASLA atlamaz; yalnız push+master, daha yeni + bekleyen + soyundan olan koşu varsa atlar; her belirsizlik derler.
 *  2. Uç (sahte fetch): API hatası, karşılaştırma hatası ve İPTAL hatası derlemeye döner; atlama yalnız iptal 202 dönünce olur.
 *  3. İş akışı metni: iki imaj iş akışında karar adımı derleme/giriş/dağıtım adımlarından ÖNCE gelir ve her biri `atla != 'true'` ile kapılıdır; atlanan koşunun
 *     başarılı bitmesini önleyen kapanış adımı vardır; iş `actions: write` alır. Sabotaj kolları AYNI ayrıştırıcıyı bozulmuş metne uygular (kapının kendisini dener).
 */
const KOK = process.cwd()
const { karar, olc, BEKLEYEN, ATLAMA_ESIGI_DK, ISTEK_ZAMAN_ASIMI_MS, sonBasariliYas } = createRequire(import.meta.url)(path.join(KOK, 'scripts', 'ci', 'imaj-yeni-kosu-var-mi.cjs'))
const oku = (yol: string) => fs.readFileSync(path.join(KOK, yol), 'utf8').replace(/\r\n/g, '\n')

type Kosu = { run_number: number; status: string; event: string; head_branch: string; head_sha: string; conclusion?: string; updated_at?: string }
const kosu = (no: number, ek: Partial<Kosu> = {}): Kosu => ({ run_number: no, status: 'pending', event: 'push', head_branch: 'master', head_sha: `sha${no}`, ...ek })
/** `dk` dakika önce biten başarılı master koşusu. */
const basarili = (dk: number, ek: Partial<Kosu> = {}): Kosu =>
  kosu(9, { status: 'completed', conclusion: 'success', updated_at: new Date(Date.now() - dk * 60000).toISOString(), ...ek })
const evet = () => true
const g = (ek: Record<string, unknown> = {}) => ({ olay: 'push', dal: 'master', kosuNo: 10, kosular: [kosu(11)], soyundan: evet, sonBasariliYasDk: 5, ...ek })

describe('INV-IMAJ-YENI-KOSU-1: karar (saf)', () => {
  it('daha yeni bekleyen ve soyundan koşu varsa atlar', () => {
    const s = karar(g())
    expect(s.atla).toBe(true)
    expect(s.yeni).toEqual({ run_number: 11, head_sha: 'sha11' })
  })

  it('EN YENİ koşu atlamaz: daha yeni koşu yok ya da liste boş', () => {
    expect(karar(g({ kosular: [] })).atla).toBe(false)
    expect(karar(g({ kosular: [kosu(10), kosu(9)] })).atla).toBe(false)
    expect(karar(g({ kosuNo: 12, kosular: [kosu(11), kosu(12)] })).atla).toBe(false)
  })

  it('biten, başka olay ya da başka dal koşuları sayılmaz', () => {
    for (const ek of [{ status: 'completed' }, { event: 'pull_request' }, { event: 'workflow_dispatch' }, { head_branch: 'altyapi/x' }]) {
      expect(karar(g({ kosular: [kosu(11, ek)] })).atla, JSON.stringify(ek)).toBe(false)
    }
    expect([...BEKLEYEN].sort()).toEqual(['in_progress', 'pending', 'queued', 'requested', 'waiting'])
  })

  it('push ve master dışında hiç atlamaz', () => {
    expect(karar(g({ olay: 'pull_request' })).atla).toBe(false)
    expect(karar(g({ olay: 'workflow_dispatch' })).atla).toBe(false)
    expect(karar(g({ dal: 'altyapi/x' })).atla).toBe(false)
  })

  it('soyundan doğrulanamazsa ya da doğrulama hata verirse derler', () => {
    expect(karar(g({ soyundan: () => false })).atla).toBe(false)
    expect(karar(g({ soyundan: () => { throw new Error('ağ') } })).atla).toBe(false)
  })

  it('bozuk girdi derler', () => {
    expect(karar(g({ kosuNo: 0 })).atla).toBe(false)
    expect(karar(g({ kosuNo: Number.NaN })).atla).toBe(false)
    expect(karar(g({ kosular: null })).atla).toBe(false)
    expect(karar(g({ kosular: [null, { run_number: 'x' }] })).atla).toBe(false)
  })

  it('AÇLIK SINIRI: son başarılı koşu eski, yok ya da okunamadıysa atlamaz', () => {
    expect(ATLAMA_ESIGI_DK).toBe(40)
    expect(karar(g({ sonBasariliYasDk: ATLAMA_ESIGI_DK })).atla).toBe(true)
    for (const yas of [ATLAMA_ESIGI_DK + 1, 600, null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
      const s = karar(g({ sonBasariliYasDk: yas }))
      expect(s.atla, String(yas)).toBe(false)
      expect(s.neden).toMatch(/açlık önlemi/)
    }
  })

  it('sonBasariliYas: yalnız tamamlanmış başarılı master push koşusu sayılır, en yenisi alınır', () => {
    const simdi = Date.parse('2026-12-24T15:00:00Z')
    const k = (conclusion: string, updated_at: string, ek: Partial<Kosu> = {}) => kosu(5, { status: 'completed', conclusion, updated_at, ...ek })
    expect(sonBasariliYas([], simdi)).toBeNull()
    expect(sonBasariliYas(null, simdi)).toBeNull()
    expect(sonBasariliYas([k('failure', '2026-12-24T14:59:00Z'), k('cancelled', '2026-12-24T14:58:00Z')], simdi)).toBeNull()
    expect(sonBasariliYas([k('success', '2026-12-24T14:59:00Z', { event: 'pull_request' }), k('success', '2026-12-24T14:59:00Z', { head_branch: 'x' })], simdi)).toBeNull()
    expect(sonBasariliYas([kosu(5, { conclusion: 'success', updated_at: '2026-12-24T14:59:00Z' })], simdi)).toBeNull()
    expect(sonBasariliYas([k('success', '2026-12-24T14:20:00Z'), k('success', '2026-12-24T14:50:00Z')], simdi)).toBe(10)
    expect(sonBasariliYas([k('success', 'bozuk')], simdi)).toBeNull()
  })

  it('en yeni koşu seçilir: ara koşular değil son koşu soyundan sınanır', () => {
    const sorulan: string[] = []
    karar(g({ kosular: [kosu(11), kosu(13), kosu(12)], soyundan: (s: string) => (sorulan.push(s), true) }))
    expect(sorulan).toEqual(['sha13'])
  })
})

describe('INV-IMAJ-YENI-KOSU-1: uç (sahte fetch)', () => {
  const ortam = {
    GITHUB_EVENT_NAME: 'push',
    GITHUB_REF_NAME: 'master',
    GITHUB_REPOSITORY: 'peckop/venthub-hvac-esite',
    GITHUB_RUN_NUMBER: '10',
    GITHUB_RUN_ID: '555',
    GITHUB_SHA: 'abc123',
    GH_TOKEN: 't',
    IMAJ_IS_AKISI_DOSYASI: 'yeni-site-imaj.yml',
  }
  const yanit = (durum: number, govde: unknown = {}) => ({ ok: durum >= 200 && durum < 300, status: durum, json: async () => govde })
  function sahte({ kosular = [kosu(11), basarili(5)], compare = 'ahead', iptal = 202, kosuHata = 200, compareHata = 200 }: { kosular?: Kosu[]; compare?: string; iptal?: number; kosuHata?: number; compareHata?: number } = {}) {
    const cagrilar: Array<{ url: string; yontem: string; zamanAsimi: boolean }> = []
    const fetchFn = async (url: string, secenek: { method?: string; signal?: unknown } = {}) => {
      cagrilar.push({ url, yontem: secenek.method ?? 'GET', zamanAsimi: secenek.signal instanceof AbortSignal })
      if (url.includes('/actions/workflows/')) return yanit(kosuHata, { workflow_runs: kosular })
      if (url.includes('/compare/')) return yanit(compareHata, { status: compare })
      if (url.includes('/cancel')) return yanit(iptal)
      return yanit(404)
    }
    return { fetchFn, cagrilar }
  }

  it('atlama: karşılaştırma ahead ve iptal 202 -> atla, doğru uçlar çağrılır', async () => {
    const { fetchFn, cagrilar } = sahte()
    const s = await olc(ortam, fetchFn)
    expect(s.atla).toBe(true)
    expect(cagrilar.find((c) => c.url.includes('/compare/'))?.url).toContain('/compare/abc123...sha11')
    expect(cagrilar.find((c) => c.url.includes('/cancel'))).toEqual({ url: 'https://api.github.com/repos/peckop/venthub-hvac-esite/actions/runs/555/cancel', yontem: 'POST', zamanAsimi: true })
    // Her API çağrısı zaman aşımı taşır (asılı API ortak sırayı tutmasın) ve iptal yalnız GITHUB_RUN_ID'ye gider.
    expect(cagrilar.length).toBe(3)
    expect(cagrilar.every((c) => c.zamanAsimi)).toBe(true)
    expect(ISTEK_ZAMAN_ASIMI_MS).toBe(15000)
    expect(cagrilar.filter((c) => c.yontem === 'POST').map((c) => c.url)).toEqual(['https://api.github.com/repos/peckop/venthub-hvac-esite/actions/runs/555/cancel'])
    expect(cagrilar.find((c) => c.url.includes('/actions/workflows/'))?.url).toContain('/workflows/yeni-site-imaj.yml/runs?branch=master&event=push')
  })

  it('son başarılı koşu 40 dakikadan eskiyse ya da yoksa atlamaz (açlık sınırı); iptal ÇAĞRILMAZ', async () => {
    for (const kosular of [[kosu(11), basarili(41)], [kosu(11)], [kosu(11), basarili(5, { conclusion: 'failure' })]]) {
      const { fetchFn, cagrilar } = sahte({ kosular })
      const s = await olc(ortam, fetchFn)
      expect(s.atla).toBe(false)
      expect(s.neden).toMatch(/açlık önlemi/)
      expect(cagrilar.some((c) => c.url.includes('/cancel'))).toBe(false)
    }
  })

  it('daha yeni koşu yoksa iptal ÇAĞRILMAZ', async () => {
    const { fetchFn, cagrilar } = sahte({ kosular: [kosu(10)] })
    expect((await olc(ortam, fetchFn)).atla).toBe(false)
    expect(cagrilar.some((c) => c.url.includes('/cancel'))).toBe(false)
  })

  it('iptal başarısızsa derler (başarılı sayılan atlama olmaz)', async () => {
    for (const iptal of [403, 404, 500, 200]) {
      const { fetchFn } = sahte({ iptal })
      const s = await olc(ortam, fetchFn)
      expect(s.atla, `iptal ${iptal}`).toBe(false)
    }
  })

  it('yeni koşu soyundan değilse (diverged, behind) iptal ÇAĞRILMAZ', async () => {
    for (const compare of ['diverged', 'behind']) {
      const { fetchFn, cagrilar } = sahte({ compare })
      expect((await olc(ortam, fetchFn)).atla, compare).toBe(false)
      expect(cagrilar.some((c) => c.url.includes('/cancel'))).toBe(false)
    }
  })

  it('PR ve elle koşumda hiç API çağrısı yok', async () => {
    for (const GITHUB_EVENT_NAME of ['pull_request', 'workflow_dispatch']) {
      const { fetchFn, cagrilar } = sahte()
      expect((await olc({ ...ortam, GITHUB_EVENT_NAME }, fetchFn)).atla).toBe(false)
      expect(cagrilar).toEqual([])
    }
  })

  it('API hataları (liste, karşılaştırma) olc içinde fırlar; ana() bunu derlemeye çevirir', async () => {
    await expect(olc(ortam, sahte({ kosuHata: 500 }).fetchFn)).rejects.toThrow(/HTTP 500/)
    await expect(olc(ortam, sahte({ compareHata: 404 }).fetchFn)).rejects.toThrow(/HTTP 404/)
    const betik = oku('scripts/ci/imaj-yeni-kosu-var-mi.cjs')
    expect(betik).toMatch(/catch \(hata\) \{\n\s+sonuc = \{ atla: false/)
  })

  it('eksik ortam derler', async () => {
    expect((await olc({ ...ortam, IMAJ_IS_AKISI_DOSYASI: '' }, sahte().fetchFn)).atla).toBe(false)
    expect((await olc({ ...ortam, GH_TOKEN: '' }, sahte().fetchFn)).atla).toBe(false)
  })
})

/** Atlanan koşunun yapmaması gereken adımlar: bunların hepsi karar adımından sonra gelmeli ve kapılı olmalı. */
const KAPILI_ADIMLAR = ['Docker Buildx', 'GHCR girişi', 'İmaj adı (küçük harf)', 'Derle ve (PR değilse) it']

/** `jobs.imaj.steps` altındaki adımlar: { ad, govde } (yorum satırları atılır). */
function adimlar(yaml: string): Array<{ ad: string; govde: string }> {
  const satirlar = yaml.split('\n').filter((s) => !s.trimStart().startsWith('#'))
  const adimlar: Array<{ ad: string; govde: string }> = []
  let gecerli: { ad: string; satirlar: string[] } | null = null
  for (const s of satirlar) {
    const m = /^ {6}- name: (.+)$/.exec(s)
    if (m) {
      if (gecerli) adimlar.push({ ad: gecerli.ad, govde: gecerli.satirlar.join('\n') })
      gecerli = { ad: m[1]!.trim(), satirlar: [s] }
    } else if (gecerli) gecerli.satirlar.push(s)
  }
  if (gecerli) adimlar.push({ ad: gecerli.ad, govde: gecerli.satirlar.join('\n') })
  return adimlar
}

/** Eksik ya da gevşemiş kuralların listesi; boşsa kapı yeşil. */
function sorunlar(yaml: string, dosya: string): string[] {
  const s: string[] = []
  const a = adimlar(yaml)
  const adIdx = (ad: string) => a.findIndex((x) => x.ad === ad)
  const karar = adIdx('Daha yeni koşu var mı (atlama)')
  if (karar < 0) return ['karar adımı yok']
  const k = a[karar]!.govde
  if (!/^ {8}id: yeni$/m.test(k)) s.push('karar adımının id değeri `yeni` değil')
  if (!k.includes('run: node scripts/ci/imaj-yeni-kosu-var-mi.cjs')) s.push('karar adımı betiği çalıştırmıyor')
  if (!k.includes(`IMAJ_IS_AKISI_DOSYASI: ${dosya}`)) s.push('karar adımı iş akışı dosya adını yanlış veriyor')
  if (!/GH_TOKEN: \$\{\{ github\.token \}\}/.test(k)) s.push('karar adımında GH_TOKEN yok')
  const checkout = adIdx('Checkout')
  if (checkout < 0 || checkout > karar) s.push('karar adımı Checkout\'tan önce (betik dosyası yok)')
  for (const ad of [...KAPILI_ADIMLAR, "Coolify'a dağıt" + (dosya === 'yeni-site-imaj.yml' ? ' (yeni site)' : ''), 'Derleme gerekli mi']) {
    const i = adIdx(ad)
    if (i < 0) {
      if (ad !== 'Derleme gerekli mi' || dosya === 'yayin-imaji.yml') s.push(`adım yok: ${ad}`)
      continue
    }
    if (i < karar) s.push(`${ad} karar adımından ÖNCE`)
    if (!/if: \$\{\{ steps\.yeni\.outputs\.atla != 'true'/.test(a[i]!.govde)) s.push(`${ad} atla kapısı yok`)
  }
  const kapanis = a.find((x) => x.ad === 'Atlanan koşu başarılı bitmesin')
  if (!kapanis) s.push('kapanış adımı yok (atlanan koşu başarılı bitebilir)')
  else {
    if (!/if: \$\{\{ steps\.yeni\.outputs\.atla == 'true' \}\}/.test(kapanis.govde)) s.push('kapanış adımı yalnız atlanınca koşmuyor')
    if (!/\bexit 1\b/.test(kapanis.govde)) s.push('kapanış adımı başarısız bitmiyor')
  }
  if (!/^ {4}permissions:\n {6}contents: read\n {6}actions: write\n {6}packages: write$/m.test(yaml)) s.push('iş düzeyinde permissions (contents: read, actions: write, packages: write) yok')
  return s
}

describe('INV-IMAJ-YENI-KOSU-1: iş akışı metni', () => {
  const dosyalar = ['yeni-site-imaj.yml', 'yayin-imaji.yml']

  for (const dosya of dosyalar) {
    const yol = `.github/workflows/${dosya}`

    it(`${dosya}: kapılar yerinde`, () => {
      expect(sorunlar(oku(yol), dosya)).toEqual([])
    })

    it(`${dosya}: queue: max ve ortak grup korunur (ALT-380 bozulmaz)`, () => {
      const y = oku(yol)
      expect(y).toMatch(/group: \$\{\{ github\.event_name == 'push' && 'canli-db-imaj' \|\| format\('canli-db-okuma-\{0\}-\{1\}', github\.workflow, github\.run_id\) \}\}\n {6}cancel-in-progress: false\n {6}queue: max/)
    })

    describe(`${dosya}: sabotaj`, () => {
      const y = () => oku(yol)
      it('derle adımından kapıyı çıkarınca kırmızı', () => {
        const bozuk = y().replace("        if: ${{ steps.yeni.outputs.atla != 'true' && steps.karar.outputs.derle != 'false' }}\n        uses: docker/build-push-action", '        uses: docker/build-push-action').replace("        if: ${{ steps.yeni.outputs.atla != 'true' }}\n        uses: docker/build-push-action", '        uses: docker/build-push-action')
        expect(bozuk).not.toBe(y())
        expect(sorunlar(bozuk, dosya).join('|')).toContain('Derle ve (PR değilse) it atla kapısı yok')
      })
      it('Coolify dağıtımından kapıyı çıkarınca kırmızı', () => {
        const bozuk = y().replace(/(- name: Coolify'a dağıt[^\n]*\n {8}if: \$\{\{ )steps\.yeni\.outputs\.atla != 'true' && (?:steps\.karar\.outputs\.derle != 'false' && )?/, '$1')
        expect(bozuk).not.toBe(y())
        expect(sorunlar(bozuk, dosya).join('|')).toContain('atla kapısı yok')
      })
      it('kapanış adımını silince kırmızı', () => {
        const bozuk = y().replace(/\n {6}- name: Atlanan koşu başarılı bitmesin[\s\S]*$/, '\n')
        expect(sorunlar(bozuk, dosya).join('|')).toContain('kapanış adımı yok')
      })
      it('kapanış adımı başarısız bitmezse kırmızı', () => {
        // `imaj` işinin kapanış adımındaki `exit 1`: o adımın adından sonraki İLK `exit 1` (ALT-492: ön iş dosyanın sonundadır, son `exit 1` onunkidir).
        const metin = y()
        const son = metin.indexOf('exit 1\n', metin.indexOf('- name: Atlanan koşu başarılı bitmesin'))
        expect(son).toBeGreaterThan(metin.indexOf('Atlanan koşu başarılı bitmesin'))
        const bozuk = metin.slice(0, son) + 'exit 0\n' + metin.slice(son + 'exit 1\n'.length)
        expect(sorunlar(bozuk, dosya).join('|')).toContain('kapanış adımı başarısız bitmiyor')
      })
      it('actions: write kalkınca kırmızı', () => {
        const bozuk = y().replace('      actions: write\n', '      actions: read\n')
        expect(sorunlar(bozuk, dosya).join('|')).toContain('permissions')
      })
      it('karar adımı yanlış iş akışı dosyasını verirse kırmızı', () => {
        const bozuk = y().replace(`IMAJ_IS_AKISI_DOSYASI: ${dosya}`, 'IMAJ_IS_AKISI_DOSYASI: baska.yml')
        expect(sorunlar(bozuk, dosya).join('|')).toContain('dosya adını yanlış')
      })
      it('karar adımı derleme adımlarından sonraya taşınırsa kırmızı', () => {
        const govde = y()
        const blok = /\n {6}- name: Daha yeni koşu var mı \(atlama\)[\s\S]*?run: node scripts\/ci\/imaj-yeni-kosu-var-mi\.cjs\n/.exec(govde)![0]
        const bozuk = govde.replace(blok, '\n') + blok
        expect(sorunlar(bozuk, dosya).join('|')).toMatch(/ÖNCE|karar adımı/)
      })
    })
  }
})

/**
 * ALT-492: ÖN KARAR işi. Atlama (ve eski sitede "derleme gerekli mi") kararı `canli-db-imaj` grubunda SIRA BEKLENMEDEN verilir: ara commit kuyruğa hiç girmez.
 * Değişmezler: (a) ön iş grubun DIŞINDA (concurrency yok) ve yalnız master push'ta; (b) FAIL-OPEN: ön adımlar `continue-on-error`, `imaj` işi ön işin SONUCUNA
 * (`result`/`success()`) bağlanmaz, yalnız çıktısına bağlanır; yani ön iş patlarsa ya da çıktı boşsa imaj koşar (en yeni sürüm hiçbir durumda atlanmaz);
 * (c) iptal edilmiş koşuda imaj koşmaz (`!cancelled()`); (d) içerideki iki kontrol (yukarıdaki sınavlar) aynen durur.
 */
function isBlogu(yaml: string, is: string): string {
  const bas = yaml.search(new RegExp(`^ {2}${is}:$`, 'm'))
  if (bas < 0) return ''
  const sonraki = yaml.slice(bas + 1).search(/^ {2}[a-z][a-z0-9-]*:$/m)
  return sonraki < 0 ? yaml.slice(bas) : yaml.slice(bas, bas + 1 + sonraki)
}

function onKararSorunlari(yaml: string, dosya: string): string[] {
  const s: string[] = []
  const on = isBlogu(yaml, 'on-karar')
  const imaj = isBlogu(yaml, 'imaj')
  if (on === '') return ['on-karar işi yok']
  if (/^ {4}concurrency:/m.test(on)) s.push('ön iş concurrency taşıyor (grubun DIŞINDA olmalı)')
  if (!/^ {4}if: \$\{\{ github\.event_name == 'push' && github\.ref == 'refs\/heads\/master' \}\}$/m.test(on)) s.push('ön iş yalnız master push ile sınırlı değil')
  if (!/^ {4}permissions:\n {6}contents: read\n {6}actions: write$/m.test(on)) s.push('ön işte permissions (contents: read, actions: write) yok')
  if (!/id: on-yeni\n {8}continue-on-error: true\n {8}env:\n {10}GH_TOKEN: \$\{\{ github\.token \}\}\n {10}IMAJ_IS_AKISI_DOSYASI: /.test(on) || !on.includes(`IMAJ_IS_AKISI_DOSYASI: ${dosya}`)) s.push('ön atlama adımı continue-on-error değil ya da dosya adı yanlış')
  // Checkout düşerse iş kırmızı bitmemeli (çıktı boş kalır, imaj koşar); aksi hâlde imaj dağıtılır ama koşu "success" bitmez ve canlı ölçüm atlanır.
  if (!/- name: Checkout\n {8}continue-on-error: true\n {8}uses: actions\/checkout@/.test(on)) s.push('ön işte checkout continue-on-error değil')
  // Kapanış adımı `sleep 300` (5 dk) koşar: iş zaman aşımı bunu aşmalı.
  if (!/^ {4}timeout-minutes: 7$/m.test(on)) s.push('ön iş zaman aşımı 7 dk değil (kapanış sleep 300 ile çakışır)')
  if (!on.includes('run: node scripts/ci/imaj-yeni-kosu-var-mi.cjs')) s.push('ön işte atlama betiği yok')
  if (!/outputs:\n {6}atla: \$\{\{ steps\.on-yeni\.outputs\.atla \}\}/.test(on)) s.push('ön iş atla çıktısını vermiyor')
  const kapanis = /- name: Ön karar - atlanan koşu başarılı bitmesin\n {8}if: \$\{\{ steps\.on-yeni\.outputs\.atla == 'true' \}\}[\s\S]*\bexit 1\b/.test(on)
  if (!kapanis) s.push('ön işte atlanan koşuyu başarısız bitiren kapanış adımı yok')
  if (dosya === 'yayin-imaji.yml') {
    if (!/id: on-karar\n {8}if: \$\{\{ steps\.on-yeni\.outputs\.atla != 'true' \}\}\n {8}continue-on-error: true/.test(on) || !on.includes('run: node scripts/ci/imaj-gerekli-mi.cjs')) s.push('ön derleme-gerekli-mi adımı yok ya da continue-on-error değil')
    if (!/derle: \$\{\{ steps\.on-karar\.outputs\.derle \}\}/.test(on)) s.push('ön iş derle çıktısını vermiyor')
  }
  if (!/^ {4}needs: on-karar$/m.test(imaj)) s.push('imaj işi ön işe bağlı değil')
  const kosul = /^ {4}if: (\$\{\{ .+ \}\})$/m.exec(imaj)?.[1] ?? ''
  const beklenen = dosya === 'yayin-imaji.yml' ? "!cancelled() && needs.on-karar.outputs.atla != 'true' && needs.on-karar.outputs.derle != 'false'" : "!cancelled() && needs.on-karar.outputs.atla != 'true'"
  if (kosul !== `\${{ ${beklenen} }}`) s.push(`imaj işinin koşulu beklenen değil: ${kosul}`)
  // FAIL-OPEN: ön işin sonucuna bağlanmak, ön iş patlayınca imajı da atlatırdı (en yeni sürüm derlenmezdi).
  if (/needs\.on-karar\.result|success\(\)|failure\(\)/.test(kosul)) s.push('imaj koşulu ön işin sonucuna bağlı (fail-open bozulur)')
  return s
}

describe('INV-IMAJ-YENI-KOSU-1: ön karar işi (ALT-492)', () => {
  for (const dosya of ['yeni-site-imaj.yml', 'yayin-imaji.yml']) {
    const yol = `.github/workflows/${dosya}`
    const y = () => oku(yol)

    it(`${dosya}: ön iş grubun dışında, fail-open ve çıktıya bağlı`, () => {
      expect(onKararSorunlari(y(), dosya)).toEqual([])
    })

    it(`${dosya}: ön iş dosyanın SONUNDA (ilk iş imaj: PR kapı adı ve adım ayrıştırıcıları imaj işini görür)`, () => {
      const m = y()
      expect(m.indexOf('\n  on-karar:')).toBeGreaterThan(m.indexOf('\n  imaj:'))
    })

    describe(`${dosya}: ön iş sabotaj`, () => {
      it('ön işe concurrency konursa kırmızı', () => {
        const bozuk = y().replace('  on-karar:\n    name:', "  on-karar:\n    concurrency:\n      group: canli-db-imaj\n    name:")
        expect(bozuk).not.toBe(y())
        expect(onKararSorunlari(bozuk, dosya).join('|')).toContain('concurrency')
      })
      it('continue-on-error kalkarsa (ön iş patlayınca imaj atlanırdı) kırmızı', () => {
        const bozuk = y().replace('        id: on-yeni\n        continue-on-error: true\n', '        id: on-yeni\n')
        expect(bozuk).not.toBe(y())
        expect(onKararSorunlari(bozuk, dosya).join('|')).toContain('continue-on-error')
      })
      it('ön işte checkout continue-on-error kalkarsa kırmızı', () => {
        const bozuk = y().replace('      - name: Checkout\n        continue-on-error: true\n        uses: actions/checkout@', '      - name: Checkout\n        uses: actions/checkout@')
        expect(bozuk).not.toBe(y())
        expect(onKararSorunlari(bozuk, dosya).join('|')).toContain('checkout continue-on-error')
      })
      it('ön iş zaman aşımı 5 dk\'ya inerse kırmızı', () => {
        const bozuk = y().replace('    timeout-minutes: 7\n    permissions:\n      contents: read\n      actions: write\n    outputs:', '    timeout-minutes: 5\n    permissions:\n      contents: read\n      actions: write\n    outputs:')
        expect(bozuk).not.toBe(y())
        expect(onKararSorunlari(bozuk, dosya).join('|')).toContain('zaman aşımı')
      })
      it('imaj koşulu ön işin sonucuna bağlanırsa kırmızı (fail-open)', () => {
        const bozuk = y().replace("if: ${{ !cancelled() && needs.on-karar.outputs.atla != 'true'", "if: ${{ needs.on-karar.result == 'success' && needs.on-karar.outputs.atla != 'true'")
        expect(bozuk).not.toBe(y())
        expect(onKararSorunlari(bozuk, dosya).join('|')).toMatch(/koşulu beklenen değil|fail-open/)
      })
      it('!cancelled() kalkarsa kırmızı', () => {
        const bozuk = y().replace("if: ${{ !cancelled() && needs", 'if: ${{ needs')
        expect(bozuk).not.toBe(y())
        expect(onKararSorunlari(bozuk, dosya).join('|')).toContain('koşulu beklenen değil')
      })
      it('imaj işi ön işe bağlı değilse kırmızı', () => {
        const bozuk = y().replace('    needs: on-karar\n', '')
        expect(bozuk).not.toBe(y())
        expect(onKararSorunlari(bozuk, dosya).join('|')).toContain('ön işe bağlı değil')
      })
      it('ön iş PR ve elle koşuma açılırsa kırmızı', () => {
        const bozuk = y().replace("    name: Ön karar (kuyruğa girmeden)\n    if: ${{ github.event_name == 'push' && github.ref == 'refs/heads/master' }}\n", '    name: Ön karar (kuyruğa girmeden)\n')
        expect(bozuk).not.toBe(y())
        expect(onKararSorunlari(bozuk, dosya).join('|')).toContain('master push ile sınırlı')
      })
      it('kapanış adımı silinirse (atlanan koşu başarılı bitebilir) kırmızı', () => {
        const bozuk = y().replace(/\n {6}# İptal isteği gitti ama koşu henüz durmadıysa iş BAŞARILI bitemez \(atlanan koşu başarılı sayılmamalı\)\.\n {6}- name: Ön karar - atlanan koşu başarılı bitmesin[\s\S]*$/, '\n')
        expect(bozuk).not.toBe(y())
        expect(onKararSorunlari(bozuk, dosya).join('|')).toContain('kapanış adımı yok')
      })
    })
  }

  it('yayin-imaji.yml: ön iş derleme-gerekli-mi kararını da taşır, push yol süzgeci eklenmez (paths-ignore kıyas tabanını görmez)', () => {
    const y = oku('.github/workflows/yayin-imaji.yml')
    const itme = y.slice(y.indexOf('\n  push:'), y.indexOf('\n  workflow_dispatch:'))
    expect(itme).not.toMatch(/paths/)
    const bozuk = y.replace('        id: on-karar\n        if:', '        id: on-karar-yok\n        if:')
    expect(onKararSorunlari(bozuk, 'yayin-imaji.yml').join('|')).toContain('derleme-gerekli-mi')
  })
})
