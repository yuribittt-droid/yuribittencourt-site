const settings = window.portfolio;
const instagram = settings.instagram;
const instagramUrl = new URL(encodeURIComponent(instagram) + "/", "https://www.instagram.com/");
const booking = document.querySelector("#booking-link");
const handle = document.querySelector("#contact-handle");

document.querySelectorAll("[data-instagram]").forEach((link) => {
  link.href = instagramUrl.href;
});
const bookingUrl = settings.booking?.url ?? "https://ig.me/m/" + encodeURIComponent(instagram);
document.querySelectorAll("[data-booking]").forEach((link) => {
  link.href = bookingUrl;
});
handle.textContent = "@" + instagram;

if (settings.booking) {
  booking.textContent = settings.booking.label;
  handle.textContent = settings.booking.detail ?? "";
}

const viewer = document.querySelector("#viewer");
const viewerPanel = document.querySelector(".viewer-panel");
const flight = document.querySelector(".viewer-flight");
const viewerTitle = document.querySelector("#viewer-title");
const viewerCredit = document.querySelector("#viewer-credit");
const viewerMedia = document.querySelector("#viewer-media");
const viewerStatus = document.querySelector("#viewer-status");
const viewerPlaylist = document.querySelector("#viewer-playlist");
const playlistTracks = document.querySelector("#playlist-tracks");
const playlistCount = document.querySelector("#playlist-count");
const playlistPrevious = document.querySelector("#playlist-previous");
const playlistNext = document.querySelector("#playlist-next");
const viewerQuality = document.querySelector("#viewer-quality");
const qualitySelect = document.querySelector("#film-quality");
const hlsMimeType = "application/vnd.apple.mpegurl";
const ultraHdType = 'video/mp4; codecs="hvc1.1.6.L150.B0"';
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let hlsModule;
let stopPlayback;
let stopViewerLight;
let activeEvent;
let activeFilm;
let activeCard;
let flightAnimation;

function showPlaybackError(video, message = "O vídeo não carregou. Feche e tente de novo.") {
  if (!viewer.open || !video.isConnected) return;
  viewerStatus.textContent = message;
  viewerStatus.hidden = false;
}

function startPlayback(video) {
  if (viewer.dataset.transition === "closing") return;
  video.play().catch(() => {
    // Native controls let viewers play manually when the browser requires a fresh tap.
  });
}

async function loadFilm(video, source, autoplay) {
  video.addEventListener("error", () => showPlaybackError(video), { once: true });

  if (video.canPlayType(hlsMimeType)) {
    video.src = source;
    if (autoplay) startPlayback(video);
    return;
  }

  try {
    hlsModule ??= import("./vendor/hls.light.js");
    const { default: Hls } = await hlsModule;
    if (!viewer.open || !video.isConnected) return;
    if (!Hls.isSupported()) {
      showPlaybackError(video, "Este navegador não consegue reproduzir o vídeo.");
      return;
    }

    const player = new Hls({
      enableWorker: false,
      maxBufferLength: 12,
      backBufferLength: 18,
      abrEwmaDefaultEstimate: 2_500_000
    });
    stopPlayback = () => player.destroy();
    player.on(Hls.Events.MANIFEST_PARSED, () => {
      if (autoplay) startPlayback(video);
    });
    player.on(Hls.Events.ERROR, (_event, error) => {
      if (error.fatal) showPlaybackError(video);
    });
    player.loadSource(source);
    player.attachMedia(video);
  } catch {
    hlsModule = undefined;
    showPlaybackError(video);
  }
}

function playFilm(title, source, poster, embedded = false) {
  const slug = new URL(source).pathname.split("/").at(-2);
  const levels = settings.filmQualities?.[slug] ?? [];
  activeFilm = { title, source, poster };
  const device = document.createElement("video");
  const canPlayUltraHd = Boolean(device.canPlayType(ultraHdType)) &&
    (device.canPlayType(hlsMimeType) || window.MediaSource?.isTypeSupported(ultraHdType));
  const options = [];
  if (levels.includes("1080p")) options.push(new Option("1080p", "1080p"));
  if (levels.includes("2160p") && canPlayUltraHd) options.push(new Option("4K", "2160p"));
  qualitySelect.replaceChildren(...options);
  viewerQuality.hidden = options.length === 0;
  qualitySelect.disabled = options.length < 2;
  if (embedded) {
    showEmbeddedFilm(title, source);
  } else {
    showFilm(qualitySelect.value);
  }
}

