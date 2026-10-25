import fs from "fs";

function checkRotations(filePath) {
  const buf = fs.readFileSync(filePath);
  const jsonChunkLen = buf.readUInt32LE(12);
  const jsonStr = buf.toString("utf8", 20, 20 + jsonChunkLen);
  const gltf = JSON.parse(jsonStr);
  console.log("=== " + filePath + " ===");
  gltf.nodes.forEach((n, idx) => {
    if (n.rotation || idx < 10) {
      console.log(`Node ${idx} (${n.name}): rot=${JSON.stringify(n.rotation)}, t=${JSON.stringify(n.translation)}, s=${JSON.stringify(n.scale)}`);
    }
  });
}

checkRotations("y:/GDrive/Projeller/TRWEBKO/client/public/models/characters/adventurer.glb");
checkRotations("y:/GDrive/Projeller/TRWEBKO/client/public/models/characters/rogue.glb");
