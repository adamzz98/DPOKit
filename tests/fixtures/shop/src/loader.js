// Loads whatever tracker the admin configured in the database.
export function loadTracker(src) {
  const el = document.createElement('script');
  el.src = src;
  document.head.appendChild(el);
  localStorage.setItem('tracker_loaded', '1');
}
