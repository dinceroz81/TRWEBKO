import { NullEngine, Scene, SceneLoader, TransformNode, Vector3, Mesh, ArcRotateCamera } from "@babylonjs/core";
import "@babylonjs/loaders/glTF/index.js";
import fs from "fs";
import path from "path";

const engine = new NullEngine();
const scene = new Scene(engine);
new ArcRotateCamera("cam", 0, 0, 10, Vector3.Zero(), scene);

async function testActualPipeline(file, targetHeight, nativeSkinnedHeight, rotYOffset) {
  const fullPath = path.resolve("client/public/models/characters", file);
  const data = fs.readFileSync(fullPath);
  const base64 = "data:base64," + data.toString("base64");

  const container = await SceneLoader.LoadAssetContainerAsync("", base64, scene, undefined, ".glb");
  const instantiated = container.instantiateModelsToScene(
    (name) => `test_${name}`,
    false
  );

  const root = new TransformNode("player_root", scene);
  root.position.set(10, 0, 10); // Player at ground Y = 0

  const pivot = new TransformNode("glbPivot_test", scene);
  pivot.parent = root;

  const modelNode = new TransformNode("glbModel_test", scene);
  modelNode.parent = pivot;

  for (const rn of instantiated.rootNodes) {
    rn.parent = modelNode;
  }

  // normalizeBounds:
  const scale = targetHeight / nativeSkinnedHeight;
  modelNode.scaling.setAll(scale);
  modelNode.rotation.y = rotYOffset;
  modelNode.position.set(0, 0, 0);

  // Play animation
  const idle = instantiated.animationGroups.find(ag => ag.name.toLowerCase().includes("idle")) || instantiated.animationGroups[0];
  if (idle) {
    idle.play(true);
    idle.goToFrame(0);
  }

  scene.render();

  console.log(`=== Pipeline test: ${file} ===`);
  console.log(`root.position: ${root.position.toString()}`);
  console.log(`modelNode.scaling: ${modelNode.scaling.toString()}`);

  let minY = Infinity, maxY = -Infinity;
  for (const m of scene.meshes) {
    if (m.name.startsWith("test_")) {
      m.computeWorldMatrix(true);
      m.refreshBoundingInfo(true);
      const bb = m.getBoundingInfo().boundingBox;
      console.log(`  Mesh ${m.name}: Y range=[${bb.minimumWorld.y.toFixed(3)}, ${bb.maximumWorld.y.toFixed(3)}]`);
      minY = Math.min(minY, bb.minimumWorld.y);
      maxY = Math.max(maxY, bb.maximumWorld.y);
    }
  }

  console.log(`RESULT: Overall Y range for ${file}: [${minY.toFixed(3)}, ${maxY.toFixed(3)}]`);
  console.log(`Ground is at Y = 0. Feet are at Y = ${minY.toFixed(3)}! Head is at Y = ${maxY.toFixed(3)}!`);
  if (minY < -0.1) {
    console.log(`--> CHARACTER IS UNDERGROUND BY ${(-minY).toFixed(3)} METERS!`);
  }
}

async function main() {
  await testActualPipeline("rogue.glb", 1.88, 2.75, 0);
  await testActualPipeline("monarch.glb", 1.95, 1.88, 0);
  await testActualPipeline("adventurer.glb", 1.9, 1.83, 0);
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
