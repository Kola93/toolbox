export function navigate(path: string) {
  window.location.hash = path;
}

export function currentPath(): string {
  return window.location.hash.slice(1) || '/';
}

export function goBack(fallback = '/') {
  if (window.history.length > 1) window.history.back();
  else navigate(fallback);
}
