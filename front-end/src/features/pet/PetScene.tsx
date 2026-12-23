import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createPetModel } from "./petModel";
import PetPortrait from "./PetPortrait";
import type { PetSpecies } from "./pet.types";

export type PetMood = "idle" | "thinking" | "talking";

export default function PetScene({
  stage,
  species = "owl",
  large = false,
  compact = false,
  showControls = true,
  jumpSignal = 0,
  mood = "idle",
  gaze,
}: {
  stage: number;
  species?: PetSpecies;
  large?: boolean;
  compact?: boolean;
  showControls?: boolean;
  jumpSignal?: number;
  mood?: PetMood;
  gaze?: { x: number; y: number };
}) {
  const host = useRef<HTMLDivElement>(null);
  const celebrate = useRef<() => void>(() => {});
  const fallback = useRef<HTMLDivElement>(null);
  const expression = useRef({ mood, gaze });

  useEffect(() => {
    expression.current = { mood, gaze };
  }, [mood, gaze]);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.96;
    container.appendChild(renderer.domElement);
    if (fallback.current) fallback.current.hidden = true;
    const fallbackElement = fallback.current;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 30);
    camera.position.set(
      0,
      0.5,
      compact
        ? species === "rabbit"
          ? stage >= 3
            ? 5.9
            : 5.25
          : 4.35
        : species === "rabbit"
          ? stage >= 3
            ? 6.25
            : 5.55
          : 4.65,
    );
    camera.lookAt(0, 0.1, 0);
    scene.add(new THREE.HemisphereLight(0xfff3e2, 0x645684, 1.62));
    const keyLight = new THREE.DirectionalLight(0xffe6cd, 2.45);
    keyLight.position.set(-3, 4, 5);
    const rimLight = new THREE.DirectionalLight(0x9cbcff, 3.4);
    rimLight.position.set(3, 4, -4);
    scene.add(keyLight, rimLight);
    const model = createPetModel(species, stage);
    const { root, head, eyes, ears, arms, mouth, tail } = model;
    scene.add(root);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motion.matches;
    const onMotion = () => {
      reduced = motion.matches;
    };
    motion.addEventListener("change", onMotion);
    let visible = true;
    let lost = false;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(container);
    const size = new ResizeObserver(() => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    });
    size.observe(container);
    let lookX = 0,
      lookY = 0,
      rotation = 0,
      pointer: number | null = null,
      lastX = 0,
      distance = 0;
    let jumpAt = -10000;
    celebrate.current = () => {
      if (!reduced) jumpAt = performance.now();
    };
    const move = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      lookX = THREE.MathUtils.clamp(
        (e.clientX - rect.left) / rect.width - 0.5,
        -0.5,
        0.5,
      );
      lookY = THREE.MathUtils.clamp(
        (e.clientY - rect.top) / rect.height - 0.5,
        -0.5,
        0.5,
      );
      if (pointer === e.pointerId) {
        const delta = e.clientX - lastX;
        distance += Math.abs(delta);
        rotation = THREE.MathUtils.clamp(rotation + delta * 0.012, -0.8, 0.8);
        lastX = e.clientX;
      }
    };
    const down = (e: PointerEvent) => {
      pointer = e.pointerId;
      lastX = e.clientX;
      distance = 0;
      container.setPointerCapture(e.pointerId);
    };
    const up = () => {
      pointer = null;
    };
    const click = () => {
      if (distance < 6) celebrate.current();
    };
    const leave = () => {
      lookX = 0;
      lookY = 0;
    };
    const contextLost = () => {
      lost = true;
      if (fallbackElement) fallbackElement.hidden = false;
    };
    container.addEventListener("pointermove", move);
    container.addEventListener("pointerdown", down);
    container.addEventListener("pointerup", up);
    container.addEventListener("pointercancel", up);
    container.addEventListener("click", click);
    container.addEventListener("pointerleave", leave);
    renderer.domElement.addEventListener("webglcontextlost", contextLost);
    let frame = 0;
    const render = (now: number) => {
      frame = requestAnimationFrame(render);
      if (lost || !visible || document.hidden) return;
      const t = now / 1000;
      const jump = Math.max(0, Math.min(1, (now - jumpAt) / 650));
      const { mood, gaze } = expression.current;
      const lift = reduced ? 0 : Math.sin(jump * Math.PI);
      const breath = reduced ? 0 : Math.sin(t * 2.2);
      const x = reduced ? 0 : (gaze?.x ?? lookX);
      const y = reduced ? 0 : (gaze?.y ?? lookY);
      const blink = reduced
        ? 1
        : Math.max(0.08, Math.min(1, Math.abs((t % 4.3) - 3.7) * 13));
      root.position.y = breath * 0.029 + lift * 0.39;
      root.rotation.y +=
        ((reduced ? 0 : rotation + x * 0.2) - root.rotation.y) * 0.13;
      head.rotation.x += (y * 0.28 + lift * 0.06 - head.rotation.x) * 0.16;
      const tilt = !reduced && mood === "thinking" ? 0.17 : x * -0.09;
      head.rotation.z += (tilt - head.rotation.z) * 0.14;
      mouth.scale.y =
        !reduced && mood === "talking"
          ? 0.039 + Math.abs(Math.sin(t * 16)) * 0.042
          : 0.027;
      eyes.forEach((eye, i) => {
        eye.position.x = (i ? 0.27 : -0.27) + x * 0.046;
        eye.position.y = 0.07 - y * 0.04;
        eye.scale.y = blink;
      });
      ears.forEach((ear, i) => {
        ear.rotation.z = (i ? -1 : 1) * (0.19 + lift * 0.16 + breath * 0.034);
      });
      arms.forEach((arm, i) => {
        arm.rotation.z = (i ? 1 : -1) * (0.27 + lift * 0.82 + breath * 0.06);
      });
      tail.rotation.z = breath * 0.16 - lift * 0.27;
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      size.disconnect();
      motion.removeEventListener("change", onMotion);
      container.removeEventListener("pointermove", move);
      container.removeEventListener("pointerdown", down);
      container.removeEventListener("pointerup", up);
      container.removeEventListener("pointercancel", up);
      container.removeEventListener("click", click);
      container.removeEventListener("pointerleave", leave);
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      model.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      if (fallbackElement) fallbackElement.hidden = false;
      celebrate.current = () => {};
    };
  }, [stage, species, compact]);
  useEffect(() => {
    if (jumpSignal > 0) celebrate.current();
  }, [jumpSignal]);

  return (
    <div
      className={
        compact
          ? "relative h-36 w-36 shrink-0"
          : large
            ? "relative h-56 w-56 shrink-0 sm:h-80 sm:w-80"
            : "relative h-40 w-40 shrink-0 sm:h-48 sm:w-48"
      }
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[18%] bottom-[11%] h-[14%] rounded-[100%] bg-[radial-gradient(ellipse,rgba(31,20,63,0.38),transparent_70%)]"
      />
      <div ref={fallback} className="absolute inset-0 p-3" aria-hidden="true">
        <PetPortrait species={species} className="h-full w-full" />
      </div>
      <div
        ref={host}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        style={{ touchAction: "pan-y" }}
        aria-hidden="true"
      />
      {showControls && (
        <button
          type="button"
          onClick={() => celebrate.current()}
          className="absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 min-h-11 px-4 py-2 text-xs font-medium text-indigo-700 shadow-sm focus-visible:outline-2 focus-visible:outline-indigo-600 dark:bg-slate-800 dark:text-indigo-200"
        >
          Chạm để chơi
        </button>
      )}
    </div>
  );
}
