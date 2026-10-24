# TRWEBKO - Ana Plan (kullanıcı uyurken verilen yetkiyle, 2026-10-25)

Kullanıcı yönergesi: "durmadan üretmeye devam, yerel bilgisayarı kullan, bana sorma, kararları kendin ver, yüksek kalite Knight Online ayarında bir oyun hazırla."

## Verilen kararlar (tartışmaya açık değil, değiştirmek için board'a gerekçe yaz)
1. **Orijinal Knight Online varlıkları kullanılmaz** (telif). Kendi görsel stilimiz: "KO hissi" = klasik oynanış, Moradon benzeri şehir, arena, ulus renkleri.
2. **Dikey dilim hedefi:** Moradon benzeri bir şehir + bir av alanı, gerçekten oynanabilir ve güzel.
3. **Varlık kaynakları (sırayla dene):** (a) CC0 lisanslı paketler (Quaternius, Kenney, Poly Haven); (b) yerel AI 3D üretimi (ComfyUI TRELLIS.2/Pixal3D, `C:\Users\dince\ComfyUI-Shared\models`); (c) ComfyUI/SDXL ile doku, ikon, gökyüzü. Lisansı belirsiz hiçbir şey projeye girmez; her paket `docs/ASSET_LICENSES.md` içine kaynak+lisans ile yazılır.
4. **Mimari değişmez:** sunucu yetkili, Zero Client Trust. Yeni mantık yeni modüllerde; `server/src/index.ts` ve `packages/shared/src/index.ts`'e yalnızca küçük, izole bağlama eklemeleri.
5. Kullanıcıya yalnızca bitmiş önemli kilometre taşlarında Telegram'dan yaz (gürültü yapma), ekran görüntüsüyle.

## Aşamalar
| # | Aşama | İçerik | Sahip |
|---|---|---|---|
| M1 | Dünya | Yükseklik haritasından arazi, şehir yerleşimi (surlar, binalar, ağaç/kaya), su, gökyüzü, gerçek minimap | `cloud/world` (yeni `client/src/world/*`) + Antigravity (sahne bağlama) |
| M2 | Karakterler/yaratıklar | Kapsül yerine gerçek model, animasyon (boşta/koşu/saldırı/ölüm) | `cloud/assets` (CC0 araştırma+dönüştürme), Claude (yerel AI 3D testi), Antigravity (yükleyici/animasyon bağlama) |
| M3 | Oynanış döngüsü | Yaratıklar (AI, aggro, respawn), XP/seviye, eşya düşürme, NPC dükkânı, görev | `cloud/pve` (sunucu+shared+minimal UI) |
| M4 | Hesap/kalıcılık | Kayıt/giriş, kalıcı envanter (MySQL veya bellek) | `cloud/accounts` |
| M5 | Cila | Skill efektleri, parçacık, ses, UI teması, ışık/post-process | Antigravity + Claude (yerel ComfyUI ile UI/efekt dokuları) |

## Birleştirme kuralı
Claude `cloud/*` dallarını sırayla `main`'e birleştirir, her birleştirmeden sonra `npm run build` + `npm --workspace=@trwebko/server run test`. Çakışmayı yalnızca Claude çözer. Antigravity yerelde commit eder, push etmez.

## Güvenlik açıkları (docs/ANTICHEAT_REVIEW.md)
K1, Y1, Y2, O1 düzeltildi. Sırada: Y3 (Ollama istek sınırı), Y4 (bağlantı sınırı/kalp atışı), O6 (şema doğrulama), O7 (hız sınırı) -> `cloud/pve` bittikten sonra ayrı bir sertleştirme görevi.
