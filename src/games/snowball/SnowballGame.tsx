import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../../lib/audio';
import { burstConfetti, confettiRain } from '../../lib/confetti';
import { damp } from '../../lib/prng';
import { Mascot, NameTag, type MascotAnim, type MascotVariant } from '../../three/Mascot';
import { GiftBox, Glow, LampPost, NightSky, PineTree, Snowfall } from '../../three/props';
import { glowTexture } from '../../three/textures';
import { quality } from '../../three/quality';
import { Avatar } from '../../ui/Avatar';
import { BackIcon, HeartIcon, RefreshIcon } from '../../ui/icons';
import type { GameProps } from '../types';
import { ARENA, MAX_HP, POWERUP_LIFE_MS, SnowballEngine, type Pickup } from './engine';

const FX_POOL = 16;
const BALL_POOL = 26;

function makeHeartGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.42);
  s.bezierCurveTo(-0.62, 0.02, -0.56, 0.52, -0.24, 0.52);
  s.bezierCurveTo(-0.08, 0.52, 0, 0.4, 0, 0.28);
  s.bezierCurveTo(0, 0.4, 0.08, 0.52, 0.24, 0.52);
  s.bezierCurveTo(0.56, 0.52, 0.62, 0.02, 0, -0.42);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -0.11);
  return geo;
}

function makeStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? 0.42 : 0.19;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  geo.translate(0, 0, -0.07);
  return geo;
}

interface FxSlot {
  start: number;
  x: number;
  z: number;
  size: number;
  dur: number;
  y0: number;
}
const NO_FX: FxSlot = { start: -1e9, x: 0, z: 0, size: 1, dur: 0.5, y0: 1 };

