/**
 * Sunucu istemcisinde oturum yenilemeyi ENGELLEYEN `fetch` (ALT-371 aşama 1, güvenlik incelemesi E-1).
 *
 * Sorun: `createServerClient` kurulurken ve `getUser()` içinde SDK, çerezdeki oturumun `expires_at` alanına bakıp yenilemeyi
 * KENDİSİ başlatır. Server Component'te çerez yazılamaz (yeni yenileme belirteci kaybolur) ve proxy'nin oran sınırı bu yolu
 * görmez: sahte çerezle (`expires_at` geçmişte) her sayfa isteği sınırsız Auth `/token` çağrısına dönüşürdü.
 *
 * Çözüm: yenilemenin TEK sahibi proxy'dir (`lib/yetki/oturum-yenile.ts`: oran sınırlı, zaman aşımlı, çerezi yazan). Sunucu
 * istemcisi `grant_type=refresh_token` isteğini ağa ÇIKARMADAN, yeniden denenmeyen 429 sınıfı yanıtla düşürür. Diğer istekler
 * (kullanıcı doğrulama `/user`, sorgular, aşama 2'de `password`/`pkce` değişimleri) etkilenmez.
 *
 * Bedeli: erişim belirteci süresi dolmuş ve proxy yenileyememişse (oran sınırı, Auth kesintisi) istek anonim işlenir; bu zaten
 * fail-closed davranıştır (çerez yazılamayan yerde yenilenmiş belirteç de kaybolurdu).
 */
export function yenilemeyiEngelleyenFetch(temel: typeof globalThis.fetch | undefined = undefined): typeof globalThis.fetch {
  return (girdi, init) => {
    const adres = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url
    if (adres.includes('grant_type=refresh_token')) {
      return Promise.resolve(
        Response.json(
          { code: 429, error_code: 'over_request_rate_limit', msg: 'Oturum yenileme proxy tarafından yapılır' },
          { status: 429 },
        ),
      )
    }
    return (temel ?? globalThis.fetch)(girdi, init)
  }
}
