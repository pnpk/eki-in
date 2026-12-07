import { SRGBColorSpace, TextureLoader, type BufferGeometry, type Mesh, type Texture } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import peopleData from '../assets/people.glb?inline'
import atlasUrl from '../assets/people_atlas.jpg?inline'
import { dataUrlToArrayBuffer } from './trainModels'

/**
 * 乗客 14 人ぶんの形（足もとが原点、+Z を向く、1 単位 = 1 m）と、その色の入った 1 枚の画像。
 * 元は 00amza さんの "Citizen NPC Pack 1"（CC BY 4.0）。tools/build_people.py で作り直している。
 * 画像は glb に入れず data URL の <img> で読む（ページの CSP は img の data: を許している）。
 */
export type PeopleModels = { geometries: BufferGeometry[]; atlas: Texture }

function loadAtlas(): Promise<Texture> {
  return new TextureLoader().loadAsync(atlasUrl).then((t) => {
    t.flipY = false
    t.colorSpace = SRGBColorSpace
    return t
  })
}

function loadGeometries(): Promise<BufferGeometry[]> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(
      dataUrlToArrayBuffer(peopleData),
      '',
      (gltf) => {
        const meshes: Mesh[] = []
        gltf.scene.traverse((o) => {
          if ((o as Mesh).isMesh && o.name.startsWith('Citizen_')) meshes.push(o as Mesh)
        })
        meshes.sort((a, b) => a.name.localeCompare(b.name))
        resolve(meshes.map((m) => m.geometry))
      },
      reject,
    )
  })
}

export const peopleModels: Promise<PeopleModels> = Promise.all([loadGeometries(), loadAtlas()]).then(([geometries, atlas]) => ({
  geometries,
  atlas,
}))
