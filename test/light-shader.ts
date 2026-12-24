import assert from 'node:assert/strict';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {isLitMaterial} from '../public/space/interior/light.ts';

/** Apply the live material patch to Three's basic shader chunks without a GPU. */
export function litShader(material: THREE.Material) {
  assert.ok(isLitMaterial(material));
  const {vertexShader, fragmentShader} = THREE.ShaderLib.basic;
  const uniforms: Record<string, {value: unknown}> = {};
  const shader = {uniforms, vertexShader, fragmentShader};
  material.onBeforeCompile(shader);
  return shader;
}
