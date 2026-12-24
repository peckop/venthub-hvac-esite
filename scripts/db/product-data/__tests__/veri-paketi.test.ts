// OPS-911: genel veri paketi yazıcısı (veri-paketi-yaz.mjs) ve kuralları; ilk paket KTL-305 (OPS-908). Ağa çıkmaz.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { paketAdi } from '../_paket-arguman.mjs'
import { argumanlar, baslikNoKapisi, paketOzeti, paketYolu, yazimOnayi } from '../veri-paketi-yaz.mjs'
import { bilesikAyir, hucreAyir, hucreGeriAl, hucreKarari, katalogSayilari, paketIhlalleri, rpcDenetle } from '../veri-paketi-kurallar.mjs'

const DIZIN = join(__dirname, '..', 'paketler')
const oku = (ad: string) => JSON.parse(readFileSync(join(DIZIN, `${ad}.json`), 'utf8'))
const paket305 = () => oku('ktl305-guc-akim-besleme')
type Satir = { tablo: string; anahtar: string; hucre: string; yeni: unknown; beklenen_eski: unknown; katalog_metni?: string; unopim?: { durum: string } }

describe('paketler/*.json', () => {
  const adlar = readdirSync(DIZIN).filter((f) => f.endsWith('.json') && f !== 'onayli-ozetler.json').map((f) => f.replace(/\.json$/, ''))
  it('en az bir paket var ve her paket ihlalsiz, dosya adı paket adıyla aynı, onay_no için kayıtlı özet diskteki dosyayla eşleşir', () => {
    expect(adlar.length).toBeGreaterThan(0)
    const ozetler = JSON.parse(readFileSync(join(DIZIN, 'onayli-ozetler.json'), 'utf8'))
    for (const ad of adlar) {
      const p = oku(ad)
      expect(paketIhlalleri(p)).toEqual([])
      expect(p.paket).toBe(ad)
      expect(ozetler[String(p.onay_no)]).toBe(paketOzeti(paketYolu(ad)))
    }
  })
})

describe('KTL-305 paketi (onay 908)', () => {
  it('71 hücre, 51 model; hücre başına onaylı sayım', () => {
    const p = paket305()
    const s = p.satirlar as Satir[]
    expect(s).toHaveLength(71)
    expect(new Set(s.map((x) => x.anahtar)).size).toBe(51)
    for (const [hucre, n] of Object.entries(p.beklenen_sayim)) expect(s.filter((x) => `${x.tablo}.${x.hucre}` === hucre)).toHaveLength(n as number)
    expect(s.every((x) => x.beklenen_eski === null)).toBe(true)
  })
  it('pakete girmeyenler yok: NIC-11909, SEA-51253300, VRT-41154 akımı, DAN ve AVE-80141', () => {
    const s = paket305().satirlar as Satir[]
    expect(s.some((x) => ['NIC-11909', 'SEA-51253300', 'SEA-61103110'].includes(x.anahtar))).toBe(false)
    // her satır UnoPIM karşılığıyla kıyaslanmış: çelişen satır pakette olamaz (K1: çelişki yazılmaz, listeye girer)
    expect(s.every((x) => ['ayni', 'yok'].includes(x.unopim?.durum ?? ''))).toBe(true)
    expect(s.some((x) => x.anahtar === 'VRT-41154' && x.hucre === 'teknik.absorbed_current_a')).toBe(false)
    expect(s.some((x) => /^DAN-|^AVE-80141$/.test(x.anahtar))).toBe(false)
  })
  it('besleme: 12 JET-A modelde 230 V ve 50 Hz; Vorticel E/MP 11 modelde yalnız 50 Hz', () => {
    const s = paket305().satirlar as Satir[]
    expect(s.filter((x) => x.hucre === 'teknik.voltage_v' && x.yeni === 230)).toHaveLength(12)
    expect(s.filter((x) => x.hucre === 'teknik.frequency_hz' && x.yeni === 50)).toHaveLength(23)
  })
  it('akım değerleri katalog metnindeki sayılardan biri', () => {
    const akim = (paket305().satirlar as Satir[]).filter((x) => x.hucre === 'teknik.absorbed_current_a')
    expect(akim).toHaveLength(13)
    for (const x of akim) expect(katalogSayilari(x.katalog_metni)).toContain(x.yeni)
  })
})

