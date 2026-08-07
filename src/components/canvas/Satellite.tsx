"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface SatelliteProps {
  act: number;
}

export default function Satellite({ act }: SatelliteProps) {
  const groupRef = useRef<THREE.Group>(null!);

  // Position & Rotation matrix across all 5 Acts
  const actTransforms = [
    { pos: [2.2, 1.2, 2.0], rot: [0.2, -0.6, 0.1] },   // Act 1: Auth
    { pos: [-2.2, 1.0, 1.8], rot: [-0.3, 0.8, -0.2] }, // Act 2: Command Center
    { pos: [2.5, -0.8, 1.5], rot: [0.5, 2.14, 0.0] },  // Act 3: Studio
    { pos: [-2.0, -1.2, 1.5], rot: [-0.5, -1.2, 0.3] },// Act 4: Payout Vault
    { pos: [0.0, 1.8, 1.2], rot: [0.1, 0.5, 0.0] }     // Act 5: Analytics Hub
  ];

  useFrame((state, delta) => {
    if (!groupRef.current) return;

    const target = actTransforms[act - 1] || actTransforms[0];

    // Smooth Lerp motion between Acts
    groupRef.current.position.x = THREE.MathUtils.lerp(groupRef.current.position.x, target.pos[0], delta * 2.5);
    groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, target.pos[1], delta * 2.5);
    groupRef.current.position.z = THREE.MathUtils.lerp(groupRef.current.position.z, target.pos[2], delta * 2.5);

    groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, target.rot[0], delta * 2.5);
    groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, target.rot[1], delta * 2.5);
    groupRef.current.rotation.z = THREE.MathUtils.lerp(groupRef.current.rotation.z, target.rot[2], delta * 2.5);

    // Continuous float oscillation
    const t = state.clock.getElapsedTime();
    groupRef.current.position.y += Math.sin(t * 1.5) * 0.003;
  });

  return (
    <group ref={groupRef} scale={[0.45, 0.45, 0.45]}>
      {/* Central Satellite Chassis */}
      <mesh>
        <boxGeometry args={[1.2, 1.4, 1.2]} />
        <meshStandardMaterial color="#1E293B" metalness={0.9} roughness={0.1} />
      </mesh>

      {/* Communications Dish */}
      <group position={[0, 0, 0.7]} rotation={[0.4, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.7, 0.1, 0.2, 32]} />
          <meshStandardMaterial color="#00F2FE" metalness={0.9} roughness={0.1} />
        </mesh>
      </group>

      {/* Solar Wings */}
      <mesh position={[-2.2, 0, 0]}>
        <boxGeometry args={[2.8, 0.9, 0.05]} />
        <meshStandardMaterial color="#0284C7" metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[2.2, 0, 0]}>
        <boxGeometry args={[2.8, 0.9, 0.05]} />
        <meshStandardMaterial color="#0284C7" metalness={0.8} roughness={0.2} />
      </mesh>

      <pointLight position={[0, -0.8, 0]} color="#00F2FE" intensity={4} distance={3} />
    </group>
  );
}