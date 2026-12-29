/* ==========================================================================
   G0741: Horology Inclinometer — Phase 6 Steep Switchback Pathways & Sprites
   HTML5 Canvas · Pure CSS · Vanilla JavaScript (Zero External Engines)
   --------------------------------------------------------------------------
   Sections:
     1. Configuration & Stage Blueprints (CONFIG)
     2. Custom Game State (GAME_STATE)
     3. Cached DOM References
     4. Factories & Stage/Reset Lifecycle
     5. DPR-Aware Canvas Sizing & Coordinate Mapping
     6. Input Controller (Keyboard + Mouse Drag + Pallet Click)
     7. Sub-Stepped 4-Way Gravity Physics, Switchback Sprite Collisions & Load
     8. Procedural Pocket Watch, Switchback Pathways, Gravity Compass & Renderer
     9. Diffed HUD Synchronizer
    10. Main requestAnimationFrame Game Loop & Boot
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     1. CONFIGURATION & BLUEPRINTS
     ------------------------------------------------------------------------ */
  const CONFIG = Object.freeze({
    TITLE: "G0741: Horology Inclinometer",
    PHASE: 20,
    MAX_DT: 0.05, // seconds — protects physics against tab switches

    // Virtual pocket-watch coordinate space (origin 0,0 = watch center)
    WATCH: Object.freeze({
      OUTER_RADIUS: 424,
      BEZEL_INNER_RADIUS: 378,
      DIAL_RADIUS: 356,
      INNER_PLAY_RADIUS: 342,
      FLOOR_Y: 278, // solid lower deck chord inside watch chamber
      CROWN_OFFSET_Y: -456,
      VIEW_PAD_X: 980,
      VIEW_PAD_Y: 1025,
      CENTER_OFFSET_Y: 51, // shifts watch down so the top bow ring stays unclipped
      MAX_TILT_DEG: 45,
      TILT_SPEED_DEG: 52,
      TILT_RETURN_RATE: 3.4,
      IDLE_SWAY_DEG: 0.75,
      IDLE_SWAY_SPEED: 0.55,
    }),

    // Phase 2 tuned 2D platformer physics constants
    PHYSICS: Object.freeze({
      GRAVITY: 1180,
      FALL_GRAVITY_MULT: 1.18, // crisp downward arc
      MAX_FALL_SPEED: 920,
      MOVE_ACCEL: 2450,
      AIR_ACCEL: 1950,
      MAX_SPEED_X: 258,
      GROUND_FRICTION: 2050,
      AIR_DRAG: 520,
      JUMP_VELOCITY: -588,
      JUMP_CUT_MULT: 0.52, // variable jump height on early release
      FAST_FALL_ACCEL: 680, // holding S / ArrowDown midair
      COYOTE_TIME: 0.11,
      JUMP_BUFFER_TIME: 0.11,
      SUBSTEP_MAX_DISP: 5, // prevents tunneling through thin platforms
      MOUSE_DEADZONE: 12,
      MOUSE_FULL_SPEED_DIST: 72,
      MOUSE_JUMP_THRESHOLD_Y: 24,
    }),

    // Phase 3 dual plumb bob & inclinometer torque balance constants
    PLUMB_BOBS: Object.freeze({
      RAIL_HALF_W: 90, // local X span along inclinometer beam (-90 .. +90)
      RAIL_LOCAL_Y: 9, // pin seat just beneath the beam body
      MIN_RATIO: 0.22,
      MAX_RATIO: 1.0,
      INITIAL_LEFT: -0.82,
      INITIAL_RIGHT: 0.54, // starts gently left-heavy so player balances immediately
      CORD_LEN: 56,
      BOB_RADIUS: 13,
      HIT_RADIUS: 27, // generous drag hit area around bob & carriage
      ADJUST_SPEED: 0.85, // normalized arm fraction per second
      TRIM_SPEED: 0.55, // synchronized Q/E trim speed
      TORQUE_TO_DEG: 48,
      PLAYER_TORQUE_FACTOR: 0.42,
      SPRING_K: 18.0,
      DAMPING: 5.8,
      PENDULUM_K: 38.0,
      PENDULUM_DAMP: 4.8,
      BALANCED_TOL_DEG: 2.5,
      ADJUSTING_TOL_DEG: 12.0,
    }),

    // Phase 10: Level 3 connected narrow brass staircase platforms (stepped elevations)
    STAIRCASE_PLATFORMS: Object.freeze([
      { id: "stair_1", x: -242, y: 222, w: 68, h: 11, step: 1 },
      { id: "stair_2", x: -178, y: 186, w: 60, h: 11, step: 2 },
      { id: "stair_3", x: -116, y: 150, w: 54, h: 11, step: 3 },
      { id: "stair_4", x: 116, y: 150, w: 54, h: 11, step: 4 },
      { id: "stair_5", x: 178, y: 186, w: 60, h: 11, step: 5 },
      { id: "stair_6", x: 242, y: 222, w: 68, h: 11, step: 6 },
    ]),

    // Phase 7: Moving mainspring coil mechanical obstacles (predictable patrol routes)
    MAINSPRING_COILS: Object.freeze([
      {
        id: "coil_left_shaft",
        cx: -214,
        cy: 22,
        ampX: 0,
        ampY: 64,
        speed: 1.35,
        phase: 0,
        radius: 17,
        warnDist: 82,
      },
      {
        id: "coil_right_shaft",
        cx: 214,
        cy: 22,
        ampX: 0,
        ampY: 64,
        speed: 1.35,
        phase: Math.PI,
        radius: 17,
        warnDist: 82,
      },
      {
        id: "coil_lower_sweep",
        cx: 0,
        cy: 232,
        ampX: 118,
        ampY: 0,
        speed: 1.15,
        phase: 0.7,
        radius: 16,
        warnDist: 88,
      },
    ]),

    // Phase 6: Steep switchback pathways (horizontal, vertical & inclined 2D rails)
    SWITCHBACK_SEGMENTS: Object.freeze([
      // Upper-left horizontal entry ledge -> steep right-down incline
      { id: "sb_top_l", x: -214, y: -154, w: 88, h: 12, angleDeg: 0, kind: "horizontal", dir: 1 },
      { id: "sb_ramp_1", x: -136, y: -124, w: 96, h: 11, angleDeg: 28, kind: "inclined", dir: 1 },
      // Vertical left guide shaft
      { id: "sb_wall_l", x: -266, y: -32, w: 12, h: 108, angleDeg: 0, kind: "vertical", dir: 1 },
      // Mid-right steep left-down switchback ramp -> horizontal catch
      { id: "sb_ramp_2", x: 146, y: -54, w: 104, h: 11, angleDeg: -30, kind: "inclined", dir: -1 },
      { id: "sb_wall_r", x: 266, y: -32, w: 12, h: 108, angleDeg: 0, kind: "vertical", dir: 1 },
      // Lower switchback return ramps leading cleanly above lower_deck
      { id: "sb_ramp_3", x: -146, y: 144, w: 102, h: 11, angleDeg: 26, kind: "inclined", dir: 1 },
      { id: "sb_ramp_4", x: 146, y: 144, w: 102, h: 11, angleDeg: -26, kind: "inclined", dir: -1 },
    ]),

    // Phase 5: 90° clockwise gravity shift every 5th successful player action
    GRAVITY_SHIFT: Object.freeze({
      ACTIONS_PER_SHIFT: 5,
      DIRECTIONS: Object.freeze([
        { index: 0, deg: 0, arrow: "↓", label: "DOWN", gx: 0, gy: 1, rx: 1, ry: 0 },
        { index: 1, deg: 90, arrow: "←", label: "LEFT", gx: -1, gy: 0, rx: 0, ry: 1 },
        { index: 2, deg: 180, arrow: "↑", label: "UP", gx: 0, gy: -1, rx: -1, ry: 0 },
        { index: 3, deg: 270, arrow: "→", label: "RIGHT", gx: 1, gy: 0, rx: 0, ry: -1 },
      ]),
    }),

    // Phase 4 escapement pallet inclinometer puzzle parameters & stages
    ESCAPEMENT: Object.freeze({
      ARC_RADIUS: 104,
      PALLET_BIAS_TORQUE: 0.14, // Pallet A = -0.14, Pallet B = +0.14
      PALLET_HIT_RADIUS: 22,
      PALLET_POSITIONS: Object.freeze({
        left: Object.freeze({ x: -58, y: -38, label: "A", name: "Pallet A" }),
        right: Object.freeze({ x: 58, y: -38, label: "B", name: "Pallet B" }),
      }),
      LOAD_RADIUS: 9.5,
      LOAD_START_X: 74,
      LOAD_DOCK_X: 74,
      LOAD_DOCK_TOL: 16,
      LOAD_EDGE_X: 98,
      LOAD_GRAVITY_ACCEL: 270,
      LOAD_DRAG: 0.44,
      CHARGE_RATE: 1.15, // Balance meter fill speed when aligned
      DECAY_RATE: 0.55,
      STAGE_ADVANCE_DELAY: 1.15,
      LOAD_RESPAWN_DELAY: 0.95,
    }),

    STAGES: Object.freeze([
      {
        stage: 1,
        requiredAngleDeg: 8.0,
        toleranceDeg: 3.5,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.78,
        initialRightBob: 0.46,
      },
      {
        stage: 2,
        requiredAngleDeg: -10.0,
        toleranceDeg: 3.2,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.46,
        initialRightBob: 0.78,
      },
      {
        stage: 3,
        requiredAngleDeg: 14.0,
        toleranceDeg: 3.0,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.64,
        initialRightBob: 0.58,
      },
      {
        stage: 4,
        requiredAngleDeg: -15.0,
        toleranceDeg: 2.8,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.5,
        initialRightBob: 0.78,
      },
      {
        stage: 5,
        requiredAngleDeg: 16.0,
        toleranceDeg: 2.6,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.74,
        initialRightBob: 0.42,
      },
      {
        stage: 6,
        requiredAngleDeg: -17.0,
        toleranceDeg: 2.5,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.44,
        initialRightBob: 0.80,
      },
      {
        stage: 7,
        requiredAngleDeg: 18.0,
        toleranceDeg: 2.4,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.78,
        initialRightBob: 0.40,
      },
      {
        stage: 8,
        requiredAngleDeg: -19.0,
        toleranceDeg: 2.3,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.42,
        initialRightBob: 0.84,
      },
      {
        stage: 9,
        requiredAngleDeg: 20.0,
        toleranceDeg: 2.2,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.82,
        initialRightBob: 0.36,
      },
      {
        stage: 10,
        requiredAngleDeg: -22.0,
        toleranceDeg: 2.0,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.38,
        initialRightBob: 0.88,
      },
      {
        stage: 11,
        requiredAngleDeg: 23.0,
        toleranceDeg: 1.9,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.84,
        initialRightBob: 0.34,
      },
      {
        stage: 12,
        requiredAngleDeg: -24.0,
        toleranceDeg: 1.8,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.34,
        initialRightBob: 0.88,
      },
      {
        stage: 13,
        requiredAngleDeg: 25.0,
        toleranceDeg: 1.7,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.86,
        initialRightBob: 0.32,
      },
      {
        stage: 14,
        requiredAngleDeg: -26.0,
        toleranceDeg: 1.6,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.32,
        initialRightBob: 0.90,
      },
      {
        stage: 15,
        requiredAngleDeg: 27.0,
        toleranceDeg: 1.5,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.88,
        initialRightBob: 0.30,
      },
      {
        stage: 16,
        requiredAngleDeg: -27.5,
        toleranceDeg: 1.5,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.30,
        initialRightBob: 0.90,
      },
      {
        stage: 17,
        requiredAngleDeg: 28.0,
        toleranceDeg: 1.4,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.90,
        initialRightBob: 0.28,
      },
      {
        stage: 18,
        requiredAngleDeg: -28.5,
        toleranceDeg: 1.4,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.28,
        initialRightBob: 0.92,
      },
      {
        stage: 19,
        requiredAngleDeg: 29.0,
        toleranceDeg: 1.3,
        requiredPallet: "right",
        startSide: "left",
        initialLeftBob: -0.92,
        initialRightBob: 0.26,
      },
      {
        stage: 20,
        requiredAngleDeg: -30.0,
        toleranceDeg: 1.2,
        requiredPallet: "left",
        startSide: "right",
        initialLeftBob: -0.26,
        initialRightBob: 0.94,
      },
    ]),

    // Horological color palette
    PALETTE: Object.freeze({
      obsidianDeep: "#090b0f",
      obsidianMid: "#131720",
      plateDark: "#1a1f29",
      plateEdge: "#2a3140",
      brassBright: "#f3d594",
      brassMid: "#c79646",
      brassDeep: "#6f4d1e",
      copperMid: "#b16c42",
      copperDeep: "#5a321b",
      bronzeDark: "#4f402a",
      steelBlue: "#5e7da3",
      steelDark: "#253040",
      ivory: "#f2e8d2",
      rubyBright: "#ff7296",
      rubyCore: "#c9204e",
      rubyDeep: "#5e0e25",
      emerald: "#57c49a",
      amber: "#f2a93b",
    }),

    // Solid brass bridges / platforms inside the pocket watch
    // Horizontal clearances tuned so every solid platform is cleanly jumpable
    PLATFORM_BLUEPRINTS: Object.freeze([
      {
        id: "main_bridge",
        label: "Balance Bridge",
        x: 0,
        y: 184,
        w: 248,
        h: 22,
        type: "solid",
        style: "main",
        hasJewels: true,
      },
      {
        id: "left_escapement",
        label: "Left Escapement",
        x: -210,
        y: 92,
        w: 124,
        h: 17,
        type: "solid",
        style: "bridge",
        hasJewels: true,
      },
      {
        id: "right_escapement",
        label: "Right Escapement",
        x: 210,
        y: 92,
        w: 124,
        h: 17,
        type: "solid",
        style: "bridge",
        hasJewels: true,
      },
      {
        id: "inclinometer_beam",
        label: "Inclinometer Beam",
        x: 0,
        y: 2,
        w: 204,
        h: 16,
        type: "inclinometer",
        style: "pivot",
        hasJewels: true,
      },
      {
        id: "upper_left_plate",
        label: "West Regulator",
        x: -176,
        y: -108,
        w: 120,
        h: 16,
        type: "solid",
        style: "bridge",
        hasJewels: false,
      },
      {
        id: "upper_right_plate",
        label: "East Regulator",
        x: 176,
        y: -108,
        w: 120,
        h: 16,
        type: "solid",
        style: "bridge",
        hasJewels: false,
      },
      {
        id: "crown_perch",
        label: "Crown Sanctuary",
        x: 0,
        y: -206,
        w: 144,
        h: 17,
        type: "solid",
        style: "crown",
        hasJewels: true,
      },
    ]),

    // Collectible ruby jewel markers resting above key platforms
    JEWEL_BLUEPRINTS: Object.freeze([
      { id: "jewel_1", x: -210, y: 54, value: 250 },
      { id: "jewel_2", x: 210, y: 54, value: 250 },
      { id: "jewel_3", x: -176, y: -146, value: 250 },
      { id: "jewel_4", x: 176, y: -146, value: 250 },
    ]),
  });

  /* ------------------------------------------------------------------------
     2. CUSTOM JAVASCRIPT GAME STATE (Single Source of Truth)
     ------------------------------------------------------------------------ */
  let GAME_STATE = createInitialState();

  /* ------------------------------------------------------------------------
     3. CACHED DOM REFERENCES
     ------------------------------------------------------------------------ */
  const DOM = {
    canvas: document.getElementById("gameCanvas"),
    ctx: document.getElementById("gameCanvas").getContext("2d"),
    hudScore: document.getElementById("hudScore"),
    hudJewels: document.getElementById("hudJewels"),
    hudLevel: document.getElementById("hudLevel"),
    hudTime: document.getElementById("hudTime"),
    hudLives: document.getElementById("hudLives"),
    hudIntegrityText: document.getElementById("hudIntegrityText"),
    hudIntegrityBar: document.getElementById("hudIntegrityBar"),
    hudGravityDir: document.getElementById("hudGravityDir"),
    hudGravityPips: document.getElementById("hudGravityPips"),
    hudGravityCountdown: document.getElementById("hudGravityCountdown"),
    hudAngle: document.getElementById("hudAngle"),
    hudTargetAngle: document.getElementById("hudTargetAngle"),
    hudTiltStatus: document.getElementById("hudTiltStatus"),
    hudLevelBubble: document.getElementById("hudLevelBubble"),
    hudTargetMarker: document.getElementById("hudTargetMarker"),
    btnPalletLeft: document.getElementById("btnPalletLeft"),
    btnPalletRight: document.getElementById("btnPalletRight"),
    hudLoadState: document.getElementById("hudLoadState"),
    hudBalanceMeterPct: document.getElementById("hudBalanceMeterPct"),
    hudBalanceMeterBar: document.getElementById("hudBalanceMeterBar"),
    hudBobLeftCard: document.getElementById("hudBobLeftCard"),
    hudBobLeftPos: document.getElementById("hudBobLeftPos"),
    hudBobLeftFill: document.getElementById("hudBobLeftFill"),
    hudBobRightCard: document.getElementById("hudBobRightCard"),
    hudBobRightPos: document.getElementById("hudBobRightPos"),
    hudBobRightFill: document.getElementById("hudBobRightFill"),
    hudBalanceText: document.getElementById("hudBalanceText"),
    hudMode: document.getElementById("hudMode"),
    hudLoopDot: document.getElementById("hudLoopDot"),
    hudFps: document.getElementById("hudFps"),
    hudFrame: document.getElementById("hudFrame"),
    btnPause: document.getElementById("btnPause"),
    btnLevels: document.getElementById("btnLevels"),
    btnReset: document.getElementById("btnReset"),
    btnResume: document.getElementById("btnResume"),
    btnOverlayReset: document.getElementById("btnOverlayReset"),
    levelSelectOverlay: document.getElementById("levelSelectOverlay"),
    levelGrid: document.getElementById("levelGrid"),
    btnCloseLevels: document.getElementById("btnCloseLevels"),
    pauseOverlay: document.getElementById("pauseOverlay"),
    overlayBadge: document.getElementById("overlayBadge"),
    pauseTitle: document.getElementById("pauseTitle"),
    overlayCopy: document.getElementById("overlayCopy"),
    overlayStats: document.getElementById("overlayStats"),
    overlayScore: document.getElementById("overlayScore"),
    overlayTime: document.getElementById("overlayTime"),
  };

  // Cache previous HUD strings to avoid redundant DOM writes
  const HUD_CACHE = {};

  // Runtime loop bookkeeping (separate from serializable GAME_STATE)
  const LOOP = {
    rafId: null,
    lastTimestamp: 0,
    fpsAccumTime: 0,
    fpsFrameCount: 0,
  };

  /* ------------------------------------------------------------------------
     4. FACTORIES & RESET LIFECYCLE
     ------------------------------------------------------------------------ */
  function createInitialState() {
    const platforms = buildPlatforms();
    const jewels = buildJewels();
    const plumbBobs = buildPlumbBobs();
    const firstStage = CONFIG.STAGES[0];
    plumbBobs[0].offset = firstStage.initialLeftBob;
    plumbBobs[0].prevOffset = firstStage.initialLeftBob;
    plumbBobs[1].offset = firstStage.initialRightBob;
    plumbBobs[1].prevOffset = firstStage.initialRightBob;

    const initialPallet = "left";
    const initBias = initialPallet === "left" ? -CONFIG.ESCAPEMENT.PALLET_BIAS_TORQUE : CONFIG.ESCAPEMENT.PALLET_BIAS_TORQUE;
    const initNetTorque = firstStage.initialLeftBob + firstStage.initialRightBob + initBias;
    const initDeg = clamp(initNetTorque * CONFIG.PLUMB_BOBS.TORQUE_TO_DEG, -CONFIG.WATCH.MAX_TILT_DEG, CONFIG.WATCH.MAX_TILT_DEG);

    const state = {
      // Top-level lifecycle state
      phase: CONFIG.PHASE,
      mode: "PLAYING", // 'PLAYING' | 'PAUSED' | 'COMPLETE' | 'GAME_OVER'
      debug: false,

      // Timing & loop telemetry
      elapsedTime: 0,
      deltaTime: 0,
      frameCount: 0,
      fps: 60,

      // Progression & scoring
      level: 1,
      totalStages: CONFIG.STAGES.length,
      unlockedStage: loadUnlockedStage(),
      score: 0,
      lives: 3,
      maxLives: 3,
      integrity: 100, // mainspring tension / stability (0-100)
      jewelsCollected: 0,
      jewelsTotal: jewels.length,

      // Pocket watch & inclinometer state
      watch: {
        centerX: 0,
        centerY: 0,
        radius: CONFIG.WATCH.DIAL_RADIUS,
        tiltAngleDeg: initDeg,
        tiltVelocityDeg: 0,
        targetAngleDeg: firstStage.requiredAngleDeg,
        targetToleranceDeg: firstStage.toleranceDeg,
        manualTiltActive: false,
        balancePhase: 0,
        secondHandAngle: 0,
        minuteHandAngle: -0.95,
        hourHandAngle: -2.15,
      },

      // Escapement pallet mechanism state (two pallet positions)
      escapement: {
        activePallet: initialPallet, // 'left' (Pallet A) | 'right' (Pallet B)
        requiredPallet: firstStage.requiredPallet,
        forkAngle: -0.22, // smooth visual animation angle of anchor pallet fork
        hoveredPallet: null,
        angleAligned: false,
        palletAligned: false,
        meter: 0, // 0 .. 1 balance meter charge to open release latch
        stageDelayTimer: 0,
        respawnTimer: 0,
      },

      // Phase 10: Level 3 connected narrow brass staircase platforms (stepped elevations)
    STAIRCASE_PLATFORMS: Object.freeze([
      { id: "stair_1", x: -242, y: 222, w: 68, h: 11, step: 1 },
      { id: "stair_2", x: -178, y: 186, w: 60, h: 11, step: 2 },
      { id: "stair_3", x: -116, y: 150, w: 54, h: 11, step: 3 },
      { id: "stair_4", x: 116, y: 150, w: 54, h: 11, step: 4 },
      { id: "stair_5", x: 178, y: 186, w: 60, h: 11, step: 5 },
      { id: "stair_6", x: 242, y: 222, w: 68, h: 11, step: 6 },
    ]),

    // Phase 7: Moving mainspring coil mechanical obstacles (predictable patrol routes)
    MAINSPRING_COILS: Object.freeze([
      {
        id: "coil_left_shaft",
        cx: -214,
        cy: 22,
        ampX: 0,
        ampY: 64,
        speed: 1.35,
        phase: 0,
        radius: 17,
        warnDist: 82,
      },
      {
        id: "coil_right_shaft",
        cx: 214,
        cy: 22,
        ampX: 0,
        ampY: 64,
        speed: 1.35,
        phase: Math.PI,
        radius: 17,
        warnDist: 82,
      },
      {
        id: "coil_lower_sweep",
        cx: 0,
        cy: 232,
        ampX: 118,
        ampY: 0,
        speed: 1.15,
        phase: 0.7,
        radius: 16,
        warnDist: 88,
      },
    ]),

    // Phase 6: Steep switchback pathways (horizontal, vertical & inclined 2D rails)
    SWITCHBACK_SEGMENTS: Object.freeze([
      // Upper-left horizontal entry ledge -> steep right-down incline
      { id: "sb_top_l", x: -214, y: -154, w: 88, h: 12, angleDeg: 0, kind: "horizontal", dir: 1 },
      { id: "sb_ramp_1", x: -136, y: -124, w: 96, h: 11, angleDeg: 28, kind: "inclined", dir: 1 },
      // Vertical left guide shaft
      { id: "sb_wall_l", x: -266, y: -32, w: 12, h: 108, angleDeg: 0, kind: "vertical", dir: 1 },
      // Mid-right steep left-down switchback ramp -> horizontal catch
      { id: "sb_ramp_2", x: 146, y: -54, w: 104, h: 11, angleDeg: -30, kind: "inclined", dir: -1 },
      { id: "sb_wall_r", x: 266, y: -32, w: 12, h: 108, angleDeg: 0, kind: "vertical", dir: 1 },
      // Lower switchback return ramps leading cleanly above lower_deck
      { id: "sb_ramp_3", x: -146, y: 144, w: 102, h: 11, angleDeg: 26, kind: "inclined", dir: 1 },
      { id: "sb_ramp_4", x: 146, y: 144, w: 102, h: 11, angleDeg: -26, kind: "inclined", dir: -1 },
    ]),

    // Phase 5: 90° clockwise gravity shift every 5th successful player action
      gravity: {
        dirIndex: 0, // 0: Down, 1: Left, 2: Up, 3: Right
        gx: 0,
        gy: 1,
        rx: 1,
        ry: 0,
        angleRad: 0,
        totalShifts: 0,
        actionsTaken: 0,
        actionsRemaining: CONFIG.GRAVITY_SHIFT.ACTIONS_PER_SHIFT,
        shiftFlash: 0,
        lastActionLabel: "READY",
        bobDirty: false,
      },

      // Guided brass load rolling across the inclinometer beam
      load: createLoadForStage(firstStage),

      // Dual plumb bob balance telemetry
      plumbBobs,
      balance: {
        netTorque: initNetTorque,
        playerTorque: 0,
        equilibriumDeg: initDeg,
        percent: 0,
        status: "UNBALANCED", // 'BALANCED' | 'ADJUSTING' | 'UNBALANCED'
        holdTime: 0,
        bonusTimer: 0,
      },

      // Viewport / DPR transform state (updated on resize)
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
        scale: 1,
        offsetX: window.innerWidth * 0.5,
        offsetY: window.innerHeight * 0.5,
      },

      // Input state flags (keyboard + pointer/mouse)
      input: {
        left: false,
        right: false,
        down: false,
        jump: false,
        jumpJustReleased: false,
        jumpBufferTimer: 0,
        tiltLeft: false,
        tiltRight: false,
        bobLeftOut: false,
        bobLeftIn: false,
        bobRightIn: false,
        bobRightOut: false,
        draggingBobId: null,
        mouse: {
          active: false,
          down: false,
          worldX: 0,
          worldY: 0,
          pointerId: null,
        },
      },

      // Scene entities
      gears: buildGearTrains(),
      platforms,
      switchbacks: buildSwitchbacks(),
      coils: buildMainspringCoils(),
      gearBridge: buildGearBridge(),
      jewels,
      motes: buildAmbientMotes(34),
      sparks: [],

      // Player character (clockwork horologist automaton)
      player: {
        x: 0,
        y: 173, // stands flush on top of main_bridge (184 - 11)
        vx: 0,
        vy: 0,
        width: 24,
        height: 40,
        facing: 1,
        rotationRad: 0,
        grounded: true,
        standingPlatformId: "main_bridge",
        lastActionPlatformId: "main_bridge",
        coyoteTimer: 0,
        walkPhase: 0,
        idlePhase: 0,
        keyAngle: 0,
        squashX: 1,
        squashY: 1,
        lastContactNormal: { x: 0, y: -1 },
      },
    };

    const beam = state.platforms.find((pl) => pl.id === "inclinometer_beam");
    if (beam) {
      beam.angle = degToRad(clamp(state.watch.tiltAngleDeg * 0.62, -26, 26));
      syncPlumbBobGeometry(beam, state.plumbBobs, state.gravity.angleRad);
      syncLoadWorldCoords(beam, state.load);
    }

    return state;
  }

  function createLoadForStage(stageCfg) {
    const startDir = stageCfg.startSide === "left" ? -1 : 1;
    const dockDir = -startDir;
    return {
      state: "LOCKED", // 'LOCKED' | 'ROLLING' | 'DOCKED' | 'FALLING'
      startSide: stageCfg.startSide,
      startLocalX: startDir * CONFIG.ESCAPEMENT.LOAD_START_X,
      dockLocalX: dockDir * CONFIG.ESCAPEMENT.LOAD_DOCK_X,
      localX: startDir * CONFIG.ESCAPEMENT.LOAD_START_X,
      localVel: 0,
      radius: stageCfg.stage === 2 ? 7.5 : CONFIG.ESCAPEMENT.LOAD_RADIUS,
      spinAngle: 0,
      worldX: 0,
      worldY: 0,
      vx: 0,
      vy: 0,
      trail: [],
    };
  }

  function syncLoadWorldCoords(beam, load) {
    if (load.state === "FALLING") return;
    const cos = Math.cos(beam.angle);
    const sin = Math.sin(beam.angle);
    const ly = -(beam.h * 0.5 + load.radius);
    load.worldX = beam.x + load.localX * cos - ly * sin;
    load.worldY = beam.y + load.localX * sin + ly * cos;
  }

  function loadStage(stageIndex) {
    const stageCfg = CONFIG.STAGES[stageIndex];
    if (!stageCfg) {
      GAME_STATE.mode = "COMPLETE";
      syncPauseOverlay();
      syncHUD();
      return;
    }

    GAME_STATE.level = stageCfg.stage;
    if (stageCfg.stage > GAME_STATE.unlockedStage) {
      GAME_STATE.unlockedStage = stageCfg.stage;
      saveUnlockedStage(GAME_STATE.unlockedStage);
    }
    GAME_STATE.watch.targetAngleDeg = stageCfg.requiredAngleDeg;
    GAME_STATE.watch.targetToleranceDeg = stageCfg.toleranceDeg;
    GAME_STATE.escapement.requiredPallet = stageCfg.requiredPallet;
    GAME_STATE.escapement.activePallet = stageCfg.requiredPallet === "right" ? "left" : "right";
    GAME_STATE.escapement.meter = 0;
    GAME_STATE.escapement.stageDelayTimer = 0;
    GAME_STATE.escapement.respawnTimer = 0;

    GAME_STATE.plumbBobs[0].offset = stageCfg.initialLeftBob;
    GAME_STATE.plumbBobs[0].prevOffset = stageCfg.initialLeftBob;
    GAME_STATE.plumbBobs[1].offset = stageCfg.initialRightBob;
    GAME_STATE.plumbBobs[1].prevOffset = stageCfg.initialRightBob;

    GAME_STATE.load = createLoadForStage(stageCfg);
    const beam = GAME_STATE.platforms.find((pl) => pl.id === "inclinometer_beam");
    if (beam) {
      syncPlumbBobGeometry(beam, GAME_STATE.plumbBobs, GAME_STATE.gravity.angleRad);
      syncLoadWorldCoords(beam, GAME_STATE.load);
    }
    clearHudCache();
  }

  function setActivePallet(side) {
    if (side !== "left" && side !== "right") return;
    if (GAME_STATE.mode !== "PLAYING") return;
    if (GAME_STATE.escapement.activePallet !== side) {
      GAME_STATE.escapement.activePallet = side;
      const pPos = CONFIG.ESCAPEMENT.PALLET_POSITIONS[side];
      spawnSparkBurst(pPos.x, pPos.y, CONFIG.PALETTE.rubyBright, 6);
      registerSuccessfulAction("PALLET");
    }
  }

  function togglePallet() {
    setActivePallet(GAME_STATE.escapement.activePallet === "left" ? "right" : "left");
  }

  function releaseLoad() {
    if (GAME_STATE.mode !== "PLAYING") return;
    const load = GAME_STATE.load;
    if (load.state === "LOCKED") {
      load.state = "ROLLING";
      load.localVel = 0;
      load.trail = [];
      spawnSparkBurst(load.worldX, load.worldY, CONFIG.PALETTE.amber, 10);
    }
  }

  function buildPlumbBobs() {
    const cfg = CONFIG.PLUMB_BOBS;
    return [
      {
        id: "left",
        label: "L",
        offset: cfg.INITIAL_LEFT, // [-1.0 .. -0.22]
        prevOffset: cfg.INITIAL_LEFT,
        minOffset: -cfg.MAX_RATIO,
        maxOffset: -cfg.MIN_RATIO,
        mass: 1.0,
        cordLen: cfg.CORD_LEN,
        radius: cfg.BOB_RADIUS,
        swingAngle: 0,
        swingVel: 0,
        anchorX: 0,
        anchorY: 0,
        bobX: 0,
        bobY: 0,
        hovered: false,
        dragging: false,
      },
      {
        id: "right",
        label: "R",
        offset: cfg.INITIAL_RIGHT, // [+0.22 .. +1.0]
        prevOffset: cfg.INITIAL_RIGHT,
        minOffset: cfg.MIN_RATIO,
        maxOffset: cfg.MAX_RATIO,
        mass: 1.0,
        cordLen: cfg.CORD_LEN,
        radius: cfg.BOB_RADIUS,
        swingAngle: 0,
        swingVel: 0,
        anchorX: 0,
        anchorY: 0,
        bobX: 0,
        bobY: 0,
        hovered: false,
        dragging: false,
      },
    ];
  }

  /**
   * Computes exact world-space coordinates for both sliding rail carriages
   * and hanging plumb bob weights from the tilted inclinometer beam & gravity angle.
   */
  function syncPlumbBobGeometry(beam, bobs, gravityAngleRad = 0) {
    const cfg = CONFIG.PLUMB_BOBS;
    const cos = Math.cos(beam.angle);
    const sin = Math.sin(beam.angle);

    for (let i = 0; i < bobs.length; i++) {
      const bob = bobs[i];
      const lx = bob.offset * cfg.RAIL_HALF_W;
      const ly = cfg.RAIL_LOCAL_Y;
      bob.anchorX = beam.x + lx * cos - ly * sin;
      bob.anchorY = beam.y + lx * sin + ly * cos;
      const totalHangAngle = gravityAngleRad + bob.swingAngle;
      bob.bobX = bob.anchorX - Math.sin(totalHangAngle) * bob.cordLen;
      bob.bobY = bob.anchorY + Math.cos(totalHangAngle) * bob.cordLen;
    }
  }

  /**
   * Registers a successful player action; every 5th action rotates gravity 90° CW.
   */
  function registerSuccessfulAction(label) {
    if (GAME_STATE.mode !== "PLAYING") return;
    const grav = GAME_STATE.gravity;
    grav.actionsTaken += 1;
    grav.actionsRemaining -= 1;
    grav.lastActionLabel = label;

    if (grav.actionsRemaining <= 0) {
      rotateGravityClockwise();
      grav.actionsRemaining = CONFIG.GRAVITY_SHIFT.ACTIONS_PER_SHIFT;
    }
  }

  function rotateGravityClockwise() {
    const grav = GAME_STATE.gravity;
    const p = GAME_STATE.player;

    // Keep player's body center stationary as their feet/head rotate 90° CW
    const centerX = p.x - grav.gx * (p.height * 0.5);
    const centerY = p.y - grav.gy * (p.height * 0.5);

    grav.dirIndex = (grav.dirIndex + 1) % 4;
    grav.totalShifts += 1;
    const dir = CONFIG.GRAVITY_SHIFT.DIRECTIONS[grav.dirIndex];
    grav.gx = dir.gx;
    grav.gy = dir.gy;
    grav.rx = dir.rx;
    grav.ry = dir.ry;
    grav.shiftFlash = 1.0;

    p.x = centerX + grav.gx * (p.height * 0.5);
    p.y = centerY + grav.gy * (p.height * 0.5);
    p.grounded = false;
    p.standingPlatformId = null;
    p.squashX = 0.86;
    p.squashY = 1.16;

    // Keep capsule strictly inside watch rim & deck after 90° reorientation
    constrainPlayerToWatchRim(p, false, grav);
    constrainPlayerToScreenBounds(p, grav);

    spawnSparkBurst(centerX, centerY, CONFIG.PALETTE.amber, 14);
    spawnSparkBurst(0, 0, CONFIG.PALETTE.brassBright, 10);
  }

  /**
   * Builds mathematically meshed spur gear trains using exact pitch-circle
   * center distances and tooth-phase alignment formulas.
   */
  function buildGearTrains() {
    const gears = [];

    function makeGear({
      id,
      layer,
      x,
      y,
      teeth,
      moduleSize,
      omega,
      initialAngle = 0,
      spokes = 5,
      palette = "brass",
      hubRatio = 0.28,
      hasRuby = false,
      style = "spoked",
    }) {
      const pitchRadius = (teeth * moduleSize) * 0.5;
      gears.push({
        id,
        layer, // 0 = deep backdrop, 1 = midground trains, 2 = foreground accents
        x,
        y,
        teeth,
        moduleSize,
        pitchRadius,
        outerRadius: pitchRadius + moduleSize * 0.85,
        rootRadius: pitchRadius - moduleSize * 1.05,
        angle: initialAngle,
        omega, // radians per second
        spokes,
        palette,
        hubRatio,
        hasRuby,
        style,
      });
      return gears[gears.length - 1];
    }

    /**
     * Spawns a child gear that meshes cleanly with `parent` at contact angle `phi`.
     */
    function meshWith(parent, phi, config) {
      const pitchRadius = (config.teeth * parent.moduleSize) * 0.5;
      const distance = parent.pitchRadius + pitchRadius;
      const x = parent.x + Math.cos(phi) * distance;
      const y = parent.y + Math.sin(phi) * distance;
      const omega = -parent.omega * (parent.teeth / config.teeth);
      // Half-tooth offset seats a tooth peak into the opposing valley
      const initialAngle =
        phi + Math.PI + Math.PI / config.teeth - (parent.angle - phi) * (parent.teeth / config.teeth);

      return makeGear({
        ...config,
        layer: config.layer !== undefined ? config.layer : parent.layer,
        x,
        y,
        moduleSize: parent.moduleSize,
        omega,
        initialAngle,
      });
    }

    // Layer 0: Giant cathedral backdrop gear & opposing deep ring
    makeGear({
      id: "deep_cathedral",
      layer: 0,
      x: 0,
      y: 0,
      teeth: 56,
      moduleSize: 10.6,
      omega: 0.045,
      spokes: 8,
      palette: "bronze",
      hubRatio: 0.24,
      style: "cathedral",
    });

    makeGear({
      id: "deep_sub_north",
      layer: 0,
      x: -115,
      y: -175,
      teeth: 26,
      moduleSize: 8.2,
      omega: -0.11,
      spokes: 6,
      palette: "steel",
      hubRatio: 0.3,
    });

    makeGear({
      id: "deep_sub_south",
      layer: 0,
      x: 130,
      y: 195,
      teeth: 30,
      moduleSize: 7.4,
      omega: 0.09,
      spokes: 5,
      palette: "steel",
      hubRatio: 0.32,
    });

    // Layer 1A: Left meshed brass train
    const leftMaster = makeGear({
      id: "left_master",
      layer: 1,
      x: -195,
      y: 10,
      teeth: 32,
      moduleSize: 5.5,
      omega: 0.24,
      spokes: 6,
      palette: "brass",
      hasRuby: true,
    });

    const leftMid = meshWith(leftMaster, -1.02, {
      id: "left_mid",
      teeth: 18,
      spokes: 5,
      palette: "copper",
      hasRuby: true,
    });

    meshWith(leftMid, -2.05, {
      id: "left_upper",
      teeth: 22,
      spokes: 5,
      palette: "brassLight",
      hasRuby: false,
    });

    meshWith(leftMaster, 1.38, {
      id: "left_lower",
      teeth: 16,
      spokes: 4,
      palette: "bronze",
      hasRuby: true,
    });

    // Layer 1B: Right meshed brass/copper train
    const rightMaster = makeGear({
      id: "right_master",
      layer: 1,
      x: 192,
      y: -14,
      teeth: 30,
      moduleSize: 5.6,
      omega: -0.26,
      spokes: 5,
      palette: "copper",
      hasRuby: true,
    });

    const rightLower = meshWith(rightMaster, 2.02, {
      id: "right_lower",
      teeth: 20,
      spokes: 5,
      palette: "brass",
      hasRuby: true,
    });

    meshWith(rightLower, 1.02, {
      id: "right_pinion",
      teeth: 14,
      spokes: 4,
      palette: "brassLight",
      hasRuby: false,
    });

    meshWith(rightMaster, -1.96, {
      id: "right_upper",
      teeth: 18,
      spokes: 5,
      palette: "bronze",
      hasRuby: true,
    });

    // Layer 1C: Upper crown escapement cluster
    const crownWheel = makeGear({
      id: "crown_drive",
      layer: 1,
      x: 0,
      y: -252,
      teeth: 20,
      moduleSize: 4.8,
      omega: 0.42,
      spokes: 5,
      palette: "brassLight",
      hasRuby: true,
    });

    meshWith(crownWheel, 0.36, {
      id: "crown_pinion_r",
      teeth: 12,
      spokes: 4,
      palette: "copper",
      hasRuby: false,
    });

    meshWith(crownWheel, Math.PI - 0.36, {
      id: "crown_pinion_l",
      teeth: 12,
      spokes: 4,
      palette: "copper",
      hasRuby: false,
    });

    // Layer 2: Central pivot gear beneath the inclinometer beam
    makeGear({
      id: "pivot_heart",
      layer: 2,
      x: 0,
      y: 2,
      teeth: 24,
      moduleSize: 4.0,
      omega: 0.16,
      spokes: 6,
      palette: "brass",
      hubRatio: 0.36,
      hasRuby: true,
    });

    return gears;
  }

  function buildPlatforms() {
    return CONFIG.PLATFORM_BLUEPRINTS.map((bp) => ({
      ...bp,
      angle: 0,
      pivot: bp.type === "inclinometer",
      highlight: 0,
    }));
  }

  function buildSwitchbacks() {
    return CONFIG.SWITCHBACK_SEGMENTS.map((seg) => ({
      ...seg,
      angle: degToRad(seg.angleDeg),
      highlight: 0,
      type: "switchback",
      style: seg.kind,
    }));
  }

  function buildMainspringCoils() {
    return CONFIG.MAINSPRING_COILS.map((cfg) => ({
      ...cfg,
      x: cfg.cx,
      y: cfg.cy,
      spin: 0,
      pulse: 0,
      warning: false,
      hitCooldown: 0,
    }));
  }

  function buildGearBridge() {
    return [
      { id: "gb_left", cx: -124, cy: 132, x: -124, y: 132, w: 68, h: 12, ampY: 16, speed: 1.5, phase: 0, spin: 0, angle: 0 },
      { id: "gb_mid", cx: 0, cy: 118, x: 0, y: 118, w: 72, h: 12, ampY: 18, speed: 1.5, phase: 2.1, spin: 0, angle: 0 },
      { id: "gb_right", cx: 124, cy: 132, x: 124, y: 132, w: 68, h: 12, ampY: 16, speed: 1.5, phase: 4.2, spin: 0, angle: 0 },
    ];
  }

  /**
   * Procedural offscreen sprite generator (zero external assets).
   * Returns null safely in non-DOM headless environments.
   */
  function buildSprites() {
    if (typeof document === "undefined" || typeof document.createElement !== "function") {
      return { load: null };
    }
    const size = 40;
    const c = document.createElement("canvas");
    if (!c.getContext) return { load: null };
    c.width = size;
    c.height = size;
    const sctx = c.getContext("2d");
    const r = 14;
    const cx = size * 0.5;
    const cy = size * 0.5;

    const grad = sctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, r);
    grad.addColorStop(0, "#fff8dc");
    grad.addColorStop(0.45, "#f0b94b");
    grad.addColorStop(0.85, "#9c681c");
    grad.addColorStop(1, "#472c08");
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.arc(cx, cy, r, 0, Math.PI * 2);
    sctx.fill();
    sctx.strokeStyle = "#2b1b08";
    sctx.lineWidth = 1.6;
    sctx.stroke();

    // Crisp engraved cross-meridian on sprite
    sctx.strokeStyle = "rgba(255, 248, 224, 0.6)";
    sctx.lineWidth = 1.4;
    sctx.beginPath();
    sctx.moveTo(cx - r + 3, cy);
    sctx.lineTo(cx + r - 3, cy);
    sctx.stroke();
    sctx.fillStyle = "#2b1b08";
    sctx.beginPath();
    sctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
    sctx.fill();

    return { load: c, loadRadius: r };
  }

  const SPRITES = buildSprites();

  function buildJewels() {
    return CONFIG.JEWEL_BLUEPRINTS.map((bp, idx) => ({
      ...bp,
      collected: false,
      pulseOffset: idx * 1.4,
      bobOffset: idx * 0.9,
    }));
  }

  function buildAmbientMotes(count) {
    const motes = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * (CONFIG.WATCH.DIAL_RADIUS - 28);
      motes.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        radius: 0.9 + Math.random() * 1.8,
        speedX: (Math.random() - 0.5) * 11,
        speedY: -5 - Math.random() * 10,
        alpha: 0.18 + Math.random() * 0.42,
        phase: Math.random() * Math.PI * 2,
      });
    }
    return motes;
  }

  function spawnSparkBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 45 + Math.random() * 125;
      GAME_STATE.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        radius: 1.8 + Math.random() * 2.2,
        color,
      });
    }
  }

  function resetGame() {
    const prevViewport = { ...GAME_STATE.viewport };
    const prevDebug = GAME_STATE.debug;
    GAME_STATE = createInitialState();
    GAME_STATE.viewport = prevViewport;
    GAME_STATE.debug = prevDebug;
    clearHudCache();
    syncPauseOverlay();
    syncHUD();
  }

  function togglePause(forceState) {
    if (GAME_STATE.mode === "COMPLETE" || GAME_STATE.mode === "GAME_OVER") return;
    if (typeof forceState === "boolean") {
      GAME_STATE.mode = forceState ? "PAUSED" : "PLAYING";
    } else {
      GAME_STATE.mode = GAME_STATE.mode === "PAUSED" ? "PLAYING" : "PAUSED";
    }
    if (GAME_STATE.mode === "PAUSED") {
      clearActiveInputs();
    }
    syncPauseOverlay();
    syncHUD();
  }

  function clearActiveInputs() {
    const inp = GAME_STATE.input;
    inp.left = false;
    inp.right = false;
    inp.down = false;
    inp.jump = false;
    inp.jumpJustReleased = false;
    inp.jumpBufferTimer = 0;
    inp.tiltLeft = false;
    inp.tiltRight = false;
    inp.bobLeftOut = false;
    inp.bobLeftIn = false;
    inp.bobRightIn = false;
    inp.bobRightOut = false;
    inp.draggingBobId = null;
    for (let i = 0; i < GAME_STATE.plumbBobs.length; i++) {
      GAME_STATE.plumbBobs[i].dragging = false;
      GAME_STATE.plumbBobs[i].hovered = false;
    }
    inp.mouse.down = false;
    inp.mouse.pointerId = null;
    updateCanvasCursor();
  }

  function updateCanvasCursor() {
    if (!DOM.canvas.style) return;
    if (GAME_STATE.input.draggingBobId) {
      DOM.canvas.style.cursor = "grabbing";
    } else if (GAME_STATE.escapement.hoveredPallet || GAME_STATE.plumbBobs.some((b) => b.hovered)) {
      DOM.canvas.style.cursor = "pointer";
      if (!GAME_STATE.escapement.hoveredPallet) DOM.canvas.style.cursor = "grab";
    } else {
      DOM.canvas.style.cursor = "crosshair";
    }
  }

  function hitTestPallet(worldX, worldY) {
    const positions = CONFIG.ESCAPEMENT.PALLET_POSITIONS;
    const hitR = CONFIG.ESCAPEMENT.PALLET_HIT_RADIUS;
    if (Math.hypot(worldX - positions.left.x, worldY - positions.left.y) <= hitR) return "left";
    if (Math.hypot(worldX - positions.right.x, worldY - positions.right.y) <= hitR) return "right";
    return null;
  }

  function hitTestPlumbBob(worldX, worldY) {
    const hitR = CONFIG.PLUMB_BOBS.HIT_RADIUS;
    let bestId = null;
    let bestDist = hitR;

    for (let i = 0; i < GAME_STATE.plumbBobs.length; i++) {
      const bob = GAME_STATE.plumbBobs[i];
      const dBob = Math.hypot(worldX - bob.bobX, worldY - bob.bobY);
      const dAnchor = Math.hypot(worldX - bob.anchorX, worldY - bob.anchorY);
      const d = Math.min(dBob, dAnchor);
      if (d <= bestDist) {
        bestDist = d;
        bestId = bob.id;
      }
    }
    return bestId;
  }

  function setBobOffsetFromWorld(bob, worldX, worldY) {
    const beam = GAME_STATE.platforms.find((pl) => pl.id === "inclinometer_beam");
    if (!beam) return;
    const cfg = CONFIG.PLUMB_BOBS;
    const cos = Math.cos(beam.angle);
    const sin = Math.sin(beam.angle);
    // Align the hanging bob straight beneath the cursor X without vertical-offset parallax
    const localX = (worldX - beam.x + cfg.RAIL_LOCAL_Y * sin) / Math.max(0.4, cos);
    const ratio = localX / cfg.RAIL_HALF_W;
    const nextOffset = clamp(ratio, bob.minOffset, bob.maxOffset);
    if (Math.abs(nextOffset - bob.offset) > 0.015) {
      GAME_STATE.gravity.bobDirty = true;
    }
    bob.offset = nextOffset;
  }

  function syncPauseOverlay() {
    const mode = GAME_STATE.mode;
    const show = mode === "PAUSED" || mode === "COMPLETE" || mode === "GAME_OVER";
    DOM.pauseOverlay.hidden = !show;
    DOM.btnPause.textContent = mode === "PAUSED" ? "Resume" : "Pause";

    if (mode === "COMPLETE") {
      DOM.overlayBadge.textContent = "ALL STAGES CALIBRATED";
      DOM.pauseTitle.textContent = "Watch Synchronized";
      DOM.overlayCopy.textContent = "Every escapement pallet angle was held and every load docked safely.";
      DOM.overlayStats.hidden = false;
      DOM.overlayScore.textContent = String(GAME_STATE.score).padStart(5, "0");
      DOM.overlayTime.textContent = formatChrono(GAME_STATE.elapsedTime);
      DOM.btnResume.hidden = true;
      DOM.btnOverlayReset.textContent = "Play Again";
    } else if (mode === "GAME_OVER") {
      DOM.overlayBadge.textContent = "ESCAPEMENTS DEPLETED";
      DOM.pauseTitle.textContent = "Calibration Lost";
      DOM.overlayCopy.textContent = "All three escapement jewels were lost. Reset the watch to try again.";
      DOM.overlayStats.hidden = false;
      DOM.overlayScore.textContent = String(GAME_STATE.score).padStart(5, "0");
      DOM.overlayTime.textContent = formatChrono(GAME_STATE.elapsedTime);
      DOM.btnResume.hidden = true;
      DOM.btnOverlayReset.textContent = "Retry Watch";
    } else {
      DOM.overlayBadge.textContent = "ESCAPEMENT HALTED";
      DOM.pauseTitle.textContent = "Paused";
      DOM.overlayCopy.textContent = "The balance wheel is arrested. Resume to continue simulation.";
      DOM.overlayStats.hidden = true;
      DOM.btnResume.hidden = false;
      DOM.btnOverlayReset.textContent = "Reset Watch";
    }
  }

  /* ------------------------------------------------------------------------
     5. DPR-AWARE CANVAS SIZING & COORDINATE MAPPING
     ------------------------------------------------------------------------ */
  function resizeCanvas() {
    const rect = DOM.canvas.parentElement.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width));
    const height = Math.max(320, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    DOM.canvas.width = Math.floor(width * dpr);
    DOM.canvas.height = Math.floor(height * dpr);
    DOM.canvas.style.width = width + "px";
    DOM.canvas.style.height = height + "px";

    const scaleX = width / CONFIG.WATCH.VIEW_PAD_X;
    const scaleY = height / CONFIG.WATCH.VIEW_PAD_Y;
    const scale = Math.min(scaleX, scaleY);

    GAME_STATE.viewport.width = width;
    GAME_STATE.viewport.height = height;
    GAME_STATE.viewport.dpr = dpr;
    GAME_STATE.viewport.scale = scale;
    GAME_STATE.viewport.offsetX = width * 0.5;
    GAME_STATE.viewport.offsetY = height * 0.5 + CONFIG.WATCH.CENTER_OFFSET_Y * scale;
  }

  /* ------------------------------------------------------------------------
     6. INPUT CONTROLLER (Keyboard + Mouse / Pointer)
     ------------------------------------------------------------------------ */
  function clientToWorld(clientX, clientY) {
    const rect = DOM.canvas.getBoundingClientRect();
    const vp = GAME_STATE.viewport;
    return {
      x: (clientX - rect.left - vp.offsetX) / vp.scale,
      y: (clientY - rect.top - vp.offsetY) / vp.scale,
    };
  }

  function handleKeyDown(event) {
    const code = event.code;

    if (
      code === "ArrowLeft" ||
      code === "ArrowRight" ||
      code === "ArrowUp" ||
      code === "ArrowDown" ||
      code === "Space" ||
      code === "Tab"
    ) {
      event.preventDefault();
    }

    if (code === "KeyP" || code === "Escape") {
      if (!event.repeat) togglePause();
      return;
    }

    if (code === "KeyR") {
      if (!event.repeat) resetGame();
      return;
    }

    if (code === "KeyL") {
      if (!event.repeat) openLevelSelect();
      return;
    }

    if (code === "KeyO") {
      if (!event.repeat) {
        GAME_STATE.debug = !GAME_STATE.debug;
      }
      return;
    }

    if (GAME_STATE.mode !== "PLAYING") return;

    if (code === "KeyF" || code === "Tab") {
      if (!event.repeat) togglePallet();
      return;
    }

    if (code === "KeyG" || code === "Enter") {
      if (!event.repeat) releaseLoad();
      return;
    }

    if (code === "ArrowLeft" || code === "KeyA") GAME_STATE.input.left = true;
    if (code === "ArrowRight" || code === "KeyD") GAME_STATE.input.right = true;
    if (code === "ArrowDown" || code === "KeyS") GAME_STATE.input.down = true;
    if (code === "KeyQ") GAME_STATE.input.tiltLeft = true;
    if (code === "KeyE") GAME_STATE.input.tiltRight = true;
    if (code === "KeyZ") GAME_STATE.input.bobLeftOut = true;
    if (code === "KeyX") GAME_STATE.input.bobLeftIn = true;
    if (code === "KeyC") GAME_STATE.input.bobRightIn = true;
    if (code === "KeyV") GAME_STATE.input.bobRightOut = true;
    if (code === "ArrowUp" || code === "KeyW" || code === "Space") {
      if (!event.repeat) {
        GAME_STATE.input.jumpBufferTimer = CONFIG.PHYSICS.JUMP_BUFFER_TIME;
      }
      GAME_STATE.input.jump = true;
    }
  }

  function handleKeyUp(event) {
    const code = event.code;
    if (code === "ArrowLeft" || code === "KeyA") GAME_STATE.input.left = false;
    if (code === "ArrowRight" || code === "KeyD") GAME_STATE.input.right = false;
    if (code === "ArrowDown" || code === "KeyS") GAME_STATE.input.down = false;
    if (code === "KeyQ") {
      GAME_STATE.input.tiltLeft = false;
      flushPendingBobAction();
    }
    if (code === "KeyE") {
      GAME_STATE.input.tiltRight = false;
      flushPendingBobAction();
    }
    if (code === "KeyZ") {
      GAME_STATE.input.bobLeftOut = false;
      flushPendingBobAction();
    }
    if (code === "KeyX") {
      GAME_STATE.input.bobLeftIn = false;
      flushPendingBobAction();
    }
    if (code === "KeyC") {
      GAME_STATE.input.bobRightIn = false;
      flushPendingBobAction();
    }
    if (code === "KeyV") {
      GAME_STATE.input.bobRightOut = false;
      flushPendingBobAction();
    }
    if (code === "ArrowUp" || code === "KeyW" || code === "Space") {
      GAME_STATE.input.jump = false;
      GAME_STATE.input.jumpJustReleased = true;
    }
  }

  function flushPendingBobAction() {
    if (GAME_STATE.gravity.bobDirty) {
      GAME_STATE.gravity.bobDirty = false;
      registerSuccessfulAction("PLUMB_BOB");
    }
  }

  function handlePointerDown(event) {
    if (GAME_STATE.mode === "PAUSED") return;
    const pos = clientToWorld(event.clientX, event.clientY);
    const mouse = GAME_STATE.input.mouse;
    mouse.active = true;
    mouse.worldX = pos.x;
    mouse.worldY = pos.y;

    // Right-click triggers an immediate crisp jump without steering horizontally
    if (event.button === 2) {
      GAME_STATE.input.jumpBufferTimer = CONFIG.PHYSICS.JUMP_BUFFER_TIME;
      GAME_STATE.input.jump = true;
      return;
    }

    if (event.button !== 0 && event.pointerType === "mouse") return;

    // 1. Clicking either escapement pallet stone toggles that pallet position
    const hitPalletId = hitTestPallet(pos.x, pos.y);
    if (hitPalletId) {
      setActivePallet(hitPalletId);
      return;
    }

    // 2. Prioritize direct plumb bob drag-and-drop before player movement steering
    const hitBobId = hitTestPlumbBob(pos.x, pos.y);
    if (hitBobId) {
      GAME_STATE.input.draggingBobId = hitBobId;
      mouse.down = true;
      mouse.pointerId = event.pointerId;
      for (let i = 0; i < GAME_STATE.plumbBobs.length; i++) {
        const bob = GAME_STATE.plumbBobs[i];
        bob.dragging = bob.id === hitBobId;
        if (bob.dragging) setBobOffsetFromWorld(bob, pos.x, pos.y);
      }
      if (DOM.canvas.setPointerCapture) {
        try {
          DOM.canvas.setPointerCapture(event.pointerId);
        } catch (_) {
          // Ignore capture errors on synthetic events
        }
      }
      updateCanvasCursor();
      return;
    }

    mouse.down = true;
    mouse.pointerId = event.pointerId;
    if (DOM.canvas.setPointerCapture) {
      try {
        DOM.canvas.setPointerCapture(event.pointerId);
      } catch (_) {
        // Ignore capture errors on synthetic events
      }
    }

    // Clicking "above" the automaton (opposite current gravity) triggers a jump
    const p = GAME_STATE.player;
    const grav = GAME_STATE.gravity;
    const relUp = -((pos.x - p.x) * grav.gx + (pos.y - p.y) * grav.gy);
    if (relUp > p.height + CONFIG.PHYSICS.MOUSE_JUMP_THRESHOLD_Y) {
      GAME_STATE.input.jumpBufferTimer = CONFIG.PHYSICS.JUMP_BUFFER_TIME;
      GAME_STATE.input.jump = true;
    }
  }

  function handlePointerMove(event) {
    const pos = clientToWorld(event.clientX, event.clientY);
    const mouse = GAME_STATE.input.mouse;
    mouse.active = true;
    mouse.worldX = pos.x;
    mouse.worldY = pos.y;

    const dragId = GAME_STATE.input.draggingBobId;
    if (dragId) {
      const bob = GAME_STATE.plumbBobs.find((b) => b.id === dragId);
      if (bob) setBobOffsetFromWorld(bob, pos.x, pos.y);
      return;
    }

    // Update hover highlight for both escapement pallets & plumb bobs
    GAME_STATE.escapement.hoveredPallet = hitTestPallet(pos.x, pos.y);
    const hoverId = GAME_STATE.escapement.hoveredPallet ? null : hitTestPlumbBob(pos.x, pos.y);
    for (let i = 0; i < GAME_STATE.plumbBobs.length; i++) {
      GAME_STATE.plumbBobs[i].hovered = GAME_STATE.plumbBobs[i].id === hoverId;
    }
    updateCanvasCursor();
  }

  function handlePointerUp(event) {
    const mouse = GAME_STATE.input.mouse;
    if (event.button === 2) {
      GAME_STATE.input.jump = false;
      GAME_STATE.input.jumpJustReleased = true;
      return;
    }
    if (mouse.pointerId === null || event.pointerId === mouse.pointerId) {
      mouse.down = false;
      mouse.pointerId = null;
      if (GAME_STATE.input.draggingBobId) {
        GAME_STATE.input.draggingBobId = null;
        for (let i = 0; i < GAME_STATE.plumbBobs.length; i++) {
          GAME_STATE.plumbBobs[i].dragging = false;
        }
        flushPendingBobAction();
        updateCanvasCursor();
      } else if (GAME_STATE.input.jump) {
        GAME_STATE.input.jump = false;
        GAME_STATE.input.jumpJustReleased = true;
      }
    }
  }

  function handlePointerLeave() {
    const mouse = GAME_STATE.input.mouse;
    if (!mouse.down) {
      mouse.active = false;
      for (let i = 0; i < GAME_STATE.plumbBobs.length; i++) {
        GAME_STATE.plumbBobs[i].hovered = false;
      }
      updateCanvasCursor();
    }
  }

  function handleContextMenu(event) {
    event.preventDefault();
  }

  function handleWindowBlur() {
    clearActiveInputs();
    GAME_STATE.input.mouse.active = false;
  }

  function bindEvents() {
    window.addEventListener("resize", resizeCanvas);
    window.addEventListener("keydown", handleKeyDown, { passive: false });
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleWindowBlur);

    DOM.canvas.addEventListener("pointerdown", handlePointerDown);
    DOM.canvas.addEventListener("pointermove", handlePointerMove);
    DOM.canvas.addEventListener("pointerup", handlePointerUp);
    DOM.canvas.addEventListener("pointercancel", handlePointerUp);
    DOM.canvas.addEventListener("pointerleave", handlePointerLeave);
    DOM.canvas.addEventListener("contextmenu", handleContextMenu);

    DOM.btnPause.addEventListener("click", () => togglePause());
    if (DOM.btnLevels) DOM.btnLevels.addEventListener("click", () => openLevelSelect());
    if (DOM.btnCloseLevels) DOM.btnCloseLevels.addEventListener("click", () => closeLevelSelect());
    DOM.btnResume.addEventListener("click", () => togglePause(false));
    DOM.btnReset.addEventListener("click", () => resetGame());
    DOM.btnOverlayReset.addEventListener("click", () => resetGame());
    DOM.btnPalletLeft.addEventListener("click", () => setActivePallet("left"));
    DOM.btnPalletRight.addEventListener("click", () => setActivePallet("right"));
  }

  function loadUnlockedStage() {
    try {
      const raw = window.localStorage && window.localStorage.getItem("g0741_unlocked");
      const n = raw ? parseInt(raw, 10) : 1;
      return clamp(Number.isFinite(n) ? n : 1, 1, CONFIG.STAGES.length);
    } catch (_) {
      return 1;
    }
  }

  function saveUnlockedStage(stageNum) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem("g0741_unlocked", String(stageNum));
      }
    } catch (_) {
      // Ignore storage errors in private browsing / headless mode
    }
  }

  function openLevelSelect() {
    if (!DOM.levelSelectOverlay || !DOM.levelGrid) return;
    if (GAME_STATE.mode === "PLAYING") togglePause(true);
    DOM.pauseOverlay.hidden = true;
    DOM.levelSelectOverlay.hidden = false;
    DOM.levelGrid.innerHTML = "";

    for (let i = 1; i <= CONFIG.STAGES.length; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level-tile" + (i === GAME_STATE.level ? " is-current" : "");
      btn.textContent = String(i).padStart(2, "0");
      btn.disabled = i > GAME_STATE.unlockedStage;
      btn.title = btn.disabled ? `Stage ${i} (Locked)` : `Play Stage ${i}`;
      btn.addEventListener("click", () => {
        closeLevelSelect();
        GAME_STATE.mode = "PLAYING";
        GAME_STATE.lives = GAME_STATE.maxLives;
        loadStage(i - 1);
        syncPauseOverlay();
        syncHUD();
      });
      DOM.levelGrid.appendChild(btn);
    }
  }

  function closeLevelSelect() {
    if (DOM.levelSelectOverlay) DOM.levelSelectOverlay.hidden = true;
    if (GAME_STATE.mode === "PAUSED") {
      GAME_STATE.mode = "PLAYING";
    }
    syncPauseOverlay();
    syncHUD();
  }

  /* ------------------------------------------------------------------------
     7. SIMULATION UPDATE (dt clamped to CONFIG.MAX_DT)
     ------------------------------------------------------------------------ */
  function update(dt) {
    GAME_STATE.deltaTime = dt;
    if (GAME_STATE.mode !== "PLAYING") return;

    GAME_STATE.elapsedTime += dt;
    GAME_STATE.frameCount += 1;

    updateWatchMechanics(dt);
    updateGears(dt);
    updateGearBridge(dt);
    updatePlayer(dt);
    updateMainspringCoils(dt);
    updateJewels();
    updateMotes(dt);
    updateSparks(dt);
  }

  function updateGearBridge(dt) {
    if (GAME_STATE.level !== 7 || !GAME_STATE.gearBridge) return;
    const t = GAME_STATE.elapsedTime;
    for (let i = 0; i < GAME_STATE.gearBridge.length; i++) {
      const gb = GAME_STATE.gearBridge[i];
      gb.y = gb.cy + Math.sin(t * gb.speed + gb.phase) * gb.ampY;
      gb.spin += dt * (i % 2 === 0 ? 1.8 : -1.8);
    }
  }

  function updateMainspringCoils(dt) {
    const coils = GAME_STATE.coils;
    if (!coils) return;
    // Phase 8: Keep Level 1 as a safe beginner tutorial with no active moving spring obstacles
    if (GAME_STATE.level === 1) {
      for (let i = 0; i < coils.length; i++) {
        coils[i].warning = false;
      }
      return;
    }
    const p = GAME_STATE.player;
    const grav = GAME_STATE.gravity;
    const pcx = p.x - grav.gx * (p.height * 0.5);
    const pcy = p.y - grav.gy * (p.height * 0.5);
    const pRad = p.width * 0.55;
    const load = GAME_STATE.load;
    const t = GAME_STATE.elapsedTime;

    for (let i = 0; i < coils.length; i++) {
      const c = coils[i];
      // Phase 12: Faster coil patrol & safe zone shielding on Level 5
      const speedMult = GAME_STATE.level === 5 ? 1.35 : 1.0;
      c.x = c.cx + Math.sin(t * c.speed * speedMult + c.phase) * c.ampX;
      c.y = c.cy + Math.sin(t * c.speed * speedMult + c.phase) * c.ampY;
      c.spin += dt * (4.2 + (c.warning ? 3.5 : 0));
      c.pulse = Math.sin(t * 7.5 + i) * 0.5 + 0.5;
      c.hitCooldown = Math.max(0, c.hitCooldown - dt);

      const inSafeZone =
        GAME_STATE.level === 5 &&
        ((Math.abs(pcx + 150) < 38 && Math.abs(pcy - 170) < 34) ||
          (Math.abs(pcx - 150) < 38 && Math.abs(pcy - 170) < 34));

      const dPlayer = Math.hypot(pcx - c.x, pcy - c.y);
      const dLoad = load ? Math.hypot(load.worldX - c.x, load.worldY - c.y) : 999;
      c.warning = !inSafeZone && (dPlayer < c.warnDist || dLoad < c.warnDist);

      // Player ↔ Mainspring Coil collision (knockback + sparks + slight integrity dip)
      const minP = c.radius + pRad;
      if (!inSafeZone && dPlayer < minP && c.hitCooldown <= 0) {
        const nx = dPlayer > 1e-4 ? (pcx - c.x) / dPlayer : 0;
        const ny = dPlayer > 1e-4 ? (pcy - c.y) / dPlayer : -1;
        p.vx += nx * 280;
        p.vy += ny * 260;
        c.hitCooldown = 0.45;
        GAME_STATE.integrity = Math.max(12, GAME_STATE.integrity - 8);
        spawnSparkBurst(c.x + nx * c.radius, c.y + ny * c.radius, CONFIG.PALETTE.rubyBright, 10);
      }

      // Guided Load ↔ Mainspring Coil collision (deflect falling/rolling load)
      if (load && load.state === "FALLING") {
        const minL = c.radius + load.radius;
        if (dLoad < minL) {
          const nx = dLoad > 1e-4 ? (load.worldX - c.x) / dLoad : 1;
          const ny = dLoad > 1e-4 ? (load.worldY - c.y) / dLoad : -1;
          const push = minL - dLoad;
          load.worldX += nx * push;
          load.worldY += ny * push;
          load.vx = nx * 190;
          load.vy = ny * 190;
          spawnSparkBurst(c.x + nx * c.radius, c.y + ny * c.radius, CONFIG.PALETTE.amber, 8);
        }
      }
    }
  }

  function updateWatchMechanics(dt) {
    const watch = GAME_STATE.watch;
    const input = GAME_STATE.input;
    const cfg = CONFIG.PLUMB_BOBS;
    const bobL = GAME_STATE.plumbBobs[0];
    const bobR = GAME_STATE.plumbBobs[1];

    // 1. Save previous bob offsets for pendulum inertia impulse
    bobL.prevOffset = bobL.offset;
    bobR.prevOffset = bobR.offset;

    // 2. Keyboard adjustment of individual plumb bobs (Z/X for Left, C/V for Right)
    const leftDir = (input.bobLeftIn ? 1 : 0) - (input.bobLeftOut ? 1 : 0);
    const rightDir = (input.bobRightOut ? 1 : 0) - (input.bobRightIn ? 1 : 0);
    if (leftDir !== 0 && !bobL.dragging) {
      const nextL = clamp(bobL.offset + leftDir * cfg.ADJUST_SPEED * dt, bobL.minOffset, bobL.maxOffset);
      if (Math.abs(nextL - bobL.offset) > 1e-4) GAME_STATE.gravity.bobDirty = true;
      bobL.offset = nextL;
    }
    if (rightDir !== 0 && !bobR.dragging) {
      const nextR = clamp(bobR.offset + rightDir * cfg.ADJUST_SPEED * dt, bobR.minOffset, bobR.maxOffset);
      if (Math.abs(nextR - bobR.offset) > 1e-4) GAME_STATE.gravity.bobDirty = true;
      bobR.offset = nextR;
    }

    // 3. Synchronized dual-bob trim via Q/E (shifts both bobs in tandem)
    const trimDir = (input.tiltRight ? 1 : 0) - (input.tiltLeft ? 1 : 0);
    watch.manualTiltActive = trimDir !== 0 || leftDir !== 0 || rightDir !== 0 || Boolean(input.draggingBobId);
    if (trimDir !== 0) {
      if (!bobL.dragging) {
        const nextL = clamp(bobL.offset + trimDir * cfg.TRIM_SPEED * dt, bobL.minOffset, bobL.maxOffset);
        if (Math.abs(nextL - bobL.offset) > 1e-4) GAME_STATE.gravity.bobDirty = true;
        bobL.offset = nextL;
      }
      if (!bobR.dragging) {
        const nextR = clamp(bobR.offset + trimDir * cfg.TRIM_SPEED * dt, bobR.minOffset, bobR.maxOffset);
        if (Math.abs(nextR - bobR.offset) > 1e-4) GAME_STATE.gravity.bobDirty = true;
        bobR.offset = nextR;
      }
    }

    // 4. Compute real torque equilibrium from plumb bobs + active escapement pallet + player weight
    const p = GAME_STATE.player;
    const esc = GAME_STATE.escapement;
    let playerTorque = 0;
    if (p.grounded && p.standingPlatformId === "inclinometer_beam") {
      playerTorque = clamp(p.x / cfg.RAIL_HALF_W, -1, 1) * cfg.PLAYER_TORQUE_FACTOR;
    }

    const palletBias =
      esc.activePallet === "left"
        ? -CONFIG.ESCAPEMENT.PALLET_BIAS_TORQUE
        : CONFIG.ESCAPEMENT.PALLET_BIAS_TORQUE;

    const bobTorque = bobL.offset * bobL.mass + bobR.offset * bobR.mass;
    const netTorque = bobTorque + palletBias + playerTorque;
    const swayDeg =
      Math.sin(GAME_STATE.elapsedTime * CONFIG.WATCH.IDLE_SWAY_SPEED) *
      CONFIG.WATCH.IDLE_SWAY_DEG *
      0.45;
    const eqDeg = clamp(netTorque * cfg.TORQUE_TO_DEG + swayDeg, -CONFIG.WATCH.MAX_TILT_DEG, CONFIG.WATCH.MAX_TILT_DEG);

    // Animate escapement anchor fork rocking smoothly to active pallet position
    const targetFork = esc.activePallet === "left" ? -0.22 : 0.22;
    esc.forkAngle += (targetFork - esc.forkAngle) * Math.min(1, dt * 11);

    // 5. Weighted spring-damper rotation for authentic brass inclinometer feel
    const prevAngleDeg = watch.tiltAngleDeg;
    const angularAccel = (eqDeg - watch.tiltAngleDeg) * cfg.SPRING_K - watch.tiltVelocityDeg * cfg.DAMPING;
    watch.tiltVelocityDeg += angularAccel * dt;
    watch.tiltAngleDeg = clamp(watch.tiltAngleDeg + watch.tiltVelocityDeg * dt, -CONFIG.WATCH.MAX_TILT_DEG, CONFIG.WATCH.MAX_TILT_DEG);
    const beamAngVelRad = degToRad(((watch.tiltAngleDeg - prevAngleDeg) * 0.62) / Math.max(dt, 1e-4));

    // Balance wheel oscillation (classic ~2 Hz horology tick rhythm)
    watch.balancePhase = Math.sin(GAME_STATE.elapsedTime * 4.2) * 0.62;

    // Subtle real-time sweep hands in the background dial
    watch.secondHandAngle = (GAME_STATE.elapsedTime * (Math.PI * 2)) / 60 - Math.PI * 0.5;
    watch.minuteHandAngle = -0.95 + GAME_STATE.elapsedTime * 0.004;
    watch.hourHandAngle = -2.15 + GAME_STATE.elapsedTime * 0.0005;

    // 6. Sync central pivoted inclinometer beam & animate damped plumb bob pendulums
    const clampedBeamRad = degToRad(clamp(watch.tiltAngleDeg * 0.62, -26, 26));
    let beam = null;
    for (let i = 0; i < GAME_STATE.platforms.length; i++) {
      const pl = GAME_STATE.platforms[i];
      if (pl.pivot) {
        pl.angle = clampedBeamRad;
        beam = pl;
      }
      pl.highlight = Math.max(0, pl.highlight - dt * 2.5);
    }

    // Animate gravity visual angle & flash smoothly toward totalShifts * 90° CW
    const grav = GAME_STATE.gravity;
    const targetGravAngle = grav.totalShifts * Math.PI * 0.5;
    grav.angleRad += (targetGravAngle - grav.angleRad) * Math.min(1, dt * 11);
    grav.shiftFlash = Math.max(0, grav.shiftFlash - dt * 1.8);

    for (let i = 0; i < GAME_STATE.plumbBobs.length; i++) {
      const bob = GAME_STATE.plumbBobs[i];
      const carriageVelX = ((bob.offset - bob.prevOffset) * cfg.RAIL_HALF_W) / Math.max(dt, 1e-4);
      const targetSwing = clamp(-carriageVelX * 0.0018 - beamAngVelRad * 0.09, -0.44, 0.44);
      const pAccel = (targetSwing - bob.swingAngle) * cfg.PENDULUM_K - bob.swingVel * cfg.PENDULUM_DAMP;
      bob.swingVel += pAccel * dt;
      bob.swingAngle = clamp(bob.swingAngle + bob.swingVel * dt, -0.5, 0.5);
    }

    if (beam) {
      syncPlumbBobGeometry(beam, GAME_STATE.plumbBobs, grav.angleRad);
    }

    // 7. Compute live balance telemetry vs. required stage angle & pallet position
    const diffDeg = Math.abs(watch.tiltAngleDeg - watch.targetAngleDeg);
    const tol = watch.targetToleranceDeg || cfg.BALANCED_TOL_DEG;
    esc.angleAligned = diffDeg <= tol;
    esc.palletAligned = esc.activePallet === esc.requiredPallet;

    const bal = GAME_STATE.balance;
    bal.netTorque = netTorque;
    bal.playerTorque = playerTorque;
    bal.equilibriumDeg = eqDeg;
    bal.percent = Math.round(clamp(100 - (diffDeg / 30) * 100, 0, 100));

    if (esc.angleAligned && esc.palletAligned) {
      bal.status = "BALANCED";
      bal.holdTime += dt;
      bal.bonusTimer += dt;
      if (GAME_STATE.load.state === "LOCKED") {
        esc.meter = Math.min(1, esc.meter + CONFIG.ESCAPEMENT.CHARGE_RATE * dt);
        if (esc.meter >= 1) {
          releaseLoad();
        }
      }
      if (bal.bonusTimer >= 1.5) {
        bal.bonusTimer -= 1.5;
        GAME_STATE.score += 25;
        spawnSparkBurst(0, 2, CONFIG.PALETTE.emerald, 4);
      }
    } else if (diffDeg <= cfg.ADJUSTING_TOL_DEG || esc.angleAligned) {
      bal.status = "ADJUSTING";
      bal.holdTime = 0;
      bal.bonusTimer = 0;
      if (GAME_STATE.load.state === "LOCKED") {
        esc.meter = Math.max(0, esc.meter - CONFIG.ESCAPEMENT.DECAY_RATE * 0.65 * dt);
      }
    } else {
      bal.status = "UNBALANCED";
      bal.holdTime = 0;
      bal.bonusTimer = 0;
      if (GAME_STATE.load.state === "LOCKED") {
        esc.meter = Math.max(0, esc.meter - CONFIG.ESCAPEMENT.DECAY_RATE * dt);
      }
    }

    // 8. Update the guided brass load rolling across the inclinometer beam
    if (beam) {
      updateEscapementLoad(dt, beam);
    }

    // Mainspring integrity slowly dips when heavily tilted and recovers when aligned
    const absTilt = Math.abs(watch.tiltAngleDeg);
    if (absTilt > 28) {
      GAME_STATE.integrity = Math.max(12, GAME_STATE.integrity - (absTilt - 28) * 0.45 * dt);
    } else {
      GAME_STATE.integrity = Math.min(100, GAME_STATE.integrity + 8 * dt);
    }
  }

  function updateEscapementLoad(dt, beam) {
    const load = GAME_STATE.load;
    const esc = GAME_STATE.escapement;
    const eCfg = CONFIG.ESCAPEMENT;

    if (load.state === "LOCKED") {
      load.localX = load.startLocalX;
      load.localVel = 0;
      syncLoadWorldCoords(beam, load);
      return;
    }

    if (load.state === "ROLLING") {
      // Physical rolling acceleration along the tilted beam using active gravity vector
      const grav = GAME_STATE.gravity;
      const beamTanX = Math.cos(beam.angle);
      const beamTanY = Math.sin(beam.angle);
      const gravAlongBeam = grav.gx * beamTanX + grav.gy * beamTanY;
      const accel = gravAlongBeam * eCfg.LOAD_GRAVITY_ACCEL;
      load.localVel += accel * dt;
      load.localVel *= Math.max(0, 1 - eCfg.LOAD_DRAG * dt);
      load.localX += load.localVel * dt;
      load.spinAngle += (load.localVel / load.radius) * dt;

      // Gentle player-automaton nudge if standing right beside the load
      const p = GAME_STATE.player;
      if (p.grounded && p.standingPlatformId === "inclinometer_beam") {
        const pCenterX = p.x - grav.gx * 16;
        const pCenterY = p.y - grav.gy * 16;
        const pTanVel = p.vx * grav.rx + p.vy * grav.ry;
        if (Math.hypot(load.worldX - pCenterX, load.worldY - pCenterY) < 22 && Math.abs(pTanVel) > 20) {
          load.localVel += Math.sign(pTanVel) * 65 * dt;
        }
      }

      syncLoadWorldCoords(beam, load);

      // Motion trail puff
      load.trail.push({ x: load.worldX, y: load.worldY, alpha: 0.72 });
      if (load.trail.length > 14) load.trail.shift();
      for (let i = 0; i < load.trail.length; i++) {
        load.trail[i].alpha = Math.max(0, load.trail[i].alpha - dt * 1.9);
      }

      // Check successful arrival inside the target dock cradle
      if (Math.abs(load.localX - load.dockLocalX) <= eCfg.LOAD_DOCK_TOL) {
        load.state = "DOCKED";
        load.localX = load.dockLocalX;
        load.localVel = 0;
        syncLoadWorldCoords(beam, load);
        esc.meter = 1;
        esc.stageDelayTimer = eCfg.STAGE_ADVANCE_DELAY;
        const bonus = 500 * GAME_STATE.level + Math.round(GAME_STATE.balance.percent * 2);
        GAME_STATE.score += bonus;
        spawnSparkBurst(load.worldX, load.worldY, CONFIG.PALETTE.emerald, 18);
        spawnSparkBurst(load.worldX, load.worldY, CONFIG.PALETTE.brassBright, 12);
        registerSuccessfulAction("LOAD_DOCK");
        return;
      }

      // Check if load rolled off either edge of the beam
      if (Math.abs(load.localX) > eCfg.LOAD_EDGE_X) {
        load.state = "FALLING";
        const cos = Math.cos(beam.angle);
        const sin = Math.sin(beam.angle);
        load.vx = load.localVel * cos;
        load.vy = load.localVel * sin;
        spawnSparkBurst(load.worldX, load.worldY, CONFIG.PALETTE.rubyBright, 10);
      }
      return;
    }

    if (load.state === "DOCKED") {
      syncLoadWorldCoords(beam, load);
      esc.stageDelayTimer -= dt;
      if (esc.stageDelayTimer <= 0) {
        loadStage(GAME_STATE.level); // level is 1-based -> next 0-based index
      }
      return;
    }

    if (load.state === "FALLING") {
      const grav = GAME_STATE.gravity;
      load.vy += grav.gy * 860 * dt;
      load.vx += grav.gx * 860 * dt;
      load.worldX += load.vx * dt;
      load.worldY += load.vy * dt;
      load.spinAngle += ((load.vx * grav.rx + load.vy * grav.ry) / load.radius) * dt;

      const maxLoadDist = CONFIG.WATCH.INNER_PLAY_RADIUS - load.radius;
      const dist = Math.hypot(load.worldX, load.worldY);
      const hitFloor = load.worldY >= CONFIG.WATCH.FLOOR_Y - load.radius;
      const hitRim = dist >= maxLoadDist;

      // Sprite-based circle-vs-OBB collision against steep switchback pathways
      if (GAME_STATE.switchbacks) {
        for (let i = 0; i < GAME_STATE.switchbacks.length; i++) {
          const seg = GAME_STATE.switchbacks[i];
          const hit = checkSpriteCircleVsOBB(load.worldX, load.worldY, load.radius, seg);
          if (hit) {
            load.worldX += hit.nx * hit.pen;
            load.worldY += hit.ny * hit.pen;
            const vn = load.vx * hit.nx + load.vy * hit.ny;
            if (vn < 0) {
              load.vx -= 1.28 * vn * hit.nx;
              load.vy -= 1.28 * vn * hit.ny;
              seg.highlight = 1.0;
            }
          }
        }
      }

      if (hitFloor || hitRim) {
        if (hitFloor) {
          load.worldY = CONFIG.WATCH.FLOOR_Y - load.radius;
          load.vy = -Math.abs(load.vy) * 0.25;
          load.vx *= 0.86;
        } else if (dist > 1e-6) {
          const nx = load.worldX / dist;
          const ny = load.worldY / dist;
          load.worldX = nx * maxLoadDist;
          load.worldY = ny * maxLoadDist;
          const vn = load.vx * nx + load.vy * ny;
          if (vn > 0) {
            load.vx -= 1.25 * vn * nx;
            load.vy -= 1.25 * vn * ny;
          }
          load.vx *= 0.88;
          load.vy *= 0.88;
        }

        if (esc.respawnTimer <= 0) {
          esc.respawnTimer = eCfg.LOAD_RESPAWN_DELAY;
          GAME_STATE.lives = Math.max(0, GAME_STATE.lives - 1);
          GAME_STATE.integrity = Math.max(15, GAME_STATE.integrity - 18);
          spawnSparkBurst(load.worldX, load.worldY, CONFIG.PALETTE.rubyBright, 14);
        }
      }

      if (esc.respawnTimer > 0) {
        esc.respawnTimer -= dt;
        if (esc.respawnTimer <= 0) {
          if (GAME_STATE.lives <= 0) {
            GAME_STATE.mode = "GAME_OVER";
            syncPauseOverlay();
            syncHUD();
          } else {
            const stageCfg = CONFIG.STAGES[GAME_STATE.level - 1];
            GAME_STATE.load = createLoadForStage(stageCfg);
            esc.meter = 0;
            syncLoadWorldCoords(beam, GAME_STATE.load);
          }
        }
      }
    }
  }

  function updateGears(dt) {
    // Tilt subtly modulates clockwork train speed for living mechanical feedback
    const tiltFactor = 1 + GAME_STATE.watch.tiltAngleDeg * 0.015;
    for (let i = 0; i < GAME_STATE.gears.length; i++) {
      const g = GAME_STATE.gears[i];
      g.angle += g.omega * tiltFactor * dt;
    }
  }

  /* ------------------------------------------------------------------------
     7. SUB-STEPPED 4-WAY GRAVITY SIMULATION, SOLID COLLISIONS & BOUNDARIES
     ------------------------------------------------------------------------ */
  function updatePlayer(dt) {
    const p = GAME_STATE.player;
    const input = GAME_STATE.input;
    const phys = CONFIG.PHYSICS;
    const grav = GAME_STATE.gravity;
    const gx = grav.gx;
    const gy = grav.gy;
    const rx = grav.rx;
    const ry = grav.ry;

    // Project current world velocity onto gravity-relative (tangent, gravity) axes
    let tanVel = p.vx * rx + p.vy * ry;
    let gravVel = p.vx * gx + p.vy * gy;

    // 1. Determine tangent steering intent (keyboard takes priority over mouse)
    const kbMove = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let moveIntent = kbMove;

    if (kbMove === 0 && input.mouse.down && !input.draggingBobId) {
      const dx = input.mouse.worldX - p.x;
      const dy = input.mouse.worldY - p.y;
      const tanDist = dx * rx + dy * ry;
      if (Math.abs(tanDist) > phys.MOUSE_DEADZONE) {
        const mag = Math.min(1, (Math.abs(tanDist) - phys.MOUSE_DEADZONE) / phys.MOUSE_FULL_SPEED_DIST);
        moveIntent = Math.sign(tanDist) * Math.max(0.28, mag);
      }
    } else if (kbMove === 0 && input.mouse.active && Math.abs(tanVel) < 8) {
      const dx = input.mouse.worldX - p.x;
      const dy = input.mouse.worldY - p.y;
      const tanDist = dx * rx + dy * ry;
      if (Math.abs(tanDist) > 18) p.facing = Math.sign(tanDist);
    }

    // 2. Smooth tangent acceleration & deceleration
    if (moveIntent !== 0) {
      const accel = p.grounded ? phys.MOVE_ACCEL : phys.AIR_ACCEL;
      const targetSpeed = moveIntent * phys.MAX_SPEED_X;
      if (Math.abs(moveIntent) < 1) {
        const diff = targetSpeed - tanVel;
        const maxStep = accel * dt;
        tanVel += clamp(diff, -maxStep, maxStep);
      } else {
        tanVel += moveIntent * accel * dt;
        tanVel = clamp(tanVel, -phys.MAX_SPEED_X, phys.MAX_SPEED_X);
      }
      p.facing = Math.sign(moveIntent);
    } else {
      const drag = p.grounded ? phys.GROUND_FRICTION : phys.AIR_DRAG;
      if (Math.abs(tanVel) <= drag * dt) {
        tanVel = 0;
      } else {
        tanVel -= Math.sign(tanVel) * drag * dt;
      }
    }

    // 3. Coyote time & jump buffering (jump impulse is along -gravity)
    if (p.grounded) {
      p.coyoteTimer = phys.COYOTE_TIME;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (input.jumpBufferTimer > 0) {
      input.jumpBufferTimer = Math.max(0, input.jumpBufferTimer - dt);
    }

    if (input.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      gravVel = phys.JUMP_VELOCITY; // negative along +gravity = upward jump
      p.grounded = false;
      p.standingPlatformId = null;
      p.coyoteTimer = 0;
      input.jumpBufferTimer = 0;
      p.squashX = 0.82;
      p.squashY = 1.2;
      spawnSparkBurst(p.x, p.y, CONFIG.PALETTE.brassBright, 5);
    }

    // Variable jump height: releasing jump early trims upward velocity
    if (input.jumpJustReleased) {
      if (gravVel < -140) {
        gravVel *= phys.JUMP_CUT_MULT;
      }
      input.jumpJustReleased = false;
    }

    // 4. Gravity acceleration along +down + optional fast-fall
    const gravMult = gravVel > 0 ? phys.FALL_GRAVITY_MULT : 1;
    gravVel += phys.GRAVITY * gravMult * dt;
    if (!p.grounded && input.down && gravVel > -120) {
      gravVel += phys.FAST_FALL_ACCEL * dt;
    }
    gravVel = Math.min(gravVel, phys.MAX_FALL_SPEED);

    // Reconstruct world-space velocity from (tanVel, gravVel)
    p.vx = tanVel * rx + gravVel * gx;
    p.vy = tanVel * ry + gravVel * gy;

    // 5. Sub-stepped integration + true solid collision resolution in 4 gravity directions
    const wasGrounded = p.grounded;
    const preStepGravVel = gravVel;
    const estDisp = Math.max(Math.abs(p.vx) * dt, Math.abs(p.vy) * dt);
    const steps = clamp(Math.ceil(estDisp / phys.SUBSTEP_MAX_DISP), 1, 10);
    const subDt = dt / steps;

    let landedThisFrame = false;
    let groundedPlatformId = null;
    let landedNormal = { x: -gx, y: -gy };
    let hardLanded = false;

    for (let s = 0; s < steps; s++) {
      p.x += p.vx * subDt;
      p.y += p.vy * subDt;

      let subGrounded = false;
      let subPlatformId = null;
      let subNormal = { x: -gx, y: -gy };

      for (let i = 0; i < GAME_STATE.platforms.length; i++) {
        const pl = GAME_STATE.platforms[i];
        const hit = pl.angle
          ? resolveRotatedPlatformCollision(p, pl, grav)
          : resolveAxisAlignedPlatformCollision(p, pl, grav);

        if (hit) {
          if (hit.type === "ground") {
            subGrounded = true;
            subPlatformId = pl.id;
            subNormal = hit.normal;
            if (!wasGrounded && preStepGravVel > 180) {
              hardLanded = true;
              pl.highlight = 1;
            }
            if (pl.pivot && Math.abs(pl.angle) > 0.03) {
              const slopeGrav = gx * Math.cos(pl.angle) + gy * Math.sin(pl.angle);
              p.vx += Math.cos(pl.angle) * slopeGrav * 280 * subDt;
              p.vy += Math.sin(pl.angle) * slopeGrav * 280 * subDt;
            }
          } else if (hit.type === "ceiling" && hit.bonked) {
            const headX = p.x - gx * p.height;
            const headY = p.y - gy * p.height;
            spawnSparkBurst(headX, headY, CONFIG.PALETTE.brassBright, 4);
            pl.highlight = 0.7;
          }
        }
      }

      // Check switchback pathways (horizontal, vertical & inclined solid rails)
      if (GAME_STATE.switchbacks) {
        for (let i = 0; i < GAME_STATE.switchbacks.length; i++) {
          const seg = GAME_STATE.switchbacks[i];
          seg.highlight = Math.max(0, seg.highlight - subDt * 2.2);
          const hit = seg.angle
            ? resolveRotatedPlatformCollision(p, seg, grav)
            : resolveAxisAlignedPlatformCollision(p, seg, grav);
          if (hit && hit.type === "ground") {
            subGrounded = true;
            subPlatformId = seg.id;
            subNormal = hit.normal;
            if (!wasGrounded && preStepGravVel > 180) {
              hardLanded = true;
              seg.highlight = 1;
            }
          }
        }
      }

      // Level 7: Moving rotating gear bridge solid platform collisions
      if (GAME_STATE.level === 7 && GAME_STATE.gearBridge) {
        for (let i = 0; i < GAME_STATE.gearBridge.length; i++) {
          const gb = GAME_STATE.gearBridge[i];
          const hit = resolveAxisAlignedPlatformCollision(p, gb, grav);
          if (hit && hit.type === "ground") {
            subGrounded = true;
            subPlatformId = gb.id;
            subNormal = hit.normal;
          }
        }
      }

      // Solid lower chassis deck at FLOOR_Y (acts as floor when gravity is Down, wall/ceiling otherwise)
      const floorHit = resolveLowerDeckCollision(p, grav);
      if (floorHit) {
        if (floorHit.grounded) {
          if (!wasGrounded && preStepGravVel > 180) hardLanded = true;
          subGrounded = true;
          subPlatformId = "lower_deck";
          subNormal = { x: 0, y: -1 };
        }
      }

      // Circular inner pocket watch bezel boundary (also grounds player when gravity pushes into rim!)
      const rimHit = constrainPlayerToWatchRim(p, subGrounded || (wasGrounded && p.standingPlatformId === "watch_rim" && preStepGravVel >= -150), grav);
      if (rimHit && rimHit.grounded) {
        if (!wasGrounded && preStepGravVel > 180) hardLanded = true;
        subGrounded = true;
        subPlatformId = "watch_rim";
        subNormal = rimHit.normal;
      }

      constrainPlayerToScreenBounds(p, grav);

      if (subGrounded) {
        landedThisFrame = true;
        groundedPlatformId = subPlatformId;
        landedNormal = subNormal;
      }
    }

    p.grounded = landedThisFrame;
    p.standingPlatformId = landedThisFrame ? groundedPlatformId : null;
    p.lastContactNormal = landedNormal;

    // Register a successful player action when landing on a new distinct platform
    if (!wasGrounded && landedThisFrame && groundedPlatformId && groundedPlatformId !== p.lastActionPlatformId) {
      p.lastActionPlatformId = groundedPlatformId;
      registerSuccessfulAction("LAND_PLATFORM");
    }

    if (hardLanded) {
      p.squashX = 1.18;
      p.squashY = 0.82;
      spawnSparkBurst(p.x, p.y, CONFIG.PALETTE.brassMid, 5);
    }

    // 6. Character animations & smooth 90° clockwise rotation toward active gravity
    const targetRot = grav.totalShifts * Math.PI * 0.5;
    p.rotationRad += (targetRot - p.rotationRad) * Math.min(1, dt * 13);

    const finalTanVel = p.vx * rx + p.vy * ry;
    const speedRatio = Math.min(1, Math.abs(finalTanVel) / phys.MAX_SPEED_X);
    if (p.grounded && speedRatio > 0.05) {
      p.walkPhase += dt * (8 + speedRatio * 8);
    } else {
      p.walkPhase += dt * 1.6;
    }
    p.idlePhase += dt * 3.1;
    p.keyAngle += dt * (2.6 + speedRatio * 5.2);

    p.squashX += (1 - p.squashX) * Math.min(1, dt * 12);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 12);
  }

  function getPlayerCapsuleBounds(p, grav) {
    const r = p.width * 0.5;
    const c1x = p.x - grav.gx * r;
    const c1y = p.y - grav.gy * r;
    const c2x = p.x - grav.gx * (p.height - r);
    const c2y = p.y - grav.gy * (p.height - r);
    return {
      r,
      c1x,
      c1y,
      c2x,
      c2y,
      left: Math.min(c1x, c2x) - r,
      right: Math.max(c1x, c2x) + r,
      top: Math.min(c1y, c2y) - r,
      bottom: Math.max(c1y, c2y) + r,
    };
  }

  /**
   * Solid AABB-vs-AABB resolution supporting all 4 cardinal gravity directions.
   */
  function resolveAxisAlignedPlatformCollision(p, pl, grav) {
    const box = getPlayerCapsuleBounds(p, grav);

    const plLeft = pl.x - pl.w * 0.5;
    const plRight = pl.x + pl.w * 0.5;
    const plTop = pl.y - pl.h * 0.5;
    const plBottom = pl.y + pl.h * 0.5;

    const overlapLeft = box.right - plLeft;
    const overlapRight = plRight - box.left;
    const overlapTop = box.bottom - plTop;
    const overlapBottom = plBottom - box.top;

    if (overlapLeft <= 0 || overlapRight <= 0 || overlapTop <= 0 || overlapBottom <= 0) {
      return null;
    }

    const minX = Math.min(overlapLeft, overlapRight);
    const minY = Math.min(overlapTop, overlapBottom);
    let nx = 0;
    let ny = 0;
    let pen = 0;

    if (minY <= minX) {
      if (overlapTop <= overlapBottom) {
        ny = -1;
        pen = overlapTop;
      } else {
        ny = 1;
        pen = overlapBottom;
      }
    } else if (overlapLeft < overlapRight) {
      nx = -1;
      pen = overlapLeft;
    } else {
      nx = 1;
      pen = overlapRight;
    }

    p.x += nx * pen;
    p.y += ny * pen;

    const vn = p.vx * nx + p.vy * ny;
    let bonked = false;
    if (vn < 0) {
      if (vn < -100) bonked = true;
      p.vx -= vn * nx;
      p.vy -= vn * ny;
    }

    const upDot = -(nx * grav.gx + ny * grav.gy);
    if (upDot > 0.55) {
      return { type: "ground", normal: { x: nx, y: ny } };
    }
    if (upDot < -0.55) {
      return { type: "ceiling", normal: { x: nx, y: ny }, bonked };
    }
    return { type: "side", normal: { x: nx, y: ny } };
  }

  /**
   * Solid Capsule-vs-OBB resolution for the tilted central inclinometer beam
   * supporting all 4 cardinal gravity directions.
   */
  function resolveRotatedPlatformCollision(p, pl, grav) {
    const r = p.width * 0.5;
    const hw = pl.w * 0.5;
    const hh = pl.h * 0.5;
    const cos = Math.cos(pl.angle);
    const sin = Math.sin(pl.angle);

    const circles = [
      { x: p.x - grav.gx * r, y: p.y - grav.gy * r },
      { x: p.x - grav.gx * (p.height - r), y: p.y - grav.gy * (p.height - r) },
    ];

    let best = null;

    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const dx = c.x - pl.x;
      const dy = c.y - pl.y;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;

      const clx = clamp(lx, -hw, hw);
      const cly = clamp(ly, -hh, hh);
      let nxL = lx - clx;
      let nyL = ly - cly;
      const dist = Math.hypot(nxL, nyL);

      let pen = 0;
      if (dist < 1e-6) {
        const penX = hw - Math.abs(lx);
        const penY = hh - Math.abs(ly);
        if (penY <= penX) {
          nxL = 0;
          nyL = ly < 0 ? -1 : 1;
          pen = penY + r;
        } else {
          nxL = lx < 0 ? -1 : 1;
          nyL = 0;
          pen = penX + r;
        }
      } else if (dist < r) {
        pen = r - dist;
        nxL /= dist;
        nyL /= dist;
      } else {
        continue;
      }

      if (!best || pen > best.pen) {
        best = {
          pen,
          nx: nxL * cos - nyL * sin,
          ny: nxL * sin + nyL * cos,
        };
      }
    }

    if (!best) return null;

    p.x += best.nx * best.pen;
    p.y += best.ny * best.pen;

    const vn = p.vx * best.nx + p.vy * best.ny;
    let bonked = false;
    if (vn < 0) {
      if (vn < -100) bonked = true;
      p.vx -= vn * best.nx;
      p.vy -= vn * best.ny;
    }

    const upDot = -(best.nx * grav.gx + best.ny * grav.gy);
    if (upDot > 0.55) {
      return { type: "ground", normal: { x: best.nx, y: best.ny } };
    }
    if (upDot < -0.55) {
      return { type: "ceiling", normal: { x: best.nx, y: best.ny }, bonked };
    }
    return { type: "side", normal: { x: best.nx, y: best.ny } };
  }

  /**
   * Sprite-based circle-vs-OBB collision test used for the guided load sprite
   * colliding with horizontal, vertical, and steep inclined switchback segments.
   */
  function checkSpriteCircleVsOBB(cx, cy, r, box) {
    const hw = box.w * 0.5;
    const hh = box.h * 0.5;
    const cos = Math.cos(box.angle || 0);
    const sin = Math.sin(box.angle || 0);
    const dx = cx - box.x;
    const dy = cy - box.y;
    const lx = dx * cos + dy * sin;
    const ly = -dx * sin + dy * cos;

    const clx = clamp(lx, -hw, hw);
    const cly = clamp(ly, -hh, hh);
    let nxL = lx - clx;
    let nyL = ly - cly;
    const dist = Math.hypot(nxL, nyL);

    if (dist >= r) return null;

    let pen = 0;
    if (dist < 1e-6) {
      const penX = hw - Math.abs(lx);
      const penY = hh - Math.abs(ly);
      if (penY <= penX) {
        nxL = 0;
        nyL = ly < 0 ? -1 : 1;
        pen = penY + r;
      } else {
        nxL = lx < 0 ? -1 : 1;
        nyL = 0;
        pen = penX + r;
      }
    } else {
      pen = r - dist;
      nxL /= dist;
      nyL /= dist;
    }

    return {
      pen,
      nx: nxL * cos - nyL * sin,
      ny: nxL * sin + nyL * cos,
    };
  }

  function resolveLowerDeckCollision(p, grav) {
    const box = getPlayerCapsuleBounds(p, grav);
    const floorY = CONFIG.WATCH.FLOOR_Y;
    if (box.bottom <= floorY) return null;

    const pen = box.bottom - floorY;
    p.y -= pen;
    if (p.vy > 0) p.vy = 0;

    return { grounded: grav.gy > 0.55 };
  }

  /**
   * Keeps the player's entire capsule strictly inside the circular watch rim,
   * and grounds the player when gravity pulls them onto the rim (Left/Up/Right gravity).
   */
  function constrainPlayerToWatchRim(p, isGrounded, grav) {
    const g = grav || GAME_STATE.gravity;
    const r = p.width * 0.5;
    const maxDist = CONFIG.WATCH.INNER_PLAY_RADIUS - r;
    const circles = [
      { x: p.x - g.gx * r, y: p.y - g.gy * r },
      { x: p.x - g.gx * (p.height - r), y: p.y - g.gy * (p.height - r) },
    ];

    let rimGrounded = false;
    let groundNormal = null;

    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const dist = Math.hypot(c.x, c.y);
      // Gentle rim adhesion when walking along the curved inner watch bowl
      if (isGrounded && dist < maxDist && dist > maxDist - 4 && dist > 1e-6) {
        const nx = c.x / dist;
        const ny = c.y / dist;
        if (nx * g.gx + ny * g.gy > 0.28) {
          rimGrounded = true;
          groundNormal = { x: -nx, y: -ny };
        }
      }
      if (dist > maxDist && dist > 1e-6) {
        const nx = c.x / dist; // outward rim normal
        const ny = c.y / dist;
        const gravIntoRim = nx * g.gx + ny * g.gy;
        const gravVel = p.vx * g.gx + p.vy * g.gy;

        if ((isGrounded || gravVel >= -40) && gravIntoRim > 0.28) {
          rimGrounded = true;
          groundNormal = { x: -nx, y: -ny };
        }

        const push = dist - maxDist;
        p.x -= nx * push;
        p.y -= ny * push;

        const vn = p.vx * nx + p.vy * ny;
        if (vn > 0) {
          p.vx -= vn * nx;
          p.vy -= vn * ny;
        }

        if (i === 0 && circles[1]) {
          circles[1].x = p.x - g.gx * (p.height - r);
          circles[1].y = p.y - g.gy * (p.height - r);
        }
      }
    }

    return rimGrounded ? { grounded: true, normal: groundNormal } : null;
  }

  /**
   * Guarantees the player's entire capsule always remains inside visible single-screen canvas bounds.
   */
  function constrainPlayerToScreenBounds(p, grav) {
    const vp = GAME_STATE.viewport;
    if (vp.scale <= 0) return;

    const g = grav || GAME_STATE.gravity;
    const box = getPlayerCapsuleBounds(p, g);
    const minWorldX = (16 - vp.offsetX) / vp.scale;
    const maxWorldX = (vp.width - 16 - vp.offsetX) / vp.scale;
    const minWorldY = (8 - vp.offsetY) / vp.scale;
    const maxWorldY = (vp.height - 8 - vp.offsetY) / vp.scale;

    if (box.left < minWorldX) {
      p.x += minWorldX - box.left;
      if (p.vx < 0) p.vx = 0;
    } else if (box.right > maxWorldX) {
      p.x -= box.right - maxWorldX;
      if (p.vx > 0) p.vx = 0;
    }
    if (box.top < minWorldY) {
      p.y += minWorldY - box.top;
      if (p.vy < 0) p.vy = 0;
    } else if (box.bottom > maxWorldY) {
      p.y -= box.bottom - maxWorldY;
      if (p.vy > 0) p.vy = 0;
    }
  }

  function updateJewels() {
    const p = GAME_STATE.player;
    const grav = GAME_STATE.gravity;
    const playerCenterX = p.x - grav.gx * (p.height * 0.5);
    const playerCenterY = p.y - grav.gy * (p.height * 0.5);

    for (let i = 0; i < GAME_STATE.jewels.length; i++) {
      const j = GAME_STATE.jewels[i];
      if (j.collected) continue;

      const bobY = j.y + Math.sin(GAME_STATE.elapsedTime * 2.8 + j.bobOffset) * 5;
      const dist = Math.hypot(playerCenterX - j.x, playerCenterY - bobY);
      if (dist < 26) {
        j.collected = true;
        GAME_STATE.jewelsCollected += 1;
        GAME_STATE.score += j.value;
        spawnSparkBurst(j.x, bobY, CONFIG.PALETTE.rubyBright, 12);
        registerSuccessfulAction("JEWEL");
      }
    }
  }

  function updateMotes(dt) {
    const maxR = CONFIG.WATCH.DIAL_RADIUS - 20;
    const grav = GAME_STATE.gravity;
    const tiltDrift = GAME_STATE.watch.tiltAngleDeg * 0.35;

    for (let i = 0; i < GAME_STATE.motes.length; i++) {
      const m = GAME_STATE.motes[i];
      m.x += (-grav.gx * 9 + grav.rx * (m.speedX + tiltDrift)) * dt;
      m.y += (-grav.gy * 9 + grav.ry * -m.speedY) * dt;

      if (Math.hypot(m.x, m.y) > maxR) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * (maxR * 0.72);
        m.x = Math.cos(a) * r;
        m.y = Math.sin(a) * r;
      }
    }
  }

  function updateSparks(dt) {
    const grav = GAME_STATE.gravity;
    for (let i = GAME_STATE.sparks.length - 1; i >= 0; i--) {
      const s = GAME_STATE.sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        GAME_STATE.sparks.splice(i, 1);
        continue;
      }
      s.vx += grav.gx * 320 * dt;
      s.vy += grav.gy * 320 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  }

  /* ------------------------------------------------------------------------
     8. PROCEDURAL POCKET WATCH & ENTITY RENDERING
     ------------------------------------------------------------------------ */
  function render() {
    const ctx = DOM.ctx;
    const vp = GAME_STATE.viewport;

    ctx.save();
    ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);

    // 1. Workshop ambient background outside the watch
    drawAmbientBackdrop(ctx, vp.width, vp.height);

    // Transform into pocket-watch virtual coordinate space
    ctx.translate(vp.offsetX, vp.offsetY);
    ctx.scale(vp.scale, vp.scale);

    // 2. Crown, winding stem, and hanging bow ring (behind main bezel)
    drawPocketWatchCrown(ctx);

    // 3. Outer brass pocket watch case & beveled frame
    drawOuterWatchCase(ctx);

    // 4. Clipped interior chamber (dark mechanical background + gears + world)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, CONFIG.WATCH.DIAL_RADIUS, 0, Math.PI * 2);
    ctx.clip();

    drawMechanicalBackground(ctx);
    // Phase 11: Smoothly rotating inner gear chamber decoration on Level 4
    ctx.save();
    if (GAME_STATE.level === 4) {
      ctx.rotate(Math.sin(GAME_STATE.elapsedTime * 0.22) * 0.08 + GAME_STATE.gravity.angleRad * 0.15);
    }
    drawGearsByLayer(ctx, 0);
    drawClockworkHandsBackdrop(ctx);
    drawBalanceWheel(ctx);
    drawGearsByLayer(ctx, 1);
    ctx.restore();
    drawDialInclinometerMarkings(ctx);
    drawMotes(ctx);
    drawGearsByLayer(ctx, 2);

    // Structural brass struts connecting platforms subtly to the case walls
    drawBridgeSupports(ctx);

    // Solid lower chassis deck (floor boundary at bottom of watch chamber)
    drawLowerChassisDeck(ctx);

    // Phase 6: Steep switchback pathways (horizontal, vertical & inclined rails)
    drawSwitchbackPathways(ctx);

    // Escapement pallet inclinometer arc, rotating indicator & two pallet stones
    drawEscapementMechanism(ctx);

    // Playable platforms
    drawPlatforms(ctx);

    // Guided brass load, launch cup & target dock on the inclinometer beam
    drawGuidedLoad(ctx);

    // Dual movable plumb bobs suspended from the central inclinometer beam
    drawPlumbBobs(ctx);

    // Ruby jewel markers
    drawJewels(ctx);

    // Subtle mouse / touch target reticle when pointer steering is active
    drawPointerReticle(ctx);

    // Player clockwork automaton
    drawPlayer(ctx);

    // Sparks
    drawSparks(ctx);

    // Phase 7: Moving mainspring coil mechanical obstacles & warnings (active from Stage 2+)
    if (GAME_STATE.level > 1) {
      drawMainspringCoils(ctx);
    }

    // Phase 8: Beginner tutorial instructions & completion banner on Stage 1
    if (GAME_STATE.level === 1) {
      drawTutorialBanner(ctx);
    }

    // Phase 9: Level 2 required balanced angle & completion progress banner
    if (GAME_STATE.level === 2) {
      drawLevel2Banner(ctx);
    }

    // Phase 10: Level 3 brass staircase platforms, action counter & gravity warning
    if (GAME_STATE.level >= 3) {
      drawStaircasePlatforms(ctx);
    }
    if (GAME_STATE.level === 3) {
      drawLevel3Banner(ctx);
    }
    // Phase 11: Level 4 rotating pocketwatch chamber status banner
    if (GAME_STATE.level === 4) {
      drawLevel4Banner(ctx);
    }

    // Phase 12: Level 5 narrow mechanical corridor, safe zones & warning banner
    if (GAME_STATE.level === 5) {
      drawLevel5Corridor(ctx);
      drawLevel5Banner(ctx);
    }

    // Phase 13: Level 6 two connected steep inclines & dual balancing sections
    if (GAME_STATE.level === 6) {
      drawLevel6Sections(ctx);
      drawLevel6Banner(ctx);
    }

    // Phase 14: Level 7 rotating gear bridge platforms & status banner
    if (GAME_STATE.level === 7) {
      drawLevel7GearBridge(ctx);
      drawLevel7Banner(ctx);
    }

    // Phase 15: Level 8 animated pendulum & timing-based narrow pathway banner
    if (GAME_STATE.level === 8) {
      drawLevel8Pendulum(ctx);
      drawLevel8Banner(ctx);
    }

    // Phase 16: Level 9 mechanical labyrinth with balance checkpoints
    if (GAME_STATE.level === 9) {
      drawLevel9Labyrinth(ctx);
      drawLevel9Banner(ctx);
    }

    // Phase 17: Level 10 grand finale broken escapement & completion animation
    if (GAME_STATE.level === 10) {
      drawLevel10Escapement(ctx);
      drawLevel10Banner(ctx);
    }

    // Phase 18: Levels 11-15 master horology stages (combine rotating gears, pendulum, coils & bridge)
    if (GAME_STATE.level >= 11 && GAME_STATE.level <= 15) {
      if (GAME_STATE.level % 2 === 1) drawLevel8Pendulum(ctx);
      if (GAME_STATE.level >= 13) drawLevel10Escapement(ctx);
      drawAdvancedLevelBanner(ctx);
    }

    // Phase 19: Levels 16-20 limited visibility finale with Level 20 escape challenge
    if (GAME_STATE.level >= 16) {
      drawLevel8Pendulum(ctx);
      drawLevel10Escapement(ctx);
      drawLimitedVisibilityOverlay(ctx);
      drawFinaleLevelBanner(ctx);
    }

    // Subtle gravity direction & 5-action shift flash ring inside watch
    drawGravityCompass(ctx);

    // Curved crystal glass reflection & inner shadow rim
    drawCrystalGlassOverlay(ctx);

    // Optional debug overlay (press O)
    if (GAME_STATE.debug) {
      drawDebugOverlay(ctx);
    }

    ctx.restore();

    // 5. Crisp inner bezel flange + top/bottom diegetic inclinometer indicator
    drawBezelOverlayAndNeedle(ctx);

    ctx.restore();
  }

  function drawAmbientBackdrop(ctx, width, height) {
    const cx = width * 0.5;
    const cy = GAME_STATE.viewport.offsetY;
    const maxDim = Math.max(width, height);

    const bg = ctx.createRadialGradient(cx, cy, maxDim * 0.08, cx, cy, maxDim * 0.72);
    bg.addColorStop(0, "#2b2217");
    bg.addColorStop(0.32, "#171412");
    bg.addColorStop(0.7, "#0b0c10");
    bg.addColorStop(1, "#050608");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Faint drafting reticle rings on the dark horologist's workbench
    ctx.save();
    ctx.strokeStyle = "rgba(216, 174, 96, 0.055)";
    ctx.lineWidth = 1;
    const rBase = GAME_STATE.viewport.scale * 470;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, rBase + i * 54, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - maxDim * 0.5, cy);
    ctx.lineTo(cx + maxDim * 0.5, cy);
    ctx.moveTo(cx, cy - maxDim * 0.5);
    ctx.lineTo(cx, cy + maxDim * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  function drawPocketWatchCrown(ctx) {
    ctx.save();

    // Subtle hanging bow ring above the crown
    ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(0, -478, 52, Math.PI * 0.85, Math.PI * 2.15);
    ctx.stroke();

    const bowGrad = ctx.createLinearGradient(-56, -530, 56, -445);
    bowGrad.addColorStop(0, "#76511f");
    bowGrad.addColorStop(0.3, "#f1cf87");
    bowGrad.addColorStop(0.55, "#b9863a");
    bowGrad.addColorStop(0.82, "#f3d89c");
    bowGrad.addColorStop(1, "#5c3d15");
    ctx.strokeStyle = bowGrad;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(0, -478, 52, Math.PI * 0.82, Math.PI * 2.18);
    ctx.stroke();

    // Winding neck / pendant stem
    const stemGrad = ctx.createLinearGradient(-34, 0, 34, 0);
    stemGrad.addColorStop(0, "#4f3412");
    stemGrad.addColorStop(0.28, "#e6c176");
    stemGrad.addColorStop(0.55, "#a97b34");
    stemGrad.addColorStop(0.82, "#f1d18f");
    stemGrad.addColorStop(1, "#442c0f");

    ctx.fillStyle = stemGrad;
    roundRectPath(ctx, -30, -448, 60, 46, 8);
    ctx.fill();
    ctx.strokeStyle = "#2b1b09";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Knurled winding crown knob
    const crownGrad = ctx.createLinearGradient(-46, 0, 46, 0);
    crownGrad.addColorStop(0, "#4a3010");
    crownGrad.addColorStop(0.22, "#edd08e");
    crownGrad.addColorStop(0.5, "#b48234");
    crownGrad.addColorStop(0.78, "#f3d89e");
    crownGrad.addColorStop(1, "#3c260b");

    ctx.fillStyle = crownGrad;
    roundRectPath(ctx, -44, -478, 88, 34, 12);
    ctx.fill();
    ctx.strokeStyle = "#2e1d09";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Crown ridges
    ctx.strokeStyle = "rgba(42, 26, 8, 0.5)";
    ctx.lineWidth = 2;
    for (let x = -34; x <= 34; x += 6.8) {
      ctx.beginPath();
      ctx.moveTo(x, -475);
      ctx.lineTo(x, -447);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawOuterWatchCase(ctx) {
    const R = CONFIG.WATCH.OUTER_RADIUS;

    // Deep grounded drop shadow behind watch
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 55;
    ctx.shadowOffsetY = 20;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = "#18120a";
    ctx.fill();
    ctx.restore();

    // Outer antique brass casing gradient
    const outerGrad = ctx.createLinearGradient(-R * 0.72, -R * 0.8, R * 0.75, R * 0.85);
    outerGrad.addColorStop(0, "#855e24");
    outerGrad.addColorStop(0.22, "#f3d89b");
    outerGrad.addColorStop(0.45, "#a77731");
    outerGrad.addColorStop(0.68, "#4c3211");
    outerGrad.addColorStop(0.86, "#dcb366");
    outerGrad.addColorStop(1, "#5c3c13");

    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = outerGrad;
    ctx.fill();

    // Inner recessed bevel step
    const stepGrad = ctx.createLinearGradient(R * 0.65, R * 0.65, -R * 0.65, -R * 0.65);
    stepGrad.addColorStop(0, "#f0cf88");
    stepGrad.addColorStop(0.35, "#785320");
    stepGrad.addColorStop(0.7, "#3a260d");
    stepGrad.addColorStop(1, "#c89747");

    ctx.beginPath();
    ctx.arc(0, 0, R - 18, 0, Math.PI * 2);
    ctx.fillStyle = stepGrad;
    ctx.fill();

    // Machined gunmetal bezel groove
    ctx.beginPath();
    ctx.arc(0, 0, CONFIG.WATCH.BEZEL_INNER_RADIUS + 14, 0, Math.PI * 2);
    ctx.strokeStyle = "#1b1611";
    ctx.lineWidth = 6;
    ctx.stroke();

    // Case bezel rivets (12 positions)
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const rx = Math.cos(a) * (R - 9);
      const ry = Math.sin(a) * (R - 9);
      drawScrew(ctx, rx, ry, 4.4, a + 0.6, "brass");
    }

    // Thin inner brass chamfer ring framing the dial
    const innerRingGrad = ctx.createLinearGradient(-R * 0.5, -R * 0.5, R * 0.5, R * 0.5);
    innerRingGrad.addColorStop(0, "#f6dda5");
    innerRingGrad.addColorStop(0.5, "#8b6327");
    innerRingGrad.addColorStop(1, "#3b260c");
    ctx.beginPath();
    ctx.arc(0, 0, CONFIG.WATCH.BEZEL_INNER_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = innerRingGrad;
    ctx.fill();

    // Innermost dark chapter flange
    ctx.beginPath();
    ctx.arc(0, 0, CONFIG.WATCH.DIAL_RADIUS + 14, 0, Math.PI * 2);
    ctx.fillStyle = "#14110e";
    ctx.fill();
  }

  function drawMechanicalBackground(ctx) {
    const R = CONFIG.WATCH.DIAL_RADIUS;

    // Deep obsidian-slate chamber with warm brass center glow
    const bg = ctx.createRadialGradient(0, -35, 30, 0, 0, R);
    bg.addColorStop(0, "#23252f");
    bg.addColorStop(0.45, "#141720");
    bg.addColorStop(0.82, "#0c0e13");
    bg.addColorStop(1, "#07080b");
    ctx.fillStyle = bg;
    ctx.fillRect(-R, -R, R * 2, R * 2);

    // Recessed brushed baseplates (Côtes de Genève inspired diagonal texture)
    ctx.save();
    ctx.strokeStyle = "rgba(255, 224, 165, 0.03)";
    ctx.lineWidth = 6;
    for (let x = -R * 1.4; x <= R * 1.4; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x - 140, -R);
      ctx.lineTo(x + 140, R);
      ctx.stroke();
    }
    ctx.restore();

    // Concentric lathe-turned guilloché rings
    ctx.save();
    for (let rad = 52; rad < R; rad += 34) {
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.strokeStyle = rad % 68 === 52 ? "rgba(220, 178, 96, 0.07)" : "rgba(255, 255, 255, 0.025)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // Structural recessed steel bridge arch behind the main gear trains
    ctx.save();
    ctx.fillStyle = "rgba(22, 26, 36, 0.72)";
    ctx.strokeStyle = "rgba(206, 164, 88, 0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-R, -42);
    ctx.quadraticCurveTo(0, -165, R, -42);
    ctx.lineTo(R, 74);
    ctx.quadraticCurveTo(0, -40, -R, 74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Blued steel chassis screws in the dark recess
    drawScrew(ctx, -280, -46, 7, 0.4, "steel");
    drawScrew(ctx, 280, -46, 7, 1.8, "steel");
    drawScrew(ctx, -252, 165, 6.5, 2.3, "steel");
    drawScrew(ctx, 252, 165, 6.5, 0.9, "steel");
    // Chassis rivets flanking the upper arch
    drawScrew(ctx, -108, -264, 6, 1.1, "steel");
    drawScrew(ctx, 108, -264, 6, 2.7, "steel");
  }

  function drawClockworkHandsBackdrop(ctx) {
    // Faint giant pocket watch hands behind midground gears for depth
    const w = GAME_STATE.watch;
    ctx.save();
    ctx.globalAlpha = 0.2;

    // Hour hand
    ctx.save();
    ctx.rotate(w.hourHandAngle);
    ctx.fillStyle = "#d9ae62";
    ctx.beginPath();
    ctx.moveTo(-18, -7);
    ctx.lineTo(155, -2.5);
    ctx.lineTo(182, 0);
    ctx.lineTo(155, 2.5);
    ctx.lineTo(-18, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Minute hand
    ctx.save();
    ctx.rotate(w.minuteHandAngle);
    ctx.fillStyle = "#f0cf8b";
    ctx.beginPath();
    ctx.moveTo(-26, -5);
    ctx.lineTo(255, -1.8);
    ctx.lineTo(286, 0);
    ctx.lineTo(255, 1.8);
    ctx.lineTo(-26, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Sweep second hand
    ctx.save();
    ctx.rotate(w.secondHandAngle);
    ctx.strokeStyle = "#d93860";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    ctx.lineTo(318, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-28, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawBalanceWheel(ctx) {
    // Oscillating balance wheel & hairspring seated behind the main bridge
    ctx.save();
    ctx.translate(0, 140);
    ctx.globalAlpha = 0.62;

    // Coiled blued hairspring spiral
    ctx.save();
    ctx.strokeStyle = "rgba(110, 152, 206, 0.45)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let t = 0; t < Math.PI * 10; t += 0.22) {
      const r = 8 + t * 1.9;
      const sx = Math.cos(t + GAME_STATE.watch.balancePhase * 0.25) * r;
      const sy = Math.sin(t + GAME_STATE.watch.balancePhase * 0.25) * r;
      if (t === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.restore();

    // Oscillating brass rim with micro-poising screws
    ctx.rotate(GAME_STATE.watch.balancePhase);
    ctx.strokeStyle = "#d4a34f";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#6e4c1d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 83.5, 0, Math.PI * 2);
    ctx.stroke();

    // 3 balance arms
    ctx.strokeStyle = "#c39242";
    ctx.lineWidth = 6;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 86, Math.sin(a) * 86);
      ctx.stroke();
    }

    // Perimeter poising weights
    ctx.fillStyle = "#f2d593";
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 95, Math.sin(a) * 95, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawGearsByLayer(ctx, layer) {
    for (let i = 0; i < GAME_STATE.gears.length; i++) {
      const gear = GAME_STATE.gears[i];
      if (gear.layer === layer) {
        drawSpurGear(ctx, gear);
      }
    }
  }

  function getGearColors(palette) {
    switch (palette) {
      case "brassLight":
        return { hi: "#f6dba0", mid: "#d8a852", lo: "#7e5921", stroke: "#3a270c" };
      case "copper":
        return { hi: "#dca072", mid: "#aa663d", lo: "#5b2f17", stroke: "#2d1609" };
      case "bronze":
        return { hi: "#8c7249", mid: "#5c492d", lo: "#2e2416", stroke: "#18120a" };
      case "steel":
        return { hi: "#647a96", mid: "#3d4d63", lo: "#1f2733", stroke: "#12161e" };
      default:
        return { hi: "#edd08b", mid: "#bc8b3d", lo: "#654518", stroke: "#2b1c08" };
    }
  }

  function drawSpurGear(ctx, g) {
    const colors = getGearColors(g.palette);
    const isDeep = g.layer === 0;

    ctx.save();
    ctx.translate(g.x, g.y);

    if (!isDeep) {
      ctx.shadowColor = "rgba(0, 0, 0, 0.52)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 5;
    } else {
      ctx.globalAlpha = 0.48;
    }

    ctx.rotate(g.angle);

    // Metallic radial body gradient
    const grad = ctx.createRadialGradient(-g.pitchRadius * 0.25, -g.pitchRadius * 0.25, 4, 0, 0, g.outerRadius);
    grad.addColorStop(0, colors.hi);
    grad.addColorStop(0.55, colors.mid);
    grad.addColorStop(1, colors.lo);

    // Build spur gear teeth profile
    const step = (Math.PI * 2) / g.teeth;
    const tipHalf = step * 0.16;
    const baseHalf = step * 0.28;

    ctx.beginPath();
    for (let i = 0; i < g.teeth; i++) {
      const a = i * step;
      const a0 = a - baseHalf;
      const a1 = a - tipHalf;
      const a2 = a + tipHalf;
      const a3 = a + baseHalf;

      if (i === 0) ctx.moveTo(Math.cos(a0) * g.rootRadius, Math.sin(a0) * g.rootRadius);
      else ctx.lineTo(Math.cos(a0) * g.rootRadius, Math.sin(a0) * g.rootRadius);

      ctx.lineTo(Math.cos(a1) * g.outerRadius, Math.sin(a1) * g.outerRadius);
      ctx.lineTo(Math.cos(a2) * g.outerRadius, Math.sin(a2) * g.outerRadius);
      ctx.lineTo(Math.cos(a3) * g.rootRadius, Math.sin(a3) * g.rootRadius);
    }
    ctx.closePath();

    // Cut out spoked windows using evenodd winding
    const innerRimR = g.rootRadius * 0.78;
    const hubR = Math.max(8, g.rootRadius * g.hubRatio);
    if (innerRimR - hubR > 7) {
      const spokeGap = (Math.PI * 2) / g.spokes;
      const arcPad = Math.min(0.24, spokeGap * 0.18);
      for (let s = 0; s < g.spokes; s++) {
        const startA = s * spokeGap + arcPad;
        const endA = (s + 1) * spokeGap - arcPad;
        ctx.moveTo(Math.cos(startA) * innerRimR, Math.sin(startA) * innerRimR);
        ctx.arc(0, 0, innerRimR, startA, endA, false);
        ctx.lineTo(Math.cos(endA) * hubR, Math.sin(endA) * hubR);
        ctx.arc(0, 0, hubR, endA, startA, true);
        ctx.closePath();
      }
    }

    ctx.fillStyle = grad;
    ctx.fill("evenodd");

    ctx.shadowColor = "transparent";
    ctx.lineWidth = isDeep ? 1 : 1.3;
    ctx.strokeStyle = colors.stroke;
    ctx.stroke();

    // Subtle rim bevel highlight ring
    ctx.beginPath();
    ctx.arc(0, 0, g.rootRadius * 0.89, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 240, 200, 0.25)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Central axle boss & screw / ruby bearing jewel
    ctx.beginPath();
    ctx.arc(0, 0, hubR * 0.68, 0, Math.PI * 2);
    ctx.fillStyle = colors.lo;
    ctx.fill();
    ctx.strokeStyle = colors.hi;
    ctx.lineWidth = 1;
    ctx.stroke();

    if (g.hasRuby && !isDeep) {
      drawRubyBearing(ctx, 0, 0, Math.min(9.5, hubR * 0.48));
    } else {
      drawScrew(ctx, 0, 0, Math.max(4, hubR * 0.36), 0.7, isDeep ? "bronze" : "steel");
    }

    ctx.restore();
  }

  function drawDialInclinometerMarkings(ctx) {
    const r = CONFIG.WATCH.DIAL_RADIUS;
    const tickOuter = r - 12;

    ctx.save();

    // Fine 5° / 15° chapter ring degree ticks around the entire perimeter
    for (let deg = 0; deg < 360; deg += 3) {
      const a = degToRad(deg - 90);
      const isMajor = deg % 30 === 0;
      const isMid = deg % 15 === 0;
      const len = isMajor ? 18 : isMid ? 12 : 6;

      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (tickOuter - len), Math.sin(a) * (tickOuter - len));
      ctx.lineTo(Math.cos(a) * tickOuter, Math.sin(a) * tickOuter);
      ctx.strokeStyle = isMajor
        ? "rgba(243, 213, 148, 0.78)"
        : isMid
          ? "rgba(220, 178, 96, 0.46)"
          : "rgba(200, 162, 92, 0.2)";
      ctx.lineWidth = isMajor ? 2.1 : isMid ? 1.4 : 0.9;
      ctx.stroke();
    }

    // Subtle inclinometer degree labels along bottom & upper arcs
    ctx.font = '600 11px "Consolas", "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const labels = [
      { deg: -45, text: "-45°" },
      { deg: -30, text: "-30°" },
      { deg: -15, text: "-15°" },
      { deg: 0, text: "0°" },
      { deg: 15, text: "+15°" },
      { deg: 30, text: "+30°" },
      { deg: 45, text: "+45°" },
    ];
    for (let i = 0; i < labels.length; i++) {
      const item = labels[i];
      const a = degToRad(item.deg + 90); // centered at bottom 6 o'clock
      const lx = Math.cos(a) * (r - 30);
      const ly = Math.sin(a) * (r - 30);
      ctx.fillStyle = item.deg === 0 ? "rgba(87, 196, 154, 0.9)" : "rgba(232, 200, 134, 0.65)";
      ctx.fillText(item.text, lx, ly);
    }

    // Subtle Roman cardinal markers (XII, III, VI, IX) tucked neatly on dial
    ctx.font = '600 16px Georgia, "Palatino Linotype", serif';
    ctx.fillStyle = "rgba(243, 213, 148, 0.72)";
    ctx.fillText("XII", 0, -(r - 48));
    ctx.fillText("III", r - 48, 0);
    ctx.fillText("IX", -(r - 48), 0);

    // Subtle horizon reference crosshair
    ctx.strokeStyle = "rgba(87, 196, 154, 0.14)";
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-290, 2);
    ctx.lineTo(290, 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }

  function drawBridgeSupports(ctx) {
    // Grounded decorative brass truss brackets anchoring side platforms to the watch rim
    ctx.save();
    ctx.strokeStyle = "rgba(182, 132, 56, 0.34)";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";

    const supports = [
      [-262, 100, -326, 132],
      [262, 100, 326, 132],
      [-224, -100, -308, -148],
      [224, -100, 308, -148],
      [-92, 195, -138, 278],
      [92, 195, 138, 278],
      [-52, -198, -76, -328],
      [52, -198, 76, -328],
    ];

    for (let i = 0; i < supports.length; i++) {
      const [x1, y1, x2, y2] = supports[i];
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlatforms(ctx) {
    for (let i = 0; i < GAME_STATE.platforms.length; i++) {
      const pl = GAME_STATE.platforms[i];
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.rotate(pl.angle);

      const hw = pl.w * 0.5;
      const hh = pl.h * 0.5;

      // Grounded drop shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 5;

      // Metallic platform gradient
      const barGrad = ctx.createLinearGradient(0, -hh, 0, hh);
      if (pl.style === "crown") {
        barGrad.addColorStop(0, "#ffe8ae");
        barGrad.addColorStop(0.28, "#d9a64c");
        barGrad.addColorStop(0.75, "#875c1f");
        barGrad.addColorStop(1, "#452d0d");
      } else if (pl.style === "pivot") {
        barGrad.addColorStop(0, "#f2dca2");
        barGrad.addColorStop(0.32, "#c89644");
        barGrad.addColorStop(0.78, "#6f4c1b");
        barGrad.addColorStop(1, "#38240c");
      } else {
        barGrad.addColorStop(0, "#f0d290");
        barGrad.addColorStop(0.25, "#bf8d3d");
        barGrad.addColorStop(0.78, "#6a481a");
        barGrad.addColorStop(1, "#34220a");
      }

      roundRectPath(ctx, -hw, -hh, pl.w, pl.h, 5);
      ctx.fillStyle = barGrad;
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "#2b1b08";
      ctx.stroke();

      // Top walking rail specular highlight
      ctx.strokeStyle =
        pl.highlight > 0.05
          ? `rgba(255, 245, 210, ${0.55 + pl.highlight * 0.45})`
          : "rgba(255, 244, 206, 0.62)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw + 5, -hh + 2);
      ctx.lineTo(hw - 5, -hh + 2);
      ctx.stroke();

      // Recessed inner engraving groove
      ctx.strokeStyle = "rgba(42, 26, 8, 0.42)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-hw + 14, 1);
      ctx.lineTo(hw - 14, 1);
      ctx.stroke();

      // Side brass end-cap screws
      drawScrew(ctx, -hw + 9, 0, 3.2, 0.3, "steel");
      drawScrew(ctx, hw - 9, 0, 3.2, 1.9, "steel");

      // Extra details per bridge style
      if (pl.style === "main") {
        // Ornate center ruby cap & twin anchor rivets
        drawRubyBearing(ctx, 0, 0, 6.2);
        drawScrew(ctx, -hw * 0.5, 0, 3.2, 0.9, "brass");
        drawScrew(ctx, hw * 0.5, 0, 3.2, 2.2, "brass");
      } else if (pl.style === "pivot") {
        // Engraved brass rail track for the two sliding plumb bob carriages
        const railHalf = CONFIG.PLUMB_BOBS.RAIL_HALF_W;
        ctx.fillStyle = "#22170a";
        roundRectPath(ctx, -railHalf - 2, hh - 4.5, (railHalf + 2) * 2, 5, 2.5);
        ctx.fill();
        ctx.strokeStyle = "rgba(243, 213, 148, 0.32)";
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Subtle emerald equilibrium halo on the fulcrum when balanced
        if (GAME_STATE.balance.status === "BALANCED") {
          const haloPulse = 0.55 + Math.sin(GAME_STATE.elapsedTime * 5) * 0.25;
          const halo = ctx.createRadialGradient(0, 0, 6, 0, 0, 30);
          halo.addColorStop(0, `rgba(87, 196, 154, ${0.42 * haloPulse})`);
          halo.addColorStop(1, "rgba(87, 196, 154, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, 30, 0, Math.PI * 2);
          ctx.fill();
        }

        // Central inclinometer fulcrum ring + ruby bearing
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fillStyle = "#5c3d13";
        ctx.fill();
        ctx.strokeStyle = GAME_STATE.balance.status === "BALANCED" ? "#57c49a" : "#f2d593";
        ctx.lineWidth = 2;
        ctx.stroke();
        drawRubyBearing(ctx, 0, 0, 6);

        // Spirit-level mini tick marks on the beam
        ctx.strokeStyle = "rgba(255, 242, 204, 0.5)";
        ctx.lineWidth = 1;
        for (let tx = -75; tx <= 75; tx += 25) {
          if (tx === 0) continue;
          ctx.beginPath();
          ctx.moveTo(tx, -hh + 3);
          ctx.lineTo(tx, -hh + 7);
          ctx.stroke();
        }
      } else if (pl.style === "crown") {
        // Tiny gilded target chevron above the Crown Sanctuary perch
        const pulse = 0.65 + Math.sin(GAME_STATE.elapsedTime * 3.4) * 0.3;
        ctx.save();
        ctx.strokeStyle = `rgba(246, 218, 146, ${pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10, -hh - 14);
        ctx.lineTo(0, -hh - 6);
        ctx.lineTo(10, -hh - 14);
        ctx.stroke();
        ctx.restore();
        drawRubyBearing(ctx, 0, 0, 5.2);
      }

      ctx.restore();
    }
  }

  function drawJewels(ctx) {
    for (let i = 0; i < GAME_STATE.jewels.length; i++) {
      const j = GAME_STATE.jewels[i];
      if (j.collected) continue;

      const bobY = j.y + Math.sin(GAME_STATE.elapsedTime * 2.8 + j.bobOffset) * 5;
      const pulse = 1 + Math.sin(GAME_STATE.elapsedTime * 4.2 + j.pulseOffset) * 0.08;

      ctx.save();
      ctx.translate(j.x, bobY);
      ctx.scale(pulse, pulse);

      // Soft ruby halo glow
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
      glow.addColorStop(0, "rgba(255, 110, 148, 0.45)");
      glow.addColorStop(1, "rgba(217, 56, 96, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();

      // Cut diamond ruby bezel
      ctx.fillStyle = "#e6c373";
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();

      const gemGrad = ctx.createLinearGradient(-6, -8, 6, 8);
      gemGrad.addColorStop(0, "#ff9db7");
      gemGrad.addColorStop(0.45, "#d92757");
      gemGrad.addColorStop(1, "#6b0f29");
      ctx.fillStyle = gemGrad;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7.4, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-7.4, 0);
      ctx.closePath();
      ctx.fill();

      // Top facet glint
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(3.2, -1);
      ctx.lineTo(-1, -1.5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  function drawPlayer(ctx) {
    const p = GAME_STATE.player;
    const grav = GAME_STATE.gravity;
    const tanVel = p.vx * grav.rx + p.vy * grav.ry;
    const isMoving = Math.abs(tanVel) > 12 && p.grounded;
    const bob = p.grounded ? Math.sin(p.idlePhase) * 1.4 : 0;
    const legSwing = isMoving ? Math.sin(p.walkPhase) * 5.2 : 0;
    const armSwing = isMoving ? -Math.sin(p.walkPhase) * 0.45 : Math.sin(p.idlePhase * 0.7) * 0.08;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotationRad);

    // Contact shadow on platform surface
    if (p.grounded) {
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Apply facing direction and squash/stretch
    ctx.scale(p.facing * p.squashX, p.squashY);

    // Rotating brass winding key protruding from the automaton's back
    ctx.save();
    ctx.translate(-11, -19 + bob);
    const keySpinScaleY = 0.35 + Math.abs(Math.cos(p.keyAngle)) * 0.65;
    ctx.strokeStyle = "#f2d38c";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-9, 0);
    ctx.stroke();
    ctx.save();
    ctx.translate(-11, 0);
    ctx.scale(1, keySpinScaleY);
    ctx.strokeStyle = "#f4d998";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -4.5, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 4.5, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Articulated clockwork legs
    ctx.lineCap = "round";
    ctx.strokeStyle = "#7b5a27";
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-4, -10 + bob * 0.5);
    ctx.lineTo(-4 - legSwing, -2);
    ctx.stroke();

    ctx.strokeStyle = "#e3be72";
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(4, -10 + bob * 0.5);
    ctx.lineTo(4 + legSwing, -2);
    ctx.stroke();

    // Brass boots
    ctx.fillStyle = "#4b3212";
    ctx.beginPath();
    ctx.ellipse(-3.5 - legSwing, -1.5, 4.8, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(4.5 + legSwing, -1.5, 4.8, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Torso chassis (blued steel waistcoat with brass rim)
    const torsoGrad = ctx.createLinearGradient(-10, -24, 10, -9);
    torsoGrad.addColorStop(0, "#4c6a92");
    torsoGrad.addColorStop(0.55, "#283951");
    torsoGrad.addColorStop(1, "#16202f");
    ctx.fillStyle = torsoGrad;
    roundRectPath(ctx, -9.5, -24 + bob, 19, 15, 5);
    ctx.fill();
    ctx.strokeStyle = "#e6c174";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Tiny glowing ruby chest core
    drawRubyBearing(ctx, 1.5, -16.5 + bob, 3.2);

    // Front brass arm
    ctx.save();
    ctx.translate(2, -19 + bob);
    ctx.rotate(armSwing);
    ctx.strokeStyle = "#edd08b";
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(6, 7);
    ctx.stroke();
    ctx.fillStyle = "#f6dfa6";
    ctx.beginPath();
    ctx.arc(6.5, 7.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Spherical brass diving-bell / horologist helm
    const headY = -31 + bob;
    const helmGrad = ctx.createRadialGradient(-3, headY - 3, 2, 0, headY, 12);
    helmGrad.addColorStop(0, "#faebc2");
    helmGrad.addColorStop(0.42, "#d8a850");
    helmGrad.addColorStop(0.85, "#7e5520");
    helmGrad.addColorStop(1, "#3d260b");
    ctx.fillStyle = helmGrad;
    ctx.beginPath();
    ctx.arc(0, headY, 10.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2d1d09";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Glowing amber monocle visor lens
    const visorGrad = ctx.createRadialGradient(4.2, headY - 1.2, 0.8, 4.8, headY, 4.6);
    visorGrad.addColorStop(0, "#fff5d1");
    visorGrad.addColorStop(0.5, "#f5ae3d");
    visorGrad.addColorStop(1, "#8a480b");
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.arc(4.8, headY - 0.5, 4.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#4d3210";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Subtle crest finial on top of helm
    ctx.fillStyle = "#f2d593";
    ctx.beginPath();
    ctx.arc(-0.5, headY - 10.5, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawMotes(ctx) {
    ctx.save();
    for (let i = 0; i < GAME_STATE.motes.length; i++) {
      const m = GAME_STATE.motes[i];
      const twinkle = 0.65 + Math.sin(GAME_STATE.elapsedTime * 2.1 + m.phase) * 0.35;
      ctx.fillStyle = `rgba(247, 224, 168, ${m.alpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSparks(ctx) {
    ctx.save();
    for (let i = 0; i < GAME_STATE.sparks.length; i++) {
      const s = GAME_STATE.sparks[i];
      const alpha = Math.max(0, 1 - s.life / s.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCrystalGlassOverlay(ctx) {
    const R = CONFIG.WATCH.DIAL_RADIUS;

    // Subtle domed inner vignette shadow
    const vignette = ctx.createRadialGradient(0, 0, R * 0.68, 0, 0, R);
    vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
    vignette.addColorStop(0.82, "rgba(0, 0, 0, 0.24)");
    vignette.addColorStop(1, "rgba(0, 0, 0, 0.62)");
    ctx.fillStyle = vignette;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();

    // Soft curved specular glass sheen across upper-left quadrant
    ctx.save();
    const sheen = ctx.createLinearGradient(-R * 0.72, -R * 0.78, R * 0.1, R * 0.18);
    sheen.addColorStop(0, "rgba(255, 248, 228, 0.11)");
    sheen.addColorStop(0.45, "rgba(255, 248, 228, 0.03)");
    sheen.addColorStop(1, "rgba(255, 248, 228, 0)");
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.ellipse(-98, -142, 230, 130, -0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBezelOverlayAndNeedle(ctx) {
    const r = CONFIG.WATCH.DIAL_RADIUS;
    const tiltRad = degToRad(GAME_STATE.watch.tiltAngleDeg);

    // Crisp gold hairline ring around glass opening
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(243, 213, 148, 0.45)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Diegetic bottom inclinometer arc bracket attached to the bezel
    const arcR = r + 6;
    ctx.beginPath();
    ctx.arc(0, 0, arcR, degToRad(90 - 46), degToRad(90 + 46));
    ctx.strokeStyle = "rgba(243, 213, 148, 0.65)";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Zero level notch at exact bottom (90°)
    ctx.strokeStyle = "#57c49a";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, r - 6);
    ctx.lineTo(0, r + 14);
    ctx.stroke();

    // Live inclinometer pointer needle rotating along the bezel arc
    ctx.save();
    ctx.rotate(tiltRad);
    const absTilt = Math.abs(GAME_STATE.watch.tiltAngleDeg);
    const pointerColor =
      absTilt < 2.5 ? "#57c49a" : absTilt < 24 ? "#f2a93b" : "#ff638a";

    ctx.fillStyle = pointerColor;
    ctx.shadowColor = pointerColor;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, r - 18);
    ctx.lineTo(-8, r + 5);
    ctx.lineTo(8, r + 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawLowerChassisDeck(ctx) {
    const floorY = CONFIG.WATCH.FLOOR_Y;
    const R = CONFIG.WATCH.DIAL_RADIUS;
    const halfSpan = Math.sqrt(Math.max(0, R * R - floorY * floorY));

    ctx.save();

    // Recessed dark base plate filling the bottom chord below the deck
    const deckGrad = ctx.createLinearGradient(0, floorY, 0, R);
    deckGrad.addColorStop(0, "#2c2419");
    deckGrad.addColorStop(0.18, "#1b1713");
    deckGrad.addColorStop(1, "#0b0a09");
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.moveTo(-halfSpan - 8, floorY);
    ctx.lineTo(halfSpan + 8, floorY);
    ctx.lineTo(halfSpan + 8, R + 8);
    ctx.lineTo(-halfSpan - 8, R + 8);
    ctx.closePath();
    ctx.fill();

    // Machined brass top lip along FLOOR_Y
    const lipGrad = ctx.createLinearGradient(-halfSpan, floorY, halfSpan, floorY + 10);
    lipGrad.addColorStop(0, "#6f4e1f");
    lipGrad.addColorStop(0.28, "#f0cf88");
    lipGrad.addColorStop(0.5, "#c59241");
    lipGrad.addColorStop(0.75, "#f3d799");
    lipGrad.addColorStop(1, "#5c3f17");
    ctx.fillStyle = lipGrad;
    ctx.fillRect(-halfSpan - 6, floorY, (halfSpan + 6) * 2, 10);

    // Crisp walking highlight edge & shadow seam
    ctx.strokeStyle = "rgba(255, 244, 206, 0.65)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-halfSpan, floorY + 1);
    ctx.lineTo(halfSpan, floorY + 1);
    ctx.stroke();

    ctx.strokeStyle = "#2b1b08";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-halfSpan - 6, floorY + 10);
    ctx.lineTo(halfSpan + 6, floorY + 10);
    ctx.stroke();

    // Rivets along lower deck bar
    for (let rx = -168; rx <= 168; rx += 56) {
      drawScrew(ctx, rx, floorY + 5, 2.5, rx * 0.05, "steel");
    }

    // Engraved maker plate nestled cleanly inside the lower deck fascia
    ctx.fillStyle = "rgba(232, 198, 128, 0.56)";
    ctx.font = '600 10px Georgia, "Palatino Linotype", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CALIBRE  G0741   ·   21 JEWELS", 0, floorY + 23);

    ctx.restore();
  }

  function drawSwitchbackPathways(ctx) {
    const segs = GAME_STATE.switchbacks;
    if (!segs) return;
    const t = GAME_STATE.elapsedTime;

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);

      const hw = s.w * 0.5;
      const hh = s.h * 0.5;

      // Grounded drop shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;

      // Distinct metallic brass/steel finish per orientation
      const grad = ctx.createLinearGradient(0, -hh, 0, hh);
      if (s.kind === "vertical") {
        grad.addColorStop(0, "#4f6d92");
        grad.addColorStop(0.5, "#283952");
        grad.addColorStop(1, "#16202f");
      } else if (s.kind === "inclined") {
        grad.addColorStop(0, "#f2cf88");
        grad.addColorStop(0.45, "#b98434");
        grad.addColorStop(1, "#5c3c13");
      } else {
        grad.addColorStop(0, "#e7c377");
        grad.addColorStop(0.5, "#a87830");
        grad.addColorStop(1, "#4e3310");
      }

      roundRectPath(ctx, -hw, -hh, s.w, s.h, 3.5);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = s.highlight > 0.1 ? "#ffe9a8" : "#241708";
      ctx.stroke();

      // Clear visual indicators: animated emerald guide chevrons on horizontal & inclined paths
      if (s.kind !== "vertical") {
        const pulse = 0.55 + Math.sin(t * 4.5 + i) * 0.35;
        ctx.strokeStyle = `rgba(87, 196, 154, ${pulse})`;
        ctx.lineWidth = 1.6;
        const shift = ((t * 26) % 24) * s.dir;
        for (let cx = -hw + 18; cx <= hw - 18; cx += 24) {
          const px = cx + (shift * 0.35);
          if (Math.abs(px) > hw - 10) continue;
          ctx.beginPath();
          ctx.moveTo(px - 4 * s.dir, -3);
          ctx.lineTo(px + 2 * s.dir, 0);
          ctx.lineTo(px - 4 * s.dir, 3);
          ctx.stroke();
        }
        // Amber caution end-stops marking steep switchback hairpins
        ctx.fillStyle = "#f2a93b";
        ctx.fillRect(-hw + 2, -hh + 1.5, 4, s.h - 3);
        ctx.fillRect(hw - 6, -hh + 1.5, 4, s.h - 3);
      } else {
        // Ruby & brass guide dots down vertical chute walls
        const pulse = 0.55 + Math.sin(t * 4 + i) * 0.35;
        ctx.fillStyle = `rgba(242, 169, 59, ${pulse})`;
        for (let cy = -hh + 16; cy <= hh - 16; cy += 20) {
          ctx.beginPath();
          ctx.arc(0, cy, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#d93860";
        ctx.fillRect(-hw + 2, -hh + 2, s.w - 4, 4);
        ctx.fillRect(-hw + 2, hh - 6, s.w - 4, 4);
      }

      ctx.restore();
    }
  }

  function drawEscapementMechanism(ctx) {
    const beam = GAME_STATE.platforms.find((pl) => pl.id === "inclinometer_beam");
    const cx = beam ? beam.x : 0;
    const cy = beam ? beam.y : 2;
    const eCfg = CONFIG.ESCAPEMENT;
    const esc = GAME_STATE.escapement;
    const R = eCfg.ARC_RADIUS;
    const reqDeg = GAME_STATE.watch.targetAngleDeg;
    const tolDeg = GAME_STATE.watch.targetToleranceDeg || 3.5;

    ctx.save();
    ctx.translate(cx, cy);

    // 1. Engraved brass upper semi-arc plate (-40° .. +40°)
    const arcStart = degToRad(-90 - 40);
    const arcEnd = degToRad(-90 + 40);
    ctx.strokeStyle = "rgba(18, 22, 30, 0.78)";
    ctx.lineWidth = 22;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, R, arcStart, arcEnd);
    ctx.stroke();

    ctx.strokeStyle = "rgba(232, 194, 114, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, R + 10, arcStart, arcEnd);
    ctx.stroke();
    ctx.strokeStyle = "rgba(232, 194, 114, 0.32)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, R - 10, arcStart, arcEnd);
    ctx.stroke();

    // 2. Highlighted required target angle zone along the arc
    const tStart = degToRad(-90 + clamp(reqDeg - tolDeg, -39, 39));
    const tEnd = degToRad(-90 + clamp(reqDeg + tolDeg, -39, 39));
    ctx.strokeStyle = esc.angleAligned ? "rgba(87, 196, 154, 0.75)" : "rgba(242, 169, 59, 0.58)";
    ctx.lineWidth = 13;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.arc(0, 0, R, tStart, tEnd);
    ctx.stroke();

    // 3. Degree ticks (-35° .. +35°)
    ctx.font = '600 8px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let d = -35; d <= 35; d += 5) {
      const a = degToRad(-90 + d);
      const isMajor = d % 15 === 0 || d === 0;
      const rIn = R - (isMajor ? 9 : 5);
      const rOut = R + (isMajor ? 9 : 5);
      ctx.strokeStyle = d === 0 ? "rgba(255, 245, 214, 0.9)" : isMajor ? "rgba(243, 213, 148, 0.75)" : "rgba(208, 164, 88, 0.35)";
      ctx.lineWidth = isMajor ? 1.5 : 0.9;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      ctx.stroke();

      if (d === -30 || d === -15 || d === 0 || d === 15 || d === 30) {
        const lx = Math.cos(a) * (R + 20);
        const ly = Math.sin(a) * (R + 20);
        ctx.fillStyle = "rgba(232, 204, 142, 0.72)";
        ctx.fillText(`${d > 0 ? "+" : ""}${d}°`, lx, ly);
      }
    }

    // 4. Rocking brass anchor pallet fork linking both pallet stones
    ctx.save();
    ctx.translate(0, -14);
    ctx.rotate(esc.forkAngle);
    ctx.strokeStyle = "#c89644";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-48, -22);
    ctx.quadraticCurveTo(0, -4, 48, -22);
    ctx.stroke();
    ctx.strokeStyle = "#f4d898";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-44, -21);
    ctx.quadraticCurveTo(0, -5, 44, -21);
    ctx.stroke();
    ctx.restore();

    // 5. Rotating mechanical indicator needle pointing to live tilt angle
    const indicatorAngle = degToRad(clamp(GAME_STATE.watch.tiltAngleDeg, -40, 40));
    ctx.save();
    ctx.rotate(indicatorAngle);
    const needleColor = esc.angleAligned ? "#57c49a" : "#f3d594";

    ctx.shadowColor = esc.angleAligned ? "rgba(87, 196, 154, 0.75)" : "rgba(0, 0, 0, 0.65)";
    ctx.shadowBlur = esc.angleAligned ? 12 : 6;
    ctx.fillStyle = needleColor;
    ctx.beginPath();
    ctx.moveTo(0, -(R + 5));
    ctx.lineTo(4.2, -24);
    ctx.lineTo(0, 14);
    ctx.lineTo(-4.2, -24);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#2b1b08";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // 6. Two interactive Ruby Pallet Positions (Pallet A left, Pallet B right)
    const sides = ["left", "right"];
    for (let i = 0; i < sides.length; i++) {
      const side = sides[i];
      const pos = eCfg.PALLET_POSITIONS[side];
      const isActive = esc.activePallet === side;
      const isRequired = esc.requiredPallet === side;
      const isHovered = esc.hoveredPallet === side;

      ctx.save();
      ctx.translate(pos.x - cx, pos.y - cy);

      if (isHovered || (isActive && isRequired)) {
        ctx.strokeStyle = isActive && isRequired ? "rgba(87, 196, 154, 0.85)" : "rgba(243, 213, 148, 0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isRequired) {
        const pulse = 0.5 + Math.sin(GAME_STATE.elapsedTime * 5) * 0.35;
        ctx.strokeStyle = `rgba(242, 169, 59, ${pulse})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Machined brass pallet housing bezel
      ctx.fillStyle = isActive ? "#4c3515" : "#221d17";
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isActive ? (isRequired ? "#57c49a" : "#f3d594") : "rgba(208, 164, 88, 0.45)";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Angled ruby pallet stone
      ctx.save();
      ctx.rotate(side === "left" ? -0.45 : 0.45);
      ctx.fillStyle = isActive
        ? isRequired
          ? "#57c49a"
          : "#e63b69"
        : "#682638";
      ctx.fillRect(-4.5, -6, 9, 12);
      ctx.strokeStyle = isActive ? "#fff2f6" : "rgba(255, 190, 208, 0.3)";
      ctx.lineWidth = 0.9;
      ctx.strokeRect(-4.5, -6, 9, 12);
      ctx.restore();

      // Compact A / B engraved pallet label
      ctx.fillStyle = isActive ? "#fff8e8" : "rgba(232, 206, 152, 0.72)";
      ctx.font = '700 8px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pos.label, 0, -19);

      ctx.restore();
    }

    ctx.restore();
  }

  function drawGuidedLoad(ctx) {
    const beam = GAME_STATE.platforms.find((pl) => pl.id === "inclinometer_beam");
    const load = GAME_STATE.load;
    if (!beam || !load) return;

    const hh = beam.h * 0.5;

    // 1. Draw launch cup & emerald target dock cradle mounted on beam top edge
    ctx.save();
    ctx.translate(beam.x, beam.y);
    ctx.rotate(beam.angle);

    // Start release cup
    ctx.save();
    ctx.translate(load.startLocalX, -hh);
    ctx.strokeStyle = load.state === "LOCKED" ? "#f2a93b" : "rgba(242, 169, 59, 0.4)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -load.radius, load.radius + 3.5, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    // Small brass latch bar while locked
    if (load.state === "LOCKED") {
      const gateDir = load.dockLocalX > load.startLocalX ? 1 : -1;
      ctx.fillStyle = "#f2a93b";
      ctx.fillRect(gateDir * (load.radius + 1), -17, gateDir * 3.5, 16);
    }
    ctx.restore();

    // Destination target dock cradle
    const dockPulse = 0.65 + Math.sin(GAME_STATE.elapsedTime * 4.5) * 0.3;
    ctx.save();
    ctx.translate(load.dockLocalX, -hh);
    ctx.fillStyle = `rgba(87, 196, 154, ${load.state === "DOCKED" ? 0.55 : 0.22 * dockPulse})`;
    ctx.beginPath();
    ctx.arc(0, -load.radius, load.radius + 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(87, 196, 154, ${load.state === "DOCKED" ? 1 : 0.72 * dockPulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -load.radius, load.radius + 3.5, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();

    // Tiny emerald downward dock chevron
    ctx.strokeStyle = `rgba(166, 250, 216, ${dockPulse})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-6, -28);
    ctx.lineTo(0, -22);
    ctx.lineTo(6, -28);
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // 2. Soft amber rolling motion trail
    if (load.state === "ROLLING" && load.trail.length > 0) {
      ctx.save();
      for (let i = 0; i < load.trail.length; i++) {
        const pt = load.trail[i];
        ctx.fillStyle = `rgba(246, 204, 118, ${pt.alpha * 0.38})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, load.radius * (0.38 + (i / load.trail.length) * 0.48), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Gleaming golden chronometer sphere load (uses procedural sprite when available)
    ctx.save();
    ctx.translate(load.worldX, load.worldY);

    if (SPRITES.load && load.state !== "DOCKED" && load.state !== "FALLING") {
      ctx.rotate(load.spinAngle);
      const drawSize = load.radius * 2.7;
      ctx.drawImage(SPRITES.load, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
      ctx.restore();
      return;
    }

    ctx.shadowColor = load.state === "DOCKED" ? "rgba(87, 196, 154, 0.75)" : "rgba(0, 0, 0, 0.6)";
    ctx.shadowBlur = load.state === "DOCKED" ? 14 : 8;
    ctx.shadowOffsetY = 3;

    const ballGrad = ctx.createRadialGradient(-3, -3, 1.5, 0, 0, load.radius);
    if (load.state === "DOCKED") {
      ballGrad.addColorStop(0, "#e8fff5");
      ballGrad.addColorStop(0.5, "#57c49a");
      ballGrad.addColorStop(1, "#1e6148");
    } else if (load.state === "FALLING") {
      ballGrad.addColorStop(0, "#ffc2d1");
      ballGrad.addColorStop(0.5, "#e63b69");
      ballGrad.addColorStop(1, "#661229");
    } else {
      ballGrad.addColorStop(0, "#fff6d6");
      ballGrad.addColorStop(0.45, "#f0b94b");
      ballGrad.addColorStop(0.85, "#9c681c");
      ballGrad.addColorStop(1, "#472c08");
    }

    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(0, 0, load.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#2c1b07";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Rotating engraved meridian line so rolling reads crisply
    ctx.rotate(load.spinAngle);
    ctx.strokeStyle = "rgba(255, 248, 224, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-load.radius + 2, 0);
    ctx.lineTo(load.radius - 2, 0);
    ctx.stroke();
    ctx.fillStyle = "#2b1b08";
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPlumbBobs(ctx) {
    const beam = GAME_STATE.platforms.find((pl) => pl.id === "inclinometer_beam");
    if (!beam) return;

    const cfg = CONFIG.PLUMB_BOBS;
    const isBalanced = GAME_STATE.balance.status === "BALANCED";

    // Highlight active rail slide span whenever a bob is hovered or dragged
    const activeBob = GAME_STATE.plumbBobs.find((b) => b.dragging || b.hovered);
    if (activeBob) {
      ctx.save();
      ctx.translate(beam.x, beam.y);
      ctx.rotate(beam.angle);
      const x1 = activeBob.minOffset * cfg.RAIL_HALF_W;
      const x2 = activeBob.maxOffset * cfg.RAIL_HALF_W;
      ctx.strokeStyle = activeBob.id === "left" ? "rgba(109, 158, 216, 0.72)" : "rgba(243, 213, 148, 0.78)";
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, cfg.RAIL_LOCAL_Y);
      ctx.lineTo(x2, cfg.RAIL_LOCAL_Y);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < GAME_STATE.plumbBobs.length; i++) {
      const bob = GAME_STATE.plumbBobs[i];
      const isLeft = bob.id === "left";
      const accent = isLeft ? "#6d9ed8" : "#f3d594";

      // 1. Sliding rail carriage pin mounted under the inclinometer beam
      ctx.save();
      ctx.translate(bob.anchorX, bob.anchorY);
      ctx.rotate(beam.angle);
      ctx.fillStyle = "#3a2810";
      roundRectPath(ctx, -6.5, -5.5, 13, 10, 3);
      ctx.fill();
      ctx.strokeStyle = bob.dragging || bob.hovered ? accent : "#e6c373";
      ctx.lineWidth = bob.dragging ? 2 : 1.3;
      ctx.stroke();
      // Tiny pin center jewel
      ctx.fillStyle = isBalanced ? "#57c49a" : accent;
      ctx.beginPath();
      ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2. Fine articulated brass suspension rod / beaded chain (aligned with active gravity)
      const anchorOffsetX = -Math.sin(GAME_STATE.gravity.angleRad) * 4;
      const anchorOffsetY = Math.cos(GAME_STATE.gravity.angleRad) * 4;
      ctx.save();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(bob.anchorX + anchorOffsetX + 1.5, bob.anchorY + anchorOffsetY + 1.5);
      ctx.lineTo(bob.bobX + 1.5, bob.bobY);
      ctx.stroke();

      ctx.strokeStyle = bob.dragging ? "#fff0c4" : "#d9ae5e";
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(bob.anchorX + anchorOffsetX, bob.anchorY + anchorOffsetY);
      ctx.lineTo(bob.bobX, bob.bobY);
      ctx.stroke();

      // Small decorative brass chain beads along the cord
      ctx.fillStyle = "#f2d694";
      for (let t = 0.25; t <= 0.72; t += 0.23) {
        const bx = bob.anchorX + anchorOffsetX + (bob.bobX - bob.anchorX - anchorOffsetX) * t;
        const by = bob.anchorY + anchorOffsetY + (bob.bobY - bob.anchorY - anchorOffsetY) * t;
        ctx.beginPath();
        ctx.arc(bx, by, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Detailed teardrop horological plumb bob weight
      ctx.save();
      ctx.translate(bob.bobX, bob.bobY);
      ctx.rotate(GAME_STATE.gravity.angleRad + bob.swingAngle * 0.85);

      // Interactive hover / drag ring or balanced emerald glow
      if (bob.dragging || bob.hovered) {
        ctx.strokeStyle = bob.dragging ? "#fff3cc" : accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 2, bob.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isBalanced) {
        ctx.strokeStyle = "rgba(87, 196, 154, 0.42)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 2, bob.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Grounded drop shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 5;

      // Teardrop / lathe-turned brass plumb profile
      const grad = ctx.createLinearGradient(-bob.radius, 0, bob.radius, 0);
      if (isLeft) {
        grad.addColorStop(0, "#1d2d42");
        grad.addColorStop(0.32, "#7aaae3");
        grad.addColorStop(0.62, "#35537a");
        grad.addColorStop(1, "#142030");
      } else {
        grad.addColorStop(0, "#5c3c13");
        grad.addColorStop(0.32, "#fae0a4");
        grad.addColorStop(0.62, "#be8c3d");
        grad.addColorStop(1, "#442c0d");
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.quadraticCurveTo(13, -7, 12.5, 4);
      ctx.quadraticCurveTo(11.5, 11, 0, 23); // pointed brass plumb tip
      ctx.quadraticCurveTo(-11.5, 11, -12.5, 4);
      ctx.quadraticCurveTo(-13, -7, 0, -13);
      ctx.closePath();
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "#221608";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Machined equatorial collar ring
      ctx.fillStyle = isLeft ? "#e6c174" : "#3a260d";
      ctx.fillRect(-12, 0.5, 24, 4.2);
      ctx.strokeStyle = isLeft ? "#5c3d12" : "#f3d594";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-12, 0.5, 24, 4.2);

      // Top hanging eyelet cap
      ctx.fillStyle = "#f2d593";
      ctx.beginPath();
      ctx.arc(0, -12.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#2b1b08";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Crisp engraved L / R identifier on bob body
      ctx.fillStyle = isLeft ? "#eaf2ff" : "#1c1206";
      ctx.font = '700 8px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(bob.label, 0, -5);

      // Fine vertical centerline glint on tip
      ctx.strokeStyle = "rgba(255, 248, 224, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-2.5, 7);
      ctx.lineTo(0, 20);
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawTutorialBanner(ctx) {
    const esc = GAME_STATE.escapement;
    const load = GAME_STATE.load;
    let label = "TUTORIAL · LEVEL 1";
    let text = "MOVE: A/D · JUMP: Space · Then balance the beam";
    let accent = "#f3d594";

    if (load.state === "DOCKED") {
      label = "TUTORIAL COMPLETE";
      text = "Great work! Advancing to Stage 2 (Springs Active)...";
      accent = "#57c49a";
    } else if (load.state === "ROLLING") {
      label = "GUIDING LOAD";
      text = "Keep the beam tilted gently toward the emerald dock!";
      accent = "#57c49a";
    } else if (esc.angleAligned && esc.palletAligned) {
      label = "HOLD BALANCED";
      text = "Balance meter charging — Load will release automatically";
      accent = "#57c49a";
    } else if (!esc.palletAligned) {
      label = "STEP 1 · PALLET";
      text = "Press F (or click B) to engage Pallet B";
      accent = "#f2a93b";
    } else {
      label = "STEP 2 · BALANCE";
      text = "Adjust Plumb Bobs (Z/X · C/V or Drag) to +8°";
      accent = "#f2a93b";
    }

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.86)";
    roundRectPath(ctx, -178, -22, 356, 44, 8);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 0, -9);

    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(text, 0, 8);
    ctx.restore();
  }

  function drawLevel2Banner(ctx) {
    const load = GAME_STATE.load;
    const esc = GAME_STATE.escapement;
    const grav = GAME_STATE.gravity;
    const totalSpan = Math.max(1, Math.abs(load.dockLocalX - load.startLocalX));
    const travel = load.state === "DOCKED"
      ? 1
      : load.state === "ROLLING"
        ? clamp(Math.abs(load.localX - load.startLocalX) / totalSpan, 0, 1)
        : 0;
    const progressPct = Math.round(clamp((esc.meter * 0.4 + travel * 0.6) * 100, 0, 100));
    const reqStr = formatSignedAngle(GAME_STATE.watch.targetAngleDeg);

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.86)";
    roundRectPath(ctx, -182, -23, 364, 46, 8);
    ctx.fill();
    ctx.strokeStyle = progressPct >= 100 ? "#57c49a" : "#f3d594";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = "#f3d594";
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `LEVEL 2 · REQ ${reqStr} · PROGRESS ${progressPct}% · SHIFT IN ${grav.actionsRemaining}`,
      0,
      -8
    );

    // Compact progress bar inside banner
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    roundRectPath(ctx, -148, 4, 296, 8, 4);
    ctx.fill();
    if (progressPct > 0) {
      ctx.fillStyle = progressPct >= 100 ? "#57c49a" : "#f2a93b";
      roundRectPath(ctx, -148, 4, Math.max(8, (296 * progressPct) / 100), 8, 4);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawStaircasePlatforms(ctx) {
    const stairs = CONFIG.STAIRCASE_PLATFORMS;
    ctx.save();
    for (let i = 0; i < stairs.length; i++) {
      const st = stairs[i];
      const hw = st.w * 0.5;
      const hh = st.h * 0.5;

      // Brass riser connector to next step on same side
      if (i === 0 || i === 1 || i === 3 || i === 4) {
        const next = stairs[i + 1];
        ctx.strokeStyle = "rgba(182, 132, 56, 0.45)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(next.x, next.y);
        ctx.stroke();
      }

      // Narrow stepped brass tread
      const g = ctx.createLinearGradient(st.x, st.y - hh, st.x, st.y + hh);
      g.addColorStop(0, "#f5da9a");
      g.addColorStop(0.5, "#b98434");
      g.addColorStop(1, "#523611");
      ctx.fillStyle = g;
      roundRectPath(ctx, st.x - hw, st.y - hh, st.w, st.h, 3);
      ctx.fill();
      ctx.strokeStyle = "#2b1b08";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Top highlight rail
      ctx.strokeStyle = "rgba(87, 196, 154, 0.65)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(st.x - hw + 4, st.y - hh + 1.5);
      ctx.lineTo(st.x + hw - 4, st.y - hh + 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLevel3Banner(ctx) {
    const grav = GAME_STATE.gravity;
    const isWarn = grav.actionsRemaining <= 2;
    const pulse = 0.55 + Math.sin(GAME_STATE.elapsedTime * 7) * 0.45;
    const accent = isWarn ? `rgba(255, 114, 150, ${0.7 + pulse * 0.3})` : "#f3d594";

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.88)";
    roundRectPath(ctx, -190, -23, 380, 46, 8);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = isWarn ? 2.0 : 1.4;
    ctx.stroke();

    ctx.fillStyle = isWarn ? "#ff7296" : "#f3d594";
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      isWarn
        ? `⚠ GRAVITY WARNING · ${grav.actionsRemaining} ACTION${grav.actionsRemaining === 1 ? "" : "S"} TO 90° SHIFT`
        : `LEVEL 3 · STAIRCASE · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)}`,
      0,
      -8
    );

    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      `ACTIONS: ${grav.actionsTaken}   ·   NEXT SHIFT: ${grav.actionsRemaining} LEFT`,
      0,
      9
    );
    ctx.restore();
  }

  function drawLevel4Banner(ctx) {
    const grav = GAME_STATE.gravity;
    const dirInfo = CONFIG.GRAVITY_SHIFT.DIRECTIONS[grav.dirIndex];
    const isWarn = grav.actionsRemaining <= 2;

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.9)";
    roundRectPath(ctx, -196, -23, 392, 46, 8);
    ctx.fill();
    ctx.strokeStyle = isWarn ? "#ff7296" : "#f3d594";
    ctx.lineWidth = isWarn ? 2.0 : 1.5;
    ctx.stroke();

    ctx.fillStyle = isWarn ? "#ff7296" : "#f3d594";
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `LEVEL 4 · ROTATING CHAMBER · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)}`,
      0,
      -8
    );

    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      `GRAVITY ${dirInfo.arrow} ${dirInfo.deg}° ${dirInfo.label}   ·   SHIFT IN ${grav.actionsRemaining}`,
      0,
      9
    );
    ctx.restore();
  }

  function drawLevel5Corridor(ctx) {
    const pulse = 0.55 + Math.sin(GAME_STATE.elapsedTime * 4) * 0.35;
    ctx.save();
    // Narrow corridor guide rails flanking the lower sweep
    ctx.strokeStyle = "rgba(208, 164, 88, 0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-185, 212);
    ctx.lineTo(185, 212);
    ctx.moveTo(-185, 256);
    ctx.lineTo(185, 256);
    ctx.stroke();

    // Two glowing emerald safe zones at the corridor ends
    const zones = [-150, 150];
    for (let i = 0; i < zones.length; i++) {
      const zx = zones[i];
      ctx.fillStyle = `rgba(87, 196, 154, ${0.14 + pulse * 0.1})`;
      roundRectPath(ctx, zx - 34, 146, 68, 42, 6);
      ctx.fill();
      ctx.strokeStyle = `rgba(87, 196, 154, ${0.65 + pulse * 0.3})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = "#baf7de";
      ctx.font = '700 8px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("SAFE", zx, 167);
    }
    ctx.restore();
  }

  function drawLevel5Banner(ctx) {
    const grav = GAME_STATE.gravity;
    const anyWarn = GAME_STATE.coils && GAME_STATE.coils.some((c) => c.warning);
    const accent = anyWarn ? "#ff7296" : "#57c49a";

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.9)";
    roundRectPath(ctx, -198, -23, 396, 46, 8);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = anyWarn ? 2.0 : 1.5;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      anyWarn
        ? "⚠ LEVEL 5 · COIL APPROACHING — USE SAFE ZONES"
        : `LEVEL 5 · CORRIDOR CLEAR · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)}`,
      0,
      -8
    );

    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      `PALLET B · SHIFT IN ${grav.actionsRemaining} · DOCK LOAD TO COMPLETE`,
      0,
      9
    );
    ctx.restore();
  }

  function drawLevel6Sections(ctx) {
    ctx.save();
    // Two connected steep incline visual chevrons meeting at a central midpoint crest
    const inclines = [
      { x1: -180, y1: 128, x2: 0, y2: 72, label: "SEC A" },
      { x1: 0, y1: 72, x2: 180, y2: 128, label: "SEC B" },
    ];
    for (let i = 0; i < inclines.length; i++) {
      const seg = inclines[i];
      ctx.strokeStyle = "rgba(242, 169, 59, 0.55)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      ctx.fillStyle = "#f3d594";
      ctx.font = '700 8px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.fillText(seg.label, (seg.x1 + seg.x2) * 0.5, (seg.y1 + seg.y2) * 0.5 - 10);
    }
    // Midpoint crest jewel marker
    drawRubyBearing(ctx, 0, 72, 5.5);
    ctx.restore();
  }

  function drawLevel6Banner(ctx) {
    const load = GAME_STATE.load;
    const sec = load.localX >= 0 ? "SECTION B" : "SECTION A";
    const grav = GAME_STATE.gravity;

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.9)";
    roundRectPath(ctx, -198, -23, 396, 46, 8);
    ctx.fill();
    ctx.strokeStyle = grav.actionsRemaining <= 2 ? "#ff7296" : "#f2a93b";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = "#f2a93b";
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `LEVEL 6 · DUAL INCLINE · ${sec} · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)}`,
      0,
      -8
    );

    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      `PALLET A · SHIFT IN ${grav.actionsRemaining} · ADJUST BETWEEN SECTIONS`,
      0,
      9
    );
    ctx.restore();
  }

  function drawLevel7GearBridge(ctx) {
    const bridge = GAME_STATE.gearBridge;
    if (!bridge) return;
    ctx.save();
    for (let i = 0; i < bridge.length; i++) {
      const gb = bridge[i];
      // Rotating decorative gear wheel underneath each moving deck
      ctx.save();
      ctx.translate(gb.x, gb.y + 8);
      ctx.rotate(gb.spin);
      ctx.strokeStyle = "rgba(243, 213, 148, 0.55)";
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Solid moving brass bridge platform
      const g = ctx.createLinearGradient(gb.x, gb.y - 6, gb.x, gb.y + 6);
      g.addColorStop(0, "#f5da9a");
      g.addColorStop(0.5, "#bc8b3d");
      g.addColorStop(1, "#5c3d13");
      ctx.fillStyle = g;
      roundRectPath(ctx, gb.x - gb.w * 0.5, gb.y - gb.h * 0.5, gb.w, gb.h, 3);
      ctx.fill();
      ctx.strokeStyle = "#2b1b08";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Emerald stability strip
      ctx.fillStyle = "rgba(87, 196, 154, 0.72)";
      ctx.fillRect(gb.x - gb.w * 0.5 + 5, gb.y - gb.h * 0.5 + 1.5, gb.w - 10, 2);
    }
    ctx.restore();
  }

  function drawLevel7Banner(ctx) {
    const grav = GAME_STATE.gravity;
    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.9)";
    roundRectPath(ctx, -198, -23, 396, 46, 8);
    ctx.fill();
    ctx.strokeStyle = "#57c49a";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = "#57c49a";
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `LEVEL 7 · ROTATING GEAR BRIDGE · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)}`,
      0,
      -8
    );
    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      `STABILITY ${GAME_STATE.balance.percent}%   ·   SHIFT IN ${grav.actionsRemaining}   ·   PALLET B`,
      0,
      9
    );
    ctx.restore();
  }

  function drawLevel8Pendulum(ctx) {
    const t = GAME_STATE.elapsedTime;
    const swing = Math.sin(t * 2.1) * 0.46;
    const inWindow = Math.abs(swing) < 0.14;
    const len = 185;

    ctx.save();
    ctx.translate(0, -148);
    ctx.rotate(swing);

    // Brass pendulum rod
    ctx.strokeStyle = inWindow ? "#57c49a" : "rgba(243, 213, 148, 0.72)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, len);
    ctx.stroke();

    // Heavy antique brass pendulum bob
    const g = ctx.createRadialGradient(-6, len - 6, 3, 0, len, 22);
    g.addColorStop(0, "#fff0c4");
    g.addColorStop(0.5, inWindow ? "#57c49a" : "#c89644");
    g.addColorStop(1, "#4e3310");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, len, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b1b08";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Center jewel dot
    drawRubyBearing(ctx, 0, len, 4.5);
    ctx.restore();
  }

  function drawLevel8Banner(ctx) {
    const swing = Math.sin(GAME_STATE.elapsedTime * 2.1) * 0.46;
    const open = Math.abs(swing) < 0.14;
    const grav = GAME_STATE.gravity;

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.9)";
    roundRectPath(ctx, -198, -23, 396, 46, 8);
    ctx.fill();
    ctx.strokeStyle = open ? "#57c49a" : "#f2a93b";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = open ? "#57c49a" : "#f2a93b";
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      open
        ? "LEVEL 8 · PENDULUM ALIGNED — MOVE NOW!"
        : `LEVEL 8 · TIMING PENDULUM · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)}`,
      0,
      -8
    );

    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      `PALLET A   ·   SHIFT IN ${grav.actionsRemaining}   ·   STABILITY ${GAME_STATE.balance.percent}%`,
      0,
      9
    );
    ctx.restore();
  }

  function drawLevel9Labyrinth(ctx) {
    const pulse = 0.55 + Math.sin(GAME_STATE.elapsedTime * 5) * 0.35;
    const cps = [
      { x: -124, y: 120, label: "CP 1" },
      { x: 0, y: 66, label: "CP 2" },
      { x: 124, y: 120, label: "CP 3" },
    ];
    ctx.save();
    // Interconnected labyrinth link lines between balance checkpoints
    ctx.strokeStyle = "rgba(243, 213, 148, 0.38)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(cps[0].x, cps[0].y);
    ctx.lineTo(cps[1].x, cps[1].y);
    ctx.lineTo(cps[2].x, cps[2].y);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < cps.length; i++) {
      const cp = cps[i];
      ctx.fillStyle = `rgba(87, 196, 154, ${0.18 + pulse * 0.14})`;
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(87, 196, 154, ${0.7 + pulse * 0.3})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = "#d6ffe9";
      ctx.font = '700 8px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(cp.label, cp.x, cp.y);
    }
    ctx.restore();
  }

  function drawLevel9Banner(ctx) {
    const grav = GAME_STATE.gravity;
    const isWarn = grav.actionsRemaining <= 2;
    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.9)";
    roundRectPath(ctx, -200, -23, 400, 46, 8);
    ctx.fill();
    ctx.strokeStyle = isWarn ? "#ff7296" : "#f3d594";
    ctx.lineWidth = isWarn ? 2.0 : 1.5;
    ctx.stroke();

    ctx.fillStyle = isWarn ? "#ff7296" : "#f3d594";
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `LEVEL 9 · LABYRINTH · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)} · ±2.2°`,
      0,
      -8
    );
    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      `PALLET B · CHECKPOINTS ACTIVE · SHIFT IN ${grav.actionsRemaining}`,
      0,
      9
    );
    ctx.restore();
  }

  function drawLevel10Escapement(ctx) {
    const t = GAME_STATE.elapsedTime;
    const restored = GAME_STATE.escapement.angleAligned && GAME_STATE.escapement.palletAligned;
    const docked = GAME_STATE.load.state === "DOCKED" || GAME_STATE.mode === "COMPLETE";

    ctx.save();
    // Large fractured escapement ring framing the central puzzle
    ctx.strokeStyle = restored || docked ? "rgba(87, 196, 154, 0.72)" : "rgba(217, 56, 96, 0.55)";
    ctx.lineWidth = 4;
    ctx.setLineDash(restored || docked ? [] : [24, 14]);
    ctx.beginPath();
    ctx.arc(0, 2, 134, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Special completion starburst animation when docked / restored
    if (docked) {
      const rPulse = 140 + Math.sin(t * 9) * 18;
      ctx.strokeStyle = `rgba(243, 213, 148, ${0.7 + Math.sin(t * 8) * 0.25})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 2, rPulse, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12 + t * 0.9;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 124, 2 + Math.sin(a) * 124);
        ctx.lineTo(Math.cos(a) * (rPulse + 26), 2 + Math.sin(a) * (rPulse + 26));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawLevel10Banner(ctx) {
    const restored = GAME_STATE.escapement.angleAligned && GAME_STATE.escapement.palletAligned;
    const docked = GAME_STATE.load.state === "DOCKED";
    const accent = docked ? "#57c49a" : restored ? "#57c49a" : "#ff7296";

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.92)";
    roundRectPath(ctx, -204, -23, 408, 46, 8);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      docked
        ? "★ ESCAPEMENT RESTORED — GRAND WATCH SYNCHRONIZED ★"
        : `LEVEL 10 · BROKEN ESCAPEMENT · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)} · ±2.0°`,
      0,
      -8
    );
    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      docked
        ? "COMPLETION ANIMATION ACTIVE"
        : `PALLET A · SHIFT IN ${GAME_STATE.gravity.actionsRemaining} · RESTORE ALIGNMENT`,
      0,
      9
    );
    ctx.restore();
  }

  function drawAdvancedLevelBanner(ctx) {
    const lv = GAME_STATE.level;
    const esc = GAME_STATE.escapement;
    const grav = GAME_STATE.gravity;
    const reqPal = esc.requiredPallet === "left" ? "PALLET A" : "PALLET B";
    const accent = esc.angleAligned && esc.palletAligned ? "#57c49a" : grav.actionsRemaining <= 2 ? "#ff7296" : "#f3d594";

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.92)";
    roundRectPath(ctx, -204, -23, 408, 46, 8);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `LEVEL ${lv}/15 · MASTER STAGE · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)} · ±${GAME_STATE.watch.targetToleranceDeg.toFixed(1)}°`,
      0,
      -8
    );
    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      `${reqPal}   ·   SHIFT IN ${grav.actionsRemaining}   ·   STABILITY ${GAME_STATE.balance.percent}%`,
      0,
      9
    );
    ctx.restore();
  }

  function drawLimitedVisibilityOverlay(ctx) {
    const p = GAME_STATE.player;
    const R = CONFIG.WATCH.DIAL_RADIUS;
    const isFinal = GAME_STATE.level === 20;
    const innerR = isFinal ? 105 : 138;
    const outerR = isFinal ? 255 : 300;
    ctx.save();
    const g = ctx.createRadialGradient(p.x, p.y - 16, innerR, p.x, p.y - 16, outerR);
    g.addColorStop(0, "rgba(0, 0, 0, 0)");
    g.addColorStop(0.65, isFinal ? "rgba(6, 7, 10, 0.56)" : "rgba(6, 7, 10, 0.38)");
    g.addColorStop(1, isFinal ? "rgba(4, 5, 8, 0.82)" : "rgba(4, 5, 8, 0.65)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFinaleLevelBanner(ctx) {
    const lv = GAME_STATE.level;
    const esc = GAME_STATE.escapement;
    const grav = GAME_STATE.gravity;
    const reqPal = esc.requiredPallet === "left" ? "PALLET A" : "PALLET B";
    const isFinal = lv === 20;
    const accent = esc.angleAligned && esc.palletAligned ? "#57c49a" : isFinal ? "#ff7296" : "#f2a93b";

    ctx.save();
    ctx.translate(0, -288);
    ctx.fillStyle = "rgba(12, 14, 19, 0.94)";
    roundRectPath(ctx, -208, -23, 416, 46, 8);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = isFinal ? 2.2 : 1.8;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '700 9px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      isFinal
        ? `★ LEVEL 20/20 · FINAL ESCAPE · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)} · ±1.2° ★`
        : `LEVEL ${lv}/20 · LOW VISIBILITY · REQ ${formatSignedAngle(GAME_STATE.watch.targetAngleDeg)} · ±${GAME_STATE.watch.targetToleranceDeg.toFixed(1)}°`,
      0,
      -8
    );
    ctx.fillStyle = "#f2ead8";
    ctx.font = '600 10px "Consolas", monospace';
    ctx.fillText(
      `${reqPal}   ·   SHIFT IN ${grav.actionsRemaining}   ·   STABILITY ${GAME_STATE.balance.percent}%`,
      0,
      9
    );
    ctx.restore();
  }

  function drawMainspringCoils(ctx) {
    const coils = GAME_STATE.coils;
    if (!coils) return;

    for (let i = 0; i < coils.length; i++) {
      const c = coils[i];

      // Subtle dashed patrol track so movement pattern is always readable
      ctx.save();
      ctx.strokeStyle = c.warning
        ? `rgba(217, 56, 96, ${0.35 + c.pulse * 0.35})`
        : "rgba(208, 164, 88, 0.18)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(c.cx - c.ampX, c.cy - c.ampY);
      ctx.lineTo(c.cx + c.ampX, c.cy + c.ampY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.translate(c.x, c.y);

      // Pulsing proximity warning halo when approaching player or load route
      if (c.warning) {
        const wr = c.radius + 7 + c.pulse * 6;
        ctx.strokeStyle = `rgba(255, 114, 150, ${0.55 + c.pulse * 0.4})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, wr, 0, Math.PI * 2);
        ctx.stroke();

        // Compact warning chevron above coil
        ctx.fillStyle = "#ff7296";
        ctx.font = '700 10px "Consolas", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("!", 0, -c.radius - 13);
      }

      // Metallic outer coil housing shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "#191e28";
      ctx.beginPath();
      ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = "transparent";

      ctx.strokeStyle = c.warning ? "#ff7296" : "#d9ae5e";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Animated rotating spiral mainspring ribbon
      ctx.rotate(c.spin);
      ctx.strokeStyle = c.warning ? "#ff9db7" : "#7da6d8";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let t = 0; t <= Math.PI * 6; t += 0.35) {
        const r = 2 + (t / (Math.PI * 6)) * (c.radius - 4.5);
        const sx = Math.cos(t) * r;
        const sy = Math.sin(t) * r;
        if (t === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Central brass arbor pin
      ctx.fillStyle = "#f2d593";
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawGravityCompass(ctx) {
    const grav = GAME_STATE.gravity;
    const R = CONFIG.WATCH.DIAL_RADIUS - 18;

    ctx.save();

    // Brief golden pulse ring around the chamber when gravity rotates 90° CW
    if (grav.shiftFlash > 0.02) {
      ctx.strokeStyle = `rgba(242, 169, 59, ${grav.shiftFlash * 0.55})`;
      ctx.lineWidth = 6 * grav.shiftFlash;
      ctx.beginPath();
      ctx.arc(0, 0, CONFIG.WATCH.DIAL_RADIUS - 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotating outer gravity chevron pointing in the active gravity pull direction
    ctx.rotate(grav.angleRad);
    const isImminent = grav.actionsRemaining <= 1;
    const arrowColor = isImminent ? "#f2a93b" : "#f3d594";

    ctx.fillStyle = arrowColor;
    ctx.shadowColor = isImminent ? "rgba(242, 169, 59, 0.85)" : "rgba(243, 213, 148, 0.45)";
    ctx.shadowBlur = isImminent ? 10 : 5;
    ctx.beginPath();
    ctx.moveTo(0, R + 4);
    ctx.lineTo(-7, R - 8);
    ctx.lineTo(0, R - 4);
    ctx.lineTo(7, R - 8);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawPointerReticle(ctx) {
    const mouse = GAME_STATE.input.mouse;
    if (!mouse.down || GAME_STATE.input.draggingBobId || GAME_STATE.mode === "PAUSED") return;

    const p = GAME_STATE.player;
    ctx.save();

    // Subtle brass dashed guide line from automaton center to pointer target
    ctx.strokeStyle = "rgba(243, 213, 148, 0.34)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - p.height * 0.5);
    ctx.lineTo(mouse.worldX, mouse.worldY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Delicate target crosshair ring
    ctx.translate(mouse.worldX, mouse.worldY);
    ctx.strokeStyle = "rgba(243, 213, 148, 0.78)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#57c49a";
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawDebugOverlay(ctx) {
    ctx.save();
    ctx.strokeStyle = "rgba(87, 196, 154, 0.7)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);

    // Safe circular inner play radius
    ctx.beginPath();
    ctx.arc(0, 0, CONFIG.WATCH.INNER_PLAY_RADIUS, 0, Math.PI * 2);
    ctx.stroke();

    // Lower solid deck line
    ctx.strokeStyle = "rgba(255, 110, 148, 0.85)";
    ctx.beginPath();
    ctx.moveTo(-260, CONFIG.WATCH.FLOOR_Y);
    ctx.lineTo(260, CONFIG.WATCH.FLOOR_Y);
    ctx.stroke();

    // Solid platform collision boxes
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(242, 169, 59, 0.88)";
    for (let i = 0; i < GAME_STATE.platforms.length; i++) {
      const pl = GAME_STATE.platforms[i];
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.rotate(pl.angle);
      ctx.strokeRect(-pl.w * 0.5, -pl.h * 0.5, pl.w, pl.h);
      ctx.restore();
    }

    // Player bounding box + foot/head capsule circles + velocity vector
    const p = GAME_STATE.player;
    const box = getPlayerCapsuleBounds(p, GAME_STATE.gravity);
    ctx.strokeStyle = "#5ef2ff";
    ctx.strokeRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
    ctx.beginPath();
    ctx.arc(box.c1x, box.c1y, box.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(box.c2x, box.c2y, box.r, 0, Math.PI * 2);
    ctx.stroke();

    // Velocity vector
    const pcx = (box.c1x + box.c2x) * 0.5;
    const pcy = (box.c1y + box.c2y) * 0.5;
    ctx.beginPath();
    ctx.moveTo(pcx, pcy);
    ctx.lineTo(pcx + p.vx * 0.16, pcy + p.vy * 0.16);
    ctx.stroke();

    // Grounded contact normal indicator
    if (p.grounded) {
      ctx.strokeStyle = "#57c49a";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(
        p.x + p.lastContactNormal.x * 22,
        p.y + p.lastContactNormal.y * 22
      );
      ctx.stroke();
    }

    ctx.fillStyle = "#5ef2ff";
    ctx.font = '11px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.fillText(
      `P(${p.x.toFixed(0)}, ${p.y.toFixed(0)}) V(${p.vx.toFixed(0)}, ${p.vy.toFixed(0)}) G:${p.grounded} [${p.standingPlatformId || "air"}]`,
      0,
      -268
    );
    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     Small Procedural Hardware Helpers
     ------------------------------------------------------------------------ */
  function drawScrew(ctx, x, y, r, angle, style) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    let fill = "#c99b49";
    let slot = "#2d1c08";
    if (style === "steel") {
      fill = "#6d8db4";
      slot = "#182331";
    } else if (style === "bronze") {
      fill = "#6a5534";
      slot = "#21190d";
    }

    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.strokeStyle = slot;
    ctx.lineWidth = Math.max(1.1, r * 0.28);
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, 0);
    ctx.lineTo(r * 0.72, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawRubyBearing(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);

    // Gold setting chaton
    ctx.fillStyle = "#e6c373";
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
    ctx.fill();

    // Ruby dome
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, "#ff97b2");
    g.addColorStop(0.55, "#c9204e");
    g.addColorStop(1, "#5c0e24");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function degToRad(deg) {
    return (deg * Math.PI) / 180;
  }

  /* ------------------------------------------------------------------------
     9. DIFFED HUD SYNCHRONIZER
     ------------------------------------------------------------------------ */
  function setTextIfChanged(key, el, value) {
    if (HUD_CACHE[key] !== value) {
      HUD_CACHE[key] = value;
      el.textContent = value;
    }
  }

  function clearHudCache() {
    for (const k in HUD_CACHE) {
      delete HUD_CACHE[k];
    }
  }

  function formatChrono(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const tenths = Math.floor((seconds * 10) % 10);
    return (
      String(mins).padStart(2, "0") +
      ":" +
      String(secs).padStart(2, "0") +
      "." +
      String(tenths)
    );
  }

  function formatSignedAngle(deg) {
    const sign = deg >= 0 ? "+" : "-";
    const abs = Math.abs(deg).toFixed(1).padStart(4, "0");
    return `${sign}${abs}°`;
  }

  function syncHUD() {
    setTextIfChanged("score", DOM.hudScore, String(GAME_STATE.score).padStart(5, "0"));
    setTextIfChanged(
      "jewels",
      DOM.hudJewels,
      `${GAME_STATE.jewelsCollected} / ${GAME_STATE.jewelsTotal}`
    );
    setTextIfChanged(
      "level",
      DOM.hudLevel,
      `${String(GAME_STATE.level).padStart(2, "0")}/${String(GAME_STATE.totalStages).padStart(2, "0")}`
    );
    setTextIfChanged("time", DOM.hudTime, formatChrono(GAME_STATE.elapsedTime));

    // Lives / escapement jewel pips
    if (HUD_CACHE.lives !== GAME_STATE.lives) {
      HUD_CACHE.lives = GAME_STATE.lives;
      const pips = DOM.hudLives.children;
      for (let i = 0; i < pips.length; i++) {
        pips[i].classList.toggle("is-active", i < GAME_STATE.lives);
      }
    }

    // Mainspring integrity bar
    const integrityInt = Math.round(GAME_STATE.integrity);
    setTextIfChanged("integrityText", DOM.hudIntegrityText, `${integrityInt}%`);
    if (HUD_CACHE.integrityWidth !== integrityInt) {
      HUD_CACHE.integrityWidth = integrityInt;
      DOM.hudIntegrityBar.style.width = `${integrityInt}%`;
      DOM.hudIntegrityBar.classList.toggle("is-warning", integrityInt < 60 && integrityInt >= 30);
      DOM.hudIntegrityBar.classList.toggle("is-critical", integrityInt < 30);
    }

    // Phase 5: Gravity direction & 5-action countdown
    const grav = GAME_STATE.gravity;
    const dirInfo = CONFIG.GRAVITY_SHIFT.DIRECTIONS[grav.dirIndex];
    setTextIfChanged("gravDir", DOM.hudGravityDir, `${dirInfo.arrow} ${dirInfo.deg}° ${dirInfo.label}`);
    setTextIfChanged("gravCount", DOM.hudGravityCountdown, `${grav.actionsRemaining} LEFT`);

    const isImminent = grav.actionsRemaining === 1;
    if (HUD_CACHE.gravImminent !== isImminent || HUD_CACHE.gravRem !== grav.actionsRemaining) {
      HUD_CACHE.gravImminent = isImminent;
      HUD_CACHE.gravRem = grav.actionsRemaining;
      DOM.hudGravityCountdown.classList.toggle("is-imminent", isImminent);
      const gravPips = DOM.hudGravityPips.children;
      for (let i = 0; i < gravPips.length; i++) {
        const active = i < grav.actionsRemaining;
        gravPips[i].classList.toggle("is-ready", active && !isImminent);
        gravPips[i].classList.toggle("is-imminent", active && isImminent);
      }
    }

    // Inclinometer angle, required target marker & spirit level bubble position
    const angle = GAME_STATE.watch.tiltAngleDeg;
    const reqAngle = GAME_STATE.watch.targetAngleDeg;
    setTextIfChanged("angle", DOM.hudAngle, formatSignedAngle(angle));
    setTextIfChanged("targetAngle", DOM.hudTargetAngle, formatSignedAngle(reqAngle));

    const targetPct = 50 + (reqAngle / CONFIG.WATCH.MAX_TILT_DEG) * 44;
    const targetStr = `${targetPct.toFixed(2)}%`;
    if (HUD_CACHE.targetMarker !== targetStr) {
      HUD_CACHE.targetMarker = targetStr;
      DOM.hudTargetMarker.style.left = targetStr;
    }

    const bubblePercent = 50 + (angle / CONFIG.WATCH.MAX_TILT_DEG) * 44;
    const bubbleStr = `${bubblePercent.toFixed(2)}%`;
    if (HUD_CACHE.bubble !== bubbleStr) {
      HUD_CACHE.bubble = bubbleStr;
      DOM.hudLevelBubble.style.left = bubbleStr;
    }

    // Two escapement pallet buttons & Balance Charge Meter
    const esc = GAME_STATE.escapement;
    if (HUD_CACHE.palletState !== `${esc.activePallet}:${esc.requiredPallet}`) {
      HUD_CACHE.palletState = `${esc.activePallet}:${esc.requiredPallet}`;
      DOM.btnPalletLeft.classList.toggle("is-active", esc.activePallet === "left");
      DOM.btnPalletLeft.classList.toggle("is-required", esc.requiredPallet === "left");
      DOM.btnPalletRight.classList.toggle("is-active", esc.activePallet === "right");
      DOM.btnPalletRight.classList.toggle("is-required", esc.requiredPallet === "right");
    }

    const meterPct = Math.round(esc.meter * 100);
    setTextIfChanged("balanceMeterPct", DOM.hudBalanceMeterPct, `${meterPct}%`);
    if (HUD_CACHE.balanceMeterWidth !== meterPct) {
      HUD_CACHE.balanceMeterWidth = meterPct;
      DOM.hudBalanceMeterBar.style.width = `${meterPct}%`;
      DOM.hudBalanceMeterBar.classList.toggle("is-locked", esc.angleAligned && esc.palletAligned);
    }
    setTextIfChanged("loadState", DOM.hudLoadState, GAME_STATE.load.state);

    const bal = GAME_STATE.balance;
    const statusText = bal.status;
    if (HUD_CACHE.tiltStatus !== statusText) {
      HUD_CACHE.tiltStatus = statusText;
      DOM.hudTiltStatus.textContent = statusText;
      DOM.hudTiltStatus.classList.toggle("is-level", statusText === "BALANCED");
      DOM.hudTiltStatus.classList.toggle("is-tilted", statusText === "ADJUSTING");
      DOM.hudTiltStatus.classList.toggle("is-steep", statusText === "UNBALANCED");
    }

    // Dual plumb bob positions & balance status
    const bobL = GAME_STATE.plumbBobs[0];
    const bobR = GAME_STATE.plumbBobs[1];
    const leftPct = Math.round(Math.abs(bobL.offset) * 100);
    const rightPct = Math.round(Math.abs(bobR.offset) * 100);
    setTextIfChanged("bobLPos", DOM.hudBobLeftPos, `-${leftPct}%`);
    setTextIfChanged("bobRPos", DOM.hudBobRightPos, `+${rightPct}%`);

    const span = CONFIG.PLUMB_BOBS.MAX_RATIO - CONFIG.PLUMB_BOBS.MIN_RATIO;
    const leftFill = `${(((Math.abs(bobL.offset) - CONFIG.PLUMB_BOBS.MIN_RATIO) / span) * 100).toFixed(1)}%`;
    const rightFill = `${(((Math.abs(bobR.offset) - CONFIG.PLUMB_BOBS.MIN_RATIO) / span) * 100).toFixed(1)}%`;
    if (HUD_CACHE.bobLFill !== leftFill) {
      HUD_CACHE.bobLFill = leftFill;
      DOM.hudBobLeftFill.style.width = leftFill;
    }
    if (HUD_CACHE.bobRFill !== rightFill) {
      HUD_CACHE.bobRFill = rightFill;
      DOM.hudBobRightFill.style.width = rightFill;
    }

    const leftActive = bobL.dragging || bobL.hovered || GAME_STATE.input.bobLeftOut || GAME_STATE.input.bobLeftIn;
    const rightActive = bobR.dragging || bobR.hovered || GAME_STATE.input.bobRightIn || GAME_STATE.input.bobRightOut;
    if (HUD_CACHE.bobLActive !== leftActive) {
      HUD_CACHE.bobLActive = leftActive;
      DOM.hudBobLeftCard.classList.toggle("is-active", leftActive);
    }
    if (HUD_CACHE.bobRActive !== rightActive) {
      HUD_CACHE.bobRActive = rightActive;
      DOM.hudBobRightCard.classList.toggle("is-active", rightActive);
    }

    const net = bal.netTorque;
    const torqueSign = net >= 0 ? "+" : "-";
    const leanLabel =
      bal.status === "BALANCED"
        ? "EQUILIBRIUM"
        : net < 0
          ? "LEFT HEAVY"
          : "RIGHT HEAVY";
    const balanceLine = `Δ ${torqueSign}${Math.abs(net).toFixed(2)} · ${leanLabel}`;
    setTextIfChanged("balanceText", DOM.hudBalanceText, balanceLine);
    if (HUD_CACHE.balanceClass !== bal.status) {
      HUD_CACHE.balanceClass = bal.status;
      DOM.hudBalanceText.classList.toggle("is-balanced", bal.status === "BALANCED");
      DOM.hudBalanceText.classList.toggle("is-adjusting", bal.status === "ADJUSTING");
      DOM.hudBalanceText.classList.toggle("is-unbalanced", bal.status === "UNBALANCED");
    }

    // Telemetry strip
    const modeLabel = GAME_STATE.mode;
    if (HUD_CACHE.mode !== modeLabel) {
      HUD_CACHE.mode = modeLabel;
      DOM.hudMode.textContent = modeLabel === "PLAYING" ? "ACTIVE" : modeLabel;
      DOM.hudLoopDot.classList.toggle("is-running", modeLabel === "PLAYING");
      DOM.hudLoopDot.classList.toggle("is-paused", modeLabel !== "PLAYING");
    }
    setTextIfChanged("fps", DOM.hudFps, String(GAME_STATE.fps));
    setTextIfChanged("frame", DOM.hudFrame, String(GAME_STATE.frameCount));
  }

  /* ------------------------------------------------------------------------
     10. MAIN GAME LOOP & INITIALIZATION
     ------------------------------------------------------------------------ */
  function gameLoop(timestamp) {
    if (!LOOP.lastTimestamp) {
      LOOP.lastTimestamp = timestamp;
    }

    const rawDt = (timestamp - LOOP.lastTimestamp) / 1000;
    LOOP.lastTimestamp = timestamp;
    const dt = clamp(rawDt, 0, CONFIG.MAX_DT);

    // Sample smoothed FPS every ~0.35s
    LOOP.fpsAccumTime += rawDt;
    LOOP.fpsFrameCount += 1;
    if (LOOP.fpsAccumTime >= 0.35) {
      GAME_STATE.fps = Math.round(LOOP.fpsFrameCount / LOOP.fpsAccumTime);
      LOOP.fpsAccumTime = 0;
      LOOP.fpsFrameCount = 0;
    }

    update(dt);
    render();
    syncHUD();

    LOOP.rafId = window.requestAnimationFrame(gameLoop);
  }

  function init() {
    resizeCanvas();
    bindEvents();
    syncPauseOverlay();
    syncHUD();

    // Expose read-only inspection handle for debugging & verification
    window.G0741 = {
      getState: () => GAME_STATE,
      pause: () => togglePause(true),
      resume: () => togglePause(false),
      reset: resetGame,
      setPallet: setActivePallet,
      togglePallet,
      releaseLoad,
      registerAction: registerSuccessfulAction,
      CONFIG,
    };

    LOOP.rafId = window.requestAnimationFrame(gameLoop);
  }

  init();
})();