function showFilm(quality, position) {
  clearPlayback();
  const { title, source, poster } = activeFilm;
  const address = quality ? new URL(`${quality}/index.m3u8`, source).href : source;

  const video = document.createElement("video");
  video.controls = true;
  video.playsInline = true;
  video.preload = "metadata";
  video.poster = poster;
  video.setAttribute("aria-label", title);
  if (position) {
    video.muted = position.muted;
    video.volume = position.volume;
    video.addEventListener("loadedmetadata", () => {
      video.currentTime = Math.min(position.time, video.duration);
    }, { once: true });
  }

  viewerTitle.textContent = title;
  viewerStatus.hidden = true;
  viewerMedia.append(video);
  stopViewerLight = trackViewerLight(video, viewer, reducedMotion);
  void loadFilm(video, address, !position?.paused);
}

function sendToEmbeddedFilm(frame, message) {
  frame.contentWindow?.postMessage(message, new URL(frame.src).origin);
}

function showEmbeddedFilm(title, source) {
  clearPlayback();
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.allow = "autoplay; fullscreen; picture-in-picture";
  frame.src = source;
  frame.addEventListener("load", () => {
    sendToEmbeddedFilm(frame, { type: "aftermovie-quality", quality: qualitySelect.value });
  }, { once: true });
  viewerStatus.hidden = true;
  viewerTitle.textContent = title;
  viewerMedia.append(frame);
  stopViewerLight = () => {
    viewer.style.removeProperty("--live-light-left");
    viewer.style.removeProperty("--live-light-right");
  };
}

window.addEventListener("message", (event) => {
  const frame = viewerMedia.querySelector("iframe");
  if (!frame || !viewer.open || event.source !== frame.contentWindow ||
      event.origin !== new URL(frame.src).origin) return;

  const data = event.data;
  if (data?.type === "aftermovie-light") {
    for (const side of ["left", "right"]) {
      const value = data[side];
      const name = "--live-light-" + side;
      if (typeof value === "string" && /^\d{1,3} \d{1,3} \d{1,3}$/.test(value)) {
        viewer.style.setProperty(name, value);
      } else {
        viewer.style.removeProperty(name);
      }
    }
  } else if (data?.type === "aftermovie-error") {
    viewerStatus.textContent = "O vídeo não carregou. Feche e tente de novo.";
    viewerStatus.hidden = false;
  } else if (data?.type === "aftermovie-close") {
    requestViewerClose();
  }
});

qualitySelect.addEventListener("change", () => {
  const frame = viewerMedia.querySelector("iframe");
  if (frame) {
    viewerStatus.hidden = true;
    sendToEmbeddedFilm(frame, { type: "aftermovie-quality", quality: qualitySelect.value });
    return;
  }
  const current = viewerMedia.querySelector("video");
  if (!current || !activeFilm) return;
  showFilm(qualitySelect.value, {
    time: current.currentTime,
    paused: current.paused && current.readyState >= HTMLMediaElement.HAVE_METADATA,
    muted: current.muted,
    volume: current.volume
  });
});

function selectTrack(track) {
  const tracks = [...playlistTracks.querySelectorAll(".playlist-track")];
  const index = tracks.indexOf(track);
  if (index === -1) return;
  tracks.find((item) => item.hasAttribute("aria-current"))?.removeAttribute("aria-current");
  track.setAttribute("aria-current", "true");
  playlistCount.textContent = `${index + 1} de ${tracks.length}`;
  playlistPrevious.disabled = index === 0;
  playlistNext.disabled = index === tracks.length - 1;

  const strip = playlistTracks.getBoundingClientRect();
  const thumbnail = track.getBoundingClientRect();
  const overflow = thumbnail.right > strip.right - 4
    ? thumbnail.right - strip.right + 4
    : Math.min(0, thumbnail.left - strip.left - 4);
  if (overflow) {
    playlistTracks.scrollBy({
      left: overflow,
      behavior: reducedMotion.matches ? "auto" : "smooth"
    });
  }

  const title = track.querySelector(".playlist-track-title").textContent;
  playFilm(activeEvent + " · " + title, track.href, track.querySelector("img").src);
}

function stepTrack(direction) {
  const tracks = [...playlistTracks.querySelectorAll(".playlist-track")];
  const current = tracks.findIndex((track) => track.hasAttribute("aria-current"));
  const next = tracks[current + direction];
  if (current !== -1 && next) selectTrack(next);
}

playlistPrevious.addEventListener("click", () => stepTrack(-1));
playlistNext.addEventListener("click", () => stepTrack(1));

function canAnimatePoster(rect) {
  return !reducedMotion.matches && typeof flight.animate === "function" &&
    rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
}

function posterKeyframe(rect, objectPosition, borderRadius, opacity, offset) {
  return {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    objectPosition,
    borderRadius,
    opacity,
    offset
  };
}

function clearFlight() {
  flight.hidden = true;
  flightAnimation?.cancel();
  flightAnimation = undefined;
}

