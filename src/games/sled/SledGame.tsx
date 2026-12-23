import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../../lib/audio';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { clamp } from '../../lib/prng';
import type { MascotVariant } from '../../three/Mascot';
import { Mascot, type MascotAnim } from '../../three/Mascot';
import { Glow, NightSky, Snowfall } from '../../three/props';
import { glowTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import { LANE_X, SLED_MAX_DIST, SLED_LEVELS, SledEngine, VISIBLE_AHEAD, type SledHudState, type SledLevelResult, type SledRow } from './engine';

const SLED_Z = 1.9;
const TREE_POOL = 20;
const SNOWMAN_POOL = 10;
const GIFT_POOL = 10;
const GOLD_GIFT_POOL = 4;
const ICE_POOL = 14;
const ARCH_POOL = 4;
const DASH_POOL = 26;
const SPRAY_POOL = 10;
const BULB_COLORS = ['#ff5a5f', '#ffd36b', '#27d18b', '#6fc3ff', '#ff8fd0', '#ffb043'];

interface SpraySlot {
  start: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  dur: number;
  size: number;
}
const NO_SPRAY: SpraySlot = { start: -1e9, x: 0, z: 0, vx: 0, vz: 0, dur: 0.4, size: 1 };

/** Lightweight pooled pine for the track (far fewer meshes than the lobby tree). */
function TrackTree() {
  return (
    <group>
      <mesh position={[0, 0.72, 0]} castShadow>
        <coneGeometry args={[0.64, 1.2, 7]} />
        <meshStandardMaterial color="#1b6b52" roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0, 1.44, 0]} castShadow>
        <coneGeometry args={[0.48, 0.95, 7]} />
        <meshStandardMaterial color="#258a67" roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0, 1.94, 0]}>
        <coneGeometry args={[0.24, 0.4, 7]} />
        <meshStandardMaterial color="#eef5ff" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.1, 0.14, 0.3, 6]} />
        <meshStandardMaterial color="#5b3a26" roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

function TrackSnowman() {
  return (
    <group>
      <mesh position={[0, 0.42, 0]} castShadow>
        <sphereGeometry args={[0.44, 12, 10]} />
        <meshStandardMaterial color="#f2f7ff" roughness={0.88} />
      </mesh>
      <mesh position={[0, 1.0, 0]} castShadow>
        <sphereGeometry args={[0.31, 12, 10]} />
        <meshStandardMaterial color="#f7faff" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.98, 0.34]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.06, 0.28, 6]} />
        <meshStandardMaterial color="#ff8a2b" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.32, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.28, 8]} />
        <meshStandardMaterial color="#1b2c52" roughness={0.6} />
      </mesh>
    </group>
  );
}

