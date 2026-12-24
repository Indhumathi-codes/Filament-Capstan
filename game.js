/**
 * Filament Capstan
 * Core project scaffolding and rendering loop (no gameplay implemented yet).
 */

(() => {
  "use strict";

  const CONFIG = Object.freeze({
    MAX_DELTA_TIME: 0.05, // Clamp dt to prevent large jumps on tab switch
    GRID_SPACING: 64,
    MAJOR_GRID_EVERY: 4,
    TUBE_COUNT: 5,
  });

  const THEME = Object.freeze({
    bgCore: "#151210",
    bgEdge: "#08090c",
    gridMinor: "rgba(184, 137, 67, 0.045)",
    gridMajor: "rgba(184, 137, 67, 0.095)",
    filamentCore: "rgba(255, 198, 122, 0.32)",
    filamentWarm: "rgba(245, 130, 48, 0.14)",
    filamentZero: "rgba(245, 130, 48, 0)",
    brassLine: "rgba(184, 137, 67, 0.18)",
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
   * Renders the atmospheric dark vacuum tube laboratory backdrop.
   */
  class LabRenderer {
    constructor() {
      // Normalized horizontal positions and subtle phase offsets for ambient tube glows
      this.ambientTubes = Array.from({ length: CONFIG.TUBE_COUNT }, (_, i) => ({
        xRatio: (i + 0.5) / CONFIG.TUBE_COUNT,
        yRatio: i % 2 === 0 ? 0.24 : 0.76,
        radiusFactor: i % 2 === 0 ? 0.22 : 0.18,
        phase: i * 1.37,
        speed: 0.7 + (i % 3) * 0.25,
      }));
    }

    render(ctx, width, height, elapsed) {
      this.drawBackground(ctx, width, height);
      this.drawCalibrationGrid(ctx, width, height);
      this.drawAmbientFilaments(ctx, width, height, elapsed);
      this.drawHorizonRail(ctx, width, height);
    }

    drawBackground(ctx, width, height) {
      const centerX = width * 0.5;
      const centerY = height * 0.5;
      const radius = Math.max(width, height) * 0.72;

      const gradient = ctx.createRadialGradient(
        centerX,
        centerY,
        radius * 0.08,
        centerX,
        centerY,
        radius
      );
      gradient.addColorStop(0, THEME.bgCore);
      gradient.addColorStop(1, THEME.bgEdge);

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }

    drawCalibrationGrid(ctx, width, height) {
      const step = CONFIG.GRID_SPACING;
      const majorEvery = CONFIG.MAJOR_GRID_EVERY;

      ctx.save();
      ctx.lineWidth = 1;

      // Vertical lines
      for (let x = 0, i = 0; x <= width; x += step, i += 1) {
        ctx.strokeStyle = i % majorEvery === 0 ? THEME.gridMajor : THEME.gridMinor;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
        ctx.stroke();
      }

      // Horizontal lines
      for (let y = 0, j = 0; y <= height; y += step, j += 1) {
        ctx.strokeStyle = j % majorEvery === 0 ? THEME.gridMajor : THEME.gridMinor;
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
        ctx.stroke();
      }

      ctx.restore();
    }

    drawAmbientFilaments(ctx, width, height, elapsed) {
      const baseDim = Math.min(width, height);

      for (const tube of this.ambientTubes) {
        const flicker = 0.85 + 0.15 * Math.sin(elapsed * tube.speed + tube.phase);
        const x = width * tube.xRatio;
        const y = height * tube.yRatio;
        const radius = baseDim * tube.radiusFactor * (0.95 + 0.05 * flicker);

        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, THEME.filamentWarm);
        glow.addColorStop(1, THEME.filamentZero);

        ctx.save();
        ctx.globalAlpha = flicker;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Subtle glass tube silhouette core
        const coreW = 2;
        const coreH = Math.max(18, baseDim * 0.032);
        ctx.fillStyle = THEME.filamentCore;
        ctx.fillRect(x - coreW * 0.5, y - coreH * 0.5, coreW, coreH);
        ctx.restore();
      }
    }

    drawHorizonRail(ctx, width, height) {
      const railY = Math.floor(height * 0.82) + 0.5;
      ctx.save();
      ctx.strokeStyle = THEME.brassLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, railY);
      ctx.lineTo(width, railY);
      ctx.stroke();
      ctx.restore();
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
