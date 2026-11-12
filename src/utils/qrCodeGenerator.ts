/**
 * CalisteFlow Offline QR Code Generator (ISO/IEC 18004 Byte Mode, ECC-L)
 * Gera matrizes e SVGs escaneáveis 100% offline, sem chamadas externas ou dependências de terceiros.
 */

export interface QRMatrixResult {
  version: number;
  size: number;
  modules: boolean[][];
  maskPattern: number;
}

interface ECVersionSpec {
  totalCodewords: number;
  dataCodewords: number;
  ecPerBlock: number;
  g1Blocks: number;
  g1Data: number;
  g2Blocks: number;
  g2Data: number;
}

// ISO/IEC 18004 Error Correction Table — Level L (Versões 1 a 20, até ~858 bytes UTF-8 / compactos)
const EC_L_SPECS: Record<number, ECVersionSpec> = {
  1: { totalCodewords: 26, dataCodewords: 19, ecPerBlock: 7, g1Blocks: 1, g1Data: 19, g2Blocks: 0, g2Data: 0 },
  2: { totalCodewords: 44, dataCodewords: 34, ecPerBlock: 10, g1Blocks: 1, g1Data: 34, g2Blocks: 0, g2Data: 0 },
  3: { totalCodewords: 70, dataCodewords: 55, ecPerBlock: 15, g1Blocks: 1, g1Data: 55, g2Blocks: 0, g2Data: 0 },
  4: { totalCodewords: 100, dataCodewords: 80, ecPerBlock: 20, g1Blocks: 1, g1Data: 80, g2Blocks: 0, g2Data: 0 },
  5: { totalCodewords: 134, dataCodewords: 108, ecPerBlock: 26, g1Blocks: 1, g1Data: 108, g2Blocks: 0, g2Data: 0 },
  6: { totalCodewords: 172, dataCodewords: 136, ecPerBlock: 18, g1Blocks: 2, g1Data: 68, g2Blocks: 0, g2Data: 0 },
  7: { totalCodewords: 196, dataCodewords: 156, ecPerBlock: 20, g1Blocks: 2, g1Data: 78, g2Blocks: 0, g2Data: 0 },
  8: { totalCodewords: 242, dataCodewords: 194, ecPerBlock: 24, g1Blocks: 2, g1Data: 97, g2Blocks: 0, g2Data: 0 },
  9: { totalCodewords: 292, dataCodewords: 232, ecPerBlock: 30, g1Blocks: 2, g1Data: 116, g2Blocks: 0, g2Data: 0 },
  10: { totalCodewords: 346, dataCodewords: 274, ecPerBlock: 18, g1Blocks: 2, g1Data: 68, g2Blocks: 2, g2Data: 69 },
  11: { totalCodewords: 404, dataCodewords: 324, ecPerBlock: 20, g1Blocks: 4, g1Data: 81, g2Blocks: 0, g2Data: 0 },
  12: { totalCodewords: 466, dataCodewords: 370, ecPerBlock: 24, g1Blocks: 2, g1Data: 92, g2Blocks: 2, g2Data: 93 },
  13: { totalCodewords: 532, dataCodewords: 428, ecPerBlock: 26, g1Blocks: 4, g1Data: 107, g2Blocks: 0, g2Data: 0 },
  14: { totalCodewords: 581, dataCodewords: 461, ecPerBlock: 30, g1Blocks: 3, g1Data: 115, g2Blocks: 1, g2Data: 116 },
  15: { totalCodewords: 655, dataCodewords: 523, ecPerBlock: 22, g1Blocks: 5, g1Data: 87, g2Blocks: 1, g2Data: 88 },
  16: { totalCodewords: 733, dataCodewords: 589, ecPerBlock: 24, g1Blocks: 5, g1Data: 98, g2Blocks: 1, g2Data: 99 },
  17: { totalCodewords: 815, dataCodewords: 647, ecPerBlock: 28, g1Blocks: 1, g1Data: 107, g2Blocks: 5, g2Data: 108 },
  18: { totalCodewords: 901, dataCodewords: 721, ecPerBlock: 30, g1Blocks: 5, g1Data: 120, g2Blocks: 1, g2Data: 121 },
  19: { totalCodewords: 991, dataCodewords: 795, ecPerBlock: 28, g1Blocks: 3, g1Data: 113, g2Blocks: 4, g2Data: 114 },
  20: { totalCodewords: 1085, dataCodewords: 861, ecPerBlock: 28, g1Blocks: 3, g1Data: 107, g2Blocks: 5, g2Data: 108 },
};

const ALIGNMENT_CENTERS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
  11: [6, 30, 54],
  12: [6, 32, 58],
  13: [6, 34, 62],
  14: [6, 26, 46, 66],
  15: [6, 26, 48, 70],
  16: [6, 26, 50, 74],
  17: [6, 30, 54, 78],
  18: [6, 30, 56, 82],
  19: [6, 30, 58, 86],
  20: [6, 34, 62, 90],
};

