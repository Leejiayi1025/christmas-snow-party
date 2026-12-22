import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Mascot, type MascotAnim } from './Mascot';
import { Cabin, GiftBox, Glow, LampPost, LightString, NightSky, PineTree, ShadowBlob, Snowman, Snowfall, StarMesh } from './props';
import { quality } from './quality';

const DEG = Math.PI / 180;

function LobbyCamera({ mode }: { mode: 'home' | 'room' }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  useEffect(() => {
    const aspect = size.width / size.height;
    const wide = aspect > 1.2 && size.width >= 760;
    let fx = 0.5;
    let fy = 0.44;
    let zoom = 1.3;
    if (wide) {
      fy = 0.5;
      zoom = 1.3;
      fx = mode === 'home' ? 0.68 : 0.275;
      zoom = 1.36;
    } else if (mode === 'room') {
      fy = 0.17;
      zoom = 1.32;
    }
    const fov = 30;
    const tan = Math.tan((fov / 2) * DEG);
    const distWidth = 5.15 / (tan * aspect);
    const distHeight = 6.2 / tan;
    const dist = Math.max(distWidth, distHeight) * zoom;
    const halfH = dist * tan;
    const halfW = halfH * aspect;
    const tx = -(2 * fx - 1) * halfW;
    const ty = (2 * fy - 1) * halfH;
    const elevation = 7 * DEG;
    camera.fov = fov;
    camera.near = 0.5;
    camera.far = 240;
    camera.position.set(tx, ty + Math.sin(elevation) * dist, Math.cos(elevation) * dist);
    camera.lookAt(tx, ty, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, mode]);
  return null;
}

function Fireflies() {
  const group = useRef<THREE.Group>(null);
  const items = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        base: [(Math.random() - 0.5) * 11, 1 + Math.random() * 3.8, (Math.random() - 0.5) * 7] as [number, number, number],
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 0.5,
        color: i % 3 === 0 ? '#ffe6a8' : '#bfe9ff',
      })),
    [],
  );
  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.elapsedTime;
    group.current.children.forEach((child, i) => {
      const it = items[i];
      child.position.set(
        it.base[0] + Math.sin(t * it.speed + it.phase) * 0.9,
        it.base[1] + Math.sin(t * it.speed * 1.3 + it.phase * 2) * 0.45,
        it.base[2] + Math.cos(t * it.speed * 0.8 + it.phase) * 0.7,
      );
    });
  });
  return (
    <group ref={group}>
      {items.map((it, i) => (
        <Glow key={i} position={it.base} scale={0.55} color={it.color} opacity={0.85} />
      ))}
    </group>
  );
}

