const form = document.querySelector("#stream-form");
const input = document.querySelector("#stream-url");
const video = document.querySelector("#video");
const placeholder = document.querySelector("#video-placeholder");
const statusEl = document.querySelector("#player-status");
const shareInput = document.querySelector("#share-url");
const copyButton = document.querySelector("#copy-share");
const protocolResult = document.querySelector("#protocol-result");
const strategyResult = document.querySelector("#strategy-result");
const browserPath = document.querySelector("#browser-path");
const riskResult = document.querySelector("#risk-result");
const notesList = document.querySelector("#notes-list");
const capabilityGrid = document.querySelector("#capability-grid");
const heroProtocol = document.querySelector("#hero-protocol");

let hlsInstance;
let mpegtsPlayer;

const capabilities = detectCapabilities();
renderCapabilities(capabilities);
setShareUrl("");

const params = new URLSearchParams(window.location.search);
const initialUrl = params.get("url");
if (initialUrl) {
  input.value = initialUrl;
  runTest(initialUrl);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  runTest(input.value.trim());
});

document.querySelectorAll("[data-sample]").forEach((button) => {
  button.addEventListener("click", () => {
    const sample = button.getAttribute("data-sample") || "";
    input.value = sample;
    runTest(sample);
  });
});

copyButton.addEventListener("click", async () => {
  if (!shareInput.value) return;
  await navigator.clipboard.writeText(shareInput.value);
  copyButton.textContent = "Copied";
  window.setTimeout(() => {
    copyButton.textContent = "Copy";
  }, 1400);
});

video.addEventListener("playing", () => {
  setStatus("Playback started in the browser.");
  placeholder.classList.add("hidden");
});

video.addEventListener("error", () => {
  const message = video.error ? `HTML video error code ${video.error.code}` : "HTML video playback error";
  setStatus(`${message}. Check CORS, MIME type, network access and codec support.`);
});

function runTest(rawUrl) {
  cleanupPlayers();
  setShareUrl(rawUrl);

  const result = classifyUrl(rawUrl);
  renderResult(result);

  if (!result.valid) {
    resetVideo();
    setStatus("Enter a complete stream URL including a protocol such as https://, wss://, rtsp:// or rtmp://.");
    return;
  }

  if (result.diagnosisOnly) {
    resetVideo();
    setStatus(`${result.label} is a diagnosis-only path in browsers. Use a server-side gateway for playback.`);
    return;
  }

  placeholder.classList.add("hidden");
  setStatus(`Preparing ${result.label} playback...`);

  if (result.kind === "hls") {
    playHls(result.url);
    return;
  }

  if (result.kind === "flv") {
    playFlv(result.url, result.transport);
    return;
  }

  video.src = result.url;
  video.load();
  video.play().catch((error) => {
    setStatus(`Autoplay or playback failed: ${error.message}`);
  });
}

