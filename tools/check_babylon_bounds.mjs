import { NullEngine, Scene, SceneLoader } from "@babylonjs/core";
import "@babylonjs/loaders/glTF/index.js";
import fs from "fs";
import path from "path";

const engine = new NullEngine();
const scene = new Scene(engine);

async function checkModel(file) {
  const fullPath = path.resolve("client/public/models/characters", file);
  const data = fs.readFileSync(fullPath);
  const base64 = "data:base64," + data.toString("base64");

  const container = await SceneLoader.LoadAssetContainerAsync("", base64, scene, undefined, ".glb");
  const inst = container.instantiateModelsToScene();
  
  console.log("=== Model:", file, "===");
  console.log("Root nodes count:", inst.rootNodes.length);
  for (const rn of inst.rootNodes) {
    console.log(" Root node name:", rn.name, "pos:", rn.position.toString(), "rot:", rn.rotation?.toString(), "scaling:", rn.scaling.toString());
  }
  
  let minY = Infinity, maxY = -Infinity;
  for (const m of scene.meshes) {
    if (m.name.includes(file) || inst.rootNodes.some(rn => m.isDescendantOf(rn) || m === rn)) {
      m.computeWorldMatrix(true);
      m.refreshBoundingInfo();
      const bb = m.getBoundingInfo().boundingBox;
      console.log(` Mesh ${m.name}: minWorld=${bb.minimumWorld.toString()}, maxWorld=${bb.maximumWorld.toString()}`);
      minY = Math.min(minY, bb.minimumWorld.y);
      maxY = Math.max(maxY, bb.maximumWorld.y);
    }
  }
  console.log(`OVERALL BOUNDS for ${file}: Y=[${minY}, ${maxY}] (height: ${maxY - minY})`);
}

async function main() {
  await checkModel("rogue.glb");
  await checkModel("monarch.glb");
  await checkModel("adventurer.glb");
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