function Diorama({ guestPresent, cheerAt, mode }: { guestPresent: boolean; cheerAt: number; mode: 'home' | 'room' }) {
  const hostAnim = useRef<MascotAnim>({});
  const guestAnim = useRef<MascotAnim>({});
  const snowCount = quality.coarse ? 150 : 300;
  const size = useThree((s) => s.size);
  const wide = size.width / size.height > 1.2 && size.width >= 760;
  const moonPosition: [number, number, number] = wide
    ? mode === 'home'
      ? [3.4, 6.1, -38]
      : [-2.2, 6.4, -38]
    : mode === 'home'
      ? [2.3, 3.8, -38]
      : [2.1, 0.2, -38];

  useEffect(() => {
    if (cheerAt) {
      hostAnim.current.cheerAt = performance.now();
      guestAnim.current.cheerAt = performance.now();
    }
  }, [cheerAt]);

  useEffect(() => {
    guestAnim.current.cheer = guestPresent;
  }, [guestPresent]);

  return (
    <>
      <LobbyCamera mode={mode} />
      <NightSky radius={90} moonPosition={moonPosition} />

      <hemisphereLight args={['#d3e5ff', '#4b5c8f', 1.3]} />
      <ambientLight intensity={0.28} color="#ffd9b5" />
      <directionalLight
        position={[-6, 14, 11]}
        intensity={2.5}
        color="#fff0da"
        castShadow
        shadow-mapSize-width={quality.shadowMap}
        shadow-mapSize-height={quality.shadowMap}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={10}
        shadow-camera-bottom={-8}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[7, 7, -9]} intensity={1.15} color="#7fb6ff" />
      <pointLight position={[2.5, 3.1, -0.4]} intensity={40} distance={10} decay={2} color="#ffb45c" />
      <pointLight position={[-1.8, 1.7, 0.8]} intensity={26} distance={8} decay={2} color="#ffa64d" />

      {/* floating snow island */}
      <group>
        <mesh position={[0, -0.46, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[6.9, 6.3, 0.92, 44]} />
          <meshStandardMaterial color="#e6f0ff" roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.0, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
          <torusGeometry args={[6.75, 0.34, 10, 56]} />
          <meshStandardMaterial color="#f4f9ff" roughness={0.95} />
        </mesh>
        {/* ice-rock underside */}
        <mesh position={[0, -1.95, 0]} rotation={[Math.PI, 0, 0]} castShadow>
          <cylinderGeometry args={[2.4, 6.25, 2.2, 16, 2]} />
          <meshStandardMaterial color="#3d6dac" roughness={0.75} flatShading />
        </mesh>
        <mesh position={[0, -3.7, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[2.4, 1.7, 9, 2]} />
          <meshStandardMaterial color="#33609c" roughness={0.8} flatShading />
        </mesh>
        {/* soft snow mounds on top */}
        <mesh position={[0.1, -0.04, -0.4]} scale={[1, 0.22, 0.72]} receiveShadow>
          <sphereGeometry args={[5.6, 20, 12]} />
          <meshStandardMaterial color="#edf4ff" roughness={0.95} />
        </mesh>
        {/* hanging icicles under the rim */}
        {[0.3, 1.1, 1.9, 2.8, 3.7, 4.5, 5.4].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 5.6, -1.05 - (i % 3) * 0.22, Math.sin(a) * 5.6]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.2, 0.9 + (i % 3) * 0.35, 6]} />
            <meshStandardMaterial color="#bfe0ff" roughness={0.25} metalness={0.1} emissive="#3d7fc4" emissiveIntensity={0.25} />
          </mesh>
        ))}
        {/* mist below */}
        <Glow position={[0, -3.3, -0.5]} scale={[15, 5]} color="#5c9bff" opacity={0.2} />
      </group>

      {/* snow drifts at the edges */}
      <mesh position={[-4.6, 0.1, -2.6]} scale={[1.7, 0.42, 1.3]} receiveShadow>
        <sphereGeometry args={[1, 16, 10]} />
        <meshStandardMaterial color="#eef5ff" roughness={0.95} />
      </mesh>
      <mesh position={[4.4, 0.06, 1.7]} scale={[1.5, 0.36, 1.1]} receiveShadow>
        <sphereGeometry args={[1, 16, 10]} />
        <meshStandardMaterial color="#eaf3ff" roughness={0.95} />
      </mesh>

      {/* scene props */}
      <Cabin position={[-2.35, 0, -1.55]} rotation={-0.3} scale={1.2} />
      <PineTree position={[2.35, 0, -1.85]} height={4.8} radius={1.1} star lights={48} />
      <PineTree position={[-4.55, 0, -3.0]} height={3.2} radius={0.95} lights={18} />
      <PineTree position={[0.5, 0, -3.85]} height={3.6} radius={1.0} />
      <PineTree position={[4.55, 0, -3.05]} height={2.6} radius={0.85} lights={14} />
      <Snowman position={[-3.1, 0, 0.55]} rotation={0.5} scale={0.9} />
      <GiftBox position={[3.05, 0, 0.42]} size={0.56} color="#e8453c" ribbon="#ffd36b" rotation={0.32} />
      <GiftBox position={[3.72, 0, -0.35]} size={0.48} color="#1f9d74" ribbon="#ffd36b" rotation={-0.4} />
      <GiftBox position={[2.42, 0, 0.9]} size={0.4} color="#3b6fd4" ribbon="#fff2d0" rotation={0.15} />
      <GiftBox position={[-4.3, 0, 1.35]} size={0.46} color="#ff8a3d" ribbon="#fff2d0" rotation={-0.25} />
      <LampPost position={[-4.45, 0, 0.85]} height={2.25} />
      <LightString from={[-4.45, 2.3, 0.85]} to={[-3.25, 2.7, -0.5]} count={8} sag={0.42} bulbSize={0.075} />
      <LightString from={[2.35, 4.2, -1.85]} to={[5.0, 1.7, 0.6]} count={12} sag={0.7} bulbSize={0.075} />
      {/* wooden posts for the right light string */}
      <mesh position={[5.0, 0.85, 0.6]} castShadow>
        <cylinderGeometry args={[0.07, 0.09, 1.7, 7]} />
        <meshStandardMaterial color="#6b4128" roughness={0.85} />
      </mesh>
      <mesh position={[5.0, 0.26, 0.6]} castShadow>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshStandardMaterial color="#eef5ff" roughness={0.95} />
      </mesh>

      {/* little snow pile + star on the ground for depth */}
      <StarMesh position={[-1.0, 0.16, 2.9]} scale={0.42} color="#ffd36b" />

      {/* the two mascots */}
      <ShadowBlob position={[-0.95, 0.035, 2.25]} scale={[1.7, 1.1]} opacity={0.38} />
      <ShadowBlob position={[0.95, 0.035, 2.25]} scale={[1.7, 1.1]} opacity={0.38} />
      <group position={[-0.95, 0, 2.25]} rotation={[0, 0.14, 0]}>
        <Mascot variant="host" animRef={hostAnim} scale={1.16} />
      </group>
      <group position={[0.95, 0, 2.25]} rotation={[0, -0.14, 0]}>
        <Mascot variant="guest" animRef={guestAnim} scale={1.16} />
      </group>

      <Fireflies />
      <Snowfall count={snowCount} area={[17, 13, 15]} center={[0, -1.2, 0.5]} speed={1.55} size={0.135} />
      <fog attach="fog" args={['#17365c', 42, 120]} />
    </>
  );
}

export function LobbyScene({ mode = 'home', guestPresent = false, cheerAt = 0 }: { mode?: 'home' | 'room'; guestPresent?: boolean; cheerAt?: number }) {
  return (
    <div className="lobby-canvas" aria-hidden="true">
      <Canvas
        shadows
        dpr={quality.dpr}
        camera={{ fov: 30, near: 0.5, far: 240, position: [0, 7, 32] }}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        fallback={<div className="canvas-fallback" />}
      >
        <color attach="background" args={['#081428']} />
        <Diorama guestPresent={guestPresent} cheerAt={cheerAt} mode={mode} />
      </Canvas>
    </div>
  );
}
