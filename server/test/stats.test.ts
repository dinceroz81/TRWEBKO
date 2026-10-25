import { describe, expect, it } from "vitest";
import { CharacterClass } from "@trwebko/shared";
import {
  calculateStatBonuses,
  createDefaultStats,
  distributeStat,
  onLevelUpStats,
  type PlayerStats,
} from "../src/stats.js";

describe("Karakter Stat & Puan Dağıtım Sistemi (stats.ts)", () => {
  describe("createDefaultStats", () => {
    it("Warrior için doğru başlangıç statlarını üretir", () => {
      const stats = createDefaultStats(CharacterClass.WARRIOR);
      expect(stats.str).toBe(60);
      expect(stats.hp).toBe(55);
      expect(stats.dex).toBe(50);
      expect(stats.statPoints).toBe(0);
      expect(stats.skillPoints).toBe(0);
    });

    it("Rogue için doğru başlangıç statlarını üretir", () => {
      const stats = createDefaultStats(CharacterClass.ROGUE);
      expect(stats.dex).toBe(60);
      expect(stats.hp).toBe(55);
      expect(stats.str).toBe(50);
    });

    it("Mage ve Priest için doğru başlangıç statlarını üretir", () => {
      const mage = createDefaultStats(CharacterClass.MAGE);
      expect(mage.mp).toBe(65);
      expect(mage.int).toBe(60);

      const priest = createDefaultStats(CharacterClass.PRIEST);
      expect(priest.int).toBe(65);
      expect(priest.hp).toBe(60);
    });
  });

  describe("distributeStat (Zero Client Trust Doğrulamaları)", () => {
    it("Puan yeterliyse statı artırır ve puanı düşer", () => {
      const stats: PlayerStats = {
        str: 60,
        hp: 55,
        dex: 50,
        int: 50,
        mp: 50,
        statPoints: 3,
        skillPoints: 2,
      };

      const res = distributeStat(stats, CharacterClass.WARRIOR, "STR", 1);
      expect(res.success).toBe(true);
      expect(stats.str).toBe(61);
      expect(stats.statPoints).toBe(2);
    });

    it("Yetersiz puan durumunda işlemi reddeder", () => {
      const stats = createDefaultStats(CharacterClass.WARRIOR);
      stats.statPoints = 0;

      const res = distributeStat(stats, CharacterClass.WARRIOR, "STR", 1);
      expect(res.success).toBe(false);
      expect(res.message).toContain("Yetersiz");
      expect(stats.str).toBe(60);
    });

    it("Geçersiz veya zararlı stat adını reddeder", () => {
      const stats = createDefaultStats(CharacterClass.WARRIOR);
      stats.statPoints = 5;

      const res = distributeStat(stats, CharacterClass.WARRIOR, "HACK" as any, 1);
      expect(res.success).toBe(false);
      expect(res.message).toContain("Geçersiz");
      expect(stats.statPoints).toBe(5);
    });

    it("Geçersiz miktar (sıfır, negatif, ondalıklı) reddedilir", () => {
      const stats = createDefaultStats(CharacterClass.WARRIOR);
      stats.statPoints = 5;

      expect(distributeStat(stats, CharacterClass.WARRIOR, "STR", 0).success).toBe(false);
      expect(distributeStat(stats, CharacterClass.WARRIOR, "STR", -2).success).toBe(false);
      expect(distributeStat(stats, CharacterClass.WARRIOR, "STR", 1.5).success).toBe(false);
      expect(stats.statPoints).toBe(5);
    });
  });

  describe("calculateStatBonuses", () => {
    it("Warrior için STR AP'yi, HP canı artırır", () => {
      const stats = createDefaultStats(CharacterClass.WARRIOR);
      const bonuses = calculateStatBonuses(stats, CharacterClass.WARRIOR);

      expect(bonuses.apBonus).toBe(60 * 1.8);
      expect(bonuses.maxHpBonus).toBe(55 * 15);
      expect(bonuses.defBonus).toBe(50 * 0.5);
    });

    it("Rogue için DEX AP ve defansı artırır", () => {
      const stats = createDefaultStats(CharacterClass.ROGUE);
      const bonuses = calculateStatBonuses(stats, CharacterClass.ROGUE);

      expect(bonuses.apBonus).toBe(60 * 1.6);
      expect(bonuses.defBonus).toBe(60 * 1.2);
      expect(bonuses.maxHpBonus).toBe(55 * 10);
    });
  });

  describe("onLevelUpStats", () => {
    it("Her seviyede +3 stat ve +2 skill puanı verir", () => {
      const stats = createDefaultStats(CharacterClass.WARRIOR);
      onLevelUpStats(stats, 1);
      expect(stats.statPoints).toBe(3);
      expect(stats.skillPoints).toBe(2);

      onLevelUpStats(stats, 2);
      expect(stats.statPoints).toBe(9);
      expect(stats.skillPoints).toBe(6);
    });

    it("Negatif veya sıfır seviye atlamaları yoksayar", () => {
      const stats = createDefaultStats(CharacterClass.WARRIOR);
      onLevelUpStats(stats, 0);
      expect(stats.statPoints).toBe(0);
      onLevelUpStats(stats, -1);
      expect(stats.statPoints).toBe(0);
    });
  });
});
