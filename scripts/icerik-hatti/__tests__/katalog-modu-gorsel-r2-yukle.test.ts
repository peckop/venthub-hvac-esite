/**
 * OPS-881 katalog modu görsel yükleme betiği: liste biçimi, bayt ve sha256 eşliği, adres/anahtar kuralları, özet (CRLF/LF), yazım onayı. Ağa çıkmaz.
 */
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ISTEK_SURESI_MS, LISTE_YOLU, adrestenSha, nesneVarMi, listeOku, listeOzeti, oncekiYuklenen, planKur, sinirliYukle, yazimIzni, yazimOnayi } from '../katalog-modu-gorsel-r2-yukle.mjs'

// Windows çalışma kopyasında `* text=auto` listeyi CRLF yapar; testler kendi satır sonunu (LF) kurar, aksi halde `\r\r\n` ve satır sonunda `\r` kalır (KTL-322).
const metin = readFileSync(LISTE_YOLU, 'utf8').replace(/\r\n/g, '\n')
const satirlar = listeOku(metin)
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')

describe('katalog modu görsel listesi', () => {
  it('470 benzersiz adres, 42 katalog, hepsi medya tabanında katalog/<ad>/z<no>.jpg', () => {
    expect(satirlar).toHaveLength(470)
    expect(new Set(satirlar.map((s: { adres: string }) => s.adres)).size).toBe(470)
    expect(new Set(satirlar.map((s: { katalog: string }) => s.katalog)).size).toBe(42)
    for (const s of satirlar) expect(s.adres).toBe(`https://medya.venthub.com.tr/katalog/${s.katalog}/z${s.sayfa}.jpg`)
  })
  it('liste özeti satır sonundan (CRLF/LF) bağımsız', () => {
    expect(listeOzeti(metin.replace(/\n/g, '\r\n'))).toBe(listeOzeti(metin))
  })
  it('bozuk liste reddedilir: başlık, çakışma, adres-sayfa uyuşmazlığı, sha256 biçimi', () => {
    expect(() => listeOku('x\ty')).toThrow(/başlığı/)
    const [b, ilk] = metin.split('\n')
    expect(() => listeOku([b, ilk, ilk].join('\n'))).toThrow(/çakışan/)
    expect(() => listeOku([b, ilk.replace('\t3\t', '\t4\t')].join('\n'))).toThrow(/eşleşmiyor/)
    expect(() => listeOku([b, ilk.replace(/[0-9a-f]{64}$/, 'zz')].join('\n'))).toThrow(/sha256/)
  })
})

describe('yükleme planı', () => {
  const icerik = (y: unknown) => Buffer.from(`icerik-${String(y).replace(/\\/g, '/')}`)
  it('bayt ve sha256 listeyle eşitse sorun yok; yerel yol <kaynak>/<katalog>/z<no>.jpg', () => {
    const l = satirlar.map((s: { bayt: number; sha256: string; katalog: string; sayfa: number }) => {
      const b = icerik(join('k', s.katalog, `z${s.sayfa}.jpg`))
      return { ...s, bayt: b.length, sha256: sha(b) }
    })
    const { plan, sorun } = planKur(l, 'k', () => true, icerik)
    expect(sorun).toEqual([])
    expect(plan).toHaveLength(470)
    expect(plan[0].anahtar).toBe('katalog/air-door/z3.jpg')
    expect(plan[0].yerel.replace(/\\/g, '/')).toBe('k/air-door/z3.jpg')
  })
  it('değişmiş içerik, yanlış bayt ve eksik dosya sorun olarak döner', () => {
    const { sorun } = planKur(satirlar, 'k', (y: unknown) => !String(y).replace(/\\/g, '/').endsWith('air-door/z4.jpg'), () => Buffer.from('bozuk'))
    const s = sorun.join('\n')
    expect(s).toMatch(/air-door\/z3\.jpg: bayt/)
    expect(s).toMatch(/air-door\/z3\.jpg: sha256/)
    expect(s).toMatch(/air-door\/z4\.jpg: yerel dosya yok/)
  })
})

describe('yarıda kesilme ve eşzamanlı yükleme', () => {
  it('önceki çıktı aynı listeye aitse yüklenenleri döndürür; başka listeye ya da bozuksa üzerine yazmayı reddeder', () => {
    const o = listeOzeti(metin)
    expect(oncekiYuklenen(null, o)).toEqual([])
    expect(oncekiYuklenen(JSON.stringify({ listeOzeti: o, yuklenen: [{ anahtar: 'katalog/a/z1.jpg' }, { anahtar: 'katalog/a/z2.jpg' }] }), o)).toEqual(['katalog/a/z1.jpg', 'katalog/a/z2.jpg'])
    expect(oncekiYuklenen(JSON.stringify({ listeOzeti: o }), o)).toEqual([])
    expect(() => oncekiYuklenen(JSON.stringify({ listeOzeti: 'baska', yuklenen: [] }), o)).toThrow(/başka bir listeye/)
    expect(() => oncekiYuklenen('{bozuk', o)).toThrow(/okunamıyor/)
  })
  it('en çok 4 eşzamanlı; hata veren dosya en çok 2 kez yeniden denenir, diğerleri sürer, hata listelenir', async () => {
    let anlik = 0, enCok = 0
    const deneme = new Map<number, number>()
    const hatalar = await sinirliYukle(Array.from({ length: 12 }, (_, i) => i), 4, 2, async (i: number) => {
      anlik++; enCok = Math.max(enCok, anlik)
      await new Promise((r) => setTimeout(r, 3))
      deneme.set(i, (deneme.get(i) ?? 0) + 1)
      anlik--
      if (i === 5) throw new Error('sürekli düşer')
      if (i === 7 && deneme.get(i) === 1) throw new Error('bir kez düşer')
    }, 0)
    expect(enCok).toBeLessThanOrEqual(4)
    expect(deneme.get(5)).toBe(3)
    expect(deneme.get(7)).toBe(2)
    expect(hatalar).toHaveLength(1)
    expect(hatalar[0].oge).toBe(5)
    expect(hatalar[0].hata).toBe('sürekli düşer')
    expect(deneme.size).toBe(12)
  })
})

