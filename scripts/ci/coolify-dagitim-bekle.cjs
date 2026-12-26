#!/usr/bin/env node
/**
 * ALT-462 — Coolify dağıtımını TETİKLER ve SONUCUNA kadar izler.
 *
 * Eski adım yalnız `POST /api/v1/deploy` yanıtının 200 olmasına bakıyordu: isteğin KABULÜ dağıtımın BAŞARISI değildir. Sunucu diski dolunca
 * dağıtım Coolify içinde `failed` oluyor (ör. "no space left on device"), iş akışı yeşil kalıyor ve düşen yayın ancak aşağı akıştaki
 * bekleyiş (canlı sürüm testi) zaman aşımına uğrayınca görünüyordu. Bu betik durumu API'den okur, `failed` ise sebebi iş günlüğüne yazar
 * ve HEMEN kırmızı verir.
 *
 * API (Coolify resmî dokümanı, ölçülen/doğrulanan kısım):
 *   POST /api/v1/deploy?uuid=<uygulama>&force=true  → 200 { deployments: [{ message, resource_uuid, deployment_uuid }] }
 *   GET  /api/v1/deployments/{deployment_uuid}      → 200 { status: string, logs: string, ... }
 * ⚠ `status` değerleri dokümanda LİSTELENMEZ; Coolify kaynağındaki değerler (queued, in_progress, finished, failed, cancelled-by-user)
 * burada BEKLENEN olarak ele alınır. Tanınmayan değer "belirsiz" sayılır: kırmızı verilmez, not düşülür ve zaman aşımına kadar sürdürülür.
 * `logs` alanının biçimi (düz metin ya da JSON dizisi) doğrulanmadı: ikisi de okunur.
 *
 * SIR: belirteç yalnız `Authorization` başlığında gider, hiçbir çıktıya yazılmaz. Ham günlük satırı HİÇ basılmaz (depo PUBLIC): yalnız sabit sebep mesajları, dağıtım kimliği ve durum kelimesi.
 * Yeni gizli anahtar yoktur: COOLIFY_API_TOKEN ve uygulama kimliği iş akışındaki mevcut adlardır.
 */
const KOK_ADRES = 'https://coolify.venthub.com.tr'
const ARALIK_MS = 15_000
const UST_SINIR_MS = 15 * 60_000
const ISTEK_ZAMAN_ASIMI_MS = 20_000
/** Ardışık okuma hatasında pes edilmez ama bu kadar üst üste olursa zaman aşımı beklenmeden belirsiz not yazılır. */
const HATA_BILDIRIM_ESIGI = 5


/** Durum okuması HTTP hatası: yalnız kod taşır (ham ileti basılmaz). */
class HttpHatasi extends Error {
  constructor(durumKodu) {
    super(`HTTP ${durumKodu}`)
    this.durumKodu = durumKodu
  }
}

/** SAF: durum metni → karar. */
function durumKarari(durum) {
  switch (String(durum ?? '').trim().toLowerCase()) {
    case 'finished':
      return 'bitti'
    case 'failed':
    case 'cancelled-by-user':
    case 'cancelled':
      return 'basarisiz'
    case 'skipped':
      return 'atlandi'
    case 'queued':
    case 'in_progress':
      return 'bekle'
    default:
      return 'belirsiz'
  }
}

/**
 * SAF: `logs` alanından (düz metin ya da `[{output}]` JSON dizisi) SABİT sebep mesajları. HAM SATIR HİÇ DÖNMEZ: depo PUBLIC, iş günlüğü herkese
 * açıktır ve Coolify günlüğü ortam değişkeni, anahtar, URL kimliği içerebilir. Yalnız aşağıdaki bilinen kalıplar sabit mesaja eşlenir.
 */
const SEBEPLER = [
  [/no space left|enospc|disk (is )?full|out of space|not enough space/i, 'Sunucu diski dolu (no space left on device)'],
  [/pull access denied|manifest unknown|toomanyrequests|failed to pull|error pulling|unauthorized: /i, 'İmaj çekilemedi (image pull / erişim reddi)'],
  [/out of memory|cannot allocate memory|\boom\b|oom-?kill/i, 'Bellek yetersiz (out of memory)'],
  [/health ?check|unhealthy/i, 'Sağlık kontrolü başarısız (healthcheck failed)'],
  [/port is already allocated|address already in use|port .* in use/i, 'Port kullanımda (port in use)'],
  [/build failed|exit code: [1-9]|returned a non-zero code/i, 'Derleme adımı başarısız (build failed)'],
]

