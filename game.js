/**
 * Filament Capstan
 * Vacuum tube laboratory environment scaffolding (no gameplay implemented yet).
 */

(() => {
  "use strict";

  const CONFIG = Object.freeze({
    MAX_DELTA_TIME: 0.05,
    GRID_SPACING: 64,
    MAJOR_GRID_EVERY: 4,
    DUST_COUNT: 52,
  });

  const THEME = Object.freeze({
    // Deep industrial backdrop
    bgTop: "#090a0e",
    bgCore: "#181310",
    bgBottom: "#06070a",
    wallPanel: "rgba(18, 20, 26, 0.85)",
    wallSeam: "rgba(0, 0, 0, 0.55)",
    wallHighlight: "rgba(184, 137, 67, 0.055)",
    gridMinor: "rgba(184, 137, 67, 0.025)",
    gridMajor: "rgba(184, 137, 67, 0.055)",

    // Brass, copper & steel
    steelDark: "#101319",
    steelMid: "#1e232c",
    steelLight: "#343b48",
    steelEdge: "rgba(195, 205, 220, 0.22)",
    brassDark: "#5e431f",
    brassMid: "#9c7134",
    brassLight: "#d4a45a",
    copperDark: "#4e2a1b",
    copperMid: "#8a4d30",
    copperLight: "#c4784d",

    // Glass & emissive tungsten / vacuum accents
    glassFill: "rgba(165, 200, 215, 0.07)",
    glassBorder: "rgba(210, 232, 240, 0.28)",
    glassSpecular: "rgba(255, 246, 224, 0.34)",
    filamentWhite: "#fff1d0",
    filamentAmber: "#f5a642",
    filamentOrange: "#e86a24",
    cyanCore: "rgba(92, 225, 230, 0.72)",
    cyanGlow: "rgba(92, 225, 230, 0.18)",
  });

  /**
   * Handles responsive full-screen canvas sizing with devicePixelRatio scaling.
   */
  class Viewport {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.handleResize = this.resize.bind(this);
    }

    init() {
      this.resize();
      window.addEventListener("resize", this.handleResize, { passive: true });
    }

    destroy() {
      window.removeEventListener("resize", this.handleResize);
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;

      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;

      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }

  /**
   * Deterministic ambient dust mote system for volumetric tungsten haze.
   */
  class DustSystem {
    constructor(count) {
      this.motes = Array.from({ length: count }, (_, i) => {
        const seed = (i * 9301 + 49297) % 233280;
        const rand = seed / 233280;
        return {
          x: ((i * 0.6180339887) % 1),
          y: rand,
          radius: 0.7 + (i % 4) * 0.45,
          speedY: -0.008 - (i % 5) * 0.003,
          driftX: 0.004 + (i % 3) * 0.002,
          phase: i * 1.13,
          alpha: 0.18 + (i % 5) * 0.09,
        };
      });
    }

    update(dt) {
      for (const m of this.motes) {
        m.y += m.speedY * dt;
        if (m.y < -0.02) {
          m.y = 1.02;
        }
      }
    }

    render(ctx, width, height, elapsed) {
      ctx.save();
      for (const m of this.motes) {
        const sway = Math.sin(elapsed * 0.8 + m.phase) * m.driftX * width;
        const px = ((m.x * width + sway) % width + width) % width;
        const py = m.y * height;
        const twinkle = 0.7 + 0.3 * Math.sin(elapsed * 1.9 + m.phase);

        ctx.fillStyle = `rgba(255, 212, 138, ${(m.alpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, m.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * Renders the layered dark vacuum tube laboratory scene.
   */
  class LabRenderer {
    constructor() {
      this.dust = new DustSystem(CONFIG.DUST_COUNT);

      this.tubes = [
        // Background row (smaller, dimmer depth tubes)
        { x: 0.14, baseY: 0.82, w: 0.036, h: 0.34, color: "amber", layer: "back", phase: 0.4 },
        { x: 0.36, baseY: 0.82, w: 0.028, h: 0.25, color: "cyan", layer: "back", phase: 2.1 },
        { x: 0.64, baseY: 0.82, w: 0.028, h: 0.27, color: "cyan", layer: "back", phase: 3.7 },
        { x: 0.87, baseY: 0.82, w: 0.038, h: 0.36, color: "amber", layer: "back", phase: 5.0 },
        // Hero midground vacuum tubes
        { x: 0.24, baseY: 0.84, w: 0.048, h: 0.46, color: "amber", layer: "hero", phase: 1.2 },
        { x: 0.5, baseY: 0.84, w: 0.068, h: 0.56, color: "amber", layer: "hero", phase: 0.0 },
        { x: 0.76, baseY: 0.84, w: 0.048, h: 0.44, color: "amber", layer: "hero", phase: 2.8 },
      ];

      this.lamps = [
        { x: 0.24, cordLen: 0.12, phase: 0.3, speed: 1.1 },
        { x: 0.5, cordLen: 0.08, phase: 1.7, speed: 0.85 },
        { x: 0.76, cordLen: 0.12, phase: 3.1, speed: 1.25 },
      ];
    }

    update(dt) {
      this.dust.update(dt);
    }

    render(ctx, width, height, elapsed) {
      this.drawIndustrialBackground(ctx, width, height);
      this.drawOverheadTruss(ctx, width, height);
      this.drawGlowingPipes(ctx, width, height, elapsed);

      // Back depth vacuum tubes
      for (const tube of this.tubes) {
        if (tube.layer === "back") {
          this.drawVacuumTube(ctx, width, height, tube, elapsed, 0.58);
        }
      }

      // Hero vacuum tubes
      for (const tube of this.tubes) {
        if (tube.layer === "hero") {
          this.drawVacuumTube(ctx, width, height, tube, elapsed, 1.0);
        }
      }

      // Volumetric tungsten lamp fixtures and light cones
      this.drawTungstenLamps(ctx, width, height, elapsed);

      // Multi-tiered metallic industrial platforms
      this.drawPlatforms(ctx, width, height, elapsed);

      // Floating illuminated dust motes
      this.dust.render(ctx, width, height, elapsed);
    }

    drawIndustrialBackground(ctx, width, height) {
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        Math.min(width, height) * 0.08,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      grad.addColorStop(0, THEME.bgCore);
      grad.addColorStop(0.65, THEME.bgTop);
      grad.addColorStop(1, THEME.bgBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Large vertical steel wall bays & riveted seams
      const bayWidth = Math.max(120, Math.floor(width / 8));
      ctx.save();
      for (let x = 0; x < width; x += bayWidth) {
        ctx.fillStyle = THEME.wallPanel;
        ctx.globalAlpha = (Math.floor(x / bayWidth) % 2 === 0) ? 0.22 : 0.1;
        ctx.fillRect(x + 2, 0, bayWidth - 4, height);

        ctx.globalAlpha = 1;
        ctx.strokeStyle = THEME.wallSeam;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
        ctx.stroke();

        ctx.strokeStyle = THEME.wallHighlight;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 2.5, 0);
        ctx.lineTo(x + 2.5, height);
        ctx.stroke();

        // Subtle rivets along panel seams
        ctx.fillStyle = "rgba(184, 137, 67, 0.12)";
        for (let ry = 48; ry < height; ry += 96) {
          ctx.beginPath();
          ctx.arc(x + 8, ry, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Faint oscilloscope / calibration grid behind machinery
      const step = CONFIG.GRID_SPACING;
      ctx.lineWidth = 1;
      for (let x = 0, i = 0; x <= width; x += step, i += 1) {
        ctx.strokeStyle = i % CONFIG.MAJOR_GRID_EVERY === 0 ? THEME.gridMajor : THEME.gridMinor;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
        ctx.stroke();
      }
      for (let y = 0, j = 0; y <= height; y += step, j += 1) {
        ctx.strokeStyle = j % CONFIG.MAJOR_GRID_EVERY === 0 ? THEME.gridMajor : THEME.gridMinor;
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawOverheadTruss(ctx, width, height) {
      const beamH = Math.max(22, height * 0.036);
      const y = height * 0.04;

      ctx.save();
      ctx.fillStyle = THEME.steelDark;
      ctx.fillRect(0, y, width, beamH);

      ctx.strokeStyle = THEME.steelLight;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.moveTo(0, y + beamH);
      ctx.lineTo(width, y + beamH);
      ctx.stroke();

      // Diagonal truss webbing
      ctx.strokeStyle = "rgba(52, 59, 72, 0.55)";
      ctx.lineWidth = 2;
      const segW = 48;
      ctx.beginPath();
      for (let x = 0; x < width + segW; x += segW) {
        ctx.moveTo(x, y + beamH);
        ctx.lineTo(x + segW * 0.5, y);
        ctx.lineTo(x + segW, y + beamH);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawGlowingPipes(ctx, width, height, elapsed) {
      const pipeDefs = [
        // Horizontal overhead & mid-wall manifolds
        { x1: 0, y1: 0.19, x2: 1, y2: 0.19, radius: 7, color: "amber", speed: 1.4, phase: 0.0 },
        { x1: 0, y1: 0.62, x2: 1, y2: 0.62, radius: 9, color: "copper", speed: 0.9, phase: 1.5 },
        { x1: 0, y1: 0.66, x2: 1, y2: 0.66, radius: 5, color: "cyan", speed: 1.9, phase: 2.3 },
        // Vertical risers
        { x1: 0.08, y1: 0.04, x2: 0.08, y2: 0.85, radius: 8, color: "copper", speed: 1.0, phase: 0.7 },
        { x1: 0.31, y1: 0.04, x2: 0.31, y2: 0.84, radius: 6, color: "amber", speed: 1.6, phase: 2.1 },
        { x1: 0.69, y1: 0.04, x2: 0.69, y2: 0.84, radius: 6, color: "amber", speed: 1.5, phase: 3.4 },
        { x1: 0.92, y1: 0.04, x2: 0.92, y2: 0.85, radius: 8, color: "copper", speed: 1.1, phase: 4.2 },
      ];

      for (const p of pipeDefs) {
        const x1 = p.x1 * width;
        const y1 = p.y1 * height;
        const x2 = p.x2 * width;
        const y2 = p.y2 * height;
        const pulse = 0.65 + 0.35 * Math.sin(elapsed * p.speed + p.phase);

        ctx.save();
        ctx.lineCap = "butt";

        // Outer dark pipe casing
        ctx.strokeStyle = p.color === "copper" ? THEME.copperDark : THEME.steelDark;
        ctx.lineWidth = p.radius * 2 + 4;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Metallic mid-body
        ctx.strokeStyle = p.color === "copper" ? THEME.copperMid : THEME.steelMid;
        ctx.lineWidth = p.radius * 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Glowing internal filament / plasma conduit strip
        if (p.color === "amber") {
          ctx.strokeStyle = `rgba(245, 166, 66, ${(0.28 + 0.25 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(2, p.radius * 0.55);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else if (p.color === "cyan") {
          ctx.strokeStyle = `rgba(92, 225, 230, ${(0.26 + 0.28 * pulse).toFixed(3)})`;
          ctx.lineWidth = Math.max(2, p.radius * 0.5);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else {
          // Subtle warm rim highlight on copper pipes
          ctx.strokeStyle = THEME.copperLight;
          ctx.globalAlpha = 0.38;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x1, y1 - p.radius * 0.45);
          ctx.lineTo(x2, y2 - p.radius * 0.45);
          ctx.stroke();
        }

        // Brass pipe flanges / collars
        ctx.globalAlpha = 1;
        const isHorizontal = Math.abs(y2 - y1) < 1;
        const len = isHorizontal ? Math.abs(x2 - x1) : Math.abs(y2 - y1);
        const flangeStep = 140;
        for (let d = 70; d < len; d += flangeStep) {
          const fx = isHorizontal ? x1 + d : x1;
          const fy = isHorizontal ? y1 : y1 + d;
          ctx.fillStyle = THEME.brassMid;
          if (isHorizontal) {
            ctx.fillRect(fx - 3, fy - p.radius - 3, 6, p.radius * 2 + 6);
          } else {
            ctx.fillRect(fx - p.radius - 3, fy - 3, p.radius * 2 + 6, 6);
          }
        }
        ctx.restore();
      }
    }

    drawVacuumTube(ctx, width, height, tube, elapsed, alphaScale) {
      const cx = tube.x * width;
      const baseY = tube.baseY * height;
      const w = Math.max(28, tube.w * width);
      const h = Math.max(120, tube.h * height);
      const topY = baseY - h;
      const flicker = 0.86 + 0.14 * Math.sin(elapsed * 2.4 + tube.phase) +
        0.04 * Math.sin(elapsed * 11.7 + tube.phase);
      const isCyan = tube.color === "cyan";

      ctx.save();
      ctx.globalAlpha = alphaScale;

      // Ambient radial tungsten / cyan halo
      const haloRadius = Math.max(w * 3.1, h * 0.6);
      const halo = ctx.createRadialGradient(
        cx,
        topY + h * 0.48,
        w * 0.1,
        cx,
        topY + h * 0.48,
        haloRadius
      );
      if (isCyan) {
        halo.addColorStop(0, `rgba(92, 225, 230, ${(0.22 * flicker).toFixed(3)})`);
        halo.addColorStop(1, "rgba(92, 225, 230, 0)");
      } else {
        halo.addColorStop(0, `rgba(245, 146, 56, ${(0.26 * flicker).toFixed(3)})`);
        halo.addColorStop(0.45, `rgba(232, 106, 36, ${(0.09 * flicker).toFixed(3)})`);
        halo.addColorStop(1, "rgba(232, 106, 36, 0)");
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, topY + h * 0.48, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      // Glass cylinder body
      const rx = w * 0.5;
      ctx.fillStyle = THEME.glassFill;
      ctx.strokeStyle = THEME.glassBorder;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cx - rx, topY, w, h, [rx * 0.8, rx * 0.8, 4, 4]);
      ctx.fill();
      ctx.stroke();

      // Internal anode grid lines
      ctx.strokeStyle = "rgba(184, 137, 67, 0.22)";
      ctx.lineWidth = 1;
      for (let gy = topY + 26; gy < baseY - 24; gy += 18) {
        ctx.beginPath();
        ctx.moveTo(cx - rx + 6, gy);
        ctx.lineTo(cx + rx - 6, gy);
        ctx.stroke();
      }

      // Central glowing filament / electrode coil
      const filTop = topY + h * 0.16;
      const filBottom = baseY - h * 0.14;
      ctx.save();
      ctx.strokeStyle = isCyan ? THEME.cyanCore : THEME.filamentAmber;
      ctx.shadowColor = isCyan ? "#5ce1e6" : THEME.filamentOrange;
      ctx.shadowBlur = 14 * flicker;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 2, filBottom);
      ctx.lineTo(cx - 2, filTop + 10);
      ctx.quadraticCurveTo(cx, filTop - 2, cx + 2, filTop + 10);
      ctx.lineTo(cx + 2, filBottom);
      ctx.stroke();

      // Hot filament core
      ctx.strokeStyle = isCyan ? "#d6fcff" : THEME.filamentWhite;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Vertical curved glass specular highlight
      ctx.fillStyle = THEME.glassSpecular;
      ctx.beginPath();
      ctx.roundRect(cx - rx + 5, topY + 14, Math.max(2, w * 0.11), h - 32, 3);
      ctx.fill();

      // Brass base socket & top cap
      const capW = w + 12;
      const baseH = 20;
      const capGrad = ctx.createLinearGradient(cx - capW * 0.5, 0, cx + capW * 0.5, 0);
      capGrad.addColorStop(0, THEME.brassDark);
      capGrad.addColorStop(0.35, THEME.brassLight);
      capGrad.addColorStop(0.7, THEME.brassMid);
      capGrad.addColorStop(1, THEME.brassDark);

      ctx.fillStyle = capGrad;
      ctx.fillRect(cx - capW * 0.5, baseY - baseH, capW, baseH);
      ctx.fillRect(cx - capW * 0.42, topY - 8, capW * 0.84, 10);

      // Socket rivet details
      ctx.fillStyle = THEME.steelDark;
      ctx.fillRect(cx - capW * 0.5, baseY - 5, capW, 5);

      ctx.restore();
    }

    drawTungstenLamps(ctx, width, height, elapsed) {
      for (const lamp of this.lamps) {
        const lx = lamp.x * width;
        const topY = height * 0.04;
        const lampY = topY + lamp.cordLen * height;
        const flicker = 0.88 + 0.12 * Math.sin(elapsed * lamp.speed + lamp.phase);

        ctx.save();

        // Suspension cord
        ctx.strokeStyle = THEME.steelLight;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, topY);
        ctx.lineTo(lx, lampY);
        ctx.stroke();

        // Volumetric light cone
        const coneH = height * 0.72;
        const coneTopW = 24;
        const coneBottomW = width * 0.24;
        const coneGrad = ctx.createLinearGradient(lx, lampY, lx, lampY + coneH);
        coneGrad.addColorStop(0, `rgba(255, 198, 118, ${(0.18 * flicker).toFixed(3)})`);
        coneGrad.addColorStop(0.45, `rgba(245, 150, 56, ${(0.06 * flicker).toFixed(3)})`);
        coneGrad.addColorStop(1, "rgba(245, 150, 56, 0)");

        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(lx - coneTopW, lampY + 12);
        ctx.lineTo(lx + coneTopW, lampY + 12);
        ctx.lineTo(lx + coneBottomW, lampY + coneH);
        ctx.lineTo(lx - coneBottomW, lampY + coneH);
        ctx.closePath();
        ctx.fill();

        // Industrial metal lampshade
        ctx.fillStyle = THEME.steelMid;
        ctx.strokeStyle = THEME.brassMid;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(lx - 10, lampY - 4);
        ctx.lineTo(lx + 10, lampY - 4);
        ctx.lineTo(lx + 26, lampY + 12);
        ctx.lineTo(lx - 26, lampY + 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glowing tungsten bulb
        ctx.fillStyle = THEME.filamentWhite;
        ctx.shadowColor = THEME.filamentAmber;
        ctx.shadowBlur = 18 * flicker;
        ctx.beginPath();
        ctx.arc(lx, lampY + 14, 5.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    drawPlatforms(ctx, width, height, elapsed) {
      const pulse = 0.85 + 0.15 * Math.sin(elapsed * 1.3);

      const platforms = [
        // Main lower laboratory floor deck
        { x: 0, y: 0.84, w: 1, h: 28, rails: true, main: true },
        // Left elevated catwalk
        { x: 0.04, y: 0.56, w: 0.22, h: 16, rails: true, main: false },
        // Right elevated catwalk
        { x: 0.74, y: 0.56, w: 0.22, h: 16, rails: true, main: false },
        // Center floating bridge platform
        { x: 0.36, y: 0.42, w: 0.28, h: 15, rails: false, main: false },
      ];

      for (const p of platforms) {
        const px = p.x * width;
        const py = p.y * height;
        const pw = p.w * width;
        const ph = p.h;

        ctx.save();

        // Support struts under side catwalks
        if (!p.main && p.y > 0.5) {
          ctx.strokeStyle = THEME.steelDark;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(px + pw * 0.2, py + ph);
          ctx.lineTo(px + pw * 0.2, height * 0.84);
          ctx.moveTo(px + pw * 0.8, py + ph);
          ctx.lineTo(px + pw * 0.8, height * 0.84);
          ctx.stroke();

          ctx.strokeStyle = THEME.steelLight;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Subtle brass safety handrail
        if (p.rails && !p.main) {
          const railH = 18;
          ctx.strokeStyle = THEME.brassMid;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(px + 6, py - railH);
          ctx.lineTo(px + pw - 6, py - railH);
          ctx.stroke();

          for (let rx = px + 10; rx < px + pw - 8; rx += 42) {
            ctx.beginPath();
            ctx.moveTo(rx, py);
            ctx.lineTo(rx, py - railH);
            ctx.stroke();
          }
        }

        // Platform body gradient
        const bodyGrad = ctx.createLinearGradient(0, py, 0, py + ph);
        bodyGrad.addColorStop(0, THEME.steelLight);
        bodyGrad.addColorStop(0.28, THEME.steelMid);
        bodyGrad.addColorStop(1, THEME.steelDark);
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(px, py, pw, ph);

        // Warm tungsten top rim highlight
        ctx.fillStyle = `rgba(245, 178, 86, ${(0.34 * pulse).toFixed(3)})`;
        ctx.fillRect(px, py, pw, 2);

        // Bottom edge shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
        ctx.fillRect(px, py + ph - 3, pw, 3);

        // Rivets across the I-beam face
        ctx.fillStyle = "rgba(212, 164, 90, 0.28)";
        for (let rx = px + 18; rx < px + pw - 14; rx += 36) {
          ctx.beginPath();
          ctx.arc(rx, py + ph * 0.52, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Lower sub-floor darkness beneath main deck
        if (p.main) {
          const floorGrad = ctx.createLinearGradient(0, py + ph, 0, height);
          floorGrad.addColorStop(0, "#0b0d12");
          floorGrad.addColorStop(1, "#050608");
          ctx.fillStyle = floorGrad;
          ctx.fillRect(0, py + ph, width, height - (py + ph));
        }

        ctx.restore();
      }
    }
  }

  /**
   * Main engine managing the animation loop and future subsystems.
   */
  class Game {
    constructor(canvas) {
      this.viewport = new Viewport(canvas);
      this.renderer = new LabRenderer();
      this.running = false;
      this.rafId = null;
      this.lastTimestamp = 0;
      this.elapsed = 0;
      this.loop = this.loop.bind(this);
    }

    start() {
      if (this.running) return;
      this.viewport.init();
      this.running = true;
      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    stop() {
      if (!this.running) return;
      this.running = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.viewport.destroy();
    }

    update(dt) {
      this.elapsed += dt;
      this.renderer.update(dt);
      // Future game systems (input, physics, entities, camera) will update here.
    }

    render() {
      this.renderer.render(
        this.viewport.ctx,
        this.viewport.width,
        this.viewport.height,
        this.elapsed
      );
    }

    loop(timestamp) {
      if (!this.running) return;

      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_DELTA_TIME);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  function bootstrap() {
    const canvas = document.getElementById("game-canvas");
    if (!canvas) {
      throw new Error("Game canvas element (#game-canvas) not found.");
    }
    const game = new Game(canvas);
    game.start();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
