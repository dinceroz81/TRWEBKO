-- ============================================================================
-- TRWEBKO - Klasik Knight Online (1299/1453) Başlangıç Tohum Verileri (Seed Data)
-- ============================================================================

USE trwebko;

-- 1. İKONİK SİLAHLAR (+7, +8, +9), PARŞÖMENLER VE POTLAR
INSERT INTO ITEM (
  Num, strName, Kind, Slot, Class, Damage, Delay, `Range`, Weight, Duration,
  BuyPrice, SellPrice, Ac, ReqLevel, ReqStr, ReqDex,
  FlameDamage, GlacierDamage, LightningDamage, PoisonDamage,
  UpgradeGrade, GlowType
) VALUES
  -- Shard Serisi (+7, +8, +9) - Rogue Dagger
  (111210007, 'Shard (+7)', 11, 0, 102, 87, 100, 15, 45, 7000, 15000000, 125000, 0, 60, 0, 198, 0, 0, 0, 70, 7, 'POISON'),
  (111210008, 'Shard (+8)', 11, 0, 102, 93, 100, 15, 45, 7000, 75000000, 125000, 0, 60, 0, 204, 80, 0, 0, 0, 8, 'FLAME'),
  (111210009, 'Shard (+9)', 11, 0, 102, 103, 100, 15, 45, 7000, 350000000, 125000, 0, 60, 0, 210, 90, 0, 0, 0, 9, 'REBIRTH'),

  -- Raptor Serisi (+7, +8, +9) - Warrior Two-Handed Spear
  (156210007, 'Raptor (+7)', 52, 4, 101, 169, 150, 25, 160, 14000, 20000000, 180000, 0, 60, 210, 0, 70, 0, 0, 0, 7, 'FLAME'),
  (156210008, 'Raptor (+8)', 52, 4, 101, 181, 150, 25, 160, 14000, 95000000, 180000, 0, 60, 216, 0, 80, 0, 0, 0, 8, 'FLAME'),
  (156210009, 'Raptor (+9)', 52, 4, 101, 199, 150, 25, 160, 14000, 450000000, 180000, 0, 60, 222, 0, 90, 0, 0, 0, 9, 'REBIRTH'),

  -- Iron Bow (+8) & Mirage Dagger (+8) & Elixir Staff (+8)
  (168210008, 'Iron Bow (+8)', 70, 2, 102, 129, 140, 400, 75, 10000, 50000000, 90000, 0, 60, 0, 202, 0, 0, 80, 0, 8, 'LIGHTNING'),
  (111150008, 'Mirage Dagger (+8)', 11, 0, 102, 83, 100, 15, 40, 6500, 30000000, 80000, 0, 55, 0, 186, 0, 80, 0, 0, 8, 'GLACIER'),
  (181110008, 'Elixir Staff (+8)', 81, 4, 103, 76, 120, 20, 50, 8500, 45000000, 95000, 0, 60, 0, 0, 85, 0, 0, 0, 8, 'FLAME'),

  -- Zırhlar (Chitin Shell +8)
  (206001008, 'Warrior Chitin Shell Pauldron (+8)', 91, 5, 101, 0, 0, 0, 120, 12000, 40000000, 100000, 128, 65, 206, 0, 0, 0, 0, 0, 8, 'REBIRTH'),
  (246001008, 'Rogue Chitin Shell Pauldron (+8)', 91, 5, 102, 0, 0, 0, 90, 10000, 40000000, 100000, 108, 65, 0, 206, 0, 0, 0, 0, 8, 'REBIRTH'),

  -- Parşömenler ve İksirler (BUS, Trina, 720 HP Pot, 1920 MP Pot)
  (379021000, 'Blessed Upgrade Scroll', 255, 14, 0, 0, 0, 0, 1, 1, 2400000, 1200000, 0, 1, 0, 0, 0, 0, 0, 0, 1, 'NONE'),
  (700002000, 'Trinas Piece', 255, 14, 0, 0, 0, 0, 1, 1, 25000000, 1000000, 0, 1, 0, 0, 0, 0, 0, 0, 1, 'NONE'),
  (389014000, 'Water of Favors (720 HP)', 255, 14, 0, 0, 0, 0, 3, 1, 11000, 5500, 0, 1, 0, 0, 0, 0, 0, 0, 1, 'NONE'),
  (389020000, 'Potion of Soul (1920 MP)', 255, 14, 0, 0, 0, 0, 4, 1, 22000, 11000, 0, 1, 0, 0, 0, 0, 0, 0, 1, 'NONE')
