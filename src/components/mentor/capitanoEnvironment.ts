// Decorative local canvas motion ported from the supplied Wide Hall prototype.
const W = 1672, H = 941;
interface Region {
    x: number; y: number; w: number; h: number;
    kind: "flag" | "fire"; phase: number;
    cx?: number; cy?: number; rx?: number; ry?: number;
}
const regions: Region[] = [
    {
        "x": 609,
        "y": 0,
        "w": 167,
        "h": 461,
        "kind": "flag",
        "phase": 0
    },
    {
        "x": 814,
        "y": 250,
        "w": 66,
        "h": 238,
        "kind": "flag",
        "phase": 1.1
    },
    {
        "x": 984,
        "y": 355,
        "w": 56,
        "h": 170,
        "kind": "flag",
        "phase": 2.1
    },
    {
        "x": 1137,
        "y": 405,
        "w": 49,
        "h": 127,
        "kind": "flag",
        "phase": 1.8
    },
    {
        "x": 1444,
        "y": 373,
        "w": 55,
        "h": 153,
        "kind": "flag",
        "phase": 3.8
    },
    {
        "x": 1587,
        "y": 210,
        "w": 85,
        "h": 248,
        "kind": "flag",
        "phase": 2.7
    },
    {
        "x": 862,
        "y": 438,
        "w": 101,
        "h": 97,
        "kind": "fire",
        "phase": 0.0,
        "cx": 51,
        "cy": 49,
        "rx": 46,
        "ry": 44
    },
    {
        "x": 1015,
        "y": 483,
        "w": 77,
        "h": 81,
        "kind": "fire",
        "phase": 1.73,
        "cx": 38,
        "cy": 40,
        "rx": 33,
        "ry": 35
    },
    {
        "x": 1142,
        "y": 526,
        "w": 51,
        "h": 57,
        "kind": "fire",
        "phase": 3.46,
        "cx": 26,
        "cy": 29,
        "rx": 20,
        "ry": 23
    },
    {
        "x": 1198,
        "y": 451,
        "w": 49,
        "h": 53,
        "kind": "fire",
        "phase": 5.19,
        "cx": 25,
        "cy": 27,
        "rx": 19,
        "ry": 21
    },
    {
        "x": 1376,
        "y": 433,
        "w": 37,
        "h": 43,
        "kind": "fire",
        "phase": 6.92,
        "cx": 18,
        "cy": 21,
        "rx": 13,
        "ry": 16
    },
    {
        "x": 1416,
        "y": 507,
        "w": 67,
        "h": 73,
        "kind": "fire",
        "phase": 8.65,
        "cx": 34,
        "cy": 37,
        "rx": 28,
        "ry": 31
    },
    {
        "x": 1571,
        "y": 430,
        "w": 99,
        "h": 105,
        "kind": "fire",
        "phase": 10.38,
        "cx": 49,
        "cy": 53,
        "rx": 45,
        "ry": 48
    },
    {
        "x": 1542,
        "y": 610,
        "w": 71,
        "h": 71,
        "kind": "fire",
        "phase": 12.11,
        "cx": 36,
        "cy": 36,
        "rx": 30,
        "ry": 30
    },
    {
        "x": 1450,
        "y": 634,
        "w": 34,
        "h": 41,
        "kind": "fire",
        "phase": 13.84,
        "cx": 17,
        "cy": 20,
        "rx": 12,
        "ry": 15
    },
    {
        "x": 1059,
        "y": 624,
        "w": 47,
        "h": 53,
        "kind": "fire",
        "phase": 15.57,
        "cx": 24,
        "cy": 26,
        "rx": 18,
        "ry": 21
    },
    {
        "x": 950,
        "y": 626,
        "w": 45,
        "h": 51,
        "kind": "fire",
        "phase": 17.3,
        "cx": 22,
        "cy": 25,
        "rx": 17,
        "ry": 20
    }
];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (v: number) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
/** Attach only decorative motion; cleanup also restores the original art. */
export function startEnvironmentMotion(image: HTMLImageElement, layer: HTMLDivElement) {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let stopped = false;
    let disposePatches: () => void = () => { };
    const start = () => {
        cancelAnimationFrame(raf);
        disposePatches();
        if (stopped || reduced.matches || !image.complete || image.naturalWidth !== W || image.naturalHeight !== H)
            return;
        const patches = regions.map(r => {
            const canvas = document.createElement("canvas");
            canvas.width = r.w;
            canvas.height = r.h;
            canvas.style.cssText = `position:absolute;left:${100 * r.x / W}%;top:${100 * r.y / H}%;width:${100 * r.w / W}%;height:${100 * r.h / H}%;pointer-events:none;`;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (!ctx)
                return null;
            let base: Uint8ClampedArray;
            try {
                ctx.drawImage(image, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
                base = ctx.getImageData(0, 0, r.w, r.h).data;
            }
            catch {
                return null;
            }
            const output = ctx.createImageData(r.w, r.h);
            const weights = new Float32Array(r.w * r.h);
            const warm = new Float32Array(r.w * r.h);
            const ambient = new Float32Array(r.w * r.h);
            // Zero-weight edges are transparent: exact original scene remains outside the local regions.
            for (let y = 0; y < r.h; y++)
                for (let x = 0; x < r.w; x++) {
                    const p = y * r.w + x, j = p * 4;
                    const edge = smooth(x / 12) * smooth((r.w - 1 - x) / 12) * smooth((r.h - 1 - y) / 14);
                    if (r.kind === "flag") {
                        // Keep the hanging top fixed and isolate cloth from masonry.
                        const h = y / r.h;
                        const margin = Math.min(12, r.w * .13);
                        const sides = smooth(x / margin) * smooth((r.w - 1 - x) / margin);
                        const top = smooth(y / Math.min(95, r.h * .30));
                        const bottom = smooth((r.h - 1 - y) / Math.min(13, r.h * .12));
                        // The broad near banner tapers to a point; protect the foreground arm.
                        const half = r.w * (h < .65 ? .43 : .43 - (h - .65) * .78);
                        const shape = smooth((half + 9 - Math.abs(x - r.w * .53)) / Math.max(7, r.w * .12));
                        const foreground = r.x < 700 ? smooth((x + r.x - ((y + r.y) > 380 ? 615 + Math.max(0, y + r.y - 380) * .95 : 600)) / 18) : 1;
                        weights[p] = sides * top * bottom * shape * foreground;
                    }
                    else {
                        const dx = (x - (r.cx ?? r.w / 2)) / (r.rx ?? r.w / 2);
                        const dy = (y - (r.cy ?? r.h / 2)) / (r.ry ?? r.h / 2);
                        const radial = clamp(1 - dx * dx - dy * dy, 0, 1);
                        const heat = clamp((base[j] - base[j + 2] + 12) / 75, 0, 1) * clamp((base[j] - 75) / 110, 0, 1);
                        warm[p] = heat;
                        ambient[p] = edge * radial * radial;
                        // The stone brazier remains still. Only warm pixels and their immediate halo move.
                        weights[p] = edge * radial * smooth(((r.cy ?? r.h * .7) + Math.min(7, r.h * .09) - y) / Math.min(32, r.h * .4)) * (.25 + .75 * heat);
                    }
                }
            layer.appendChild(canvas);
            return { r, canvas, ctx, base, output, weights, warm, ambient };
        }).filter(p => p !== null);
        disposePatches = () => { for (const p of patches)
            p.canvas.remove(); };
        if (!patches.length)
            return;
        const origin = performance.now();
        let lastFrame = -Infinity;
        const draw = (now: number) => {
            if (stopped) return;
            // Keep the decorative pixel work bounded on WebView and laptops.
            if (now - lastFrame < 1000 / 30 - 2) {
                raf = requestAnimationFrame(draw);
                return;
            }
            lastFrame = now;
            const t = (now - origin) / 1000;
            for (const p of patches) {
                const { r, ctx, base, output, weights, warm, ambient } = p;
                const out = output.data;
                const flicker = .55 * Math.sin(t * 7.7 + r.phase) + .29 * Math.sin(t * 12.3 + r.phase * 2) + .16 * Math.sin(t * 3.1 + r.phase);
                for (let y = 0; y < r.h; y++) {
                    const height = y / r.h;
                    // Two traveling waves: fixed top, slower heavier movement at the pointed hem.
                    const wave = r.kind === "flag"
                        ? Math.min(1, r.w / 155) * (2.5 + 17 * height) * (.76 * Math.sin(t * 1.52 - height * 4.9 + r.phase) + .24 * Math.sin(t * 2.39 - height * 7.7 + .6 + r.phase))
                        : Math.min(1, r.w / 80) * (5.3 * Math.sin(t * 8.1 - height * 5.2 + r.phase) + 2.4 * Math.sin(t * 13.9 + height * 4 + r.phase));
                    const vertical = r.kind === "fire" ? Math.min(1, r.h / 75) * 2.8 * Math.sin(t * 10.4 - height * 5 + r.phase) : 0;
                    for (let x = 0; x < r.w; x++) {
                        const i = y * r.w + x, j = i * 4, weight = weights[i];
                        if (weight < .001 && ambient[i] < .001) {
                            out[j + 3] = 0;
                            continue;
                        }
                        const sx = clamp(x - wave * weight, 0, r.w - 1.001), sy = clamp(y - vertical * weight, 0, r.h - 1.001);
                        const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
                        const a = (iy * r.w + ix) * 4, b = a + 4, c = a + r.w * 4, d = c + 4;
                        const shade = r.kind === "flag" ? 1 + .055 * weight * Math.sin(t * 1.52 - height * 4.9 + x * .027 + .8 + r.phase) : 1;
                        const intensity = r.kind === "fire" ? flicker * ambient[i] * (.18 + .82 * warm[i]) : 0;
                        for (let k = 0; k < 3; k++) {
                            const sample = (base[a + k] * (1 - fx) + base[b + k] * fx) * (1 - fy) + (base[c + k] * (1 - fx) + base[d + k] * fx) * fy;
                            out[j + k] = sample * shade + intensity * (k === 0 ? 36 : k === 1 ? 25 : 13);
                        }
                        out[j + 3] = 255;
                    }
                }
                ctx.putImageData(output, 0, 0);
            }
            raf = requestAnimationFrame(draw);
        };
        raf = requestAnimationFrame(draw);
    };
    image.addEventListener("load", start);
    reduced.addEventListener("change", start);
    start();
    return () => { stopped = true; cancelAnimationFrame(raf); disposePatches(); image.removeEventListener("load", start); reduced.removeEventListener("change", start); };
}
