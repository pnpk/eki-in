import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import leadData from '../assets/train_lead.glb?inline'
import middleData from '../assets/train_middle.glb?inline'

// The models are bundled into the script as data URLs and parsed in memory,
// so the game needs no separate model files or network fetches.
export function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

function parse(dataUrl: string): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(dataUrlToArrayBuffer(dataUrl), '', resolve, reject)
  })
}

export const trainModels: Promise<{ lead: GLTF; middle: GLTF }> = Promise.all([
  parse(leadData),
  parse(middleData),
]).then(([lead, middle]) => ({ lead, middle }))
