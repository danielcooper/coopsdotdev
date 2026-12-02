// Shared PS1-style material patch: vertex snapping, affine (non-perspective)
// texture mapping and 15-bit colour with ordered dithering.
import * as THREE from 'three';

export function makeSnap(w = 160, h = 120) {
  return { value: new THREE.Vector2(w, h) };
}

const BAYER = /* glsl */ `
float ps1Bayer(vec2 p) {
  int i = int(mod(p.x, 4.0)) + int(mod(p.y, 4.0)) * 4;
  float m[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0,
                          3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[i] + 0.5) / 16.0;
}`;

export function ps1(material, snap, { levels = 31 } = {}) {
  const L = levels.toFixed(1);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnap = snap;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uSnap;\nvarying vec3 vAffine;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uSnap + 0.5) / uSnap * gl_Position.w;
        #ifdef USE_MAP
          vAffine = vec3(vMapUv * gl_Position.w, gl_Position.w);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAffine;\n${BAYER}`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
          diffuseColor *= texture2D(map, vAffine.xy / vAffine.z);
        #endif`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        gl_FragColor.rgb = floor(gl_FragColor.rgb * ${L} + ps1Bayer(gl_FragCoord.xy)) / ${L};`);
  };
  material.customProgramCacheKey = () => `ps1-${L}`;
  return material;
}
