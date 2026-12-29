// 장면들이 함께 쓰는 형식과 도구
import * as THREE from 'three';
import type { Cat } from '../cat';
import type { Particles } from '../fx';
import type { Sound } from '../audio';
import type { Score } from '../score';
import type { Talk } from './talk';
import type { Result, Side } from './rules';

export interface Grade { uMono: { value: number }; uSpice: { value: number }; uPain: { value: number }; uWarp: { value: number }; uFade: { value: number }; uDanger: { value: number }; uNight: { value: number } }
export interface Stage { cam: THREE.PerspectiveCamera; cat: Cat; dust: Particles; renderer: THREE.WebGLRenderer; sound: Sound; score: Score; talk: Talk; grade: Grade; env: THREE.Texture; nightEnv(): THREE.Texture }
/** ax: 좌우(-1 왼쪽), ay: 앞뒤, side: 이번 프레임에 누른 회피 방향 */
export interface StoryInput { ax: number; ay: number; space: boolean; tap: boolean; down: boolean; hold: boolean; voice: boolean; side: Side | null }
export const IDLE: StoryInput = { ax: 0, ay: 0, space: false, tap: false, down: false, hold: false, voice: false, side: null };
export type Phase = 'intro' | 'play' | 'outro';
export interface Marker { at: THREE.Vector3; label: string; hot?: boolean; /** 거리 대신 말을 띄운다 */ say?: boolean }
export interface Gauge { label: string; value: number; hot?: boolean; zone?: [number, number]; wide?: boolean }
export interface Readout {
  goal?: string; cue?: string; hot?: boolean; marks?: Marker[]; gauges?: Gauge[];
  hearts?: { name: string; left: number; max: number; foe: string; foeLeft: number; foeMax: number };
  /** 숨쉬기 원 (0~1)과 지금 눌러야 하는지 */
  breath?: { r: number; press: boolean; ok: boolean };
  arrow?: Side | null; swing?: number;
}
export interface Chapter {
  /** 지금 그릴 장면. 도입이나 결말에서 다른 장소로 바뀔 수 있다 */
  scene: THREE.Scene; result: Result; cause: string;
  /** phase: 지금 단계, pt: 그 단계에서 흐른 시간, shot: 대본이 정한 컷, st: 그 컷이 시작된 뒤 흐른 시간 */
  update(dt: number, t: number, input: StoryInput, phase: Phase, pt: number, shot: string, st: number): Readout;
  /** 조작을 건너뛰고 이긴 상태로 보낸다 */
  win(): void;
  dispose(): void;
}

/** 손으로 든 듯 부드럽게 따라가는 카메라 */
export class Rig {
  private p = new THREE.Vector3(); private l = new THREE.Vector3(); private cut = true; shake = 0;
  constructor(private cam: THREE.PerspectiveCamera) {}
  private key = '';
  /** 장면 이름이 바뀌면 다음 프레임에서 화면을 끊어 넘긴다 */
  shot(key: string) { if (key !== this.key) { this.key = key; this.cut = true; } }
  aim(pos: THREE.Vector3, look: THREE.Vector3, fov: number, dt: number, rate = 5, t = 0) {
    const k = this.cut ? 1 : 1 - Math.exp(-dt * rate); this.cut = false;
    this.p.lerp(pos, k); this.l.lerp(look, k);
    this.shake *= Math.exp(-dt * 2.4);
    const s = this.shake, h = 0.0035 * this.p.distanceTo(this.l);
    this.cam.position.copy(this.p).add(tmp.set((Math.random() - 0.5) * s + Math.sin(t * 0.9) * h, (Math.random() - 0.5) * s + Math.sin(t * 1.27) * h, (Math.random() - 0.5) * s));
    this.cam.lookAt(this.l);
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov += (fov - this.cam.fov) * k; this.cam.updateProjectionMatrix(); }
  }
}
const tmp = new THREE.Vector3();
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export function freeScene(s: THREE.Scene, keep: THREE.Object3D[]) {
  for (const k of keep) k.removeFromParent();
  s.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const q of ([] as THREE.Material[]).concat(m.material)) q.dispose(); if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose(); });
}