function sebepMesajlari(logs) {
  let metin = typeof logs === 'string' ? logs : ''
  try {
    const dizi = JSON.parse(metin)
    if (Array.isArray(dizi)) metin = dizi.map((g) => (g && typeof g === 'object' ? String(g.output ?? '') : String(g))).join('\n')
  } catch {
    // düz metin
  }
  return SEBEPLER.filter(([desen]) => desen.test(metin)).map(([, mesaj]) => mesaj)
}

/** İş günlüğü notu: eşleşme yoksa ham günlükten TEK satır yankılanmaz; yalnız dağıtım kimliği ve panel yönlendirmesi yazılır. */
function sebepYaz(mesajlar, deploymentUuid, yaz) {
  if (mesajlar.length === 0) {
    yaz(`Sebep Coolify panelinde (dağıtım ${deploymentUuid}).`)
    return
  }
  yaz(`Olası sebep (Coolify günlüğünden sabit kalıp eşleşmesi; dağıtım ${deploymentUuid}):`)
  for (const m of mesajlar) yaz(`  ${m}`)
}

/**
 * Dağıtımı izler. `bagimlilik`: { fetchFn, bekle(ms), simdi(), yaz(satir), hata(satir), uyari(satir) } (testte sahtesi verilir).
 * Dönüş: { kod: 0|1, durum, neden }.
 */
async function dagitimiTakipEt({ adres = KOK_ADRES, belirtec, deploymentUuid, aralikMs = ARALIK_MS, ustSinirMs = UST_SINIR_MS, bagimlilik }) {
  const { fetchFn, bekle, simdi, yaz, hata, uyari } = bagimlilik
  const baslangic = simdi()
  let sonDurum = 'bilinmiyor'
  let ardisikHata = 0
  let belirsizYazildi = false
  for (;;) {
    let govde = null
    try {
      const yanit = await fetchFn(`${adres}/api/v1/deployments/${encodeURIComponent(deploymentUuid)}`, {
        headers: { authorization: `Bearer ${belirtec}`, accept: 'application/json' },
        signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS),
      })
      if (yanit.status === 401 || yanit.status === 403) {
        // Belirteçte durum OKUMA yetkisi yoksa 15 dakika boşuna beklenmez (iş akışı kuyruğu tutulmaz): eski davranış gibi yeşil, ama sesli.
        uyari(`BELİRSİZ, belirtecin okuma yetkisi yok (HTTP ${yanit.status}); dağıtım sonucu doğrulanamadı, canlı sürüm bekçisi karar verir`)
        return { kod: 0, durum: 'yetki-yok', neden: 'yetki-yok' }
      }
      if (!yanit.ok) throw new HttpHatasi(yanit.status)
      govde = await yanit.json()
      ardisikHata = 0
    } catch (e) {
      ardisikHata += 1
      // Ham hata iletisi basılmaz (PUBLIC depo): yalnız HTTP kodu ya da sabit metin.
      if (ardisikHata === HATA_BILDIRIM_ESIGI) uyari(`dağıtım durumu ${ardisikHata} kez üst üste okunamadı (${e instanceof HttpHatasi ? `HTTP ${e.durumKodu}` : 'ağ ya da yanıt hatası'}); izleme sürüyor`)
    }
    if (govde) {
      const durum = typeof govde.status === 'string' ? govde.status : ''
      // Uzak değer çıktıya yalnız kısa durum kelimesi biçimindeyse girer (PUBLIC depo: ham değer basılmaz).
      sonDurum = /^[a-z_ -]{1,32}$/i.test(durum) ? durum : durum ? '<tanınmayan değer>' : 'bilinmiyor'
      const karar = durumKarari(durum)
      if (karar === 'bitti') {
        yaz(`Coolify dağıtımı tamamlandı (status=${durum}).`)
        return { kod: 0, durum: sonDurum, neden: 'bitti' }
      }
      if (karar === 'atlandi') {
        // `skipped` son durumdur: dağıtım yapılmadı. Beklemek anlamsız; karar canlı sürüm bekçisinindir.
        uyari(`Coolify dağıtımı atlandı (status=${durum}); dağıtım yapılmadı, canlı sürüm bekçisi karar verir`)
        return { kod: 0, durum: sonDurum, neden: 'atlandi' }
      }
      if (karar === 'basarisiz') {
        hata(`Coolify dağıtımı BAŞARISIZ (status=${durum}); istek kabul edildi ama dağıtım düştü.`)
        sebepYaz(sebepMesajlari(govde.logs), deploymentUuid, yaz)
        return { kod: 1, durum: sonDurum, neden: 'basarisiz' }
      }
      if (karar === 'belirsiz' && !belirsizYazildi) {
        belirsizYazildi = true
        uyari(`BELİRSİZ: Coolify dağıtım durumu tanınmıyor (status=${/^[a-z_ -]{1,32}$/i.test(durum) ? durum : '<tanınmayan değer>'}); kırmızı verilmedi, zaman aşımına kadar izleniyor`)
      }
    }
    if (simdi() - baslangic + aralikMs > ustSinirMs) {
      hata(`Coolify dağıtımı ${Math.round(ustSinirMs / 60_000)} dakikada sonuçlanmadı (son durum: ${sonDurum}).`)
      return { kod: 1, durum: sonDurum, neden: 'zaman-asimi' }
    }
    await bekle(aralikMs)
  }
}

