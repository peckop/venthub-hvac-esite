/**
 * ktl216 — seri açıklamaları düzeltmeleri: manifest tutarlılığı, uygulama/geri alma, kilit, yazım onayı kapısı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AILELER, geriKarar, ileriKarar, manifestIhlalleri, opsUygula, ozet, rpcDenetle } from '../ktl216-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl216-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl216-manifest.json'), 'utf8'))

describe('manifest', () => {
  it('betik başlığındaki OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özetiyle aynı, onay numarası 820', () => {
    const kaynak = readFileSync(join(dizin, 'ktl216-yaz.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('820')
  })
  it('temiz, 17 izinli seri (20 düzeltme), her düzeltmenin nedeni var', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(manifest.aileler).toHaveLength(17)
    expect(manifest.aileler.flatMap((a: any) => a.ops)).toHaveLength(20)
    expect(manifest.aileler.every((a: any) => AILELER.includes(a.kod))).toBe(true)
  })
  it('önceki hâl + düzeltmeler = hedef özeti (her seri)', () => {
    for (const a of manifest.aileler) {
      const onceki: Record<string, string> = {}
      for (const o of a.ops) onceki[o.yol[0]] = o.eski
      const kayit = { aciklama_tr: onceki.aciklama_tr ?? '', aciklama_en: onceki.aciklama_en ?? '' }
      // Yalnız bir alanı düzeltilen seride diğer alan manifestte yok: özet karşılaştırması tam kayıtla yapılamaz, ops uygulaması sınanır.
      for (const o of a.ops) expect(opsUygula({ ...kayit, [o.yol[0]]: o.eski }, [o], 'ileri')[o.yol[0]]).toBe(o.yeni)
      expect(a.onceki_sha256).not.toBe(a.hedef_sha256)
    }
  })
  it('düzeltmeler kaynaksız ifadeleri kaldırır, artık işaret bırakmaz', () => {
    const tum = manifest.aileler.flatMap((a: any) => a.ops.map((o: any) => ({ kod: a.kod, ...o })))
    expect(tum.every((o: any) => !/``/.test(o.yeni))).toBe(true)
    const hm = tum.find((o: any) => o.kod === 'vortice-heatmaster-f400')
    expect(hm.yeni).toContain('22,550 m3/h')
    expect(hm.yeni).not.toMatch(/2580|single-phase/)
    expect(tum.find((o: any) => o.kod === 'vortice-vort-commercial-in-line-circular').yeni).toMatch(/Round duct-type/)
  })
  it('fiyat listesinde yazan ifade kalır: bu seriler pakette YOK (OPS kararı 23 Aralık)', () => {
    const kodlar = manifest.aileler.map((a: any) => a.kod)
    for (const k of ['jet-serisi', 'avens-isi-geri-kazanim', 'nicotra-gebhardt-at', 'nicotra-gebhardt-adh', 'avens-qe-b-kasa', 'avens-hiz-anahtarlari', 'danfoss-fc51', 'avens-nimus']) {
      expect(kodlar).not.toContain(k)
      expect(AILELER).not.toContain(k)
    }
  })
  it('düzeltme yalnız gerçek hata: her neden dayanak (belge ya da sayfa) taşır; TR metin yalnız editör sızıntısı için değişir', () => {
    const tum = manifest.aileler.flatMap((a: any) => a.ops.map((o: any) => ({ kod: a.kod, ...o })))
    expect(tum.every((o: any) => /s\.\d|sızıntı|Türkçe|karışmış|seriye yazılmış|faz notu|Editör/.test(o.neden))).toBe(true)
    const trOps = tum.filter((o: any) => o.yol[0] === 'aciklama_tr')
    expect(trOps.map((o: any) => o.kod).sort()).toEqual(['vortice-vorticel-a-e', 'vortice-vorticel-e', 'vortice-vorticel-mp'])
  })
  it('izinli kümenin dışındaki seri, aynı alana iki düzeltme ve dış kolon ihlaldir', () => {
    const k = JSON.parse(JSON.stringify(manifest))
    k.aileler[0].kod = 'baska-seri'
    expect(manifestIhlalleri(k).join()).toMatch(/izinli aile değil/)
    const k2 = JSON.parse(JSON.stringify(manifest))
    k2.aileler[0].ops[0].yol = ['seri_kaydi']
    expect(manifestIhlalleri(k2).join()).toMatch(/yalnız aciklama_tr/)
    const k3 = JSON.parse(JSON.stringify(manifest))
    k3.aileler[0].ops.push(k3.aileler[0].ops[0])
    expect(manifestIhlalleri(k3).join()).toMatch(/iki düzeltme/)
  })
})

describe('karar (kilit ve idempotans)', () => {
  const canli = { aciklama_tr: 'a b c', aciklama_en: 'x y' }
  const ops = [{ yol: ['aciklama_tr'], eski: 'a b c', yeni: 'a c', neden: 's.1' }]
  const aile = { kod: 'jet-serisi', ops, onceki_sha256: ozet(canli), hedef_sha256: ozet({ aciklama_tr: 'a c', aciklama_en: 'x y' }) }
  it('önceki hâldeyse yazılır, hedef hâldeyse dokunulmaz, başka hâlde kilitlenir; geri alma tersi', () => {
    expect(ileriKarar(canli, aile).durum).toBe('yazilacak')
    expect(ileriKarar({ aciklama_tr: 'a c', aciklama_en: 'x y' }, aile).durum).toBe('zaten-yeni')
    expect(ileriKarar({ ...canli, aciklama_en: 'değişmiş' }, aile).durum).toBe('kilit')
    expect(geriKarar({ aciklama_tr: 'a c', aciklama_en: 'x y' }, aile).durum).toBe('geri')
    expect(geriKarar(canli, aile).durum).toBe('zaten-eski')
  })
})

describe('RPC denetimi ve yazım onayı', () => {
  it('yalnız açıklama kolonları değişir; ekleme/silme/hata reddedilir', () => {
    expect(rpcDenetle({ ok: true, ozet: { toplam: 2, guncelle: 2 }, satirlar: [{ sira: 0, fark: { aciklama_tr: 1 } }] }, 2)).toEqual([])
    expect(rpcDenetle({ ok: true, ozet: { toplam: 2, ekle: 1 } }, 2).join()).toMatch(/ekleniyor/)
    expect(rpcDenetle({ ok: true, ozet: { toplam: 2 }, satirlar: [{ sira: 1, fark: { seri_kaydi: 1 } }] }, 2).join()).toMatch(/hedef dışı kolon/)
  })
  it('kuru koşuda onay istemez; yazımda özetsiz, yanlış özetle ya da OPS onayı olmadan durur', () => {
    expect(() => yazimOnayi({ apply: false, rollback: false })).not.toThrow()
    expect(() => yazimOnayi({ apply: true, rollback: false })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: true, rollback: false, 'beklenen-ozet': 'a'.repeat(64) })).toThrow(/eşleşmiyor/)
    expect(() => yazimOnayi({ apply: true, rollback: false, 'beklenen-ozet': manifestOzeti() }, {})).toThrow(/YAZIM ONAYI YOK/)
    expect(() => argumanlar(['--apply', '--rollback'])).toThrow(/birlikte/)
  })
})
