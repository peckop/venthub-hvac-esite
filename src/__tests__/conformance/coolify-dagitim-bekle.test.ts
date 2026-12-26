import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-COOLIFY-DAGITIM-DURUM-1 (ALT-462): "Coolify'a dağıt" adımı isteğin KABULÜNE değil dağıtımın SONUCUNA bakar.
 * `failed` anında kırmızı (sebep günlükte), `finished` yeşil, tanınmayan durum kırmızı DEĞİL (belirsiz notu, zaman aşımına kadar sürer),
 * üst sınır aşılırsa kırmızı. Belirteç hiçbir çıktıya girmez.
 */
const KOK = process.cwd()
const betik = createRequire(import.meta.url)(path.join(KOK, 'scripts', 'ci', 'coolify-dagitim-bekle.cjs'))
const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8').replace(/\r\n/g, '\n')

const BELIRTEC = 'gizli-belirtec-degeri-123'

type Govde = Record<string, unknown> | 'hata' | 'http500'
/** Sıralı sahte Coolify: her GET bir sonraki gövdeyi verir, sonuncu tekrarlanır. Sahte saat `bekle` ile ilerler. */
function kur(govdeler: Govde[]) {
  const cikti: string[] = []
  let t = 0
  let i = 0
  const istekler: { url: string; auth: string | null }[] = []
  const bagimlilik = {
    fetchFn: async (url: string, init: { headers: Record<string, string> }) => {
      istekler.push({ url, auth: init.headers.authorization })
      const g = govdeler[Math.min(i++, govdeler.length - 1)]
      if (g === 'hata') throw new Error('ag yok')
      if (g === 'http500') return new Response('{}', { status: 500 })
      return new Response(JSON.stringify(g), { status: 200 })
    },
    bekle: async (ms: number) => {
      t += ms
    },
    simdi: () => t,
    yaz: (s: string) => cikti.push(s),
    hata: (s: string) => cikti.push(`E:${s}`),
    uyari: (s: string) => cikti.push(`W:${s}`),
  }
  const calistir = (extra: Record<string, unknown> = {}) =>
    betik.dagitimiTakipEt({ belirtec: BELIRTEC, deploymentUuid: 'd-1', aralikMs: 10_000, ustSinirMs: 60_000, bagimlilik, ...extra })
  return { cikti, istekler, calistir, gecen: () => t }
}

