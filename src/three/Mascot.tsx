import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { damp } from '../lib/prng';
import { nameTagTexture } from './textures';

export type MascotVariant = 'host' | 'guest';

/** Mutable animation flags shared with the parent's game loop (no React re-renders per frame). */
export interface MascotAnim {
  moving?: boolean;
  cheer?: boolean;
  ko?: boolean;
  throwAt?: number;
  hitAt?: number;
  cheerAt?: number;
}

const PALETTES: Record<
  MascotVariant,
  { coat: string; belly: string; trim: string; scarf: string; hat: string; pom: string; mitten: string; nameColor: string }
> = {
  host: {
    coat: '#e8453c',
    belly: '#f4655a',
    trim: '#fff6ea',
    scarf: '#ffd36b',
    hat: '#e8453c',
    pom: '#fff6ea',
    mitten: '#ffd36b',
    nameColor: '#ffd36b',
  },
  guest: {
    coat: '#1f9d74',
    belly: '#3cbd91',
    trim: '#fff6ea',
    scarf: '#ff6b5e',
    hat: '#1b8a66',
    pom: '#ffd36b',
    mitten: '#fff1dc',
    nameColor: '#6ff0bd',
  },
};

export const MASCOT_NAME_COLOR: Record<MascotVariant, string> = { host: '#ffd36b', guest: '#6ff0bd' };