function classifyUrl(rawUrl) {
  if (!rawUrl) {
    return {
      valid: false,
      label: "Unknown",
      strategy: "Diagnosis only",
      risk: "No URL entered",
      notes: ["Paste a stream URL to begin."],
    };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      valid: false,
      label: "Invalid URL",
      strategy: "Diagnosis only",
      risk: "Invalid URL format",
      notes: ["Include a protocol prefix such as https://, wss://, rtsp:// or rtmp://."],
    };
  }

  const protocol = parsed.protocol.replace(":", "").toLowerCase();
  const pathname = parsed.pathname.toLowerCase();
  const extension = pathname.split(".").pop() || "";
  const isPrivate = isPrivateHost(parsed.hostname);

  const base = {
    valid: true,
    url: parsed.toString(),
    transport: protocol,
    notes: [],
  };

  if (protocol === "rtsp") {
    return {
      ...base,
      kind: "rtsp",
      label: "RTSP",
      strategy: "Convert to WebRTC, HLS or FLV",
      browser: "Not directly playable",
      risk: isPrivate ? "Private network source" : "Requires server conversion",
      diagnosisOnly: true,
      notes: [
        "Browsers do not expose a native RTSP/RTP playback stack.",
        "Deploy a gateway where it can reach the camera, then output WHEP/WebRTC, HLS, HTTP-FLV or WS-FLV.",
        isPrivate
          ? "This host looks private, so a public web page usually cannot reach it directly."
          : "If this is an internet-reachable RTSP source, it still needs a conversion layer for browser playback.",
      ],
    };
  }

  if (protocol === "rtmp") {
    return {
      ...base,
      kind: "rtmp",
      label: "RTMP",
      strategy: "Ingest and convert",
      browser: "Not directly playable",
      risk: "Flash-era playback protocol",
      diagnosisOnly: true,
      notes: [
        "Modern browsers cannot directly play RTMP.",
        "Use RTMP as ingest, then publish HLS, HTTP-FLV, WS-FLV or WebRTC for viewers.",
      ],
    };
  }

  if (protocol === "srt") {
    return {
      ...base,
      kind: "srt",
      label: "SRT",
      strategy: "Ingest and convert",
      browser: "Not directly playable",
      risk: "Transport protocol, not a browser playback URL",
      diagnosisOnly: true,
      notes: [
        "SRT is useful for reliable contribution over unstable networks.",
        "A server must ingest SRT and output a browser playback format.",
      ],
    };
  }

  if (extension === "m3u8" || pathname.includes(".m3u8")) {
    return {
      ...base,
      kind: "hls",
      label: "HLS / m3u8",
      strategy: capabilities.nativeHls ? "Native HLS" : "hls.js with MSE",
      browser: capabilities.nativeHls || capabilities.mse ? "Can attempt playback" : "MSE unavailable",
      risk: protocol === "http" && location.protocol === "https:" ? "Mixed content risk" : "Check CORS and segments",
      notes: [
        "HLS playback depends on playlist access, segment access, MIME type, CORS and codec support.",
        capabilities.nativeHls
          ? "This browser reports native HLS support."
          : "This browser will use hls.js if Media Source Extensions are available.",
      ],
    };
  }

  if (extension === "flv" || pathname.includes(".flv")) {
    return {
      ...base,
      kind: "flv",
      label: protocol.startsWith("ws") ? "WS-FLV" : "HTTP-FLV",
      strategy: "mpegts.js with MSE",
      browser: capabilities.mse ? "Can attempt playback" : "MSE unavailable",
      risk: protocol === "ws" && location.protocol === "https:" ? "Mixed content risk" : "Origin must allow streaming",
      notes: [
        "FLV is not native HTML video. It requires an MSE player such as mpegts.js.",
        "For public pages over HTTPS, use https:// or wss:// stream URLs.",
      ],
    };
  }

  if (["mp4", "m4v", "mov"].includes(extension)) {
    return {
      ...base,
      kind: "file",
      label: "MP4 / ISO BMFF",
      strategy: "Native video element",
      browser: capabilities.h264 || capabilities.hevc ? "Can attempt playback" : "Codec support uncertain",
      risk: "Check H.264/AAC or HEVC device support",
      notes: [
        "MP4 playback depends on the actual codec, not only the file extension.",
        "H.264/AAC is the safest public web baseline. HEVC/H.265 varies by browser and operating system.",
      ],
    };
  }

  if (["webm", "ogg", "ogv"].includes(extension)) {
    return {
      ...base,
      kind: "file",
      label: extension.toUpperCase(),
      strategy: "Native video element",
      browser: "Can attempt playback",
      risk: "Check browser codec support",
      notes: [
        "Native playback depends on the container and encoded audio/video tracks.",
        "If playback fails, verify CORS, Range requests, MIME type and codec support.",
      ],
    };
  }

  return {
    ...base,
    kind: "file",
    label: `${protocol.toUpperCase()} media URL`,
    strategy: "Native video attempt",
    browser: "Can attempt playback",
    risk: "Unknown container or extension",
    notes: [
      "The URL does not expose a recognized streaming extension.",
      "The browser will try native video playback, but MIME type, Range support and codec support decide the result.",
    ],
  };
}

function playHls(url) {
  if (video.canPlayType("application/vnd.apple.mpegurl")) {
    video.src = url;
    video.load();
    video.play().catch((error) => setStatus(`Autoplay or playback failed: ${error.message}`));
    return;
  }

  if (window.Hls && window.Hls.isSupported()) {
    hlsInstance = new window.Hls({
      enableWorker: true,
      lowLatencyMode: true,
    });
    hlsInstance.on(window.Hls.Events.ERROR, (_event, data) => {
      setStatus(`hls.js ${data.type}: ${data.details}. Check CORS, MIME type and segment access.`);
    });
    hlsInstance.loadSource(url);
    hlsInstance.attachMedia(video);
    hlsInstance.on(window.Hls.Events.MANIFEST_PARSED, () => {
      video.play().catch((error) => setStatus(`Autoplay or playback failed: ${error.message}`));
    });
    return;
  }

  resetVideo();
  setStatus("This browser does not report native HLS or hls.js MSE support.");
}

