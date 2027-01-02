import { hatKaybi } from '@/components/ds/data/basinc'
import { aralik, JET_ONERI_SAYISI, otoparkCekirdegi, tunelAdaylari, type HesapVeri, type JetAralik, type JetHata, type JetModel, type JetOneri, type JetOneriAday, type JetSonuc, type Mevsim, type OtoparkCekirdek } from './hesap'
import { KAYNAK } from './kaynak'
import {
  DUVAR_PAYI, gorur, icinde, katAlani, paylaIcinde, parcada, parcalar, parcaSirasi, varsayilanSaftlar, yonVektoru,
  type Fan, type Kat, type Nokta, type Saftlar, type Yon,
} from './otopark-geometri'

/**
 * Otopark kat planı hesabı (TSR-332; şartname HS3-124…HS3-140, HS3-201). Saf modül: React, DOM, sözlük, ağ yok.
 * Debi, hız ve itki `hesap.ts` çekirdeğinden, aralık `aralik()`tan, kanal kaybı `components/ds/data/basinc.ts`ten OKUNUR; burada ikinci formül yoktur (HS3-249).
 */
export type Kip = 'gunluk' | 'yangin'
/** `pay`: pik saatte hareket eden araç, kapasitenin yüzdesi; `mevsim` salım satırını seçer (TSR-340). */
export interface Trafik { kapasite: number; pay: number; mevsim: Mevsim }
export interface KatPlani { kat: Kat; saft: Saftlar; trafik: Trafik }

/** Bir modelin otomatik diziminde en çok fan; aşan model önerilmez (HS3-130). */
export const EN_COK_FAN = 200
/** Ana egzoz debisi en çok bu kadar fana bölünür (HS3-135). */
export const EN_COK_ANA_FAN = 3

/** Her parçanın hava yönü: taze hava şaftından egzoz şaftına (HS3-125). */
export function yonler({ kat, saft }: Pick<KatPlani, 'kat' | 'saft'>): readonly Yon[] {
  const e = saft.egzoz, t = saft.taze, dx = e.x - t.x, dy = e.y - t.y
  if (kat.sekil !== 'l') return [Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 180) : dy >= 0 ? 90 : 270]
  const [yatay, dikey] = parcalar(kat)
  if (yatay === undefined || dikey === undefined) return [0]
  return parcada(yatay, e.x, e.y) ? [e.x >= kat.W / 2 ? 0 : 180, 90] : [180, e.y <= dikey.h / 2 ? 270 : 90]
}

/** Seçili kipin debisi, hızı ve itkisi, yuvarlanmadan (HS3-126, HS3-128). Kesit, egzoz şaftının bulunduğu parçadan alınır. */
export function debiHesabi(p: KatPlani, kip: Kip): OtoparkCekirdek {
  const i = parcaSirasi(p.kat, p.saft.egzoz), parca = parcalar(p.kat)[i], yon = yonler(p)[i] ?? 0
  const gen = parca === undefined ? p.kat.B : yon % 180 === 0 ? parca.h : parca.w
  return otoparkCekirdegi({ alan: katAlani(p.kat), yukseklik: p.kat.H, kesit: gen * p.kat.H, ...p.trafik, duman: kip === 'yangin' })
}

/** İtkinin istediği en az fan (HS3-134): montaj katsayısı ve ortam hızı payı düşülür; jet ortam hızından yavaşsa sonsuz. */
export function itkiAdedi(m: Pick<JetModel, 'itki' | 'jetHiz'>, h: Pick<OtoparkCekirdek, 'itki' | 'u'>): number {
  const azalma = 1 - h.u / m.jetHiz
  return azalma <= 0 ? Infinity : Math.max(1, Math.ceil(h.itki / (m.itki * KAYNAK.jfKurulumOtopark.deger * azalma) - 1e-9))
}

/** Her parçanın gözleri: tablo mesafesini aşmayan en az sıra (hava yönüne dik) ve sıradaki en az fan. */
function gozler(p: KatPlani, ar: JetAralik) {
  const yon = yonler(p)
  return parcalar(p.kat).map((q, i) => {
    const y = yon[i] ?? 0, yatay = y % 180 === 0
    return { q, yon: y, yatay, sira: Math.ceil((yatay ? q.h : q.w) / ar.yan - 1e-9), boy: Math.ceil((yatay ? q.w : q.h) / ar.seri - 1e-9) }
  })
}