export function Mascot({
  variant = 'host',
  animRef,
  scale = 1,
  castShadow = true,
  holdSnowball = false,
}: {
  variant?: MascotVariant;
  animRef?: React.RefObject<MascotAnim | null>;
  scale?: number;
  castShadow?: boolean;
  holdSnowball?: boolean;
}) {
  const p = PALETTES[variant];
  const root = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const koEyes = useRef<THREE.Group>(null);
  const hitFlash = useRef(0);

  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    const step = Math.min(0.05, dt);
    const t = clock.elapsedTime;
    const a = animRef?.current || {};
    const now = performance.now();
    const cheer = Boolean(a.cheer || (a.cheerAt && now - a.cheerAt < 1600));
    const ko = Boolean(a.ko);
    const moving = Boolean(a.moving);
    const throwT = a.throwAt ? Math.max(0, 1 - (now - a.throwAt) / 240) : 0;
    const hitT = a.hitAt ? Math.max(0, 1 - (now - a.hitAt) / 380) : 0;
    if (hitT > hitFlash.current) hitFlash.current = hitT;
    hitFlash.current = Math.max(0, hitFlash.current - step * 2.4);

    // whole-body motion
    let bob = Math.sin(t * 2.2) * 0.025 + 0.01;
    let tiltZ = 0;
    let tiltX = 0;
    let spinY = Math.sin(t * 0.9) * 0.06;
    if (moving && !ko) {
      bob = Math.abs(Math.sin(t * 10)) * 0.075;
      tiltX = 0.1;
    }
    if (cheer && !ko) {
      bob = Math.abs(Math.sin(t * 9.5)) * 0.3;
      spinY = t * 2.6;
      tiltX = 0;
    }
    if (ko) {
      tiltZ = 1.42;
      bob = 0.14;
      tiltX = 0.05;
    } else if (hitT > 0) {
      tiltZ = -0.3 * hitT;
      tiltX = -0.22 * hitT;
    }
    g.position.y = damp(g.position.y, bob, 16, step);
    g.rotation.z = damp(g.rotation.z, tiltZ, ko ? 9 : 18, step);
    g.rotation.x = damp(g.rotation.x, tiltX, 14, step);
    g.rotation.y = ko ? g.rotation.y : damp(g.rotation.y, spinY, 10, step);
    const squash = 1 - hitFlash.current * 0.16;
    g.scale.set(scale * (1 + hitFlash.current * 0.14), scale * squash, scale * (1 + hitFlash.current * 0.14));

    // arms
    if (armL.current && armR.current) {
      let lz = -0.58;
      let rz = 0.58;
      let lx = moving && !ko ? Math.sin(t * 10) * 0.65 : 0;
      let rx = moving && !ko ? -Math.sin(t * 10) * 0.65 : 0;
      if (cheer && !ko) {
        lz = -2.45 + Math.sin(t * 12) * 0.18;
        rz = 2.45 - Math.sin(t * 12) * 0.18;
        lx = 0;
        rx = 0;
      }
      if (ko) {
        lz = -1.25;
        rz = 1.25;
        lx = 0;
        rx = 0;
      }
      if (throwT > 0) rx = -2.35 * Math.min(1, throwT * 1.6);
      armL.current.rotation.z = damp(armL.current.rotation.z, lz, 16, step);
      armR.current.rotation.z = damp(armR.current.rotation.z, rz, 16, step);
      armL.current.rotation.x = damp(armL.current.rotation.x, lx, 18, step);
      armR.current.rotation.x = damp(armR.current.rotation.x, rx, throwT > 0 ? 30 : 18, step);
    }

    // eyes: blink, and X eyes when knocked out
    if (eyes.current) {
      const cycle = t % 3.6;
      const blink = cycle > 3.46 ? 0.12 : 1;
      eyes.current.scale.y = blink;
      eyes.current.visible = !ko;
    }
    if (koEyes.current) koEyes.current.visible = ko;
  });

  const cap = (
    <>
      <mesh position={[0, 0.03, 0]} castShadow={castShadow}>
        <sphereGeometry args={[0.45, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={p.hat} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow={castShadow}>
        <torusGeometry args={[0.42, 0.088, 8, 22]} />
        <meshStandardMaterial color={p.trim} roughness={0.85} />
      </mesh>
    </>
  );

  return (
    <group ref={root} scale={scale}>
      {/* feet */}
      <mesh position={[-0.2, 0.1, 0.09]} scale={[1, 0.72, 1.32]} castShadow={castShadow}>
        <sphereGeometry args={[0.15, 10, 8]} />
        <meshStandardMaterial color="#2a2f45" roughness={0.7} />
      </mesh>
      <mesh position={[0.2, 0.1, 0.09]} scale={[1, 0.72, 1.32]} castShadow={castShadow}>
        <sphereGeometry args={[0.15, 10, 8]} />
        <meshStandardMaterial color="#2a2f45" roughness={0.7} />
      </mesh>

      {/* body */}
      <mesh position={[0, 0.64, 0]} scale={[1, 1.04, 0.92]} castShadow={castShadow}>
        <sphereGeometry args={[0.5, 20, 16]} />
        <meshStandardMaterial color={p.coat} roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.56, 0.3]} scale={[1, 1, 0.46]}>
        <sphereGeometry args={[0.35, 18, 14]} />
        <meshStandardMaterial color={p.belly} roughness={0.75} />
      </mesh>
      {[0.73, 0.55].map((y) => (
        <mesh key={y} position={[0, y, 0.475 - Math.abs(y - 0.62) * 0.2]}>
          <sphereGeometry args={[0.045, 8, 6]} />
          <meshStandardMaterial color="#ffe2a1" roughness={0.4} metalness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 0.21, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow={castShadow}>
        <torusGeometry args={[0.43, 0.085, 8, 22]} />
        <meshStandardMaterial color={p.trim} roughness={0.85} />
      </mesh>

      {/* scarf */}
      <mesh position={[0, 1.05, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.92, 1]}>
        <torusGeometry args={[0.335, 0.1, 9, 20]} />
        <meshStandardMaterial color={p.scarf} roughness={0.8} />
      </mesh>
      <mesh position={[0.23, 0.83, 0.3]} rotation={[0.16, 0, -0.15]}>
        <boxGeometry args={[0.17, 0.42, 0.07]} />
        <meshStandardMaterial color={p.scarf} roughness={0.8} />
      </mesh>

      {/* head */}
      <group position={[0, 1.48, 0]}>
        <mesh castShadow={castShadow}>
          <sphereGeometry args={[0.42, 22, 18]} />
          <meshStandardMaterial color="#ffd9c2" roughness={0.62} />
        </mesh>
        <mesh position={[0, -0.05, 0.41]}>
          <sphereGeometry args={[0.05, 10, 8]} />
          <meshStandardMaterial color="#f3a98c" roughness={0.6} />
        </mesh>
        <group>
          <mesh position={[-0.245, -0.085, 0.335]} scale={[1, 0.62, 0.35]}>
            <sphereGeometry args={[0.07, 10, 8]} />
            <meshStandardMaterial color="#ff9a9e" roughness={0.7} transparent opacity={0.82} />
          </mesh>
          <mesh position={[0.245, -0.085, 0.335]} scale={[1, 0.62, 0.35]}>
            <sphereGeometry args={[0.07, 10, 8]} />
            <meshStandardMaterial color="#ff9a9e" roughness={0.7} transparent opacity={0.82} />
          </mesh>
        </group>
        <group ref={eyes}>
          {[-0.15, 0.15].map((x) => (
            <group key={x} position={[x, 0.035, 0.372]}>
              <mesh scale={[0.85, 1.12, 0.55]}>
                <sphereGeometry args={[0.06, 12, 10]} />
                <meshStandardMaterial color="#242033" roughness={0.3} />
              </mesh>
              <mesh position={[0.022, 0.03, 0.032]}>
                <sphereGeometry args={[0.02, 8, 6]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          ))}
        </group>
        <group ref={koEyes} visible={false}>
          {[-0.15, 0.15].map((x) => (
            <group key={x} position={[x, 0.035, 0.39]}>
              <mesh rotation={[0, 0, Math.PI / 4]}>
                <boxGeometry args={[0.12, 0.034, 0.03]} />
                <meshStandardMaterial color="#242033" />
              </mesh>
              <mesh rotation={[0, 0, -Math.PI / 4]}>
                <boxGeometry args={[0.12, 0.034, 0.03]} />
                <meshStandardMaterial color="#242033" />
              </mesh>
            </group>
          ))}
        </group>
        <mesh position={[0, -0.115, 0.39]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.062, 0.019, 6, 14, Math.PI]} />
          <meshStandardMaterial color="#8a4a3a" roughness={0.6} />
        </mesh>
        <mesh position={[0.012, 0.2, 0.39]} rotation={[0, 0, -0.2]} scale={[1.2, 1, 1]}>
          <sphereGeometry args={[0.108, 14, 12]} />
          <meshStandardMaterial color="#ffffff" roughness={0.95} />
        </mesh>

        {/* hat */}
        <group position={[0, 0.13, -0.02]} rotation={[0.04, 0, -0.09]}>
          {cap}
          {variant === 'host' ? (
            <mesh position={[0.02, 0.52, 0]} castShadow={castShadow}>
              <sphereGeometry args={[0.14, 12, 10]} />
              <meshStandardMaterial color={p.pom} roughness={0.85} />
            </mesh>
          ) : (
            <group position={[0, 0.16, 0]}>
              {[-1, 1].map((side) => (
                <group key={side} position={[side * 0.33, 0.14, 0]} rotation={[0, 0, side * -0.55]}>
                  <mesh position={[0, 0.16, 0]} castShadow={false}>
                    <cylinderGeometry args={[0.038, 0.056, 0.42, 6]} />
                    <meshStandardMaterial color="#a06a45" roughness={0.85} />
                  </mesh>
                  <mesh position={[side * 0.12, 0.2, 0]} rotation={[0, 0, side * -0.95]}>
                    <cylinderGeometry args={[0.03, 0.044, 0.26, 6]} />
                    <meshStandardMaterial color="#a06a45" roughness={0.85} />
                  </mesh>
                  <mesh position={[side * 0.05, 0.4, 0]} rotation={[0, 0, side * -0.25]}>
                    <cylinderGeometry args={[0.026, 0.042, 0.2, 6]} />
                    <meshStandardMaterial color="#a06a45" roughness={0.85} />
                  </mesh>
                </group>
              ))}
            </group>
          )}
        </group>
      </group>

      {/* arms */}
      <group ref={armL} position={[-0.45, 0.92, 0.04]} rotation={[0, 0, -0.58]}>
        <mesh position={[0, -0.15, 0]} scale={[0.95, 1.65, 0.95]} castShadow={castShadow}>
          <sphereGeometry args={[0.15, 12, 10]} />
          <meshStandardMaterial color={p.coat} roughness={0.72} />
        </mesh>
        <mesh position={[0, -0.39, 0.02]} castShadow={castShadow}>
          <sphereGeometry args={[0.135, 12, 10]} />
          <meshStandardMaterial color={p.mitten} roughness={0.8} />
        </mesh>
      </group>
      <group ref={armR} position={[0.45, 0.92, 0.04]} rotation={[0, 0, 0.58]}>
        <mesh position={[0, -0.15, 0]} scale={[0.95, 1.65, 0.95]} castShadow={castShadow}>
          <sphereGeometry args={[0.15, 12, 10]} />
          <meshStandardMaterial color={p.coat} roughness={0.72} />
        </mesh>
        <mesh position={[0, -0.39, 0.02]} castShadow={castShadow}>
          <sphereGeometry args={[0.135, 12, 10]} />
          <meshStandardMaterial color={p.mitten} roughness={0.8} />
        </mesh>
        {holdSnowball && (
          <mesh position={[0, -0.54, 0.08]}>
            <sphereGeometry args={[0.155, 12, 10]} />
            <meshStandardMaterial color="#f4f9ff" roughness={0.9} emissive="#bfe0ff" emissiveIntensity={0.2} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/** Floating name tag (always faces the camera). */
export function NameTag({
  name,
  color = '#ffd36b',
  position = [0, 2.5, 0],
  width = 1.55,
}: {
  name: string;
  color?: string;
  position?: [number, number, number];
  width?: number;
}) {
  const texture = useMemo(() => nameTagTexture(name || '玩家', color), [name, color]);
  return (
    <sprite position={position} scale={[width, width * 0.3, 1]} renderOrder={9}>
      <spriteMaterial map={texture} transparent depthWrite={false} depthTest={false} toneMapped={false} fog={false} />
    </sprite>
  );
}