describe('paketIhlalleri (sabotaj)', () => {
  const kopya = () => structuredClone(paket305())
  it('katalogda olmayan akım, aralık dışı güç, yazılamayan tablo/kolon, kuralsız hücre', () => {
    const a = kopya(); a.satirlar.find((x: Satir) => x.hucre === 'teknik.absorbed_current_a').yeni = 9.9
    expect(paketIhlalleri(a).join(' ')).toMatch(/katalog metnindeki sayılar arasında değil/)
    const g = kopya(); g.satirlar.find((x: Satir) => x.hucre === 'teknik.rated_power_w').yeni = 0
    expect(paketIhlalleri(g).join(' ')).toMatch(/izinli aralık/)
    const t = kopya(); t.satirlar[0].tablo = 'urunler'
    expect(paketIhlalleri(t).join(' ')).toMatch(/bu programda yazılamaz/)
    const c = kopya(); c.satirlar[0].hucre = 'ad_tr'
    expect(paketIhlalleri(c).join(' ')).toMatch(/hücre bu tabloda yazılamaz/)
    const k = kopya(); k.satirlar[0].hucre = 'teknik.fire_rating'
    expect(paketIhlalleri(k).join(' ')).toMatch(/kuralı yok/)
  })
  it('kiracı, onay numarası, kaynaksız, çift, beklenen_eski eksik, sayım ve hedef sapması', () => {
    const k = kopya(); k.kiraci = 'x'
    expect(paketIhlalleri(k).join(' ')).toMatch(/kiracı/)
    const o = kopya(); o.onay_no = ''
    expect(paketIhlalleri(o).join(' ')).toMatch(/onay_no/)
    const s = kopya(); s.satirlar[1].kaynak = ''
    expect(paketIhlalleri(s).join(' ')).toMatch(/kaynak/)
    const c = kopya(); c.satirlar.push({ ...c.satirlar[0] })
    expect(paketIhlalleri(c).join(' ')).toMatch(/iki kez/)
    const b = kopya(); delete b.satirlar[2].beklenen_eski
    expect(paketIhlalleri(b).join(' ')).toMatch(/beklenen_eski/)
    const e = kopya(); e.satirlar.pop()
    expect(paketIhlalleri(e).join(' ')).toMatch(/onaylı sayım/)
    const h = kopya(); h.beklenen_hedef = 50
    expect(paketIhlalleri(h).join(' ')).toMatch(/hedef/)
    const kd = kopya(); delete kd.kaynak_dosyalar
    expect(paketIhlalleri(kd).join(' ')).toMatch(/kaynak_dosyalar yok/)
    const kb = kopya(); kb.kaynak_dosyalar = []
    expect(paketIhlalleri(kb).join(' ')).toMatch(/kaynak_dosyasiz_gerekce/)
    const ks = kopya(); ks.kaynak_dosyalar[0].sha256 = 'abc'
    expect(paketIhlalleri(ks).join(' ')).toMatch(/sha256 eksik/)
    const z = kopya(); z.satirlar = []; z.beklenen_sayim = {}; z.beklenen_hedef = 0
    expect(paketIhlalleri(z)).toContain('paket boş')
  })
})

