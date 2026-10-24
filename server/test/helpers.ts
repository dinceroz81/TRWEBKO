import { CharacterClass, Nation, PlayerPublicState, ServerPacket } from "@trwebko/shared";
import type { CombatHost } from "../src/combat.js";

export function makePlayer(id: string, over: Partial<PlayerPublicState> = {}): PlayerPublicState {
  return {
    id,
    name: id,
    nation: Nation.KARUS,
    charClass: CharacterClass.WARRIOR,
    position: { x: 0, y: 0, z: 0 },
    rotationY: 0,
    hp: 5000,
    maxHp: 5000,
    mp: 1000,
    maxMp: 1000,
    dead: false,
    targetId: null,
    ...over,
  };
}

export function makeHost(entities: PlayerPublicState[]) {
  const broadcasts: ServerPacket[] = [];
  const replies: ServerPacket[] = [];
  const respawns: PlayerPublicState[] = [];
  const host: CombatHost = {
    find: (id) => entities.find((e) => e.id === id),
    broadcast: (p) => broadcasts.push(p),
    reply: (p) => replies.push(p),
    onRespawn: (e) => respawns.push(e),
  };
  return { host, broadcasts, replies, respawns };
}

/** Düşmanı hedef alan saldırgan + düşman çifti (menzil içinde). */
export function duel(attackerOver: Partial<PlayerPublicState> = {}, victimOver: Partial<PlayerPublicState> = {}) {
  const victim = makePlayer("victim", { nation: Nation.EL_MORAD, position: { x: 0, y: 0, z: 3 }, ...victimOver });
  const attacker = makePlayer("attacker", { targetId: "victim", ...attackerOver });
  return { attacker, victim, ...makeHost([attacker, victim]) };
}

export const lastReply = (replies: ServerPacket[]) => replies[replies.length - 1] as any;
