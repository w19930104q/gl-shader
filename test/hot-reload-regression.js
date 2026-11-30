// Regression test for hot-reload with bad fragment source.
// Reproduction flow: P0 → bad-fragment → bind → write → good-fragment → bind → write-again
//
// Expected: after bad-fragment is rejected the previous program / param locations /
// vertex locations remain usable. After successful rebuild the next bind uses the
// same-generation resources.

'use strict'

var createShader = require('../index.js')
var fs = require('fs')
var path = require('path')

// --- helpers -----------------------------------------------------------

function makeVertSrc() {
  return [
    'attribute vec2 position;',
    'attribute vec3 color;',
    'uniform mat3 transform;',
    'varying vec3 vColor;',
    'void main() {',
    '  gl_Position = vec4(transform * vec3(position, 1.0), 1.0);',
    '  vColor = color;',
    '}'
  ].join('\n')
}

function makeFragSrc(r, g, b) {
  return [
    'precision mediump float;',
    'varying vec3 vColor;',
    'uniform vec3 tint;',
    'void main() {',
    '  gl_FragColor = vec4(vColor + tint, 1.0);',
    '}'
  ].join('\n')
}

var BAD_FRAG_SRC = [
  'precision mediump float;',
  'varying vec3 vColor;',
  'uniform vec3 tint;',
  'void main() {',
  '  gl_FragColor = vec4(vColor + tint 1.0);',  // missing comma → compile error
  '}'
].join('\n')

function getPixels(gl, w, h) {
  var buf = new Uint8Array(w * h * 4)
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
  return buf
}

function bufHash(buf) {
  var sum = 0
  for (var i = 0; i < buf.length; i++) sum = ((sum << 5) - sum + buf[i]) | 0
  return sum
}

function describeBuf(buf, w, h) {
  var r = 0, g = 0, b = 0, a = 0, n = w * h
  for (var i = 0; i < n; i++) {
    r += buf[i * 4]
    g += buf[i * 4 + 1]
    b += buf[i * 4 + 2]
    a += buf[i * 4 + 3]
  }
  return {
    avgR: (r / n).toFixed(1),
    avgG: (g / n).toFixed(1),
    avgB: (b / n).toFixed(1),
    avgA: (a / n).toFixed(1),
    hash: bufHash(buf)
  }
}

// --- main test ---------------------------------------------------------

var W = 64, H = 64
var gl = require('gl')(W, H, { preserveDrawingBuffer: true })

console.log('GL vendor :', gl.getParameter(gl.VENDOR))
console.log('GL renderer:', gl.getParameter(gl.RENDERER))
console.log()

// ---- Phase 0: create shader with good sources ------------------------

var GOOD_VERT = makeVertSrc()
var GOOD_FRAG = makeFragSrc()

var shader = createShader(gl, GOOD_VERT, GOOD_FRAG)
console.log('P0  created shader  program:', shader.program ? 'yes' : 'no')

shader.attributes.position.location = 0
shader.attributes.color.location = 1

// Upload geometry – two triangles covering the viewport
var buf = gl.createBuffer()
gl.bindBuffer(gl.ARRAY_BUFFER, buf)
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
  -1,-1,  1,0,0,
   1,-1,  0,1,0,
  -1, 1,  0,0,1,
   1,-1,  0,1,0,
   1, 1,  1,1,0,
  -1, 1,  0,0,1
]), gl.STATIC_DRAW)

function render(tintR, tintG, tintB) {
  shader.bind()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  shader.attributes.position.pointer(gl.FLOAT, false, 20, 0)
  shader.attributes.color.pointer(gl.FLOAT, false, 20, 8)
  shader.uniforms.tint = [tintR, tintG, tintB]
  shader.uniforms.transform = [1,0,0, 0,1,0, 0,0,1]
  gl.drawArrays(gl.TRIANGLES, 0, 6)
}

function readUniforms(shader) {
  var u = shader.uniforms
  return {
    tint: u.tint,
    transform: u.transform
  }
}

// Render frame 1 – good shader
render(0.2, 0.3, 0.4)
var frameP0 = getPixels(gl, W, H)
var descP0 = describeBuf(frameP0, W, H)
var unisP0 = readUniforms(shader)
var progP0 = shader.program

console.log('P0  frame  avg RGBA:', descP0.avgR, descP0.avgG, descP0.avgB, descP0.avgA, ' hash:', descP0.hash)
console.log('P0  uniforms tint:', unisP0.tint, ' transform:', unisP0.transform)
console.log()

// ---- Phase 1: submit BAD fragment → must throw, state preserved ------