function flyPoster(from, to, closing, finish) {
  const poster = activeCard.querySelector("img");
  const crop = getComputedStyle(poster).objectPosition;
  const cardRadius = getComputedStyle(activeCard).borderRadius;
  clearFlight();
  flight.src = poster.currentSrc || poster.src;
  flight.hidden = false;

  const keyframes = closing ? [
    posterKeyframe(from, "50% 50%", "2px", 1, 0),
    posterKeyframe(to, crop, cardRadius, 1, 1)
  ] : [
    posterKeyframe(from, crop, cardRadius, 1, 0),
    posterKeyframe(to, "50% 50%", "2px", 1, .88),
    posterKeyframe(to, "50% 50%", "2px", 0, 1)
  ];
  const animation = flight.animate(keyframes, {
    duration: closing ? 290 : 380,
    easing: closing ? "cubic-bezier(.35, .08, .2, 1)" : "cubic-bezier(.2, .75, .24, 1)",
    fill: "both"
  });
  flightAnimation = animation;
  animation.finished.then(() => {
    if (flightAnimation !== animation) return;
    clearFlight();
    finish();
  }, () => {});
}

function requestViewerClose() {
  if (!viewer.open || viewer.dataset.transition === "closing") return;
  viewerMedia.querySelector("video")?.pause();
  const frame = viewerMedia.querySelector("iframe");
  if (frame) sendToEmbeddedFilm(frame, { type: "aftermovie-pause" });

  const destination = activeCard?.getBoundingClientRect();
  if (!destination || !canAnimatePoster(destination)) {
    viewer.close();
    return;
  }

  const source = flightAnimation ? flight.getBoundingClientRect() : viewerMedia.getBoundingClientRect();
  viewer.dataset.transition = "closing";
  flyPoster(source, destination, true, () => viewer.close());
}

function isModifiedClick(event) {
  return event.metaKey || event.ctrlKey || event.altKey || event.shiftKey;
}

document.querySelectorAll(".gallery .frame").forEach((card) => {
  card.addEventListener("click", (event) => {
    if (isModifiedClick(event) || !viewer.showModal) return;
    event.preventDefault();
    if (viewer.open) return;

    activeCard = card;
    const initialRect = card.getBoundingClientRect();
    const animatePoster = canAnimatePoster(initialRect);
    viewer.dataset.palette = card.dataset.playlist?.replace(/^playlist-/, "") ??
      new URL(card.href).pathname.split("/").at(-2);
    if (animatePoster) viewer.dataset.transition = "opening";
    activeEvent = card.querySelector(".frame-title")?.textContent ?? "";
    const credit = card.querySelector(".project-credit");
    viewerCredit.replaceChildren(credit?.cloneNode(true) ?? "");
    viewerCredit.hidden = !credit;
    const playlist = document.getElementById(card.dataset.playlist);
    if (playlist) {
      playlistTracks.replaceChildren(playlist.content.cloneNode(true));
    } else {
      playlistTracks.replaceChildren();
    }
    viewerPlaylist.hidden = !playlist;
    viewer.classList.toggle("has-playlist", Boolean(playlist));
    viewerTitle.textContent = activeEvent || "Aftermovie";
    viewer.showModal();
    viewerPanel.scrollTop = 0;
    playlistTracks.scrollLeft = 0;

    if (playlist) {
      selectTrack(playlistTracks.querySelector(".playlist-track"));
    } else {
      const title = activeEvent ? "Aftermovie · " + activeEvent : "Aftermovie";
      playFilm(title, card.href, card.querySelector("img").src, card.hasAttribute("data-embed-film"));
    }
    if (animatePoster) {
      flyPoster(initialRect, viewerMedia.getBoundingClientRect(), false, () => {
        delete viewer.dataset.transition;
      });
    }
  });
});

playlistTracks.addEventListener("click", (event) => {
  const track = event.target.closest(".playlist-track");
  if (!track || isModifiedClick(event)) return;
  event.preventDefault();
  if (!track.hasAttribute("aria-current") || !viewerStatus.hidden) selectTrack(track);
});

viewer.addEventListener("click", (event) => {
  if (event.target === viewer) requestViewerClose();
});
viewer.querySelector('form[method="dialog"]').addEventListener("submit", (event) => {
  event.preventDefault();
  requestViewerClose();
});
viewer.addEventListener("cancel", (event) => {
  event.preventDefault();
  requestViewerClose();
});
function clearPlayback() {
  stopViewerLight?.();
  stopViewerLight = undefined;
  stopPlayback?.();
  stopPlayback = undefined;
  const video = viewerMedia.querySelector("video");
  if (video) {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
  viewerMedia.replaceChildren();
}
viewer.addEventListener("close", () => {
  if (viewer.open) return;
  clearFlight();
  clearPlayback();
  delete viewer.dataset.transition;
  activeCard?.focus({ preventScroll: true });
  activeCard = undefined;
});
