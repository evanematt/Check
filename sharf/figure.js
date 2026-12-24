// Фігура, на якій висить шарф. Зіткнення з тканиною рахує поле відстаней у model.js, підігнане під цю модель.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { verts, faces } from './slender.js';

const LOOK = { suit: ['#303036', .85], skin: ['#e2dfd8', .6], shirt: ['#ebe9e3', .8], tie: ['#17171a', .5], shoe: ['#1a1a1c', .35], tent: ['#1f1f23', .55] };
export function makeFigure() {
  const group = new THREE.Group(), at = new THREE.Float32BufferAttribute(verts, 3), part = {};
  for (const k in LOOK) { // suit перший: ним перевіряємо, чи не затуляє тулуб тканину
    let g = new THREE.BufferGeometry(); g.setAttribute('position', at); g.setIndex(faces[k]); g = toCreasedNormals(g, k === 'suit' ? .75 : 1.1);
    const m = part[k] = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: LOOK[k][0], roughness: LOOK[k][1], side: THREE.DoubleSide, polygonOffset: k !== 'tent' && k !== 'skin', polygonOffsetFactor: 0, polygonOffsetUnits: 2500 })); m.castShadow = m.receiveShadow = true; group.add(m);
  }
  return { group, tentacles: part.tent, floor: -.887 };
}