function TrackGift({ gold = false }: { gold?: boolean }) {
  const body = gold ? '#f6b23c' : '#e8453c';
  const ribbon = gold ? '#fff4c2' : '#ffd36b';
  const glow = gold ? '#ffe08a' : '#ffb02e';
  return (
    <group>
      <mesh position={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.72, 0.72, 0.72]} />
        <meshStandardMaterial color={body} roughness={0.4} metalness={gold ? 0.55 : 0.1} emissive={glow} emissiveIntensity={gold ? 0.55 : 0.15} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[0.76, 0.76, 0.14]} />
        <meshStandardMaterial color={ribbon} emissive={glow} emissiveIntensity={0.45} roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[0.14, 0.76, 0.76]} />
        <meshStandardMaterial color={ribbon} emissive={glow} emissiveIntensity={0.45} roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.84, 0]} rotation={[Math.PI / 2, 0, 0.0]}>
        <torusGeometry args={[0.15, 0.055, 6, 10]} />
        <meshStandardMaterial color={ribbon} roughness={0.35} metalness={0.3} />
      </mesh>
      {gold && (
        <mesh position={[0, 1.06, 0]} rotation={[0, 0, 0.2]}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshStandardMaterial color="#fff4c2" emissive="#ffd36b" emissiveIntensity={1.1} roughness={0.2} metalness={0.5} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function Track({
  engine,
  level,
  myVariant,
  oppOnline,
  onPhase,
}: {
  engine: SledEngine;
  level: number;
  myVariant: MascotVariant;
  oppOnline: boolean;
  onPhase: () => void;
}) {
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const sledRef = useRef<THREE.Group>(null);
  const sledInner = useRef<THREE.Group>(null);
  const meAnim = useRef<MascotAnim>({});
  const treeRefs = useRef<Array<THREE.Group | null>>([]);
  const snowmanRefs = useRef<Array<THREE.Group | null>>([]);
  const giftRefs = useRef<Array<THREE.Group | null>>([]);
  const goldRefs = useRef<Array<THREE.Group | null>>([]);
  const iceRefs = useRef<Array<THREE.Mesh | null>>([]);
  const archRefs = useRef<Array<THREE.Group | null>>([]);
  const dashRefs = useRef<Array<THREE.Mesh | null>>([]);
  const sprayRefs = useRef<Array<THREE.Sprite | null>>([]);
  const spraySlots = useRef<SpraySlot[]>(Array.from({ length: SPRAY_POOL }, () => ({ ...NO_SPRAY })));
  const sprayCursor = useRef(0);
  const sprayAcc = useRef(0);
  const lastPhase = useRef(engine.phase);
  const glowTex = useMemo(() => glowTexture(), []);
  const theme = SLED_LEVELS[Math.max(0, Math.min(SLED_LEVELS.length - 1, level))].theme;
  const aspect = size.width / size.height;
  const portrait = aspect < 0.9;

  useFrame((state, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const now = performance.now();
    engine.step(dt, now);
    if (engine.phase !== lastPhase.current) {
      lastPhase.current = engine.phase;
      onPhase();
    }
    const t = state.clock.elapsedTime;
    const playerD = engine.distance;
    const dToZ = (d: number) => SLED_Z - (d - playerD);

    // ── camera
    const fov = portrait ? 56 : 48;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const shake = engine.shake;
    const camX = engine.vizX * 0.58 + (Math.random() - 0.5) * shake * 0.25;
    const camY = (portrait ? 4.55 : 5.0) + Math.sin(t * 13) * 0.02 - (engine.phase === 'racing' && now < engine.boostUntil ? 0.12 : 0) + (Math.random() - 0.5) * shake * 0.2;
    const camZ = portrait ? 9.9 : 10.6;
    camera.position.set(camX, camY, camZ);
    camera.lookAt(engine.vizX * 0.56, portrait ? 0.8 : 0.65, -9);
    camera.near = 0.3;
    camera.far = 220;

    // ── sled
    const sled = sledRef.current;
    const laneX = LANE_X[engine.lane];
    const dx = engine.vizX - laneX;
    if (sled) {
      sled.position.set(engine.vizX, 0, SLED_Z + Math.sin(t * 15) * 0.018);
      sled.rotation.z = clamp(dx * 0.42, -0.3, 0.3);
      sled.rotation.y = clamp(-dx * 0.16, -0.16, 0.16);
    }
    const crashAge = now - engine.crashAt;
    const crashT = crashAge >= 0 && crashAge < 700 ? 1 - crashAge / 700 : 0;
    if (sledInner.current) {
      sledInner.current.rotation.z = Math.sin(t * 38) * 0.3 * crashT;
      sledInner.current.position.y = Math.abs(Math.sin(t * 38)) * 0.12 * crashT;
    }
    meAnim.current.moving = engine.phase === 'racing';
    meAnim.current.cheer = engine.phase === 'over' && engine.result?.winner === 'me';
    meAnim.current.ko = false;

    // ── rows & pooled objects
    const rows = engine.rows;
    let ti = 0;
    let si = 0;
    let gi = 0;
    let gd = 0;
    let ii = 0;
    const minD = playerD - 8;
    const maxD = playerD + VISIBLE_AHEAD;
    for (let r = 0; r < rows.length; r += 1) {
      const row: SledRow = rows[r];
      if (row.d < minD) continue;
      if (row.d > maxD) break;
      const z = dToZ(row.d);
      const pass = row.d < playerD - 0.35;
      for (const ob of row.obstacles) {
        if (ob.type === 'tree') {
          if (ti >= TREE_POOL) continue;
          const g = treeRefs.current[ti];
          ti += 1;
          if (!g) continue;
          g.visible = true;
          g.position.set(LANE_X[ob.lane], 0, z);
          const s = pass ? 0.6 : 0.92;
          g.scale.setScalar(s);
          g.rotation.y = row.d;
          if (pass) g.position.y = -0.3;
          else g.position.y = 0;
        } else {
          if (si >= SNOWMAN_POOL) continue;
          const g = snowmanRefs.current[si];
          si += 1;
          if (!g) continue;
          g.visible = true;
          g.position.set(LANE_X[ob.lane], pass ? -0.3 : 0, z);
          g.scale.setScalar(pass ? 0.6 : 1.0);
          g.rotation.y = row.d + 0.3;
        }
      }
      for (let lane = 0; lane < 3; lane += 1) {
        if (!row.ice[lane]) continue;
        if (ii >= ICE_POOL) continue;
        const m = iceRefs.current[ii];
        ii += 1;
        if (!m) continue;
        m.visible = true;
        m.position.set(LANE_X[lane], 0.02, z);
        m.scale.set(pass ? 0.5 : 1, pass ? 0.5 : 1, 1);
      }
      if (row.gift) {
        if (row.gift.gold) {
          if (gd < GOLD_GIFT_POOL) {
            const g = goldRefs.current[gd];
            gd += 1;
            if (g) {
              g.visible = true;
              g.position.set(LANE_X[row.gift.lane], 0.12 + Math.sin(t * 3.4 + row.d) * 0.12, z);
              g.rotation.y = t * 2.6 + row.d;
              g.scale.setScalar(pass ? 0.4 : 1.42);
            }
          }
        } else if (gi < GIFT_POOL) {
          const g = giftRefs.current[gi];
          gi += 1;
          if (g) {
            g.visible = true;
            g.position.set(LANE_X[row.gift.lane], 0.12 + Math.sin(t * 3 + row.d) * 0.1, z);
            g.rotation.y = t * 2.2 + row.d;
            g.scale.setScalar(pass ? 0.4 : 1.15);
          }
        }
      }
    }
    for (let i = ti; i < TREE_POOL; i += 1) if (treeRefs.current[i]) treeRefs.current[i]!.visible = false;
    for (let i = si; i < SNOWMAN_POOL; i += 1) if (snowmanRefs.current[i]) snowmanRefs.current[i]!.visible = false;
    for (let i = gi; i < GIFT_POOL; i += 1) if (giftRefs.current[i]) giftRefs.current[i]!.visible = false;
    for (let i = gd; i < GOLD_GIFT_POOL; i += 1) if (goldRefs.current[i]) goldRefs.current[i]!.visible = false;
    for (let i = ii; i < ICE_POOL; i += 1) if (iceRefs.current[i]) iceRefs.current[i]!.visible = false;

    // ── arches: drift in from the distance and shrink away as the sled passes under
    const archPeriod = 34;
    const firstArch = Math.floor((playerD + 4) / archPeriod);
    for (let i = 0; i < ARCH_POOL; i += 1) {
      const g = archRefs.current[i];
      if (!g) continue;
      const d = (firstArch + i) * archPeriod;
      const s = clamp((d - playerD - 3.5) / 11, 0, 1);
      g.visible = s > 0.03;
      g.position.set(0, 0, dToZ(d));
      g.scale.setScalar(Math.max(0.03, s));
    }

    // ── lane dashes
    const spacing = 7;
    const first = Math.floor((playerD - 6) / spacing);
    for (let i = 0; i < DASH_POOL; i += 1) {
      const m = dashRefs.current[i];
      if (!m) continue;
      const idx = first + Math.floor(i / 2);
      const d = idx * spacing + 2;
      m.position.set(i % 2 === 0 ? -0.875 : 0.875, 0.015, dToZ(d));
    }

    // ── spray particles
    const racing = engine.phase === 'racing' && engine.elapsedMs > 200;
    if (racing) {
      sprayAcc.current += dt;
      const crashing = now < engine.crashAt + 1150;
      while (sprayAcc.current > (crashing ? 0.05 : 0.035)) {
        sprayAcc.current -= 0.035;
        const slot = sprayCursor.current % SPRAY_POOL;
        sprayCursor.current += 1;
        spraySlots.current[slot] = {
          start: now,
          x: engine.vizX + (Math.random() - 0.5) * 0.75,
          z: SLED_Z + 0.7 + Math.random() * 0.25,
          vx: (Math.random() - 0.5) * 1.6 - (engine.vizX - laneX) * 0.6,
          vz: 1.6 + Math.random() * 1.8,
          dur: crashing ? 0.55 : 0.36,
          size: crashing ? 0.7 + Math.random() * 0.5 : 0.36 + Math.random() * 0.3,
        };
      }
    } else {
      sprayAcc.current = 0;
    }
    for (let i = 0; i < SPRAY_POOL; i += 1) {
      const sp = sprayRefs.current[i];
      const s = spraySlots.current[i];
      if (!sp) continue;
      const age = (now - s.start) / 1000 / s.dur;
      if (age < 0 || age >= 1) {
        sp.visible = false;
        continue;
      }
      sp.visible = true;
      sp.position.set(s.x + s.vx * age * s.dur, 0.18 + age * 0.35, s.z + s.vz * age * s.dur);
      const sc = s.size * (0.7 + age * 1.3);
      sp.scale.set(sc, sc, 1);
      (sp.material as THREE.SpriteMaterial).opacity = (1 - age) * 0.85;
    }
    void oppOnline;
  });

  return (
    <>
      <NightSky radius={90} moonPosition={portrait ? [3.2, 14.5, -42] : [-10, 12, -44]} />
      <hemisphereLight args={['#b4d0ff', '#1f2c50', 0.95]} />
      <ambientLight intensity={0.16} color="#ffd9b5" />
      <directionalLight
        position={[-6, 14, 6]}
        intensity={1.85}
        color="#fff1dc"
        castShadow
        shadow-mapSize-width={quality.shadowMap}
        shadow-mapSize-height={quality.shadowMap}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={1}
        shadow-camera-far={44}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[8, 6, -10]} intensity={0.9} color="#74adff" />
      <pointLight position={[0, 2.6, 3.2]} intensity={22} distance={9} decay={2} color="#ffbd66" />

      {/* track surface + banks */}
      <mesh position={[0, -0.05, SLED_Z - 95]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6.5, 230]} />
        <meshStandardMaterial color={theme === 'aurora' ? '#c6cdf5' : theme === 'lake' ? '#c9e8f7' : '#b9d1f1'} roughness={theme === 'lake' ? 0.55 : 0.88} />
      </mesh>
      <mesh position={[0, -0.3, SLED_Z - 95]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[46, 240]} />
        <meshStandardMaterial color={theme === 'aurora' ? '#2a2a6e' : '#43669c'} roughness={0.95} />
      </mesh>
      {[-3.25, 3.25].map((x) => (
        <mesh key={x} position={[x, 0.14, SLED_Z - 95]} receiveShadow castShadow>
          <boxGeometry args={[0.56, 0.56, 230]} />
          <meshStandardMaterial
            color={theme === 'aurora' ? '#b9b6f5' : '#9cc4f5'}
            roughness={0.5}
            metalness={0.05}
            emissive={theme === 'aurora' ? '#7b5cd6' : theme === 'lake' ? '#3a8fb0' : '#2c5d9c'}
            emissiveIntensity={0.24}
          />
        </mesh>
      ))}

      {/* aurora ribbons high above the horizon on the final level */}
      {theme === 'aurora' && (
        <group position={[0, 16, -68]}>
          {[
            ['#3be0a3', 26, 5, -3.4, 9.2],
            ['#a78bfa', 34, 6.4, 0.6, 0],
            ['#7fd0ff', 22, 4.2, 4.2, -6],
          ].map(([color, w, h, x, rot], i) => (
            <mesh key={i} position={[x as number, 0, i * 2]} rotation={[0, 0, rot as number]}>
              <planeGeometry args={[w as number, h as number]} />
              <meshBasicMaterial color={color as string} transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          ))}
        </group>
      )}

      {/* lane dashes */}
      {Array.from({ length: DASH_POOL }, (_, i) => (
        <mesh
          key={i}
          ref={(node) => {
            dashRefs.current[i] = node;
          }}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[0.11, 2.4]} />
          <meshBasicMaterial color="#f2f8ff" transparent opacity={0.7} />
        </mesh>
      ))}

      {/* roadside forest: deterministic, scrolls with the player */}
      <Roadside playerDRef={engine} />

      {/* overhead light arches */}
      {Array.from({ length: ARCH_POOL }, (_, i) => (
        <group
          key={i}
          ref={(node) => {
            archRefs.current[i] = node;
          }}
        >
          {[-3.55, 3.55].map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <mesh position={[0, 1.7, 0]} castShadow>
                <cylinderGeometry args={[0.08, 0.11, 3.4, 6]} />
                <meshStandardMaterial color="#6b4128" roughness={0.85} />
              </mesh>
              <Glow position={[0, 3.45, 0.1]} scale={2.6} color="#ffcf78" opacity={0.55} />
              <mesh position={[0, 3.4, 0]}>
                <sphereGeometry args={[0.2, 10, 8]} />
                <meshBasicMaterial color="#ffe2a0" toneMapped={false} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 3.62, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.025, 0.025, 6.8, 5]} />
            <meshStandardMaterial color="#2a2018" roughness={0.8} />
          </mesh>
          {Array.from({ length: 11 }, (_, k) => {
            const tt = k / 10;
            const x = -3.3 + tt * 6.6;
            const y = 3.62 - Math.sin(tt * Math.PI) * 0.5;
            return (
              <mesh key={k} position={[x, y - 0.1, 0]}>
                <sphereGeometry args={[0.09, 6, 5]} />
                <meshBasicMaterial color={BULB_COLORS[(k + i) % BULB_COLORS.length]} toneMapped={false} />
              </mesh>
            );
          })}
        </group>
      ))}

      {/* pooled obstacles */}
      {Array.from({ length: TREE_POOL }, (_, i) => (
        <group
          key={`t${i}`}
          visible={false}
          ref={(node) => {
            treeRefs.current[i] = node;
          }}
        >
          <TrackTree />
        </group>
      ))}
      {Array.from({ length: SNOWMAN_POOL }, (_, i) => (
        <group
          key={`s${i}`}
          visible={false}
          ref={(node) => {
            snowmanRefs.current[i] = node;
          }}
        >
          <TrackSnowman />
        </group>
      ))}
      {Array.from({ length: GIFT_POOL }, (_, i) => (
        <group
          key={`g${i}`}
          visible={false}
          ref={(node) => {
            giftRefs.current[i] = node;
          }}
        >
          <TrackGift />
          <sprite scale={[2.2, 2.2, 1]} position={[0, 0.5, 0]} renderOrder={5}>
            <spriteMaterial map={glowTex} color="#ffcf5c" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
      ))}
      {Array.from({ length: GOLD_GIFT_POOL }, (_, i) => (
        <group
          key={`gg${i}`}
          visible={false}
          ref={(node) => {
            goldRefs.current[i] = node;
          }}
        >
          <TrackGift gold />
          <sprite scale={[3.4, 3.4, 1]} position={[0, 0.6, 0]} renderOrder={6}>
            <spriteMaterial map={glowTex} color="#ffe08a" transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
      ))}
      {Array.from({ length: ICE_POOL }, (_, i) => (
        <mesh
          key={`ice${i}`}
          visible={false}
          ref={(node) => {
            iceRefs.current[i] = node;
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={1}
        >
          <planeGeometry args={[1.32, 4.4]} />
          <meshStandardMaterial color="#7fd8ff" emissive="#38bdf8" emissiveIntensity={0.55} transparent opacity={0.72} roughness={0.15} metalness={0.25} depthWrite={false} />
        </mesh>
      ))}

      {/* the sled */}
      <group ref={sledRef} position={[0, 0, SLED_Z]}>
        <group ref={sledInner}>
          {[-0.5, 0.5].map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <mesh position={[0, 0.16, 0.1]} castShadow>
                <boxGeometry args={[0.09, 0.09, 2.15]} />
                <meshStandardMaterial color="#ffd36b" metalness={0.45} roughness={0.32} />
              </mesh>
              <mesh position={[0, 0.35, -1.0]} rotation={[0.95, 0, 0]} castShadow>
                <boxGeometry args={[0.09, 0.09, 0.6]} />
                <meshStandardMaterial color="#ffd36b" metalness={0.45} roughness={0.32} />
              </mesh>
              <mesh position={[0, 0.56, -1.3]} rotation={[0.1, 0, 0]} castShadow>
                <boxGeometry args={[0.09, 0.09, 0.4]} />
                <meshStandardMaterial color="#ffd36b" metalness={0.45} roughness={0.32} />
              </mesh>
              <mesh position={[0, 0.31, 0.58]} castShadow>
                <boxGeometry args={[0.08, 0.3, 0.08]} />
                <meshStandardMaterial color="#6d4330" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.31, -0.3]} castShadow>
                <boxGeometry args={[0.08, 0.3, 0.08]} />
                <meshStandardMaterial color="#6d4330" roughness={0.8} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.5, 0.12]} castShadow receiveShadow>
            <boxGeometry args={[1.12, 0.1, 1.6]} />
            <meshStandardMaterial color="#b23a32" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.55, -0.66]} castShadow>
            <boxGeometry args={[1.14, 0.18, 0.12]} />
            <meshStandardMaterial color="#ffd36b" metalness={0.3} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.9, 0.92]} rotation={[-0.2, 0, 0]} castShadow>
            <boxGeometry args={[1.12, 0.78, 0.1]} />
            <meshStandardMaterial color="#b23a32" roughness={0.62} />
          </mesh>
          <mesh position={[0, 1.28, 0.99]} rotation={[-0.2, 0, 0]}>
            <boxGeometry args={[1.16, 0.12, 0.14]} />
            <meshStandardMaterial color="#ffd36b" metalness={0.3} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.88, 0.6]} scale={[0.44, 0.42, 0.36]} castShadow>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color="#e8453c" roughness={0.78} />
          </mesh>
          <group position={[0, 0.55, -0.04]}>
            <Mascot variant={myVariant} animRef={meAnim} scale={0.8} castShadow />
          </group>
        </group>
      </group>

      {/* snow spray pool */}
      {Array.from({ length: SPRAY_POOL }, (_, i) => (
        <sprite
          key={i}
          visible={false}
          ref={(node) => {
            sprayRefs.current[i] = node;
          }}
          renderOrder={7}
        >
          <spriteMaterial map={glowTex} color="#eaf3ff" transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}

      <Snowfall count={quality.coarse ? 130 : 240} area={[20, 14, 26]} center={[0, 0, -8]} speed={2.0} size={0.14} follow />
      <fog attach="fog" args={[theme === 'aurora' ? '#171444' : theme === 'lake' ? '#0c2a44' : '#0b2042', 34, 82]} />
    </>
  );
}