ON DUPLICATE KEY UPDATE strName = VALUES(strName);

-- 2. MAGIC ANVIL (+1 -> +9) BUS YÜKSELTME ORANLARI
INSERT INTO ITEM_UPGRADE (nIndex, nNPCNum, FromGrade, ToGrade, nReqScrollNum, nReqNoah, nGenRate, nTrinaBonusRate) VALUES
  (1, 19001, 1, 2, 379021000, 240000, 10000, 0),
  (2, 19001, 2, 3, 379021000, 240000, 10000, 0),
  (3, 19001, 3, 4, 379021000, 240000, 7500, 2500),
  (4, 19001, 4, 5, 379021000, 240000, 5500, 2500),
  (5, 19001, 5, 6, 379021000, 240000, 4000, 2000),
  (6, 19001, 6, 7, 379021000, 240000, 2200, 1500),
  (7, 19001, 7, 8, 379021000, 240000, 800, 700),
  (8, 19001, 8, 9, 379021000, 240000, 250, 350)
ON DUPLICATE KEY UPDATE nGenRate = VALUES(nGenRate);

-- 3. KLASİK KO YETENEK (MAGIC) TABLOSU
INSERT INTO MAGIC (MagicNum, EnName, KrName, Description, Moral, SkillLevel, Msp, HP, CastTime, ReCastTime, SuccessRate, Type1, `Range`) VALUES
  (108505, 'Spike', 'Spike', 'Inflicts 400% damage with no fail', 7, 55, 200, 0, 0, 11000, 100, 1, 3.00),
  (108510, 'Thrust', 'Thrust', 'Inflicts 200% damage with no fail', 7, 35, 100, 0, 0, 10000, 100, 1, 3.00),
  (108515, 'Pierce', 'Pierce', 'Inflicts 100% damage with no fail', 7, 10, 50, 0, 0, 10000, 100, 1, 3.00),
  (106520, 'Hell Blade', 'Hell Blade', 'Inflicts 300% + 200 damage', 7, 70, 250, 0, 0, 1200, 100, 1, 3.20),
  (108705, 'Minor Healing', 'Minor Healing', 'Restores 60 HP instantly', 1, 5, 15, 0, 0, 250, 100, 3, 0.00),
  (490014, 'Water of Favors', 'HP Potion 720', 'Restores 720 HP', 1, 1, 0, 0, 0, 2000, 100, 3, 0.00),
  (490020, 'Potion of Soul', 'MP Potion 1920', 'Restores 1920 MP', 1, 1, 0, 0, 0, 1500, 100, 3, 0.00)
ON DUPLICATE KEY UPDATE EnName = VALUES(EnName);

INSERT INTO MAGIC_TYPE1 (iNum, Name, HitRate, Hit, AddDamage, ComboType) VALUES
  (108505, 'Spike', 100, 400, 0, 1),
  (108510, 'Thrust', 100, 200, 0, 1),
  (108515, 'Pierce', 100, 100, 0, 1),
  (106520, 'Hell Blade', 100, 300, 200, 1)
ON DUPLICATE KEY UPDATE Hit = VALUES(Hit);

INSERT INTO MAGIC_TYPE3 (iNum, Name, DirectType, FirstDamage, EndDamage, TimeDamage, Duration, Attribute) VALUES
  (108705, 'Minor Healing', 1, 60, 0, 0, 0, 0),
  (490014, 'Water of Favors', 1, 720, 0, 0, 0, 0),
  (490020, 'Potion of Soul', 2, 1920, 0, 0, 0, 0)
ON DUPLICATE KEY UPDATE FirstDamage = VALUES(FirstDamage);

-- 4. MORADON ARENA K_NPCPOS DOĞMA NOKTALARI
INSERT INTO K_NPCPOS (SpawnId, ZoneID, NpcID, strName, Nation, ActType, PosX, PosZ, MaxHp, RegTime) VALUES
  (1, 21, 9001, 'Karus Mankeni', 1, 1, 10.00, 8.00, 5000, 5),
  (2, 21, 9002, 'Karus Mankeni', 1, 1, -12.00, 6.00, 5000, 5),
  (3, 21, 9003, 'El Morad Mankeni', 2, 1, 8.00, -10.00, 5000, 5),
  (4, 21, 9004, 'El Morad Mankeni', 2, 1, -9.00, -12.00, 5000, 5),
  (5, 21, 19001, '[Blacksmith] Heppa & Magic Anvil', 0, 3, 0.00, -16.00, 99999, 1)
ON DUPLICATE KEY UPDATE strName = VALUES(strName);
