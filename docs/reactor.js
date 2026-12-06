function createReactor(canvas) {
  const ctx = canvas.getContext('2d');
  const tau = 2 * Math.PI;
  const dots = Array.from({ length: 190 }, () => ({
    x: Math.random() - 0.5,
    y: Math.random() - 0.5,
    phase: Math.random() * tau,
  }));
  let width,
    height,
    hue,
    fps,
    frame,
    last = 0,
    startup = 0;

  function draw(now) {
    const t = fps ? now / 1000 : 0;
    const progress = startup ? Math.min(1, (now - startup) / 2200) : 1;
    const r = height / 2.95;
    const light = (level, alpha = 1) => 'hsl(' + hue + ' 100% ' + level + '% / ' + alpha + ')';
    ctx.clearRect(-width / 2, -height / 2, width, height);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const dot of dots) {
      const wave = Math.sin(t + dot.phase);
      ctx.fillStyle = light(65, 0.25 + wave * 0.22);
      ctx.fillRect(dot.x * width, dot.y * height * 0.84 + wave * 6, 1.35, 1.35);
    }
    ctx.scale(r, r);
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.35);
    halo.addColorStop(0, light(50, 0.29));
    halo.addColorStop(0.35, light(45, 0.12));
    halo.addColorStop(0.69, light(46, 0.065));
    halo.addColorStop(1, light(40, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(-1.4, -1.4, 2.8, 2.8);
    function arc(radius, weight, alpha, start = 0, extent = tau, brightness = 60) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, start, start + extent);
      ctx.strokeStyle = light(brightness, alpha);
      ctx.lineWidth = weight;
      ctx.stroke();
    }
    for (const direction of [-1, 1]) {
      ctx.save();
      ctx.scale(direction, 1);
      const beam = ctx.createLinearGradient(0.4, 0, 2.8, 0);
      beam.addColorStop(0, light(72, 0.03));
      beam.addColorStop(0.3, light(68, 0.54));
      beam.addColorStop(1, light(50, 0));
      ctx.fillStyle = beam;
      ctx.fillRect(0.44, -0.002, 2.5, 0.004);
      for (let i = 0; i < 32; i++) {
        const h = (i % 4 ? 0.012 : 0.036) * (1 - i / 35);
        ctx.fillRect(1.12 + i * 0.047, -h, 0.004, h * 2);
      }
      ctx.restore();
    }
    ctx.rotate((1 - progress) * 2);
    for (const [radius, speed, count, thickness, fraction, strength] of [
      [1.01, 0.045, 120, 0.026, 0.08, 0.5],
      [0.951, -0.09, 4, 0.008, 0.74, 0.75],
      [0.89, 0.08, 64, 0.045, 0.81, 0.22],
      [0.835, -0.17, 12, 0.011, 0.88, 0.72],
      [0.756, 0.13, 3, 0.035, 0.65, 0.64],
      [0.679, -0.13, 100, 0.051, 0.58, 0.35],
      [0.572, 0.24, 6, 0.012, 0.86, 0.97],
      [0.511, -0.26, 36, 0.028, 0.81, 0.56],
      [0.422, 0.04, 1, 0.008, 1, 0.95],
    ]) {
      const stage = Math.min(1, Math.max(0, progress * 2.1 - radius));
      if (!stage) continue;
      ctx.save();
      ctx.scale(1.6 - 0.6 * stage, 1.6 - 0.6 * stage);
      ctx.globalAlpha = stage;
      arc(radius - thickness, 0.004, 0.28);
      ctx.rotate(t * speed + radius * 4);
      const step = tau / count;
      for (let i = 0; i < count; i++) {
        arc(radius, thickness, strength, i * step, fraction * step, i % 5 === 0 ? 77 : 58);
        if (count <= 12) {
          arc(radius, thickness * 2.6, 0.09, i * step, fraction * step);
          arc(radius + 0.026, 0.007, 0.8, i * step, 0.065, 84);
        }
      }
      ctx.restore();
    }
    const pulse = (t * 0.26) % 1;
    arc(0.43 + pulse * 0.65, 0.008, (1 - pulse) * 0.38);
    ctx.rotate(t * 0.5);
    for (let i = 0; i < 48; i++) arc(0.788, 0.35, ((0.003 * i) / 48) * 5, -i * 0.013, 0.014);
    for (let i = 0; i < 3; i++) {
      ctx.rotate(tau / 3);
      ctx.shadowBlur = 14;
      ctx.shadowColor = light(59);
      arc(0.954, 0.017, 0.95, 0, 0.16, 84);
      arc(0.754, 0.03, 0.9, 0.54, 0.07, 87);
    }
    ctx.restore();
  }

  function tick(now) {
    if (now - last >= 1000 / fps - 1) {
      draw(now);
      last = now;
    }
    if (fps && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    const scale = Math.min(devicePixelRatio, fps > 30 ? 2 : 1.5);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
    draw(performance.now());
    if (fps) frame = requestAnimationFrame(tick);
  }
  new ResizeObserver(refresh).observe(canvas);
  document.addEventListener('visibilitychange', refresh);
  return (color, rate, start = 0) => {
    hue = color;
    fps = rate;
    startup = start;
    refresh();
  };
}
