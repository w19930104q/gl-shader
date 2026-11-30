'use strict'

// ---------------------------------------------------------------------------
// bone-flow byte-position demo
//
// Simulates an interleaved WebGL buffer and computes exactly which bytes
// each column of a matrix attribute reads, for every vertex instance.
//
// bone-flow = mat4@4 ; stride0 ; offset128 ; mat3@8 ; mat2@11 ; explicit-stride96
// ---------------------------------------------------------------------------

var sizeofFloat = 4

function bytePositionsForMatrix(dim, numVertices, stride, offset) {
  var rows = []
  for (var v = 0; v < numVertices; v++) {
    for (var c = 0; c < dim; c++) {
      var base = v * stride + offset + c * dim
      var startByte = base * sizeofFloat
      var endByte   = startByte + dim * sizeofFloat - 1
      var indices   = []
      for (var k = 0; k < dim; k++) {
        indices.push(base + k)
      }
      rows.push({
        col: c,
        vertex: v,
        byteStart: startByte,
        byteEnd: endByte,
        floatIndices: indices
      })
    }
  }
  return rows
}

function printTable(title, rows, isMatrix) {
  console.log('================================================================');
  console.log('  ' + title);
  console.log('================================================================');
  if (isMatrix) {
    console.log('  Col  Vertex   ByteRange            FloatIndices');
    console.log('  ---  ------   ---------            ------------');
    rows.forEach(function(r) {
      var range = '[' + r.byteStart + '..' + r.byteEnd + ']';
      console.log('  ' + pad(r.col, 3) + '  ' + pad(r.vertex, 4) + '   ' + pad(range, 16) + '  ' + JSON.stringify(r.floatIndices));
    });
  } else {
    console.log('  Vertex   ByteRange            FloatIndices');
    console.log('  ------   ---------            ------------');
    rows.forEach(function(r) {
      var range = '[' + r.byteStart + '..' + r.byteEnd + ']';
      console.log('  ' + pad(r.vertex, 4) + '   ' + pad(range, 16) + '  ' + JSON.stringify(r.floatIndices));
    });
  }
  console.log('');
}

function pad(s, n) {
  s = String(s);
  while (s.length < n) s = ' ' + s;
  return s;
}

function readbackMatrix(buf, dim, numVertices, stride, offset) {
  console.log('--- mat' + dim + ' readback (stride=' + stride + ', offset=' + offset + ') ---');
  for (var v = 0; v < numVertices; v++) {
    console.log('  Vertex ' + v + ':');
    for (var c = 0; c < dim; c++) {
      var base = v * stride + offset + c * dim;
      var vals = [];
      for (var k = 0; k < dim; k++) {
        vals.push(buf[base + k]);
      }
      console.log('    col[' + c + ']  floats[' + base + '..' + (base + dim - 1) + '] = [' + vals.join(', ') + ']');
    }
  }
  console.log('');
}

// ===========================================================================
// Build interleaved buffer
// ===========================================================================

var MAT4_OFFSET = 32;   // 128 bytes = 32 floats
var MAT3_OFFSET = 48;   // 32 + 16 = 48 floats
var MAT2_OFFSET = 57;   // 48 + 9 = 57 floats
var TOTAL_STRIDE = 96;   // explicit-stride96
var NUM_VERTICES = 3;

var totalFloats = (NUM_VERTICES - 1) * TOTAL_STRIDE + MAT2_OFFSET + 4;
var buf = new Float32Array(totalFloats);

// Fill with: 1000*vertex + 100*matType + 10*col + row
for (var v = 0; v < NUM_VERTICES; v++) {
  // mat4
  for (var c = 0; c < 4; c++) {
    var base = v * TOTAL_STRIDE + MAT4_OFFSET + c * 4;
    for (var r = 0; r < 4; r++) {
      buf[base + r] = 1000 * v + 400 + 10 * c + r;
    }
  }
  // mat3
  for (var c = 0; c < 3; c++) {
    var base = v * TOTAL_STRIDE + MAT3_OFFSET + c * 3;
    for (var r = 0; r < 3; r++) {
      buf[base + r] = 1000 * v + 300 + 10 * c + r;
    }
  }
  // mat2
  for (var c = 0; c < 2; c++) {
    var base = v * TOTAL_STRIDE + MAT2_OFFSET + c * 2;
    for (var r = 0; r < 2; r++) {
      buf[base + r] = 1000 * v + 200 + 10 * c + r;
    }
  }
}

