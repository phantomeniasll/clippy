import fs from "fs";

/**
 * Minimal GGUF header reader. It reads only the key/value metadata at the
 * start of the file (never tensor data), so it is fast even for 40 GB files.
 */

export type GgufMetadata = Record<string, GgufValue>;
type GgufValue = string | number | bigint | boolean | GgufValue[] | null;

const GGUF_MAGIC = 0x46554747; // "GGUF" little-endian
const MAX_HEADER_BYTES = 256 * 1024 * 1024;
// Large arrays (tokenizer vocab, merges) are skipped instead of kept.
const MAX_KEPT_ARRAY_LENGTH = 64;

const GgufType = {
  UINT8: 0,
  INT8: 1,
  UINT16: 2,
  INT16: 3,
  UINT32: 4,
  INT32: 5,
  FLOAT32: 6,
  BOOL: 7,
  STRING: 8,
  ARRAY: 9,
  UINT64: 10,
  INT64: 11,
  FLOAT64: 12,
} as const;
type GgufType = (typeof GgufType)[keyof typeof GgufType];

const FIXED_SIZES: Partial<Record<number, number>> = {
  [GgufType.UINT8]: 1,
  [GgufType.INT8]: 1,
  [GgufType.UINT16]: 2,
  [GgufType.INT16]: 2,
  [GgufType.UINT32]: 4,
  [GgufType.INT32]: 4,
  [GgufType.FLOAT32]: 4,
  [GgufType.BOOL]: 1,
  [GgufType.UINT64]: 8,
  [GgufType.INT64]: 8,
  [GgufType.FLOAT64]: 8,
};

class FileReader {
  private buffer = Buffer.alloc(0);
  private bufferStart = 0;
  public position = 0;
  private fd: number;

  constructor(fd: number) {
    this.fd = fd;
  }

  private ensure(length: number) {
    const offset = this.position - this.bufferStart;
    if (offset >= 0 && offset + length <= this.buffer.length) return;
    if (this.position + length > MAX_HEADER_BYTES) {
      throw new Error("GGUF header is unexpectedly large");
    }
    const size = Math.max(length, 4 * 1024 * 1024);
    const next = Buffer.alloc(size);
    const read = fs.readSync(this.fd, next, 0, size, this.position);
    if (read < length) throw new Error("Unexpected end of GGUF file");
    this.buffer = next.subarray(0, read);
    this.bufferStart = this.position;
  }

  private take(length: number): Buffer {
    this.ensure(length);
    const offset = this.position - this.bufferStart;
    this.position += length;
    return this.buffer.subarray(offset, offset + length);
  }

  u32() {
    return this.take(4).readUInt32LE(0);
  }

  u64(): bigint {
    return this.take(8).readBigUInt64LE(0);
  }

  string(): string {
    const length = Number(this.u64());
    return this.take(length).toString("utf8");
  }

  skip(length: number) {
    this.position += length;
  }

  scalar(type: GgufType): GgufValue {
    const size = FIXED_SIZES[type];
    if (size === undefined) throw new Error(`Unsupported GGUF type ${type}`);
    const bytes = this.take(size);
    switch (type) {
      case GgufType.UINT8:
        return bytes.readUInt8(0);
      case GgufType.INT8:
        return bytes.readInt8(0);
      case GgufType.UINT16:
        return bytes.readUInt16LE(0);
      case GgufType.INT16:
        return bytes.readInt16LE(0);
      case GgufType.UINT32:
        return bytes.readUInt32LE(0);
      case GgufType.INT32:
        return bytes.readInt32LE(0);
      case GgufType.FLOAT32:
        return bytes.readFloatLE(0);
      case GgufType.BOOL:
        return bytes.readUInt8(0) !== 0;
      case GgufType.UINT64:
        return toNumberIfSafe(bytes.readBigUInt64LE(0));
      case GgufType.INT64:
        return toNumberIfSafe(bytes.readBigInt64LE(0));
      case GgufType.FLOAT64:
        return bytes.readDoubleLE(0);
      default:
        return null;
    }
  }

  value(type: GgufType): GgufValue {
    if (type === GgufType.STRING) return this.string();
    if (type !== GgufType.ARRAY) return this.scalar(type);

    const itemType = this.u32() as GgufType;
    const length = Number(this.u64());
    const keep = length <= MAX_KEPT_ARRAY_LENGTH;
    const items: GgufValue[] = [];
    const fixedSize = FIXED_SIZES[itemType];

    if (!keep && fixedSize !== undefined) {
      this.skip(fixedSize * length);
      return null;
    }
    for (let index = 0; index < length; index++) {
      if (keep) {
        items.push(this.value(itemType));
      } else if (itemType === GgufType.STRING) {
        this.skip(Number(this.u64()));
      } else {
        this.value(itemType);
      }
    }
    return keep ? items : null;
  }
}

function toNumberIfSafe(value: bigint): number | bigint {
  return value <= BigInt(Number.MAX_SAFE_INTEGER) &&
    value >= BigInt(Number.MIN_SAFE_INTEGER)
    ? Number(value)
    : value;
}

export function readGgufMetadata(filePath: string): GgufMetadata {
  const fd = fs.openSync(filePath, "r");
  try {
    const reader = new FileReader(fd);
    if (reader.u32() !== GGUF_MAGIC) {
      throw new Error("This file is not a GGUF model");
    }
    const version = reader.u32();
    if (version < 2) throw new Error(`GGUF version ${version} is too old`);
    reader.u64(); // tensor count
    const kvCount = Number(reader.u64());

    const metadata: GgufMetadata = {};
    for (let index = 0; index < kvCount; index++) {
      const key = reader.string();
      const type = reader.u32() as GgufType;
      metadata[key] = reader.value(type);
    }
    return metadata;
  } finally {
    fs.closeSync(fd);
  }
}

export interface GgufModelInfo {
  architecture?: string;
  name?: string;
  /** Number of embedded MTP / NextN layers, if any. */
  mtpLayers: number;
  splitCount: number;
  splitIndex: number;
  contextLength?: number;
}

export function describeGguf(filePath: string): GgufModelInfo {
  const metadata = readGgufMetadata(filePath);
  const architecture =
    typeof metadata["general.architecture"] === "string"
      ? metadata["general.architecture"]
      : undefined;
  const archKey = (key: string) =>
    architecture ? metadata[`${architecture}.${key}`] : undefined;
  const number = (value: GgufValue | undefined) =>
    typeof value === "number" ? value : undefined;

  return {
    architecture,
    name:
      typeof metadata["general.name"] === "string"
        ? metadata["general.name"]
        : undefined,
    mtpLayers: number(archKey("nextn_predict_layers")) || 0,
    splitCount: number(metadata["split.count"]) || 1,
    splitIndex: number(metadata["split.no"]) || 0,
    contextLength: number(archKey("context_length")),
  };
}
