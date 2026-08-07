"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useRef, useEffect } from "react";
import * as THREE from "three";

interface EarthCanvasProps {
  act: number;
  userCoords: { lat: number; lng: number } | null;
}

// Convert Latitude/Longitude to 3D Sphere Coordinates
function latLngToVector3(lat: number, lng: number, radius: number) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

function EarthAndAtmosphere({ act, userCoords }: EarthCanvasProps) {
  const earthRef = useRef<THREE.Mesh>(null!);
  const cloudsRef = useRef<THREE.Mesh>(null!);
  const satelliteRef = useRef<THREE.Group>(null!);
  const targetPinRef = useRef<THREE.Mesh>(null!);
  const { camera } = useThree();

  // Initial Orbit Camera Position
  const defaultCamPos = new THREE.Vector3(0, 0, 8);
  const targetCamPos = useRef(defaultCamPos.clone());

  useEffect(() => {
    if (act === 2 && userCoords) {
      // Calculate 3D position of user's city on the globe
      const pinPos = latLngToVector3(userCoords.lat, userCoords.lng, 2.5);
      if (targetPinRef.current) {
        targetPinRef.current.position.copy(pinPos);
      }
      
      // Position camera right above the user location for landing
      const camTarget = pinPos.clone().multiplyScalar(1.8);
      targetCamPos.current = camTarget;
    } else {
      targetCamPos.current = defaultCamPos;
    }
  }, [act, userCoords]);

  useFrame((state, delta) => {
    // Slow Earth Rotation when in orbit
    if (act === 1 && earthRef.current) {
      earthRef.current.rotation.y += delta * 0.05;
      if (cloudsRef.current) cloudsRef.current.rotation.y += delta * 0.07;
    }

    // Satellite rotation around Earth
    if (satelliteRef.current) {
      const t = state.clock.getElapsedTime() * 0.3;
      satelliteRef.current.position.x = Math.sin(t) * 4.2;
      satelliteRef.current.position.z = Math.cos(t) * 4.2;
      satelliteRef.current.position.y = Math.sin(t * 0.5) * 1.5;
      satelliteRef.current.lookAt(0, 0, 0);
    }

    // High-speed camera dive to user location
    camera.position.lerp(targetCamPos.current, delta * 2.5);
    camera.lookAt(0, 0, 0);
  });

  return (
    <group>
      {/* Dynamic Main Photorealistic Earth Sphere */}
      <mesh ref={earthRef}>
        <sphereGeometry args={[2.5, 64, 64]} />
        <meshStandardMaterial
          color="#1b2a4a"
          roughness={0.6}
          metalness={0.1}
          wireframe={false}
        />
      </mesh>

      {/* Cloud Layer */}
      <mesh ref={cloudsRef}>
        <sphereGeometry args={[2.53, 64, 64]} />
        <meshStandardMaterial
          color="#ffffff"
          transparent
          opacity={0.15}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* High-Orbit Satellite Body */}
      <group ref={satelliteRef}>
        {/* Large Metallic Main Body */}
        <mesh>
          <boxGeometry args={[0.8, 0.9, 0.8]} />
          <meshStandardMaterial color="#334155" metalness={0.9} roughness={0.1} />
        </mesh>
        {/* Giant Solar Panels */}
        <mesh position={[-1.8, 0, 0]}>
          <boxGeometry args={[2.6, 0.7, 0.04]} />
          <meshStandardMaterial color="#0284C7" metalness={0.7} roughness={0.2} />
        </mesh>
        <mesh position={[1.8, 0, 0]}>
          <boxGeometry args={[2.6, 0.7, 0.04]} />
          <meshStandardMaterial color="#0284C7" metalness={0.7} roughness={0.2} />
        </mesh>
        {/* Glowing Engine Thruster */}
        <pointLight color="#00F2FE" intensity={4} distance={3} />
      </group>

      {/* Landing Target Pin for User Location */}
      {act === 2 && (
        <mesh ref={targetPinRef}>
          <sphereGeometry args={[0.08, 16, 16]} />
          <meshBasicMaterial color="#00F2FE" />
          <pointLight color="#00F2FE" intensity={5} distance={1.5} />
        </mesh>
      )}
    </group>
  );
}

export default function EarthFlightCanvas({ act, userCoords }: EarthCanvasProps) {
  return (
    <div className="fixed inset-0 -z-10 bg-[#05070B]">
      <Canvas camera={{ position: [0, 0, 8], fov: 50 }}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[12, 10, 8]} intensity={2.0} color="#ffffff" />
        <pointLight position={[-10, -10, -10]} intensity={1.5} color="#00F2FE" />
        <EarthAndAtmosphere act={act} userCoords={userCoords} />
      </Canvas>
    </div>
  );
}