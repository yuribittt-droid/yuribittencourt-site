function trackViewerLight(video, viewer, reducedMotion) {
  const sampleWidth = 24;
  const sampleHeight = 14;
  const sampleSpacing = 115;
  const smoothingTime = 280;
  const sides = ["--live-light-left", "--live-light-right"];
  const canvas = document.createElement("canvas");
  canvas.width = sampleWidth;
  canvas.height = sampleHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return () => {};

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const hasFrameCallback = typeof video.requestVideoFrameCallback === "function";
  let pendingFrame;
  let colors;
  let lastSample = -Infinity;
  let unavailable = false;

  function reflectEdge(pixels, startX, endX) {
    const sum = [0, 0, 0];
    let total = 0;

    for (let y = 1; y < sampleHeight - 1; y++) {
      for (let x = startX; x < endX; x++) {
        const offset = (y * sampleWidth + x) * 4;
        const red = pixels[offset];
        const green = pixels[offset + 1];
        const blue = pixels[offset + 2];
        const highest = Math.max(red, green, blue);
        const lowest = Math.min(red, green, blue);
        const brightness = highest / 255;
        const colorfulness = (highest - lowest) / 255;
        const weight = brightness ** 2 * (0.52 + colorfulness * 0.48);

        total += weight;
        sum[0] += red * weight;
        sum[1] += green * weight;
        sum[2] += blue * weight;
      }
    }

    if (total < 0.01) return [0, 0, 0];
    const rgb = sum.map((value) => value / total);
    const luminance = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    const area = (sampleHeight - 2) * (endX - startX);
    const strength = 0.55 + 0.59 * Math.min(1, Math.sqrt(total / (area * 0.22)));
    return rgb.map((channel) => {
      const enhanced = (luminance + (channel - luminance) * 1.27) * strength;
      return Math.min(255, Math.max(0, enhanced));
    });
  }

  function clearColors() {
    sides.forEach((side) => viewer.style.removeProperty(side));
    colors = undefined;
    lastSample = -Infinity;
  }

  function readFrame(now, immediate = false) {
    if (unavailable || reducedMotion.matches || document.hidden || !viewer.open ||
        viewer.dataset.transition === "closing" || video.readyState < 2 || !video.videoWidth) return;
    const elapsed = now - lastSample;
    if (!immediate && elapsed < sampleSpacing) return;

    let pixels;
    try {
      context.drawImage(video, 0, 0, sampleWidth, sampleHeight);
      pixels = context.getImageData(0, 0, sampleWidth, sampleHeight).data;
    } catch {
      unavailable = true;
      clearColors();
      return;
    }

    const target = [
      reflectEdge(pixels, 0, 11),
      reflectEdge(pixels, sampleWidth - 11, sampleWidth),
    ];
    const change = immediate || !colors ? 1 : 1 - Math.exp(-elapsed / smoothingTime);
    colors = target.map((rgb, side) => rgb.map((channel, i) =>
      change === 1 ? channel : colors[side][i] + (channel - colors[side][i]) * change
    ));
    sides.forEach((side, i) => {
      viewer.style.setProperty(side, colors[i].map(Math.round).join(" "));
    });
    lastSample = now;
  }

  function stopFrames() {
    if (pendingFrame !== undefined) {
      video.cancelVideoFrameCallback?.(pendingFrame);
      pendingFrame = undefined;
    }
  }

  function requestFrame() {
    if (!hasFrameCallback || pendingFrame !== undefined || unavailable || reducedMotion.matches ||
        document.hidden || !viewer.open || video.paused || video.ended) return;
    pendingFrame = video.requestVideoFrameCallback((now) => {
      pendingFrame = undefined;
      readFrame(now);
      requestFrame();
    });
  }

  function refreshFrame() {
    readFrame(performance.now(), true);
  }

  function syncUpdates() {
    if (document.hidden || reducedMotion.matches) {
      stopFrames();
      if (reducedMotion.matches) clearColors();
      return;
    }
    refreshFrame();
    requestFrame();
  }

  video.addEventListener("loadeddata", refreshFrame, options);
  video.addEventListener("seeked", refreshFrame, options);
  video.addEventListener("playing", requestFrame, options);
  video.addEventListener("pause", stopFrames, options);
  video.addEventListener("ended", stopFrames, options);
  if (!hasFrameCallback) {
    video.addEventListener("timeupdate", () => {
      if (!video.paused) readFrame(performance.now());
    }, options);
  }
  document.addEventListener("visibilitychange", syncUpdates, options);
  reducedMotion.addEventListener("change", syncUpdates, options);

  return () => {
    listeners.abort();
    stopFrames();
    clearColors();
  };
}