console.log('');
console.log('################################################################');
console.log('#  BUFFER INFO');
console.log('################################################################');
console.log('  Total floats : ' + buf.length);
console.log('  Total bytes  : ' + (buf.length * sizeofFloat));
console.log('  Vertex stride: ' + TOTAL_STRIDE + ' floats (' + (TOTAL_STRIDE * sizeofFloat) + ' bytes)');
console.log('  Num vertices : ' + NUM_VERTICES);
console.log('');

// ===========================================================================
// Setup 1: mat4 — explicit stride=0, offset=128
// ===========================================================================
var mat4_stride0 = 0;
var mat4_offset  = MAT4_OFFSET;

var t1 = bytePositionsForMatrix(4, NUM_VERTICES, mat4_stride0, mat4_offset);
printTable('Setup 1: mat4  stride=0  offset=' + mat4_offset + ' (' + (mat4_offset * sizeofFloat) + ' bytes)', t1, true);

// ===========================================================================
// Setup 2: mat4 — default stride (undefined -> 16 for mat4), offset=128
// ===========================================================================
var mat4_defaultStride = 16;
var mat4_offset2 = MAT4_OFFSET;

var t2 = bytePositionsForMatrix(4, NUM_VERTICES, mat4_defaultStride, mat4_offset2);
printTable('Setup 2: mat4  stride=16 (default)  offset=' + mat4_offset2 + ' (' + (mat4_offset2 * sizeofFloat) + ' bytes)', t2, true);

// ===========================================================================
// Setup 3: mat3  default stride (undefined -> 9 for mat3)
// ===========================================================================
var mat3_defaultStride = 9;
var mat3_offset = MAT3_OFFSET;

var t3 = bytePositionsForMatrix(3, NUM_VERTICES, mat3_defaultStride, mat3_offset);
printTable('Setup 3: mat3  stride=9 (default)  offset=' + mat3_offset + ' (' + (mat3_offset * sizeofFloat) + ' bytes)', t3, true);

// ===========================================================================
// Setup 4: mat2  default stride (undefined -> 4 for mat2)
// ===========================================================================
var mat2_defaultStride = 4;
var mat2_offset = MAT2_OFFSET;

var t4 = bytePositionsForMatrix(2, NUM_VERTICES, mat2_defaultStride, mat2_offset);
printTable('Setup 4: mat2  stride=4 (default)  offset=' + mat2_offset + ' (' + (mat2_offset * sizeofFloat) + ' bytes)', t4, true);

// ===========================================================================
// Interleaved: all three matrices with explicit-stride=96
// ===========================================================================
console.log('################################################################');
console.log('#  EXPLICIT-STRIDE=96  (interleaved)');
console.log('################################################################');
console.log('');

var t1i = bytePositionsForMatrix(4, NUM_VERTICES, TOTAL_STRIDE, MAT4_OFFSET);
printTable('mat4  stride=96  offset=' + MAT4_OFFSET, t1i, true);

var t2i = bytePositionsForMatrix(3, NUM_VERTICES, TOTAL_STRIDE, MAT3_OFFSET);
printTable('mat3  stride=96  offset=' + MAT3_OFFSET, t2i, true);

var t3i = bytePositionsForMatrix(2, NUM_VERTICES, TOTAL_STRIDE, MAT2_OFFSET);
printTable('mat2  stride=96  offset=' + MAT2_OFFSET, t3i, true);

// ===========================================================================
// READBACK
// ===========================================================================
console.log('################################################################');
console.log('#  READBACK VERIFICATION  (original buffer)');
console.log('################################################################');
console.log('');

readbackMatrix(buf, 4, NUM_VERTICES, TOTAL_STRIDE, MAT4_OFFSET);
readbackMatrix(buf, 3, NUM_VERTICES, TOTAL_STRIDE, MAT3_OFFSET);
readbackMatrix(buf, 2, NUM_VERTICES, TOTAL_STRIDE, MAT2_OFFSET);

console.log('Done.');