describe('INV-COOLIFY-DAGITIM-DURUM-1', () => {
  it('durum sözlüğü: finished bitti; failed/cancelled-by-user başarısız; queued/in_progress bekle; gerisi belirsiz', () => {
    expect(betik.durumKarari('finished')).toBe('bitti')
    expect(betik.durumKarari('failed')).toBe('basarisiz')
    expect(betik.durumKarari('cancelled-by-user')).toBe('basarisiz')
    expect(betik.durumKarari('queued')).toBe('bekle')
    expect(betik.durumKarari('in_progress')).toBe('bekle')
    expect(betik.durumKarari('skipped')).toBe('atlandi')
    for (const x of ['', undefined, null, 'rolling_back', 'FINISHED?']) expect(betik.durumKarari(x), String(x)).toBe('belirsiz')
    expect(betik.durumKarari(' Failed ')).toBe('basarisiz')
  })

  it('failed: HEMEN kırmızı, sebep (no space left on device) günlüğe yazılır, bekleme olmaz', async () => {
    const logs = JSON.stringify([
      { output: 'Pulling image' },
      { output: 'write /var/lib/docker/x: no space left on device' },
      { output: 'Deployment failed' },
    ])
    const k = kur([{ status: 'in_progress' }, { status: 'failed', logs }])
    const s = await k.calistir()
    expect(s.kod).toBe(1)
    expect(s.neden).toBe('basarisiz')
    expect(k.gecen()).toBe(10_000) // tek bekleme: ikinci yoklamada failed görüldü, ek bekleme yok
    const hepsi = k.cikti.join('\n')
    expect(hepsi).toContain('E:Coolify dağıtımı BAŞARISIZ')
    expect(hepsi).toContain('Sunucu diski dolu (no space left on device)')
    expect(hepsi).toContain('d-1') // dağıtım kimliği yazılabilir
    expect(hepsi).not.toContain('/var/lib/docker/x') // ham satır yankılanmaz
  })

  it('failed + düz metin günlük sabit mesaja eşlenir; eşleşme yoksa yalnız panel yönlendirmesi', async () => {
    const a = kur([{ status: 'failed', logs: 'a\nERROR: no space left on device\nb' }])
    expect((await a.calistir()).kod).toBe(1)
    expect(a.cikti.join('\n')).toContain('Sunucu diski dolu')
    expect(a.cikti.join('\n')).not.toContain('ERROR: no space')
    const b = kur([{ status: 'failed', logs: 'tamamen bilinmeyen satir XYZ-OZEL' }])
    expect((await b.calistir()).kod).toBe(1)
    expect(b.cikti.join('\n')).toContain('Sebep Coolify panelinde (dağıtım d-1)')
    expect(b.cikti.join('\n')).not.toContain('XYZ-OZEL')
    const c = kur([{ status: 'failed' }])
    expect((await c.calistir()).kod).toBe(1)
    expect(c.cikti.join('\n')).toContain('Sebep Coolify panelinde')
  })

  it('finished: yeşil; queued → in_progress → finished sırası beklenir', async () => {
    const k = kur([{ status: 'queued' }, { status: 'in_progress' }, { status: 'finished' }])
    const s = await k.calistir()
    expect(s).toMatchObject({ kod: 0, durum: 'finished' })
    expect(k.istekler.length).toBe(3)
    expect(k.istekler[0].url).toContain('/api/v1/deployments/d-1')
  })

  it('tanınmayan durum: kırmızı DEĞİL, tek kez BELİRSİZ notu, zaman aşımına kadar sürer; sonra finished gelirse yeşil', async () => {
    const k = kur([{ status: 'yeni_bilinmeyen' }, { status: 'yeni_bilinmeyen' }, { status: 'finished' }])
    expect((await k.calistir()).kod).toBe(0)
    expect(k.cikti.filter((s) => s.startsWith('W:BELİRSİZ')).length).toBe(1)
    const surekli = kur([{ status: 'yeni_bilinmeyen' }])
    const s = await surekli.calistir()
    expect(s).toMatchObject({ kod: 1, neden: 'zaman-asimi', durum: 'yeni_bilinmeyen' })
  })

  it('üst zaman sınırı: hep in_progress ise sınırda kırmızı ve son durum yazılır', async () => {
    const k = kur([{ status: 'in_progress' }])
    const s = await k.calistir()
    expect(s).toMatchObject({ kod: 1, neden: 'zaman-asimi' })
    expect(k.gecen()).toBeLessThanOrEqual(60_000)
    expect(k.cikti.join('\n')).toContain('son durum: in_progress')
  })

  it('geçici okuma hatası (ağ, HTTP 500) izlemeyi bozmaz; 5 ardışık hatada uyarı düşer; sonra finished yeşil', async () => {
    const k = kur(['hata', 'http500', 'hata', 'http500', 'hata', { status: 'finished' }])
    expect((await k.calistir({ ustSinirMs: 600_000 })).kod).toBe(0)
    expect(k.cikti.filter((s) => s.includes('üst üste okunamadı')).length).toBe(1)
  })

  it('belirteç yalnız Authorization başlığında gider; ham günlükteki HİÇBİR değer çıktıya geçmez (sır sızıntı bekçisi)', async () => {
    const sirlar = [
      'FOO=gizli-ortam-degeri',
      'Bearer abc-belirteci',
      'https://kullanici:parola123@host.example/x',
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.imza-parcasi',
      'password=cok-gizli-sifre',
      BELIRTEC,
    ]
    const logs = JSON.stringify([
      ...sirlar.map((x) => ({ output: `error: no space left on device ${x}` })),
      { output: 'healthcheck failed: SECRET_KEY=sk_live_xyz' },
    ])
    const k = kur([{ status: 'failed', logs }])
    await k.calistir()
    expect(k.istekler[0].auth).toBe(`Bearer ${BELIRTEC}`)
    const hepsi = k.cikti.join('\n')
    for (const sir of [...sirlar, 'sk_live_xyz', 'SECRET_KEY', 'gizli', 'parola123']) expect(hepsi, sir).not.toContain(sir)
    expect(hepsi).toContain('Sunucu diski dolu (no space left on device)')
    expect(hepsi).toContain('Sağlık kontrolü başarısız')
    // tanınmayan durum kelimesi de ham basılmaz
    const u = kur([{ status: 'x=SIR-DEGER-123456789012345678901234567890' }])
    await u.calistir()
    expect(u.cikti.join('\n')).not.toContain('SIR-DEGER')
    expect(betik.sebepMesajlari('FOO=secret Bearer abc')).toEqual([])
  })

  it('dağıtımı başlatma: 200 + deployment_uuid; 200 ama kimlik yok; 200 dışı', async () => {
    const yanit = (g: unknown, status = 200) => async () => new Response(JSON.stringify(g), { status })
    let adres = ''
    const baslat = (f: () => Promise<Response>) =>
      betik.dagitimiBaslat({
        belirtec: BELIRTEC,
        uygulamaUuid: 'app-1',
        fetchFn: async (u: string) => {
          adres = u
          return f()
        },
      })
    expect(await baslat(yanit({ deployments: [{ deployment_uuid: 'd-9', resource_uuid: 'app-1' }] }))).toEqual({ kabul: true, durumKodu: 200, deploymentUuid: 'd-9' })
    expect(adres).toContain('/api/v1/deploy?uuid=app-1&force=true')
    expect(await baslat(yanit({ deployments: [] }))).toEqual({ kabul: true, durumKodu: 200, deploymentUuid: null })
    expect(await baslat(yanit('bozuk'))).toMatchObject({ kabul: true, deploymentUuid: null })
    expect(await baslat(yanit({}, 401))).toEqual({ kabul: false, durumKodu: 401, deploymentUuid: null })
  })

  it('iş akışları: iki dağıtım adımı da betiği çağırır, kabulle yetinen curl kalmadı, adım sınırı var, sır yazdırılmaz', () => {
    for (const dosya of ['.github/workflows/yayin-imaji.yml', '.github/workflows/yeni-site-imaj.yml']) {
      const yml = oku(dosya)
      const bas = yml.indexOf("- name: Coolify'a dağıt")
      expect(bas, dosya).toBeGreaterThan(0)
      const adim = yml.slice(bas, yml.indexOf('\n      # ', bas + 10))
      expect(adim, dosya).toContain('node scripts/ci/coolify-dagitim-bekle.cjs')
      expect(adim, dosya).toMatch(/timeout-minutes: \d+/)
      expect(adim, dosya).toContain('COOLIFY_API_TOKEN: ${{ secrets.COOLIFY_API_TOKEN }}')
      expect(adim, dosya).not.toMatch(/curl|http_code|echo[^\n]*COOLIFY_API_TOKEN/)
      expect(yml, dosya).not.toContain('coolify-yanit.json')
    }
    const kaynak = oku('scripts/ci/coolify-dagitim-bekle.cjs')
    expect(kaynak).not.toMatch(/console\.log\([^)]*belirtec/)
  })

  it('durum okuması 401/403: beklenmeden BELİRSİZ uyarısı, çıkış 0, tek istek (kuyruk 15 dk tutulmaz)', async () => {
    for (const kod of [401, 403]) {
      const cikti: string[] = []
      let istek = 0
      const s = await betik.dagitimiTakipEt({
        belirtec: BELIRTEC,
        deploymentUuid: 'd-1',
        bagimlilik: {
          fetchFn: async () => {
            istek += 1
            return new Response('{}', { status: kod })
          },
          bekle: async () => {
            throw new Error('beklememeliydi')
          },
          simdi: () => 0,
          yaz: (x: string) => cikti.push(x),
          hata: (x: string) => cikti.push(`E:${x}`),
          uyari: (x: string) => cikti.push(`W:${x}`),
        },
      })
      expect(s).toMatchObject({ kod: 0, neden: 'yetki-yok' })
      expect(istek).toBe(1)
      expect(cikti.join('\n')).toContain('BELİRSİZ, belirtecin okuma yetkisi yok')
      expect(cikti.join('\n')).not.toContain(BELIRTEC)
    }
  })

  it('skipped: son durum, uyarıyla çıkış 0, beklenmez', async () => {
    const k = kur([{ status: 'skipped' }])
    const s = await k.calistir()
    expect(s).toMatchObject({ kod: 0, neden: 'atlandi' })
    expect(k.gecen()).toBe(0)
    expect(k.cikti.join('\n')).toContain('W:Coolify dağıtımı atlandı')
  })

  it('ana(): sahte fetch ile çıkış kodları; ham hata iletisi ve belirteç çıktıya geçmez', async () => {
    const ortam = { COOLIFY_API_TOKEN: BELIRTEC, COOLIFY_UYGULAMA_UUID: 'app-1', COOLIFY_ARALIK_MS: '10', COOLIFY_UST_SINIR_MS: '100' }
    const calis = async (fetchFn: (url: string) => Promise<Response>) => {
      const cikti: string[] = []
      const kod = await betik.ana(ortam, fetchFn, {
        bekle: async () => undefined,
        yaz: (x: string) => cikti.push(x),
        hata: (x: string) => cikti.push(`E:${x}`),
        uyari: (x: string) => cikti.push(`W:${x}`),
      })
      return { kod, cikti: cikti.join('\n') }
    }
    const yanit = (g: unknown, status = 200) => new Response(JSON.stringify(g), { status })
    const baslatma = (url: string) => url.includes('/api/v1/deploy?')
    // kabul + finished → 0
    expect((await calis(async (u) => (baslatma(u) ? yanit({ deployments: [{ deployment_uuid: 'd-1' }] }) : yanit({ status: 'finished' })))).kod).toBe(0)
    // kabul + failed → 1
    expect((await calis(async (u) => (baslatma(u) ? yanit({ deployments: [{ deployment_uuid: 'd-1' }] }) : yanit({ status: 'failed', logs: 'no space left on device' })))).kod).toBe(1)
    // 200 ama kimlik yok → 1 (sessiz yeşil yok)
    const kimliksiz = await calis(async () => yanit({ deployments: [] }))
    expect(kimliksiz.kod).toBe(1)
    expect(kimliksiz.cikti).toContain('deployment_uuid yok')
    // 200 dışı kabul → 1
    expect((await calis(async () => yanit({}, 401))).kod).toBe(1)
    // durum okuması 403 → 0 (uyarılı)
    const yetkisiz = await calis(async (u) => (baslatma(u) ? yanit({ deployments: [{ deployment_uuid: 'd-1' }] }) : yanit({}, 403)))
    expect(yetkisiz.kod).toBe(0)
    expect(yetkisiz.cikti).toContain('BELİRSİZ, belirtecin okuma yetkisi yok')
    // başlatma isteği ağ hatası: ham ileti basılmaz
    const ag = await calis(async () => {
      throw new Error(`bağlantı reddedildi ${BELIRTEC}`)
    })
    expect(ag.kod).toBe(1)
    expect(ag.cikti).not.toContain('bağlantı reddedildi')
    expect(ag.cikti).not.toContain(BELIRTEC)
    // eksik sır → 1
    expect(await betik.ana({}, async () => yanit({}))).toBe(1)
  })

  it('kaynakta ham hata iletisi basan satır kalmadı (e.message yok)', () => {
    expect(oku('scripts/ci/coolify-dagitim-bekle.cjs')).not.toMatch(/\be\.message\b/)
  })
})
