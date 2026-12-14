import sharp from 'sharp';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { fileURLToPath } from 'node:url';

const edge = 320;
const size = edge * edge;
const modelPath = fileURLToPath(new URL('./models/u2netp.onnx', import.meta.url));
let sessionPromise;
let busy = 0;

export async function enhanceImage(bytes) {
  if (busy >= 2) throw Object.assign(new Error('Image service busy'), { status: 429 });
  busy++;
  try {
    const source = await sharp(bytes, { limitInputPixels: 44_000_000 })
      .rotate().resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb').removeAlpha().png().toBuffer();
    const { data, info } = await sharp(source).resize(edge, edge, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
    const input = new Float32Array(3 * size);
    const mean = [0.485, 0.456, 0.406];
    const deviation = [0.229, 0.224, 0.225];
    let peak = 1;
    for (const value of data) peak = Math.max(peak, value);
    for (let channel = 0; channel < 3; channel++) {
      for (let pixel = 0; pixel < size; pixel++) {
        input[channel * size + pixel] = (data[pixel * info.channels + channel] / peak - mean[channel]) / deviation[channel];
      }
    }
    sessionPromise ??= InferenceSession.create(modelPath, { intraOpNumThreads: 2, interOpNumThreads: 1 })
      .catch((error) => { sessionPromise = undefined; throw error; });
    const session = await sessionPromise;
    const outputs = await session.run({ [session.inputNames[0]]: new Tensor('float32', input, [1, 3, edge, edge]) });
    const prediction = outputs[session.outputNames[0]].data;
    let min = Infinity;
    let max = -Infinity;
    for (const value of prediction) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    if (!(max - min > 0.2)) throw Object.assign(new Error('Could not separate the subject'), { status: 422 });
    const mask = Buffer.from(Uint8Array.from(prediction.slice(0, size), (value) => Math.round(255 * (value - min) / (max - min))));
    const original = await sharp(source).metadata();
    let alpha = await sharp(mask, { raw: { width: edge, height: edge, channels: 1 } })
      .resize(original.width, original.height).toColourspace('b-w').raw().toBuffer();
    alpha = await sharp(alpha, { raw: { width: original.width, height: original.height, channels: 1 } })
      .png().toBuffer();
    return await sharp(source).normalise({ lower: 0.4, upper: 99.6 })
      .modulate({ brightness: 1.035, saturation: 1.04 }).sharpen({ sigma: 0.65 })
      .joinChannel(alpha).webp({ quality: 88 }).toBuffer();
  } finally {
    busy--;
  }
}