function playFlv(url, transport) {
  if (!window.mpegts || !window.mpegts.isSupported()) {
    resetVideo();
    setStatus("mpegts.js or Media Source Extensions are not available in this browser.");
    return;
  }

  try {
    mpegtsPlayer = window.mpegts.createPlayer(
      {
        type: "flv",
        url,
        isLive: true,
      },
      {
        enableWorker: true,
        enableStashBuffer: false,
        liveBufferLatencyChasing: true,
      },
    );
    mpegtsPlayer.on(window.mpegts.Events.ERROR, (type, detail) => {
      setStatus(`mpegts.js ${type}: ${detail}. Check ${transport.toUpperCase()} access, CORS and FLV codecs.`);
    });
    mpegtsPlayer.attachMediaElement(video);
    mpegtsPlayer.load();
    mpegtsPlayer.play?.();
  } catch (error) {
    resetVideo();
    setStatus(`FLV playback setup failed: ${error.message}`);
  }
}

function renderResult(result) {
  protocolResult.textContent = result.label;
  strategyResult.textContent = result.strategy;
  browserPath.textContent = result.browser || "Not tested";
  riskResult.textContent = result.risk;
  heroProtocol.textContent = result.label;

  notesList.innerHTML = "";
  result.notes.forEach((note) => {
    const item = document.createElement("li");
    item.textContent = note;
    notesList.appendChild(item);
  });
}

function detectCapabilities() {
  const testVideo = document.createElement("video");
  return {
    mse: Boolean(window.MediaSource || window.ManagedMediaSource),
    managedMse: Boolean(window.ManagedMediaSource),
    webCodecs: "VideoDecoder" in window,
    webRtc: "RTCPeerConnection" in window,
    nativeHls: Boolean(testVideo.canPlayType("application/vnd.apple.mpegurl")),
    h264: testVideo.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') || "unknown",
    hevc:
      testVideo.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0, mp4a.40.2"') ||
      testVideo.canPlayType('video/mp4; codecs="hev1.1.6.L93.B0, mp4a.40.2"') ||
      "unknown",
    aac: testVideo.canPlayType('audio/mp4; codecs="mp4a.40.2"') || "unknown",
    webm: testVideo.canPlayType('video/webm; codecs="vp9, opus"') || "unknown",
  };
}

function renderCapabilities(data) {
  const rows = [
    ["MSE", data.mse],
    ["Managed MSE", data.managedMse],
    ["WebCodecs", data.webCodecs],
    ["WebRTC", data.webRtc],
    ["Native HLS", data.nativeHls],
    ["H.264", data.h264],
    ["H.265 / HEVC", data.hevc],
    ["AAC", data.aac],
    ["WebM VP9", data.webm],
  ];

  capabilityGrid.innerHTML = "";
  rows.forEach(([label, value]) => {
    const card = document.createElement("div");
    card.className = "capability";
    const valueText = typeof value === "boolean" ? (value ? "yes" : "no") : value || "unknown";
    card.innerHTML = `<span>${label}</span><strong>${valueText}</strong>`;
    capabilityGrid.appendChild(card);
  });
}

function setShareUrl(rawUrl) {
  const pageUrl = new URL(window.location.href);
  if (rawUrl) {
    pageUrl.searchParams.set("url", rawUrl);
  } else {
    pageUrl.searchParams.delete("url");
  }
  shareInput.value = pageUrl.toString();
  if (rawUrl) {
    window.history.replaceState(null, "", pageUrl.toString());
  }
}

function resetVideo() {
  cleanupPlayers();
  video.removeAttribute("src");
  video.load();
  placeholder.classList.remove("hidden");
}

function cleanupPlayers() {
  if (hlsInstance) {
    hlsInstance.destroy();
    hlsInstance = undefined;
  }
  if (mpegtsPlayer) {
    mpegtsPlayer.destroy();
    mpegtsPlayer = undefined;
  }
}

function setStatus(message) {
  statusEl.textContent = message;
}

function isPrivateHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  );
}