/** Otomatik dizim (HS3-130): her parça tablo mesafesini aşmayan eşit gözlere bölünür; yangın itkisi yetmiyorsa ilk parçaya sıra eklenir. Uymuyorsa null. */
export function dizim(p: KatPlani, m: JetModel, veri: HesapVeri): Fan[] | null {
  const ar = aralik(m.itki, veri), en = itkiAdedi(m, debiHesabi(p, 'yangin'))
  if (ar === null || en > EN_COK_FAN) return null
  const goz = gozler(p, ar)
  const ilk = goz[0]
  if (ilk === undefined) return null
  const oteki = goz.slice(1).reduce((t, g) => t + g.sira * g.boy, 0)
  ilk.boy = Math.max(ilk.boy, Math.ceil((en - oteki) / ilk.sira))
  if (oteki + ilk.sira * ilk.boy > EN_COK_FAN) return null
  return goz.flatMap((g) => Array.from({ length: g.sira * g.boy }, (_, i): Fan => {
    const a = (Math.floor(i / g.boy) + 0.5) / g.sira, s = ((i % g.boy) + 0.5) / g.boy
    return { x: g.q.x + g.q.w * (g.yatay ? s : a), y: g.q.y + g.q.h * (g.yatay ? a : s), yon: g.yon }
  }))
}

export interface OtoparkAday { model: JetModel; n: number; fanlar: Fan[] }
/** Uygun modeller (HS3-131): az adet üstte, eşitse az toplam itki; seri başına bir model. Plan tek yöne üflediği için ters yönlü model yoktur. Boş liste geçerli sonuçtur (HS3-132). */
export function adaylar(p: KatPlani, veri: HesapVeri): OtoparkAday[] {
  const L = (veri.jet?.model ?? []).flatMap((model): OtoparkAday[] => {
    if (model.ters === true) return []
    const fanlar = dizim(p, model, veri)
    return fanlar === null ? [] : [{ model, n: fanlar.length, fanlar }]
  })
  L.sort((a, b) => a.n - b.n || a.n * a.model.itki - b.n * b.model.itki)
  const gor = new Set<string>()
  return L.filter((a) => !gor.has(a.model.seri) && gor.add(a.model.seri))
}

/**
 * Jet fan aracının önerisi, TEK UÇ (TSR-335). Otoparkta model, adet ve fan yerleri kat planının aynısıdır (`adaylar()`): iki sayfa aynı katta farklı sayı yazamaz.
 * Bu yüzden adet, seçili moddan bağımsız olarak yangın itkisini karşılar ve sıraların katıdır (HS3-130, HS3-134). Hava boy yönünde akar (şaftlar başlangıç yerinde).
 * Tünelde adet yalnız itkiden gelir (`tunelAdaylari()`).
 */
export function jetOner(s: JetSonuc | JetHata | null, veri: HesapVeri | null): JetOneri {
  if (s === null || s.hata !== undefined) return { yok: 'jf.oner-girdi', liste: [] }
  const modeller = veri?.jet?.model ?? []
  if (veri === null || modeller.length === 0) return { yok: 'jf.oner-veri', liste: [] }
  const liste = s.girdi.tip === 'tunel' ? tunelAdaylari(s, modeller) : otoparkOnerisi(s, veri)
  return { yok: liste.length === 0 ? 'jf.oner-yok' : null, liste }
}
function otoparkOnerisi({ girdi: g, kurulum }: JetSonuc, veri: HesapVeri): JetOneriAday[] {
  const kat: Kat = { sekil: 'dik', W: g.L, B: g.W, k1: g.W, k2: g.L, H: g.H, kolon: g.L, rampa: 'sa' }
  const p: KatPlani = { kat, saft: varsayilanSaftlar(kat), trafik: { kapasite: g.C, pay: g.pay, mevsim: g.mevsim } }, h = debiHesabi(p, 'yangin')
  return adaylar(p, veri).slice(0, JET_ONERI_SAYISI).map(({ model: m, n, fanlar }): JetOneriAday => {
    const ar = aralik(m.itki, veri)
    return {
      ...m, n, fanlar, aralik: ar, toplamItki: n * m.itki, nItki: itkiAdedi(m, h), nKap: ar === null ? 0 : gozler(p, ar).reduce((t, q) => t + q.sira * q.boy, 0),
      etkin: Math.round(m.itki * kurulum * (1 - h.u / m.jetHiz) * 10) / 10,
    }
  })
}

