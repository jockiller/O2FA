export async function decodeQrImage(source: string | File): Promise<string> {
  const [{ BrowserQRCodeReader }, { BarcodeFormat, DecodeHintType }, { default: jsQR }] = await Promise.all([
    import('@zxing/browser'),
    import('@zxing/library'),
    import('jsqr'),
  ]);
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new BrowserQRCodeReader(hints, { delayBetweenScanAttempts: 150 });
  const objectUrl = source instanceof File ? URL.createObjectURL(source) : source;
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();

    try {
      return (await reader.decodeFromImageElement(image)).getText();
    } catch {
      // Dense migration QR codes often need surrounding screenshot content removed.
    }

    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const decodeCanvas = (canvas: HTMLCanvasElement): string | null => {
      try {
        return reader.decodeFromCanvas(canvas).getText();
      } catch {
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return null;
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        return jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'attemptBoth' })?.data ?? null;
      }
    };

    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = width;
    fullCanvas.height = height;
    fullCanvas.getContext('2d', { willReadFrequently: true })?.drawImage(image, 0, 0);
    const fullResult = decodeCanvas(fullCanvas);
    if (fullResult) return fullResult;

    const side = Math.min(width, height);
    const maxOffset = Math.max(width, height) - side;
    const offsets = [0, 0.25, 0.5, 0.65, 0.75, 1];
    for (const ratio of offsets) {
      const canvas = document.createElement('canvas');
      canvas.width = side;
      canvas.height = side;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) continue;
      const x = width > height ? Math.round(maxOffset * ratio) : 0;
      const y = height > width ? Math.round(maxOffset * ratio) : 0;
      context.drawImage(image, x, y, side, side, 0, 0, side, side);
      const result = decodeCanvas(canvas);
      if (result) return result;
    }
    throw new Error('没有在图片中识别到二维码');
  } catch {
    throw new Error('没有在图片中识别到二维码');
  } finally {
    if (source instanceof File) URL.revokeObjectURL(objectUrl);
  }
}

export async function createQrDataUrl(value: string, width = 320): Promise<string> {
  const QRCode = await import('qrcode');
  return QRCode.toDataURL(value, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#17211b', light: '#ffffff' },
  });
}
