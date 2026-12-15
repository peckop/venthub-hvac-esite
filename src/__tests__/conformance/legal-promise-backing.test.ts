import { describe, expect, it } from 'vitest'

import legalConfig, { legalConfigEn,unfilledLegalFields } from '@/config/legal'

/**
 * INV-LEGAL-3 · Taahhüt ↔ mekanizma bağı (kalıcı bekçi).
 * Cetvel: `docs/standards/legal-compliance-standard.md`
 *
 * NİÇİN VAR: 2026-08-15/16 denetimleri, yasal metinlerin **doğru yazılmış ama karşılığı
 * hiç yazılmamış** taahhütler taşıdığını ölçtü — "Fatura düzenlenir" (hiçbir fatura
 * üretilmiyordu), "talebiniz 30 gün içinde sonuçlandırılır" (başvuru adresi yer tutucuydu),
 * "iadeniz tamamlandı" (gerçek iade yapılmıyordu).
 *
 * Bu sınıfı hiçbir derleme veya lint göremez, çünkü ortada BOZUK kod yoktur —
 * OLMAYAN kod vardır. Statik bir test de "fatura kesiliyor mu" diye soramaz; sorabileceği
 * şey şudur: **metnin dayandığı konfigürasyon gerçekten dolu ve tutarlı mı.**
 *
 * Kapsam sınırı açıkça yazılıdır (kendini kandırmamak için): bu bekçi mekanizmanın
 * VARLIĞINI değil, taahhüdün DAYANAĞINI denetler. "Yeşil" = metin yayına hazır demek
 * DEĞİL; "kırmızı" = kesinlikle hazır değil demektir.
 */

declare global {
  interface ImportMeta {
    glob(
      pattern: string,
      options: { query: string; import: string; eager: true },
    ): Record<string, string>
  }
}