/** Deterministic roadside forest on both sides of the track that scrolls past. */
function Roadside({ playerDRef }: { playerDRef: SledEngine }) {
  const groupRef = useRef<THREE.Group>(null);
  const items = useMemo(() => {
    const list: Array<{ d: number; x: number; s: number; yaw: number }> = [];
    let k = 0;
    for (let d = 6; d < SLED_MAX_DIST + VISIBLE_AHEAD + 20; d += 8.5) {
      for (const side of [-1, 1]) {
        const j = ((k * 53 + (side > 0 ? 17 : 0)) % 23) / 23;
        list.push({ d, x: side * (4.5 + j * 2.6), s: 0.85 + j * 0.65, yaw: j * 6.28 });
        k += 1;
      }
    }
    return list;
  }, []);
  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    const playerD = playerDRef.distance;
    let slot = 0;
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (it.d > playerD + 82) break;
      if (it.d < playerD - 10) continue;
      const child = g.children[slot];
      if (!child) break;
      child.visible = true;
      child.position.set(it.x, -0.3, SLED_Z - (it.d - playerD));
      child.scale.setScalar(it.s);
      child.rotation.y = it.yaw;
      slot += 1;
      if (slot >= g.children.length) break;
    }
    for (let i = slot; i < g.children.length; i += 1) g.children[i].visible = false;
  });
  return (
    <group ref={groupRef}>
      {Array.from({ length: 22 }, (_, i) => (
        <group key={i} visible={false}>
          <TrackTree />
        </group>
      ))}
    </group>
  );
}

