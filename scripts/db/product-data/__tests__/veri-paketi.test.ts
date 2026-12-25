// OPS-911: genel veri paketi yazıcısı (veri-paketi-yaz.mjs) ve kuralları; ilk paket KTL-305 (OPS-908). Ağa çıkmaz.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { paketAdi } from '../_paket-arguman.mjs'
import { argumanlar, baslikNoKapisi, calis, paketOzeti, paketYolu, yazimOnayi } from '../veri-paketi-yaz.mjs'
import { bilesikAyir, egriKomsuSapmalari, eskiSapmalari, hucreAyir, hucreGeriAl, hucreKarari, kademeKapilari, katalogSayilari, paketIhlalleri, rpcDenetle } from '../veri-paketi-kurallar.mjs'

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
  it('KTL-302 komşu sapma taraması: %1,5 üstü iç nokta açıklama olmadan girmez; açıklanırsa girer; eski onay numaraları muaf', () => {
    // 100'deki nokta komşu çizgisinden (250) %8 aşağıda: 230
    const sapmali = [[0, 300], [100, 230], [200, 200]]
    const egri = (onayNo: string, aciklama?: unknown) => {
      const p = egriPaket(); p.onay_no = onayNo; p.satirlar[0].yeni = structuredClone(sapmali) as typeof NOKTALAR
      if (aciklama) (p.satirlar[0] as Record<string, unknown>).sapma_aciklamalari = aciklama
      return paketIhlalleri(p).join(' ')
    }
    expect(egriKomsuSapmalari(sapmali)[0].sapma_yuzde).toBeCloseTo(8, 0)
    expect(egri('924')).toMatch(/x=100 noktası komşu çizgisinden %8\.\d sapıyor/)
    expect(egri('923')).toBe('') // 924 öncesi paketler muaf (kayıtlı özetleri değişmesin)
    expect(egri('924', [{ x: 100, neden: 'Grafikte nokta doğrulandı: s.19 eğrisinde bu Q için belirgin çukur var' }])).toBe('')
    expect(egri('924', [{ x: 100, neden: 'kısa' }])).toMatch(/sapıyor/) // 10 karakterden kısa gerekçe sayılmaz
    expect(egri('924', [{ x: 999, neden: 'Başka bir noktanın açıklaması, bunu kapatmaz' }])).toMatch(/sapıyor/)
    // eşik altı (%1,5 ve altı) açıklama istemez
    const duz = egriPaket(); duz.onay_no = '925'; duz.satirlar[0].yeni = [[0, 300], [100, 202], [200, 100]] as typeof NOKTALAR
    expect(paketIhlalleri(duz)).toEqual([])
  })
  it('yalnız D1c-a kolonları yazılabilir (ses_lp_dba, eğri_pw, kaynak, durum kapalı)', () => {
    for (const kolon of ['ses_lp_dba', 'egri_pw', 'kaynak', 'durum', 'basinc_turu', 'ses_lp']) {
      const p = egriPaket(); p.satirlar[0].hucre = kolon
      expect(paketIhlalleri(p).join(' ')).toMatch(/hücre bu tabloda yazılamaz/)
    }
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

describe('KTL-306 D1c-a: kademe satırında boş hücre doldurma (ölçü, ses_lw, etiket, mesafe)', () => {
  type Kurallar = Record<string, Record<string, unknown>>
  const KURALLAR: Kurallar = {
    'katalog_model_kademe.guc_w': { tur: 'sayi' }, 'katalog_model_kademe.akim_a': { tur: 'sayi' }, 'katalog_model_kademe.devir_dk': { tur: 'sayi' },
    'katalog_model_kademe.debi_m3h': { tur: 'sayi' }, 'katalog_model_kademe.basinc_pa': { tur: 'sayi' }, 'katalog_model_kademe.ses_lp_mesafe_m': { tur: 'sayi' },
    'katalog_model_kademe.ses_lw': { tur: 'ses-nesnesi' }, 'katalog_model_kademe.etiket_tr': { tur: 'metin' },
  }
  const satir = (hucre: string, yeni: unknown, anahtar = 'VRT-17158#4'): Record<string, unknown> => ({ tablo: 'katalog_model_kademe', anahtar, hucre, beklenen_eski: null, yeni, kaynak: 'Lineo Range 193047 s.34', alinti: 'ham değer' })
  const paket = (satirlar: Record<string, unknown>[]) => {
    const sayim: Record<string, number> = {}
    for (const s of satirlar) sayim[`katalog_model_kademe.${s.hucre}`] = (sayim[`katalog_model_kademe.${s.hucre}`] ?? 0) + 1
    return {
      paket: 'deneme-kademe', onay_no: '1', kiraci: 'd3b07384-d113-495f-a558-8c38634e0000', kaynak_dosyalar: [], kaynak_dosyasiz_gerekce: 'yalnız PDF',
      alan_kurallari: KURALLAR as Kurallar, beklenen_sayim: sayim, beklenen_hedef: new Set(satirlar.map((s) => s.anahtar)).size, satirlar,
    }
  }
  const ihlal = (satirlar: Record<string, unknown>[]) => paketIhlalleri(paket(satirlar)).join(' | ')
  it('geçerli ölçü, ses_lw, etiket ve mesafe paketi ihlalsiz', () => {
    expect(paketIhlalleri(paket([
      satir('guc_w', 20), satir('akim_a', 0.2), satir('devir_dk', 3435), satir('debi_m3h', 260), satir('basinc_pa', 154), satir('ses_lp_mesafe_m', 3),
      satir('ses_lw', { emis: 85.7, govde: 56.6, ufleme: 85.7 }), satir('etiket_tr', '10 V'),
    ]))).toEqual([])
  })
  it('KTL-296 sınırları: güç, akım, devir, debi, basınç dışına çıkan değer reddedilir; paket kuralı sınırı genişletemez', () => {
    expect(ihlal([satir('guc_w', 0)])).toMatch(/izinli aralık/)
    expect(ihlal([satir('guc_w', 500001)])).toMatch(/izinli aralık/)
    expect(ihlal([satir('akim_a', 0.0001)])).toMatch(/izinli aralık/)
    expect(ihlal([satir('akim_a', 2001)])).toMatch(/izinli aralık/)
    expect(ihlal([satir('devir_dk', 99)])).toMatch(/izinli aralık/)
    expect(ihlal([satir('devir_dk', 3435.5)])).toMatch(/tam sayı/)
    expect(ihlal([satir('debi_m3h', 0.5)])).toMatch(/izinli aralık/)
    expect(ihlal([satir('basinc_pa', -1)])).toMatch(/izinli aralık/)
    expect(ihlal([satir('basinc_pa', 20001)])).toMatch(/izinli aralık/)
    const gevsek = paket([satir('guc_w', 600000)])
    gevsek.alan_kurallari = { ...KURALLAR, 'katalog_model_kademe.guc_w': { tur: 'sayi', min: 0, max: 10000000 } }
    expect(paketIhlalleri(gevsek).join(' ')).toMatch(/izinli aralık \[1, 500000\]/)
  })
  it('ses_lp_mesafe_m: >0, en çok 99,9 ve bir ondalık (numeric(3,1))', () => {
    expect(ihlal([satir('ses_lp_mesafe_m', 0)])).toMatch(/izinli aralık/)
    expect(ihlal([satir('ses_lp_mesafe_m', 100)])).toMatch(/izinli aralık/)
    expect(ihlal([satir('ses_lp_mesafe_m', 1.25)])).toMatch(/1 ondalık/)
    expect(ihlal([satir('ses_lp_mesafe_m', 1.5)])).toBe('')
  })
  it('ondalık hane: DB sütun ölçeğinden fazlası reddedilir (DB sessizce yuvarlar; geri alma eşleşmezdi)', () => {
    expect(ihlal([satir('guc_w', 100.123)])).toMatch(/2 ondalık/)
    expect(ihlal([satir('akim_a', 0.0015)])).toMatch(/3 ondalık/)
    expect(ihlal([satir('debi_m3h', 260.555)])).toMatch(/2 ondalık/)
    expect(ihlal([satir('basinc_pa', 154.005)])).toMatch(/2 ondalık/)
    expect(ihlal([satir('guc_w', 100.12)])).toBe('')
    expect(ihlal([satir('akim_a', 0.205)])).toBe('')
  })
  it('paket kuralı min/max sonlu sayı olmalı: NaN karşılaştırması sınırı açamaz', () => {
    for (const kural of [{ tur: 'sayi', max: 'x' }, { tur: 'sayi', min: 'x', max: 'x' }, { tur: 'sayi', max: Number.NaN }]) {
      const p = paket([satir('guc_w', 9e9)]); p.alan_kurallari = { 'katalog_model_kademe.guc_w': kural as Record<string, unknown> }
      expect(paketIhlalleri(p).join(' ')).toMatch(/min\/max sonlu sayı olmalı/)
    }
  })
  it('ses_lw şema denetimi: nesne, izinli anahtarlar, 0..200 sonlu sayı', () => {
    expect(ihlal([satir('ses_lw', [85.7])])).toMatch(/nesne olmalı/)
    expect(ihlal([satir('ses_lw', {})])).toMatch(/boş nesne/)
    expect(ihlal([satir('ses_lw', { emis: 80, gurultu: 70 })])).toMatch(/izinli anahtar değil: gurultu/)
    expect(ihlal([satir('ses_lw', { emis: '80' })])).toMatch(/0\.\.200 arası sonlu sayı olmalı: emis/)
    expect(ihlal([satir('ses_lw', { emis: 201 })])).toMatch(/0\.\.200/)
    expect(ihlal([satir('ses_lw', { oda: 45 })])).toBe('')
  })
  it('etiket: dolu, kırpılmış, en çok 80 karakter', () => {
    expect(ihlal([satir('etiket_tr', ' 10 V')])).toMatch(/kırpılmış/)
    expect(ihlal([satir('etiket_tr', 'x'.repeat(81))])).toMatch(/80 karakterden uzun/)
  })
  it('yalnız boş hücre: beklenen_eski null olmayan satır (değiştirme kipi) reddedilir', () => {
    const s = satir('guc_w', 20); s.beklenen_eski = 18
    expect(ihlal([s])).toMatch(/yalnız boş alana yazılır/)
  })
  it('kolon türü sabit: sayı kolonuna "metin" kuralı yazılamaz', () => {
    const p = paket([satir('guc_w', 20)]); p.alan_kurallari = { 'katalog_model_kademe.guc_w': { tur: 'metin' } }
    expect(paketIhlalleri(p).join(' ')).toMatch(/kural türü "sayi" olmalı/)
  })
  it('ses-nesnesi türü yalnız kademe tablosunda geçerli', () => {
    const p = { ...paket([satir('guc_w', 20)]) }
    p.satirlar = [{ tablo: 'katalog_model', anahtar: 'VRT-17158', hucre: 'teknik.x', beklenen_eski: null, yeni: 1, kaynak: 'Lineo Range 193047 s.34', alinti: 'a' }]
    p.alan_kurallari = { 'katalog_model.teknik.x': { tur: 'ses-nesnesi' } }
    p.beklenen_sayim = { 'katalog_model.teknik.x': 1 }
    expect(paketIhlalleri(p).join(' ')).toMatch(/ses-nesnesi türü bu tabloda kullanılamaz/)
  })
  describe('kademe kapıları (canlı satırlara bağlı)', () => {
    const canli = (satirlar: Record<string, Record<string, unknown>>) => new Map(Object.entries(satirlar))
    it('ses_lp_mesafe_m: aynı satırda ses basıncı yoksa ses-yok; ses_lp_dba ya da dolu ses_lp varsa geçer', () => {
      const birikim = new Map([['VRT-17158#4', { ses_lp_mesafe_m: 3 }]])
      expect(kademeKapilari(canli({ 'VRT-17158#4': { ses_lp_dba: null, ses_lp: null } }), birikim)).toEqual([{ anahtar: 'VRT-17158#4', durum: 'ses-yok', ayrinti: expect.stringMatching(/ses basıncı/) }])
      expect(kademeKapilari(canli({ 'VRT-17158#4': { ses_lp_dba: 68.2 } }), birikim)).toEqual([])
      expect(kademeKapilari(canli({ 'VRT-17158#4': { ses_lp_dba: null, ses_lp: { emis: 68.2 } } }), birikim)).toEqual([])
      // denetim B4: boş anahtar, dizi ve 0 dB ses değeri sayılmaz
      for (const ses of [{ ses_lp: { emis: null } }, { ses_lp: [1] }, { ses_lp_dba: 0 }, { ses_lp: {} }]) {
        expect(kademeKapilari(canli({ 'VRT-17158#4': ses }), birikim).map((x) => x.durum)).toEqual(['ses-yok'])
      }
      // ses gücü (ses_lw) mesafeyi haklı çıkarmaz: mesafe basınç içindir
      expect(kademeKapilari(canli({ 'VRT-17158#4': { ses_lp_dba: null, ses_lw: { emis: 85.7 } } }), birikim).map((x) => x.durum)).toEqual(['ses-yok'])
      // kolon yazılmıyorsa kapı çalışmaz
      expect(kademeKapilari(canli({ 'VRT-17158#4': {} }), new Map([['VRT-17158#4', { guc_w: 20 }]]))).toEqual([])
    })
    it('monotonluk: hız sırasında azalan güç/debi modeli reddedilir; artan ya da yön adlı model geçer', () => {
      const m = canli({ 'VRT-1#1': { etiket_tr: '4 V', guc_w: 5 }, 'VRT-1#2': { etiket_tr: '6 V', guc_w: 8 }, 'VRT-1#3': { etiket_tr: '8 V', guc_w: null } })
      expect(kademeKapilari(m, new Map([['VRT-1#3', { guc_w: 16 }]]))).toEqual([])
      const sonuc = kademeKapilari(m, new Map([['VRT-1#3', { guc_w: 6 }]]))
      expect(sonuc).toHaveLength(1)
      expect(sonuc[0]).toMatchObject({ durum: 'monoton-ihlali' })
      expect(sonuc[0].ayrinti).toMatch(/guc_w: hız sırasında azalıyor \(8 → 6/)
      const yon = canli({ 'VRT-2#1': { etiket_tr: 'Emiş yönü', debi_m3h: 300 }, 'VRT-2#2': { etiket_tr: 'Egzoz yönü', debi_m3h: null } })
      expect(kademeKapilari(yon, new Map([['VRT-2#2', { debi_m3h: 250 }]]))).toEqual([])
      // denetim B3: kısmi etiketle muafiyet yok; paketin yazdığı etiket canlının üstüne uygulanır; büyük harf İ
      const kismi = canli({ 'VRT-4#1': { etiket_tr: 'Emiş yönü', guc_w: 100 }, 'VRT-4#2': { etiket_tr: null, guc_w: null }, 'VRT-4#3': { etiket_tr: null, guc_w: null } })
      expect(kademeKapilari(kismi, new Map([['VRT-4#2', { guc_w: 200 }], ['VRT-4#3', { guc_w: 50 }]])).map((x) => x.durum)).toEqual(['monoton-ihlali'])
      const yeniden = canli({ 'VRT-5#1': { etiket_tr: 'Emiş yönü', debi_m3h: 300 }, 'VRT-5#2': { etiket_tr: 'Egzoz yönü', debi_m3h: null } })
      expect(kademeKapilari(yeniden, new Map([['VRT-5#2', { debi_m3h: 250, etiket_tr: 'Hız 2' }]])).map((x) => x.durum)).toEqual(['monoton-ihlali'])
      const buyuk = canli({ 'VRT-6#1': { etiket_tr: 'EMİŞ YÖNÜ', debi_m3h: 300 }, 'VRT-6#2': { etiket_tr: 'EGZOZ YÖNÜ', debi_m3h: null } })
      expect(kademeKapilari(buyuk, new Map([['VRT-6#2', { debi_m3h: 250 }]]))).toEqual([])
      // yazılmayan kolon kapıya girmez: canlıda zaten azalan debi, pakette yalnız etiket yazılıyorsa bu işin konusu değil
      const eski = canli({ 'VRT-3#1': { debi_m3h: 300 }, 'VRT-3#2': { debi_m3h: 200 } })
      expect(kademeKapilari(eski, new Map([['VRT-3#2', { etiket_tr: '6 V' }]]))).toEqual([])
    })
  })
  describe('yazıcı bağlantısı (calis, sahte ağ, kuru koşu): kapılar gerçekten durdurur (denetim B5)', () => {
    const K = (no: number, ek: Record<string, unknown> = {}) => ({ model_id: 'M1', kademe_no: no, etiket_tr: null, guc_w: null, debi_m3h: null, ses_lp_dba: null, ses_lp: null, ...ek })
    const kos = async (satirlar: Record<string, unknown>[], canliKademe: Record<string, unknown>[], rpcEski?: unknown) => {
      const rpc: unknown[] = []
      vi.stubEnv('SUPABASE_URL', 'http://sahte.test')
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'x')
      vi.stubGlobal('fetch', async (u: string, o: { body?: string } = {}) => {
        const yanit = (g: unknown) => ({ ok: true, status: 200, json: async () => g })
        if (String(u).includes('/rest/v1/katalog_model?')) return yanit([{ id: 'M1', sku: 'VRT-17158', durum: 'yayinda' }])
        if (String(u).includes('/rest/v1/katalog_model_kademe?')) return yanit(canliKademe)
        if (String(u).includes('/rest/v1/rpc/katalog_yukle')) {
          const b = JSON.parse(o.body ?? '{}') as { p_satirlar: Record<string, unknown>[] }
          rpc.push(b)
          return yanit({ ok: true, ozet: { toplam: b.p_satirlar.length, guncelle: b.p_satirlar.length }, satirlar: b.p_satirlar.map((x, i) => ({ sira: i, fark: Object.fromEntries(Object.keys(x).filter((k) => k !== 'model_id' && k !== 'kademe_no').map((k) => [k, { eski: rpcEski ?? null, yeni: x[k] }])) })) })
        }
        throw new Error(`beklenmeyen istek ${u}`)
      })
      const cikti = mkdtempSync(join(tmpdir(), 'd1c-'))
      const p = paket(satirlar)
      const yol = join(cikti, 'p.json'); writeFileSync(yol, JSON.stringify(p))
      const sessiz = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      vi.spyOn(console, 'log').mockImplementation(() => undefined)
      try { return { kod: await calis({ cikti, paket: 'deneme-kademe' } as never, p as never, yol), rpc } } finally { sessiz.mockRestore(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() }
    }
    it('temiz boş hücre: kuru koşu çıkış 0, RPC satırı kısmi {model_id, kademe_no, kolon}', async () => {
      const r = await kos([satir('guc_w', 8, 'VRT-17158#2')], [K(1, { guc_w: 5 }), K(2), K(3, { guc_w: 16 })])
      expect(r.kod).toBe(0)
      expect((r.rpc[0] as { p_satirlar: unknown[]; p_kuru_kosu: boolean }).p_kuru_kosu).toBe(true)
      expect((r.rpc[0] as { p_satirlar: unknown[] }).p_satirlar).toEqual([{ model_id: 'M1', kademe_no: 2, guc_w: 8 }])
    })
    it('KTL-309 yarış: plan okumasından sonra hücre dolmuş (RPC kuru koşusu eski değeri dolu bildirir): çıkış 3', async () => {
      const r = await kos([satir('guc_w', 8, 'VRT-17158#2')], [K(2)], 9) // plan boş görür, RPC dolu (9) görür
      expect(r.kod).toBe(3)
    })
    it('KTL-309: RPC eski değeri boş bildirirse (yarış yok) kuru koşu temiz', async () => {
      expect((await kos([satir('guc_w', 8, 'VRT-17158#2')], [K(2)], null)).kod).toBe(0)
    })
    it('ses değeri olmayan satıra mesafe: çıkış 3, RPC çağrılmaz', async () => {
      const r = await kos([satir('ses_lp_mesafe_m', 3, 'VRT-17158#4')], [K(4)])
      expect(r.kod).toBe(3)
      expect(r.rpc).toHaveLength(0)
    })
    it('hız sırasında azalan güç: çıkış 3, RPC çağrılmaz', async () => {
      const r = await kos([satir('guc_w', 20, 'VRT-17158#2')], [K(1, { guc_w: 5 }), K(2), K(3, { guc_w: 16 })])
      expect(r.kod).toBe(3)
      expect(r.rpc).toHaveLength(0)
    })
    it('dolu farklı hücre ve canlıda olmayan kademe satırı: çıkış 3, satır eklenmez', async () => {
      expect((await kos([satir('guc_w', 8, 'VRT-17158#2')], [K(2, { guc_w: 9 })])).kod).toBe(3)
      const yok = await kos([satir('guc_w', 8, 'VRT-17158#9')], [K(2)])
      expect(yok.kod).toBe(3)
      expect(yok.rpc).toHaveLength(0)
    })
  })
  it('hücre kararı: boş ölçü hücresi yazılır, dolu farklıysa dokunulmaz, aynıysa zaten-yeni; ses_lw nesnesi anahtar sırasından bağımsız', () => {
    const s = { ...satir('guc_w', 20), hucre: 'guc_w' } as Parameters<typeof hucreKarari>[1]
    expect(hucreKarari(null, s).durum).toBe('yazilacak')
    expect(hucreKarari('20.00', s).durum).toBe('zaten-yeni')
    expect(hucreKarari(25, s).durum).toBe('dolu-farkli')
    const lw = { ...satir('ses_lw', { emis: 85.7, govde: 56.6 }), hucre: 'ses_lw' } as Parameters<typeof hucreKarari>[1]
    expect(hucreKarari({ govde: 56.6, emis: 85.7 }, lw).durum).toBe('zaten-yeni')
  })
})

describe('KTL-309: eskiSapmalari (RPC raporundaki eski değer ↔ paketin beklenen_eski)', () => {
  const hucre = (anahtar: string, h: string, beklenen: unknown) => ({ tablo: 'katalog_model', anahtar, hucre: h, beklenen_eski: beklenen, yeni: 5 })
  const anahtarFn = (x: { sku?: string }) => String(x.sku)
  it('boş beklenirken dolu bildirilen hücre sapmadır; boş ya da rapor yok sapma değildir', () => {
    const satirlar = [{ sku: 'VRT-1' }, { sku: 'VRT-2' }]
    const hucreler = [hucre('VRT-1', 'teknik.a', null), hucre('VRT-2', 'teknik.a', null)]
    const rapor = { satirlar: [{ fark: { teknik: { eski: { a: 7 }, yeni: { a: 5 } } } }, { fark: { teknik: { eski: {}, yeni: { a: 5 } } } }] }
    expect(eskiSapmalari(rapor, satirlar, hucreler, anahtarFn)).toEqual([{ anahtar: 'VRT-1', hucre: 'teknik.a', eski: 7, beklenen: null, kolonEski: { a: 7 } }])
    expect(eskiSapmalari({ satirlar: [{ fark: {} }, { fark: {} }] }, satirlar, hucreler, anahtarFn)).toEqual([])
  })
  it('F5: rapor satır sayısı gönderilenle aynı değilse (eksik dilim, rapor yok) sessiz geçmez, fırlatır', () => {
    const satirlar = [{ sku: 'VRT-1' }, { sku: 'VRT-2' }]
    expect(() => eskiSapmalari({ satirlar: [] }, satirlar, [], anahtarFn)).toThrow(/eski değer denetimi yapılamaz/)
    expect(() => eskiSapmalari({ satirlar: [{ fark: {} }] }, satirlar, [], anahtarFn)).toThrow(/1 satır var, gönderilen 2/)
    expect(() => eskiSapmalari(undefined as never, satirlar, [], anahtarFn)).toThrow()
  })
  it('F1: paketin yazmadığı BAŞKA alana gelen yazım (bütün kolon planla uyuşmaz) sapmadır; kolon aynıysa sapma yok', () => {
    const rpc = [{ sku: 'S' }]
    const hucreler = [hucre('S', 'teknik.a', null)]
    const baskaAlan = { satirlar: [{ fark: { teknik: { eski: { c: 99 }, yeni: { a: 5, c: 99 } } } }] }
    // alan düzeyi bakış (anlık görüntü yok) bunu göremez; plan anlığı verilince kolon düzeyinde yakalanır
    expect(eskiSapmalari(baskaAlan, rpc, hucreler, anahtarFn)).toEqual([])
    const anlik = new Map([['S', { teknik: null }]])
    const sonuc = eskiSapmalari(baskaAlan, rpc, hucreler, anahtarFn, anlik)
    expect(sonuc).toEqual([{ anahtar: 'S', hucre: 'teknik', kolon: 'teknik', eski: { c: 99 }, beklenen: null, kolonEski: { c: 99 } }])
    // plan anında teknik = {c: 99} idiyse (değişmemiş) sapma yok; boş nesne ile null eşdeğer
    expect(eskiSapmalari(baskaAlan, rpc, hucreler, anahtarFn, new Map([['S', { teknik: { c: 99 } }]]))).toEqual([])
    expect(eskiSapmalari({ satirlar: [{ fark: { teknik: { eski: {}, yeni: { a: 5 } } } }] }, rpc, hucreler, anahtarFn, anlik)).toEqual([])
    expect(eskiSapmalari({ satirlar: [{ fark: { teknik: { eski: null, yeni: { a: 5 } } } }] }, rpc, hucreler, anahtarFn, new Map([['S', { teknik: {} }]]))).toEqual([])
  })
  it('F2: zaten-yeni hücre sapma sayılmaz (yalnız yazılacak hücreler verilir); kolonun gerçek eski hâli planla aynıysa kapı sessiz', () => {
    const rpc = [{ sku: 'S' }]
    const yazilacak = [hucre('S', 'teknik.b', null)] // teknik.a zaten yeni değerde olduğu için paket yazılacak listesine girmez
    const rapor = { satirlar: [{ fark: { teknik: { eski: { a: 7 }, yeni: { a: 7, b: 5 } } } }] }
    expect(eskiSapmalari(rapor, rpc, yazilacak, anahtarFn, new Map([['S', { teknik: { a: 7 } }]]))).toEqual([])
    // eski yöntemle (bütün paket hücreleri verilirse) yanlış alarm çıkardı: davranışı sabitliyoruz
    expect(eskiSapmalari(rapor, rpc, [hucre('S', 'teknik.a', null), ...yazilacak], anahtarFn)).toHaveLength(1)
  })
  it('beklenen değer verilmişse yalnız o değer geçer; bütün kolon hücresinde jsonb eşitliği', () => {
    const hucreler = [hucre('VRT-1', 'teknik.a', 3), hucre('VRT-1', 'olcu_cizimi', null)]
    const ok = { satirlar: [{ fark: { teknik: { eski: { a: 3 } }, olcu_cizimi: { eski: null } } }] }
    expect(eskiSapmalari(ok, [{ sku: 'VRT-1' }], hucreler, anahtarFn)).toEqual([])
    const kotu = { satirlar: [{ fark: { teknik: { eski: { a: 4 } }, olcu_cizimi: { eski: { x: 1 } } } }] }
    expect(eskiSapmalari(kotu, [{ sku: 'VRT-1' }], hucreler, anahtarFn).map((x) => x.hucre)).toEqual(['teknik.a', 'olcu_cizimi'])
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
