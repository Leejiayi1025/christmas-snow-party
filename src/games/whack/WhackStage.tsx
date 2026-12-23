import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { Mascot, NameTag, type MascotAnim, type MascotVariant } from '../../three/Mascot';
import { GiftBox, NightSky, PineTree, Snowfall } from '../../three/props';
import { FrontCamera, SnowPodium } from '../../three/stage';
import { glowTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import type { WhackFxKind, WhackSpawnKind } from './engine';

export const BOARD_Y = -0.15;
export const HOLE_STEP = 1.0;
export const BOARD_SIZE = 3.5;
const PARTICLE_POOL = 44;
const WAVE_POOL = 4;

export function holePos(hole: number): { x: number; y: number } {
  const row = Math.floor(hole / 3);
  const col = hole % 3;
  return { x: (col - 1) * HOLE_STEP, y: (1 - row) * HOLE_STEP };
}

/* ─────────────── 3D models: reindeer / golden reindeer / snowman bomb ─────────────── */

function SnowmanBomb() {
  return (
    <group>
      {/* snow body + head */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <sphereGeometry args={[0.25, 16, 12]} />
        <meshStandardMaterial color="#f4f8ff" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.45, 0.02]} castShadow>
        <sphereGeometry args={[0.18, 16, 12]} />
        <meshStandardMaterial color="#f8fbff" roughness={0.85} />
      </mesh>
      {/* charcoal buttons */}
      {[0.26, 0.16].map((y) => (
        <mesh key={y} position={[0, y, 0.235]} scale={[1, 1, 0.6]}>
          <sphereGeometry args={[0.032, 8, 6]} />
          <meshStandardMaterial color="#1a2033" roughness={0.4} />
        </mesh>
      ))}
      {/* angry eyes + brows */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.068, 0.49, 0.185]}>
            <sphereGeometry args={[0.028, 8, 6]} />
            <meshStandardMaterial color="#ff3b3b" emissive="#ff2d2d" emissiveIntensity={1.3} toneMapped={false} />
          </mesh>
          <mesh position={[s * 0.072, 0.535, 0.19]} rotation={[0, 0, -s * 0.5]}>
            <boxGeometry args={[0.09, 0.022, 0.02]} />
            <meshStandardMaterial color="#1a2033" roughness={0.4} />
          </mesh>
        </group>
      ))}
      {/* carrot nose */}
      <mesh position={[0, 0.445, 0.25]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.045, 0.2, 8]} />
        <meshStandardMaterial color="#ff8a2b" roughness={0.55} />
      </mesh>
      {/* top hat */}
      <mesh position={[0, 0.635, 0.01]}>
        <cylinderGeometry args={[0.2, 0.2, 0.035, 14]} />
        <meshStandardMaterial color="#161d33" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.72, 0.01]}>
        <cylinderGeometry args={[0.115, 0.13, 0.19, 12]} />
        <meshStandardMaterial color="#1f2947" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.655, 0.01]}>
        <cylinderGeometry args={[0.135, 0.135, 0.04, 12]} />
        <meshStandardMaterial color="#ffd36b" emissive="#ffae2b" emissiveIntensity={0.5} roughness={0.4} metalness={0.3} />
      </mesh>
      {/* sizzling fuse */}
      <mesh position={[0.09, 0.86, 0.01]} rotation={[0, 0, -0.55]}>
        <cylinderGeometry args={[0.014, 0.018, 0.14, 6]} />
        <meshStandardMaterial color="#3a2a1c" roughness={0.8} />
      </mesh>
      <mesh position={[0.145, 0.91, 0.01]}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshStandardMaterial color="#ffe08a" emissive="#ff8a2b" emissiveIntensity={2.2} roughness={0.3} toneMapped={false} />
      </mesh>
    </group>
  );
}