// GF(256) com polinômio primitivo 0x11d (285)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    for (let j = 0; j < ecCount - 1; j++) {
      res[j] = res[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    res[ecCount - 1] = gfMul(gen[ecCount], factor);
  }
  return res;
}

function computeFormatBitsLevelL(mask: number): number {
  // ECC Level L = 01 em 2 bits -> data = (1 << 3) | mask
  const data = (1 << 3) | (mask & 7);
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if (rem & (1 << (i + 10))) {
      rem ^= 0x537 << i;
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  for (let i = 5; i >= 0; i--) {
    if (rem & (1 << (i + 12))) {
      rem ^= 0x1f25 << i;
    }
  }
  return (version << 12) | rem;
}

function pushBits(buf: number[], val: number, len: number): void {
  for (let i = len - 1; i >= 0; i--) {
    buf.push((val >>> i) & 1);
  }
}

function selectVersionAndEncodeData(bytes: Uint8Array): { version: number; codewords: number[] } | null {
  for (let v = 1; v <= 20; v++) {
    const spec = EC_L_SPECS[v];
    const countBits = v <= 9 ? 8 : 16;
    const headerBits = 4 + countBits;
    const totalBitsNeeded = headerBits + bytes.length * 8;
    const maxDataBits = spec.dataCodewords * 8;
    if (totalBitsNeeded > maxDataBits) continue;

    const bits: number[] = [];
    // Mode indicator: Byte = 0100
    pushBits(bits, 0b0100, 4);
    pushBits(bits, bytes.length, countBits);
    for (let i = 0; i < bytes.length; i++) {
      pushBits(bits, bytes[i], 8);
    }

    // Terminator (até 4 zeros)
    const remaining = maxDataBits - bits.length;
    const terminatorLen = Math.min(4, remaining);
    for (let i = 0; i < terminatorLen; i++) bits.push(0);

    // Alinhar ao múltiplo de 8
    while (bits.length % 8 !== 0) bits.push(0);

    // Padding codewords 0xEC, 0x11 alternados
    const dataBytes: number[] = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let b = 0; b < 8; b++) {
        byte = (byte << 1) | bits[i + b];
      }
      dataBytes.push(byte);
    }
    let padToggle = 0;
    while (dataBytes.length < spec.dataCodewords) {
      dataBytes.push(padToggle % 2 === 0 ? 0xec : 0x11);
      padToggle++;
    }

    // Dividir em blocos e calcular Reed-Solomon
    const dataBlocks: Uint8Array[] = [];
    const ecBlocks: Uint8Array[] = [];
    let offset = 0;
    for (let b = 0; b < spec.g1Blocks; b++) {
      const blk = Uint8Array.from(dataBytes.slice(offset, offset + spec.g1Data));
      offset += spec.g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeRemainder(blk, spec.ecPerBlock));
    }
    for (let b = 0; b < spec.g2Blocks; b++) {
      const blk = Uint8Array.from(dataBytes.slice(offset, offset + spec.g2Data));
      offset += spec.g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeRemainder(blk, spec.ecPerBlock));
    }

    // Intercalar codewords de dados e depois ECC
    const result: number[] = [];
    const maxDataBlockLen = Math.max(spec.g1Data, spec.g2Data);
    for (let i = 0; i < maxDataBlockLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) {
          result.push(dataBlocks[b][i]);
        }
      }
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        result.push(ecBlocks[b][i]);
      }
    }

    return { version: v, codewords: result };
  }
  return null;
}

