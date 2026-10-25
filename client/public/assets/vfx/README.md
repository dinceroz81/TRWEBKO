# VFX dokuları

`manifest.json` içindeki `textures` listesine eklenen PNG'ler (flame, smoke, spark, star, glow, ring, slash, beam, rune)
prosedürel yedek dokuların yerine kullanılır. Dosya/ manifest yoksa `client/src/vfx/ParticleFactory.ts` içindeki
`DynamicTexture` yedekleri çalışır. Örnek: `{ "textures": ["flame.png", "smoke.png"] }`.