/** Fanın payı (HS3-129): tablo mesafesinin yarısı, her yönde. `a` x, `b` y yarı boyu. */
export function etkiKutusu(yon: Yon, ar: { yan: number; seri: number }): { a: number; b: number } {
  return yon % 180 === 0 ? { a: ar.seri / 2, b: ar.yan / 2 } : { a: ar.yan / 2, b: ar.seri / 2 }
}

export interface Kapsama {
  /** Hava ulaşan alanın payı, 0-1 */
  oran: number
  /** Havasız alan, m² */
  bosAlan: number
  /** Boyanacak yol, metre */
  yol: string
  /** Havasız hücrelerin merkezleri ve hücre boyu */
  bos: Nokta[]
  hucre: number
}
/** Kapsama (HS3-133): hücre 0,5 m, kat 4.000 m²'yi aşınca 1 m. Hücre bir fanın payında ve o fan hücreyi görüyorsa hava ulaşır. */
export function kapsama(k: Kat, fanlar: readonly Fan[], ar: { yan: number; seri: number } | null): Kapsama {
  const hucre = katAlani(k) > 4000 ? 1 : 0.5, bos: Nokta[] = []
  const F = ar === null ? [] : fanlar.map((f) => ({ f, e: etkiKutusu(f.yon, ar) }))
  let toplam = 0, yol = ''
  for (let y = 0; y < k.B - 1e-6; y += hucre) {
    const cy = y + hucre / 2
    let bas: number | null = null
    for (let x = 0; x <= k.W + 1e-6; x += hucre) {
      const cx = x + hucre / 2
      let bosMu = false
      if (x < k.W - 1e-6 && icinde(k, cx, cy)) {
        toplam++
        bosMu = !F.some(({ f, e }) => Math.abs(cx - f.x) <= e.a && Math.abs(cy - f.y) <= e.b && gorur(k, f.x, f.y, cx, cy))
        if (bosMu) bos.push({ x: cx, y: cy })
      }
      if (bosMu && bas === null) bas = x
      if (!bosMu && bas !== null) { yol += `M${bas} ${y}H${x}V${y + hucre}H${bas}Z`; bas = null }
    }
  }
  return { oran: toplam > 0 ? 1 - bos.length / toplam : 0, bosAlan: bos.length * hucre * hucre, yol, bos, hucre }
}
/** Ekrandaki yüzde (HS3-174): 100 yalnız boş hücre yokken; yuvarlama 100 yaparsa 99. */
export const kapsamaYuzdesi = (k: Kapsama): number => (k.bos.length === 0 && k.oran > 0 ? 100 : Math.min(99, Math.floor(k.oran * 100)))

/** Yeni fanın yeri (HS3-136): en büyük havasız bölgenin ortası; havasız yer yoksa seçili fanın yanı, o da yoksa ilk parçanın ortası. */
export function yeniFan(p: KatPlani, kap: Kapsama, secili: Fan | null): Fan {
  const k = p.kat, yon = yonler(p)
  const kur = (n: Nokta): Fan => ({ x: n.x, y: n.y, yon: yon[parcaSirasi(k, n)] ?? 0 })
  const bolge = enBuyukBolge(kap).filter((c) => paylaIcinde(k, c.x, c.y, DUVAR_PAYI))
  const ilk = bolge[0]
  if (ilk !== undefined) {
    const ox = bolge.reduce((t, c) => t + c.x, 0) / bolge.length, oy = bolge.reduce((t, c) => t + c.y, 0) / bolge.length
    return kur(bolge.reduce((a, c) => (Math.hypot(c.x - ox, c.y - oy) < Math.hypot(a.x - ox, a.y - oy) ? c : a), ilk))
  }
  if (secili !== null) {
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) if (paylaIcinde(k, secili.x + dx, secili.y + dy, DUVAR_PAYI)) return kur({ x: secili.x + dx, y: secili.y + dy })
  }
  const q = parcalar(k)[0] ?? { x: 0, y: 0, w: k.W, h: k.B }
  return kur({ x: q.x + q.w / 2, y: q.y + q.h / 2 })
}

