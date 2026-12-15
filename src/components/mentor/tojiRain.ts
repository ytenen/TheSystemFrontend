/** Rain and courtyard splashes adapted from the supplied Toji prototype.
 * Coordinates stay normalized to the original 1671×941 art.
 */
export function startRainMotion(canvas: HTMLCanvasElement): () => void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return () => {};
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0, height = 0, raf = 0, last = 0;
    let running = false;
    let seed = 72439;
    const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const drops = Array.from({ length: 205 }, (_, i) => {
        const depth = i < 95 ? 0 : i < 175 ? 1 : 2;
        return {
            x: random() * 1.12 - 0.05, y: random() * 1.15 - 0.1,
            depth, speed: (0.32 + depth * 0.30) * (0.75 + random() * 0.5),
            length: (0.012 + depth * 0.011) * (0.65 + random() * 0.65),
            alpha: (0.12 + depth * 0.09) * (0.65 + random() * 0.65),
        };
    });
    const splashes = Array.from({ length: 19 }, () => ({
        x: 0.69 + random() * 0.30, y: 0.815 + random() * 0.18,
        time: -random() * 3, duration: 0.24 + random() * 0.23,
        gap: 0.5 + random() * 2.8, size: 0.002 + random() * 0.0035,
    }));
    const resize = () => {
        const rect = canvas.getBoundingClientRect();
        width = rect.width;
        height = rect.height;
        // Bound backing-store cost even on high-DPI/ultrawide screens.
        const dpr = Math.min(window.devicePixelRatio || 1, 2, 2560 / Math.max(width, 1), 1440 / Math.max(height, 1));
        canvas.width = Math.max(1, Math.round(width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const observer = new ResizeObserver(resize);
    const paint = (now: number) => {
        if (!running) return;
        raf = requestAnimationFrame(paint);
        // Cap decorative work near 30 FPS, preserving time-based speed.
        if (last && now - last < 32) return;
        const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
        last = now;
        if (width <= 0 || height <= 0) return;
        ctx.clearRect(0, 0, width, height);
        const unit = Math.max(0.5, width / 1671);
        ctx.lineCap = "round";
        for (const d of drops) {
            d.y += d.speed * dt;
            d.x -= d.speed * dt * 0.075;
            if (d.y > 1.09 || d.x < -0.07) {
                d.y = -0.04 - random() * 0.16;
                d.x = random() * 1.16;
            }
            const x = d.x * width, y = d.y * height, length = d.length * height;
            const face = d.x > 0.14 && d.x < 0.30 && d.y > 0.11 && d.y < 0.36;
            const a = d.alpha * (face ? 0.52 : 1);
            const tailX = x + length * (width / Math.max(height, 1)) * 0.075;
            const gradient = ctx.createLinearGradient(tailX, y - length, x, y);
            gradient.addColorStop(0, "rgba(167,190,222,0)");
            gradient.addColorStop(0.62, `rgba(174,199,229,${a * 0.63})`);
            gradient.addColorStop(1, `rgba(211,226,245,${a})`);
            ctx.strokeStyle = gradient;
            ctx.lineWidth = (0.65 + d.depth * 0.60) * unit;
            ctx.beginPath();
            ctx.moveTo(tailX, y - length);
            ctx.lineTo(x, y);
            ctx.stroke();
        }
        for (const s of splashes) {
            s.time += dt;
            if (s.time >= s.duration) {
                s.time = -s.gap;
                s.x = 0.69 + random() * 0.30;
                s.y = 0.815 + random() * 0.18;
            }
            if (s.time < 0) continue;
            const p = s.time / s.duration;
            const x = s.x * width, y = s.y * height;
            const r = (0.3 + p * 1.5) * s.size * width;
            ctx.strokeStyle = `rgba(175,203,233,${0.27 * (1 - p)})`;
            ctx.lineWidth = Math.max(0.45, unit * 0.65);
            ctx.beginPath();
            ctx.ellipse(x, y, r, r * 0.19, 0, 0, Math.PI * 2);
            ctx.stroke();
            const rise = Math.sin(p * Math.PI) * s.size * height * 1.8;
            ctx.fillStyle = `rgba(205,224,246,${0.37 * (1 - p)})`;
            for (let k = -1; k <= 1; k += 2) {
                ctx.beginPath();
                ctx.arc(x + k * r * p * 0.65, y - rise, Math.max(0.4, unit * 0.75), 0, Math.PI * 2);
                ctx.fill();
            }
        }
    };
    const sync = () => {
        const shouldRun = !media.matches && !document.hidden;
        if (shouldRun === running) return;
        running = shouldRun;
        cancelAnimationFrame(raf);
        last = 0;
        if (running) {
            resize();
            raf = requestAnimationFrame(paint);
        } else {
            ctx.clearRect(0, 0, width, height);
        }
    };
    observer.observe(canvas);
    media.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
        running = false;
        cancelAnimationFrame(raf);
        observer.disconnect();
        media.removeEventListener("change", sync);
        document.removeEventListener("visibilitychange", sync);
        ctx.clearRect(0, 0, width, height);
    };
}
