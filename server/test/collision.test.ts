import { describe, expect, it } from "vitest";
import { checkWorldCollision, resolveWorldCollision, resolveEntityCollision, WORLD_BUILDINGS, WORLD_SPAWNS, WORLD } from "@trwebko/shared";

describe("Dünya ve Nesne Çarpışma Sistemi (Zero Client Trust)", () => {
  it("Magic Anvil (0, -16) içine girmeyi engeller", () => {
    // Tam anvil noktası
    expect(checkWorldCollision(WORLD_SPAWNS.ANVIL.x, WORLD_SPAWNS.ANVIL.z)).toBe(true);

    // Meydanda boş bir nokta serbesttir
    expect(checkWorldCollision(20, 20)).toBe(false);
  });

  it("Şehir binalarının içine girmeyi engeller", () => {
    for (const b of WORLD_BUILDINGS) {
      // Binanın tam merkezi kesinlikle çarpışmalıdır
      expect(checkWorldCollision(b.x, b.z)).toBe(true);
    }
  });

  it("Moradon sur duvarına (x=180m, z=50m) kapı dışından çarpmayı engeller", () => {
    // Doğu sur duvarı, kapı açıklığı dışı (z=50)
    expect(checkWorldCollision(180, 50)).toBe(true);
  });

  it("Doğu kapısından (x=180m, z=0) ve Kuzey kapısından (x=0, z=180m) geçişe izin verir", () => {
    // Doğu kapısının ortası (x = 180, z = 0)
    expect(checkWorldCollision(180, 0)).toBe(false);
    // Kuzey kapısının ortası (x = 0, z = 180)
    expect(checkWorldCollision(0, 180)).toBe(false);
  });

  it("resolveWorldCollision engellere çarpınca duvar boyunca kaydırır veya durdurur", () => {
    const b = WORLD_BUILDINGS[0]; // Han
    // Binanın dışından tam merkezine doğru yürümeyi dene
    const resolved = resolveWorldCollision(0, 0, b.x, b.z, 0.6);
    
    // Çözülen konum asla binanın içinde olamaz
    expect(checkWorldCollision(resolved.x, resolved.y ?? resolved.z)).toBe(false);
  });
});

describe("Karakter-Karakter ve Karakter-Yaratık Çarpışma Sistemi (İçinden Geçememe)", () => {
  it("Karakter başka bir karakterin içine yürümeye çalıştığında durdurulur", () => {
    const otherPlayer = { id: "player_2", position: { x: 5, z: 5 }, dead: false, hp: 1000 };
    const entities = [otherPlayer];

    // player_1 (5, 4.2)'den doğrudan (5, 5)'e yürümeyi deniyor
    const res = resolveEntityCollision("player_1", 5, 4.0, 5, 4.9, entities, 0.95);

    // Çarpışma mesafesinden (0.95m) daha yakına giremez
    const dist = Math.hypot(res.x - otherPlayer.position.x, res.z - otherPlayer.position.z);
    expect(dist).toBeGreaterThanOrEqual(0.95);
  });

  it("Ölü karakterlerin veya yaratıkların içinden geçilebilir", () => {
    const deadPlayer = { id: "player_dead", position: { x: 10, z: 10 }, dead: true, hp: 0 };
    const entities = [deadPlayer];

    const res = resolveEntityCollision("player_1", 10, 9.5, 10, 10, entities, 0.95);
    expect(res.x).toBe(10);
    expect(res.z).toBe(10);
  });
});