export function SledGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const engine = useMemo(
    () =>
      new SledEngine(session.round, session.seed, me.id, opp?.id ?? 'opponent', client, {
        hud: () => refreshRef.current(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, session.round, session.seed, me.id, opp?.id],
  );
  const [hud, setHud] = useState<SledHudState>(() => engine.hudState());
  const [confirmExit, setConfirmExit] = useState(false);
  const refreshRef = useRef<() => void>(() => {});
  const queued = useRef(false);

  useEffect(() => {
    refreshRef.current = () => {
      if (queued.current) return;
      queued.current = true;
      requestAnimationFrame(() => {
        queued.current = false;
        setHud(engine.hudState());
      });
    };
    return () => engine.dispose();
  }, [engine]);

  useEffect(() => {
    if (hud.phase !== 'over' || hud.overVisible) return;
    const t = window.setInterval(() => refreshRef.current(), 150);
    return () => window.clearInterval(t);
  }, [hud.phase, hud.overVisible]);

  const resultShown = useRef(false);
  useEffect(() => {
    if (!hud.overVisible || !hud.result || resultShown.current) return;
    resultShown.current = true;
    if (hud.result.winner === 'me') {
      burstConfetti({ count: 70, power: 720 });
      confettiRain(2200, 22);
      audio.sfx('win');
    } else if (hud.result.winner === 'opp') {
      audio.sfx('lose');
    } else {
      audio.sfx('match');
    }
  }, [hud.overVisible, hud.result]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        engine.steer(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        engine.steer(1);
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [engine]);

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const result = hud.result;
  const win = result?.winner === 'me';
  const draw = result?.winner === 'draw';
  const revealData: SledLevelResult | null = hud.levelResult;

  return (
    <div className="sled">
      <div className="lobby-canvas sled__canvas">
        <Canvas
          shadows
          dpr={quality.dpr}
          camera={{ fov: 56, near: 0.3, far: 220, position: [0, 4.55, 9.6] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          fallback={<div className="canvas-fallback" />}
        >
          <color attach="background" args={['#081428']} />
          <Track engine={engine} level={hud.level} myVariant={myVariant} oppOnline={oppOnline} onPhase={() => refreshRef.current()} />
        </Canvas>
      </div>

      {(hud.phase === 'racing' || hud.phase === 'countdown') && (
        <div
          className="sled__tap"
          aria-hidden="true"
          onPointerDown={(e) => {
            engine.steer(e.clientX < window.innerWidth / 2 ? -1 : 1);
          }}
        />
      )}

      <div className="sled__hud">
        <div className="sled__top">
          <button type="button" className="icon-btn" onClick={() => (hud.phase === 'over' ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="sled__bar glass">
            <div className="sled__track">
              <span className="sled__rail" aria-hidden="true" />
              <span className="sled__flag" aria-hidden="true">
                🏁
              </span>
              <span className="sled__marker sled__marker--opp" style={{ left: `${hud.oppProgress * 100}%` }} title="TA 的进度">
                <Avatar value={opp?.avatar} alt={opp ? `${opp.name} 的猫咪头像` : '对手头像'} fill />
              </span>
              <span className="sled__marker sled__marker--me" style={{ left: `${hud.meProgress * 100}%` }} title="我的进度">
                <Avatar value={me.avatar} alt={`${me.name} 的猫咪头像`} fill />
              </span>
            </div>
            <div className="sled__meters">
              <span>
                你 <strong>{Math.floor(hud.meDist)}m</strong>
              </span>
              <span className="sled__goal">终点 {hud.dist}m</span>
              <span>
                TA <strong>{Math.floor(hud.oppDist)}m</strong>
              </span>
            </div>
          </div>
          <div className="sled__time glass">
            <small>用时</small>
            <strong>{hud.timeText}</strong>
          </div>
        </div>

        <div className="sled__levelrow">
          <span className="sled__level glass">
            第 {hud.level + 1}/{hud.totalLevels} 关 · {hud.levelTitle.replace(/^第 \d+ 关 · /, '')}
          </span>
          <span className="sled__pips" aria-hidden="true">
            {Array.from({ length: hud.totalLevels }, (_, i) => {
              const r = hud.levelResults[i];
              const cls = r ? `is-${r.outcome}` : i === hud.level && hud.phase !== 'over' ? 'is-now' : '';
              return <i key={i} className={cls} />;
            })}
          </span>
        </div>

        <div className="sled__chips">
          <span className={`sled__chip ${hud.boosting ? 'is-boost' : ''} ${hud.goldBoosting ? 'is-gold' : ''}`}>
            {hud.goldBoosting ? '🌟 金色加速！' : `🎁 ×${hud.gifts}`}
          </span>
          {hud.goldGifts > 0 && !hud.goldBoosting && <span className="sled__chip is-gold">🌟 ×{hud.goldGifts}</span>}
          <span className={`sled__chip ${hud.icy ? 'is-ice' : ''} ${hud.crashing ? 'is-crash' : ''}`}>
            {hud.crashing ? '减速中…' : hud.icy ? '❄ 冰面打滑！' : `速度 ${hud.speedKmh} km/h`}
          </span>
        </div>

        {hud.countdownLabel && !result && hud.phase !== 'reveal' && (
          <div className="sb__count" key={`${hud.level}-${hud.countdownLabel}`} aria-live="polite">
            <span className={hud.countdownLabel === 'GO!' ? 'is-go' : ''}>{hud.countdownLabel}</span>
          </div>
        )}
        {hud.toast && !result && (
          <div className="sb__toast" key={hud.toast.id}>
            {hud.toast.text}
          </div>
        )}
        {!oppOnline && !result && (
          <div className="game-wait glass">
            <span className="spinner" aria-hidden="true" /> TA 掉线了，正在等待重连…
          </div>
        )}
      </div>

      {(hud.phase === 'racing' || hud.phase === 'countdown') && (
        <div className="sled__controls">
          <button
            type="button"
            className="sled__steer"
            aria-label="向左换道"
            onPointerDown={(e) => {
              e.preventDefault();
              engine.steer(-1);
            }}
          >
            ◀
          </button>
          <span className="sled__hint">点屏幕左边 / 右边换道</span>
          <button
            type="button"
            className="sled__steer"
            aria-label="向右换道"
            onPointerDown={(e) => {
              e.preventDefault();
              engine.steer(1);
            }}
          >
            ▶
          </button>
        </div>
      )}

      {hud.phase === 'reveal' && revealData && (
        <div className="sled__reveal glass" aria-live="polite">
          <strong>
            {revealData.outcome === 'win' ? `🎉 第 ${hud.level + 1} 关你更快！` : revealData.outcome === 'lose' ? `第 ${hud.level + 1} 关被 TA 抢先了` : `第 ${hud.level + 1} 关打平`}
          </strong>
          <div className="sled__reveal-rows">
            <span>
              你 <b>{revealData.myMs === null ? `超时 ${Math.round(revealData.myDist)}m` : `${(revealData.myMs / 1000).toFixed(2)}s`}</b>
            </span>
            <em>VS</em>
            <span>
              TA <b>{revealData.oppMs === null ? `超时 ${Math.round(revealData.oppDist)}m` : `${(revealData.oppMs / 1000).toFixed(2)}s`}</b>
            </span>
          </div>
          <small>
            {hud.level + 1 >= hud.totalLevels
              ? `三关总用时 你 ${hud.myTotalMs ?? '—'} · TA ${hud.oppTotalMs ?? '—'}，马上看结果…`
              : `下一关：${SLED_LEVELS[hud.level + 1].title.replace(/^第 \d+ 关 · /, '')}（${SLED_LEVELS[hud.level + 1].dist}m）马上开始…`}
          </small>
        </div>
      )}

      {confirmExit && hud.phase !== 'over' && (
        <div className="game-confirm">
          <div className="game-confirm__card glass">
            <strong>要退出这一局吗？</strong>
            <p>退出后你们都会回到游戏房间，可以重新开始。</p>
            <div className="game-confirm__btns">
              <button type="button" className="btn3d btn3d--ghost btn3d--sm" onClick={() => setConfirmExit(false)}>
                继续玩
              </button>
              <button type="button" className="btn3d btn3d--red btn3d--sm" onClick={onExit}>
                退出本局
              </button>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className={`gameover ${hud.overVisible ? 'is-show' : ''}`} aria-hidden={!hud.overVisible}>
          <div className={`gameover__card glass ${win ? 'is-win' : ''}`}>
            <span className="gameover__badge" aria-hidden="true">
              {win ? '🏆' : draw ? '🤝' : '💪'}
            </span>
            <p className="gameover__en">SNOW SLED · 3 LEVELS</p>
            <h2 className="gameover__title">{win ? '三关冲线，你赢了！' : draw ? '并驾齐驱！' : '就差一点点'}</h2>
            <p className="gameover__sub">
              {win
                ? `三关总用时 ${hud.myTotalMs ?? '—'}，比 TA 更快，松林、冰湖到极光夜全程稳住！`
                : draw
                  ? `三关总用时都是 ${hud.myTotalMs ?? '—'}，连雪橇速度都一模一样！`
                  : `TA 三关总用时 ${hud.oppTotalMs ?? '—'}，你 ${hud.myTotalMs ?? '—'}，下一局记得避开冰面、抢金色大礼物～`}
            </p>
            <div className="gameover__stats">
              <div>
                <strong>{hud.myTotalMs ?? '—'}</strong>
                <span>你的总用时</span>
              </div>
              <div>
                <strong>{hud.oppTotalMs ?? '—'}</strong>
                <span>TA 的总用时</span>
              </div>
              <div>
                <strong>🎁 ×{hud.gifts}</strong>
                <span>礼物（🌟 ×{hud.goldGifts}）</span>
              </div>
            </div>
            <div className="sled__recap">
              {hud.levelResults.map((r) => (
                <div key={r.level} className={`sled__recap-row is-${r.outcome}`}>
                  <span>
                    第 {r.level + 1} 关 {SLED_LEVELS[r.level].name}
                  </span>
                  <b>
                    {r.myMs === null ? `${Math.round(r.myDist)}m` : `${(r.myMs / 1000).toFixed(2)}s`} : {r.oppMs === null ? `${Math.round(r.oppDist)}m` : `${(r.oppMs / 1000).toFixed(2)}s`}
                  </b>
                  <i>{r.outcome === 'win' ? '胜' : r.outcome === 'lose' ? '负' : '平'}</i>
                </div>
              ))}
            </div>
            {!oppOnline && <p className="gameover__note">TA 现在掉线了，重连后才能再来一局</p>}
            <div className="gameover__btns">
              <button type="button" className="btn3d btn3d--lg btn3d--block" onClick={onRematch} disabled={rematchPending || !oppOnline}>
                {rematchPending ? (
                  <>
                    <span className="spinner" aria-hidden="true" /> 已告诉 TA，等房主开始…
                  </>
                ) : (
                  <>
                    <RefreshIcon size={20} /> 再来一局
                  </>
                )}
              </button>
              <button type="button" className="btn3d btn3d--ghost btn3d--block" onClick={onExit}>
                返回房间
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