function Arena({
  engine,
  myVariant,
  oppVariant,
  myName,
  oppName,
  onPhase,
}: {
  engine: SnowballEngine;
  myVariant: MascotVariant;
  oppVariant: MascotVariant;
  myName: string;
  oppName: string;
  onPhase: (engine: SnowballEngine) => void;
}) {
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const shakeRef = useRef(0);
  const meRef = useRef<THREE.Group>(null);
  const oppRef = useRef<THREE.Group>(null);
  const meShadow = useRef<THREE.Mesh>(null);
  const oppShadow = useRef<THREE.Mesh>(null);
  const meAnim = useRef<MascotAnim>({});
  const oppAnim = useRef<MascotAnim>({});
  const meHeld = useRef<THREE.Mesh>(null);
  const oppHeld = useRef<THREE.Mesh>(null);
  const ballRefs = useRef<Array<THREE.Group | null>>([]);
  const pickupRefs = useRef<Array<THREE.Group | null>>([]);
  const fxRefs = useRef<Array<THREE.Sprite | null>>([]);
  const fxSlots = useRef<FxSlot[]>(Array.from({ length: FX_POOL }, () => ({ ...NO_FX })));
  const fxCursor = useRef(0);
  const lastPhase = useRef(engine.phase);
  const heartGeo = useMemo(() => makeHeartGeometry(), []);
  const starGeo = useMemo(() => makeStarGeometry(), []);
  const pickups = engine.pickups.map((p) => ({ ...p }));
  const glowTex = useMemo(() => glowTexture(), []);
  const aspect = size.width / size.height;
  const portrait = aspect < 0.9;

  useFrame((state, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const now = performance.now();
    engine.step(dt, now);
    if (engine.phase !== lastPhase.current) {
      lastPhase.current = engine.phase;
      onPhase(engine);
    }

    const shake = (engine.shake = Math.max(0, engine.shake - dt * 2.6));
    shakeRef.current = shake;

    // ── camera
    const fov = portrait ? 50 : 34;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const baseX = 0;
    const baseY = portrait ? 18 : 20;
    const baseZ = portrait ? 14.5 : 19;
    const lookZ = portrait ? 0.5 : 0.25;
    const sx = (Math.random() - 0.5) * shake * 0.5;
    const sy = (Math.random() - 0.5) * shake * 0.5;
    camera.position.set(baseX + engine.mePos.x * 0.14 + sx, baseY + sy, baseZ);
    camera.lookAt(engine.mePos.x * 0.07, 0, lookZ);
    camera.near = 0.5;
    camera.far = 240;

    // ── mascots
    const facingYaw = Math.atan2(engine.meFacing.x, engine.meFacing.z);
    const oppYaw = Math.atan2(engine.oppFacing.x, engine.oppFacing.z);
    const over = engine.phase === 'over' || engine.phase === 'roundEnd';
    const meKo = over && engine.meHp <= 0;
    const oppKo = over && engine.oppHp <= 0;
    if (meRef.current) {
      meRef.current.position.x = damp(meRef.current.position.x, engine.mePos.x, 24, dt);
      meRef.current.position.z = damp(meRef.current.position.z, engine.mePos.z, 24, dt);
      meRef.current.rotation.y = dampAngle(meRef.current.rotation.y, facingYaw, 14, dt);
      meRef.current.visible = !(engine.invulnUntil > now && !meKo && Math.floor(now / 70) % 2 === 0);
    }
    if (oppRef.current) {
      oppRef.current.position.x = damp(oppRef.current.position.x, engine.oppPos.x, 18, dt);
      oppRef.current.position.z = damp(oppRef.current.position.z, engine.oppPos.z, 18, dt);
      oppRef.current.rotation.y = dampAngle(oppRef.current.rotation.y, oppYaw, 12, dt);
      oppRef.current.visible = !(over && engine.oppHp > 0 && Math.floor(now / 70) % 2 === 0 && engine.phase === 'countdown');
    }
    if (meShadow.current) meShadow.current.position.set(meRef.current?.position.x ?? engine.mePos.x, 0.03, meRef.current?.position.z ?? engine.mePos.z);
    if (oppShadow.current) oppShadow.current.position.set(oppRef.current?.position.x ?? engine.oppPos.x, 0.03, oppRef.current?.position.z ?? engine.oppPos.z);
    meAnim.current.moving = engine.meMoving && engine.phase === 'playing';
    meAnim.current.throwAt = engine.throwAt || undefined;
    meAnim.current.hitAt = engine.hitAt || undefined;
    meAnim.current.ko = meKo;
    meAnim.current.cheer = (engine.phase === 'over' && engine.result?.winner === 'me') || (engine.phase === 'roundEnd' && engine.roundResult?.winner === 'me');
    oppAnim.current.moving = engine.oppMoving && engine.phase === 'playing';
    oppAnim.current.throwAt = engine.oppThrowAt || undefined;
    oppAnim.current.hitAt = engine.oppHitAt || undefined;
    oppAnim.current.ko = oppKo;
    oppAnim.current.cheer = (engine.phase === 'over' && engine.result?.winner === 'opp') || (engine.phase === 'roundEnd' && engine.roundResult?.winner === 'opp');
    if (meHeld.current) meHeld.current.visible = engine.giantShots > 0 && engine.phase === 'playing';
    if (oppHeld.current) oppHeld.current.visible = engine.oppGiant > 0 && engine.phase === 'playing';

    // ── snowballs
    for (let i = 0; i < BALL_POOL; i += 1) {
      const g = ballRefs.current[i];
      if (!g) continue;
      const ball = engine.balls[i];
      if (!ball) {
        g.visible = false;
        continue;
      }
      g.visible = true;
      const r = (ball.giant ? 0.68 : 0.4) * 1.22;
      g.position.set(ball.x, 0.66 + (ball.giant ? 0.06 : 0), ball.z);
      g.scale.setScalar(r);
      g.rotation.x += dt * (ball.giant ? 4 : 9);
      g.rotation.z += dt * 3.5;
      const mesh = g.children[0] as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const col = ball.giant ? '#ffe08a' : '#f6fbff';
      if (mat.color.getHexString() !== new THREE.Color(col).getHexString()) {
        mat.color.set(col);
        mat.emissive.set(ball.giant ? '#ffb02e' : '#9fd0ff');
        mat.emissiveIntensity = ball.giant ? 0.55 : 0.25;
        (g.children[1] as THREE.Sprite).material.color.set(ball.giant ? '#ffc94d' : '#bfe4ff');
      }
    }

    // ── pickups
    if (engine.phase === 'playing') {
      for (let i = 0; i < pickups.length; i += 1) {
        const pk = engine.pickups[i];
        const g = pickupRefs.current[i];
        if (!pk || !g) continue;
        const active = !pk.collectedBy && engine.elapsedMs >= pk.t && engine.elapsedMs < pk.t + POWERUP_LIFE_MS;
        if (!active) {
          g.visible = false;
          continue;
        }
        g.visible = true;
        const age = engine.elapsedMs - pk.t;
        const pop = smoothPop(Math.min(1, age / 320));
        const fadeOut = pk.t + POWERUP_LIFE_MS - engine.elapsedMs < 900 ? 0.45 + 0.55 * Math.abs(Math.sin(now / 110)) : 1;
        g.position.set(pk.x, 1.0 + Math.sin(now / 380 + i * 1.3) * 0.14, pk.z);
        g.rotation.y = now / 620 + i;
        g.scale.setScalar(1.05 * pop * (0.92 + 0.08 * Math.sin(now / 180 + i)) * fadeOut);
        const ring = g.children[2] as THREE.Mesh | undefined;
        if (ring) ring.rotation.z = now / 900;
      }
    } else {
      for (let i = 0; i < pickups.length; i += 1) {
        const g = pickupRefs.current[i];
        if (g) g.visible = false;
      }
    }

    // ── fx
    while (engine.fxQueue.length > 0) {
      const fx = engine.fxQueue.shift()!;
      const slot = fxCursor.current % FX_POOL;
      fxCursor.current += 1;
      const big = fx.kind === 'ko';
      const size = big ? 5.5 : fx.kind === 'hit' ? 3.2 : fx.kind === 'pickup' ? 2.6 : 1.1;
      const dur = big ? 0.8 : fx.kind === 'hit' ? 0.42 : fx.kind === 'pickup' ? 0.6 : 0.22;
      fxSlots.current[slot] = { start: now, x: fx.x, z: fx.z, size, dur, y0: fx.kind === 'hit' ? 0.9 : fx.kind === 'pickup' ? 1.05 : 0.7 };
      const sp = fxRefs.current[slot];
      if (sp) (sp.material as THREE.SpriteMaterial).color.set(fx.color || (big ? '#ffd36b' : '#ffffff'));
    }
    for (let i = 0; i < FX_POOL; i += 1) {
      const sp = fxRefs.current[i];
      const s = fxSlots.current[i];
      if (!sp) continue;
      const t = (now - s.start) / 1000 / s.dur;
      if (t < 0 || t >= 1) {
        sp.visible = false;
        continue;
      }
      sp.visible = true;
      sp.position.set(s.x, s.y0 + t * 0.5, s.z);
      const sc = s.size * (0.45 + t * 1.05);
      sp.scale.set(sc, sc, 1);
      (sp.material as THREE.SpriteMaterial).opacity = (1 - t) * (1 - t) * 0.95;
    }
    void state;
  });

  // initial rotation so both face each other before first frame
  useEffect(() => {
    meAnim.current.cheerAt = performance.now();
  }, []);

  return (
    <>
      <NightSky radius={90} moonPosition={portrait ? [4.6, 12.5, -40] : [-11, 9, -42]} />
      <hemisphereLight args={['#b9d4ff', '#1f2c50', 0.95]} />
      <ambientLight intensity={0.16} color="#ffd9b5" />
      <directionalLight
        position={[-7, 15, 10]}
        intensity={1.9}
        color="#fff1dc"
        castShadow
        shadow-mapSize-width={quality.shadowMap}
        shadow-mapSize-height={quality.shadowMap}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={11}
        shadow-camera-bottom={-9}
        shadow-camera-near={1}
        shadow-camera-far={46}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[8, 6, -10]} intensity={1.05} color="#74adff" />
      <pointLight position={[0, 4.2, 0.4]} intensity={46} distance={12} decay={2} color="#ffb04f" />
      <pointLight position={[-3.6, 2.4, 5.6]} intensity={16} distance={8} decay={2} color="#ffc46b" />
      <pointLight position={[3.6, 2.4, -5.6]} intensity={16} distance={8} decay={2} color="#ffc46b" />

      {/* ── snow field & arena */}
      <mesh position={[0, -0.75, 0]} receiveShadow>
        <cylinderGeometry args={[13.5, 13.5, 0.6, 40]} />
        <meshStandardMaterial color="#7ea3da" roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.18, 0]} receiveShadow>
        <boxGeometry args={[ARENA.halfW * 2 + 0.9, 0.36, ARENA.halfD * 2 + 0.9]} />
        <meshStandardMaterial color="#dbe8fb" roughness={0.9} />
      </mesh>
      {/* rink border */}
      {[
        [0, ARENA.halfD + 0.3, ARENA.halfW * 2 + 1.0, 0.42],
        [0, -ARENA.halfD - 0.3, ARENA.halfW * 2 + 1.0, 0.42],
        [-ARENA.halfW - 0.3, 0, 0.42, ARENA.halfD * 2 + 1.0],
        [ARENA.halfW + 0.3, 0, 0.42, ARENA.halfD * 2 + 1.0],
      ].map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, 0.24, z]} castShadow receiveShadow>
          <boxGeometry args={[w, 0.5, d]} />
          <meshStandardMaterial color="#a9d2ff" roughness={0.5} metalness={0.08} emissive="#2c5d9c" emissiveIntensity={0.22} />
        </mesh>
      ))}
      {/* center line + circle hint on the snow */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.15, 2.28, 40]} />
        <meshBasicMaterial color="#b8d8ff" transparent opacity={0.55} />
      </mesh>
      {/* soft snow drifts outside */}
      {[
        [-6.6, -4.2, 2.2, 0.55, 1.8],
        [6.5, 3.6, 2.0, 0.5, 1.7],
        [6.8, -5.4, 1.7, 0.45, 1.5],
        [-6.4, 5.2, 1.8, 0.5, 1.6],
      ].map(([x, z, sx, sy, sz], i) => (
        <mesh key={i} position={[x, 0, z]} scale={[sx, sy, sz]}>
          <sphereGeometry args={[1, 14, 9]} />
          <meshStandardMaterial color="#c8dcf8" roughness={0.95} />
        </mesh>
      ))}

      {/* ── obstacles: random layout every round (center tree + 2–3 giant gifts) */}
      {engine.obstacles.map((ob, i) => (
        <group key={`${engine.roundIndex}-${i}`} position={[ob.x, 0, ob.z]}>
          {i === 0 ? (
            <>
              <mesh position={[0, 0.16, 0]} scale={[ob.r, 0.42, ob.r]} receiveShadow castShadow>
                <sphereGeometry args={[1, 18, 10]} />
                <meshStandardMaterial color="#f1f7ff" roughness={0.95} />
              </mesh>
              <PineTree position={[0, 0.22, 0]} height={3.9} radius={ob.r * 0.64} star lights={44} />
              <Glow position={[0, 4.2, 0.3]} scale={3.0} color="#ffc75a" opacity={0.3} />
            </>
          ) : (
            <>
              <mesh position={[0, 0.12, 0]} scale={[ob.r * 1.12, 0.34, ob.r * 1.12]} receiveShadow>
                <sphereGeometry args={[1, 16, 9]} />
                <meshStandardMaterial color="#f1f7ff" roughness={0.95} />
              </mesh>
              <GiftBox position={[0, 0.1, 0]} size={ob.r * 1.38} color={i % 2 === 1 ? '#27c98a' : '#e8453c'} ribbon="#ffe08a" rotation={i * 0.7 - 0.5} />
            </>
          )}
        </group>
      ))}

      {/* ── corner decor outside the rink */}
      <PineTree position={[-6.2, 0, -5.6]} height={3.6} radius={1.0} lights={18} />
      <PineTree position={[6.1, 0, 5.7]} height={3.4} radius={0.96} lights={16} />
      <PineTree position={[6.4, 0, -3.2]} height={2.8} radius={0.86} />
      <PineTree position={[-6.3, 0, 3.0]} height={2.9} radius={0.88} />
      <LampPost position={[-5.45, 0, -4.55]} height={2.5} />
      <LampPost position={[5.45, 0, 4.55]} height={2.5} />
      <LampPost position={[-5.45, 0, 4.85]} height={2.3} />
      <LampPost position={[5.45, 0, -4.85]} height={2.3} />

      {/* ── pickups */}
      {pickups.map((pk: Pickup, i) => (
        <group
          key={pk.id}
          ref={(node) => {
            pickupRefs.current[i] = node;
          }}
          position={[pk.x, 1, pk.z]}
          visible={false}
        >
          {pk.type === 'heart' ? (
            <mesh geometry={heartGeo} scale={1.25} castShadow>
              <meshStandardMaterial color="#ff5c8a" emissive="#ff2d6a" emissiveIntensity={0.55} roughness={0.3} metalness={0.15} toneMapped={false} />
            </mesh>
          ) : pk.type === 'giant' ? (
            <group>
              <mesh geometry={starGeo} scale={1.1} castShadow>
                <meshStandardMaterial color="#ffe08a" emissive="#ffb02e" emissiveIntensity={0.75} roughness={0.3} metalness={0.35} toneMapped={false} />
              </mesh>
              <mesh position={[0, -0.02, 0.02]}>
                <sphereGeometry args={[0.34, 14, 10]} />
                <meshStandardMaterial color="#f8fcff" emissive="#ffd36b" emissiveIntensity={0.35} roughness={0.8} />
              </mesh>
            </group>
          ) : (
            <group>
              <mesh castShadow>
                <octahedronGeometry args={[0.56, 0]} />
                <meshStandardMaterial color="#7fd0ff" emissive="#38bdf8" emissiveIntensity={0.85} roughness={0.22} metalness={0.35} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0, 0.02]} scale={[1, 1, 0.35]}>
                <sphereGeometry args={[0.3, 14, 10]} />
                <meshStandardMaterial color="#e0f2fe" emissive="#7dd3fc" emissiveIntensity={0.55} roughness={0.4} />
              </mesh>
            </group>
          )}
          <sprite scale={[2.4, 2.4, 1]} renderOrder={5}>
            <spriteMaterial map={glowTex} color={pk.type === 'heart' ? '#ff6b95' : pk.type === 'shield' ? '#7fd0ff' : '#ffcf5c'} transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
          <mesh rotation={[-Math.PI / 2 + 0.02, 0, 0]} position={[0, -0.93, 0]} renderOrder={2}>
            <ringGeometry args={[0.62, 0.78, 28]} />
            <meshBasicMaterial color={pk.type === 'heart' ? '#ff8fb0' : pk.type === 'shield' ? '#7fd0ff' : '#ffd980'} transparent opacity={0.7} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* ── snowballs */}
      {Array.from({ length: BALL_POOL }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(node) => {
            ballRefs.current[i] = node;
          }}
        >
          <mesh castShadow>
            <sphereGeometry args={[1, 14, 11]} />
            <meshStandardMaterial color="#f6fbff" emissive="#9fd0ff" emissiveIntensity={0.25} roughness={0.85} />
          </mesh>
          <sprite scale={[3.6, 3.6, 1]} renderOrder={4}>
            <spriteMaterial map={glowTex} color="#bfe4ff" transparent opacity={0.42} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
      ))}

      {/* ── players */}
      <mesh ref={meShadow} position={[engine.mePos.x, 0.03, engine.mePos.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[1.3, 1.3]} />
        <meshBasicMaterial map={glowTex} color="#020817" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <mesh ref={oppShadow} position={[engine.oppPos.x, 0.03, engine.oppPos.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[1.3, 1.3]} />
        <meshBasicMaterial map={glowTex} color="#020817" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <group ref={meRef} position={[engine.mePos.x, 0, engine.mePos.z]}>
        <Mascot variant={myVariant} animRef={meAnim} scale={1.25} />
        <mesh ref={meHeld} position={[0.76, 0.5, 0.42]} visible={false}>
          <sphereGeometry args={[0.16, 10, 8]} />
          <meshStandardMaterial color="#ffe08a" emissive="#ffb02e" emissiveIntensity={0.6} roughness={0.4} />
        </mesh>
        <NameTag name={myName} color={myVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 3.05, 0]} width={1.75} />
      </group>
      <group ref={oppRef} position={[engine.oppPos.x, 0, engine.oppPos.z]}>
        <Mascot variant={oppVariant} animRef={oppAnim} scale={1.25} />
        <mesh ref={oppHeld} position={[0.76, 0.5, 0.42]} visible={false}>
          <sphereGeometry args={[0.16, 10, 8]} />
          <meshStandardMaterial color="#ffe08a" emissive="#ffb02e" emissiveIntensity={0.6} roughness={0.4} />
        </mesh>
        <NameTag name={oppName || 'TA'} color={oppVariant === 'host' ? '#ffd36b' : '#6ff0bd'} position={[0, 3.05, 0]} width={1.75} />
      </group>
      {/* ── fx pool */}
      {Array.from({ length: FX_POOL }, (_, i) => (
        <sprite
          key={i}
          visible={false}
          ref={(node) => {
            fxRefs.current[i] = node;
          }}
          renderOrder={8}
        >
          <spriteMaterial map={glowTex} transparent opacity={0} depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
        </sprite>
      ))}

      <Snowfall count={quality.coarse ? 140 : 260} area={[22, 16, 24]} center={[0, -1, 0]} speed={1.7} size={0.14} />
      <fog attach="fog" args={['#0c2042', 26, 56]} />
    </>
  );
}

