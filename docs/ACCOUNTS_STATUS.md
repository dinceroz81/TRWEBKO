# M4 Hesap / Kalıcılık Durumu (`cloud/accounts`)

Tamamlanan:
- `server/src/db/storage.ts`: `PlayerStore`, `MemoryPlayerStore` (varsayılan), `JsonFilePlayerStore` (`PLAYER_STORE=json`, `server/data/players.json`, atomik yazma), `MysqlPlayerStore` (`MYSQL_URL`; yoksa devre dışı). scrypt+tuz hash, giriş hız sınırı (kullanıcı başına 5 hata/dk, bağlantı başına 10 hata sonrası kopar).
- `server/db/schema.sql`: `accounts`, `player_inventory`.
- Paylaşılan: `REGISTER`, `LOGIN`, `AUTH_RESULT`.
- `server/src/index.ts`: giriş → envanter yüklenir; anvil/kuşanma/kopma → kaydedilir; ikinci giriş ilkini atar (kod 4001); girişsiz = misafir.
- İstemci: `NetworkClient.sendLogin/sendRegister`, `client/src/ui/AuthPanel.ts` (basit form; `main.ts`'e bağlanmadı, `new AuthPanel(net)` yeterli). Mevcut `AuthUi.ts` ile birleştirme Antigravity'ye kalır.
- Testler: `server/test/accounts.test.ts`, `multilogin.test.ts` (gerçek MySQL çalıştırılmadı; sahte havuzla).

Kalan / notlar:
- MySQL şeması gerçek sunucuda denenmedi.
- HP/MP/cooldown kalıcılığı ve ulusun sunucu tarafı zorunluluğu (O4 maddesi 1-3) kısmen: ulus/sınıf artık hesaptan gelir; savaş durumu hâlâ bağlantı başına.
- `main.ts` içinde AuthPanel/AuthUi'nin bağlanması.