function enBuyukBolge(kap: Kapsama): Nokta[] {
  const ad = (x: number, y: number): string => `${Math.round(x / kap.hucre - 0.5)},${Math.round(y / kap.hucre - 0.5)}`
  const kalan = new Map(kap.bos.map((c) => [ad(c.x, c.y), c] as const))
  let enIyi: Nokta[] = []
  for (const bas of kap.bos) {
    if (!kalan.delete(ad(bas.x, bas.y))) continue
    const bolge = [bas]
    for (let i = 0; i < bolge.length; i++) {
      const c = bolge[i]
      if (c === undefined) break
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const a = ad(c.x + dx * kap.hucre, c.y + dy * kap.hucre), komsu = kalan.get(a)
        if (komsu !== undefined) { kalan.delete(a); bolge.push(komsu) }
      }
    }
    if (bolge.length > enIyi.length) enIyi = bolge
  }
  return enIyi
}

/* ——— Egzoz kanalı (HS3-200, HS3-201): formül `basinc.ts`te ——— */
export interface EgzozKanali { en: number; boy: number; hat: number; dirsek: number }
export interface KanalSonucu { hiz: number; duz: number; yerel: number; toplam: number }
/** Kanal ölçüsü metredir. Çıkış kaybı bir dinamik basınçtır. Satırlar toplamla aynı paydadır (hattın payı içlerinde), toplamları `toplam`ı verir. */
export function egzozHatti(debi: number, c: EgzozKanali): KanalSonucu {
  const H = hatKaybi([{ tur: 'kanal', debi, a: c.en * 1000, b: c.boy * 1000, boy: c.hat, dirsek: c.dirsek, digerZeta: KAYNAK.jfCikisKayip.deger }])
  const s = H.satir[0]
  if (s === undefined || !('kanal' in s) || !(H.ara > 0)) return { hiz: 0, duz: 0, yerel: 0, toplam: 0 }
  const pay = H.toplam / H.ara
  return { hiz: s.hiz, duz: s.kanal * pay, yerel: s.parca * pay, toplam: H.toplam }
}

/* ——— Ana egzoz fanı (HS3-135, HS3-194, HS3-243) ——— */
export interface AnaFanModeli {
  sku: string
  /** En çok debi, m³/saat */
  debi: number
  /** En çok statik basınç, Pa; ürün verisinde yoksa null (model önerilemez) */
  basinc: number | null
  /** İki devirli (Dahlander) */
  ikiDevir: boolean
  /** Kısa gövde */
  kisa: boolean
  /** Düşük devir debisi; ürün verisinde yoksa null */
  dusukDebi: number | null
}
/** İki devirli modelden söz etme gerekçesi; düşük devir debisi katalogda yoksa null (ekranda hiç söz edilmez). */
export type AnaFanNedeni = 'tek-yetmez' | 'iki-devir'
export interface AnaFanSecimi<M extends AnaFanModeli = AnaFanModeli> { model: M; n: number; neden: AnaFanNedeni | null }

/** Yangın debisi + pay (HS3-175): iki kipte AYNI sayı. */
export const secimDebisi = (yangin: number): number => yangin * KAYNAK.jfAnaFanPay.deger

export function anaFan<M extends AnaFanModeli>({ yangin, gunluk, hatBasinci, modeller }: { yangin: number; gunluk: number; hatBasinci: number; modeller: readonly M[] }): AnaFanSecimi<M> | null {
  const Q = secimDebisi(yangin)
  for (let n = 1; n <= EN_COK_ANA_FAN; n++) {
    const yeten = modeller.filter((m) => m.debi >= Q / n - 1e-6 && m.basinc !== null && m.basinc >= hatBasinci)
    const dusukYeter = (m: M): boolean => m.dusukDebi !== null && m.dusukDebi >= gunluk / n - 1e-6
    const aday = yeten.filter((m) => !m.ikiDevir || dusukYeter(m))
    aday.sort((a, b) => a.debi - b.debi || Number(b.ikiDevir) - Number(a.ikiDevir) || Number(a.kisa) - Number(b.kisa) || a.sku.localeCompare(b.sku, 'en', { numeric: true }))
    const model = aday[0]
    if (model === undefined) continue
    const kardes = yeten.filter((m) => m.ikiDevir && m.debi === model.debi)
    const neden = model.ikiDevir ? 'iki-devir' : kardes.some((m) => m.dusukDebi !== null) ? 'tek-yetmez' : null
    return { model, n, neden }
  }
  return null
}

