type PreviewKind = 'image' | 'video';
type PreviewEntry = { visible: boolean; active: boolean; update: (active: boolean) => void };

const entries = new Map<Element, PreviewEntry>();
const videoElements = new Set<PreviewEntry>();
let imageObserver: IntersectionObserver | undefined;
let videoObserver: IntersectionObserver | undefined;
let videoTimer: ReturnType<typeof setTimeout> | undefined;
let scrolling = false;
const videoDelay = 500;

function setActive(entry: PreviewEntry, active: boolean) {
  if (entry.active === active) return;
  entry.active = active;
  entry.update(active);
}

function resumeVideos() {
  videoTimer = undefined;
  scrolling = false;
  if (document.hidden) return;
  for (const entry of videoElements) {
    if (entry.visible) setActive(entry, true);
  }
}

function scheduleVideos() {
  if (videoTimer !== undefined) clearTimeout(videoTimer);
  videoTimer = setTimeout(resumeVideos, videoDelay);
}

function suspendVideos() {
  for (const entry of videoElements) setActive(entry, false);
}

function onScroll() {
  if (!scrolling) {
    scrolling = true;
    suspendVideos();
  }
  scheduleVideos();
}

function onVisibilityChange() {
  if (document.hidden) {
    if (videoTimer !== undefined) clearTimeout(videoTimer);
    videoTimer = undefined;
    suspendVideos();
  } else {
    scheduleVideos();
  }
}

function ensureObservers() {
  if (imageObserver) return;
  imageObserver = new IntersectionObserver((changes) => {
    for (const change of changes) {
      const entry = entries.get(change.target);
      if (entry) setActive(entry, change.isIntersecting);
    }
  }, { rootMargin: '400px 0px' });
  videoObserver = new IntersectionObserver((changes) => {
    for (const change of changes) {
      const entry = entries.get(change.target);
      if (!entry) continue;
      entry.visible = change.isIntersecting;
      if (!entry.visible) setActive(entry, false);
      else if (!scrolling && !document.hidden && videoTimer === undefined) scheduleVideos();
    }
  });
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
}

export function observePreview(element: Element, kind: PreviewKind, update: (active: boolean) => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    update(true);
    return () => {};
  }
  ensureObservers();
  const entry: PreviewEntry = { visible: false, active: false, update };
  entries.set(element, entry);
  if (kind === 'video') videoElements.add(entry);
  const observer = kind === 'video' ? videoObserver : imageObserver;
  observer?.observe(element);
  return () => {
    observer?.unobserve(element);
    entries.delete(element);
    videoElements.delete(entry);
    if (!entries.size) {
      imageObserver?.disconnect();
      videoObserver?.disconnect();
      imageObserver = undefined;
      videoObserver = undefined;
      if (videoTimer !== undefined) clearTimeout(videoTimer);
      videoTimer = undefined;
      scrolling = false;
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };
}
