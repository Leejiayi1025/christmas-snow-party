import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { dotTexture, glowTexture } from './textures';

export const BULB_COLORS = ['#ff5a5f', '#ffd36b', '#27d18b', '#6fc3ff', '#ff8fd0', '#ffb043'];

/* ───────────────────────────── Glow sprite ───────────────────────────── */

export function Glow({
  position,
  scale = 1,
  color = '#ffd36b',
  opacity = 0.7,
  depthTest = true,
}: {
  position: [number, number, number];
  scale?: number | [number, number];
  color?: string;
  opacity?: number;
  depthTest?: boolean;
}) {
  const tex = useMemo(() => glowTexture(), []);
  const s: [number, number] = Array.isArray(scale) ? scale : [scale, scale];
  return (
    <sprite position={position} scale={[s[0], s[1], 1]} renderOrder={4}>
      <spriteMaterial
        map={tex}
        color={color}
        transparent
        opacity={opacity}
        depthWrite={false}
        depthTest={depthTest}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
        fog={false}
      />
    </sprite>
  );
}

/* ───────────────────────────── Night sky ───────────────────────────── */

function makeSkyGeometry(radius: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 28, 18);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = new THREE.Color('#030a1c');
  const mid = new THREE.Color('#143863');
  const horizon = new THREE.Color('#2a5a8c');
  const low = new THREE.Color('#0a1a34');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i) / radius;
    if (y >= 0) {
      if (y < 0.16) c.copy(horizon).lerp(mid, y / 0.16);
      else c.copy(mid).lerp(top, (y - 0.16) / 0.84);
      if (y < 0.16) c.lerp(horizon, (1 - y / 0.16) * 0.35);
    } else {
      c.copy(horizon).lerp(low, Math.min(1, -y * 6));
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function NightSky({ radius = 80, moon = true, moonPosition = [20, 24, -46] as [number, number, number] }: { radius?: number; moon?: boolean; moonPosition?: [number, number, number] }) {
  const group = useRef<THREE.Group>(null);
  const skyGeo = useMemo(() => makeSkyGeometry(radius), [radius]);
  const starGeo = useMemo(() => {
    const count = 420;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [new THREE.Color('#ffffff'), new THREE.Color('#cfe4ff'), new THREE.Color('#ffe7b8'), new THREE.Color('#bcd7ff')];
    for (let i = 0; i < count; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const y = 0.06 + Math.pow(Math.random(), 0.8) * 0.94;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const dist = radius * 0.86;
      positions[i * 3] = Math.cos(theta) * r * dist;
      positions[i * 3 + 1] = y * dist;
      positions[i * 3 + 2] = Math.sin(theta) * r * dist;
      const col = palette[Math.floor(Math.random() * palette.length)];
      const bright = 0.55 + Math.random() * 0.45;
      colors[i * 3] = col.r * bright;
      colors[i * 3 + 1] = col.g * bright;
      colors[i * 3 + 2] = col.b * bright;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [radius]);
  const starTex = useMemo(() => dotTexture(), []);
  const starsRef = useRef<THREE.Points>(null);

  useFrame(({ camera }, dt) => {
    if (!group.current) return;
    group.current.position.set(camera.position.x, Math.min(0, camera.position.y * 0.25), camera.position.z);
    if (starsRef.current) {
      const mat = starsRef.current.material as THREE.PointsMaterial;
      mat.opacity = 0.82 + Math.sin(performance.now() / 1400) * 0.1;
    }
    void dt;
  });

  return (
    <group ref={group}>
      <mesh geometry={skyGeo} renderOrder={-20} frustumCulled={false}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
      <points ref={starsRef} geometry={starGeo} renderOrder={-19} frustumCulled={false}>
        <pointsMaterial
          map={starTex}
          size={1.35}
          sizeAttenuation
          vertexColors
          transparent
          opacity={0.9}
          depthWrite={false}
          depthTest={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </points>
      {moon && (
        <group position={moonPosition}>
          <mesh renderOrder={-18}>
            <sphereGeometry args={[2.3, 24, 18]} />
            <meshBasicMaterial color="#fff4d6" toneMapped={false} fog={false} depthWrite={false} />
          </mesh>
          <mesh position={[0.7, 0.5, 1.7]} renderOrder={-17}>
            <sphereGeometry args={[0.42, 12, 10]} />
            <meshBasicMaterial color="#f0dfb6" toneMapped={false} fog={false} depthWrite={false} />
          </mesh>
          <mesh position={[-0.8, -0.4, 1.9]} renderOrder={-17}>
            <sphereGeometry args={[0.3, 12, 10]} />
            <meshBasicMaterial color="#f0dfb6" toneMapped={false} fog={false} depthWrite={false} />
          </mesh>
          <Glow position={[0, 0, 1.5]} scale={16} color="#ffe6ad" opacity={0.42} depthTest={false} />
        </group>
      )}
    </group>
  );
}

/* ───────────────────────────── Snowfall ───────────────────────────── */

export function Snowfall({
  count = 360,
  area = [26, 16, 26] as [number, number, number],
  center = [0, 0, 0] as [number, number, number],
  speed = 2.4,
  size = 0.17,
  follow = false,
  opacity = 0.92,
}: {
  count?: number;
  area?: [number, number, number];
  center?: [number, number, number];
  speed?: number;
  size?: number;
  follow?: boolean;
  opacity?: number;
}) {
  const group = useRef<THREE.Group>(null);
  const pointsRef = useRef<THREE.Points>(null);
  const tex = useMemo(() => dotTexture(), []);
  const data = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * area[0];
      positions[i * 3 + 1] = Math.random() * area[1];
      positions[i * 3 + 2] = (Math.random() - 0.5) * area[2];
      seeds[i * 3] = 0.55 + Math.random() * 0.9; // fall speed
      seeds[i * 3 + 1] = Math.random() * Math.PI * 2; // sway phase
      seeds[i * 3 + 2] = 0.35 + Math.random() * 0.9; // sway size / radius
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { geo, positions, seeds };
  }, [count, area]);

  useFrame(({ camera }, dt) => {
    const step = Math.min(0.05, dt);
    const pos = data.positions;
    const t = performance.now() / 1000;
    for (let i = 0; i < count; i += 1) {
      const rate = data.seeds[i * 3];
      pos[i * 3 + 1] -= speed * rate * step;
      pos[i * 3] += Math.sin(t * 0.9 + data.seeds[i * 3 + 1]) * data.seeds[i * 3 + 2] * step * 0.55;
      pos[i * 3 + 2] += Math.cos(t * 0.7 + data.seeds[i * 3 + 1]) * step * 0.18;
      if (pos[i * 3 + 1] < 0) {
        pos[i * 3 + 1] += area[1];
        pos[i * 3] = (Math.random() - 0.5) * area[0];
        pos[i * 3 + 2] = (Math.random() - 0.5) * area[2];
      }
    }
    if (pointsRef.current) {
      const attr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
      attr.needsUpdate = true;
    }
    if (group.current) {
      if (follow) group.current.position.set(camera.position.x, 0, camera.position.z);
      else group.current.position.set(center[0], center[1], center[2]);
    }
  });

  return (
    <group ref={group}>
      <points ref={pointsRef} geometry={data.geo} frustumCulled={false} renderOrder={6}>
        <pointsMaterial
          map={tex}
          size={size}
          sizeAttenuation
          transparent
          opacity={opacity}
          depthWrite={false}
          color="#ffffff"
          toneMapped={false}
          fog={false}
        />
      </points>
    </group>
  );
}

/* ───────────────────────────── String lights ───────────────────────────── */

export function LightString({
  from,
  to,
  count = 12,
  sag = 0.5,
  bulbSize = 0.085,
  colors = BULB_COLORS,
  twinkle = true,
}: {
  from: [number, number, number];
  to: [number, number, number];
  count?: number;
  sag?: number;
  bulbSize?: number;
  colors?: string[];
  twinkle?: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const { curveGeo, bulbPositions, baseColors } = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const steps = 16;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      pts.push(
        new THREE.Vector3(
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
          from[2] + (to[2] - from[2]) * t,
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 20, 0.018, 4, false);
    const bulbs: THREE.Vector3[] = [];
    const cols: THREE.Color[] = [];
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const p = curve.getPoint(t);
      bulbs.push(new THREE.Vector3(p.x, p.y - bulbSize * 0.9, p.z));
      cols.push(new THREE.Color(colors[i % colors.length]));
    }
    return { curveGeo: tube, bulbPositions: bulbs, baseColors: cols };
  }, [from, to, count, sag, bulbSize, colors]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < bulbPositions.length; i += 1) {
      dummy.position.copy(bulbPositions[i]);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, baseColors[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [bulbPositions, baseColors, dummy]);

  useFrame(({ clock }) => {
    if (!twinkle || !meshRef.current || !meshRef.current.instanceColor) return;
    const t = clock.elapsedTime;
    const countN = bulbPositions.length;
    for (let i = 0; i < countN; i += 1) {
      const phase = 0.62 + 0.38 * Math.sin(t * 3.1 + i * 1.7);
      tmpColor.copy(baseColors[i]).multiplyScalar(0.55 + phase * 0.55);
      meshRef.current.setColorAt(i, tmpColor);
    }
    meshRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <mesh geometry={curveGeo}>
        <meshBasicMaterial color="#0b1a30" />
      </mesh>
      <instancedMesh ref={meshRef} args={[undefined, undefined, bulbPositions.length]} frustumCulled={false}>
        <sphereGeometry args={[bulbSize, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/* ───────────────────────────── Star ───────────────────────────── */

function makeStarGeometry(outer = 0.5, inner = 0.22, depth = 0.14): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r - 0.08;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

export function StarMesh({ position, scale = 1, color = '#ffd36b', spin = true }: { position: [number, number, number]; scale?: number; color?: string; spin?: boolean }) {
  const geo = useMemo(() => makeStarGeometry(0.5, 0.23, 0.16), []);
  const ref = useRef<THREE.Mesh>(null);
  const base = useMemo(() => position, [position]);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    if (spin) ref.current.rotation.y = Math.sin(t * 1.3) * 0.5;
    ref.current.position.y = base[1] + Math.sin(t * 1.8) * 0.05;
  });
  return (
    <group>
      <mesh ref={ref} geometry={geo} position={position} scale={scale} castShadow>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.15} metalness={0.35} roughness={0.3} toneMapped={false} />
      </mesh>
      <Glow position={[position[0], position[1], position[2] + 0.25]} scale={2.4 * scale} color={color} opacity={0.75} />
    </group>
  );
}

/* ───────────────────────────── Pine tree ───────────────────────────── */

export function PineTree({
  position = [0, 0, 0],
  height = 3,
  radius = 1,
  star = false,
  lights = 0,
  snow = true,
  castShadow = true,
}: {
  position?: [number, number, number];
  height?: number;
  radius?: number;
  star?: boolean;
  lights?: number;
  snow?: boolean;
  castShadow?: boolean;
}) {
  const trunkH = height * 0.16;
  const tiers = [
    { y: 0.42, r: 0.56, h: 0.44 },
    { y: 0.66, r: 0.45, h: 0.4 },
    { y: 0.88, r: 0.34, h: 0.34 },
  ];
  return (
    <group position={position}>
      <mesh position={[0, trunkH / 2, 0]} castShadow={castShadow} receiveShadow>
        <cylinderGeometry args={[radius * 0.12, radius * 0.16, trunkH, 7]} />
        <meshStandardMaterial color="#5b3a26" roughness={0.9} flatShading />
      </mesh>
      {tiers.map((tier, i) => {
        const cy = height * tier.y;
        const coneH = height * tier.h;
        const coneR = radius * tier.r * 1.7;
        return (
          <group key={i}>
            <mesh position={[0, cy, 0]} castShadow={castShadow} receiveShadow>
              <coneGeometry args={[coneR, coneH, 7]} />
              <meshStandardMaterial color={i === 0 ? '#1b6b52' : i === 1 ? '#1f7a5c' : '#258a67'} roughness={0.85} flatShading />
            </mesh>
            {snow && (
              <mesh position={[0, cy + coneH * 0.2, 0]} castShadow={false}>
                <coneGeometry args={[coneR * 0.72, coneH * 0.58, 7]} />
                <meshStandardMaterial color="#eef5ff" roughness={0.9} flatShading />
              </mesh>
            )}
          </group>
        );
      })}
      {lights > 0 && <TreeLights height={height} radius={radius} count={lights} />}
      {star && <StarMesh position={[0, height * 1.04 + 0.12, 0]} scale={height * 0.24} />}
    </group>
  );
}

function TreeLights({ height, radius, count }: { height: number; radius: number; count: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => {
    const list: Array<{ pos: [number, number, number]; color: THREE.Color }> = [];
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const tierT = (t * 3) % 1; // 0 at bottom of a tier..1 at top
      const tierIndex = Math.min(2, Math.floor(t * 3));
      const tierRadius = radius * [0.56, 0.45, 0.34][tierIndex] * 1.7;
      const tierBase = height * [0.42, 0.66, 0.88][tierIndex];
      const tierH = height * [0.44, 0.4, 0.34][tierIndex];
      const r = tierRadius * (1 - tierT) * 0.92 + 0.05;
      const angle = i * 2.35 + tierIndex;
      list.push({
        pos: [Math.cos(angle) * r, tierBase - tierH * 0.5 + tierT * tierH + 0.04, Math.sin(angle) * r],
        color: new THREE.Color(BULB_COLORS[i % BULB_COLORS.length]),
      });
    }
    return list;
  }, [height, radius, count]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    items.forEach((item, i) => {
      dummy.position.set(...item.pos);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, item.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [items, dummy]);
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, items.length]} frustumCulled={false}>
      <sphereGeometry args={[0.065, 7, 5]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/* ───────────────────────────── Gift box ───────────────────────────── */

export function GiftBox({
  position = [0, 0, 0],
  size = 0.8,
  color = '#e8453c',
  ribbon = '#ffd36b',
  rotation = 0,
  castShadow = true,
}: {
  position?: [number, number, number];
  size?: number;
  color?: string;
  ribbon?: string;
  rotation?: number;
  castShadow?: boolean;
}) {
  const h = size;
  const rw = size * 0.16;
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, h / 2, 0]} castShadow={castShadow} receiveShadow>
        <boxGeometry args={[size, h, size]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[size + 0.025, h + 0.025, rw]} />
        <meshStandardMaterial color={ribbon} roughness={0.45} metalness={0.15} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[rw, h + 0.025, size + 0.025]} />
        <meshStandardMaterial color={ribbon} roughness={0.45} metalness={0.15} />
      </mesh>
      <mesh position={[0, h + 0.03, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[rw * 1.1, 0.05, size * 0.75]} />
        <meshStandardMaterial color={ribbon} roughness={0.45} metalness={0.15} />
      </mesh>
      <mesh position={[0, h + 0.03, 0]} rotation={[0, -Math.PI / 4, 0]}>
        <boxGeometry args={[rw * 1.1, 0.05, size * 0.75]} />
        <meshStandardMaterial color={ribbon} roughness={0.45} metalness={0.15} />
      </mesh>
      {/* bow loops */}
      <mesh position={[-size * 0.13, h + 0.12, 0]} rotation={[Math.PI / 2, 0, 0.5]} castShadow={false}>
        <torusGeometry args={[size * 0.13, rw * 0.36, 7, 12]} />
        <meshStandardMaterial color={ribbon} roughness={0.45} metalness={0.15} />
      </mesh>
      <mesh position={[size * 0.13, h + 0.12, 0]} rotation={[Math.PI / 2, 0, -0.5]} castShadow={false}>
        <torusGeometry args={[size * 0.13, rw * 0.36, 7, 12]} />
        <meshStandardMaterial color={ribbon} roughness={0.45} metalness={0.15} />
      </mesh>
      <mesh position={[0, h + 0.1, 0]}>
        <sphereGeometry args={[rw * 0.62, 8, 6]} />
        <meshStandardMaterial color={ribbon} roughness={0.45} metalness={0.15} />
      </mesh>
    </group>
  );
}

/* ───────────────────────────── Snowman ───────────────────────────── */

export function Snowman({ position = [0, 0, 0], rotation = 0, scale = 1 }: { position?: [number, number, number]; rotation?: number; scale?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <mesh position={[0, 0.46, 0]} castShadow receiveShadow>
        <sphereGeometry args={[0.46, 14, 12]} />
        <meshStandardMaterial color="#f2f7ff" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.1, 0]} castShadow>
        <sphereGeometry args={[0.34, 14, 12]} />
        <meshStandardMaterial color="#f7faff" roughness={0.85} />
      </mesh>
      {/* eyes */}
      <mesh position={[-0.12, 1.18, 0.3]}>
        <sphereGeometry args={[0.04, 8, 6]} />
        <meshStandardMaterial color="#1a2236" roughness={0.4} />
      </mesh>
      <mesh position={[0.12, 1.18, 0.3]}>
        <sphereGeometry args={[0.04, 8, 6]} />
        <meshStandardMaterial color="#1a2236" roughness={0.4} />
      </mesh>
      {/* carrot */}
      <mesh position={[0, 1.09, 0.44]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.055, 0.26, 7]} />
        <meshStandardMaterial color="#ff8a2b" roughness={0.6} />
      </mesh>
      {/* scarf */}
      <mesh position={[0, 0.86, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.26, 0.075, 8, 16]} />
        <meshStandardMaterial color="#e8453c" roughness={0.7} />
      </mesh>
      <mesh position={[0.2, 0.66, 0.2]} rotation={[0.15, 0, -0.2]}>
        <boxGeometry args={[0.12, 0.34, 0.05]} />
        <meshStandardMaterial color="#e8453c" roughness={0.7} />
      </mesh>
      {/* buttons */}
      {[0.62, 0.42, 0.24].map((y, i) => (
        <mesh key={i} position={[0, y, 0.43 - Math.abs(y - 0.46) * 0.28]}>
          <sphereGeometry args={[0.042, 7, 5]} />
          <meshStandardMaterial color="#1a2236" roughness={0.5} />
        </mesh>
      ))}
      {/* twig arms */}
      <mesh position={[-0.5, 1.02, 0]} rotation={[0, 0, 1.05]}>
        <cylinderGeometry args={[0.022, 0.022, 0.55, 5]} />
        <meshStandardMaterial color="#5b3a26" roughness={0.9} />
      </mesh>
      <mesh position={[0.5, 1.02, 0]} rotation={[0, 0, -1.05]}>
        <cylinderGeometry args={[0.022, 0.022, 0.55, 5]} />
        <meshStandardMaterial color="#5b3a26" roughness={0.9} />
      </mesh>
      {/* hat */}
      <mesh position={[0, 1.52, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.3, 10]} />
        <meshStandardMaterial color="#1b2c52" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.38, 0]}>
        <cylinderGeometry args={[0.33, 0.33, 0.055, 12]} />
        <meshStandardMaterial color="#1b2c52" roughness={0.6} />
      </mesh>
    </group>
  );
}

