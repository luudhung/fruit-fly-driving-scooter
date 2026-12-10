#!/usr/bin/env node
// Verify packed tile counts and the constant-per-triangle atlas contract.
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

await MeshoptDecoder.ready;
const directory = path.resolve(process.argv[2] || 'work/liberty-optimized');
const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json')));
const reportPath = path.join(directory, 'validation-report.json');
fs.writeFileSync(reportPath, JSON.stringify({ status: 'running' }) + '\n');
let totalTriangles = 0, totalDraws = 0, totalBytes = 0, totalNavigation = 0;
const tileStatistics = [];
const fail = (message) => {
  fs.writeFileSync(reportPath, JSON.stringify({ status: 'failed', error: message }) + '\n');
  throw new Error(message);
};

for (const tile of manifest.tiles) {
  const filename = path.join(directory, tile.url);
  const bytes = fs.readFileSync(filename);
  if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(8) !== bytes.length) fail(`${tile.id}: invalid GLB length`);
  const jsonLength = bytes.readUInt32LE(12);
  const document = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
  const binary = bytes.subarray(28 + jsonLength);
  const views = new Map();
  function bufferView(index) {
    if (views.has(index)) return views.get(index);
    const view = document.bufferViews[index], extension = view.extensions?.EXT_meshopt_compression;
    let result;
    if (extension) {
      result = new Uint8Array(extension.count * extension.byteStride);
      MeshoptDecoder.decodeGltfBuffer(result, extension.count, extension.byteStride,
        binary.subarray(extension.byteOffset, extension.byteOffset + extension.byteLength), extension.mode, extension.filter);
    } else result = binary.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
    views.set(index, result);
    return result;
  }
  function accessor(index) {
    const item = document.accessors[index], view = document.bufferViews[item.bufferView];
    const raw = bufferView(item.bufferView), data = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[item.componentType];
    const dimensions = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[item.type];
    const stride = view.byteStride || size * dimensions;
    return (vertex, component = 0) => {
      const offset = (item.byteOffset || 0) + vertex * stride + component * size;
      if (item.componentType === 5121) return data.getUint8(offset);
      if (item.componentType === 5123) return data.getUint16(offset, true);
      if (item.componentType === 5125) return data.getUint32(offset, true);
      return data.getFloat32(offset, true);
    };
  }
  let triangles = 0;
  for (const mesh of document.meshes || []) for (const primitive of mesh.primitives) {
    if (!document.materials[primitive.material]?.extras?.libertyAtlas) fail(`${tile.id}: missing atlas material marker`);
    const colorIndex = primitive.attributes.COLOR_0;
    if (colorIndex === undefined) fail(`${tile.id}: missing atlas rectangles`);
    const color = accessor(colorIndex), indices = primitive.indices === undefined ? (i) => i : accessor(primitive.indices);
    const count = primitive.indices === undefined ? document.accessors[primitive.attributes.POSITION].count : document.accessors[primitive.indices].count;
    for (let i = 0; i < count; i += 3) {
      const a = indices(i), b = indices(i + 1), c = indices(i + 2);
      for (let component = 0; component < 3; component++) {
        if (color(a, component) !== color(b, component) || color(a, component) !== color(c, component)) fail(`${tile.id}: triangle ${i / 3} interpolates across atlas cells`);
      }
    }
    triangles += count / 3;
    totalDraws++;
  }
  for (const image of document.images || []) {
    if (!image.uri || !fs.existsSync(path.resolve(path.dirname(filename), image.uri))) fail(`${tile.id}: missing texture ${image.uri}`);
  }
  if (triangles !== tile.triangles) fail(`${tile.id}: triangle count ${triangles} differs from manifest ${tile.triangles}`);
  if (bytes.length !== tile.bytes) fail(`${tile.id}: byte count differs from manifest`);
  if (tile.navigation) {
    const navigation = JSON.parse(fs.readFileSync(path.join(directory, tile.navigation.url)));
    if (navigation.triangles.length !== tile.navigation.triangles) fail(`${tile.id}: navigation count differs`);
    totalNavigation += navigation.triangles.length;
  }
  totalTriangles += triangles;
  totalBytes += bytes.length;
  tileStatistics.push({ id: tile.id, triangles, gpuBytes: tile.gpuBytes, atlasPages: tile.atlasPages,
    textureGpuBytes: (tile.textures || []).reduce((sum, texture) => sum + texture.gpuBytes, 0) });
}
if (totalTriangles !== manifest.stats.detailTriangles) fail('Total detail count differs from manifest');
const overviewBytes = fs.readFileSync(path.join(directory, manifest.overview.url));
const overviewLength = overviewBytes.readUInt32LE(12);
const overview = JSON.parse(overviewBytes.subarray(20, 20 + overviewLength).toString());
let overviewTriangles = 0;
for (const mesh of overview.meshes || []) for (const primitive of mesh.primitives) {
  overviewTriangles += (primitive.indices === undefined ? overview.accessors[primitive.attributes.POSITION].count : overview.accessors[primitive.indices].count) / 3;
}
if (overviewTriangles !== manifest.overview.triangles) fail('Overview triangle count differs from manifest');
if (manifest.overview.triangles > 250000) fail('Overview exceeds 250,000 triangles');
if (!manifest.tiles.some((tile) => tile.id === manifest.spawn.tileId)) fail('Spawn tile is missing');
const distribution = (field) => {
  const values = tileStatistics.map((tile) => tile[field]).sort((a, b) => a - b);
  return { max: values.at(-1), p95: values[Math.max(0, Math.ceil(values.length * .95) - 1)] };
};
const report = { status: 'passed', tiles: manifest.tiles.length, triangles: totalTriangles, overviewTriangles: manifest.overview.triangles,
  draws: totalDraws, tileBytes: totalBytes, navigationTriangles: totalNavigation, mixedAtlasTriangles: 0,
  tileTriangles: distribution('triangles'), tileGpuBytes: distribution('gpuBytes'),
  atlasPages: distribution('atlasPages'), textureGpuBytes: distribution('textureGpuBytes'),
  oversizedTiles: tileStatistics.filter((tile) => tile.triangles > 400000),
  largestTiles: tileStatistics.sort((a, b) => b.triangles - a.triangles).slice(0, 10), spawn: manifest.spawn };
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