describe('KTL-306 D1b: katalog_model_kademe.egri_pq (bileşik anahtar, dizi kuralı)', () => {
  const NOKTALAR = [[0, 300], [100, 200], [200, 0]]
  const egriPaket = () => ({
    paket: 'deneme-egri', onay_no: '1', kiraci: 'd3b07384-d113-495f-a558-8c38634e0000', kaynak_dosyalar: [], kaynak_dosyasiz_gerekce: 'yalnız PDF',
    alan_kurallari: { 'katalog_model_kademe.egri_pq': { tur: 'dizi', min_nokta: 3 } },
    beklenen_sayim: { 'katalog_model_kademe.egri_pq': 1 }, beklenen_hedef: 1,
    satirlar: [{ tablo: 'katalog_model_kademe', anahtar: 'SEA-51152000#1', hucre: 'egri_pq', beklenen_eski: null, yeni: structuredClone(NOKTALAR), kaynak: 'Katalog 2026 s.12', alinti: '0/300 100/200 200/0' }],
  })
  it('bileşik anahtar ayrıştırma: <sku>#<kademe_no>; biçim dışı null', () => {
    expect(bilesikAyir('SEA-51152000#3')).toEqual({ sku: 'SEA-51152000', kademe_no: 3 })
    expect(bilesikAyir('SEA-51152000')).toBeNull()
    expect(bilesikAyir('SEA-51152000#0')).toBeNull()
    expect(bilesikAyir('sea-51152000#1')).toBeNull()
    expect(bilesikAyir('SEA-51152000#100')).toBeNull()
  })
  it('geçerli eğri paketi ihlalsiz', () => {
    expect(paketIhlalleri(egriPaket())).toEqual([])
  })
  it('sabotaj: tek nokta, x azalan, negatif, sayı olmayan, üçlü nokta, anahtarda kademe yok', () => {
    const ihlal = (yeni: unknown, anahtar?: string) => {
      const p = egriPaket(); p.satirlar[0].yeni = yeni as typeof NOKTALAR; if (anahtar) p.satirlar[0].anahtar = anahtar
      return paketIhlalleri(p).join(' ')
    }
    expect(ihlal([[0, 1], [1, 0]])).toMatch(/en az 3 noktalı/)
    expect(ihlal([[0, 300], [200, 100], [100, 0]])).toMatch(/kesin artan/)
    expect(ihlal([[0, 300], [100, -1], [200, 0]])).toMatch(/negatif/)
    expect(ihlal([[0, 300], [100, '200'], [200, 0]])).toMatch(/\[x, y\] sayı çiftlerinden/)
    expect(ihlal([[0, 300, 1], [100, 200], [200, 0]])).toMatch(/\[x, y\] sayı çiftlerinden/)
    expect(ihlal(NOKTALAR, 'SEA-51152000')).toMatch(/anahtar biçimi geçersiz/)
    expect(ihlal({ a: 1 })).toMatch(/\[x, y\] sayı çiftlerinden/)
  })
  it('yalnız egri_pq yazılabilir (öteki kademe kolonları kapalı)', () => {
    const p = egriPaket(); p.satirlar[0].hucre = 'debi_m3h'
    expect(paketIhlalleri(p).join(' ')).toMatch(/hücre bu tabloda yazılamaz/)
  })
  it('alt alanlı hücre (egri_pq.x) bileşik tabloda reddedilir: kolon bütün olarak yazılır', () => {
    const p = { ...egriPaket(), alan_kurallari: { 'katalog_model_kademe.egri_pq.x': { tur: 'dizi' } }, beklenen_sayim: { 'katalog_model_kademe.egri_pq.x': 1 } }
    p.satirlar[0].hucre = 'egri_pq.x'
    expect(paketIhlalleri(p).join(' ')).toMatch(/alt alan "x" yazılamaz/)
  })
  it('RPC denetimi: atlanan satır (panel kaynaklı ebeveyn) yalancı yeşil vermez', () => {
    const atlandi = { ok: true, ozet: { toplam: 1, atlandi: 1, ekle: 0, hata: 0 }, satirlar: [{ sira: 0, fark: {} }] }
    expect(rpcDenetle(atlandi, 1, { izinli: ['egri_pq'] }).join(' ')).toMatch(/atlanıyor/)
    expect(rpcDenetle({ ok: true, ozet: { toplam: 1, guncelle: 1 }, satirlar: [{ sira: 0, fark: { egri_pq: 1 } }] }, 1, { izinli: ['egri_pq'] })).toEqual([])
  })
  it('hücre kararı: boşsa yazar, aynı eğri (sıra/biçimden bağımsız sayı eşitliği) zaten-yeni, farklıysa dolu-farkli; geri alma yalnız yazılan yerindeyse', () => {
    const s = egriPaket().satirlar[0]
    expect(hucreKarari(null, s).durum).toBe('yazilacak')
    expect(hucreKarari(structuredClone(NOKTALAR), s).durum).toBe('zaten-yeni')
    expect(hucreKarari([[0, 300], [100, 201], [200, 0]], s).durum).toBe('dolu-farkli')
    expect(hucreGeriAl(structuredClone(NOKTALAR), s)).toEqual({ durum: 'geri', yeniKolon: null })
    expect(hucreGeriAl([[0, 1], [1, 0], [2, 0]], s)).toEqual({ durum: 'atla' })
  })
})