function buildFunctionGrid(version: number): {
  size: number;
  modules: boolean[][];
  isFunction: boolean[][];
} {
  const size = 17 + version * 4;
  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFunction = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inBorder = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const dark =
          !inBorder &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    setFunc(6, i, dark);
    setFunc(i, 6, dark);
  }

  // Alignment patterns (pula apenas os 3 cantos ocupados pelos finders)
  const centers = ALIGNMENT_CENTERS[version] || [];
  const lastIdx = centers.length - 1;
  centers.forEach((cr, rIdx) => {
    centers.forEach((cc, cIdx) => {
      const overlapsFinder =
        (rIdx === 0 && cIdx === 0) ||
        (rIdx === 0 && cIdx === lastIdx) ||
        (rIdx === lastIdx && cIdx === 0);
      if (overlapsFinder) return;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    });
  });

  // Reserve format info areas (preenchidos depois)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    if (i < 7) setFunc(size - 1 - i, 8, false);
  }
  // Dark module fixo (ISO/IEC 18004)
  setFunc(size - 8, 8, true);

  // Version info areas (version >= 7)
  if (version >= 7) {
    const verBits = computeVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = ((verBits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  return { size, modules, isFunction };
}

function drawFormatInfo(modules: boolean[][], size: number, mask: number): void {
  const fmt = computeFormatBitsLevelL(mask);
  // Cópia 1 ao redor do finder superior-esquerdo (bit 0 LSB em [row=0, col=8] até bit 14 MSB em [row=8, col=0])
  for (let i = 0; i <= 5; i++) {
    modules[i][8] = ((fmt >>> i) & 1) === 1;
  }
  modules[7][8] = ((fmt >>> 6) & 1) === 1;
  modules[8][8] = ((fmt >>> 7) & 1) === 1;
  modules[8][7] = ((fmt >>> 8) & 1) === 1;
  for (let i = 9; i < 15; i++) {
    modules[8][14 - i] = ((fmt >>> i) & 1) === 1;
  }

  // Cópia 2 dividida entre finder superior-direito (bits 0..7) e inferior-esquerdo (bits 8..14)
  for (let i = 0; i < 8; i++) {
    modules[8][size - 1 - i] = ((fmt >>> i) & 1) === 1;
  }
  for (let i = 8; i < 15; i++) {
    modules[size - 15 + i][8] = ((fmt >>> i) & 1) === 1;
  }
  modules[size - 8][8] = true;
}

function placeCodewords(
  modules: boolean[][],
  isFunction: boolean[][],
  size: number,
  codewords: number[]
): void {
  const bitStream: number[] = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) {
      bitStream.push((cw >>> b) & 1);
    }
  }

  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let lr = 0; lr < 2; lr++) {
        const col = right - lr;
        if (!isFunction[row][col]) {
          const bit = bitIdx < bitStream.length ? bitStream[bitIdx] : 0;
          modules[row][col] = bit === 1;
          bitIdx++;
        }
      }
    }
    upward = !upward;
  }
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function scorePenalty(modules: boolean[][], size: number): number {
  let penalty = 0;

  // Regra 1: linhas ou colunas com 5+ módulos da mesma cor
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Regra 2: blocos 2x2 da mesma cor
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const m = modules[r][c];
      if (modules[r][c + 1] === m && modules[r + 1][c] === m && modules[r + 1][c + 1] === m) {
        penalty += 3;
      }
    }
  }

  // Regra 3: padrão tipo finder 1011101 + 4 brancos
  const checkLineForFinderLike = (getBit: (idx: number) => boolean) => {
    for (let i = 0; i <= size - 11; i++) {
      const p1 =
        getBit(i) &&
        !getBit(i + 1) &&
        getBit(i + 2) &&
        getBit(i + 3) &&
        getBit(i + 4) &&
        !getBit(i + 5) &&
        getBit(i + 6) &&
        !getBit(i + 7) &&
        !getBit(i + 8) &&
        !getBit(i + 9) &&
        !getBit(i + 10);
      const p2 =
        !getBit(i) &&
        !getBit(i + 1) &&
        !getBit(i + 2) &&
        !getBit(i + 3) &&
        getBit(i + 4) &&
        !getBit(i + 5) &&
        getBit(i + 6) &&
        getBit(i + 7) &&
        getBit(i + 8) &&
        !getBit(i + 9) &&
        getBit(i + 10);
      if (p1 || p2) penalty += 40;
    }
  };
  for (let r = 0; r < size; r++) checkLineForFinderLike(i => modules[r][i]);
  for (let c = 0; c < size; c++) checkLineForFinderLike(i => modules[i][c]);

  // Regra 4: proporção de módulos escuros próxima a 50%
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const total = size * size;
  const k = Math.floor(Math.abs(darkCount * 20 - total * 10) / total);
  penalty += k * 10;

  return penalty;
}

/**
 * Gera a matriz binária de um QR Code real compatível com câmeras iOS/Android.
 */
export function generateQrMatrix(text: string): QRMatrixResult | null {
  if (!text) return null;
  const encoder = new TextEncoder();
  const bytes = encoder.encode(text);
  const encoded = selectVersionAndEncodeData(bytes);
  if (!encoded) return null;

  const { version, codewords } = encoded;
  const base = buildFunctionGrid(version);
  placeCodewords(base.modules, base.isFunction, base.size, codewords);

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules = base.modules;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.modules.map((row, r) =>
      row.map((cell, c) => (!base.isFunction[r][c] && maskCondition(mask, r, c) ? !cell : cell))
    );
    drawFormatInfo(candidate, base.size, mask);
    const p = scorePenalty(candidate, base.size);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  return {
    version,
    size: base.size,
    modules: bestModules,
    maskPattern: bestMask,
  };
}

/**
 * Gera caminho SVG único (`d`) com todos os módulos escuros para renderização nítida e rápida.
 */
export function qrMatrixToSvgPath(matrix: QRMatrixResult): string {
  const parts: string[] = [];
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.modules[r][c]) {
        parts.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }
  return parts.join('');
}