/* ───────────────────────────── Cozy cabin ───────────────────────────── */

export function Cabin({ position = [0, 0, 0], rotation = 0, scale = 1 }: { position?: [number, number, number]; rotation?: number; scale?: number }) {
  const smokeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const gableGeo = useMemo(() => {
    // triangle in the (z, y) plane that closes the roof at both x ends
    const shape = new THREE.Shape();
    shape.moveTo(-1.06, 0);
    shape.lineTo(1.06, 0);
    shape.lineTo(0, 1.04);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
    geo.translate(0, 0, -0.05);
    geo.rotateY(Math.PI / 2);
    return geo;
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    smokeRefs.current.forEach((m, i) => {
      if (!m) return;
      const phase = (t * 0.28 + i * 0.25) % 1;
      m.position.y = 2.95 + phase * 1.5;
      m.position.x = 0.86 + Math.sin((t + i * 2) * 1.4) * 0.16 + phase * 0.4;
      const s = 0.16 + phase * 0.3;
      m.scale.setScalar(s);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.42 * (1 - phase) * Math.min(1, phase * 6);
    });
  });
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      {/* body */}
      <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.7, 1.7, 2.1]} />
        <meshStandardMaterial color="#6d4330" roughness={0.85} />
      </mesh>
      {/* corner beams */}
      {[-1.39, 1.39].map((x) =>
        [-1.09, 1.09].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, 0.85, z]} castShadow>
            <boxGeometry args={[0.14, 1.74, 0.14]} />
            <meshStandardMaterial color="#4d2d20" roughness={0.9} />
          </mesh>
        )),
      )}
      {/* gables at both x ends of the roof */}
      {[1.32, -1.32].map((x) => (
        <mesh key={x} position={[x, 1.7, 0]} geometry={gableGeo}>
          <meshStandardMaterial color="#6d4330" roughness={0.85} />
        </mesh>
      ))}
      {/* roof slabs */}
      {[1, -1].map((dir) => (
        <group key={dir} position={[0, 2.28, dir * 0.62]} rotation={[dir * 0.74, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[3.2, 0.14, 1.62]} />
            <meshStandardMaterial color="#8c2f2c" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.12, 0]} castShadow>
            <boxGeometry args={[3.26, 0.16, 1.64]} />
            <meshStandardMaterial color="#f1f6ff" roughness={0.92} />
          </mesh>
        </group>
      ))}
      {/* chimney */}
      <mesh position={[0.86, 2.5, -0.3]} castShadow>
        <boxGeometry args={[0.38, 1.0, 0.38]} />
        <meshStandardMaterial color="#7c3a31" roughness={0.85} />
      </mesh>
      <mesh position={[0.86, 3.03, -0.3]}>
        <boxGeometry args={[0.46, 0.12, 0.46]} />
        <meshStandardMaterial color="#f1f6ff" roughness={0.9} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          ref={(node) => {
            smokeRefs.current[i] = node;
          }}
          position={[0.86, 3.1, -0.3]}
          renderOrder={5}
        >
          <sphereGeometry args={[1, 8, 6]} />
          <meshBasicMaterial color="#dfe9ff" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      ))}
      {/* windows */}
      {[-0.68, 0.68].map((x) => (
        <group key={x} position={[x, 1.02, 1.06]}>
          <mesh>
            <planeGeometry args={[0.56, 0.6]} />
            <meshBasicMaterial color="#ffd27a" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.02]}>
            <boxGeometry args={[0.045, 0.62, 0.04]} />
            <meshStandardMaterial color="#4d2d20" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0, 0.02]}>
            <boxGeometry args={[0.58, 0.045, 0.04]} />
            <meshStandardMaterial color="#4d2d20" roughness={0.8} />
          </mesh>
        </group>
      ))}
      <Glow position={[-0.68, 1.02, 1.35]} scale={1.7} color="#ffb85c" opacity={0.42} />
      <Glow position={[0.68, 1.02, 1.35]} scale={1.7} color="#ffb85c" opacity={0.42} />
      <Glow position={[0.86, 3.2, -0.3]} scale={1.4} color="#cfd9ee" opacity={0.16} />
      {/* door */}
      <mesh position={[0, 0.58, 1.07]}>
        <boxGeometry args={[0.5, 1.0, 0.08]} />
        <meshStandardMaterial color="#b23a32" roughness={0.6} />
      </mesh>
      <mesh position={[0.16, 0.58, 1.12]}>
        <sphereGeometry args={[0.04, 8, 6]} />
        <meshStandardMaterial color="#ffd36b" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.1, 1.35]}>
        <boxGeometry args={[0.9, 0.12, 0.5]} />
        <meshStandardMaterial color="#5a4636" roughness={0.9} />
      </mesh>
      {/* roof eave lights */}
      <LightString from={[-1.58, 1.92, 1.42]} to={[1.58, 1.92, 1.42]} count={13} sag={0.28} bulbSize={0.07} />
    </group>
  );
}

