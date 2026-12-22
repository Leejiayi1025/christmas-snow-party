import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

const DEG = Math.PI / 180;

/**
 * Straight-on front camera that fits exactly `2 * halfH` world units vertically.
 * Because the camera only looks along -Z, screen-space x/y on the z=0 plane are linear,
 * so DOM overlays can be aligned with simple fractions:
 *   xFraction = 0.5 + worldX / (4 * halfH * aspect)
 *   yFraction = 0.5 - worldY / (2 * halfH)
 */
export function FrontCamera({ halfH = 3.6, fov = 30, center = [0, 0] as [number, number] }: { halfH?: number; fov?: number; center?: [number, number] }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useEffect(() => {
    const dist = halfH / Math.tan((fov / 2) * DEG);
    camera.fov = fov;
    camera.near = 0.1;
    camera.far = 120;
    camera.position.set(center[0], center[1], dist);
    camera.lookAt(center[0], center[1], 0);
    camera.updateProjectionMatrix();
  }, [camera, halfH, fov, center[0], center[1]]);
  return null;
}

/** Tilted stage camera used by the podium scenes (quiz / knowme / draw / board games). */
export function StageCamera({ halfH = 3.0, fov = 34, tilt = 4, back = 1.2 }: { halfH?: number; fov?: number; tilt?: number; back?: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  useEffect(() => {
    const aspect = size.width / size.height;
    const tan = Math.tan((fov / 2) * DEG);
    const dist = Math.max(halfH / tan, (halfH * 0.95) / (tan * aspect));
    const t = tilt * DEG;
    camera.fov = fov;
    camera.near = 0.2;
    camera.far = 180;
    camera.position.set(0, 1.1 + Math.sin(t) * dist, back + Math.cos(t) * dist);
    camera.lookAt(0, 1.1, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, halfH, fov, tilt, back]);
  return null;
}

/** Rounded snowy podium that most mini-game stages stand on. */
export function SnowPodium({
  radius = 3.25,
  rimRadius = 3.15,
  color = '#dbe9fb',
  rimColor = '#f2f8ff',
  base = '#3d68a8',
  y = -0.32,
}: {
  radius?: number;
  rimRadius?: number;
  color?: string;
  rimColor?: string;
  base?: string;
  y?: number;
}) {
  return (
    <>
      <mesh position={[0, y, 0]} receiveShadow>
        <cylinderGeometry args={[radius, radius * 0.9, 0.64, 36]} />
        <meshStandardMaterial color={color} roughness={0.9} />
      </mesh>
      <mesh position={[0, y + 0.3, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <torusGeometry args={[rimRadius, 0.2, 9, 44]} />
        <meshStandardMaterial color={rimColor} roughness={0.92} />
      </mesh>
      <mesh position={[0, y - 0.43, 0]}>
        <cylinderGeometry args={[radius * 0.68, radius * 0.4, 0.5, 20]} />
        <meshStandardMaterial color={base} roughness={0.7} flatShading />
      </mesh>
    </>
  );
}
