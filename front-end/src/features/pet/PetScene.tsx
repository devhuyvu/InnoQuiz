import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createPetModel } from "./petModel";
import PetPortrait from "./PetPortrait";
import type { PetSpecies } from "./pet.types";

export default function PetScene({
  stage,
  species = "owl",
  large = false,
  compact = false,
  showControls = true,
  jumpSignal = 0,
}: {
  stage: number;
  species?: PetSpecies;
  large?: boolean;
  compact?: boolean;
  showControls?: boolean;
  jumpSignal?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const celebrate = useRef<() => void>(() => {});
  const fallback = useRef<HTMLDivElement>(null);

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
          ? 6.2
          : 4.8
        : species === "rabbit"
          ? 8.3
          : 6.7,
    );
    camera.lookAt(0, 0.1, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x7675b6, 2.5));
    const light = new THREE.DirectionalLight(0xffffff, 3);
    light.position.set(-3, 5, 4);
    scene.add(light);
    const model = createPetModel(species, stage);
    const { root: owl, pupils, wings, faceY } = model;
    scene.add(owl);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motion.matches;
    const onMotion = () => {
      reduced = motion.matches;
    };
    motion.addEventListener("change", onMotion);
    let visible = true;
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
    container.addEventListener("pointermove", move);
    container.addEventListener("pointerdown", down);
    container.addEventListener("pointerup", up);
    container.addEventListener("pointercancel", up);
    container.addEventListener("click", click);
    let frame = 0;
    const render = (now: number) => {
      frame = requestAnimationFrame(render);
      if (!visible || document.hidden) return;
      const t = now / 1000;
      const jump = Math.max(0, Math.min(1, (now - jumpAt) / 650));
      owl.position.y = reduced
        ? 0
        : Math.sin(t * 2) * 0.035 + Math.sin(jump * Math.PI) * 0.5;
      owl.rotation.y +=
        ((reduced ? 0 : rotation + lookX * 0.2) - owl.rotation.y) * 0.12;
      pupils.forEach((eye) => {
        eye.position.y = faceY - (reduced ? 0 : lookY * 0.06);
        eye.scale.y = reduced
          ? 1
          : Math.max(0.08, Math.min(1, Math.abs(Math.sin(t * 0.8)) * 12));
      });
      wings.forEach((wing, index) => {
        wing.rotation.z =
          (index ? 1 : -1) *
          (0.2 +
            (reduced
              ? 0
              : Math.sin(t * 2) * 0.07 + Math.sin(jump * Math.PI) * 0.5));
      });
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
            ? "relative h-64 w-64 shrink-0 sm:h-80 sm:w-80"
            : "relative h-40 w-40 shrink-0 sm:h-48 sm:w-48"
      }
    >
      <div ref={fallback} className="absolute inset-0 p-5" aria-hidden="true">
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
