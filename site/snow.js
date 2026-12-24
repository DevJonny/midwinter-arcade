// Slow snow in front of the house. None of it for people who ask for less motion.
(() => {
  const c = document.getElementById('snow'), g = c.getContext('2d');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return c.remove();
  let w, h, flakes = [], last = 0;
  const size = () => {
    const d = Math.min(2, devicePixelRatio || 1); w = innerWidth; h = innerHeight; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
    flakes = Array.from({ length: Math.min(90, w * h / 11000 | 0) }, () => ({ x: Math.random() * w, y: Math.random() * h, r: .8 + Math.random() * 1.8, p: Math.random() * 6 }));
  };
  const fall = t => {
    requestAnimationFrame(fall); const dt = Math.min(.05, (t - last) / 1000); last = t;
    g.clearRect(0, 0, w, h); g.fillStyle = '#edf3fcb0'; g.beginPath();
    for (const f of flakes) {
      f.y += f.r * 16 * dt; f.x += Math.sin(t / 1900 + f.p) * 9 * dt; if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      g.moveTo(f.x + f.r, f.y); g.arc(f.x, f.y, f.r, 0, 7);
    }
    g.fill();
  };
  addEventListener('resize', size); size(); requestAnimationFrame(fall);
})();