export function ReindeerModel({ kind }: { kind: WhackSpawnKind }) {
  if (kind === 'bomb') return <SnowmanBomb />;
  const gold = kind === 'gold';
  const fur = gold ? '#ffd76a' : '#f8fbff';
  const furRough = gold ? 0.32 : 0.86;
  const furMetal = gold ? 0.45 : 0.04;
  const furEm = gold ? '#ffae2b' : '#000000';
  const furEmI = gold ? 0.4 : 0;
  const scarf = gold ? '#8b5cf6' : '#e8453c';
  const ear = gold ? '#ffcf5c' : '#e9f2ff';
  const antler = gold ? '#b86a1a' : '#8a5a2b';
  return (
    <group>
      {/* snowball body */}
      <mesh position={[0, 0.21, 0]} scale={[0.94, 1, 0.84]} castShadow>
        <sphereGeometry args={[0.24, 16, 12]} />
        <meshStandardMaterial color={fur} roughness={furRough} metalness={furMetal} emissive={furEm} emissiveIntensity={furEmI} />
      </mesh>
      {/* paws */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.15, 0.07, 0.13]} scale={[1, 0.8, 1.15]} castShadow>
          <sphereGeometry args={[0.075, 10, 8]} />
          <meshStandardMaterial color={fur} roughness={furRough} metalness={furMetal} emissive={furEm} emissiveIntensity={furEmI} />
        </mesh>
      ))}
      {/* scarf */}
      <mesh position={[0, 0.31, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.155, 0.046, 8, 20]} />
        <meshStandardMaterial color={scarf} roughness={0.6} />
      </mesh>
      <mesh position={[0.13, 0.22, 0.15]} rotation={[0.18, 0, 0.28]}>
        <boxGeometry args={[0.075, 0.19, 0.035]} />
        <meshStandardMaterial color={gold ? '#a78bfa' : '#ff6b5e'} roughness={0.6} />
      </mesh>
      {/* head */}
      <mesh position={[0, 0.44, 0.06]} castShadow>
        <sphereGeometry args={[0.185, 16, 12]} />
        <meshStandardMaterial color={fur} roughness={furRough} metalness={furMetal} emissive={furEm} emissiveIntensity={furEmI} />
      </mesh>
      {/* snout + red nose */}
      <mesh position={[0, 0.385, 0.2]} scale={[1, 0.82, 0.9]}>
        <sphereGeometry args={[0.095, 12, 10]} />
        <meshStandardMaterial color="#fff3e2" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.405, 0.285]}>
        <sphereGeometry args={[0.052, 10, 8]} />
        <meshStandardMaterial color="#ff4450" emissive="#ff2d3a" emissiveIntensity={1.5} roughness={0.3} toneMapped={false} />
      </mesh>
      {/* eyes */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.075, 0.49, 0.2]}>
          <sphereGeometry args={[0.028, 8, 6]} />
          <meshStandardMaterial color="#1a2033" roughness={0.25} />
        </mesh>
      ))}
      {/* ears */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.19, 0.53, 0.04]} rotation={[0, 0, -s * 0.75]} scale={[1, 0.55, 0.5]}>
          <sphereGeometry args={[0.08, 10, 8]} />
          <meshStandardMaterial color={ear} roughness={furRough} metalness={furMetal} emissive={furEm} emissiveIntensity={furEmI} />
        </mesh>
      ))}
      {/* antlers */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.1, 0.58, 0.02]} rotation={[0, 0, -s * 0.4]}>
          <mesh position={[0, 0.08, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.032, 0.2, 6]} />
            <meshStandardMaterial color={antler} roughness={0.72} metalness={gold ? 0.4 : 0} />
          </mesh>
          <mesh position={[s * 0.055, 0.12, 0]} rotation={[0, 0, -s * 0.95]}>
            <cylinderGeometry args={[0.018, 0.024, 0.13, 6]} />
            <meshStandardMaterial color={antler} roughness={0.72} metalness={gold ? 0.4 : 0} />
          </mesh>
          <mesh position={[-s * 0.04, 0.16, 0]} rotation={[0, 0, s * 0.85]}>
            <cylinderGeometry args={[0.016, 0.022, 0.11, 6]} />
            <meshStandardMaterial color={antler} roughness={0.72} metalness={gold ? 0.4 : 0} />
          </mesh>
        </group>
      ))}
      {gold && (
        <mesh position={[0, 0.74, 0.02]} rotation={[0, 0, 0.2]}>
          <octahedronGeometry args={[0.09, 0]} />
          <meshStandardMaterial color="#fff4c2" emissive="#ffd36b" emissiveIntensity={1.5} roughness={0.2} metalness={0.5} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/* ─────────────── board + real-time hit FX ─────────────── */

interface ParticleSlot {
  start: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  dur: number;
  color: string;
}
const NO_PARTICLE: ParticleSlot = { start: -1e9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, dur: 0.5, color: '#fff' };

interface WaveSlot {
  start: number;
  x: number;
  y: number;
  color: string;
  power: number;
}
const NO_WAVE: WaveSlot = { start: -1e9, x: 0, y: 0, color: '#fff', power: 1 };

const FX_COLORS: Record<string, string[]> = {
  hit: ['#ffffff', '#e8f4ff', '#cfe6ff', '#fff3c4'],
  gold: ['#ffe08a', '#ffd36b', '#fff4c2', '#ffffff'],
  bomb: ['#ff8a5c', '#ffd36b', '#ff5a5f', '#ffffff'],
};

function WhackBoard({
  activeHole,
  activeKind,
  spawnKey,
  fxApiRef,
}: {
  activeHole: number | null;
  activeKind: WhackSpawnKind | null;
  spawnKey: number;
  fxApiRef: MutableRefObject<((kind: WhackFxKind, hole: number) => void) | null>;
}) {
  const glowTex = useMemo(() => glowTexture(), []);
  const shakeRef = useRef<THREE.Group>(null);
  const activeRef = useRef<THREE.Group>(null);
  const koRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.Sprite>(null);
  const particleRefs = useRef<Array<THREE.Sprite | null>>([]);
  const waveRefs = useRef<Array<THREE.Mesh | null>>([]);
  const particles = useRef<ParticleSlot[]>(Array.from({ length: PARTICLE_POOL }, () => ({ ...NO_PARTICLE })));
  const waves = useRef<WaveSlot[]>(Array.from({ length: WAVE_POOL }, () => ({ ...NO_WAVE })));
  const particleCursor = useRef(0);
  const waveCursor = useRef(0);
  const spawnAt = useRef(0);
  const ko = useRef({ hole: -1, at: -1e9, kind: 'deer' as WhackSpawnKind });
  const shake = useRef({ at: -1e9, power: 0 });
  const [koKind, setKoKind] = useState<WhackSpawnKind>('deer');

  useEffect(() => {
    if (activeHole !== null) spawnAt.current = performance.now();
  }, [spawnKey, activeHole]);

  // register the FX trigger used by the engine callback
  fxApiRef.current = (kind, hole) => {
    if (hole < 0 || hole > 8) return;
    const now = performance.now();
    const { x, y } = holePos(hole);
    if (kind === 'hit' || kind === 'gold' || kind === 'bomb') {
      ko.current = { hole, at: now, kind: kind === 'hit' ? 'deer' : kind };
      setKoKind(kind === 'hit' ? 'deer' : kind);
      const colors = FX_COLORS[kind];
      const n = kind === 'bomb' ? 24 : kind === 'gold' ? 18 : 14;
      for (let i = 0; i < n; i += 1) {
        const slot = particleCursor.current % PARTICLE_POOL;
        particleCursor.current += 1;
        const ang = Math.random() * Math.PI * 2;
        const sp = (kind === 'bomb' ? 1.6 : 1.1) + Math.random() * (kind === 'bomb' ? 1.8 : 1.3);
        particles.current[slot] = {
          start: now,
          x: x + (Math.random() - 0.5) * 0.2,
          y: y + 0.12 + (Math.random() - 0.5) * 0.16,
          z: 0.42,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp * 0.8 + 0.7,
          vz: 0.4 + Math.random() * 0.8,
          size: (kind === 'bomb' ? 0.22 : 0.17) + Math.random() * 0.16,
          dur: 0.42 + Math.random() * 0.32,
          color: colors[Math.floor(Math.random() * colors.length)],
        };
      }
      const wave = waveCursor.current % WAVE_POOL;
      waveCursor.current += 1;
      waves.current[wave] = {
        start: now,
        x,
        y: y + 0.1,
        color: kind === 'bomb' ? '#ff7a5c' : kind === 'gold' ? '#ffe08a' : '#ffffff',
        power: kind === 'bomb' ? 1.45 : 1,
      };
      shake.current = { at: now, power: kind === 'bomb' ? 0.16 : 0.075 };
    } else if (kind === 'wrong') {
      shake.current = { at: now, power: 0.03 };
    }
  };

  useFrame(({ clock }) => {
    const now = performance.now();
    const t = clock.elapsedTime;

    // board shake
    const sh = shakeRef.current;
    if (sh) {
      const age = (now - shake.current.at) / 1000;
      const amp = age >= 0 && age < 0.34 ? shake.current.power * (1 - age / 0.34) : 0;
      sh.position.set((Math.random() - 0.5) * amp, BOARD_Y + (Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp * 0.5);
      sh.rotation.z = (Math.random() - 0.5) * amp * 0.35;
    }

    // active target pop / wiggle
    const ag = activeRef.current;
    const glow = glowRef.current;
    if (ag && activeHole !== null && activeKind) {
      const { x, y } = holePos(activeHole);
      const age = (now - spawnAt.current) / 1000;
      const p = Math.max(0, Math.min(1, age / 0.22));
      const back = 1 + 2.4 * Math.pow(p - 1, 3) + 1.4 * Math.pow(p - 1, 2);
      const bomb = activeKind === 'bomb';
      const gold = activeKind === 'gold';
      ag.visible = true;
      ag.position.set(x, y - 0.42 + 0.5 * back + Math.sin(t * (bomb ? 11 : 5.6)) * (bomb ? 0.016 : 0.026), 0.34);
      ag.scale.setScalar((gold ? 0.96 : 0.92) * (0.68 + 0.32 * p));
      if (bomb) {
        ag.rotation.z = Math.sin(t * 26) * 0.12;
        ag.rotation.y = Math.sin(t * 9) * 0.18;
      } else {
        ag.rotation.z = Math.sin(t * 3.4) * 0.07;
        ag.rotation.y = Math.sin(t * 2.3 + activeHole) * 0.14;
      }
    }
    if (glow && activeHole !== null && activeKind) {
      const { x, y } = holePos(activeHole);
      const bomb = activeKind === 'bomb';
      const gold = activeKind === 'gold';
      glow.visible = true;
      glow.position.set(x, y + 0.2, 0.28);
      glow.scale.setScalar((bomb ? 1.75 : gold ? 1.7 : 1.45) + Math.sin(t * 5.2) * 0.12);
      const mat = glow.material as THREE.SpriteMaterial;
      mat.color.set(bomb ? '#ff6b5e' : gold ? '#ffe08a' : '#ffd36b');
      mat.opacity = (bomb ? 0.52 : 0.38) + Math.sin(t * (bomb ? 12 : 4.4)) * 0.1;
    } else if (glow) {
      glow.visible = false;
    }

    // knocked-out target: squash + spin + drop back into the hole
    const kg = koRef.current;
    if (kg) {
      const age = (now - ko.current.at) / 1000;
      if (age >= 0 && age < 0.3) {
        const k = age / 0.3;
        const { x, y } = holePos(ko.current.hole);
        kg.visible = true;
        kg.position.set(x, y - 0.1 - k * 0.42, 0.36);
        kg.rotation.z = k * 3.2;
        kg.rotation.y = k * 2.4;
        kg.scale.set(1 + 0.5 * Math.sin(k * Math.PI), 1 - 0.55 * Math.sin(k * Math.PI), 1);
      } else {
        kg.visible = false;
      }
    }

    // snow / gold / explosion particles
    for (let i = 0; i < PARTICLE_POOL; i += 1) {
      const sp = particleRefs.current[i];
      const ps = particles.current[i];
      if (!sp) continue;
      const age = (now - ps.start) / 1000;
      if (age < 0 || age >= ps.dur) {
        sp.visible = false;
        continue;
      }
      const k = age / ps.dur;
      sp.visible = true;
      sp.position.set(ps.x + ps.vx * age, ps.y + ps.vy * age - 3.4 * age * age, ps.z + ps.vz * age);
      const sc = ps.size * (1.15 - k * 0.55);
      sp.scale.set(sc, sc, 1);
      const mat = sp.material as THREE.SpriteMaterial;
      mat.color.set(ps.color);
      mat.opacity = (1 - k) * 0.95;
      mat.rotation += 0.05;
    }

    // shockwave rings
    for (let i = 0; i < WAVE_POOL; i += 1) {
      const mesh = waveRefs.current[i];
      const ws = waves.current[i];
      if (!mesh) continue;
      const age = (now - ws.start) / 1000;
      if (age < 0 || age >= 0.4) {
        mesh.visible = false;
        continue;
      }
      const k = age / 0.4;
      mesh.visible = true;
      mesh.position.set(ws.x, ws.y, 0.44);
      const sc = (0.7 + k * 3.4) * ws.power;
      mesh.scale.set(sc, sc, 1);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.set(ws.color);
      mat.opacity = (1 - k) * 0.85;
    }
  });

  const holes: Array<[number, number]> = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) holes.push([(col - 1) * HOLE_STEP, (1 - row) * HOLE_STEP]);
  }

  return (
    <group ref={shakeRef} position={[0, BOARD_Y, 0]}>
      <RoundedBox args={[BOARD_SIZE + 0.2, BOARD_SIZE + 0.2, 0.18]} radius={0.28} smoothness={4} position={[0, 0, -0.17]} castShadow receiveShadow>
        <meshStandardMaterial color="#8fb4e6" roughness={0.72} />
      </RoundedBox>
      <RoundedBox args={[BOARD_SIZE, BOARD_SIZE, 0.3]} radius={0.24} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial color="#eef5ff" roughness={0.88} />
      </RoundedBox>
      {holes.map(([x, y], i) => (
        <group key={i} position={[x, y, 0.15]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.37, 0.37, 0.06, 28]} />
            <meshStandardMaterial color="#152a52" roughness={0.65} />
          </mesh>
          <mesh position={[0, 0, 0.015]}>
            <torusGeometry args={[0.395, 0.075, 10, 30]} />
            <meshStandardMaterial color="#ffffff" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0, 0.036]}>
            <torusGeometry args={[0.325, 0.022, 8, 26]} />
            <meshStandardMaterial color="#33558f" roughness={0.6} />
          </mesh>
        </group>
      ))}

      <sprite ref={glowRef} position={[0, 0, 0.3]} visible={false} scale={[1.5, 1.5, 1]} renderOrder={6}>
        <spriteMaterial map={glowTex} color="#ffd36b" transparent opacity={0.38} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>

      {/* live target */}
      {activeHole !== null && activeKind && (
        <group ref={activeRef} position={[0, 0, 0.34]} visible={false}>
          <ReindeerModel kind={activeKind} />
        </group>
      )}

      {/* knocks out with squash + spin as soon as it is hit */}
      <group ref={koRef} position={[0, 0, 0.36]} visible={false}>
        <ReindeerModel kind={koKind} />
      </group>

      {/* shockwaves */}
      {Array.from({ length: WAVE_POOL }, (_, i) => (
        <mesh
          key={`w${i}`}
          visible={false}
          ref={(node) => {
            waveRefs.current[i] = node;
          }}
          renderOrder={9}
        >
          <ringGeometry args={[0.26, 0.34, 30]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* burst particles */}
      {Array.from({ length: PARTICLE_POOL }, (_, i) => (
        <sprite
          key={`p${i}`}
          visible={false}
          ref={(node) => {
            particleRefs.current[i] = node;
          }}
          renderOrder={10}
        >
          <spriteMaterial map={glowTex} color="#ffffff" transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}

/* ─────────────── full 3D stage ─────────────── */

export function WhackStage({
  myVariant,
  oppVariant,
  myName,
  oppName,
  halfH,
  activeHole,
  activeKind,
  spawnKey,
  cheerKey,
  fxApiRef,
}: {
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  myName: string;
  oppName: string;
  halfH: number;
  activeHole: number | null;
  activeKind: WhackSpawnKind | null;
  spawnKey: number;
  cheerKey: number;
  fxApiRef: MutableRefObject<((kind: WhackFxKind, hole: number) => void) | null>;
}) {
  const myAnim = useRef<MascotAnim>({});
  const oppAnim = useRef<MascotAnim>({});

  useEffect(() => {
    if (cheerKey > 0) {
      const now = performance.now();
      myAnim.current.cheerAt = now;
      oppAnim.current.cheerAt = now;
    }
  }, [cheerKey]);

  return (
    <>
      <FrontCamera halfH={halfH} fov={30} center={[0, 0]} />
      <NightSky radius={70} moonPosition={[5.6, 4.4, -28]} />
      <hemisphereLight args={['#c4dcff', '#23335a', 1.0]} />
      <ambientLight intensity={0.22} color="#ffd9b5" />
      <directionalLight
        position={[-5, 11, 8]}
        intensity={2.0}
        color="#fff1dc"
        castShadow
        shadow-mapSize-width={quality.shadowMap}
        shadow-mapSize-height={quality.shadowMap}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={7}
        shadow-camera-bottom={-5}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[6, 5, -8]} intensity={0.9} color="#74adff" />
      <pointLight position={[0, 2.6, 3]} intensity={34} distance={11} decay={2} color="#ffcf8a" />

      <SnowPodium radius={2.9} rimRadius={2.78} y={-2.2} />

      <PineTree position={[-2.7, -1.9, -2.6]} height={3.6} radius={1.0} star lights={14} />
      <PineTree position={[2.7, -1.9, -2.6]} height={3.2} radius={0.92} lights={12} />
      <PineTree position={[1.9, -1.9, -3.4]} height={2.6} radius={0.78} />

      <GiftBox position={[-2.05, -1.9, -0.7]} size={0.55} color="#e8453c" ribbon="#ffd36b" rotation={0.3} />
      <GiftBox position={[2.1, -1.9, -0.6]} size={0.48} color="#27d18b" ribbon="#fff6ea" rotation={-0.4} />

      {/* mascots peeking from behind the snowy board */}
      <group position={[-1.08, 0.92, -1.3]} rotation={[0, 0.22, 0]}>
        <Mascot variant={myVariant} animRef={myAnim} scale={0.7} />
        <NameTag name={myName} color={myVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 1.95, 0]} width={1.35} />
      </group>
      <group position={[1.08, 0.92, -1.3]} rotation={[0, -0.22, 0]}>
        <Mascot variant={oppVariant} animRef={oppAnim} scale={0.7} />
        <NameTag name={oppName} color={oppVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 1.95, 0]} width={1.35} />
      </group>

      <WhackBoard activeHole={activeHole} activeKind={activeKind} spawnKey={spawnKey} fxApiRef={fxApiRef} />

      <Snowfall count={quality.coarse ? 70 : 120} area={[13, 8, 8]} center={[0, 1.5, 0]} speed={1.2} size={0.075} />
      <fog attach="fog" args={['#0c2042', 16, 40]} />
    </>
  );
}