var thrown = false
try {
  shader.update(GOOD_VERT, BAD_FRAG_SRC)
} catch (e) {
  thrown = true
  console.log('BAD caught expected error:', e.shortMessage || e.message.split('\n')[0])
}

if (!thrown) {
  console.log('BAD  FAIL: expected exception was not thrown')
  process.exit(1)
}

// Now bind + render + write uniforms — must still work with old state
shader.bind()
render(0.25, 0.35, 0.45)
var frameBAD = getPixels(gl, W, H)
var descBAD = describeBuf(frameBAD, W, H)
var unisBAD = readUniforms(shader)
var progBAD = shader.program

console.log('BAD  frame  avg RGBA:', descBAD.avgR, descBAD.avgG, descBAD.avgB, descBAD.avgA, ' hash:', descBAD.hash)
console.log('BAD  uniforms tint:', unisBAD.tint, ' transform:', unisBAD.transform)

// Program must be the *same* object as before the failed update
console.log('BAD  program same as P0:', progBAD === progP0 ? 'YES' : 'NO (FAIL)')
if (progBAD !== progP0) {
  console.log('FAIL: program changed after bad update')
  process.exit(1)
}
console.log()

// ---- Phase 2: submit GOOD fragment → must succeed --------------------

try {
  shader.update(GOOD_VERT, GOOD_FRAG)
  console.log('GOOD update succeeded')
} catch (e) {
  console.log('GOOD FAIL: update threw:', e.message)
  process.exit(1)
}

render(0.2, 0.3, 0.4)
var frameGOOD = getPixels(gl, W, H)
var descGOOD = describeBuf(frameGOOD, W, H)
var unisGOOD = readUniforms(shader)
var progGOOD = shader.program

console.log('GOOD frame  avg RGBA:', descGOOD.avgR, descGOOD.avgG, descGOOD.avgB, descGOOD.avgA, ' hash:', descGOOD.hash)
console.log('GOOD uniforms tint:', unisGOOD.tint, ' transform:', unisGOOD.transform)
console.log()

// ---- comparison table -------------------------------------------------

console.log('========================================')
console.log('         Comparison Table')
console.log('========================================')
console.log('Phase   | avgR  avgG  avgB  avgA  | hash       | tint           | program')
console.log('--------|-------------------------|------------|----------------|--------')
console.log('P0      | ' + pad(descP0.avgR,4) + ' ' + pad(descP0.avgG,4) + ' ' + pad(descP0.avgB,4) + ' ' + pad(descP0.avgA,4) + ' | ' + pad(descP0.hash,10) + ' | ' + pad(JSON.stringify(unisP0.tint),14) + ' | ' + (progP0 ? 'ok' : 'null'))
console.log('BAD     | ' + pad(descBAD.avgR,4) + ' ' + pad(descBAD.avgG,4) + ' ' + pad(descBAD.avgB,4) + ' ' + pad(descBAD.avgA,4) + ' | ' + pad(descBAD.hash,10) + ' | ' + pad(JSON.stringify(unisBAD.tint),14) + ' | ' + (progBAD ? 'ok' : 'null'))
console.log('GOOD    | ' + pad(descGOOD.avgR,4) + ' ' + pad(descGOOD.avgG,4) + ' ' + pad(descGOOD.avgB,4) + ' ' + pad(descGOOD.avgA,4) + ' | ' + pad(descGOOD.hash,10) + ' | ' + pad(JSON.stringify(unisGOOD.tint),14) + ' | ' + (progGOOD ? 'ok' : 'null'))
console.log('========================================')

function pad(v, len) { var s = String(v); while (s.length < len) s = ' ' + s; return s }

// Frame comparison: P0 and GOOD should be identical (same tint values)
var pixelsMatch = true
for (var i = 0; i < frameP0.length && pixelsMatch; i++) {
  if (frameP0[i] !== frameGOOD[i]) pixelsMatch = false
}
console.log()
console.log('P0 vs GOOD frames identical:', pixelsMatch ? 'YES' : 'NO')

// BAD frame should differ from P0 (different tint was written)
var badDiffers = false
for (var i = 0; i < frameP0.length && !badDiffers; i++) {
  if (frameP0[i] !== frameBAD[i]) badDiffers = true
}
console.log('BAD vs P0   frames differ:  ', badDiffers ? 'YES (tint changed)' : 'NO (FAIL)')

// Summary
console.log()
if (progBAD === progP0 && pixelsMatch) {
  console.log('✓ PASS  – bad fragment rejected, old state preserved')
  console.log('✓ PASS  – good fragment rebuild, rendering restored')
  process.exit(0)
} else {
  console.log('✗ FAIL')
  process.exit(1)
}
