// Çağıran sınıfı: (c) KİMLİKSİZ ziyaretçi tarayıcısı — kimlik kapısı YOKTUR ve olamaz (siteden "Teklif iste" ve "Beni arayın" formu).
// Kimliğin yerini kapılar alır: honeypot, KVKK onayı, uçta alan doğrulaması, HMAC anahtarlı hız limiti, 10 dakikalık mükerrer damgası.
//
// STS-46 PR-B (plan docs/plans/teklif-misafir-uc-genisletme-sts46-2026-12-22.md v4 §3). Siteden gelen talep TEKLİF DEĞİLDİR:
// `public.satis_talep` kaydıdır. Eski `quote-request-guest` ve `venthub_quotes` yazım yolu DEĞİŞMEZ (INV-MISAFIR-YAZIM-1).
//
// ⛔ BEDELİ, ADIYLA: `service_role` RLS'i ATLAR (tabloda anon/authenticated için RESTRICTIVE false vardır ve burada işe yaramaz).
// Bu dosyanın gövdesi TEK koruma katmanıdır; her kapı sts46-satis-talep-uc bekçisiyle (INV-SATIS-TALEP-2) çivilidir.
//
// ⚠ FAIL-CLOSED ve CANLIDA KAPALI DOĞAR: DEFAULT_TENANT_ID, SATIS_TALEP_HMAC_SIRRI tanımlı olana kadar uç iş yapmaz (500/503).
// Canlıda DEFAULT_TENANT_ID tanımlı DEĞİL (plan); bu bilinçlidir ve sırlar Recep kapısıdır (deploy ve sır girişi bu PR'ın dışında).
//
// ⚠ KISMEN ÖLÇÜLDÜ (24 Aralık 2026; kapsam ve boşluklar `_shared/istemci_ip.ts` başlığında, site sunucusu yolu ölçülmedi): istemci IP'si `cf-connecting-ip` → `x-forwarded-for` SON öğe sırasıyla alınır
// (`x-real-ip` kullanılmaz). İstemci Edge'e doğrudan mi gidiyor, site sunucusu (Coolify) üzerinden mi? Sunucu üzerinden giderse Edge
// her ziyaretçiyi TEK IP görür ve IP kovası (saatte 10) bütün siteyi kapatır. Ayrıntı: anahtar.ts başlığı, plan §3 (ALT-333 tarifi).
//
// DAĞITIM SIRASI (STS-81): ticari ileti izni kanıtı `satis_talep.pazarlama_izni*` kolonlarına yazılır (migration
// 20261224150000_sts81_satis_talep_pazarlama_izni). Uç migration'dan ÖNCE dağıtılırsa izin VERMEYEN talepler eskisi gibi çalışır
// (INSERT nesnesine bu kolonlar hiç girmez); yalnız izin=true talepler kolon bulunana dek INSERT hatasıyla 500 `talep_yazilamadi`
// verir. Güvenli sıra: migration, sonra uç.
//
// KİŞİSEL VERİ LOGLANMAZ: ad, e-posta, telefon ve serbest metin hiçbir log/Sentry satırına girmez; hata günlüğü yalnız kod taşır.
//
// BİLİNEN SINIRLAR (kapsam dışı, ayrı işlere bağlı; gizlenmiyor):
//  - Saatlik bildirim tavanı (30) BÜTÜN kiracıyla paylaşılır: tek saldırgan tavanı doldurup gerçek talebin e-postasını bastırabilir
//    (talep yine kayıtlıdır, bildirim_durumu='hata'). Gönderim kapısı: STS-47/STS-49 (bildirim tekrar deneme).
//  - Başkası adına kova tüketme: saldırgan bir kişinin e-posta/telefonunu girerek onun kovasını (saatte 5) doldurabilir. Tasarım
//    bedeli: kimliksiz ucta sayaç anahtarı girdiden türer.
//  - `_shared/rate_limit.ts` yanıt gövdesi boş/bozuksa artık `rate_limit_rpc_empty` fırlatır (STS-60); bu uçta catch 503 döner (fail-closed).
//  - Aydınlatma sürümü istemciden gelir ve yalnız biçim doğrulanır; tek sabit + site↔Edge bağ testi STS-48'dedir.
//  - Saklama süresi dolan kayıtların imhası (pg_cron) bu PR'da yok; STS-48.
//  - Bildirim yazım sonrası, istek içinde ve eşzamanlı beklenir (Resend 8 sn zaman aşımı); kuyruk/yeniden deneme STS-49.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

