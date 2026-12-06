import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function faceTexture(value: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 256, 256);
  gradient.addColorStop(0, '#fff0a4');
  gradient.addColorStop(.58, '#ffb84e');
  gradient.addColorStop(1, '#eb8d40');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#fff3a7';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(15, 15, 226, 226, 30);
  ctx.stroke();
  ctx.font = '950 ' + (String(value).length > 2 ? 88 : 144) + 'px system-ui';
  ctx.fillStyle = '#351b56';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(value), 128, 132);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function Dice({ faces, result, duration }: { faces: number; result: number; duration: number }) {
  const target = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    if (!target.current) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      setFallback(true);
      return;
    }
    const host = target.current;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(33, 1, .1, 100);
    camera.position.z = 5.35;
    const geometry = new RoundedBoxGeometry(1.45, 1.45, 1.45, 4, .105);
    const faceValues = [0, 1, 2, 3, 4, 5].map(i => i === 4 ? result : 1 + ((result + i) % faces));
    const materials = faceValues.map(value => new THREE.MeshStandardMaterial({ map: faceTexture(value), roughness: .36 }));
    const cube = new THREE.Mesh(geometry, materials);
    scene.add(cube, new THREE.AmbientLight(0xffe6fb, 2));
    const key = new THREE.DirectionalLight(0xfff0c4, 2);
    key.position.set(3, 7, 6);
    scene.add(key);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(230, 230);
    host.append(renderer.domElement);
    const start = performance.now();
    let frame = 0;
    function draw(now: number) {
      const t = duration ? Math.min(1, (now - start) / duration) : 1;
      const spin = (1 - (1 - t) ** 2) * Math.PI * 4;
      cube.rotation.set(spin - .19, spin * 1.5 + .31, Math.sin(Math.PI * t) * .8 - .1);
      cube.position.set(Math.sin(t * Math.PI * 2) * .54 * (1 - t), Math.sin(t * Math.PI) * .36, 0);
      renderer.render(scene, camera);
      if (t < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => {
      cancelAnimationFrame(frame);
      geometry.dispose();
      materials.forEach(m => { m.map?.dispose(); m.dispose(); });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [duration, faces, result]);
  return <div ref={target} className="dice" role="img" aria-label={duration ? 'Der Würfel rollt' : 'Würfelergebnis ' + result}>{fallback && <span className={duration ? 'fallback-rolling' : ''}>{duration ? '⚄' : result}</span>}</div>;
}
