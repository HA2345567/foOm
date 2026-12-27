/* MediaPipe uses importScripts for its WASM loader, so this is a classic worker. */
importScripts('mediapipe/vision_bundle.js');
let detector;
self.onmessage = async event => {
  const bitmap = event.data.bitmap;
  try {
    detector ??= Vision.FilesetResolver.forVisionTasks(new URL('mediapipe/wasm/', self.location.href).href)
      .then(files => Vision.FaceDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: new URL('models/blaze_face_short_range.tflite', self.location.href).href },
        runningMode: 'IMAGE', minDetectionConfidence: .6,
      }));
    const faces = (await detector).detect(bitmap).detections;
    const box = faces.map(face => face.boundingBox).filter(Boolean).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    self.postMessage({ focus: box ? {
      cx: (box.originX + box.width / 2) / bitmap.width,
      cy: (box.originY + box.height / 2) / bitmap.height,
    } : null });
  } catch (error) { self.postMessage({ error: String(error) }); }
  finally { bitmap.close(); }
};
