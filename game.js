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
    FLOOR_Y_RATIO: 0.84,
    PLATFORM_DEFS: Object.freeze([
      // Fixed main laboratory floor deck
      Object.freeze({ id: "floor", type: "fixed", x: 0, y: 0.84, w: 1, h: 28, rails: false, main: true }),
      // Fixed lower metallic step platforms
      Object.freeze({ id: "step-left", type: "fixed", x: 0.08, y: 0.71, w: 0.14, h: 18, rails: false, main: false }),
      Object.freeze({ id: "step-right", type: "fixed", x: 0.78, y: 0.71, w: 0.14, h: 18, rails: false, main: false }),
      // Elevated catwalks with brass handrails
      Object.freeze({ id: "catwalk-left", type: "elevated", x: 0.04, y: 0.56, w: 0.21, h: 15, rails: true, main: false }),
      Object.freeze({ id: "catwalk-right", type: "elevated", x: 0.75, y: 0.56, w: 0.21, h: 15, rails: true, main: false }),
      Object.freeze({ id: "catwalk-top", type: "elevated", x: 0.38, y: 0.39, w: 0.24, h: 15, rails: true, main: false }),
      // Moving horizontal bridge platform
      Object.freeze({
        id: "mover-horiz",
        type: "moving",
        x: 0.35,
        y: 0.64,
        w: 0.13,
        h: 16,
        axis: "x",
        range: 0.11,
        speed: 1.05,
        phase: 0,
      }),
      // Moving vertical lift platform
      Object.freeze({
        id: "mover-vert",
        type: "moving",
        x: 0.52,
        y: 0.51,
        w: 0.12,
        h: 16,
        axis: "y",
        range: 0.11,
        speed: 0.95,
        phase: 1.4,
      }),
    ]),
    PLAYER: Object.freeze({
      WIDTH: 30,
      HEIGHT: 62,
      MAX_SPEED: 300,
      ACCEL: 2400,
      AIR_ACCEL: 1700,
      FRICTION: 2100,
      AIR_DRAG: 450,
      GRAVITY: 1480,
      MAX_FALL_SPEED: 880,
      JUMP_VELOCITY: 615,
      COYOTE_TIME: 0.11,
      JUMP_BUFFER_TIME: 0.12,
      EDGE_PADDING: 22,
    }),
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

    render(ctx, width, height, elapsed, level = 1) {
      this.drawIndustrialBackground(ctx, width, height, level);
      this.drawOverheadTruss(ctx, width, height);
      this.drawGlowingPipes(ctx, width, height, elapsed);

      // Extra mechanical auxiliary turbines for Level 2
      if (level >= 2) {
        this.drawAuxTurbines(ctx, width, height, elapsed);
      }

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

      // Floating illuminated dust motes
      this.dust.render(ctx, width, height, elapsed);
    }

    drawIndustrialBackground(ctx, width, height, level = 1) {
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        Math.min(width, height) * 0.08,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      if (level >= 2) {
        // Cooler deep teal/indigo-slate atmosphere for Level 2
        grad.addColorStop(0, "#102029");
        grad.addColorStop(0.65, "#070e14");
        grad.addColorStop(1, "#04060a");
      } else {
        grad.addColorStop(0, THEME.bgCore);
        grad.addColorStop(0.65, THEME.bgTop);
        grad.addColorStop(1, THEME.bgBottom);
      }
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

    drawAuxTurbines(ctx, width, height, elapsed) {
      const turbines = [
        { x: width * 0.16, y: height * 0.24, r: Math.min(width, height) * 0.075, dir: 1 },
        { x: width * 0.84, y: height * 0.24, r: Math.min(width, height) * 0.075, dir: -1 },
      ];
      for (const t of turbines) {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(elapsed * 0.85 * t.dir);

        // Outer steel ring
        ctx.fillStyle = "rgba(18, 28, 38, 0.9)";
        ctx.strokeStyle = "rgba(92, 225, 230, 0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, t.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Rotating turbine blades
        ctx.strokeStyle = "#b88943";
        ctx.lineWidth = 4;
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * t.r * 0.25, Math.sin(a) * t.r * 0.25);
          ctx.lineTo(Math.cos(a) * t.r * 0.88, Math.sin(a) * t.r * 0.88);
          ctx.stroke();
        }

        // Glowing cyan core
        ctx.fillStyle = "#7ef2f6";
        ctx.shadowColor = "#5ce1e6";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, t.r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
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

      for (const p of CONFIG.PLATFORM_DEFS) {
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
   * Procedural Web Audio sound engine for SFX and subtle vacuum-tube ambience.
   */
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.ambientGain = null;
      this.muted = false;
      this.unlocked = false;
    }

    unlock() {
      if (this.unlocked) {
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.45;
      this.master.connect(this.ctx.destination);

      // Subtle low laboratory vacuum-tube ambient hum
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.06;
      this.ambientGain.connect(this.master);

      const hum1 = this.ctx.createOscillator();
      hum1.type = "sine";
      hum1.frequency.value = 55;
      hum1.connect(this.ambientGain);
      hum1.start();

      const hum2 = this.ctx.createOscillator();
      hum2.type = "triangle";
      hum2.frequency.value = 110.2;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.25;
      hum2.connect(g2);
      g2.connect(this.ambientGain);
      hum2.start();

      this.unlocked = true;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
      }
      return this.muted;
    }

    tone(freq, endFreq, dur, type = "sine", vol = 0.2) {
      if (!this.unlocked || this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    playJump() {
      this.tone(190, 420, 0.14, "triangle", 0.22);
    }

    playLand() {
      this.tone(135, 52, 0.11, "sine", 0.26);
    }

    playRatchetClick() {
      // Mechanical ratchet click + capstan rotation thud + chain clink
      this.tone(920, 320, 0.045, "square", 0.14);
      this.tone(120, 65, 0.16, "sawtooth", 0.16);
      setTimeout(() => this.tone(680, 520, 0.06, "triangle", 0.09), 55);
      // Low barge pull rumble
      setTimeout(() => this.tone(78, 58, 0.24, "sine", 0.15), 70);
    }

    playBarrierToggle() {
      this.tone(240, 180, 0.08, "sawtooth", 0.06);
    }

    playLifeLost() {
      this.tone(260, 110, 0.22, "sawtooth", 0.26);
      setTimeout(() => this.tone(160, 75, 0.26, "square", 0.16), 90);
    }

    playLevelComplete() {
      const notes = [330, 415.3, 493.88, 659.25];
      notes.forEach((n, idx) => {
        setTimeout(() => this.tone(n, n * 1.01, 0.32, "triangle", 0.22), idx * 110);
      });
    }
  }

  /**
   * Overheating glass anodes placed along the laboratory deck that pulse
   * with a clear warning indicator and damage the player on contact.
   */
  class GlassAnodeSystem {
    constructor(viewport) {
      this.viewport = viewport;
      this.elapsed = 0;
      this.anodes = [
        { xRatio: 0.43, w: 26, h: 42, levelMin: 1 },
        { xRatio: 0.62, w: 26, h: 42, levelMin: 2 },
      ];
    }

    update(dt) {
      this.elapsed += dt;
    }

    getHazardRects(level) {
      const width = this.viewport.width;
      const height = this.viewport.height;
      const floorY = height * CONFIG.FLOOR_Y_RATIO;
      return this.anodes
        .filter((a) => level >= a.levelMin)
        .map((a) => ({
          x: width * a.xRatio - a.w * 0.5,
          y: floorY - a.h,
          w: a.w,
          h: a.h,
          cx: width * a.xRatio,
          topY: floorY - a.h,
        }));
    }

    render(ctx, level) {
      const hazards = this.getHazardRects(level);
      const pulse = 0.65 + 0.35 * Math.sin(this.elapsed * 7.5);
      for (const h of hazards) {
        ctx.save();

        const glow = ctx.createRadialGradient(h.cx, h.topY + h.h * 0.45, 4, h.cx, h.topY + h.h * 0.45, 42);
        glow.addColorStop(0, `rgba(255, 92, 54, ${(0.38 * pulse).toFixed(3)})`);
        glow.addColorStop(1, "rgba(255, 92, 54, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(h.cx, h.topY + h.h * 0.45, 42, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 110, 72, 0.22)";
        ctx.strokeStyle = `rgba(255, 140, 96, ${(0.65 + 0.3 * pulse).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(h.x, h.topY, h.w, h.h, [13, 13, 3, 3]);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = "#ff4e2a";
        ctx.shadowColor = "#ff4e2a";
        ctx.shadowBlur = 12 * pulse;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(h.cx - 4, h.topY + h.h - 10);
        ctx.lineTo(h.cx, h.topY + 11);
        ctx.lineTo(h.cx + 4, h.topY + h.h - 10);
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.fillStyle = "#5e431f";
        ctx.fillRect(h.x - 3, h.topY + h.h - 8, h.w + 6, 8);

        ctx.font = 'bold 8px "Courier New", Courier, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillStyle = `rgba(255, 118, 92, ${(0.65 + 0.35 * pulse).toFixed(3)})`;
        ctx.fillText("OVERHEAT", h.cx, h.topY - 5);

        ctx.restore();
      }
    }
  }

  /**
   * Simulates shifting vacuum-chamber currents that visually stream across
   * the laboratory and physically push the suspended industrial barge.
   */
  class CurrentSystem {
    constructor(viewport) {
      this.viewport = viewport;
      this.elapsed = 0;
      this.strength = 0; // -1 (left/assist) to +1 (right/resist)
      this.targetStrength = 0;
      this.changeTimer = 4.0;
      this.stateLabel = "CALM";

      this.streaks = Array.from({ length: 26 }, (_, i) => ({
        x: (i * 0.37) % 1,
        y: 0.14 + ((i * 0.29) % 0.62),
        len: 42 + (i % 5) * 18,
        speed: 0.7 + (i % 4) * 0.22,
        alpha: 0.08 + (i % 3) * 0.06,
      }));
    }

    update(dt, level = 1) {
      this.elapsed += dt;
      if (level <= 1) {
        // Level 1 (Starter Stage): calm, beginner-friendly currents
        this.targetStrength = Math.sin(this.elapsed * 0.45) * 0.14;
        this.stateLabel = Math.abs(this.strength) < 0.08
          ? "CALM"
          : (this.strength > 0 ? "LIGHT ►" : "◄ LIGHT");
      } else {
        // Level 2+: stronger, faster-shifting vacuum currents
        this.changeTimer -= dt;
        if (this.changeTimer <= 0) {
          const cycle = Math.floor(this.elapsed / 4.2) % 4;
          if (cycle === 0) {
            this.targetStrength = 0.0;
            this.stateLabel = "CALM";
            this.changeTimer = 2.8;
          } else if (cycle === 1 || cycle === 3) {
            this.targetStrength = 1.15;
            this.stateLabel = "HEADWIND ►►";
            this.changeTimer = 4.2;
          } else {
            this.targetStrength = -0.85;
            this.stateLabel = "◄◄ TAILWIND";
            this.changeTimer = 3.4;
          }
        }
      }

      // Smoothly ramp current strength
      this.strength += (this.targetStrength - this.strength) * Math.min(1, dt * 1.4);

      // Advance visual streamlines
      const flowSpeed = this.strength * 0.52;
      for (const s of this.streaks) {
        s.x += flowSpeed * s.speed * dt;
        if (s.x > 1.15) s.x = -0.15;
        if (s.x < -0.15) s.x = 1.15;
      }
    }

    getForce() {
      return this.strength * 88; // Horizontal acceleration applied to barge
    }

    render(ctx, width, height) {
      const absStr = Math.abs(this.strength);

      // Streaming airflow lines across the laboratory chamber
      if (absStr > 0.04) {
        const isResist = this.strength > 0;
        const rgb = isResist ? "245, 146, 56" : "92, 225, 230";

        ctx.save();
        ctx.lineCap = "round";
        for (const s of this.streaks) {
          const px = s.x * width;
          const py = s.y * height + Math.sin(this.elapsed * 2 + s.y * 12) * 3;
          const lineLen = s.len * (0.45 + absStr * 1.25);
          const alpha = s.alpha * absStr * 1.65;

          const grad = ctx.createLinearGradient(px, py, px + lineLen * Math.sign(this.strength), py);
          grad.addColorStop(0, `rgba(${rgb}, 0)`);
          grad.addColorStop(0.5, `rgba(${rgb}, ${alpha.toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + lineLen * Math.sign(this.strength), py);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  /**
   * Heavy industrial suspended barge pulled by the capstan's anchor chain
   * with inertia, drag resistance, subtle pitch tilt, and exhaust puffs.
   */
  class IndustrialBarge {
    constructor(viewport) {
      this.viewport = viewport;
      this.x = 0;
      this.y = 0;
      this.vx = 0;
      this.vy = 0;
      this.tilt = 0;
      this.elapsed = 0;
      this.initialized = false;
      this.exhaust = [];
    }

    getDimensions() {
      return {
        w: Math.max(128, this.viewport.width * 0.145),
        h: 40,
      };
    }

    getMooringRing() {
      const { w, h } = this.getDimensions();
      return {
        x: this.x - w * 0.44,
        y: this.y + h * 0.36,
      };
    }

    update(dt, windProgress, currentForce = 0) {
      this.elapsed += dt;
      const width = this.viewport.width;
      const height = this.viewport.height;
      if (width <= 0 || height <= 0) return;

      const slack = 1 - windProgress;
      const bobTarget = Math.sin(this.elapsed * 1.35) * (4 + slack * 5);
      const swayTarget = Math.cos(this.elapsed * 0.85) * (3 + slack * 5);

      const targetX = width * (0.83 - windProgress * 0.13) + swayTarget;
      const targetY = height * (0.29 - windProgress * 0.10) + bobTarget;

      if (!this.initialized) {
        this.x = targetX;
        this.y = targetY;
        this.initialized = true;
      }

      // Heavy mass spring-damper + shifting vacuum current force
      const pullStiffness = 2.6 + windProgress * 1.8;
      const damping = 0.08;
      const ax = (targetX - this.x) * pullStiffness + currentForce * (0.55 + slack * 0.65);
      const ay = (targetY - this.y) * pullStiffness;

      this.vx += ax * dt;
      this.vy += ay * dt;
      const dragFactor = Math.pow(damping, dt);
      this.vx *= dragFactor;
      this.vy *= dragFactor;

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Subtle hull pitch proportional to horizontal drag velocity
      const targetTilt = Math.max(-0.08, Math.min(0.08, this.vx * 0.0009));
      this.tilt += (targetTilt - this.tilt) * Math.min(1, dt * 4);

      // Emit occasional warm steam/exhaust puffs when being pulled hard
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > 14 && Math.random() < dt * 10) {
        const { w, h } = this.getDimensions();
        this.exhaust.push({
          x: this.x + (Math.random() - 0.5) * w * 0.5,
          y: this.y + h + 2,
          vy: 18 + Math.random() * 20,
          r: 4 + Math.random() * 4,
          life: 0.65,
          maxLife: 0.65,
        });
      }

      for (let i = this.exhaust.length - 1; i >= 0; i -= 1) {
        const p = this.exhaust[i];
        p.y += p.vy * dt;
        p.r += 10 * dt;
        p.life -= dt;
        if (p.life <= 0) this.exhaust.splice(i, 1);
      }
    }

    render(ctx, flicker) {
      if (!this.initialized) return;
      const { w, h } = this.getDimensions();

      ctx.save();

      // Rising/falling thruster exhaust puffs
      for (const p of this.exhaust) {
        const a = Math.max(0, p.life / p.maxLife) * 0.25;
        ctx.fillStyle = `rgba(180, 228, 236, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft thruster glow underneath hull
      const glow = ctx.createRadialGradient(this.x, this.y + h, 4, this.x, this.y + h, w * 0.6);
      glow.addColorStop(0, "rgba(92, 225, 230, 0.26)");
      glow.addColorStop(1, "rgba(92, 225, 230, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + h, w * 0.6, 26, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(this.x, this.y + h * 0.5);
      ctx.rotate(this.tilt);

      // Heavy steel riveted hull
      const hullGrad = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
      hullGrad.addColorStop(0, "#434e5f");
      hullGrad.addColorStop(0.45, "#232a34");
      hullGrad.addColorStop(1, "#0f1318");
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = THEME.brassMid;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, -h * 0.5);
      ctx.lineTo(w * 0.5, -h * 0.5);
      ctx.lineTo(w * 0.42, h * 0.5);
      ctx.lineTo(-w * 0.42, h * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Brass bumper stripe & rivets
      ctx.fillStyle = THEME.brassDark;
      ctx.fillRect(-w * 0.47, -2, w * 0.94, 5);
      ctx.fillStyle = THEME.brassLight;
      for (let rx = -w * 0.36; rx <= w * 0.36; rx += w * 0.18) {
        ctx.beginPath();
        ctx.arc(rx, 0.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Twin underside vacuum thruster pods
      for (const side of [-0.26, 0.26]) {
        const tx = w * side;
        ctx.fillStyle = "#141820";
        ctx.fillRect(tx - 10, h * 0.5 - 2, 20, 7);
        ctx.fillStyle = "#7ef2f6";
        ctx.shadowColor = "#5ce1e6";
        ctx.shadowBlur = 10;
        ctx.fillRect(tx - 7, h * 0.5 + 3, 14, 3);
        ctx.shadowBlur = 0;
      }

      // Glowing tungsten cargo tube canisters on deck
      for (const offset of [-0.24, 0, 0.24]) {
        const bx = w * offset;
        ctx.fillStyle = THEME.glassFill;
        ctx.strokeStyle = THEME.glassBorder;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(bx - 7, -h * 0.5 - 20, 14, 20, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = THEME.brassMid;
        ctx.fillRect(bx - 8, -h * 0.5 - 4, 16, 4);

        ctx.fillStyle = THEME.filamentAmber;
        ctx.shadowColor = THEME.filamentOrange;
        ctx.shadowBlur = 9 * flicker;
        ctx.fillRect(bx - 1.5, -h * 0.5 - 16, 3, 11);
        ctx.shadowBlur = 0;
      }

      // Brass mooring ring where the anchor chain attaches
      ctx.strokeStyle = THEME.brassLight;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-w * 0.44, -h * 0.14, 6.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  /**
   * Central tungsten-glow capstan winch mechanism with rotating gear drum,
   * glowing filament coils, pedestal, pulley sheaves, and linked anchor chains.
   */
  class CapstanMechanism {
    constructor(viewport) {
      this.viewport = viewport;
      this.barge = new IndustrialBarge(viewport);
      this.angle = 0;
      this.targetAngle = 0;
      this.angularVel = 0;
      this.chainOffset = 0;
      this.elapsed = 0;

      // Ratchet winding state
      this.steps = 0;
      this.maxSteps = 8;
      this.windProgress = 0;
      this.pawlKick = 0;
      this.flare = 0;
      this.shake = 0;
      this.inRange = false;
      this.sparks = [];
    }

    getCenter() {
      const xRatio = this.xRatio || 0.5;
      return {
        cx: this.viewport.width * xRatio,
        cy: this.viewport.height * 0.60,
        radius: Math.min(this.viewport.width, this.viewport.height) * (this.scale || 0.145),
      };
    }

    isPlayerInRange(player) {
      if (!player || !player.initialized) return false;
      const { cx, radius } = this.getCenter();
      const floorY = this.viewport.height * CONFIG.FLOOR_Y_RATIO;
      const distX = Math.abs(player.px - cx);
      const nearFloor = Math.abs(player.py - floorY) < 42;
      return nearFloor && distX < Math.max(115, radius * 1.15);
    }

    windOnce() {
      if (this.steps >= this.maxSteps) {
        // Already fully wound — subtle locked feedback
        this.pawlKick = 0.5;
        this.shake = Math.max(this.shake, 2);
        return false;
      }

      this.steps += 1;
      const stepAngle = (Math.PI * 2) / 8;
      this.targetAngle += stepAngle;
      this.angularVel += 4.2;
      this.pawlKick = 1.0;
      this.flare = 1.0;
      this.shake = 5.5;

      // Spawn warm tungsten ratchet sparks near the pawl
      const { cx, cy, radius } = this.getCenter();
      const pawlX = cx + Math.cos(-Math.PI * 0.25) * radius;
      const pawlY = cy + Math.sin(-Math.PI * 0.25) * radius;
      for (let i = 0; i < 10; i += 1) {
        const a = -Math.PI * 0.6 + Math.random() * Math.PI * 1.2;
        const speed = 70 + Math.random() * 140;
        this.sparks.push({
          x: pawlX,
          y: pawlY,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed - 40,
          life: 0.25 + Math.random() * 0.22,
          maxLife: 0.45,
        });
      }
      return true;
    }

    releaseOnce() {
      if (this.steps <= 0) {
        return false;
      }
      this.steps -= 1;
      const stepAngle = (Math.PI * 2) / 8;
      this.targetAngle -= stepAngle;
      this.angularVel -= 3.2;
      this.pawlKick = 0.7;
      this.shake = Math.max(this.shake, 2.5);
      return true;
    }

    getShakeOffset() {
      if (this.shake <= 0.1) return { x: 0, y: 0 };
      return {
        x: (Math.random() - 0.5) * this.shake * 2,
        y: (Math.random() - 0.5) * this.shake * 2,
      };
    }

    update(dt, player, input, currentForce = 0) {
      this.elapsed += dt;
      this.inRange = this.isPlayerInRange(player);

      if (this.inRange && input) {
        if (input.consumeInteractPress()) {
          this.windOnce();
        }
        if (input.consumeReleasePress()) {
          this.releaseOnce();
        }
      }

      // Spring-damper rotation toward target ratchet notch
      const diff = this.targetAngle - this.angle;
      const prevAngle = this.angle;
      this.angularVel += diff * 68 * dt;
      this.angularVel *= Math.pow(0.015, dt);
      this.angle += this.angularVel * dt;

      const deltaAngle = this.angle - prevAngle;
      this.chainOffset += deltaAngle * 46;

      // Smoothly interpolate wind progress
      const targetProgress = this.steps / this.maxSteps;
      this.windProgress += (targetProgress - this.windProgress) * Math.min(1, dt * 8);

      // Update heavy industrial barge physics
      this.barge.update(dt, this.windProgress, currentForce);

      // Decay mechanical feedback timers
      this.pawlKick = Math.max(0, this.pawlKick - dt * 5.2);
      this.flare = Math.max(0, this.flare - dt * 2.8);
      this.shake = Math.max(0, this.shake - dt * 18);

      // Update ratchet sparks
      for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
        const s = this.sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 420 * dt;
        s.life -= dt;
        if (s.life <= 0) this.sparks.splice(i, 1);
      }
    }

    getActiveBarrierRects() {
      const width = this.viewport.width;
      const height = this.viewport.height;
      const floorY = height * CONFIG.FLOOR_Y_RATIO;
      const topY = floorY - Math.max(96, height * 0.16);
      const rects = [];
      for (const b of this.barriers) {
        if (b.state === "ACTIVE") {
          const x = width * b.xRatio;
          rects.push({ x: x - 6, y: topY, w: 12, h: floorY - topY, id: b.id, hex: b.hex });
        }
      }
      return rects;
    }

    render(ctx) {
      const width = this.viewport.width;
      const height = this.viewport.height;
      if (width <= 0 || height <= 0) return;

      const cx = width * 0.5;
      const cy = height * 0.60;
      const radius = Math.min(width, height) * 0.145;
      const floorY = height * CONFIG.FLOOR_Y_RATIO;
      const flicker = 0.88 + 0.12 * Math.sin(this.elapsed * 3.1) +
        0.03 * Math.sin(this.elapsed * 12.3) + this.flare * 0.42;

      ctx.save();

      // 1. Barge anchor point & linked catenary chains connected to capstan
      const leftAnchorX = width * 0.18;
      const rightAnchorX = width * 0.82;
      const upperAnchorY = height * 0.065;
      const slack = 1 - this.windProgress;

      // Connected heavy industrial barge mooring ring
      const bargeRing = this.barge.getMooringRing();

      // Destination docking berth target zone in the upper vacuum bay
      this.drawDockingTarget(ctx, width, height, this.windProgress, flicker);

      // Overhead tension chains (pull taut as windProgress increases)
      this.drawCatenaryChain(ctx, cx - radius * 0.72, cy - radius * 0.35, cx - radius * 1.35, upperAnchorY, this.chainOffset, 18 * slack);
      this.drawCatenaryChain(ctx, cx + radius * 0.72, cy - radius * 0.35, cx + radius * 1.35, upperAnchorY, -this.chainOffset, 18 * slack);

      // Lateral control chain to left catwalk sheave
      this.drawCatenaryChain(ctx, cx - radius * 0.88, cy + radius * 0.1, leftAnchorX, height * 0.56 + 15, this.chainOffset * 0.85, 24 * slack);

      // Main barge anchor chain: capstan -> right sheave -> barge mooring ring
      this.drawCatenaryChain(ctx, cx + radius * 0.88, cy + radius * 0.1, rightAnchorX, height * 0.56 + 15, -this.chainOffset * 0.85, 22 * slack);
      this.drawCatenaryChain(ctx, rightAnchorX, height * 0.56 + 15, bargeRing.x, bargeRing.y, -this.chainOffset * 1.1, 38 * slack);

      // Brass anchor pulley sheaves at side endpoints
      this.drawSheave(ctx, leftAnchorX, height * 0.56 + 15, 11, this.angle * 1.8);
      this.drawSheave(ctx, rightAnchorX, height * 0.56 + 15, 11, -this.angle * 1.8);

      // Draw the heavy industrial barge
      this.barge.render(ctx, flicker);

      // 2. Heavy pedestal frame anchored to the laboratory floor
      ctx.fillStyle = "#12151c";
      ctx.strokeStyle = THEME.brassDark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - radius * 0.85, floorY);
      ctx.lineTo(cx - radius * 0.52, cy + radius * 0.1);
      ctx.lineTo(cx + radius * 0.52, cy + radius * 0.1);
      ctx.lineTo(cx + radius * 0.85, floorY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Base mounting plate
      ctx.fillStyle = THEME.brassDark;
      ctx.fillRect(cx - radius * 0.98, floorY - 12, radius * 1.96, 12);
      ctx.fillStyle = THEME.brassLight;
      ctx.fillRect(cx - radius * 0.98, floorY - 12, radius * 1.96, 2);

      // 3. Large warm tungsten bloom behind the capstan drum
      const haloRadius = radius * 2.5;
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.25, cx, cy, haloRadius);
      halo.addColorStop(0, `rgba(255, 178, 72, ${(0.34 * flicker).toFixed(3)})`);
      halo.addColorStop(0.45, `rgba(232, 106, 36, ${(0.12 * flicker).toFixed(3)})`);
      halo.addColorStop(1, "rgba(232, 106, 36, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      // 4. Rotating toothed outer flywheel gear
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.angle);

      const teeth = 16;
      const outerR = radius * 1.06;
      const innerR = radius * 0.92;
      ctx.fillStyle = "#262c36";
      ctx.strokeStyle = THEME.brassMid;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < teeth; i += 1) {
        const a0 = (i / teeth) * Math.PI * 2;
        const a1 = a0 + (Math.PI * 2) / (teeth * 4);
        const a2 = a0 + (Math.PI * 2) / (teeth * 2);
        const a3 = a0 + (Math.PI * 6) / (teeth * 4);
        if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
        ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
        ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 5. Glowing tungsten filament ring inside the drum
      ctx.save();
      ctx.strokeStyle = THEME.filamentAmber;
      ctx.shadowColor = THEME.filamentOrange;
      ctx.shadowBlur = 18 * flicker;
      ctx.lineWidth = Math.max(4, radius * 0.085);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = THEME.filamentWhite;
      ctx.lineWidth = Math.max(1.5, radius * 0.025);
      ctx.stroke();
      ctx.restore();

      // 6. Rotating brass spokes & filament arcs
      const spokes = 6;
      for (let i = 0; i < spokes; i += 1) {
        const sa = (i / spokes) * Math.PI * 2;
        ctx.save();
        ctx.rotate(sa);

        // Heavy brass spoke
        ctx.fillStyle = THEME.brassMid;
        ctx.strokeStyle = THEME.brassDark;
        ctx.lineWidth = 1.2;
        ctx.fillRect(radius * 0.2, -5, radius * 0.68, 10);
        ctx.strokeRect(radius * 0.2, -5, radius * 0.68, 10);

        // Small glowing filament coil on each spoke
        ctx.fillStyle = THEME.filamentWhite;
        ctx.shadowColor = THEME.filamentAmber;
        ctx.shadowBlur = 8 * flicker;
        ctx.fillRect(radius * 0.42, -2, radius * 0.22, 4);
        ctx.restore();
      }

      // 7. Central hub cap & bolt ring
      const hubGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, radius * 0.28);
      hubGrad.addColorStop(0, THEME.brassLight);
      hubGrad.addColorStop(0.6, THEME.brassMid);
      hubGrad.addColorStop(1, THEME.brassDark);
      ctx.fillStyle = hubGrad;
      ctx.strokeStyle = "#181410";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bolt circle
      ctx.fillStyle = "#181410";
      for (let i = 0; i < 6; i += 1) {
        const ba = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ba) * radius * 0.19, Math.sin(ba) * radius * 0.19, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glowing tungsten core eye
      ctx.fillStyle = THEME.filamentWhite;
      ctx.shadowColor = THEME.filamentAmber;
      ctx.shadowBlur = 14 * flicker;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, radius * 0.085), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 8. Winding progress arc gauge around the pedestal front
      const gaugeR = radius * 1.17;
      ctx.save();
      ctx.strokeStyle = "rgba(184, 137, 67, 0.22)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, gaugeR, Math.PI * 0.75, Math.PI * 2.25);
      ctx.stroke();

      if (this.windProgress > 0.005) {
        const endAngle = Math.PI * 0.75 + Math.PI * 1.5 * this.windProgress;
        ctx.strokeStyle = this.steps >= this.maxSteps ? "#7ef2f6" : THEME.filamentAmber;
        ctx.shadowColor = this.steps >= this.maxSteps ? "#5ce1e6" : THEME.filamentOrange;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, gaugeR, Math.PI * 0.75, endAngle);
        ctx.stroke();
      }
      ctx.restore();

      // 9. Ratchet pawl lever on the upper-right rim
      ctx.save();
      const pawlBaseX = cx + radius * 1.24;
      const pawlBaseY = cy - radius * 0.72;
      ctx.translate(pawlBaseX, pawlBaseY);
      ctx.rotate(-0.35 - this.pawlKick * 0.34);
      ctx.fillStyle = THEME.brassMid;
      ctx.strokeStyle = "#181410";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-radius * 0.38, -5, radius * 0.44, 10, 3);
      ctx.fill();
      ctx.stroke();
      // Pawl pivot bolt
      ctx.fillStyle = THEME.brassLight;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 10. Ratchet spark particles
      if (this.sparks.length > 0) {
        ctx.save();
        for (const s of this.sparks) {
          const alpha = Math.max(0, s.life / s.maxLife);
          ctx.fillStyle = `rgba(255, 224, 130, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, 1.5 + alpha * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 11. Diegetic [E] interaction prompt when player is nearby
      if (this.inRange) {
        const promptY = cy - radius * 1.32 + Math.sin(this.elapsed * 4.5) * 3;
        const pct = Math.round((this.steps / this.maxSteps) * 100);
        const label = this.steps >= this.maxSteps
          ? "CHAIN LOCKED (100%)"
          : `Press E to operate capstan (${pct}%)`;

        ctx.save();
        ctx.font = 'bold 12px "Courier New", Courier, monospace';
        const textW = ctx.measureText(label).width;
        const boxW = textW + 22;
        const boxH = 26;
        ctx.fillStyle = "rgba(10, 12, 16, 0.86)";
        ctx.strokeStyle = this.steps >= this.maxSteps ? "#5ce1e6" : THEME.filamentAmber;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(cx - boxW * 0.5, promptY - boxH * 0.5, boxW, boxH, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = this.steps >= this.maxSteps ? "#d6fcff" : "#fff1d0";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, cx, promptY + 0.5);
        ctx.restore();
      }

      ctx.restore();
    }

    drawCatenaryChain(ctx, x1, y1, x2, y2, scrollOffset, sag) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 + sag;

      // Estimate curve length with 12 linear segments
      const samples = 16;
      const points = [];
      let totalLen = 0;
      for (let i = 0; i <= samples; i += 1) {
        const t = i / samples;
        const omt = 1 - t;
        const px = omt * omt * x1 + 2 * omt * t * mx + t * t * x2;
        const py = omt * omt * y1 + 2 * omt * t * my + t * t * y2;
        if (i > 0) {
          totalLen += Math.hypot(px - points[i - 1].x, py - points[i - 1].y);
        }
        points.push({ x: px, y: py, len: totalLen });
      }
      if (totalLen < 4) return;

      ctx.save();
      // Subtle dark backing line for visual weight
      ctx.strokeStyle = "rgba(0, 0, 0, 0.48)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      const linkSpacing = 14;
      const offset = ((scrollOffset % linkSpacing) + linkSpacing) % linkSpacing;

      let segIdx = 0;
      for (let d = offset; d < totalLen; d += linkSpacing) {
        while (segIdx < points.length - 2 && points[segIdx + 1].len < d) {
          segIdx += 1;
        }
        const a = points[segIdx];
        const b = points[segIdx + 1];
        const segLen = Math.max(0.0001, b.len - a.len);
        const f = Math.min(1, Math.max(0, (d - a.len) / segLen));
        const lx = a.x + (b.x - a.x) * f;
        const ly = a.y + (b.y - a.y) * f;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const isEven = Math.round((d - offset) / linkSpacing) % 2 === 0;

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(ang);
        ctx.strokeStyle = isEven ? "#b88943" : "#5e431f";
        ctx.lineWidth = isEven ? 2.4 : 2;
        ctx.beginPath();
        if (isEven) {
          ctx.ellipse(0, 0, 6.2, 3.3, 0, 0, Math.PI * 2);
        } else {
          ctx.moveTo(-5, 0);
          ctx.lineTo(5, 0);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    drawDockingTarget(ctx, width, height, windProgress, flicker) {
      const dockX = width * 0.70;
      const dockY = height * 0.19;
      const dockW = Math.max(128, width * 0.145) + 18;
      const dockH = 54;
      const isLocked = this.steps >= this.maxSteps;
      const color = isLocked ? "92, 225, 230" : "245, 166, 66";
      const pct = Math.round(windProgress * 100);

      ctx.save();

      // Faint alignment guide line from barge center toward target berth
      if (!isLocked) {
        ctx.strokeStyle = `rgba(${color}, 0.28)`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(this.barge.x, this.barge.y + 20);
        ctx.lineTo(dockX, dockY + 20);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Target berth bracket outline
      ctx.strokeStyle = `rgba(${color}, ${(0.42 + 0.35 * flicker * (isLocked ? 1 : 0.6)).toFixed(3)})`;
      ctx.fillStyle = `rgba(${color}, ${isLocked ? "0.14" : "0.05"})`;
      ctx.lineWidth = 1.8;
      ctx.setLineDash(isLocked ? [] : [8, 5]);
      ctx.beginPath();
      ctx.roundRect(dockX - dockW * 0.5, dockY - 8, dockW, dockH, 6);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Target corner beacon lights
      ctx.fillStyle = `rgba(${color}, 0.95)`;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(dockX + sx * (dockW * 0.5 - 6), dockY - 2, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Compact label above berth showing docking progress
      ctx.font = 'bold 10px "Courier New", Courier, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = isLocked ? "#7ef2f6" : "#fff1d0";
      ctx.fillText(
        isLocked ? "DOCKED  ·  TARGET REACHED" : `DOCKING TARGET  ·  ${pct}%`,
        dockX,
        dockY - 12
      );

      ctx.restore();
    }

    drawBarge(ctx, x, y, w, h, ringX, ringY, flicker) {
      ctx.save();

      // Subtle thruster glow underneath the barge
      const glow = ctx.createRadialGradient(x, y + h, 4, x, y + h, w * 0.55);
      glow.addColorStop(0, "rgba(92, 225, 230, 0.24)");
      glow.addColorStop(1, "rgba(92, 225, 230, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(x, y + h, w * 0.55, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      // Barge steel hull
      const hullGrad = ctx.createLinearGradient(0, y, 0, y + h);
      hullGrad.addColorStop(0, "#3b4554");
      hullGrad.addColorStop(0.5, "#1f252e");
      hullGrad.addColorStop(1, "#0f1318");
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = THEME.brassMid;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.5, y);
      ctx.lineTo(x + w * 0.5, y);
      ctx.lineTo(x + w * 0.4, y + h);
      ctx.lineTo(x - w * 0.4, y + h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing tungsten cargo bulb canisters on top of the barge
      for (const offset of [-0.22, 0, 0.22]) {
        const bx = x + w * offset;
        ctx.fillStyle = THEME.glassFill;
        ctx.strokeStyle = THEME.glassBorder;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(bx - 6, y - 16, 12, 16, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = THEME.filamentAmber;
        ctx.shadowColor = THEME.filamentOrange;
        ctx.shadowBlur = 8 * flicker;
        ctx.fillRect(bx - 1.5, y - 12, 3, 9);
        ctx.shadowBlur = 0;
      }

      // Brass mooring ring where the anchor chain attaches
      ctx.strokeStyle = THEME.brassLight;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ringX, ringY, 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    drawSheave(ctx, x, y, r, angle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = "#2b313c";
      ctx.strokeStyle = THEME.brassLight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = THEME.brassDark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r + 3, 0);
      ctx.lineTo(r - 3, 0);
      ctx.moveTo(0, -r + 3);
      ctx.lineTo(0, r - 3);
      ctx.stroke();

      ctx.fillStyle = THEME.filamentAmber;
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Manages fixed, elevated, and moving platforms with smooth oscillation
   * and frame-to-frame deltas so the player rides moving platforms cleanly.
   */
  class PlatformManager {
    constructor(viewport) {
      this.viewport = viewport;
      this.elapsed = 0;
      this.level = 1;
      this.activeDefs = CONFIG.PLATFORM_DEFS;
      this.platforms = CONFIG.PLATFORM_DEFS.map((def) => ({
        ...def,
        x: 0,
        y: 0,
        w: 0,
        h: def.h,
        dx: 0,
        dy: 0,
        baseX: 0,
        baseY: 0,
        initialized: false,
      }));
    }

    setLevel(level) {
      this.level = level;
      const baseDefs = CONFIG.PLATFORM_DEFS;
      const level2Extras = level >= 2
        ? [
            // Extra narrower split-lane upper bridges for tighter Level 2 jumps
            Object.freeze({ id: "l2-upper-left", type: "elevated", x: 0.23, y: 0.34, w: 0.11, h: 14, rails: true, main: false }),
            Object.freeze({ id: "l2-upper-right", type: "elevated", x: 0.66, y: 0.34, w: 0.11, h: 14, rails: true, main: false }),
          ]
        : [];

      this.activeDefs = [...baseDefs, ...level2Extras];
      this.platforms = this.activeDefs.map((def) => ({
        ...def,
        x: 0,
        y: 0,
        w: 0,
        h: def.h,
        dx: 0,
        dy: 0,
        baseX: 0,
        baseY: 0,
        initialized: false,
      }));
    }

    update(dt) {
      this.elapsed += dt;
      const width = this.viewport.width;
      const height = this.viewport.height;
      if (width <= 0 || height <= 0) return;

      const defs = this.activeDefs || CONFIG.PLATFORM_DEFS;
      for (const p of this.platforms) {
        const def = defs.find((d) => d.id === p.id);
        if (!def) continue;
        const normW = def.w;
        const normX = def.x;
        const normY = def.y;

        p.w = normW * width;
        p.baseX = normX * width;
        p.baseY = normY * height;

        let newX = p.baseX;
        let newY = p.baseY;

        if (p.type === "moving") {
          const speedMult = this.level >= 2 ? 1.65 : 1.0;
          const offset = Math.sin(this.elapsed * p.speed * speedMult + p.phase) * p.range;
          if (p.axis === "x") {
            newX = (normX + offset) * width;
          } else {
            newY = (normY + offset) * height;
          }
        }

        if (p.initialized) {
          p.dx = newX - p.x;
          p.dy = newY - p.y;
        } else {
          p.dx = 0;
          p.dy = 0;
          p.initialized = true;
        }

        p.x = newX;
        p.y = newY;
      }
    }

    getRects() {
      return this.platforms;
    }

    render(ctx, width, height, elapsed) {
      const pulse = 0.85 + 0.15 * Math.sin(elapsed * 1.3);

      for (const p of this.platforms) {
        const px = p.x;
        const py = p.y;
        const pw = p.w;
        const ph = p.h;

        ctx.save();

        // Moving platform guide track rail behind the platform
        if (p.type === "moving") {
          ctx.strokeStyle = "rgba(92, 225, 230, 0.22)";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          if (p.axis === "x") {
            const minX = p.baseX - p.range * width;
            const maxX = p.baseX + p.range * width + pw;
            ctx.moveTo(minX, py + ph * 0.5);
            ctx.lineTo(maxX, py + ph * 0.5);
          } else {
            const minY = p.baseY - p.range * height;
            const maxY = p.baseY + p.range * height + ph;
            ctx.moveTo(px + pw * 0.5, minY);
            ctx.lineTo(px + pw * 0.5, maxY);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Support struts under fixed lower steps and elevated side catwalks
        if (!p.main && p.type === "elevated" && py > height * 0.5) {
          ctx.strokeStyle = THEME.steelDark;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(px + pw * 0.2, py + ph);
          ctx.lineTo(px + pw * 0.2, height * CONFIG.FLOOR_Y_RATIO);
          ctx.moveTo(px + pw * 0.8, py + ph);
          ctx.lineTo(px + pw * 0.8, height * CONFIG.FLOOR_Y_RATIO);
          ctx.stroke();

          ctx.strokeStyle = THEME.steelLight;
          ctx.lineWidth = 1;
          ctx.stroke();
        } else if (!p.main && p.type === "fixed") {
          // Heavy solid pillar base under fixed step platforms
          ctx.fillStyle = "rgba(16, 19, 25, 0.88)";
          ctx.fillRect(px + 10, py + ph, pw - 20, height * CONFIG.FLOOR_Y_RATIO - (py + ph));
          ctx.strokeStyle = THEME.brassDark;
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 10, py + ph, pw - 20, height * CONFIG.FLOOR_Y_RATIO - (py + ph));
        }

        // Brass safety handrail on elevated catwalks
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
        if (p.type === "moving") {
          bodyGrad.addColorStop(0, "#465162");
          bodyGrad.addColorStop(0.3, "#27303c");
          bodyGrad.addColorStop(1, "#12171e");
        } else {
          bodyGrad.addColorStop(0, THEME.steelLight);
          bodyGrad.addColorStop(0.28, THEME.steelMid);
          bodyGrad.addColorStop(1, THEME.steelDark);
        }
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(px, py, pw, ph);

        // Top rim highlight: cyan for moving, warm amber for fixed/elevated
        if (p.type === "moving") {
          ctx.fillStyle = `rgba(92, 225, 230, ${(0.55 * pulse).toFixed(3)})`;
          ctx.fillRect(px, py, pw, 2.5);
          // Brass end bumpers
          ctx.fillStyle = THEME.brassLight;
          ctx.fillRect(px, py, 6, ph);
          ctx.fillRect(px + pw - 6, py, 6, ph);
          // Underside thruster glow strip
          ctx.fillStyle = `rgba(92, 225, 230, ${(0.35 * pulse).toFixed(3)})`;
          ctx.fillRect(px + 12, py + ph - 2, pw - 24, 3);
        } else {
          ctx.fillStyle = `rgba(245, 178, 86, ${(0.36 * pulse).toFixed(3)})`;
          ctx.fillRect(px, py, pw, 2);
          ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
          ctx.fillRect(px, py + ph - 3, pw, 3);
        }

        // Rivets across the beam face
        ctx.fillStyle = p.type === "moving" ? "rgba(126, 242, 246, 0.45)" : "rgba(212, 164, 90, 0.28)";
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
   * Tracks keyboard input for smooth horizontal movement and jumping.
   */
  class InputManager {
    constructor() {
      this.keys = new Set();
      this.jumpPressed = false;
      this.jumpHeld = false;
      this.interactPressed = false;
      this.releasePressed = false;
      this.onKeyDown = (e) => {
        if (["ArrowLeft", "ArrowRight", "KeyA", "KeyD", "Space", "ArrowUp", "KeyW", "KeyE", "KeyQ"].includes(e.code)) {
          e.preventDefault();
          if (["Space", "ArrowUp", "KeyW"].includes(e.code)) {
            if (!this.keys.has(e.code)) {
              this.jumpPressed = true;
            }
            this.jumpHeld = true;
          }
          if (e.code === "KeyE" && !this.keys.has("KeyE")) {
            this.interactPressed = true;
          }
          if (e.code === "KeyQ" && !this.keys.has("KeyQ")) {
            this.releasePressed = true;
          }
          this.keys.add(e.code);
        }
      };
      this.onKeyUp = (e) => {
        this.keys.delete(e.code);
        if (["Space", "ArrowUp", "KeyW"].includes(e.code)) {
          this.jumpHeld =
            this.keys.has("Space") || this.keys.has("ArrowUp") || this.keys.has("KeyW");
        }
      };
      this.onBlur = () => {
        this.keys.clear();
        this.jumpPressed = false;
        this.jumpHeld = false;
        this.interactPressed = false;
        this.releasePressed = false;
      };
    }

    init() {
      window.addEventListener("keydown", this.onKeyDown);
      window.addEventListener("keyup", this.onKeyUp);
      window.addEventListener("blur", this.onBlur);
    }

    destroy() {
      window.removeEventListener("keydown", this.onKeyDown);
      window.removeEventListener("keyup", this.onKeyUp);
      window.removeEventListener("blur", this.onBlur);
    }

    getHorizontalAxis() {
      const left = this.keys.has("ArrowLeft") || this.keys.has("KeyA") ? 1 : 0;
      const right = this.keys.has("ArrowRight") || this.keys.has("KeyD") ? 1 : 0;
      return right - left;
    }

    consumeJumpPress() {
      const pressed = this.jumpPressed;
      this.jumpPressed = false;
      return pressed;
    }

    consumeInteractPress() {
      const pressed = this.interactPressed;
      this.interactPressed = false;
      return pressed;
    }

    consumeReleasePress() {
      const pressed = this.releasePressed;
      this.releasePressed = false;
      return pressed;
    }
  }

  /**
   * Playable industrial explorer character with full 2D platformer physics
   * (gravity, jumping, coyote time, jump buffering, solid AABB collisions).
   */
  class Player {
    constructor(viewport) {
      this.viewport = viewport;
      this.width = CONFIG.PLAYER.WIDTH;
      this.height = CONFIG.PLAYER.HEIGHT;
      this.px = 0; // Center X
      this.py = 0; // Feet Y
      this.vx = 0;
      this.vy = 0;
      this.facing = 1; // 1 = right, -1 = left
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.walkCycle = 0;
      this.idleTime = 0;
      this.initialized = false;
    }

    syncToViewport() {
      if (!this.initialized && this.viewport.width > 0) {
        this.px = this.viewport.width * 0.22;
        this.py = this.viewport.height * CONFIG.FLOOR_Y_RATIO;
        this.grounded = true;
        this.initialized = true;
      } else {
        const minX = CONFIG.PLAYER.EDGE_PADDING;
        const maxX = Math.max(minX, this.viewport.width - CONFIG.PLAYER.EDGE_PADDING);
        this.px = Math.min(Math.max(this.px, minX), maxX);
      }
    }

    update(dt, input, platforms, activeBarriers = []) {
      this.extraBlockers = activeBarriers;
      this.syncToViewport();

      const axis = input.getHorizontalAxis();
      const {
        MAX_SPEED,
        ACCEL,
        AIR_ACCEL,
        FRICTION,
        AIR_DRAG,
        GRAVITY,
        MAX_FALL_SPEED,
        JUMP_VELOCITY,
        COYOTE_TIME,
        JUMP_BUFFER_TIME,
        EDGE_PADDING,
      } = CONFIG.PLAYER;

      // Carry player with the moving platform they were standing on last frame
      if (this.ridingPlatform) {
        this.px += this.ridingPlatform.dx;
        this.py += this.ridingPlatform.dy;
      }
      this.ridingPlatform = null;

      // Horizontal acceleration & drag
      const accel = this.grounded ? ACCEL : AIR_ACCEL;
      const drag = this.grounded ? FRICTION : AIR_DRAG;

      if (axis !== 0) {
        this.vx += axis * accel * dt;
        this.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, this.vx));
        this.facing = axis;
      } else {
        const drop = drag * dt;
        if (Math.abs(this.vx) <= drop) {
          this.vx = 0;
        } else {
          this.vx -= Math.sign(this.vx) * drop;
        }
      }

      // Track jump buffer & coyote time for responsive jumping
      if (input.consumeJumpPress()) {
        this.jumpBufferTimer = JUMP_BUFFER_TIME;
      } else {
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      }

      if (this.grounded) {
        this.coyoteTimer = COYOTE_TIME;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      // Execute jump if buffered and within coyote time
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.vy = -JUMP_VELOCITY;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
      }

      // Variable jump height when releasing jump early
      if (!input.jumpHeld && this.vy < -JUMP_VELOCITY * 0.45) {
        this.vy *= Math.pow(0.28, dt);
      }

      // Gravity
      this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);

      // --- Horizontal move + solid AABB collision ---
      const halfW = this.width * 0.5;
      this.px += this.vx * dt;

      const minX = EDGE_PADDING;
      const maxX = Math.max(minX, this.viewport.width - EDGE_PADDING);
      if (this.px < minX) {
        this.px = minX;
        this.vx = 0;
      } else if (this.px > maxX) {
        this.px = maxX;
        this.vx = 0;
      }

      for (const plat of [...platforms, ...this.extraBlockers]) {
        if (plat.main) continue;
        const playerTop = this.py - this.height;
        const playerBottom = this.py;
        const overlapsY = playerBottom > plat.y + 4 && playerTop < plat.y + plat.h - 2;
        if (!overlapsY) continue;

        if (this.px + halfW > plat.x && this.px - halfW < plat.x + plat.w) {
          if (this.vx > 0) {
            this.px = plat.x - halfW;
            this.vx = 0;
          } else if (this.vx < 0) {
            this.px = plat.x + plat.w + halfW;
            this.vx = 0;
          }
        }
      }

      // --- Vertical move + solid AABB collision ---
      const prevBottom = this.py;
      const prevTop = this.py - this.height;
      this.py += this.vy * dt;
      this.grounded = false;

      for (const plat of platforms) {
        const overlapsX = this.px + halfW > plat.x + 2 && this.px - halfW < plat.x + plat.w - 2;
        if (!overlapsX) continue;

        const currBottom = this.py;
        const currTop = this.py - this.height;

        // Landing on top of platform
        if (this.vy >= 0 && prevBottom <= plat.y + 12 && currBottom >= plat.y) {
          this.py = plat.y;
          this.vy = 0;
          this.grounded = true;
          this.ridingPlatform = plat.type === "moving" ? plat : null;
        } else if (!plat.main && this.vy < 0 && prevTop >= plat.y + plat.h - 10 && currTop <= plat.y + plat.h) {
          // Bumping head on underside of elevated platform
          this.py = plat.y + plat.h + this.height;
          this.vy = 0;
        }
      }

      // Safety clamp so player never falls past the main floor
      const floorY = this.viewport.height * CONFIG.FLOOR_Y_RATIO;
      if (this.py > floorY) {
        this.py = floorY;
        this.vy = 0;
        this.grounded = true;
      }

      // Update animation timers
      const speedRatio = Math.abs(this.vx) / MAX_SPEED;
      this.idleTime += dt;
      if (this.grounded && speedRatio > 0.05) {
        this.walkCycle += dt * (4.5 + speedRatio * 7.5);
      } else {
        this.walkCycle *= Math.pow(0.08, dt);
      }
    }

    getActiveBarrierRects() {
      const width = this.viewport.width;
      const height = this.viewport.height;
      const floorY = height * CONFIG.FLOOR_Y_RATIO;
      const topY = floorY - Math.max(96, height * 0.16);
      const rects = [];
      for (const b of this.barriers) {
        if (b.state === "ACTIVE") {
          const x = width * b.xRatio;
          rects.push({ x: x - 6, y: topY, w: 12, h: floorY - topY, id: b.id, hex: b.hex });
        }
      }
      return rects;
    }

    render(ctx) {
      this.syncToViewport();
      const footY = this.py;
      const speedRatio = Math.min(1, Math.abs(this.vx) / CONFIG.PLAYER.MAX_SPEED);
      const isMoving = this.grounded && speedRatio > 0.05;
      const isAirborne = !this.grounded;

      // Animation parameters
      const walkSin = Math.sin(this.walkCycle);
      const bobY = isMoving
        ? Math.abs(Math.sin(this.walkCycle)) * -3.5 * speedRatio
        : isAirborne
          ? 0
          : Math.sin(this.idleTime * 2.4) * 1.6;
      const legSwing = isMoving ? walkSin * 11 * speedRatio : isAirborne ? (this.vy < 0 ? -6 : 5) : 0;
      const armSwing = isMoving
        ? -walkSin * 9 * speedRatio
        : isAirborne
          ? -8
          : Math.sin(this.idleTime * 2.4) * 1.2;
      const lean = this.vx / CONFIG.PLAYER.MAX_SPEED * 0.09;
      const glowPulse = 0.85 + 0.15 * Math.sin(this.idleTime * 3.8);

      ctx.save();

      // Grounded contact shadow on the metal deck when near floor/platform
      if (this.grounded) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
        ctx.beginPath();
        ctx.ellipse(this.px, footY + 1, 20 + speedRatio * 3, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft warm/cyan rim aura for high figure-ground readability
      const aura = ctx.createRadialGradient(
        this.px,
        footY - 32 + bobY,
        4,
        this.px,
        footY - 32 + bobY,
        46
      );
      aura.addColorStop(0, "rgba(255, 224, 168, 0.16)");
      aura.addColorStop(0.55, "rgba(92, 225, 230, 0.06)");
      aura.addColorStop(1, "rgba(92, 225, 230, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(this.px, footY - 32 + bobY, 46, 0, Math.PI * 2);
      ctx.fill();

      // Transform to character anchor (feet center)
      ctx.translate(this.px, footY);
      ctx.scale(this.facing, 1);
      ctx.rotate(lean);

      // 1. Back leg
      this.drawLeg(ctx, -4 - legSwing * 0.85, -18 + bobY * 0.4, -legSwing * 0.5, "#232a36", "#5e431f");

      // 2. Back arm
      this.drawArm(ctx, 4 + armSwing * 0.5, -36 + bobY, armSwing * 0.7, "#3b4352", "#9c7134");

      // 3. Brass Vacuum-Tube Backpack
      ctx.save();
      ctx.translate(-15, -42 + bobY);
      // Pack frame
      ctx.fillStyle = "#5e431f";
      ctx.strokeStyle = "#d4a45a";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-6, 0, 12, 24, 3);
      ctx.fill();
      ctx.stroke();

      // Glowing glass canister inside backpack
      ctx.fillStyle = "rgba(180, 235, 242, 0.2)";
      ctx.beginPath();
      ctx.roundRect(-3, 3, 6, 16, 2);
      ctx.fill();

      ctx.shadowColor = "#5ce1e6";
      ctx.shadowBlur = 10 * glowPulse;
      ctx.fillStyle = "#7ef2f6";
      ctx.fillRect(-1.5, 5, 3, 12);
      ctx.restore();

      // 4. Front leg
      this.drawLeg(ctx, 4 + legSwing * 0.85, -18 + bobY * 0.4, legSwing * 0.5, "#364050", "#b88943");

      // 5. Torso / insulated industrial explorer coat
      ctx.save();
      ctx.translate(0, -40 + bobY);
      const coatGrad = ctx.createLinearGradient(-11, 0, 11, 24);
      coatGrad.addColorStop(0, "#d9cfc1");
      coatGrad.addColorStop(0.55, "#b3a592");
      coatGrad.addColorStop(1, "#7c6e5c");
      ctx.fillStyle = coatGrad;
      ctx.strokeStyle = "#2b241d";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-10, 2);
      ctx.lineTo(10, 2);
      ctx.lineTo(12, 23);
      ctx.lineTo(-12, 23);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Brass utility belt & buckle
      ctx.fillStyle = "#5e431f";
      ctx.fillRect(-11, 15, 22, 4);
      ctx.fillStyle = "#f0c674";
      ctx.fillRect(-3, 14.5, 8, 5);

      // Chest pressure gauge / harness strap
      ctx.strokeStyle = "#6e4c23";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-8, 2);
      ctx.lineTo(7, 15);
      ctx.stroke();

      ctx.fillStyle = "#f5a642";
      ctx.shadowColor = "#f5a642";
      ctx.shadowBlur = 6 * glowPulse;
      ctx.beginPath();
      ctx.arc(3, 8, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 6. Industrial brass & glass helmet
      ctx.save();
      ctx.translate(1, -52 + bobY);

      // Neck collar
      ctx.fillStyle = "#9c7134";
      ctx.fillRect(-7, 7, 14, 5);

      // Helmet dome
      const helmGrad = ctx.createRadialGradient(-3, -4, 2, 0, 0, 14);
      helmGrad.addColorStop(0, "#f2cf88");
      helmGrad.addColorStop(0.55, "#b88943");
      helmGrad.addColorStop(1, "#5e431f");
      ctx.fillStyle = helmGrad;
      ctx.strokeStyle = "#2b2013";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Small top antenna / filament pin
      ctx.strokeStyle = "#d4a45a";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-3, -12);
      ctx.lineTo(-4, -18);
      ctx.stroke();
      ctx.fillStyle = "#fff1d0";
      ctx.shadowColor = "#f5a642";
      ctx.shadowBlur = 7 * glowPulse;
      ctx.beginPath();
      ctx.arc(-4, -18.5, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Glowing cyan glass visor
      ctx.fillStyle = "#0e2b33";
      ctx.strokeStyle = "#e6be73";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(0, -6.5, 11.5, 10.5, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#7ef2f6";
      ctx.shadowColor = "#5ce1e6";
      ctx.shadowBlur = 10 * glowPulse;
      ctx.beginPath();
      ctx.roundRect(2, -4.5, 7.5, 6.5, 3);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Visor specular glint
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.fillRect(3.2, -3.5, 3.2, 1.5);
      ctx.restore();

      // 7. Front arm
      this.drawArm(ctx, -2 - armSwing * 0.5, -36 + bobY, -armSwing * 0.7, "#c7bba8", "#d4a45a");

      ctx.restore();
    }

    drawLeg(ctx, x, y, tilt, pantsColor, bootColor) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt * 0.04);

      ctx.fillStyle = pantsColor;
      ctx.strokeStyle = "#14161b";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-4.5, 0, 9, 13, 2);
      ctx.fill();
      ctx.stroke();

      // Heavy industrial boot
      ctx.fillStyle = bootColor;
      ctx.beginPath();
      ctx.roundRect(-4.5, 11, 12, 7, 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    drawArm(ctx, x, y, swing, sleeveColor, cuffColor) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(swing * 0.045);

      ctx.fillStyle = sleeveColor;
      ctx.strokeStyle = "#1f1d1a";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-3.8, 0, 7.6, 15, 3);
      ctx.fill();
      ctx.stroke();

      // Brass gauntlet glove
      ctx.fillStyle = cuffColor;
      ctx.beginPath();
      ctx.roundRect(-4, 12, 8, 6, 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  /**
   * Futuristic industrial HUD displaying player status, level info,
   * capstan progress, barge position, and shifting vacuum current.
   */
  class LabHUD {
    render(ctx, width, height, state) {
      const { player, capstan, currents, elapsed, levelComplete, level, lives, lifeLostTimer } = state;
      const pad = 16;
      const panelH = 52;
      const panelY = 44; // Sit cleanly below the subtle top-left nameplate
      const mono = '"Courier New", Courier, monospace';

      ctx.save();

      // --- Left Panel: Level & Player Status ---
      const leftW = Math.min(230, Math.max(175, width * 0.19));
      this.drawPanel(ctx, pad, panelY, leftW, panelH, "rgba(184, 137, 67, 0.38)");

      ctx.font = `bold 10px ${mono}`;
      ctx.fillStyle = "rgba(212, 164, 90, 0.9)";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(
        level === 1 ? "SECTOR 01  ·  VACUUM BAY" : `SECTOR 0${level}  ·  CURRENT BAY`,
        pad + 10,
        panelY + 8
      );

      const hearts = "❤️".repeat(Math.max(0, lives)) + "🖤".repeat(Math.max(0, 3 - lives));
      ctx.fillStyle = "rgba(226, 212, 186, 0.72)";
      ctx.fillText(`LIVES ${hearts}`, pad + 10, panelY + 26);

      // Compact countdown timer on the right of the left panel
      const timeLimit = level === 1 ? 90 : 75;
      const remaining = Math.max(0, timeLimit - elapsed);
      const mins = Math.floor(remaining / 60).toString().padStart(2, "0");
      const secs = Math.floor(remaining % 60).toString().padStart(2, "0");
      ctx.textAlign = "right";
      ctx.fillStyle = remaining <= 15
        ? "#ff5c5c"
        : (remaining <= 30 ? "#f5a642" : "rgba(226, 212, 186, 0.65)");
      ctx.fillText(`${mins}:${secs}`, pad + leftW - 10, panelY + 26);

      // --- Center Panel: Capstan Progress & Barge Mooring Position ---
      const centerW = Math.min(310, Math.max(210, width * 0.28));
      const centerX = width * 0.5 - centerW * 0.5;
      const isComplete = capstan.steps >= capstan.maxSteps;
      this.drawPanel(
        ctx,
        centerX,
        panelY,
        centerW,
        panelH,
        isComplete ? "rgba(92, 225, 230, 0.65)" : "rgba(245, 166, 66, 0.45)"
      );

      const pct = Math.round((capstan.steps / capstan.maxSteps) * 100);
      ctx.font = `bold 10px ${mono}`;
      ctx.textAlign = "left";
      ctx.fillStyle = isComplete ? "#7ef2f6" : "rgba(245, 182, 92, 0.95)";
      ctx.fillText(
        isComplete ? "BARGE DOCKED" : `CAPSTAN  ${capstan.steps}/${capstan.maxSteps}`,
        centerX + 10,
        panelY + 8
      );

      // Barge normalized distance remaining to dock
      const bargeDistM = Math.max(0, (1 - capstan.windProgress) * 18.0).toFixed(1);
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(226, 212, 186, 0.78)";
      ctx.fillText(`BARGE ${bargeDistM}m  ·  ${pct}%`, centerX + centerW - 10, panelY + 8);

      // Segmented ratchet progress bar
      const segCount = capstan.maxSteps;
      const barX = centerX + 10;
      const barY = panelY + 28;
      const barW = centerW - 20;
      const gap = 4;
      const segW = (barW - gap * (segCount - 1)) / segCount;
      for (let i = 0; i < segCount; i += 1) {
        const filled = i < capstan.steps;
        ctx.fillStyle = filled
          ? (isComplete ? "#7ef2f6" : "#f5a642")
          : "rgba(255, 255, 255, 0.08)";
        ctx.fillRect(barX + i * (segW + gap), barY, segW, 10);
      }

      // --- Right Panel: Shifting Vacuum Current ---
      const rightW = Math.min(200, Math.max(155, width * 0.17));
      const rightX = width - rightW - pad;
      const absStr = Math.abs(currents.strength);
      this.drawPanel(
        ctx,
        rightX,
        panelY,
        rightW,
        panelH,
        absStr > 0.25
          ? (currents.strength > 0 ? "rgba(245, 146, 56, 0.65)" : "rgba(92, 225, 230, 0.65)")
          : "rgba(184, 137, 67, 0.35)"
      );

      ctx.font = `bold 10px ${mono}`;
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(226, 212, 186, 0.85)";
      ctx.fillText("CURRENT", rightX + 10, panelY + 8);

      ctx.textAlign = "right";
      ctx.fillStyle = absStr < 0.15
        ? "rgba(226, 212, 186, 0.65)"
        : (currents.strength > 0 ? "#f5a642" : "#7ef2f6");
      ctx.fillText(currents.stateLabel, rightX + rightW - 10, panelY + 8);

      // Center-zero bidirectional meter
      const cBarX = rightX + 10;
      const cBarY = panelY + 29;
      const cBarW = rightW - 20;
      const cBarH = 8;
      const midX = cBarX + cBarW * 0.5;
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.fillRect(cBarX, cBarY, cBarW, cBarH);

      const fillW = currents.strength * cBarW * 0.5;
      ctx.fillStyle = currents.strength >= 0 ? "#f5a642" : "#5ce1e6";
      if (fillW >= 0) ctx.fillRect(midX, cBarY, fillW, cBarH);
      else ctx.fillRect(midX + fillW, cBarY, -fillW, cBarH);

      ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
      ctx.fillRect(midX - 0.5, cBarY - 2, 1, cBarH + 4);

      // --- Guided Level 1 Objective Strip ---
      let guideText = "";
      let guideColor = "#f5a642";
      if (levelComplete) {
        guideText = "LEVEL 1 COMPLETE  ·  BARGE SAFELY DOCKED   —   PRESS [R] TO REPLAY";
        guideColor = "#7ef2f6";
      } else if (capstan.steps === 0 && !capstan.inRange) {
        guideText = "STEP 1 / 2  ·  USE [A / D] TO WALK TO THE GLOWING CAPSTAN";
      } else if (capstan.steps < capstan.maxSteps) {
        guideText = `STEP 2 / 2  ·  PRESS [E] TO WIND THE CAPSTAN (${capstan.steps}/${capstan.maxSteps})`;
        guideColor = "#7ef2f6";
      }
      if (guideText) {
        ctx.font = `bold 11px ${mono}`;
        const tw = ctx.measureText(guideText).width;
        const gx = width * 0.5;
        const gy = panelY + panelH + 22;
        ctx.fillStyle = "rgba(8, 10, 14, 0.78)";
        ctx.strokeStyle = guideColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(gx - tw * 0.5 - 16, gy - 13, tw + 32, 26, 13);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#fff1d0";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(guideText, gx, gy + 0.5);
      }

      // --- Subtle Floor Guide Marker pointing toward capstan before first turn ---
      if (!levelComplete && capstan.steps === 0 && !capstan.inRange) {
        const capX = width * 0.5;
        const floorY = height * CONFIG.FLOOR_Y_RATIO;
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5);
        const dir = player.px < capX ? 1 : -1;
        const arrowX = capX - dir * 56 + dir * Math.sin(elapsed * 5) * 6;
        ctx.fillStyle = `rgba(245, 166, 66, ${(0.45 + 0.45 * pulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(arrowX + dir * 10, floorY - 26);
        ctx.lineTo(arrowX - dir * 6, floorY - 35);
        ctx.lineTo(arrowX - dir * 6, floorY - 17);
        ctx.closePath();
        ctx.fill();
      }

      // Brief floating "Life Lost!" banner on damage
      if (lifeLostTimer > 0) {
        const a = Math.min(1, lifeLostTimer * 1.6);
        ctx.font = `bold 20px ${mono}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(255, 92, 92, ${a.toFixed(3)})`;
        ctx.fillText("LIFE LOST!", width * 0.5, height * 0.24 - (1.2 - lifeLostTimer) * 18);
      }

      // --- Subtle Bottom Controls Strip ---
      const hint = "A / D  MOVE   ·   SPACE / W  JUMP   ·   E  WIND CAPSTAN   ·   Q  RELEASE";
      ctx.font = `10px ${mono}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(226, 212, 186, 0.48)";
      ctx.fillText(hint, width * 0.5, height - 14);

      ctx.restore();
    }

    drawPanel(ctx, x, y, w, h, borderColor) {
      ctx.fillStyle = "rgba(8, 10, 14, 0.78)";
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 5);
      ctx.fill();
      ctx.stroke();

      // Subtle brass corner tick accent
      ctx.fillStyle = borderColor;
      ctx.fillRect(x, y + 6, 2.5, h - 12);
    }
  }

  /**
   * Three colour-coded laboratory energy barriers (red, amber, cyan)
   * with a repeating phase cycle: ACTIVE -> WARNING -> OPEN.
   */
  class BarrierSystem {
    constructor(viewport) {
      this.viewport = viewport;
      this.elapsed = 0;
      this.cycleDuration = 6.0; // seconds per full phase loop
      this.barriers = [
        { id: "red", xRatio: 0.34, color: "255, 76, 76", hex: "#ff5c5c", phaseOffset: 0.0, state: "ACTIVE" },
        { id: "amber", xRatio: 0.66, color: "245, 166, 66", hex: "#f5a642", phaseOffset: 2.0, state: "ACTIVE" },
        { id: "cyan", xRatio: 0.86, color: "92, 225, 230", hex: "#5ce1e6", phaseOffset: 4.0, state: "ACTIVE" },
      ];
    }

    setLevel(level) {
      this.cycleDuration = level >= 2 ? 3.6 : 6.0;
    }

    update(dt) {
      this.elapsed += dt;
      for (const b of this.barriers) {
        const t = (this.elapsed + b.phaseOffset) % this.cycleDuration;
        if (this.cycleDuration <= 4.0) {
          // Level 2 tighter barrier windows
          if (t < 1.8) {
            b.state = "ACTIVE";
          } else if (t < 2.45) {
            b.state = "WARNING";
          } else {
            b.state = "OPEN";
          }
        } else {
          if (t < 2.6) {
            b.state = "ACTIVE";
          } else if (t < 3.6) {
            b.state = "WARNING";
          } else {
            b.state = "OPEN";
          }
        }
      }
    }

    getActiveBarrierRects() {
      const width = this.viewport.width;
      const height = this.viewport.height;
      const floorY = height * CONFIG.FLOOR_Y_RATIO;
      const topY = floorY - Math.max(96, height * 0.16);
      const rects = [];
      for (const b of this.barriers) {
        if (b.state === "ACTIVE") {
          const x = width * b.xRatio;
          rects.push({ x: x - 6, y: topY, w: 12, h: floorY - topY, id: b.id, hex: b.hex });
        }
      }
      return rects;
    }

    render(ctx) {
      const width = this.viewport.width;
      const height = this.viewport.height;
      if (width <= 0 || height <= 0) return;

      const floorY = height * CONFIG.FLOOR_Y_RATIO;
      const topY = floorY - Math.max(96, height * 0.16);

      for (const b of this.barriers) {
        const x = width * b.xRatio;
        const flicker = 0.85 + 0.15 * Math.sin(this.elapsed * 9 + b.phaseOffset);

        ctx.save();

        // Floor and ceiling brass emitter pylons
        ctx.fillStyle = "#181c24";
        ctx.strokeStyle = b.state === "OPEN" ? "rgba(184, 137, 67, 0.35)" : b.hex;
        ctx.lineWidth = 1.4;
        ctx.fillRect(x - 10, floorY - 8, 20, 8);
        ctx.strokeRect(x - 10, floorY - 8, 20, 8);
        ctx.fillRect(x - 8, topY - 8, 16, 8);
        ctx.strokeRect(x - 8, topY - 8, 16, 8);

        if (b.state === "ACTIVE") {
          // Solid glowing energy barrier beam
          const glow = ctx.createLinearGradient(x - 18, 0, x + 18, 0);
          glow.addColorStop(0, `rgba(${b.color}, 0)`);
          glow.addColorStop(0.5, `rgba(${b.color}, ${(0.42 * flicker).toFixed(3)})`);
          glow.addColorStop(1, `rgba(${b.color}, 0)`);
          ctx.fillStyle = glow;
          ctx.fillRect(x - 18, topY, 36, floorY - 8 - topY);

          ctx.strokeStyle = b.hex;
          ctx.shadowColor = b.hex;
          ctx.shadowBlur = 14 * flicker;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(x, topY);
          ctx.lineTo(x, floorY - 8);
          ctx.stroke();

          ctx.strokeStyle = "#fff8ee";
          ctx.lineWidth = 1.1;
          ctx.stroke();
        } else if (b.state === "WARNING") {
          // Rapidly pulsing dashed warning beam
          const blink = Math.sin(this.elapsed * 22) > 0;
          ctx.strokeStyle = `rgba(${b.color}, ${blink ? "0.9" : "0.25"})`;
          ctx.lineWidth = 2.6;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(x, topY);
          ctx.lineTo(x, floorY - 8);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          // Open safe state: very faint dotted guide line
          ctx.strokeStyle = `rgba(${b.color}, 0.16)`;
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 10]);
          ctx.beginPath();
          ctx.moveTo(x, topY);
          ctx.lineTo(x, floorY - 8);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Small state indicator label above emitter
        ctx.shadowBlur = 0;
        ctx.font = 'bold 9px "Courier New", Courier, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillStyle = b.state === "OPEN" ? `rgba(${b.color}, 0.72)` : b.hex;
        const badgeText = b.state === "OPEN" ? "SAFE" : (b.state === "WARNING" ? "WAIT" : "BLOCKED");
        ctx.fillText(badgeText, x, topY - 12);

        ctx.restore();
      }

      // Compact bottom-right barrier phase timing strip
      const stripW = 196;
      const stripH = 26;
      const sx = width - stripW - 18;
      const sy = height - stripH - 12;
      ctx.save();
      ctx.fillStyle = "rgba(8, 10, 14, 0.76)";
      ctx.strokeStyle = "rgba(184, 137, 67, 0.3)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(sx, sy, stripW, stripH, 4);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 9px "Courier New", Courier, monospace';
      ctx.textBaseline = "middle";
      const cellW = stripW / 3;
      this.barriers.forEach((b, idx) => {
        const cx = sx + idx * cellW + cellW * 0.5;
        const dotColor = b.state === "OPEN" ? `rgba(${b.color}, 0.35)` : b.hex;
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(cx - 20, sy + stripH * 0.5, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = b.state === "OPEN" ? "#d6fcff" : (b.state === "WARNING" ? "#ffe0a8" : b.hex);
        ctx.textAlign = "left";
        const shortState = b.state === "OPEN" ? "OPEN" : (b.state === "WARNING" ? "WARN" : "LOCK");
        ctx.fillText(shortState, cx - 12, sy + stripH * 0.5 + 0.5);
      });
      ctx.restore();
    }
  }

  /**
   * Main engine managing the animation loop and subsystems.
   */
  class Game {
    constructor(canvas) {
      this.viewport = new Viewport(canvas);
      this.audio = new AudioEngine();
      this.renderer = new LabRenderer();
      this.currents = new CurrentSystem(this.viewport);
      this.capstan = new CapstanMechanism(this.viewport);
      this.leftCapstan = new CapstanMechanism(this.viewport);
      this.leftCapstan.xRatio = 0.22;
      this.leftCapstan.scale = 0.105;
      this.leftCapstan.maxSteps = 8;
      this.platformManager = new PlatformManager(this.viewport);
      this.barriers = new BarrierSystem(this.viewport);
      this.anodes = new GlassAnodeSystem(this.viewport);
      this.hud = new LabHUD();
      this.input = new InputManager();
      this.player = new Player(this.viewport);
      this.started = false;
      this.level = 1;
      this.unlockedLevel = 1;
      this.levelCompleted = false;
      this.levelFailed = false;
      this.lives = 3;
      this.damageCooldown = 0;
      this.lifeLostTimer = 0;
      this.damageFlash = 0;
      this.running = false;
      this.rafId = null;
      this.lastTimestamp = 0;
      this.elapsed = 0;
      this.loop = this.loop.bind(this);
    }

    beginGameplay() {
      if (this.started) return;
      this.started = true;
      this.audio.unlock();
      const overlay = document.getElementById("start-overlay");
      if (overlay) {
        overlay.classList.add("is-hidden");
      }
    }

    showLevelComplete() {
      if (this.levelCompleted) return;
      this.levelCompleted = true;
      this.audio.playLevelComplete();
      if (this.level >= this.unlockedLevel) {
        this.unlockedLevel = Math.min(2, this.level + 1);
      }

      const overlay = document.getElementById("level-complete-overlay");
      const eyebrow = document.getElementById("complete-eyebrow");
      const title = document.getElementById("complete-title");
      const msg = document.getElementById("complete-message");
      const timeEl = document.getElementById("complete-time");
      const nextEl = document.getElementById("complete-next");
      const btn = document.getElementById("continue-btn");

      const mins = Math.floor(this.elapsed / 60).toString().padStart(2, "0");
      const secs = Math.floor(this.elapsed % 60).toString().padStart(2, "0");

      if (eyebrow) eyebrow.textContent = this.level === 1 ? "LEVEL 1 CLEARED" : "ALL SECTORS CLEARED";
      if (title) title.textContent = this.level === 1 ? "LEVEL 1 COMPLETED" : "GAME COMPLETED";
      if (msg) {
        msg.textContent = this.level === 1
          ? "You operated the tungsten capstan and hauled the heavy industrial barge safely into its berth."
          : "Both barges are safely docked! You mastered the tungsten-glow capstan laboratory.";
      }
      if (timeEl) timeEl.textContent = `${mins}:${secs}`;
      if (nextEl) {
        nextEl.textContent = this.level === 1
          ? "LEVEL 2 — DUAL-TARGET CHAMBER"
          : "PLAY AGAIN FROM LEVEL 1";
      }
      if (btn) {
        btn.textContent = this.level === 1 ? "CONTINUE TO LEVEL 2" : "PLAY AGAIN";
      }
      if (overlay) overlay.classList.remove("is-hidden");
    }

    showLevelFailed(reason = "Chamber time expired before the barge was safely docked.") {
      if (this.levelFailed || this.levelCompleted) return;
      this.levelFailed = true;
      this.audio.playBarrierToggle();
      const failMsg = document.getElementById("fail-message");
      if (failMsg) failMsg.textContent = reason;
      const overlay = document.getElementById("game-over-overlay");
      if (overlay) overlay.classList.remove("is-hidden");
    }

    applyDamage(source) {
      if (this.damageCooldown > 0 || this.levelCompleted || this.levelFailed) return;
      this.lives = Math.max(0, this.lives - 1);
      this.damageCooldown = 1.4;
      this.lifeLostTimer = 1.2;
      this.damageFlash = 0.45;
      this.audio.playLifeLost();
      if (this.lives <= 0) {
        this.showLevelFailed(`All three lives lost (${source}).`);
      }
    }

    advanceLevel() {
      const overlay = document.getElementById("level-complete-overlay");
      if (overlay) overlay.classList.add("is-hidden");

      if (this.level === 1 && this.unlockedLevel >= 2) {
        this.level = 2;
      } else if (this.level >= 2) {
        this.level = 1;
      }
      this.capstan.maxSteps = this.level === 1 ? 8 : 10;
      this.platformManager.setLevel(this.level);
      this.barriers.setLevel(this.level);
      this.resetLevel();
    }

    start() {
      if (this.running) return;
      this.viewport.init();
      this.platformManager.update(0);
      this.input.init();

      const startBtn = document.getElementById("start-btn");
      if (startBtn) {
        startBtn.addEventListener("click", () => this.beginGameplay(), { once: true });
      }
      const continueBtn = document.getElementById("continue-btn");
      if (continueBtn) {
        continueBtn.addEventListener("click", () => this.advanceLevel());
      }
      const retryBtn = document.getElementById("retry-btn");
      if (retryBtn) {
        retryBtn.addEventListener("click", () => this.resetLevel());
      }
      const muteBtn = document.getElementById("mute-btn");
      if (muteBtn) {
        muteBtn.addEventListener("click", () => {
          this.audio.unlock();
          const muted = this.audio.toggleMute();
          muteBtn.textContent = muted ? "SOUND: OFF" : "SOUND: ON";
          muteBtn.classList.toggle("is-muted", muted);
        });
      }

      // Bind mobile touch controls seamlessly into InputManager
      const bindHold = (id, keyCode) => {
        const el = document.getElementById(id);
        if (!el) return;
        const down = (e) => {
          e.preventDefault();
          this.audio.unlock();
          el.classList.add("is-pressed");
          this.input.keys.add(keyCode);
          if (keyCode === "Space") {
            this.input.jumpPressed = true;
            this.input.jumpHeld = true;
          } else if (keyCode === "KeyE") {
            this.input.interactPressed = true;
          } else if (keyCode === "KeyQ") {
            this.input.releasePressed = true;
          }
        };
        const up = (e) => {
          e.preventDefault();
          el.classList.remove("is-pressed");
          this.input.keys.delete(keyCode);
          if (keyCode === "Space") {
            this.input.jumpHeld = false;
          }
        };
        el.addEventListener("pointerdown", down);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
        el.addEventListener("pointerleave", up);
      };
      bindHold("touch-left", "ArrowLeft");
      bindHold("touch-right", "ArrowRight");
      bindHold("touch-jump", "Space");
      bindHold("touch-wind", "KeyE");
      bindHold("touch-release", "KeyQ");
      window.addEventListener("keydown", (e) => {
        if (!this.started && e.code === "Enter") {
          this.beginGameplay();
        } else if (this.started && this.levelCompleted && e.code === "Enter") {
          this.advanceLevel();
        } else if (this.started && this.levelFailed && e.code === "Enter") {
          this.resetLevel();
        } else if (this.started && e.code === "KeyR") {
          this.resetLevel();
        }
      });

      this.running = true;
      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    resetLevel() {
      this.levelCompleted = false;
      this.levelFailed = false;
      this.lives = 3;
      this.damageCooldown = 0;
      this.lifeLostTimer = 0;
      this.damageFlash = 0;
      const winOverlay = document.getElementById("level-complete-overlay");
      const loseOverlay = document.getElementById("game-over-overlay");
      if (winOverlay) winOverlay.classList.add("is-hidden");
      if (loseOverlay) loseOverlay.classList.add("is-hidden");
      for (const c of [this.capstan, this.leftCapstan]) {
        c.steps = 0;
        c.targetAngle = 0;
        c.angle = 0;
        c.angularVel = 0;
        c.windProgress = 0;
        c.chainOffset = 0;
        c.sparks = [];
      }
      this.player.px = this.viewport.width * 0.22;
      this.player.py = this.viewport.height * CONFIG.FLOOR_Y_RATIO;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.facing = 1;
      this.elapsed = 0;
    }

    stop() {
      if (!this.running) return;
      this.running = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.input.destroy();
      this.viewport.destroy();
    }

    update(dt) {
      this.renderer.update(dt);
      this.currents.update(dt, this.level);
      this.platformManager.update(dt);
      this.barriers.update(dt);
      this.anodes.update(dt);
      this.damageCooldown = Math.max(0, this.damageCooldown - dt);
      this.lifeLostTimer = Math.max(0, this.lifeLostTimer - dt);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);

      if (this.started && !this.levelCompleted && !this.levelFailed) {
        this.elapsed += dt;
        const timeLimit = this.level === 1 ? 90 : 75;
        if (this.elapsed >= timeLimit) {
          this.showLevelFailed("Chamber time expired before the barge was safely docked.");
          return;
        }
        const wasGrounded = this.player.grounded;
        const prevVy = this.player.vy;
        const prevRightSteps = this.capstan.steps;
        const prevLeftSteps = this.leftCapstan.steps;
        const activeBarriers = this.barriers.getActiveBarrierRects();

        this.player.update(
          dt,
          this.input,
          this.platformManager.getRects(),
          activeBarriers
        );
        if (wasGrounded && !this.player.grounded && this.player.vy < -100) {
          this.audio.playJump();
        } else if (!wasGrounded && this.player.grounded && prevVy > 120) {
          this.audio.playLand();
        }

        const pHalfW = this.player.width * 0.5;
        const pLeft = this.player.px - pHalfW;
        const pRight = this.player.px + pHalfW;
        const pTop = this.player.py - this.player.height;
        const pBottom = this.player.py;
        for (const b of activeBarriers) {
          if (pRight > b.x - 4 && pLeft < b.x + b.w + 4 && pBottom > b.y && pTop < b.y + b.h) {
            this.applyDamage("blocked energy barrier");
            break;
          }
        }
        for (const a of this.anodes.getHazardRects(this.level)) {
          if (pRight > a.x && pLeft < a.x + a.w && pBottom > a.y && pTop < a.y + a.h) {
            this.applyDamage("overheating glass anode");
            break;
          }
        }

        this.capstan.update(dt, this.player, this.input, this.currents.getForce());
        if (this.level >= 2) {
          this.leftCapstan.update(dt, this.player, this.input, -this.currents.getForce() * 0.85);
        }
        this.input.consumeInteractPress();
        this.input.consumeReleasePress();
        if (this.capstan.steps !== prevRightSteps || this.leftCapstan.steps !== prevLeftSteps) {
          this.audio.playRatchetClick();
        }

        const rightDockX = this.viewport.width * 0.70;
        const rightDockY = this.viewport.height * 0.19;
        const rightDist = Math.hypot(this.capstan.barge.x - rightDockX, this.capstan.barge.y - rightDockY);
        const rightDone = this.capstan.windProgress > 0.95 && rightDist < 38;

        const leftDist = Math.hypot(this.leftCapstan.barge.x - rightDockX, this.leftCapstan.barge.y - rightDockY);
        const leftDone = this.level < 2 || (this.leftCapstan.windProgress > 0.95 && leftDist < 38);

        if (rightDone && leftDone) {
          this.showLevelComplete();
        }
      } else {
        this.player.syncToViewport();
        this.capstan.update(dt, null, null, this.currents.getForce());
        if (this.level >= 2) {
          this.leftCapstan.update(dt, null, null, -this.currents.getForce() * 0.85);
        }
      }
    }

    render() {
      const ctx = this.viewport.ctx;
      const shake = this.capstan.getShakeOffset();
      ctx.save();
      ctx.translate(shake.x, shake.y);
      this.renderer.render(
        ctx,
        this.viewport.width,
        this.viewport.height,
        this.elapsed,
        this.level
      );
      this.currents.render(ctx, this.viewport.width, this.viewport.height);
      this.capstan.render(ctx);
      if (this.level >= 2) {
        this.leftCapstan.render(ctx);
      }
      this.platformManager.render(
        ctx,
        this.viewport.width,
        this.viewport.height,
        this.elapsed
      );
      this.barriers.render(ctx);
      this.anodes.render(ctx, this.level);
      this.player.render(ctx);
      ctx.restore();

      if (this.damageFlash > 0) {
        ctx.fillStyle = `rgba(255, 62, 62, ${(this.damageFlash * 0.35).toFixed(3)})`;
        ctx.fillRect(0, 0, this.viewport.width, this.viewport.height);
      }

      // Screen-space industrial HUD (shown once gameplay begins)
      if (this.started) {
        this.hud.render(ctx, this.viewport.width, this.viewport.height, {
          player: this.player,
          capstan: this.capstan,
          currents: this.currents,
          elapsed: this.elapsed,
          level: this.level,
          levelComplete: this.levelCompleted,
          lives: this.lives,
          lifeLostTimer: this.lifeLostTimer,
        });
      }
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