import { getCorsHeaders } from '../_shared/cors.ts'
import { govdeyiSinirliOku } from '../_shared/govde_siniri.ts'
import { kacir } from '../_shared/kodlama.ts'
import { checkRateLimit, rateLimitHeaders } from '../_shared/rate_limit.ts'
import { sentryCaptureMessage } from '../_shared/sentry.ts'
import { getTenantBranding } from '../_shared/tenant_config.ts'
import { govdeImzasi, istemciIp, istemciIp56, sayacAnahtari } from './anahtar.ts'
import { sinirliSentry } from './sentry_sinirli.ts'
import { icBildirimOlustur } from './bildirim.ts'
import type { BildirimKalemi } from './bildirim.ts'
import {
  ayEkle,
  EPOSTA_DESENI,
  katalogAdiKirp,
  referansOlustur,
  saklamaAyi,
  talepDogrula,
  telefonOzu,
  urunleriSigdir,
} from './dogrulama.ts'
import type { KayitUrunu, TalepVerisi } from './dogrulama.ts'

/** Gövde üst sınırı (bayt): 50 kalemli en büyük geçerli gövdenin çok üstü, megabaytlık saldırı gövdesinin çok altı. */
const GOVDE_SINIRI = 160 * 1024
const IDEM_PENCERE_SN = 600
const SAAT_SN = 3600
/** Teklif talebi: IP başına saatte 10, e-posta başına 5, telefon başına 5. */
const TEKLIF_IP_LIMIT = 10
const TEKLIF_EPOSTA_LIMIT = 5
const TEKLIF_TEL_LIMIT = 5
/** Geri arama AYRI kovalardadır (ayrı önek): IP başına saatte 5, telefon başına 3. */
const GERI_IP_LIMIT = 5
const GERI_TEL_LIMIT = 3
/** Kiracı başına saatlik iç bildirim tavanı (Resend günlük kotası korunur; quote-notification-webhook ile aynı değer). */
const BILDIRIM_KIRACI_SAATLIK = 30
/** IPv6 KABA kova (/56 = 256 ayrı /64): saatte 30; /64 sınırı (10 / 5) ayrıca sürer. IPv4'te kaba kova yoktur. */
const IP56_LIMIT = 30
/**
 * Kiracı geneli INSERT tavanı (saatte), TUR başına AYRI anahtar: IP/e-posta/telefon sayaçlarını döndürerek (IPv6, tek kullanımlık
 * adres) aşılamayan alt sınır. Sayaç INSERT'ten HEMEN ÖNCE artar: doğrulama, KVKK, honeypot, mükerrer damgası, SKU ve boyut
 * kontrollerinden geçemeyen istek kiracı bütçesini tüketmez.
 */
const KIRACI_YAZIM_TEKLIF_SAATLIK = 200
const KIRACI_YAZIM_GERI_SAATLIK = 200
/** HMAC sırrı kırpıldıktan sonra en az bu uzunlukta olmalı (32 karakter). */
const HMAC_SIRRI_EN_AZ = 32

const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Tek adres: virgül, noktalı virgül ve açılı ayraç yok (alıcı listesi enjeksiyonu olmasın). */
const ALICI_DESENI = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/
/** PostgREST/Postgres: tablo ya da şema önbelleğinde nesne yok. */
const TABLO_YOK_KODLARI = ['42P01', 'PGRST205']

function json(body: unknown, status: number, ek: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...ek },
  })
}

function rastgeleReferans(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(-8).toUpperCase()
}

type HataSatiri = { code?: string } | null

/**
 * Sentry TEK çıkış kapısı (modül düzeyi = isolate başına durum): anahtar başına 5 dakikada bir, en çok 2 sn bekler, hata yutulur.
 * Bu dosyada `sentryCaptureMessage` doğrudan ÇAĞRILMAZ; bekçi (INV-SATIS-TALEP-2) bunu çiviler.
 */
const sentryBildir = sinirliSentry(sentryCaptureMessage)