function smoothPop(t: number): number {
  if (t >= 1) return 1;
  const c = 1.9;
  const c3 = c + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function Hearts({ hp, side }: { hp: number; side: 'me' | 'opp' }) {
  return (
    <span className={`sb-hearts sb-hearts--${side}`} aria-label={`${hp} 颗爱心`}>
      {Array.from({ length: MAX_HP }, (_, i) => (
        <HeartIcon key={i} size={15} className={`sb-heart ${i < hp ? 'is-full' : ''}`} />
      ))}
    </span>
  );
}

export function SnowballGame({ client, session, me, opp, oppOnline, isHost, rematchPending, onExit, onRematch }: GameProps) {
  const refreshRef = useRef<() => void>(() => {});
  const queued = useRef(false);
  const engine = useMemo(
    () =>
      new SnowballEngine(session.round, session.seed, isHost ? 'host' : 'guest', me.id, opp?.id ?? 'opponent', client, {
        sfx: (name) => audio.sfx(name),
        hud: () => refreshRef.current(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, session.round, session.seed, me.id, opp?.id, isHost],
  );
  const [hud, setHud] = useState(() => engine.hudState());
  const [confirmExit, setConfirmExit] = useState(false);

  useEffect(() => {
    refreshRef.current = () => {
      if (queued.current) return;
      queued.current = true;
      requestAnimationFrame(() => {
        queued.current = false;
        setHud(engine.hudState());
      });
    };
    return () => {
      engine.dispose();
    };
  }, [engine]);

  // result fanfare (once)
  const resultShown = useRef(false);
  useEffect(() => {
    if (hud.phase !== 'over' || hud.overVisible) return;
    const t = window.setInterval(() => refreshRef.current(), 150);
    return () => window.clearInterval(t);
  }, [hud.phase, hud.overVisible]);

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

  // keyboard controls
  useEffect(() => {
    const keys = new Set<string>();
    const sync = () => {
      const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const y = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      engine.input.x = x;
      engine.input.y = y;
    };
    const down = (e: KeyboardEvent) => {
      if (keys.has(e.code)) {
        if (e.code === 'Space') e.preventDefault();
        return;
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyJ'].includes(e.code)) {
        e.preventDefault();
        keys.add(e.code);
        if (e.code === 'Space' || e.code === 'KeyJ') {
          if (!e.repeat) engine.queueThrow();
        } else sync();
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.code);
      sync();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [engine]);

  // joystick
  const joyBase = useRef<HTMLDivElement>(null);
  const joyKnob = useRef<HTMLDivElement>(null);
  const joyPointer = useRef<number | null>(null);
  const moveJoy = (clientX: number, clientY: number) => {
    const el = joyBase.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const max = r.width * 0.3;
    let dx = clientX - (r.left + r.width / 2);
    let dy = clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > max) {
      dx = (dx / d) * max;
      dy = (dy / d) * max;
    }
    engine.input.x = Math.abs(dx) < max * 0.12 ? 0 : dx / max;
    engine.input.y = Math.abs(dy) < max * 0.12 ? 0 : -dy / max;
    if (joyKnob.current) joyKnob.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const endJoy = () => {
    joyPointer.current = null;
    engine.input.x = 0;
    engine.input.y = 0;
    if (joyKnob.current) joyKnob.current.style.transform = 'translate(0px, 0px)';
  };

  const myVariant: MascotVariant = isHost ? 'host' : 'guest';
  const oppVariant: MascotVariant = isHost ? 'guest' : 'host';
  const result = hud.result;
  const win = result?.winner === 'me';
  const draw = result?.winner === 'draw';

  return (
    <div className="sb">
      <div className="lobby-canvas sb__canvas">
        <Canvas
          shadows
          dpr={quality.dpr}
          camera={{ fov: 48, near: 0.5, far: 240, position: [0, 24, 16] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          fallback={<div className="canvas-fallback" />}
        >
          <color attach="background" args={['#071224']} />
          <Arena
            engine={engine}
            myVariant={myVariant}
            oppVariant={oppVariant}
            myName={me.name}
            oppName={opp?.name ?? 'TA'}
            onPhase={() => refreshRef.current()}
          />
        </Canvas>
      </div>

      <div className="sb__hud">
        <div className="sb__top">
          <button type="button" className="icon-btn" onClick={() => (hud.phase === 'over' ? onExit() : setConfirmExit(true))} aria-label="退出本局">
            <BackIcon size={20} />
          </button>
          <div className="sb__timer glass">
            <span className="sb__timer-label">SNOWBALL</span>
            <strong>{hud.timeText}</strong>
          </div>
          <div className="sb__top-chips">
            <div className={`sb__giant ${hud.giantShots > 0 ? 'is-on' : ''}`} aria-label={`巨型雪球 ${hud.giantShots} 发`}>
              <span aria-hidden="true">✦</span> ×{hud.giantShots}
            </div>
            <div className={`sb__shield ${hud.shield ? 'is-on' : ''}`} aria-label={hud.shield ? '护盾已装备' : '暂无护盾'}>
              🛡
            </div>
          </div>
        </div>

        <div className="sb__round glass" aria-label={`三局两胜，第 ${hud.roundIndex + 1} 局，你赢 ${hud.myRoundWins} 局，TA 赢 ${hud.oppRoundWins} 局`}>
          <span>
            三局两胜 · 第 {hud.roundIndex + 1}/{hud.totalRounds} 局
          </span>
          <strong>
            {hud.myRoundWins}
            <em>:</em>
            {hud.oppRoundWins}
          </strong>
        </div>

        <div className="sb__score glass">
          <div className="sb__side">
            <span className="sb__avatar">
              <Avatar value={me.avatar} alt={`${me.name} 的猫咪头像`} fill />
            </span>
            <div className="sb__side-info">
              <strong>{me.name}</strong>
              <Hearts hp={hud.meHp} side="me" />
            </div>
          </div>
          <span className="sb__vs">VS</span>
          <div className="sb__side sb__side--opp">
            <div className="sb__side-info">
              <strong>{opp?.name ?? 'TA'}</strong>
              <Hearts hp={hud.oppHp} side="opp" />
            </div>
            <span className="sb__avatar">
              <Avatar value={opp?.avatar} alt={opp ? `${opp.name} 的猫咪头像` : '对手头像'} fill />
            </span>
          </div>
        </div>

        {hud.countdownLabel && !result && hud.phase !== 'roundEnd' && (
          <div className="sb__count" key={`${hud.roundIndex}-${hud.countdownLabel}`} aria-live="polite">
            <span className={hud.countdownLabel === 'GO!' ? 'is-go' : ''}>{hud.countdownLabel}</span>
          </div>
        )}

        {hud.toast && !result && hud.phase !== 'roundEnd' && (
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

      {hud.phase === 'roundEnd' && hud.roundResult && (
        <div className={`sb__roundend glass is-${hud.roundResult.winner}`} aria-live="polite">
          <strong>
            {hud.roundResult.winner === 'me' ? `🎉 第 ${hud.roundIndex + 1} 局你拿下！` : hud.roundResult.winner === 'opp' ? `第 ${hud.roundIndex + 1} 局被 TA 拿下` : `第 ${hud.roundIndex + 1} 局打平`}
          </strong>
          <span>
            大比分 {hud.myRoundWins} : {hud.oppRoundWins} · 下一局随机新障碍，马上开始…
          </span>
        </div>
      )}

      {(hud.phase === 'playing' || hud.phase === 'countdown') && (
        <div className="sb__controls">
          <div
            ref={joyBase}
            className="sb__joy"
            aria-label="移动摇杆"
            onPointerDown={(e) => {
              if (joyPointer.current !== null) return;
              joyPointer.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              moveJoy(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joyPointer.current === e.pointerId) moveJoy(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (joyPointer.current === e.pointerId) endJoy();
            }}
            onPointerCancel={(e) => {
              if (joyPointer.current === e.pointerId) endJoy();
            }}
            onLostPointerCapture={(e) => {
              if (joyPointer.current === e.pointerId) endJoy();
            }}
          >
            <span className="sb__joy-ring" aria-hidden="true" />
            <div ref={joyKnob} className="sb__joy-knob">
              ❄
            </div>
          </div>

          <p className="sb__hint">摇杆走位 · 自动瞄准</p>

          <button
            type="button"
            className={`sb__throw ${hud.giantShots > 0 ? 'is-giant' : ''}`}
            aria-label="丢雪球"
            onPointerDown={(e) => {
              e.preventDefault();
              engine.queueThrow();
            }}
          >
            <span className="sb__throw-ball" aria-hidden="true" />
            <span className="sb__throw-text">丢！</span>
          </button>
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
            <h2 className="gameover__title">{win ? '三局两胜，你赢啦！' : draw ? '三局打平！' : '惜败一场'}</h2>
            <p className="gameover__sub">
              大比分 {hud.myRoundWins} : {hud.oppRoundWins} ·{' '}
              {win
                ? '先赢两局拿下比赛，走位和雪球都太稳了！'
                : draw
                  ? '三局打完两边胜局一样多，默契拉满。'
                  : 'TA 先赢下两局，下一场记得捡护盾和爱心～'}
            </p>
            <div className="gameover__stats">
              <div>
                <strong>{hud.hits}</strong>
                <span>命中</span>
              </div>
              <div>
                <strong>{hud.throws}</strong>
                <span>投出</span>
              </div>
              <div>
                <strong>{hud.elapsedText}</strong>
                <span>用时</span>
              </div>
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
