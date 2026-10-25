import { NullEngine, Scene, SceneLoader } from "@babylonjs/core";
import "@babylonjs/loaders/glTF/index.js";
import fs from "fs";
import path from "path";

const engine = new NullEngine();
const scene = new Scene(engine);

async function testAnimation(file) {
  const fullPath = path.resolve("client/public/models/characters", file);
  const data = fs.readFileSync(fullPath);
  const base64 = "data:base64," + data.toString("base64");

  const container = await SceneLoader.LoadAssetContainerAsync("", base64, scene, undefined, ".glb");
  const inst = container.instantiateModelsToScene();

  console.log("=== " + file + " ===");
  console.log("Animation groups count:", inst.animationGroups.length);
  inst.animationGroups.forEach(ag => console.log(" AG name:", ag.name));

  // play first animation or Idle
  const idle = inst.animationGroups.find(ag => ag.name.toLowerCase().includes("idle")) || inst.animationGroups[0];
  if (idle) {
    idle.play(true);
    idle.goToFrame(0);
  }

  // evaluate skeleton bones
  console.log("Skeletons count:", inst.skeletons.length);
  for (const sk of inst.skeletons) {
    console.log("Skeleton:", sk.name, "bones count:", sk.bones.length);
    for (const b of sk.bones) {
      if (b.name.includes("Foot") || b.name.includes("Root") || b.name.includes("Hips") || b.name.includes("Head")) {
        const wp = b.getAbsolutePosition();
        console.log(`  Bone ${b.name}: absPos=${wp.toString()}`);
      }
    }
  }
}

async function main() {
  await testAnimation("monarch.glb");
  await testAnimation("rogue.glb");
  await testAnimation("adventurer.glb");
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