describe('hücre kararı ve geri alma', () => {
  const s = { hucre: 'teknik.rated_power_w', yeni: 60, beklenen_eski: null }
  it('boş alana yazar, öteki alanları korur; dolu-farklıya dokunmaz; aynıysa zaten-yeni', () => {
    const k = hucreKarari({ voltage_v: 230 }, s) as { durum: string; yeniKolon: Record<string, unknown> }
    expect(k.durum).toBe('yazilacak')
    expect(k.yeniKolon).toEqual({ voltage_v: 230, rated_power_w: 60 })
    expect(hucreKarari({ rated_power_w: 90 }, s).durum).toBe('dolu-farkli')
    expect(hucreKarari({ rated_power_w: '60' }, s).durum).toBe('zaten-yeni')
    expect(hucreKarari(null, s).durum).toBe('yazilacak')
  })
  it('beklenen eski değer verilmişse yalnız o değerin üstüne yazar', () => {
    const d = { hucre: 'teknik.rated_power_w', yeni: 60, beklenen_eski: 90 }
    expect(hucreKarari({ rated_power_w: 90 }, d).durum).toBe('yazilacak')
    expect(hucreKarari({ rated_power_w: 75 }, d).durum).toBe('dolu-farkli')
    expect(hucreKarari({}, d).durum).toBe('dolu-farkli')
  })
  it('bütün kolon hücresi: boşsa yazar, nesne eşitliği anahtar sırasından bağımsız', () => {
    const q = { hucre: 'seri_kaydi', yeni: { a: 1, b: 2 }, beklenen_eski: null }
    expect(hucreKarari(null, q).durum).toBe('yazilacak')
    expect(hucreKarari({ b: 2, a: 1 }, q).durum).toBe('zaten-yeni')
    expect(hucreKarari({ a: 9 }, q).durum).toBe('dolu-farkli')
  })
  it('geri alma: yazılan değer yerindeyse alanı çıkarır ya da eski değeri koyar; değişmişse atlar', () => {
    expect(hucreGeriAl({ voltage_v: 230, rated_power_w: 60 }, s)).toEqual({ durum: 'geri', yeniKolon: { voltage_v: 230 } })
    expect(hucreGeriAl({ rated_power_w: 61 }, s)).toEqual({ durum: 'atla' })
    expect(hucreGeriAl({ rated_power_w: 60 }, { ...s, beklenen_eski: 90 })).toEqual({ durum: 'geri', yeniKolon: { rated_power_w: 90 } })
    expect(hucreGeriAl({ a: 1 }, { hucre: 'seri_kaydi', yeni: { a: 1 }, beklenen_eski: null })).toEqual({ durum: 'geri', yeniKolon: null })
  })
  it('hücre ayrıştırma', () => {
    expect(hucreAyir('teknik.voltage_v')).toEqual({ kolon: 'teknik', alan: 'voltage_v' })
    expect(hucreAyir('olcu_cizimi')).toEqual({ kolon: 'olcu_cizimi', alan: null })
    expect(hucreAyir('a.b.c')).toBeNull()
  })
  it('RPC denetimi: ekleme, silme, hedef dışı kolon, sayı sapması reddedilir', () => {
    const iyi = { ok: true, ozet: { toplam: 2, guncelle: 2 }, satirlar: [{ sira: 0, fark: { teknik: 1 } }] }
    expect(rpcDenetle(iyi, 2, { izinli: ['teknik'] })).toEqual([])
    expect(rpcDenetle({ ...iyi, ozet: { toplam: 2, ekle: 1 } }, 2, { izinli: ['teknik'] }).join(' ')).toMatch(/ekleniyor/)
    expect(rpcDenetle({ ...iyi, satirlar: [{ sira: 0, fark: { ad_tr: 1 } }] }, 2, { izinli: ['teknik'] }).join(' ')).toMatch(/hedef dışı/)
    expect(rpcDenetle(iyi, 3, { izinli: ['teknik'] }).join(' ')).toMatch(/beklenen 3/)
  })
})