describe('ağ istekleri: süre ve yeniden deneme', () => {
  const yanit = (status: number, govde = '') => ({ status, ok: status >= 200 && status < 300, arrayBuffer: async () => Buffer.from(govde) }) as unknown as Response
  const zamanAsimi = () => Object.assign(new Error('operation was aborted due to timeout'), { name: 'TimeoutError' })
  const A = 'https://medya.venthub.com.tr/katalog/x/z1.jpg'
  it('süre 30 sn; 404 "yok" sayılır ve yeniden denenmez; 200 "var"', async () => {
    expect(ISTEK_SURESI_MS).toBe(30000)
    let n = 0
    expect(await nesneVarMi(A, (async () => { n++; return yanit(404) }) as never, 0)).toBe(false)
    expect(n).toBe(1)
    expect(await nesneVarMi(A, (async () => yanit(200)) as never, 0)).toBe(true)
  })
  it('zaman aşımı, ağ hatası, 429 ve 5xx geçici: en çok 3 yeniden deneme sonra başarırsa sonuç döner', async () => {
    const sira = [() => { throw zamanAsimi() }, () => { throw new TypeError('fetch failed') }, () => yanit(503), () => yanit(200)]
    let n = 0
    expect(await nesneVarMi(A, (async () => sira[n++]()) as never, 0)).toBe(true)
    expect(n).toBe(4)
    let m = 0
    expect(await nesneVarMi(A, (async () => (m++ === 0 ? yanit(429) : yanit(404))) as never, 0)).toBe(false)
  })
  it('deneme bitince hata adresle birlikte yazılır; kalıcı durum (403) hemen hata verir', async () => {
    let n = 0
    await expect(nesneVarMi(A, (async () => { n++; throw zamanAsimi() }) as never, 0)).rejects.toThrow(/z1\.jpg: zaman aşımı \(30 sn\) \(3 yeniden denemeden sonra\)/)
    expect(n).toBe(4)
    let k = 0
    await expect(nesneVarMi(A, (async () => { k++; return yanit(403) }) as never, 0)).rejects.toThrow(/HEAD .*z1\.jpg durum 403/)
    expect(k).toBe(1)
  })
  it('geri okuma (GET) de aynı kuralla: 5xx sonra 200 sha256 verir; 404 hata', async () => {
    let n = 0
    expect(await adrestenSha(A, (async () => (n++ === 0 ? yanit(502) : yanit(200, 'abc'))) as never, 0)).toBe(createHash('sha256').update('abc').digest('hex'))
    await expect(adrestenSha(A, (async () => yanit(404)) as never, 0)).rejects.toThrow(/GET .*durum 404/)
  })
})

describe('yazım onayı ve başlık', () => {
  it('--yaz özetsiz ya da yanlış özetle reddedilir; kuru koşu onay istemez', () => {
    const o = listeOzeti(metin)
    expect(yazimOnayi(false, null, o)).toBeNull()
    expect(yazimOnayi(true, null, o)).toMatch(/zorunlu/)
    expect(yazimOnayi(true, 'a'.repeat(64), o)).toMatch(/eşleşmiyor/)
    expect(yazimOnayi(true, o, o)).toBeNull()
  })
  it('yazım izni: bayraksız koşuda denetim yok; yazımda OPS onayı ve başlıktaki liste özeti aranır (ops879/880 ile aynı kapı)', () => {
    expect(() => yazimIzni(false, 'x'.repeat(64))).not.toThrow()
    expect(() => yazimIzni(true, 'a'.repeat(64), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('betik başlığında onay numarası 881 ve liste özeti (manifest) yazılı, listenin özetiyle aynı', () => {
    const b = readFileSync(join(__dirname, '..', 'katalog-modu-gorsel-r2-yukle.mjs'), 'utf8')
    expect(b).toContain(`OPS-ONAY-MANIFEST-SHA256: ${listeOzeti(metin)}`)
  })
  it('betik başlığında onay numarası 881 yazılı', () => {
    expect(/OPS-ONAY-NO: 881\b/.test(readFileSync(join(__dirname, '..', 'katalog-modu-gorsel-r2-yukle.mjs'), 'utf8'))).toBe(true)
  })
})