/* ───────────────────────────── Lamp post ───────────────────────────── */

export function LampPost({ position = [0, 0, 0], height = 2.4, light = true }: { position?: [number, number, number]; height?: number; light?: boolean }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.19, 0.24, 8]} />
        <meshStandardMaterial color="#22304f" roughness={0.6} />
      </mesh>
      <mesh position={[0, height / 2, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.07, height, 7]} />
        <meshStandardMaterial color="#2b3a5e" roughness={0.55} />
      </mesh>
      <mesh position={[0, height + 0.16, 0]}>
        <sphereGeometry args={[0.2, 12, 10]} />
        <meshBasicMaterial color="#ffe2a0" toneMapped={false} />
      </mesh>
      <mesh position={[0, height + 0.4, 0]}>
        <coneGeometry args={[0.26, 0.2, 8]} />
        <meshStandardMaterial color="#8c2f2c" roughness={0.6} />
      </mesh>
      {light && <Glow position={[0, height + 0.16, 0.1]} scale={2.6} color="#ffcf78" opacity={0.5} />}
    </group>
  );
}

/* ───────────────────────────── Soft round shadow blob ───────────────────────────── */

export function ShadowBlob({ position = [0, 0.02, 0], scale = 1, opacity = 0.32 }: { position?: [number, number, number]; scale?: number | [number, number]; opacity?: number }) {
  const tex = useMemo(() => glowTexture(), []);
  const s: [number, number] = Array.isArray(scale) ? scale : [scale, scale];
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <planeGeometry args={[s[0], s[1]]} />
      <meshBasicMaterial map={tex} color="#020817" transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

/** Follows the camera's x/z each frame — handy for keeping far-away backdrops in view. */
export function useFollowCamera(ref: React.RefObject<THREE.Group | null>, yOffset = 0): void {
  useFrame(({ camera }) => {
    if (!ref.current) return;
    ref.current.position.set(camera.position.x, yOffset, camera.position.z);
  });
}

/** Returns the viewport aspect so scenes can refit the camera on resize. */
export function useAspect(): number {
  return useThree((s) => s.size.width / s.size.height);
}