describe('onay kapısı', () => {
  const yol = paketYolu('ktl305-guc-akim-besleme')
  const p = paket305()
  it('bayraksız çalıştırmada onay istemez; yazım ve geri alma özetsiz reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--paket', 'x', '--cikti', 'x']), p, yol, {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--paket', 'x', '--cikti', 'x', '--apply']), p, yol, {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--paket', 'x', '--cikti', 'x', '--rollback', 'y.json']), p, yol, {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
  it('yanlış özet reddedilir; paket özeti sabit 64 hane', () => {
    expect(paketOzeti(yol)).toMatch(/^[0-9a-f]{64}$/)
    expect(() => yazimOnayi(argumanlar(['--paket', 'x', '--cikti', 'x', '--apply', '--beklenen-ozet', 'a'.repeat(64)]), p, yol, {} as NodeJS.ProcessEnv)).toThrow(/eşleşmiyor/)
  })
  it('başlıkta numara değil sabit işaret `OPS-ONAY-NO: paket` olmalı (KTL-306 B7: numara paketten okunur; başlık paketle değişmez)', () => {
    const baslik = readFileSync(join(__dirname, '..', 'veri-paketi-yaz.mjs'), 'utf8').slice(0, 4096)
    const satirlar = [...baslik.matchAll(/^[ \t]*\*?[ \t]*OPS-ONAY-NO:[ \t]*(.*?)[ \t]*\r?$/gm)].map((m) => m[1])
    expect(satirlar).toEqual(['paket'])
    expect(() => baslikNoKapisi()).not.toThrow()
    const gecici = mkdtempSync(join(tmpdir(), 'vp-baslik-'))
    try {
      const sayili = join(gecici, 'sayili.mjs')
      writeFileSync(sayili, '/**\n * OPS-ONAY-NO: 908\n */\n')
      expect(() => baslikNoKapisi(sayili)).toThrow(/BAŞLIK İŞARETİ YOK/)
      const cift = join(gecici, 'cift.mjs')
      writeFileSync(cift, '/**\n * OPS-ONAY-NO: paket\n * OPS-ONAY-NO: 908\n */\n')
      expect(() => baslikNoKapisi(cift)).toThrow(/BAŞLIK İŞARETİ YOK/)
      expect(() => baslikNoKapisi(join(gecici, 'yok.mjs'))).toThrow(/BAŞLIK İŞARETİ YOK/)
    } finally {
      rmSync(gecici, { recursive: true, force: true })
    }
  })
  it('--paket yalnız bir kez verilebilir; adın biçimi kapı ve yazıcıda aynı işlevle denetlenir', () => {
    expect(() => argumanlar(['--paket', 'aaa', '--paket', 'bbb'])).toThrow(/yalnız bir kez/)
    expect(() => argumanlar(['--paket=aaa'])).toThrow(/bilinmeyen argüman/)
    expect(paketAdi(['--paket', 'ktl305-guc-akim-besleme', '--cikti', 'x'])).toBe('ktl305-guc-akim-besleme')
    expect(paketAdi(['--cikti', 'x'])).toBeNull()
    expect(() => paketAdi(['--paket', '../x'])).toThrow(/geçersiz/)
    expect(() => paketAdi(['--paket', 'a b'])).toThrow(/geçersiz/)
  })
  it('paket adı ve bilinmeyen argüman denetlenir', () => {
    expect(() => paketYolu('../etc/passwd')).toThrow(/geçersiz/)
    expect(() => argumanlar(['--bilinmeyen', 'x'])).toThrow(/bilinmeyen argüman/)
  })
})