/* ——— Uyarılar ——— */
/** İki şaft arası (m), uzun kenarın `otYakinOran` payından kısaysa; değilse null (HS3-138; eşik örnektir). */
export function yakinSaft({ kat, saft }: Pick<KatPlani, 'kat' | 'saft'>): number | null {
  const d = Math.hypot(saft.taze.x - saft.egzoz.x, saft.taze.y - saft.egzoz.y)
  return d < Math.max(kat.W, kat.B) * KAYNAK.otYakinOran.deger ? d : null
}
/** Araç kapasitesi taban alanına sığmıyor (HS3-122; `jfParkYeri` kaynaksız). */
export const kapasiteSigmaz = (k: Kat, kapasite: number): boolean => kapasite > 0 && katAlani(k) / kapasite < KAYNAK.jfParkYeri.deger
/** Yönetmelik cümlesi (HS3-179, HS3-180, HS3-242): kıyas TOPLAM otopark alanıyladır, "aşan" (>) sınırdır. */
export const yonetmelikEsigiAsildi = (toplamAlan: number): boolean => toplamAlan > KAYNAK.otYonetmelikEsik.deger

/* ——— Hava yolu (HS3-137): ön inceleme, CFD DEĞİL ——— */
/** Taze havadan egzoza sezgisel yol; fanların ittiği yöne kayar. `aci` başlangıç açısı (radyan). */
export function havaYolu({ kat: k, saft }: Pick<KatPlani, 'kat' | 'saft'>, fanlar: readonly Fan[], ar: { yan: number; seri: number } | null, aci: number): Nokta[] {
  const e = saft.egzoz, t = saft.taze, donemec: Nokta = { x: k.k2 - 1.5, y: k.B - k.k1 + 1.5 }
  const hedef = (x: number, y: number): Nokta => (gorur(k, x, y, e.x, e.y) ? e : donemec)
  const h0 = hedef(t.x, t.y), a0 = Math.atan2(h0.y - t.y, h0.x - t.x) + aci
  let x = t.x, y = t.y, vx = Math.cos(a0), vy = Math.sin(a0)
  const p: Nokta[] = [{ x, y }]
  for (let i = 0; i < 260; i++) {
    if (Math.hypot(e.x - x, e.y - y) < 1.6) break
    const h = hedef(x, y), dx = h.x - x, dy = h.y - y, r = Math.hypot(dx, dy) || 1, c = 0.012 + 1.1 / r, uzak = Math.hypot(x - t.x, y - t.y) || 1
    let ax = (dx / r) * c, ay = (dy / r) * c
    if (uzak > 0.5 && uzak < 40) { ax += (((x - t.x) / uzak) * 1.2) / uzak; ay += (((y - t.y) / uzak) * 1.2) / uzak }
    if (ar !== null) {
      for (const f of fanlar) {
        const [ux, uy] = yonVektoru(f.yon), bx = x - f.x, by = y - f.y, boy = bx * ux + by * uy, yan = -bx * uy + by * ux
        if (Math.abs(boy) < ar.seri / 2 && Math.abs(yan) < ar.yan / 2) { ax += ux * 0.12; ay += uy * 0.12 }
      }
    }
    vx = vx * 0.86 + ax
    vy = vy * 0.86 + ay
    const v = Math.hypot(vx, vy) || 1, nx = x + vx / v, ny = y + vy / v
    if (paylaIcinde(k, nx, ny, 0.6)) { x = nx; y = ny }
    else if (paylaIcinde(k, nx, y, 0.6) && Math.abs(vx) > 0.02) { x = nx; vy = 0 }
    else if (paylaIcinde(k, x, ny, 0.6) && Math.abs(vy) > 0.02) { y = ny; vx = 0 }
    else {
      vx = dx / r
      vy = dy / r
      if (!icinde(k, x + vx, y + vy)) break
      x += vx
      y += vy
    }
    p.push({ x, y })
  }
  if (Math.hypot(e.x - x, e.y - y) < 4) p.push({ x: e.x, y: e.y })
  return p
}
