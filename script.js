const urlInput = document.getElementById("mediaUrl");
const downloadBtn = document.getElementById("downloadBtn");
const pasteBtn = document.getElementById("pasteBtn");
const resultContainer = document.getElementById("resultContainer");

downloadBtn.addEventListener("click", downloadMedia);

urlInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    downloadMedia();
  }
});

pasteBtn.addEventListener("click", handlePaste);

async function handlePaste() {
  try {
    const text = await navigator.clipboard.readText();

    if (text) {
      urlInput.value = text;
      urlInput.focus();
    }
  } catch (error) {
    urlInput.focus();
    urlInput.select();
    document.execCommand("paste");
  }
}

async function downloadMedia() {
  const url = urlInput.value.trim();

  if (!url) {
    return showError("Masukkan URL TikTok terlebih dahulu");
  }

  if (!url.includes("tiktok.com")) {
    return showError("URL tidak valid. Gunakan link dari TikTok");
  }

  setLoadingState(true);

  resultContainer.innerHTML = `
    <div class="loading">
      Menganalisis URL TikTok...
    </div>
  `;

  resultContainer.classList.add("active");

  try {
    const response = await fetch(
      `/api/tiktok?url=${encodeURIComponent(url)}`
    );

    const data = await response.json();

    if (!data.status) {
      showError(data.message || "Gagal memproses video.");
      return;
    }

    buildResult(data);

  } catch (error) {
    console.error(error);
    showError("Gagal terhubung ke server. Coba lagi nanti.");
  } finally {
    setLoadingState(false);
  }
}

function buildResult(data) {
  if (data.isSlide && data.imageUrls?.length) {
    showSlideResult(data);
    return;
  }

  if (data.videoId) {
    showVideoResult(data);
    return;
  }

  showError("Tidak ada media yang ditemukan.");
}

function showSlideResult(data) {
  const imagesHTML = data.imageUrls
    .map((imageUrl, index) => {
      const imageNumber = index + 1;

      return `
        <div class="slide-image-container">
          <img
            src="${escapeHtml(imageUrl)}"
            alt="Slide image ${imageNumber}"
            loading="lazy"
            referrerpolicy="no-referrer"
            onerror="this.style.display='none'; this.nextElementSibling.style.display='block';"
          >

          <p class="error-msg" style="display:none;">
            Gagal memuat preview.
            <a
              href="${escapeHtml(imageUrl)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              Buka di tab baru
            </a>
          </p>

          <button
            class="download-link"
            onclick="downloadImageDirect(
              '${escapeHtml(imageUrl)}',
              'tiktok-slide-${imageNumber}.jpg'
            )"
          >
            Download Image ${imageNumber}
          </button>
        </div>
      `;
    })
    .join("");

  const audioHTML = data.audioId
    ? `
      <hr class="slide-divider">

      <a
        href="/api/tiktok?action=download&id=${encodeURIComponent(data.audioId)}&filename=tiktok.mp3"
        class="download-option-btn audio-btn"
      >
        Download MP3 Audio
      </a>
    `
    : "";

  resultContainer.innerHTML = `
    <div class="media-preview">

      <div class="platform-header">
        <span>Slideshow TikTok</span>
      </div>

      ${
        data.author
          ? `<div class="author-name">Author: ${escapeHtml(data.author)}</div>`
          : ""
      }

      ${
        data.description
          ? `<div class="video-desc">${escapeHtml(data.description)}</div>`
          : ""
      }

      ${imagesHTML}

      ${audioHTML}

    </div>
  `;
}

async function downloadImageDirect(url, filename) {
  const button = window.event?.target;
  const originalText = button?.innerHTML || "Download";

  try {
    if (button) {
      button.disabled = true;
      button.innerHTML = `
        <span class="spinner"></span>
        Downloading...
      `;
    }

    const response = await fetch(url, {
      headers: {
        Referer: "https://www.tiktok.com/"
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const blob = await response.blob();

    const objectUrl = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = objectUrl;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(objectUrl);

  } catch (error) {
    console.error("Download error:", error);

    window.open(url, "_blank");

    if (button) {
      button.innerHTML = "Opened in new tab";
    }

  } finally {
    if (button) {
      button.disabled = false;

      setTimeout(() => {
        button.innerHTML = originalText;
      }, 1500);
    }
  }
}

function showVideoResult(data) {
  const videoUrl =
    `/api/tiktok?action=download&id=${encodeURIComponent(data.videoId)}&filename=tiktok.mp4`;

  const audioUrl = data.audioId
    ? `/api/tiktok?action=download&id=${encodeURIComponent(data.audioId)}&filename=tiktok.mp3`
    : null;

  resultContainer.innerHTML = `
    <div class="media-preview">

      <div class="platform-header">
        <span>Video TikTok</span>
      </div>

      ${
        data.author
          ? `<div class="author-name">Author: ${escapeHtml(data.author)}</div>`
          : ""
      }

      ${
        data.description
          ? `<div class="video-desc">${escapeHtml(data.description)}</div>`
          : ""
      }

      <div class="thumbnail-container">

        <div class="video-preview-loading">
          <div class="preview-spinner"></div>
          <p class="preview-loading-text">Loading preview...</p>
        </div>

        <video
          src="${videoUrl}"
          muted
          autoplay
          loop
          playsinline
          preload="auto"
          controls
          controlsList="nodownload nofullscreen noremoteplayback"
          disablePictureInPicture
        ></video>

      </div>

      <div class="download-options">

        <a href="${videoUrl}" class="download-option-btn">
          Download MP4 (Without Watermark)
        </a>

        ${
          audioUrl
            ? `
              <a href="${audioUrl}" class="download-option-btn">
                Download MP3 Audio
              </a>
            `
            : ""
        }

      </div>

    </div>
  `;

  initVideoPreview();
}

function initVideoPreview() {
  const video = resultContainer.querySelector("video");
  const loading = resultContainer.querySelector(".video-preview-loading");
  const container = resultContainer.querySelector(".thumbnail-container");

  if (!video || !loading || !container) return;

  video.addEventListener("loadedmetadata", () => {
    const isLandscape = video.videoWidth > video.videoHeight;

    container.classList.toggle("landscape", isLandscape);
    container.classList.toggle("portrait", !isLandscape);
  });

  const hideLoading = () => {
    loading.style.display = "none";
  };

  const showLoading = () => {
    loading.style.display = "flex";
  };

  video.addEventListener("loadeddata", hideLoading);
  video.addEventListener("canplay", hideLoading);
  video.addEventListener("playing", hideLoading);
  video.addEventListener("error", hideLoading);

  video.addEventListener("waiting", showLoading);
}

function showError(message) {
  resultContainer.innerHTML = `
    <div class="error-msg">
      ${escapeHtml(message)}
    </div>
  `;

  resultContainer.classList.add("active");
}

function setLoadingState(isLoading) {
  downloadBtn.disabled = isLoading;

  downloadBtn.innerHTML = isLoading
    ? `
      <span class="spinner"></span>
      <span>Memproses...</span>
    `
    : `<span>Download</span>`;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}