Deno.serve(async (req: Request) => {
  const cors = getCorsHeaders(req)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, cors)

  // ── ORTAM (fail-closed): tenant ENV'den; kod içi sabit YOK ─────────────────────────────────────────────
  // Faz 2 (white-label) park'ta; ama service_role RLS'i atladığı için tenant'ı koda gömmek (ya da DB varsayılanına bırakmak)
  // sessizce yanlış kiracıya yazar (kural 12). ENV yoksa İŞLEM YAPILMAZ.
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
  const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  const tenantId = (Deno.env.get('DEFAULT_TENANT_ID') || '').trim()
  if (!SUPABASE_URL || !SERVICE_ROLE || !UUID_DESENI.test(tenantId)) {
    // Yalnız KOD gönderilir (hangi ortam değişkeninin eksik olduğu bile değil; değer asla): arıza görünür olsun, sessiz kapalı kalmasın.
    console.error('satis-talep-guest: CONFIG_MISSING')
    await sentryBildir('CONFIG_MISSING', 'satis-talep-guest: CONFIG_MISSING')
    return json({ error: 'CONFIG_MISSING' }, 500, cors)
  }

  const okunan = await govdeyiSinirliOku(req, GOVDE_SINIRI)
  if (!okunan.ok) {
    return okunan.sebep === 'cok_buyuk' ? json({ error: 'govde_cok_buyuk' }, 413, cors) : json({ error: 'invalid_json' }, 400, cors)
  }
  let govde: Record<string, unknown>
  try {
    const ayristirilan: unknown = JSON.parse(okunan.metin)
    if (typeof ayristirilan !== 'object' || ayristirilan === null || Array.isArray(ayristirilan)) {
      return json({ error: 'invalid_json' }, 400, cors)
    }
    govde = ayristirilan as Record<string, unknown>
  } catch {
    return json({ error: 'invalid_json' }, 400, cors)
  }

  // ── HONEYPOT ────────────────────────────────────────────────────────────────────────────────────────────
  // Doluysa BAŞARI döner ama HİÇBİR ŞEY YAZILMAZ ve sayaç artmaz. Sahte `referans` döner: honeypot'a düşen GERÇEK kullanıcı
  // (tarayıcı otomatik doldurması) hata ekranı görmesin; kimlik rastgeledir, hiçbir kayda karşılık gelmez.
  if (typeof govde.website === 'string' && govde.website.trim().length > 0) {
    return json({ ok: true, referans: rastgeleReferans() }, 200, cors)
  }

  // ── KVKK AYDINLATMA — İŞARETSİZ İSTEK GEÇMEZ (kvkkOnay === true; "true" dizgesi ya da 1 geçmez) ────────
  if (govde.kvkkOnay !== true) return json({ error: 'kvkk_onay_gerekli' }, 400, cors)

  // ── ALAN DOĞRULAMASI: istemciye güvenilmez; sınırlar tablo CHECK'leriyle aynı ────────────────────────────
  const dogrulama = talepDogrula(govde)
  if (!dogrulama.ok) return json({ error: dogrulama.hata }, 400, cors)
  const veri: TalepVerisi = dogrulama.veri

  // ── HMAC SIRRI (fail-closed): yoksa anahtarsız/düz özetli sayaca DÜŞÜLMEZ ────────────────────────────────
  // Sır kırpıldıktan sonra en az 32 karakter olmalı: kısa/boş sır HMAC'i tahmin edilebilir kılar (sözlük saldırısı), kapı gerçek olmaz.
  const hmacSirri = (Deno.env.get('SATIS_TALEP_HMAC_SIRRI') || '').trim()
  if (hmacSirri.length < HMAC_SIRRI_EN_AZ) {
    console.error('satis-talep-guest: hmac_sirri_eksik')
    await sentryBildir('hmac_sirri_eksik', 'satis-talep-guest: hmac_sirri_eksik')
    return json({ error: 'hmac_sirri_eksik' }, 503, cors)
  }

  const geriArama = veri.tur === 'geri-arama'
  const tel = veri.telefon === null ? null : telefonOzu(veri.telefon)
  const eposta = veri.eposta === null ? null : veri.eposta.toLowerCase()

  // ── HIZ LİMİTİ (PAYLAŞILAN sayaç; bellek içi sayaç izolatlar arasında paylaşılmaz = koruma değil) ───────
  // Sayaç düştüyse SUSMAK yasak: korumasız yazmaktansa reddetmek doğrudur (503).
  try {
    const ipKovasi = geriArama ? 'satis-talep-geri-ip' : 'satis-talep-ip'
    const { result: ipSonuc, limit } = await checkRateLimit(
      await sayacAnahtari(hmacSirri, ipKovasi, istemciIp(req.headers)),
      SUPABASE_URL,
      SERVICE_ROLE,
      { limit: geriArama ? GERI_IP_LIMIT : TEKLIF_IP_LIMIT, windowSec: SAAT_SN },
    )
    if (!ipSonuc.allowed) {
      return json({ error: 'cok_fazla_istek' }, 429, { ...cors, ...rateLimitHeaders(limit, ipSonuc.remaining, ipSonuc.resetAt) })
    }
    // IPv6 KABA kova (/56): /64 başına sayaç, bir bloğun içindeki 256 /64'ü gezerek aşılmasın. IPv4'te yoktur (null).
    // SIRA ÖNEMLİ: kaynak ağ tükenmişse üçüncü kişinin e-posta/telefon sayacına DOKUNULMAZ (kurban kotası tüketilmesin).
    const ip56 = istemciIp56(req.headers)
    if (ip56 !== null) {
      const { result } = await checkRateLimit(
        await sayacAnahtari(hmacSirri, geriArama ? 'satis-talep-geri-ip56' : 'satis-talep-ip56', ip56),
        SUPABASE_URL,
        SERVICE_ROLE,
        { limit: IP56_LIMIT, windowSec: SAAT_SN },
      )
      if (!result.allowed) return json({ error: 'cok_fazla_istek' }, 429, cors)
    }
    if (eposta !== null && !geriArama) {
      const { result } = await checkRateLimit(await sayacAnahtari(hmacSirri, 'satis-talep-eposta', eposta), SUPABASE_URL, SERVICE_ROLE, {
        limit: TEKLIF_EPOSTA_LIMIT,
        windowSec: SAAT_SN,
      })
      if (!result.allowed) return json({ error: 'cok_fazla_istek' }, 429, cors)
    }
    if (tel !== null) {
      const { result } = await checkRateLimit(
        await sayacAnahtari(hmacSirri, geriArama ? 'satis-talep-geri-tel' : 'satis-talep-tel', tel),
        SUPABASE_URL,
        SERVICE_ROLE,
        { limit: geriArama ? GERI_TEL_LIMIT : TEKLIF_TEL_LIMIT, windowSec: SAAT_SN },
      )
      if (!result.allowed) return json({ error: 'cok_fazla_istek' }, 429, cors)
    }
  } catch {
    console.error('satis-talep-guest: hiz limiti olculemedi')
    return json({ error: 'rate_limit_unavailable' }, 503, cors)
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } })

  // ── AYAR: saklama süresi ve bildirim alıcısı (kiracı ayarı; sabit YAZILMAZ) ─────────────────────────────
  const { data: ayar, error: ayarHatasi } = await supabase
    .from('firma_ayar')
    .select('deger')
    .eq('tenant_id', tenantId)
    .eq('alan', 'teklif')
    .maybeSingle()
  if (ayarHatasi) {
    console.error('satis-talep-guest: ayar okunamadi', (ayarHatasi as HataSatiri)?.code ?? 'bilinmiyor')
    return json({ error: 'ayar_okunamadi' }, 503, cors)
  }
  const ayarDegeri = (ayar as { deger?: Record<string, unknown> | null } | null)?.deger ?? null
  const saklamaAy = saklamaAyi(ayarDegeri?.talep_saklama_ay)
  // Süre yoksa ya da geçersizse KAYIT YAZILMAZ: sabit bir süre uydurmak, KVKK saklama kararını koda gömmek olurdu (fail-closed).
  if (saklamaAy === null) {
    console.error('satis-talep-guest: saklama_ayari_eksik')
    await sentryBildir('saklama_ayari_eksik', 'satis-talep-guest: saklama_ayari_eksik')
    return json({ error: 'saklama_ayari_eksik' }, 503, cors)
  }
  const bildirimEposta = typeof ayarDegeri?.bildirim_eposta === 'string' ? ayarDegeri.bildirim_eposta.trim() : ''

  // ── IDEMPOTENCY — DAMGA ÖNCE KONUR, YAZIM DÜŞERSE GERİ ALINIR ─────────────────────────────────────────────
  // Damga yazımdan SONRA konsaydı eşzamanlı ikinci istek kontrol edecek damga bulamaz ve ikisi de yazardı (`bump_rate_limit` atomik
  // okur+artırır). Bu yüzden önce konur; yazım düşerse satır SİLİNİR ki kullanıcı 10 dakika 409 ile kilitlenmesin.
  const imzaAnahtari = await sayacAnahtari(
    hmacSirri,
    'satis-talep-idem',
    govdeImzasi(tenantId, {
      ...veri,
      telefonOzu: tel,
      eposta,
    }),
  )
  let damgaVar = false
  const damgayiGeriAl = async (): Promise<void> => {
    if (!damgaVar) return
    damgaVar = false
    const { error } = await supabase.from('rate_limits').delete().eq('key', imzaAnahtari)
    if (error) console.error('satis-talep-guest: idempotency damgasi geri alinamadi', (error as HataSatiri)?.code ?? 'bilinmiyor')
  }

  try {
    const { result } = await checkRateLimit(imzaAnahtari, SUPABASE_URL, SERVICE_ROLE, { limit: 1, windowSec: IDEM_PENCERE_SN })
    damgaVar = true
    if (!result.allowed) {
      // Damga BAŞKA bir isteğe aittir (ilk istek yazdı ya da yazıyor): geri ALINMAZ.
      damgaVar = false
      return json({ error: 'ayni_talep_yeni_gonderildi' }, 409, cors)
    }
  } catch {
    // BİLİNEN SINIR: damga RPC içinde yazılıp yanıt bozuk/boş gelirse (`rate_limit_rpc_empty`) damga GERİ ALINMAZ (`damgaVar` yalnız
    // yanıtı okunan çağrıda true olur), çünkü eşzamanlı ilk isteğe ait olabilir; kullanıcı IDEM_PENCERE_SN boyunca aynı talepte 409 görebilir.
    console.error('satis-talep-guest: idempotency olculemedi')
    return json({ error: 'rate_limit_unavailable' }, 503, cors)
  }

  try {
    // ── SKU ÇÖZÜMÜ (sunucuda): ad katalogdan gelir, istemciden DEĞİL; çözülemeyen satır DÜŞMEZ ───────────────
    let urunler: KayitUrunu[] = []
    if (veri.urunler.length > 0) {
      const skular = [...new Set(veri.urunler.map((u) => u.sku))]
      const { data: katalog, error: katalogHatasi } = await supabase
        .from('katalog_model')
        .select('sku, ad_tr, durum')
        .eq('tenant_id', tenantId)
        .in('sku', skular)
      if (katalogHatasi) {
        // "Bakamadım" ile "yok" ayrı: ölçemeyince reddediyoruz, tüm kalemleri çözülmemiş sayıp yazmıyoruz.
        console.error('satis-talep-guest: katalog okunamadi', (katalogHatasi as HataSatiri)?.code ?? 'bilinmiyor')
        await damgayiGeriAl()
        return json({ error: 'katalog_okunamadi' }, 503, cors)
      }
      const harita = new Map<string, { ad_tr: string | null; durum: string | null }>()
      for (const k of (katalog ?? []) as Array<{ sku: string; ad_tr: string | null; durum: string | null }>) {
        harita.set(String(k.sku).toUpperCase(), k)
      }
      for (const u of veri.urunler) {
        const bulunan = harita.get(u.sku)
        const cozuldu = !!bulunan && bulunan.durum === 'yayinda' && typeof bulunan.ad_tr === 'string' && bulunan.ad_tr.trim() !== ''
        urunler.push({
          sku: u.sku,
          adet: u.adet,
          not: u.not,
          ad: cozuldu ? katalogAdiKirp(String(bulunan?.ad_tr ?? '').trim()) : null,
          cozuldu,
          ...(u.secimBaglami ? { secimBaglami: u.secimBaglami } : {}),
        })
      }
      // Tablo `urunler` sınırı (jsonb metni 65536 bayt): katalog adı eklendikten SONRA ölçülür; sığmıyorsa tanısal bağlam atılır,
      // yine sığmıyorsa talep reddedilir (kişi listeyi bölüp yeniden gönderebilir).
      const sigan = urunleriSigdir(urunler)
      if (sigan === null) {
        await damgayiGeriAl()
        return json({ error: 'urunler_cok_buyuk' }, 400, cors)
      }
      urunler = sigan
    }

    // ── KİRACI YAZIM TAVANI (tur başına ayrı anahtar), INSERT'ten HEMEN ÖNCE ─────────────────────────────────
    // Kişi başına sayaçlar (IP, e-posta, telefon) döndürülerek aşılsa bile tablo şişmez. Buraya yalnız doğrulama, KVKK, honeypot,
    // mükerrer damgası, SKU çözümü ve boyut kontrollerinden GEÇMİŞ istek gelir; bozuk istek kiracı bütçesini tüketmez.
    // GERİ VERME YOK (bilinçli): `rate_limits` satırını silmek bütün kiracının saatlik sayacını SIFIRLAR (başka isteklerin sayımını
    // da uçurur), saldırgan için tavan sıfırlama düğmesi olurdu; tek sayaç düşüren RPC yok ve migration bu PR'ın dışında. Bedel:
    // yalnız INSERT'in DB hatasıyla düştüğü (nadir) isteklerin sayacı harcanmış kalır; damga (tek istek anahtarı) geri alınır.
    try {
      const kiraciOnek = geriArama ? 'satis-talep-kiraci-yazim-geri' : 'satis-talep-kiraci-yazim-teklif'
      const { result: kiraci } = await checkRateLimit(`${kiraciOnek}:${tenantId}`, SUPABASE_URL, SERVICE_ROLE, {
        limit: geriArama ? KIRACI_YAZIM_GERI_SAATLIK : KIRACI_YAZIM_TEKLIF_SAATLIK,
        windowSec: SAAT_SN,
      })
      if (!kiraci.allowed) {
        await damgayiGeriAl()
        return json({ error: 'cok_fazla_istek' }, 429, cors)
      }
    } catch {
      console.error('satis-talep-guest: kiraci tavani olculemedi')
      await damgayiGeriAl()
      return json({ error: 'rate_limit_unavailable' }, 503, cors)
    }

    // ── YAZIM: TEK INSERT (service_role) ──────────────────────────────────────────────────────────────────
    const simdi = new Date()
    const { data: kayit, error: yazimHatasi } = await supabase
      .from('satis_talep')
      .insert({
        tenant_id: tenantId,
        tur: veri.tur,
        kaynak: 'site',
        yol: veri.yol,
        ad: veri.ad,
        eposta: veri.eposta,
        telefon: veri.telefon,
        firma: veri.firma,
        rol: veri.rol,
        donus_kanallari: veri.donusKanallari,
        il: veri.il,
        sektorler: veri.sektorler,
        proje_durumu: veri.projeDurumu,
        zaman: veri.zaman,
        proje_adi: veri.projeAdi,
        ek_not: veri.ekNot,
        muadil: veri.muadil,
        montaj: veri.montaj,
        siklik: veri.siklik,
        ihtiyac: veri.ihtiyac,
        teknik: veri.teknik,
        urunler,
        kvkk_aydinlatma_surumu: veri.kvkkSurum,
        // Onay zamanı İSTEMCİDEN okunmaz; uçta atanır ve saklama bitişi AYNI andan türetilir (tablo saklama_ck).
        kvkk_onay_zamani: simdi.toISOString(),
        saklama_bitis: ayEkle(simdi, saklamaAy).toISOString(),
        // Ticari ileti izni kanıtı: YALNIZ izin true iken dört kolon birlikte yazılır; izin yoksa HİÇBİRİ nesneye girmez
        // (kolon varsayılanları geçerli kalır). Zaman istemciden okunmaz: KVKK onay zamanıyla AYNI sunucu anı.
        ...(veri.pazarlamaIzni
          ? {
              pazarlama_izni: true,
              pazarlama_izni_at: simdi.toISOString(),
              pazarlama_izni_metin_surumu: veri.pazarlamaIzniMetinSurumu,
              pazarlama_izni_dil: veri.pazarlamaIzniDil,
            }
          : {}),
      })
      .select('id')
      .single()

    if (yazimHatasi || !kayit) {
      const kod = (yazimHatasi as HataSatiri)?.code ?? 'bilinmiyor'
      console.error('satis-talep-guest: talep yazilamadi', kod)
      await damgayiGeriAl()
      if (TABLO_YOK_KODLARI.includes(kod)) return json({ error: 'tablo_yok' }, 503, cors)
      await sentryBildir('talep_yazilamadi', 'satis-talep-guest: talep yazilamadi', { kod })
      return json({ error: 'talep_yazilamadi' }, 500, cors)
    }
    const talepId = String((kayit as { id: string }).id)

    // ── BİLDİRİM: COMMIT SONRASI, yalnız SATICIYA; başarısızlık talebi DÜŞÜRMEZ ──────────────────────────────
    // MÜŞTERİYE e-posta GİTMEZ (doğrulanmamış adrese oltalama + kota riski; onay sonuç ekranında). Uç `satis_talep` üzerinde
    // YALNIZ `bildirim_durumu` günceller; başka UPDATE yoktur.
    const bildirimiGonder = async (): Promise<'gitti' | 'hata'> => {
      try {
        if (!ALICI_DESENI.test(bildirimEposta) || !EPOSTA_DESENI.test(bildirimEposta)) {
          console.error('satis-talep-guest: bildirim alicisi tanimsiz')
          return 'hata'
        }
        const resendApiKey = Deno.env.get('RESEND_API_KEY') || ''
        if (!resendApiKey) {
          console.error('satis-talep-guest: RESEND_API_KEY tanimsiz')
          return 'hata'
        }
        // Kiracı başına saatlik tavan, AYRI anahtar; sayaç ölçülemezse GÖNDERİLMEZ (kota korunur; talep yine de kayıtlıdır).
        const { result: tavan } = await checkRateLimit(`satis-talep-bildirim-kiraci:${tenantId}`, SUPABASE_URL, SERVICE_ROLE, {
          limit: BILDIRIM_KIRACI_SAATLIK,
          windowSec: SAAT_SN,
        })
        if (!tavan.allowed) {
          console.warn('satis-talep-guest: kiraci bildirim tavani asildi, bildirim ATLANDI')
          return 'hata'
        }
        const marka = await getTenantBranding(tenantId)
        const kalemler: BildirimKalemi[] = urunler.map((u) => ({ sku: u.sku, adet: u.adet, not: u.not, ad: u.ad, cozuldu: u.cozuldu }))
        const ic = icBildirimOlustur({ id: talepId, ...veri, urunler: kalemler }, kacir)
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': ic.idempotencyKey,
          },
          body: JSON.stringify({
            from: marka.emailFrom || Deno.env.get('EMAIL_FROM') || '',
            to: [bildirimEposta],
            // Yanıtla düğmesi satıcının işini kolaylaştırır; bu bir GÖNDERİM değildir (alıcı yalnız `to` içindeki satıcıdır).
            // Uygun değilse alan ATLANIR (gönderim düşmez).
            ...(veri.eposta && ALICI_DESENI.test(veri.eposta) ? { reply_to: veri.eposta } : {}),
            subject: ic.subject,
            html: ic.html,
            text: ic.text,
          }),
          signal: AbortSignal.timeout(8000),
        })
        // 409 = aynı Idempotency-Key ile zaten gönderilmiş/gönderiliyor: hata değil.
        if (resp.ok || resp.status === 409) return 'gitti'
        console.error('satis-talep-guest: bildirim gonderilemedi', resp.status)
        return 'hata'
      } catch {
        console.error('satis-talep-guest: bildirim hatasi')
        return 'hata'
      }
    }

    // Kayıt COMMIT oldu: damga artık kalıcıdır (10 dakika mükerrer koruması) ve bundan sonraki hiçbir hata talebi düşürmez.
    damgaVar = false
    try {
      const bildirimDurumu = await bildirimiGonder()
      const { error: durumHatasi } = await supabase
        .from('satis_talep')
        .update({ bildirim_durumu: bildirimDurumu })
        .eq('id', talepId)
        .eq('tenant_id', tenantId)
      if (durumHatasi) console.error('satis-talep-guest: bildirim durumu yazilamadi', (durumHatasi as HataSatiri)?.code ?? 'bilinmiyor')
    } catch {
      console.error('satis-talep-guest: bildirim durumu guncellenemedi')
    }

    return json({ ok: true, referans: referansOlustur(talepId) }, 200, cors)
  } catch {
    // Beklenmeyen hata: kullanıcı yeniden deneyebilsin diye damga geri alınır; ayrıntı (kişisel veri taşıyabilir) loglanmaz.
    await damgayiGeriAl()
    console.error('satis-talep-guest: beklenmeyen hata')
    return json({ error: 'internal_error' }, 500, cors)
  }
})
