import { describe, expect, it } from "vitest";
import { checkWorldCollision, resolveWorldCollision, WORLD_BUILDINGS, WORLD_SPAWNS, WORLD } from "@trwebko/shared";

describe("Dünya ve Nesne Çarpışma Sistemi (Zero Client Trust)", () => {
  it("Magic Anvil (0, -16) içine girmeyi engeller", () => {
    // Tam anvil noktası
    expect(checkWorldCollision(WORLD_SPAWNS.ANVIL.x, WORLD_SPAWNS.ANVIL.z)).toBe(true);

    // Anvil'den uzak bir nokta serbesttir
    expect(checkWorldCollision(0, 0)).toBe(false);
  });

  it("Şehir binalarının içine girmeyi engeller", () => {
    for (const b of WORLD_BUILDINGS) {
      // Binanın tam merkezi kesinlikle çarpışmalıdır
      expect(checkWorldCollision(b.x, b.z)).toBe(true);
    }
  });

  it("Sur duvarına (r=48m) kapı dışından çarpmayı engeller", () => {
    // 45 derecelik açıda sur duvarı (kapı yok: 0, 90, 180, 270 hariç)
    const angle45 = Math.PI / 4;
    const wallX = Math.cos(angle45) * WORLD.CITY_RADIUS;
    const wallZ = Math.sin(angle45) * WORLD.CITY_RADIUS;
    expect(checkWorldCollision(wallX, wallZ)).toBe(true);
  });

  it("Doğu kapısından (r=48m, z=0, x>0) geçişe izin verir", () => {
    // Doğu kapısının ortası (x = 48, z = 0)
    expect(checkWorldCollision(WORLD.CITY_RADIUS, 0)).toBe(false);
  });

  it("resolveWorldCollision engellere çarpınca duvar boyunca kaydırır veya durdurur", () => {
    const b = WORLD_BUILDINGS[0]; // Han
    // Binanın dışından tam merkezine doğru yürümeyi dene
    const resolved = resolveWorldCollision(0, 0, b.x, b.z, 0.6);
    
    // Çözülen konum asla binanın içinde olamaz
    expect(checkWorldCollision(resolved.x, resolved.y ?? resolved.z)).toBe(false);
  });
});
