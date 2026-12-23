import * as THREE from "three";
import type { PetSpecies } from "./pet.types";
import { petColors } from "./petAppearance";

type Triple = [number, number, number];

export function createPetModel(species: PetSpecies, stage: number) {
  const root = new THREE.Group();
  const head = new THREE.Group();
  head.position.set(0, 0.35, 0.05);
  root.add(head);
  const palette = petColors[species];
  const owl = species === "owl";
  const dragon = species === "dragon";
  const sphere = new THREE.SphereGeometry(1, 30, 20);
  const geometries: THREE.BufferGeometry[] = [sphere];
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const sides = [-1, 1];

  function shape(
    geometry: THREE.BufferGeometry,
    color: string,
    scale: Triple,
    position: Triple,
    parent = root,
  ) {
    let material = materials.get(color);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
      materials.set(color, material);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(...scale);
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  }
  const ball = (
    color: string,
    scale: Triple,
    position: Triple,
    parent = root,
  ) => shape(sphere, color, scale, position, parent);
  function earGeometry(height: number) {
    const outline = new THREE.Shape();
    outline.moveTo(-0.22, -0.1);
    outline.quadraticCurveTo(-0.24, height * 0.55, -0.02, height);
    outline.quadraticCurveTo(0.04, height + 0.06, 0.09, height - 0.01);
    outline.quadraticCurveTo(0.25, height * 0.53, 0.23, -0.08);
    outline.quadraticCurveTo(0, -0.19, -0.22, -0.1);
    const geometry = new THREE.ExtrudeGeometry(outline, {
      depth: 0.15,
      bevelThickness: 0.08,
      bevelSize: 0.062,
      bevelSegments: 4,
      curveSegments: 12,
    });
    geometries.push(geometry);
    return geometry;
  }

  ball(palette.coat, [0.66, 0.63, 0.51], [0, -0.24, 0]);
  ball(palette.cream, [0.4, 0.4, 0.19], [0, -0.32, 0.36]);
  ball(palette.coat, [0.76, 0.6, 0.52], [0, 0, 0], head);
  const eyes: THREE.Group[] = [];
  const ears: THREE.Group[] = [];
  const arms: THREE.Group[] = [];
  const pointedEar = species === "cat" || species === "fox" || owl;
  const ear = pointedEar ? earGeometry(species === "fox" ? 0.49 : 0.31) : null;

  for (const side of sides) {
    ball(
      owl ? "#eda45d" : palette.accent,
      [0.24, 0.13, 0.29],
      [side * 0.34, -0.79, 0.24],
    );
    const arm = new THREE.Group();
    arm.position.set(side * 0.58, -0.11, 0.04);
    ball(palette.accent, [0.19, 0.33, 0.22], [side * 0.02, -0.16, 0.04], arm);
    if (dragon)
      ball(palette.ear, [0.14, 0.4, 0.25], [side * 0.16, 0.09, -0.26], arm);
    arms.push(arm);
    root.add(arm);

    const tuft = new THREE.Group();
    tuft.position.set(side * (owl ? 0.49 : 0.53), 0.39, -0.025);
    ears.push(tuft);
    head.add(tuft);
    if (ear) {
      shape(ear, palette.coat, [1, 1, 1], [0, 0, 0], tuft);
      shape(ear, palette.ear, [0.52, 0.63, 0.43], [0, 0.045, 0.13], tuft);
    } else if (species === "rabbit") {
      ball(palette.coat, [0.17, 0.51, 0.17], [0, 0.35, 0], tuft);
      ball(palette.ear, [0.105, 0.4, 0.073], [0, 0.39, 0.119], tuft);
    } else if (dragon) {
      ball("#edd085", [0.125, 0.35, 0.135], [0, 0.16, 0], tuft);
      ball(
        palette.accent,
        [0.12, 0.17, 0.105],
        [side * 0.18, -0.12, 0.04],
        tuft,
      );
    } else {
      ball(palette.coat, [0.24, 0.24, 0.17], [0, 0.07, 0], tuft);
      ball(palette.ear, [0.137, 0.14, 0.08], [0, 0.08, 0.13], tuft);
    }
    if (owl || species === "fox") {
      ball(
        palette.cream,
        owl ? [0.33, 0.34, 0.15] : [0.3, 0.22, 0.14],
        [side * 0.29, owl ? 0.025 : -0.17, 0.42],
        head,
      );
    }
    ball("#f38d97", [0.116, 0.051, 0.035], [side * 0.5, -0.17, 0.432], head);
    const eye = new THREE.Group();
    eye.position.set(side * 0.27, 0.07, owl ? 0.55 : 0.48);
    head.add(eye);
    eyes.push(eye);
    ball("#fff8ef", [0.166, 0.203, 0.082], [0, 0, 0], eye);
    ball(palette.eye, [0.136, 0.163, 0.075], [0.009, 0, 0.044], eye);
    ball("#201933", [0.093, 0.128, 0.062], [0.014, 0.001, 0.079], eye);
    ball("#ffffff", [0.046, 0.048, 0.026], [-0.025, 0.053, 0.125], eye);
    ball("#ffffff", [0.02, 0.019, 0.016], [0.059, -0.042, 0.129], eye);
  }

  if (!owl) ball(palette.cream, [0.26, 0.16, 0.13], [0, -0.22, 0.46], head);
  ball(
    owl ? "#f5b762" : "#463047",
    owl ? [0.107, 0.085, 0.12] : [0.083, 0.049, 0.06],
    [0, -0.16, 0.58],
    head,
  );
  const mouth = ball("#59334e", [0.075, 0.027, 0.028], [0, -0.25, 0.588], head);

  const tail = new THREE.Group();
  tail.position.set(0.44, -0.39, -0.32);
  root.add(tail);
  if (species === "fox" || species === "cat" || dragon) {
    const plume = ball(
      palette.accent,
      [0.21, species === "fox" ? 0.49 : 0.36, 0.19],
      [0.29, 0.14, 0.01],
      tail,
    );
    plume.rotation.z = -0.81;
    if (species === "fox")
      ball(palette.cream, [0.156, 0.178, 0.144], [0.55, 0.36, 0.013], tail);
  } else if (species === "rabbit") {
    ball(palette.cream, [0.21, 0.21, 0.21], [0, -0.07, 0], tail);
  }

  if (stage >= 1) {
    ball("#488ec3", [0.64, 0.094, 0.49], [0, -0.14, 0]);
    const scarf = ball("#488ec3", [0.117, 0.28, 0.065], [0.33, -0.33, 0.45]);
    scarf.rotation.z = 0.19;
    ball("#ecc17a", [0.075, 0.075, 0.04], [0.32, -0.17, 0.5]);
  }
  if (stage >= 2) {
    const frame = new THREE.TorusGeometry(0.219, 0.022, 10, 40);
    geometries.push(frame);
    for (const side of sides)
      shape(
        frame,
        "#56437e",
        [1, 1, 1],
        [side * 0.27, 0.072, owl ? 0.656 : 0.608],
        head,
      );
    ball("#56437e", [0.073, 0.022, 0.024], [0, 0.09, 0.631], head);
  }
  if (stage >= 3) {
    const cap = new THREE.BoxGeometry(0.83, 0.09, 0.69);
    geometries.push(cap);
    const top = species === "rabbit" ? 1.32 : 0.7;
    ball("#443568", [0.28, 0.13, 0.25], [0, top - 0.08, -0.03], head);
    const board = shape(cap, "#443568", [1, 1, 1], [0, top, -0.03], head);
    board.rotation.y = Math.PI / 5;
    ball("#ecc17a", [0.039, 0.17, 0.035], [0.41, top - 0.11, 0.22], head);
  }

  return {
    root,
    head,
    eyes,
    ears,
    arms,
    mouth,
    tail,
    dispose() {
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
    },
  };
}
