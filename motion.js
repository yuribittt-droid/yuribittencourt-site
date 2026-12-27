(() => {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const mouseHover = matchMedia("(hover: hover) and (pointer: fine)");
  const mobileLayout = matchMedia("(max-width: 600px)");
  const hero = document.querySelector(".hero");
  const featured = document.querySelector(".frame-feature");
  const viewer = document.querySelector("#viewer");
  const clamp = (value) => Math.min(1, Math.max(0, value));
  let scheduledFrame = 0;

  function updateOpening() {
    scheduledFrame = 0;
    const heroBounds = hero.getBoundingClientRect();
    const filmBounds = featured.getBoundingClientRect();
    const viewport = window.innerHeight;
    const heroProgress = clamp(-heroBounds.top / heroBounds.height);
    const nameExit = clamp((heroProgress - 0.27) / 0.52);
    const entrance = viewport * (mobileLayout.matches ? 0.86 : 0.91);
    const filmProgress = clamp(
      (entrance - filmBounds.top) / Math.min(filmBounds.height * 0.74, viewport * 0.36)
    );
    const screenOpening = filmProgress * filmProgress * (3 - 2 * filmProgress);
    const aperture = 1 - screenOpening;

    hero.style.setProperty("--portrait-drift", `${heroProgress * (mobileLayout.matches ? 34 : 64)}px`);
    hero.style.setProperty("--portrait-scale", 1 + heroProgress * 0.075);
    hero.style.setProperty("--name-drift", `${nameExit * -16}px`);
    hero.style.setProperty("--name-opacity", 1 - nameExit * 0.62);
    featured.style.setProperty("--cut-top", `${aperture * 13}%`);
    featured.style.setProperty("--cut-bottom", `${aperture * 19}%`);
    featured.style.setProperty("--cut-sides", `${aperture * 8}%`);
    featured.style.setProperty("--cut-scale", 1 + aperture * 0.075);
    featured.style.setProperty("--cut-light", Math.sin(Math.PI * filmProgress));
    featured.style.setProperty("--cut-light-x", `${(filmProgress - 0.5) * 148}%`);
  }

  function scheduleOpening() {
    if (!scheduledFrame && !reducedMotion.matches) {
      scheduledFrame = requestAnimationFrame(updateOpening);
    }
  }

  function updateMotionPreference() {
    if (reducedMotion.matches) {
      window.removeEventListener("scroll", scheduleOpening);
      window.removeEventListener("resize", scheduleOpening);
      cancelAnimationFrame(scheduledFrame);
      scheduledFrame = 0;
      stopPreview();
      return;
    }
    window.addEventListener("scroll", scheduleOpening, { passive: true });
    window.addEventListener("resize", scheduleOpening);
    scheduleOpening();
  }

  let activePreview;

  function stopPreview() {
    if (!activePreview) return;
    const { timer, controller, video, objectUrl } = activePreview;
    activePreview = undefined;
    clearTimeout(timer);
    controller.abort();
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.remove();
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function playPreview(card, preview) {
    try {
      // The complete clip is small. A Blob also works on hosts without video range requests.
      const response = await fetch(card.dataset.preview, { signal: preview.controller.signal });
      if (!response.ok) throw new Error("Preview unavailable");
      const blob = await response.blob();
      if (activePreview !== preview) return;

      const video = document.createElement("video");
      preview.video = video;
      preview.objectUrl = URL.createObjectURL(blob);
      video.className = "frame-preview";
      video.setAttribute("aria-hidden", "true");
      video.disablePictureInPicture = true;
      video.muted = true;
      video.playsInline = true;
      video.addEventListener("playing", () => video.classList.add("is-playing"), { once: true });
      video.src = preview.objectUrl;
      card.append(video);
      await video.play();
    } catch {
      if (activePreview === preview) stopPreview();
    }
  }

  document.querySelectorAll("[data-preview]").forEach((card) => {
    card.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse" || !mouseHover.matches || reducedMotion.matches ||
          navigator.connection?.saveData || viewer.open || document.hidden) return;

      stopPreview();
      const preview = { controller: new AbortController() };
      activePreview = preview;
      preview.timer = setTimeout(() => playPreview(card, preview), 145);
    });
    card.addEventListener("pointerleave", stopPreview);
    card.addEventListener("pointercancel", stopPreview);
    card.addEventListener("click", stopPreview, { capture: true });
  });

  mouseHover.addEventListener("change", stopPreview);
  reducedMotion.addEventListener("change", updateMotionPreference);
  document.addEventListener("visibilitychange", stopPreview);
  window.addEventListener("blur", stopPreview);
  updateMotionPreference();
})();