/** İsteği gönderir; `deployments[0].deployment_uuid` döner (yoksa null: izlenemez). */
async function dagitimiBaslat({ adres = KOK_ADRES, belirtec, uygulamaUuid, fetchFn }) {
  const yanit = await fetchFn(`${adres}/api/v1/deploy?uuid=${encodeURIComponent(uygulamaUuid)}&force=true`, {
    method: 'POST',
    headers: { authorization: `Bearer ${belirtec}`, accept: 'application/json' },
    signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS),
  })
  if (yanit.status !== 200) return { kabul: false, durumKodu: yanit.status, deploymentUuid: null }
  let uuid = null
  try {
    const g = await yanit.json()
    const ilk = Array.isArray(g?.deployments) ? g.deployments[0] : null
    uuid = ilk && typeof ilk.deployment_uuid === 'string' && ilk.deployment_uuid !== '' ? ilk.deployment_uuid : null
  } catch {
    uuid = null
  }
  return { kabul: true, durumKodu: 200, deploymentUuid: uuid }
}

async function ana(ortam = process.env, fetchFn = fetch, bagimlilikEk = {}) {
  const belirtec = ortam.COOLIFY_API_TOKEN
  const uygulamaUuid = ortam.COOLIFY_UYGULAMA_UUID
  if (!belirtec || !uygulamaUuid) {
    console.log('::error::COOLIFY_API_TOKEN sırrı ya da uygulama kimliği tanımsız; dağıtım yapılamadı')
    return 1
  }
  const adres = ortam.COOLIFY_ADRES || KOK_ADRES
  const bagimlilik = {
    fetchFn,
    bekle: (ms) => new Promise((r) => setTimeout(r, ms)),
    simdi: () => Date.now(),
    yaz: (s) => console.log(s),
    hata: (s) => console.log(`::error::${s}`),
    uyari: (s) => console.log(`::warning::${s}`),
    ...bagimlilikEk,
  }
  let baslat
  try {
    baslat = await dagitimiBaslat({ adres, belirtec, uygulamaUuid, fetchFn })
  } catch {
    // Ham hata iletisi basılmaz (PUBLIC depo).
    bagimlilik.hata('Coolify dağıtım isteği gönderilemedi (ağ hatası ya da zaman aşımı)')
    return 1
  }
  console.log(`Coolify yanıt kodu: ${baslat.durumKodu}`)
  if (!baslat.kabul) {
    console.log(`::error::Coolify dağıtım isteğini kabul etmedi (HTTP ${baslat.durumKodu})`)
    return 1
  }
  if (!baslat.deploymentUuid) {
    // 200 ama kimlik yok: dağıtımın başladığı kanıtlanamaz, izlenemez. Sessiz yeşil (fail-open) YASAK.
    bagimlilik.hata('Coolify isteği kabul etti ama yanıtta deployments[0].deployment_uuid yok; dağıtım izlenemiyor')
    return 1
  }
  console.log(`Dağıtım kimliği: ${baslat.deploymentUuid}`)
  const sonuc = await dagitimiTakipEt({
    adres,
    belirtec,
    deploymentUuid: baslat.deploymentUuid,
    aralikMs: Number(ortam.COOLIFY_ARALIK_MS) > 0 ? Number(ortam.COOLIFY_ARALIK_MS) : ARALIK_MS,
    ustSinirMs: Number(ortam.COOLIFY_UST_SINIR_MS) > 0 ? Number(ortam.COOLIFY_UST_SINIR_MS) : UST_SINIR_MS,
    bagimlilik,
  })
  return sonuc.kod
}

module.exports = { HttpHatasi, ARALIK_MS, UST_SINIR_MS, durumKarari, sebepMesajlari, dagitimiBaslat, dagitimiTakipEt, ana }
if (require.main === module) {
  ana().then(
    (kod) => process.exit(kod),
    () => {
      console.log('::error::beklenmeyen hata (ayrıntı basılmaz: depo PUBLIC)')
      process.exit(1)
    },
  )
}
