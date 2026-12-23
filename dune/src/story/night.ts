// 밤의 사막 무대. 궁전이 무너진 밤과 마지막 장면이 함께 쓴다.
import * as THREE from 'three';
import { aimSun, createSky, createSun } from '../world';
import { DuneField } from './field';
import type { Stage } from './stage';

export class NightDesert {
  readonly scene = new THREE.Scene(); readonly sky = createSky(); readonly sun = createSun(); readonly hemi = new THREE.HemisphereLight(0x3f6cc0, 0x1b2a48, 0.7); readonly field: DuneField;
  constructor(private s: Stage, height: (x: number, z: number) => number, density = 0.0062) {
    const sc = this.scene; this.field = new DuneField(height);
    sc.fog = new THREE.FogExp2(0x1c3352, density); sc.environment = s.nightEnv(); sc.environmentIntensity = 1.1;
    this.sky.uniforms.uNight.value = 1; this.sun.color.set(0x7fb0ff); this.sun.intensity = 1.45;
    sc.add(this.sky.mesh, this.sun, this.sun.target, this.hemi, this.field.group);
    this.field.fill(0, 0);
  }
  /** 화면 전체의 밤빛. 낮 장면에서 넘어올 때 켠다 */
  enter() { this.s.grade.uNight.value = 1; this.s.renderer.toneMappingExposure = 0.92; this.s.dust.uniforms.uTint.value.setRGB(0.3, 0.42, 0.66); this.s.dust.ground = this.field.height; this.s.dust.clear(); this.scene.add(this.s.dust.points); }
  update(dt: number, t: number, focus: THREE.Vector3) { this.field.step(dt, t); this.sky.uniforms.uTime.value = t; aimSun(this.sun, focus); }
  dispose() { this.field.dispose(); this.s.grade.uNight.value = 0; this.s.dust.uniforms.uTint.value.setRGB(1, 1, 1); }
}
