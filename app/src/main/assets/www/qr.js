/**
 * Pure-JS ISO/IEC 18004 QR Code Generator (Byte Mode, ECC Level L, Versions 1–40)
 * 100% Offline - Không phụ thuộc thư viện ngoài
 */
(function (global) {
  'use strict';

  // Alignment pattern center positions per version (V1..V40)
  const ALIGN_POS = [
    [],
    [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62],
    [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90],
    [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170]
  ];

  // ECC Level L (ecPerBlock, blocks1, data1, blocks2, data2) for Versions 1..40
  const ECC_L_TABLE = [
    [7,  1, 19,  0, 0],   // V1
    [10, 1, 34,  0, 0],   // V2
    [15, 1, 55,  0, 0],   // V3
    [20, 1, 80,  0, 0],   // V4
    [26, 1, 108, 0, 0],   // V5
    [18, 2, 68,  0, 0],   // V6
    [20, 2, 78,  0, 0],   // V7
    [24, 2, 97,  0, 0],   // V8
    [30, 2, 116, 0, 0],   // V9
    [18, 2, 68,  2, 69],  // V10
    [20, 4, 81,  0, 0],   // V11
    [24, 2, 92,  2, 93],  // V12
    [26, 4, 107, 0, 0],   // V13
    [30, 3, 115, 1, 116], // V14
    [22, 5, 87,  1, 88],  // V15
    [24, 5, 98,  1, 99],  // V16
    [28, 1, 107, 5, 108], // V17
    [30, 5, 120, 1, 121], // V18
    [28, 3, 113, 4, 114], // V19
    [28, 3, 107, 5, 108], // V20
    [28, 4, 116, 4, 117], // V21
    [28, 2, 111, 7, 112], // V22
    [30, 4, 121, 5, 122], // V23
    [30, 6, 117, 4, 118], // V24
    [26, 8, 106, 4, 107], // V25
    [28, 10, 114, 2, 115],// V26
    [30, 8, 122, 4, 123], // V27
    [30, 3, 117, 10, 118],// V28
    [30, 7, 116, 7, 117], // V29
    [30, 5, 115, 10, 116],// V30
    [30, 13, 115, 3, 116],// V31
    [30, 17, 115, 0, 0],  // V32
    [30, 17, 115, 1, 116],// V33
    [30, 13, 115, 6, 116],// V34
    [30, 12, 121, 7, 122],// V35
    [30, 6, 121, 14, 122],// V36
    [30, 17, 122, 4, 123],// V37
    [30, 4, 122, 18, 123],// V38
    [30, 20, 117, 4, 118],// V39
    [30, 19, 118, 6, 119] // V40
  ];

  // GF(256) with primitive polynomial 0x11D
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11D;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      for (let j = 0; j < ecLen - 1; j++) res[j] = res[j + 1];
      res[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  function encodeUTF8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const utf8 = unescape(encodeURIComponent(str));
    const arr = new Array(utf8.length);
    for (let i = 0; i < utf8.length; i++) arr[i] = utf8.charCodeAt(i);
    return arr;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= 40; v++) {
      const [_, b1, d1, b2, d2] = ECC_L_TABLE[v - 1];
      const totalDataBytes = b1 * d1 + b2 * d2;
      const ccBits = v < 10 ? 8 : 16;
      const headerBits = 4 + ccBits;
      const capBytes = Math.floor((totalDataBytes * 8 - headerBits) / 8);
      if (byteLen <= capBytes) return v;
    }
    return -1;
  }

  function buildCodewords(bytes, version) {
    const [ecLen, b1, d1, b2, d2] = ECC_L_TABLE[version - 1];
    const totalDataBytes = b1 * d1 + b2 * d2;
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    // Byte mode (0100)
    pushBits(0b0100, 4);
    pushBits(bytes.length, version < 10 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    const maxBits = totalDataBytes * 8;
    const term = Math.min(4, maxBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }
    let padIdx = 0;
    while (data.length < totalDataBytes) {
      data.push(padIdx % 2 === 0 ? 0xEC : 0x11);
      padIdx++;
    }

    // Split into RS blocks & interleave
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const blk = data.slice(offset, offset + d1);
      offset += d1;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeRemainder(blk, ecLen));
    }
    for (let i = 0; i < b2; i++) {
      const blk = data.slice(offset, offset + d2);
      offset += d2;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeRemainder(blk, ecLen));
    }

    const interleaved = [];
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) interleaved.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < ecLen; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        interleaved.push(ecBlocks[b][i]);
      }
    }
    return interleaved;
  }

  function makeMatrix(version) {
    const size = 17 + 4 * version;
    const mod = Array.from({ length: size }, () => new Int8Array(size));     // 0 or 1
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size)); // 1 if function

    function setFunc(r, c, val) {
      if (r < 0 || r >= size || c < 0 || c >= size) return;
      mod[r][c] = val ? 1 : 0;
      isFunc[r][c] = 1;
    }

    function drawFinder(top, left) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = top + dr, c = left + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          const on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r, c, on ? 1 : 0);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const v = i % 2 === 0 ? 1 : 0;
      setFunc(6, i, v);
      setFunc(i, 6, v);
    }

    // Alignment patterns (skip only the 3 finder corners)
    const pos = ALIGN_POS[version - 1];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        if ((i === 0 && j === 0) ||
            (i === 0 && j === pos.length - 1) ||
            (i === pos.length - 1 && j === 0)) {
          continue;
        }
        const cr = pos[i], cc = pos[j];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const on = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(cr + dr, cc + dc, on ? 1 : 0);
          }
        }
      }
    }

    // Reserve format info areas & dark module
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        setFunc(8, i, 0);
        setFunc(i, 8, 0);
      }
    }
    for (let i = size - 8; i < size; i++) {
      setFunc(8, i, 0);
      setFunc(i, 8, 0);
    }
    setFunc(size - 8, 8, 1);

    // Version info for V >= 7
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const bits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = (bits >>> i) & 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    return { size, mod, isFunc };
  }

  function placeData(mat, codewords) {
    const { size, mod, isFunc } = mat;
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let up = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = up ? size - 1 - step : step;
        for (let k = 0; k < 2; k++) {
          const c = right - k;
          if (!isFunc[r][c]) {
            let bit = 0;
            if (bitIdx < totalBits) {
              bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            mod[r][c] = bit;
          }
        }
      }
      up = !up;
    }
  }

  function applyMaskAndFormat(mat, maskId) {
    const { size, mod, isFunc } = mat;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (isFunc[r][c]) continue;
        let inv = false;
        switch (maskId) {
          case 0: inv = (r + c) % 2 === 0; break;
          case 1: inv = r % 2 === 0; break;
          case 2: inv = c % 3 === 0; break;
          case 3: inv = (r + c) % 3 === 0; break;
          case 4: inv = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
          case 5: inv = ((r * c) % 2 + (r * c) % 3) === 0; break;
          case 6: inv = (((r * c) % 2 + (r * c) % 3) % 2) === 0; break;
          case 7: inv = (((r + c) % 2 + (r * c) % 3) % 2) === 0; break;
        }
        if (inv) mod[r][c] ^= 1;
      }
    }

    // Format bits for ECC Level L (01) + maskId (0..7)
    const data = (0b01 << 3) | maskId;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;

    // Copy 1: top-left finder (bit 0 at (0,8) .. bit 14 at (8,0))
    for (let i = 0; i < 6; i++) mod[i][8] = (bits >>> i) & 1;
    mod[7][8] = (bits >>> 6) & 1;
    mod[8][8] = (bits >>> 7) & 1;
    mod[8][7] = (bits >>> 8) & 1;
    for (let i = 9; i < 15; i++) mod[8][14 - i] = (bits >>> i) & 1;

    // Copy 2: top-right horizontal & bottom-left vertical
    for (let i = 0; i < 8; i++) mod[8][size - 1 - i] = (bits >>> i) & 1;
    for (let i = 8; i < 15; i++) mod[size - 15 + i][8] = (bits >>> i) & 1;
    mod[size - 8][8] = 1;
  }

  function penaltyScore(mod, size) {
    let score = 0;
    // Rule 1: horizontal & vertical runs >= 5
    for (let r = 0; r < size; r++) {
      let runC = 1, runR = 1;
      for (let c = 1; c < size; c++) {
        if (mod[r][c] === mod[r][c - 1]) runC++;
        else { if (runC >= 5) score += 3 + (runC - 5); runC = 1; }
        if (mod[c][r] === mod[c - 1][r]) runR++;
        else { if (runR >= 5) score += 3 + (runR - 5); runR = 1; }
      }
      if (runC >= 5) score += 3 + (runC - 5);
      if (runR >= 5) score += 3 + (runR - 5);
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = mod[r][c];
        if (v === mod[r][c + 1] && v === mod[r + 1][c] && v === mod[r + 1][c + 1]) score += 3;
      }
    }
    // Rule 3: finder-like 1011101 patterns
    const pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c <= size - 11; c++) {
        let mh1 = true, mh2 = true, mv1 = true, mv2 = true;
        for (let k = 0; k < 11; k++) {
          if (mod[r][c + k] !== pat1[k]) mh1 = false;
          if (mod[r][c + k] !== pat2[k]) mh2 = false;
          if (mod[c + k][r] !== pat1[k]) mv1 = false;
          if (mod[c + k][r] !== pat2[k]) mv2 = false;
        }
        if (mh1) score += 40;
        if (mh2) score += 40;
        if (mv1) score += 40;
        if (mv2) score += 40;
      }
    }
    // Rule 4: dark ratio
    let dark = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark += mod[r][c];
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encode(text) {
    const bytes = encodeUTF8(text);
    const version = pickVersion(bytes.length);
    if (version < 1) return null;
    const codewords = buildCodewords(bytes, version);
    const baseMat = makeMatrix(version);
    placeData(baseMat, codewords);

    let bestMask = 0;
    let bestScore = Infinity;
    let bestMod = null;
    for (let m = 0; m < 8; m++) {
      const clone = {
        size: baseMat.size,
        isFunc: baseMat.isFunc,
        mod: baseMat.mod.map(row => new Int8Array(row))
      };
      applyMaskAndFormat(clone, m);
      const s = penaltyScore(clone.mod, clone.size);
      if (s < bestScore) {
        bestScore = s;
        bestMask = m;
        bestMod = clone.mod;
      }
    }
    return { version, size: baseMat.size, mask: bestMask, modules: bestMod };
  }

  function drawToCanvas(canvas, text, opts) {
    const qr = encode(text);
    if (!qr || !canvas) return null;
    const cfg = opts || {};
    const quiet = cfg.quiet != null ? cfg.quiet : 3;
    const targetPx = cfg.size || 260;
    const scale = Math.max(2, Math.floor(targetPx / (qr.size + quiet * 2)));
    const imgSize = (qr.size + quiet * 2) * scale;
    canvas.width = imgSize;
    canvas.height = imgSize;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = cfg.light || '#FFFFFF';
    ctx.fillRect(0, 0, imgSize, imgSize);
    ctx.fillStyle = cfg.dark || '#050B18';
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return qr;
  }

  global.HVAC_QR = { encode, drawToCanvas };
})(window);