const SOURCES: Record<string, string> = import.meta.glob('/src/**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** Cetveller `src/` dışındadır — ayrı glob gerekir. */
const DOCS: Record<string, string> = import.meta.glob('/docs/standards/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** KVKK mekanizması SQL'de yaşıyor — o da `src/` dışında. */
const MIGRATIONS: Record<string, string> = import.meta.glob('/supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** Yasal metin bileşenleri — her iki dil. */
const LEGAL_COMPONENTS = Object.entries(SOURCES).filter(([path]) =>
  /^\/src\/views\/legal\/components\/(tr|en)\/.+\.tsx$/.test(path),
)

const EN_COMPONENTS = LEGAL_COMPONENTS.filter(([path]) => path.includes('/en/'))

/** Cetvel §1 sicilinde 🔴 (karşılığı YOK) işaretli satır var mı? */
const STANDARD_PATH = 'docs/standards/legal-compliance-standard.md'

describe('INV-LEGAL-3 · taahhüt ↔ mekanizma bağı', () => {
  it('yasal metin bileşenleri bulunabiliyor (stale-guard)', () => {
    // Dosyalar taşınırsa bu bekçi sessizce "0 dosya taradım, hepsi temiz" demesin.
    expect(LEGAL_COMPONENTS.length).toBeGreaterThanOrEqual(10)
    expect(EN_COMPONENTS.length).toBeGreaterThanOrEqual(5)
  })

  // ── Kural 1 ────────────────────────────────────────────────────────────────────
  it('yer tutucu kalmışken metinler "hukukçu onaylı" ilan edilemez', () => {
    const unfilled = unfilledLegalFields()
    if (legalConfig.legalReviewCompleted) {
      expect(
        unfilled,
        `legalReviewCompleted=true ama şu alanlar hâlâ yer tutucu: ${unfilled.join(', ')}. ` +
          'Doldurulmamış alan, metinde köşeli parantezli olarak YAYINA ÇIKAR.',
      ).toEqual([])
    } else {
      // Henüz onaylanmadıysa kural uygulanmaz; yine de sayacın çalıştığını doğrula.
      expect(Array.isArray(unfilled)).toBe(true)
    }
  })

  // ── Kural 2 ────────────────────────────────────────────────────────────────────
  it('metinlerde okunan her legalConfig alanı tipte tanımlı', () => {
    const bilinen = new Set(Object.keys(legalConfig))
    const eksik: string[] = []

    for (const [path, source] of LEGAL_COMPONENTS) {
      const eslesmeler = source.match(/legalConfig\.([A-Za-z0-9_]+)/g) ?? []
      for (const ham of eslesmeler) {
        const alan = ham.replace('legalConfig.', '')
        if (!bilinen.has(alan)) eksik.push(`${path} → legalConfig.${alan}`)
      }
    }

    expect(
      eksik,
      'Yasal metin, LegalConfig tipinde OLMAYAN bir alan okuyor — sayfa `undefined` render eder:\n' +
        eksik.join('\n'),
    ).toEqual([])
  })

  // ── Kural 3 ────────────────────────────────────────────────────────────────────
  it('İngilizce metinler İngilizce konfigürasyonu okur', () => {
    // 2026-08-16 ölçümü: 6 EN dosyasının hepsi Türkçe `legalConfig`'i import ediyordu,
    // yani İngilizce sözleşmede "14 gün", "10 yıl", "Sipariş özetinde gösterilir" basıyordu.
    // Bunlar pazarlama metni değil sözleşme hükmüdür.
    const yanlisImport = EN_COMPONENTS.filter(([, source]) =>
      /import\s+legalConfig\s+from\s+['"]@\/config\/legal['"]/.test(source),
    ).map(([path]) => path)

    expect(
      yanlisImport,
      'İngilizce yasal metin Türkçe konfigürasyonu okuyor (süre/politika ifadeleri Türkçe basar). ' +
        "Doğrusu: import { legalConfigEn as legalConfig } from '@/config/legal'\n" +
        yanlisImport.join('\n'),
    ).toEqual([])
  })

  it('İngilizce konfigürasyon çevrilebilir alanları gerçekten çevirmiş', () => {
    // Türkçe süre birimi İngilizce değere sızmışsa yakala.
    const turkceKalinti = Object.entries(legalConfigEn)
      .filter(([, value]) => typeof value === 'string')
      .filter(([, value]) => /\b(gün|yıl|ay|hafta|iş günü)\b/i.test(value as string))
      .map(([key, value]) => `${key} = "${value as string}"`)

    expect(
      turkceKalinti,
      'legalConfigEn içinde Türkçe süre ifadesi kalmış — İngilizce sözleşmede Türkçe basar:\n' +
        turkceKalinti.join('\n'),
    ).toEqual([])
  })

  // ── Kural 4 ────────────────────────────────────────────────────────────────────
  it('fatura iletim süresi metne gömülmemiş, konfigürasyondan gelir', () => {
    const sozlesmeler = LEGAL_COMPONENTS.filter(([path]) =>
      path.includes('DistanceSalesAgreementContent'),
    )
    expect(sozlesmeler.length).toBe(2)

    for (const [path, source] of sozlesmeler) {
      // Fatura cümlesini içeren paragrafta süre, `legalConfig.invoiceDeliveryTime`
      // üzerinden gelmeli — sabit "7 gün"/"7 days" yazılmamalı.
      const faturaParagrafi = source
        .split('\n')
        .filter((satir) => /Fatura|The invoice/.test(satir))
        .join('\n')

      expect(
        faturaParagrafi,
        `${path}: fatura paragrafı bulunamadı — cümle taşındıysa bu bekçi körleşir.`,
      ).not.toBe('')

      expect(
        /legalConfig\.invoiceDeliveryTime/.test(faturaParagrafi),
        `${path}: fatura iletim süresi konfigürasyondan okunmuyor. Süre metne gömülürse ` +
          'değiştirildiğinde iki dil ayrışır ve taahhüt sessizce yanlışlanır.',
      ).toBe(true)
    }
  })

  it('fatura kimliği eşiği koda gömülmemiş, konfigürasyondan gelir', () => {
    // Eşik her yıl tebliğle değişen bir VERGİ parametresidir. Koda gömülürse yıl döndüğünde
    // kimse fark etmez ve haddin üstünde eksik kimlikli fatura doğar.
    const kural = SOURCES['/src/lib/validation/invoiceIdentity.ts']
    expect(kural, 'Fatura kimliği kuralı bulunamadı — dosya taşındıysa bu bekçi körleşir.').toBeTypeOf('string')

    // Kod satırlarında (yorum HARİÇ) 12000/9900 gibi bir had sabiti bulunmamalı.
    const kodSatirlari = kural
      .split('\n')
      .filter((satir: string) => !/^\s*(\*|\/\/|\/\*)/.test(satir))
      .join('\n')

    expect(
      /\b(12[_.]?000|9[_.]?900|5[_.]?000)\b/.test(kodSatirlari),
      'Fatura haddi kod gövdesine gömülmüş. Değer `legal.ts → invoiceIdentityThreshold` ' +
        'alanından parametre olarak geçmelidir.',
    ).toBe(false)

    // Eşik gerçekten dışarıdan alınıyor mu?
    //
    // T077 DÜZELTMESİ — eski hâli `toContain('identityThreshold')` idi ve YEREL SABİT
    // GÖLGELEMESİNE açıktı: `const identityThreshold = BASKA_SABIT` yazan biri hem bu iddiayı
    // hem yukarıdaki "12000 gömülmesin" iddiasını geçerdi. Yani kural *"dışarıdan parametre
    // olarak geliyor"* demek istiyordu, ölçtüğü şey ise *"bu kelime dosyada var"*dı.
    // Aynı sınıf #620'de INV-CANONICAL-1'i de kandırmıştı. Ad değil, BAĞ aranır.

    // (a) Eşik bir FONKSİYON PARAMETRESİ olmalı — imzanın içinde, gövdede tanımlı değil.
    const imza = kodSatirlari.match(
      /export\s+function\s+checkInvoiceIdentity\s*\(([\s\S]*?)\)\s*:/,
    )
    expect(
      imza,
      'checkInvoiceIdentity imzası bulunamadı — fonksiyon yeniden adlandırıldıysa bu bekçi körleşir.',
    ).toBeTruthy()
    expect(
      /\bidentityThreshold\s*:/.test(imza![1]),
      'Eşik fonksiyon PARAMETRESİ değil. Gövdede tanımlanan bir sabit bu kuralı sağlamaz — ' +
        'değer çağıran taraftan geçmelidir.',
    ).toBe(true)

    // (b) Gövdede aynı adla YEREL TANIM olmamalı (parametreyi gölgeleyip sabitlemesin).
    expect(
      /\b(const|let|var)\s+identityThreshold\b/.test(kodSatirlari),
      'Eşik gövdede yeniden tanımlanmış — parametre gölgeleniyor, dış değer etkisiz kalır.',
    ).toBe(false)

    // (c) ÇAĞIRAN taraf değeri gerçekten `legal.ts` SSOT alanından geçirmeli.
    const cagiran = SOURCES['/src/hooks/useCheckoutOrchestrator.ts'] ?? ''
    expect(
      /from\s+['"][^'"]*config\/legal['"]/.test(cagiran),
      'Çağıran `config/legal` SSOT modülünü IMPORT etmiyor — eşik başka yerden geliyor olabilir.',
    ).toBe(true)
    expect(
      /checkInvoiceIdentity\([\s\S]{0,400}?invoiceIdentityThreshold/.test(cagiran),
      'checkInvoiceIdentity çağrısına `legalConfig.invoiceIdentityThreshold` geçirilmiyor.',
    ).toBe(true)
  })

  it('kurumsal fatura eşikten bağımsız — gevşeme kurumsala sızmamış', () => {
    const kural = SOURCES['/src/lib/validation/invoiceIdentity.ts']
    const kurumsalBlok = (kural as string).slice(
      (kural as string).indexOf("input.type === 'corporate'"),
      (kural as string).indexOf('const tckn'),
    )

    expect(
      kurumsalBlok.length,
      'Kurumsal dal bulunamadı — fonksiyon yeniden yazıldıysa bu bekçi körleşir.',
    ).toBeGreaterThan(50)

    expect(
      /identityThreshold|orderTotalWithVat/.test(kurumsalBlok),
      'Kurumsal dal tutara/eşiğe bakıyor. VKN\'siz kurumsal fatura hiçbir tutarda kesilemez; ' +
        'bireyseldeki eşik gevşemesi buraya sızmamalı (cetvel §4.2 kural 3).',
    ).toBe(false)
  })

  it('VUK m.231/5 tavanı aşılmamış (fatura süresi en çok 7 gün)', () => {
    const gun = Number((legalConfig.invoiceDeliveryTime.match(/\d+/) ?? ['0'])[0])
    expect(gun).toBeGreaterThan(0)
    expect(
      gun,
      'VUK m.231/5: fatura, teslimden itibaren azami YEDİ gün içinde düzenlenir. ' +
        'Sözleşmeye daha uzun bir süre yazmak, kanuna aykırı bir taahhüttür.',
    ).toBeLessThanOrEqual(7)
  })

  // ── Kural 6 · KVKK anonimleştirme ──────────────────────────────────────────────
  describe('KVKK anonimleştirme mekanizması', () => {
    /**
     * ⭐Bulucu GÖVDEYİ SON TANIMLAYAN migration'dır (ALT-307, ERP-1b): `anonymize_user_personal_data` önce
     * 20260816120000_kvkk_data_subject_requests.sql'de tanımlandı, 20261215130100_erp1b_anonimlestirme_govde.sql gövdeyi
     * (eski gövde + ERP kayıtlarını temizleyen dört ekleme) yeniden tanımlıyor. İlk tanımı bulan eski bulucu, canlıda
     * ARTIK ÇALIŞMAYAN gövdeyi denetleyip bekçiyi sessizce körleştirirdi. Yorum satırı sayılmaz (başka bir migration'ın
     * açıklaması tanım sanılmasın); ad sırası = damga sırasıdır.
     */
    const ham = Object.entries(MIGRATIONS)
      .filter(([, sql]) =>
        /create\s+(?:or\s+replace\s+)?function\s+public\.anonymize_user_personal_data\s*\(/i.test(
          sql.replace(/--[^\r\n]*/g, ''),
        ),
      )
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .at(-1)?.[1]

    /**
     * SQL yorumları ATILIR — yoksa bekçi kodu değil kendi açıklamasını doğrular.
     * Bu satır bir sabotaj turunda kazanıldı: `security definer` → `security invoker`
     * yapıldığında test YEŞİL kaldı, çünkü ifade gövdenin üstündeki yorumda da geçiyordu.
     * Kural: bir dosyada hem anlatım hem kod varsa, denetlenen ŞEY koddur.
     *
     * ⚠️ `[^\r\n]` KASITLI, `.` DEĞİL. İlk yazımı `/--.*$/` idi ve HİÇBİR ŞEYİ
     * temizlemiyordu: bu depodaki dosyalar CRLF ile saklanıyor (T017-VH satır-sonu
     * fantomu) ve JavaScript'te `.` bir satır sonlandırıcı olan `\r` ile eşleşmez —
     * yani desen yorumun sonuna hiç varamıyordu. Sabotaj turu olmasa fark edilmezdi.
     */
    const kaynak = ham?.replace(/--[^\r\n]*/g, '')

    it('mekanizma bulunabiliyor (stale-guard)', () => {
      expect(
        ham,
        'KVKK anonimleştirme migration\'ı bulunamadı. Dosya yeniden adlandırıldıysa bu ' +
          'bekçi sessizce körleşir ve aşağıdaki kuralların hiçbiri denetlenmez.',
      ).toBeTypeOf('string')
    })

    it('saklama süresi içindeki sipariş anonimleştirilmiyor', () => {
      // En kritik kural: kanunun saklamayı emrettiği veriyi silmek, KVKK'ya uygunluk
      // değil BAŞKA bir ihlaldir. Sipariş güncellemesi mutlaka bir kesim tarihiyle
      // sınırlı olmalı — koşulsuz bir UPDATE, saklama yükümlülüğünü çiğner.
      const siparisGuncelleme = (kaynak as string).slice(
        (kaynak as string).indexOf('update public.venthub_orders'),
      )
      expect(
        /created_at\s*<\s*v_cutoff/.test(siparisGuncelleme),
        'venthub_orders güncellemesi saklama kesimiyle (created_at < v_cutoff) sınırlı değil. ' +
          'Saklama süresi içindeki sipariş/fatura kaydı ELLENMEZ (cetvel §3.4).',
      ).toBe(true)
    })

    it('varsayılan kuru çalışma', () => {
      expect(
        /p_dry_run\s+boolean\s+default\s+true/i.test(kaynak as string),
        'Anonimleştirme varsayılan olarak UYGULUYOR. Geri alınamaz işlemde varsayılan ' +
          'önizleme olmalı; çağıran niyetini açıkça belirtmeli (cetvel §3.4).',
      ).toBe(true)
    })

    it('yetki kapısı gövdede', () => {
      // SECURITY DEFINER bir fonksiyon, çağıranın yetkisini KENDİ sormak zorundadır.
      expect(/security\s+definer/i.test(kaynak as string)).toBe(true)
      expect(
        /if\s+not\s+public\.is_admin_user\(\)/i.test(kaynak as string),
        'SECURITY DEFINER fonksiyonda yönetici kapısı yok — herhangi bir oturum ' +
          'başkasının verisini anonimleştirebilir.',
      ).toBe(true)
    })

    it('kısmi ret sessiz kalmıyor', () => {
      expect(
        /retained_data_note/.test(kaynak as string),
        'Saklanan veri notu yazılmıyor. KVKK\'da kısmi ret meşrudur, SESSİZ kısmi ret değildir ' +
          '— veri sahibine gerekçesiyle bildirilmelidir (cetvel §3.4).',
      ).toBe(true)
    })
  })

  // ── Kural 5 ────────────────────────────────────────────────────────────────────
  it('cetvel mevcut ve taahhüt sicilini taşıyor', () => {
    const cetvel = DOCS[`/${STANDARD_PATH}`]

    expect(
      cetvel,
      `${STANDARD_PATH} bulunamadı. Bu bekçinin denetlediği kuralların gerekçesi orada ` +
        'yazılıdır; cetvel silinirse test anlamını kaybeder.',
    ).toBeTypeOf('string')

    // Sicil, cetvelin çekirdeğidir: metne yeni taahhüt eklendiğinde satır eklenir.
    expect(cetvel).toContain('Taahhüt ↔ mekanizma sicili')

    // Sicilde 🔴 (karşılığı YOK) satırı varken metinler onaylı ilan edilemez.
    const kirmiziSatirlar = (cetvel as string)
      .split('\n')
      .filter((satir: string) => satir.startsWith('|') && satir.includes('🔴'))

    if (legalConfig.legalReviewCompleted) {
      expect(
        kirmiziSatirlar,
        'Sicilde karşılığı olmayan (🔴) taahhüt varken legalReviewCompleted=true olamaz:\n' +
          kirmiziSatirlar.join('\n'),
      ).toEqual([])
    }
  })
})
