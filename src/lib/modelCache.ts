import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

/**
 * What a model costs once its page is left. This file is the same in every dex.
 *
 * drei keeps every glTF it loads, and each character page has a canvas (so a
 * WebGL context) of its own. Without the two functions below, a visit that
 * steps through the characters kept all their models and all their contexts.
 */

/** Models kept in memory, the current one included: going back to one of them shows it at once. */
const KEPT_MODELS = 5;

/** Paths of the kept models, the current one last. */
const kept: string[] = [];

/**
 * Marks a model as the current one. Past KEPT_MODELS, the oldest leaves drei's
 * cache, and its path is returned: it would have to load again.
 */
export function keepModel(path: string): string | undefined {
  const index = kept.indexOf(path);
  if (index !== -1) kept.splice(index, 1);
  kept.push(path);
  const evicted = kept.length > KEPT_MODELS ? kept.shift() : undefined;
  if (evicted) useGLTF.clear(evicted);
  return evicted;
}

/**
 * Frees what a model holds on the graphics card. Its "dispose" listeners go
 * with it: they tied the kept model to the renderer of every canvas it had
 * been drawn on. three.js uploads the model again if it comes back.
 */
export function releaseFromGpu(model: THREE.Object3D) {
  model.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    mesh.skeleton?.dispose();
    for (const material of [mesh.material].flat()) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    }
  });
}
