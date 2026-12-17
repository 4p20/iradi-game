import { DEPARTMENT_ORDER, type DepartmentRole } from '@iradi/shared';
import * as THREE from 'three';

export type BoardroomMode = 'entry' | 'player' | 'gm';

export type CharacterAnimState =
  | 'EMPTY_SEAT'
  | 'IDLE'
  | 'WRITING'
  | 'TABLE_SLAM'
  | 'PANIC_SWEAT'
  | 'STAMP_APPROVE'
  | 'CELEBRATE';

export interface BoardroomCharacterInput {
  role: DepartmentRole;
  connected: boolean;
  approved: boolean;
  state: CharacterAnimState;
  occupantName?: string | null;
  isBot?: boolean;
  disconnected?: boolean;
  speechText?: string | null;
  speechTone?: 'normal' | 'angry' | 'approved' | 'panic';
}

export interface ProjectedAnchor {
  role: DepartmentRole;
  x: number;
  y: number;
  visible: boolean;
  inView: boolean;
}

export interface BoardroomSceneConfig {
  container: HTMLElement;
  mode: BoardroomMode;
  myRole?: DepartmentRole;
  onAnchorsUpdate?: (anchors: ProjectedAnchor[]) => void;
}

interface BounceProp {
  mesh: THREE.Object3D;
  baseY: number;
  velY: number;
  baseRotZ: number;
  rotVelZ: number;
}

interface SweatDrop {
  mesh: THREE.Mesh;
  side: -1 | 1;
  phase: number;
}

interface SteamPuff {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
}

interface CharacterRig {
  role: DepartmentRole;
  seatRoot: THREE.Group;
  chairPivot: THREE.Group;
  actorPivot: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftEyeWhite: THREE.Mesh;
  rightEyeWhite: THREE.Mesh;
  leftPupil: THREE.Mesh;
  rightPupil: THREE.Mesh;
  leftEyebrow: THREE.Mesh;
  rightEyebrow: THREE.Mesh;
  mouthMesh: THREE.Mesh;
  stampMesh: THREE.Group;
  deskPapers: THREE.Group;
  sweatDrops: SweatDrop[];
  anchorTarget: THREE.Object3D;

  // Live animation state
  state: CharacterAnimState;
  connected: boolean;
  approved: boolean;
  oneShotAnim: 'TABLE_SLAM' | 'STAMP_APPROVE' | 'WRITING' | 'CELEBRATE' | null;
  oneShotTimer: number;
  oneShotDuration: number;
  slamImpulseDone: boolean;

  // Spring / transition states
  dropOffsetY: number;
  dropVelY: number;
  squash: number;
  blinkTimer: number;
  nextBlinkAt: number;
  headLookYaw: number;
  headLookPitch: number;
  pupilOffsetX: number;
  pupilOffsetY: number;
  phaseSeed: number;
}

interface SeatPlacement {
  pos: THREE.Vector3;
  rotY: number;
}

const TABLE_SURFACE_Y = 0.78;

// Player mode: 3 visible seats across the table, plus South POV seat (hidden)
const PLAYER_ACROSS_SLOTS: readonly SeatPlacement[] = [
  { pos: new THREE.Vector3(-1.55, 0, -0.85), rotY: 0.34 }, // Left
  { pos: new THREE.Vector3(0, 0, -1.25), rotY: 0 }, // Center
  { pos: new THREE.Vector3(1.55, 0, -0.85), rotY: -0.34 }, // Right
];
const PLAYER_SELF_SLOT: SeatPlacement = { pos: new THREE.Vector3(0, 0, 1.48), rotY: Math.PI };

// GM / Entry mode: all 4 characters visible around the conference table
const GM_ROLE_SLOTS: Record<DepartmentRole, SeatPlacement> = {
  finance: { pos: new THREE.Vector3(-1.45, 0, -1.05), rotY: 0.25 },
  supplyChain: { pos: new THREE.Vector3(1.45, 0, -1.05), rotY: -0.25 },
  salesMarketing: { pos: new THREE.Vector3(1.45, 0, 1.05), rotY: -Math.PI + 0.25 },
  procurement: { pos: new THREE.Vector3(-1.45, 0, 1.05), rotY: Math.PI - 0.25 },
};

const ROLE_COLORS: Record<
  DepartmentRole,
  { suit: number; accent: number; skin: number; hair: number }
> = {
  finance: { suit: 0x1e5631, accent: 0xd4a017, skin: 0xe6b89c, hair: 0x2a1f1a },
  supplyChain: { suit: 0x1d4ed8, accent: 0xfacc15, skin: 0xdba988, hair: 0x221b18 },
  salesMarketing: { suit: 0xb9382c, accent: 0xfef3c7, skin: 0xe8be9e, hair: 0x3b261d },
  procurement: { suit: 0xc28b1e, accent: 0xf8fafc, skin: 0xd9a787, hair: 0x1c1917 },
};

export class BoardroomScene3D {
  private container: HTMLElement;
  private mode: BoardroomMode;
  private myRole: DepartmentRole;
  private onAnchorsUpdate?: (anchors: ProjectedAnchor[]) => void;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private resizeObserver: ResizeObserver;

  private rigs = new Map<DepartmentRole, CharacterRig>();
  private culpritRoles = new Set<DepartmentRole>();
  private bounceProps: BounceProp[] = [];
  private steamPuffs: SteamPuff[] = [];
  private pendantLight!: THREE.PointLight;
  private pendantBulbMat!: THREE.MeshStandardMaterial;
  private crisisMode = false;

  private disposables: Array<{ dispose: () => void }> = [];
  private rafId: number | null = null;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private disposed = false;

  // Camera & feel state
  private shakeIntensity = 0;
  private pointerX = 0;
  private pointerY = 0;
  private swingActive = false;
  private swingElapsed = 0;
  private swingSwapped = false;
  private pendingRole: DepartmentRole | null = null;
  private orbitAngle = 0.45;

  // Reusable math temporaries (zero per-frame allocations)
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpAnchorResults: ProjectedAnchor[] = [];

  private readonly handlePointerMoveBound: (e: PointerEvent) => void;

  constructor(config: BoardroomSceneConfig) {
    this.container = config.container;
    this.mode = config.mode;
    this.myRole = config.myRole ?? 'finance';
    this.onAnchorsUpdate = config.onAnchorsUpdate;

    const width = Math.max(1, this.container.clientWidth || 360);
    const height = Math.max(1, this.container.clientHeight || 260);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc7baa4);
    this.scene.fog = new THREE.FogExp2(0xc7baa4, 0.026);

    const fov = this.mode === 'player' ? 48 : this.mode === 'gm' ? 46 : 45;
    this.camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 45);
    this.applyBaseCamera(0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.buildLighting(width);
    this.buildRoomEnvironment();
    this.buildConferenceTableAndProps();
    this.buildAllCharacters();
    this.applySeatPlacements();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.handlePointerMoveBound = (e: PointerEvent) => {
      const rect = this.container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      this.pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', this.handlePointerMoveBound, { passive: true });

    this.lastTimeMs = performance.now();
    this.loop(this.lastTimeMs);
  }

  private mat(
    color: number,
    opts: { roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number; transparent?: boolean; opacity?: number } = {}
  ): THREE.MeshStandardMaterial {
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.82,
      metalness: opts.metalness ?? 0.05,
      flatShading: true,
      ...(opts.emissive !== undefined ? { emissive: opts.emissive } : {}),
      ...(opts.emissiveIntensity !== undefined ? { emissiveIntensity: opts.emissiveIntensity } : {}),
      ...(opts.transparent ? { transparent: true, opacity: opts.opacity ?? 1 } : {}),
    });
    this.disposables.push(material);
    return material;
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposables.push(geo);
    return geo;
  }

  private buildLighting(viewportWidth: number): void {
    const hemi = new THREE.HemisphereLight(0xfff4db, 0x795f44, 0.96);
    this.scene.add(hemi);

    // Warm sunlit window directional light (casting Venetian blind warmth)
    const sun = new THREE.DirectionalLight(0xffd79e, 1.28);
    sun.position.set(5.6, 5.2, 2.2);
    sun.castShadow = true;
    const shadowRes = viewportWidth < 600 ? 512 : 1024;
    sun.shadow.mapSize.set(shadowRes, shadowRes);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 16;
    sun.shadow.camera.left = -4.5;
    sun.shadow.camera.right = 4.5;
    sun.shadow.camera.top = 4.5;
    sun.shadow.camera.bottom = -4.5;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);

    // Overhead golden pendant lamp over conference table center
    this.pendantLight = new THREE.PointLight(0xffba68, 1.5, 11, 1.25);
    this.pendantLight.position.set(0, 2.9, 0);
    this.scene.add(this.pendantLight);

    // Subtle fill from front-left so character faces always read clearly on mobile
    const fill = new THREE.DirectionalLight(0xfff2dc, 0.42);
    fill.position.set(-4.2, 2.6, 4.0);
    this.scene.add(fill);
  }

  private buildRoomEnvironment(): void {
    // Wood plank floor
    const floorMat = this.mat(0x88613f, { roughness: 0.88 });
    const floor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(14, 0.2, 12)), floorMat);
    floor.position.set(0, -0.1, 0);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Woven warm office rug under conference table
    const rugMat = this.mat(0xa88f70, { roughness: 0.95 });
    const rug = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(6.8, 0.03, 4.6)), rugMat);
    rug.position.set(0, 0.015, 0);
    rug.receiveShadow = true;
    this.scene.add(rug);

    // Walls (sage/beige plaster)
    const wallMat = this.mat(0xd6cfc2, { roughness: 0.92 });
    const trimMat = this.mat(0x6b4528, { roughness: 0.84 });

    const backWall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(14, 5.2, 0.25)), wallMat);
    backWall.position.set(0, 2.5, -3.7);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const leftWall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.25, 5.2, 12)), wallMat);
    leftWall.position.set(-5.4, 2.5, 0);
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.25, 5.2, 12)), wallMat);
    rightWall.position.set(5.4, 2.5, 0);
    rightWall.receiveShadow = true;
    this.scene.add(rightWall);

    // Baseboard oak trim
    const backTrim = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(11, 0.22, 0.3)), trimMat);
    backTrim.position.set(0, 0.11, -3.68);
    this.scene.add(backTrim);

    // Hanging office whiteboard on back wall
    this.buildWhiteboard(0, 2.25, -3.52);

    // Stylized Venetian blinds window on right wall
    this.buildVenetianWindow(5.22, 2.2, -0.4);

    // Overhead pendant lamp fixture
    const cordMat = this.mat(0x26211e, { roughness: 0.7 });
    const shadeMat = this.mat(0x4b3626, { roughness: 0.65, metalness: 0.18 });
    this.pendantBulbMat = this.mat(0xffe4a0, {
      emissive: 0xffb84d,
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });

    const cord = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6)), cordMat);
    cord.position.set(0, 3.85, 0);
    this.scene.add(cord);

    const shade = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.55, 0.34, 10, 1, true)),
      shadeMat
    );
    shade.position.set(0, 3.12, 0);
    this.scene.add(shade);

    const bulb = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.14, 8, 6)), this.pendantBulbMat);
    bulb.position.set(0, 2.98, 0);
    this.scene.add(bulb);

    // Corner potted office plant (back-left)
    const potMat = this.mat(0xb85d38, { roughness: 0.86 });
    const leafMat = this.mat(0x3a6b43, { roughness: 0.8 });
    const pot = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.32, 0.22, 0.48, 8)), potMat);
    pot.position.set(-4.1, 0.24, -2.75);
    pot.castShadow = true;
    this.scene.add(pot);

    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.26, 0)), leafMat);
      const angle = (i / 5) * Math.PI * 2;
      leaf.position.set(
        -4.1 + Math.cos(angle) * 0.16,
        0.72 + (i % 2) * 0.22,
        -2.75 + Math.sin(angle) * 0.16
      );
      leaf.castShadow = true;
      this.scene.add(leaf);
    }
  }

  private buildWhiteboard(x: number, y: number, z: number): void {
    const frameMat = this.mat(0x5c3a21, { roughness: 0.78 });
    const frame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.3, 1.55, 0.08)), frameMat);
    frame.position.set(x, y, z);
    frame.castShadow = true;
    this.scene.add(frame);

    // Canvas texture with funny corporate chart + Arabic headers
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FBF9F2';
      ctx.fillRect(0, 0, 512, 256);

      // Subtle grid lines
      ctx.strokeStyle = '#E7E0D0';
      ctx.lineWidth = 2;
      for (let gx = 40; gx < 512; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, 256);
        ctx.stroke();
      }
      for (let gy = 40; gy < 256; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(512, gy);
        ctx.stroke();
      }

      // Chunky profit bars
      const bars = [
        { x: 75, h: 68, color: '#1E5631' },
        { x: 135, h: 105, color: '#1D4ED8' },
        { x: 195, h: 52, color: '#B9382C' },
        { x: 255, h: 142, color: '#C28B1E' },
      ];
      bars.forEach((b) => {
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, 212 - b.h, 38, b.h);
        ctx.strokeStyle = '#1C1917';
        ctx.lineWidth = 3;
        ctx.strokeRect(b.x, 212 - b.h, 38, b.h);
      });

      // Red panic zigzag arrow
      ctx.strokeStyle = '#B9382C';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(64, 182);
      ctx.lineTo(155, 118);
      ctx.lineTo(215, 152);
      ctx.lineTo(318, 62);
      ctx.stroke();

      // Whiteboard Arabic title
      ctx.fillStyle = '#1C1917';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('خطة إيرادي!', 482, 54);
      ctx.fillStyle = '#B9382C';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('راقبوا السيولة!', 482, 92);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(tex);

    const boardMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.55,
      metalness: 0.02,
    });
    this.disposables.push(boardMat);

    const surface = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(3.08, 1.34)), boardMat);
    surface.position.set(x, y, z + 0.045);
    this.scene.add(surface);

    // Marker tray
    const tray = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.1, 0.06, 0.14)), frameMat);
    tray.position.set(x, y - 0.78, z + 0.08);
    this.scene.add(tray);
  }

  private buildVenetianWindow(x: number, y: number, z: number): void {
    const windowGroup = new THREE.Group();
    windowGroup.position.set(x, y, z);

    const frameMat = this.mat(0x5c3a21, { roughness: 0.8 });
    const glowMat = this.mat(0xfff1c9, {
      emissive: 0xffd788,
      emissiveIntensity: 0.75,
      roughness: 0.4,
    });
    const slatMat = this.mat(0xede5d6, { roughness: 0.85 });

    const frame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.12, 2.2, 2.8)), frameMat);
    windowGroup.add(frame);

    const glass = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.14, 1.95, 2.55)), glowMat);
    windowGroup.add(glass);

    // Tilted Venetian slats
    for (let i = -5; i <= 5; i++) {
      const slat = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 0.11, 2.5)), slatMat);
      slat.position.set(-0.08, i * 0.17, 0);
      slat.rotation.z = 0.42;
      windowGroup.add(slat);
    }

    this.scene.add(windowGroup);

    // Soft warm light stripes on floor from window blinds
    const stripeMat = this.mat(0xffe9be, { transparent: true, opacity: 0.18, roughness: 0.95 });
    for (let i = 0; i < 4; i++) {
      const stripe = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(3.2, 0.24)), stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.rotation.z = -0.18;
      stripe.position.set(2.8, 0.035, -1.2 + i * 0.56);
      this.scene.add(stripe);
    }
  }

  private buildConferenceTableAndProps(): void {
    const tableGroup = new THREE.Group();

    const oakTopMat = this.mat(0x9c6639, { roughness: 0.78 });
    const walnutTrimMat = this.mat(0x694022, { roughness: 0.82 });
    const blotterMat = this.mat(0x734828, { roughness: 0.9 });

    // Main table top (5.4 x 3.0, surface at y = 0.78)
    const tableTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(5.4, 0.12, 3.0)), oakTopMat);
    tableTop.position.set(0, TABLE_SURFACE_Y - 0.06, 0);
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    tableGroup.add(tableTop);

    // Beveled walnut apron rim
    const apron = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(5.52, 0.09, 3.12)), walnutTrimMat);
    apron.position.set(0, TABLE_SURFACE_Y - 0.12, 0);
    apron.castShadow = true;
    tableGroup.add(apron);

    // Center dark leather blotter runner
    const runner = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.9, 0.015, 0.78)), blotterMat);
    runner.position.set(0, TABLE_SURFACE_Y + 0.007, 0);
    runner.receiveShadow = true;
    tableGroup.add(runner);

    // 4 chunky legs + stretcher
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 0.7, 0.18));
    const legPositions: Array<[number, number]> = [
      [-2.25, -1.15],
      [2.25, -1.15],
      [-2.25, 1.15],
      [2.25, 1.15],
    ];
    legPositions.forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, walnutTrimMat);
      leg.position.set(lx, 0.35, lz);
      leg.castShadow = true;
      tableGroup.add(leg);
    });

    const stretcher = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.4, 0.08, 0.12)), walnutTrimMat);
    stretcher.position.set(0, 0.22, 0);
    tableGroup.add(stretcher);

    this.scene.add(tableGroup);

    // Center props: tiny gavel + stamp holder + scattered papers + sticky notes + mugs
    this.buildCenterTableProps();
  }

  private registerBounceProp(mesh: THREE.Object3D, baseY: number): void {
    this.bounceProps.push({
      mesh,
      baseY,
      velY: 0,
      baseRotZ: mesh.rotation.z,
      rotVelZ: 0,
    });
  }

  private buildCenterTableProps(): void {
    const paperMat = this.mat(0xfbf7ec, { roughness: 0.9 });
    const yellowNoteMat = this.mat(0xfde047, { roughness: 0.85 });
    const pinkNoteMat = this.mat(0xfca5a5, { roughness: 0.85 });
    const woodGavelMat = this.mat(0x522d16, { roughness: 0.72 });
    const brassMat = this.mat(0xd4a017, { roughness: 0.45, metalness: 0.35 });

    // Scattered central paper stacks
    const stackSpecs: Array<{ x: number; z: number; rot: number; sheets: number }> = [
      { x: -0.68, z: 0.08, rot: 0.18, sheets: 3 },
      { x: 0.76, z: -0.14, rot: -0.24, sheets: 4 },
      { x: 0.05, z: 0.22, rot: 0.07, sheets: 2 },
    ];
    stackSpecs.forEach((spec) => {
      const stack = new THREE.Group();
      for (let i = 0; i < spec.sheets; i++) {
        const sheet = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.36, 0.014, 0.26)), paperMat);
        sheet.position.y = i * 0.015;
        sheet.rotation.y = (i - 1) * 0.09;
        sheet.castShadow = true;
        stack.add(sheet);
      }
      stack.position.set(spec.x, TABLE_SURFACE_Y + 0.02, spec.z);
      stack.rotation.y = spec.rot;
      this.scene.add(stack);
      this.registerBounceProp(stack, TABLE_SURFACE_Y + 0.02);
    });

    // Sticky notes scattered near center
    const notes: Array<[number, number, number, THREE.MeshStandardMaterial]> = [
      [-0.28, -0.18, 0.25, yellowNoteMat],
      [0.36, 0.15, -0.35, yellowNoteMat],
      [-0.95, -0.08, 0.42, pinkNoteMat],
    ];
    notes.forEach(([nx, nz, nrot, nmat]) => {
      const note = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.14, 0.008, 0.14)), nmat);
      note.position.set(nx, TABLE_SURFACE_Y + 0.018, nz);
      note.rotation.y = nrot;
      this.scene.add(note);
      this.registerBounceProp(note, TABLE_SURFACE_Y + 0.018);
    });

    // Tiny wooden courtroom gavel + sound block in center
    const gavelGroup = new THREE.Group();
    const block = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.04, 10)), woodGavelMat);
    block.position.y = 0.02;
    gavelGroup.add(block);

    const handle = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.018, 0.02, 0.28, 8)), woodGavelMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0.02, 0.068, 0);
    gavelGroup.add(handle);

    const head = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.13, 10)), woodGavelMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(-0.08, 0.068, 0);
    gavelGroup.add(head);

    const band = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 10)), brassMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(-0.08, 0.068, 0);
    gavelGroup.add(band);

    gavelGroup.position.set(0.04, TABLE_SURFACE_Y + 0.014, -0.04);
    gavelGroup.rotation.y = 0.35;
    this.scene.add(gavelGroup);
    this.registerBounceProp(gavelGroup, TABLE_SURFACE_Y + 0.014);

    // Stamp holder beside gavel
    const holder = new THREE.Group();
    const hBase = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.15, 0.03, 0.11)), woodGavelMat);
    hBase.position.y = 0.015;
    holder.add(hBase);
    const pad = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.11, 0.022, 0.075)), this.mat(0x991b1b));
    pad.position.y = 0.038;
    holder.add(pad);
    holder.position.set(-0.26, TABLE_SURFACE_Y + 0.014, 0.04);
    holder.rotation.y = -0.22;
    this.scene.add(holder);
    this.registerBounceProp(holder, TABLE_SURFACE_Y + 0.014);

    // 3 Ceramic Coffee Mugs around table
    this.buildCoffeeMug(-1.12, TABLE_SURFACE_Y + 0.01, 0.25, 0xf5f5f4, true);
    this.buildCoffeeMug(1.08, TABLE_SURFACE_Y + 0.01, 0.18, 0xe7d4b5, true);
    this.buildCoffeeMug(0.45, TABLE_SURFACE_Y + 0.01, -0.32, 0xd97706, false);
  }

  private buildCoffeeMug(x: number, y: number, z: number, color: number, withSteam: boolean): void {
    const mugGroup = new THREE.Group();
    const mugMat = this.mat(color, { roughness: 0.55 });
    const coffeeMat = this.mat(0x2d180e, { roughness: 0.3 });

    const body = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.068, 0.058, 0.14, 10)), mugMat);
    body.position.y = 0.07;
    body.castShadow = true;
    mugGroup.add(body);

    const coffee = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.058, 0.058, 0.01, 10)), coffeeMat);
    coffee.position.y = 0.136;
    mugGroup.add(coffee);

    const handle = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.04, 0.012, 6, 10)), mugMat);
    handle.position.set(0.072, 0.075, 0);
    mugGroup.add(handle);

    mugGroup.position.set(x, y, z);
    mugGroup.rotation.y = x * 1.4;
    this.scene.add(mugGroup);
    this.registerBounceProp(mugGroup, y);

    if (withSteam) {
      const steamMat = this.mat(0xffffff, { transparent: true, opacity: 0.28, roughness: 1 });
      for (let i = 0; i < 2; i++) {
        const puff = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.028, 0)), steamMat);
        puff.position.set(x, y + 0.19 + i * 0.08, z);
        this.scene.add(puff);
        this.steamPuffs.push({
          mesh: puff,
          baseX: x,
          baseY: y + 0.18,
          baseZ: z,
          phase: i * 1.7 + x,
        });
      }
    }
  }

  private buildAllCharacters(): void {
    DEPARTMENT_ORDER.forEach((role, idx) => {
      const rig = this.createCharacterRig(role, idx);
      this.rigs.set(role, rig);
      this.scene.add(rig.seatRoot);
    });
  }

  private createCharacterRig(role: DepartmentRole, idx: number): CharacterRig {
    const palette = ROLE_COLORS[role];
    const seatRoot = new THREE.Group();

    // Swivel Office Chair (remains visible and rocks gently when seat is empty)
    const chairPivot = new THREE.Group();
    const chairMetalMat = this.mat(0x2d2a28, { roughness: 0.55, metalness: 0.35 });
    const chairLeatherMat = this.mat(0x4a3425, { roughness: 0.8 });

    const baseStem = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.05, 0.07, 0.42, 8)), chairMetalMat);
    baseStem.position.y = 0.21;
    chairPivot.add(baseStem);

    const seatCushion = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.68, 0.1, 0.64)), chairLeatherMat);
    seatCushion.position.y = 0.44;
    seatCushion.castShadow = true;
    chairPivot.add(seatCushion);

    const backrest = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.64, 0.66, 0.1)), chairLeatherMat);
    backrest.position.set(0, 0.82, -0.28);
    backrest.castShadow = true;
    chairPivot.add(backrest);

    seatRoot.add(chairPivot);

    // Character Actor Root (hidden when EMPTY_SEAT)
    const actorPivot = new THREE.Group();
    seatRoot.add(actorPivot);

    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.5, 0);
    actorPivot.add(torsoPivot);

    const suitMat = this.mat(palette.suit, { roughness: 0.82 });
    const accentMat = this.mat(palette.accent, { roughness: 0.72 });
    const shirtMat = this.mat(0xfaf7ef, { roughness: 0.84 });
    const skinMat = this.mat(palette.skin, { roughness: 0.78 });
    const hairMat = this.mat(palette.hair, { roughness: 0.86 });
    const inkMat = this.mat(0x1c1917, { roughness: 0.7 });
    const whiteMat = this.mat(0xffffff, { roughness: 0.4 });

    // Chubby pear-shaped torso
    const belly = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 0.62, 10)), suitMat);
    belly.position.y = 0.31;
    belly.castShadow = true;
    torsoPivot.add(belly);

    // Crisp white shirt collar triangle
    const collar = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.14, 0.2, 6)), shirtMat);
    collar.rotation.x = Math.PI;
    collar.position.set(0, 0.55, 0.22);
    torsoPivot.add(collar);

    // Role-specific torso details
    if (role === 'finance' || role === 'procurement') {
      const tie = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.08, 0.3, 0.04)),
        role === 'finance' ? accentMat : this.mat(0x7c2d12)
      );
      tie.position.set(0, 0.38, 0.31);
      torsoPivot.add(tie);
    }
    if (role === 'supplyChain') {
      // Twin reflective yellow vest stripes
      for (const sx of [-0.14, 0.14]) {
        const stripe = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 0.54, 0.04)), accentMat);
        stripe.position.set(sx, 0.31, 0.31);
        torsoPivot.add(stripe);
      }
    }

    // Head Group
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.72, 0.02);
    torsoPivot.add(headPivot);

    const headMesh = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.32, 1)), skinMat);
    headMesh.position.y = 0.24;
    headMesh.scale.set(1.04, 1.0, 0.98);
    headMesh.castShadow = true;
    headPivot.add(headMesh);

    // Cute rounded nose & ears
    const nose = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.055, 7, 6)), skinMat);
    nose.position.set(0, 0.22, 0.31);
    headPivot.add(nose);

    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.065, 6, 5)), skinMat);
      ear.position.set(side * 0.32, 0.23, 0);
      headPivot.add(ear);
    }

    // Big white cartoon eyeballs + tracking pupils
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.088, 10, 8));
    const pupilGeo = this.trackGeo(new THREE.SphereGeometry(0.042, 8, 6));

    const leftEyeWhite = new THREE.Mesh(eyeGeo, whiteMat);
    leftEyeWhite.position.set(-0.115, 0.28, 0.26);
    headPivot.add(leftEyeWhite);

    const rightEyeWhite = new THREE.Mesh(eyeGeo, whiteMat);
    rightEyeWhite.position.set(0.115, 0.28, 0.26);
    headPivot.add(rightEyeWhite);

    const leftPupil = new THREE.Mesh(pupilGeo, inkMat);
    leftPupil.position.set(0, 0, 0.068);
    leftEyeWhite.add(leftPupil);

    const rightPupil = new THREE.Mesh(pupilGeo, inkMat);
    rightPupil.position.set(0, 0, 0.068);
    rightEyeWhite.add(rightPupil);

    // Hinged floating eyebrows
    const browGeo = this.trackGeo(new THREE.BoxGeometry(0.13, 0.032, 0.04));
    const leftEyebrow = new THREE.Mesh(browGeo, hairMat);
    leftEyebrow.position.set(-0.115, 0.4, 0.3);
    headPivot.add(leftEyebrow);

    const rightEyebrow = new THREE.Mesh(browGeo, hairMat);
    rightEyebrow.position.set(0.115, 0.4, 0.3);
    headPivot.add(rightEyebrow);

    // Expressive mouth
    const mouthMesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.12, 0.032, 0.04)), inkMat);
    mouthMesh.position.set(0, 0.11, 0.295);
    headPivot.add(mouthMesh);

    // Role-specific Hair & Head Accessories
    if (role === 'finance') {
      // Slick cap + gold-rimmed round glasses
      const hair = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.325, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45)),
        hairMat
      );
      hair.position.set(0, 0.27, -0.02);
      headPivot.add(hair);

      const glassesMat = this.mat(0xd4a017, { roughness: 0.35, metalness: 0.5 });
      const lensL = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.095, 0.015, 6, 12)), glassesMat);
      lensL.position.set(-0.115, 0.28, 0.34);
      headPivot.add(lensL);

      const lensR = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.095, 0.015, 6, 12)), glassesMat);
      lensR.position.set(0.115, 0.28, 0.34);
      headPivot.add(lensR);

      const bridge = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.05, 0.018, 0.018)), glassesMat);
      bridge.position.set(0, 0.29, 0.34);
      headPivot.add(bridge);
    } else if (role === 'supplyChain') {
      // Spiky work hair
      for (let i = -2; i <= 2; i++) {
        const spike = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.08, 0.18, 5)), hairMat);
        spike.position.set(i * 0.075, 0.54, 0.03 - Math.abs(i) * 0.03);
        spike.rotation.z = -i * 0.16;
        headPivot.add(spike);
      }
    } else if (role === 'salesMarketing') {
      // Energetic hair tuft + chunky headset mic
      const tuft = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.15, 0.24, 6)), hairMat);
      tuft.position.set(0.03, 0.55, 0.08);
      tuft.rotation.x = 0.32;
      headPivot.add(tuft);

      const headsetMat = this.mat(0x1f2937, { roughness: 0.5, metalness: 0.25 });
      const earCup = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 8)), headsetMat);
      earCup.rotation.z = Math.PI / 2;
      earCup.position.set(0.35, 0.25, 0);
      headPivot.add(earCup);

      const boom = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.02, 0.02, 0.26)), headsetMat);
      boom.position.set(0.28, 0.14, 0.15);
      boom.rotation.y = -0.5;
      headPivot.add(boom);
    } else {
      // Procurement neat parted hair
      const cap = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.33, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.48)),
        hairMat
      );
      cap.position.set(0, 0.27, -0.02);
      headPivot.add(cap);
    }

    // 3D Light-Blue Sweat Drops (hidden unless PANIC_SWEAT)
    const sweatMat = this.mat(0x7dd3fc, { roughness: 0.3, transparent: true, opacity: 0.92 });
    const sweatDrops: SweatDrop[] = [];
    for (const side of [-1, 1] as const) {
      const drop = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.032, 0.085, 6)), sweatMat);
      drop.position.set(side * 0.36, 0.36, 0.14);
      drop.visible = false;
      headPivot.add(drop);
      sweatDrops.push({ mesh: drop, side, phase: side === -1 ? 0 : Math.PI });
    }

    // Stubby Expressive Arms + Hands
    const armMat = role === 'supplyChain' || role === 'procurement' ? shirtMat : suitMat;
    const armGeo = this.trackGeo(new THREE.CylinderGeometry(0.075, 0.068, 0.42, 8));
    const handGeo = this.trackGeo(new THREE.SphereGeometry(0.085, 8, 6));

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.34, 0.5, 0.04);
    const leftArm = new THREE.Mesh(armGeo, armMat);
    leftArm.position.set(0, -0.18, 0.14);
    leftArm.rotation.x = -0.78;
    leftArm.castShadow = true;
    leftArmPivot.add(leftArm);
    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.set(0, -0.31, 0.32);
    leftArmPivot.add(leftHand);
    torsoPivot.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.34, 0.5, 0.04);
    const rightArm = new THREE.Mesh(armGeo, armMat);
    rightArm.position.set(0, -0.18, 0.14);
    rightArm.rotation.x = -0.78;
    rightArm.castShadow = true;
    rightArmPivot.add(rightArm);
    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.set(0, -0.31, 0.32);
    rightArmPivot.add(rightHand);
    torsoPivot.add(rightArmPivot);

    // Chunky Wooden Rubber Stamp in Right Hand (visible during STAMP_APPROVE)
    const stampMesh = new THREE.Group();
    const stampHandle = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.032, 0.022, 0.13, 8)),
      this.mat(0x7c2d12)
    );
    stampHandle.position.y = 0.07;
    stampMesh.add(stampHandle);
    const stampBase = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.11, 0.035, 0.08)),
      this.mat(0x16a34a)
    );
    stampMesh.add(stampBase);
    stampMesh.position.set(0, -0.32, 0.38);
    stampMesh.visible = false;
    rightArmPivot.add(stampMesh);

    // Desk Papers + Role Desk Prop sitting on table in front of seat
    const deskPapers = new THREE.Group();
    const p1 = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.38, 0.014, 0.28)),
      this.mat(0xfffdf7)
    );
    p1.position.set(0, TABLE_SURFACE_Y + 0.009, 0.62);
    p1.rotation.y = 0.06;
    deskPapers.add(p1);
    const p2 = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.34, 0.012, 0.25)),
      this.mat(0xf5efe2)
    );
    p2.position.set(0.04, TABLE_SURFACE_Y + 0.02, 0.61);
    p2.rotation.y = -0.1;
    deskPapers.add(p2);
    seatRoot.add(deskPapers);

    this.addRoleDeskProp(role, seatRoot);

    // Floating HTML anchor above character's head
    const anchorTarget = new THREE.Object3D();
    anchorTarget.position.set(0, 1.78, 0);
    actorPivot.add(anchorTarget);

    return {
      role,
      seatRoot,
      chairPivot,
      actorPivot,
      torsoPivot,
      headPivot,
      leftArmPivot,
      rightArmPivot,
      leftEyeWhite,
      rightEyeWhite,
      leftPupil,
      rightPupil,
      leftEyebrow,
      rightEyebrow,
      mouthMesh,
      stampMesh,
      deskPapers,
      sweatDrops,
      anchorTarget,
      state: 'IDLE',
      connected: true,
      approved: false,
      oneShotAnim: null,
      oneShotTimer: 0,
      oneShotDuration: 0,
      slamImpulseDone: false,
      dropOffsetY: 0,
      dropVelY: 0,
      squash: 1,
      blinkTimer: 0,
      nextBlinkAt: 1.4 + idx * 0.7,
      headLookYaw: 0,
      headLookPitch: 0,
      pupilOffsetX: 0,
      pupilOffsetY: 0,
      phaseSeed: idx * 1.55,
    };
  }

  private addRoleDeskProp(role: DepartmentRole, seatRoot: THREE.Group): void {
    const propGroup = new THREE.Group();
    if (role === 'finance') {
      // Thick desk calculator
      const calcBody = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.2, 0.045, 0.25)),
        this.mat(0x374151)
      );
      calcBody.rotation.x = 0.14;
      propGroup.add(calcBody);
      const lcd = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.15, 0.01, 0.06)),
        this.mat(0xa7f3d0)
      );
      lcd.position.set(0, 0.025, -0.065);
      lcd.rotation.x = 0.14;
      propGroup.add(lcd);
      propGroup.position.set(0.32, TABLE_SURFACE_Y + 0.025, 0.62);
      propGroup.rotation.y = -0.2;
    } else if (role === 'supplyChain') {
      // Mini white safety helmet + chunky walkie-talkie
      const helmet = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5)),
        this.mat(0xfafaf9)
      );
      helmet.position.set(-0.34, 0.01, 0.62);
      propGroup.add(helmet);
      const brim = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.135, 0.135, 0.016, 10)),
        this.mat(0xfafaf9)
      );
      brim.position.set(-0.34, 0.01, 0.62);
      propGroup.add(brim);

      const radio = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.075, 0.15, 0.05)),
        this.mat(0x1f2937)
      );
      radio.position.set(0.32, 0.075, 0.62);
      radio.rotation.z = 0.18;
      propGroup.add(radio);
      const antenna = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.12, 6)),
        this.mat(0x111827)
      );
      antenna.position.set(0.3, 0.19, 0.62);
      propGroup.add(antenna);
      propGroup.position.set(0, TABLE_SURFACE_Y + 0.005, 0);
    } else if (role === 'salesMarketing') {
      // Tall iced-coffee cup with straw
      const cup = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.068, 0.05, 0.19, 10)),
        this.mat(0xd99b66, { transparent: true, opacity: 0.9 })
      );
      cup.position.y = 0.095;
      propGroup.add(cup);
      const lid = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.068, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5)),
        this.mat(0xfafaf9)
      );
      lid.position.y = 0.185;
      propGroup.add(lid);
      const straw = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.14, 6)),
        this.mat(0x16a34a)
      );
      straw.position.set(0.015, 0.25, 0);
      straw.rotation.z = -0.2;
      propGroup.add(straw);
      propGroup.position.set(-0.34, TABLE_SURFACE_Y + 0.005, 0.62);
    } else {
      // Procurement clipboard + brass seal
      const board = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.24, 0.018, 0.31)),
        this.mat(0x7c4a22)
      );
      board.position.set(0.34, 0.01, 0.62);
      board.rotation.y = 0.26;
      propGroup.add(board);
      const clip = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.09, 0.024, 0.04)),
        this.mat(0x9ca3af, { metalness: 0.4 })
      );
      clip.position.set(0.37, 0.022, 0.49);
      clip.rotation.y = 0.26;
      propGroup.add(clip);

      const seal = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.042, 0.048, 0.095, 10)),
        this.mat(0xd4a017, { metalness: 0.4, roughness: 0.4 })
      );
      seal.position.set(-0.32, 0.048, 0.62);
      propGroup.add(seal);
      propGroup.position.set(0, TABLE_SURFACE_Y + 0.005, 0);
    }
    seatRoot.add(propGroup);
  }

  private applySeatPlacements(): void {
    if (this.mode === 'player') {
      const others = DEPARTMENT_ORDER.filter((r) => r !== this.myRole);
      others.forEach((role, i) => {
        const rig = this.rigs.get(role);
        const slot = PLAYER_ACROSS_SLOTS[i];
        if (!rig || !slot) return;
        rig.seatRoot.position.copy(slot.pos);
        rig.seatRoot.rotation.y = slot.rotY;
        rig.seatRoot.visible = true;
      });
      const selfRig = this.rigs.get(this.myRole);
      if (selfRig) {
        selfRig.seatRoot.position.copy(PLAYER_SELF_SLOT.pos);
        selfRig.seatRoot.rotation.y = PLAYER_SELF_SLOT.rotY;
        selfRig.seatRoot.visible = false;
      }
    } else {
      DEPARTMENT_ORDER.forEach((role) => {
        const rig = this.rigs.get(role);
        const slot = GM_ROLE_SLOTS[role];
        if (!rig || !slot) return;
        rig.seatRoot.position.copy(slot.pos);
        rig.seatRoot.rotation.y = slot.rotY;
        rig.seatRoot.visible = true;
      });
    }
  }

  public setMyRole(role: DepartmentRole, animateSwing = true): void {
    if (this.myRole === role) return;
    if (this.mode !== 'player' || !animateSwing) {
      this.myRole = role;
      this.applySeatPlacements();
      return;
    }
    this.pendingRole = role;
    this.swingActive = true;
    this.swingElapsed = 0;
    this.swingSwapped = false;
  }

  public syncState(params: {
    characters: BoardroomCharacterInput[];
    culpritRoles?: DepartmentRole[];
    crisisMode?: boolean;
  }): void {
    this.crisisMode = Boolean(params.crisisMode);
    this.culpritRoles.clear();
    if (params.culpritRoles) {
      for (const r of params.culpritRoles) {
        this.culpritRoles.add(r);
      }
    }

    for (const input of params.characters) {
      const rig = this.rigs.get(input.role);
      if (!rig) continue;

      const wasEmpty = rig.state === 'EMPTY_SEAT' || !rig.connected;
      const nowActive = input.connected && input.state !== 'EMPTY_SEAT';
      if (wasEmpty && nowActive) {
        // Spring drop-in bounce when a player joins an empty seat
        rig.dropOffsetY = 2.4;
        rig.dropVelY = 0;
        rig.squash = 1.15;
      }

      rig.connected = input.connected;
      rig.approved = input.approved;
      rig.state = input.connected ? input.state : 'EMPTY_SEAT';
    }
  }

  public triggerCameraShake(intensity = 0.14): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  public triggerOneShot(
    role: DepartmentRole,
    anim: 'TABLE_SLAM' | 'STAMP_APPROVE' | 'WRITING' | 'CELEBRATE',
    durationMs = 1100
  ): void {
    const rig = this.rigs.get(role);
    if (!rig) return;
    rig.oneShotAnim = anim;
    rig.oneShotTimer = 0;
    rig.oneShotDuration = durationMs / 1000;
    rig.slamImpulseDone = false;
  }

  private triggerTablePropHop(origin: THREE.Vector3): void {
    for (const prop of this.bounceProps) {
      const dist = prop.mesh.position.distanceTo(origin);
      const factor = Math.max(0.35, 1 - dist / 4.5);
      prop.velY = Math.max(prop.velY, (1.15 + Math.random() * 0.6) * factor);
      prop.rotVelZ = (Math.random() - 0.5) * 4.5 * factor;
    }
    this.triggerCameraShake(0.14);
  }

  private applyBaseCamera(dt: number): void {
    if (this.mode === 'player') {
      if (this.swingActive) {
        this.swingElapsed += dt;
        const duration = 0.65;
        const t = Math.min(1, this.swingElapsed / duration);
        if (t >= 0.45 && !this.swingSwapped && this.pendingRole) {
          this.swingSwapped = true;
          this.myRole = this.pendingRole;
          this.pendingRole = null;
          this.applySeatPlacements();
          // Bounce incoming seat characters slightly
          for (const rig of this.rigs.values()) {
            if (rig.seatRoot.visible && rig.state !== 'EMPTY_SEAT') {
              rig.dropOffsetY = 0.35;
              rig.dropVelY = 0;
            }
          }
        }
        // Smooth curved horizontal arc across front of desk
        const arc = Math.sin(t * Math.PI);
        const camX = arc * 2.15 + this.pointerX * 0.08;
        const camY = 1.85 + arc * 0.32 - this.pointerY * 0.04;
        const camZ = 2.35 - arc * 0.72;
        this.camera.position.set(camX, camY, camZ);
        this.camera.lookAt(0, 1.05, -0.3);
        if (t >= 1) {
          this.swingActive = false;
        }
      } else {
        this.camera.position.set(
          this.pointerX * 0.09,
          1.85 - this.pointerY * 0.045,
          2.35
        );
        this.camera.lookAt(0, 1.05, -0.3);
      }
    } else if (this.mode === 'gm') {
      this.orbitAngle += dt * 0.14;
      const radius = 5.05;
      this.camera.position.set(
        Math.sin(this.orbitAngle) * radius,
        2.75 + Math.sin(this.orbitAngle * 2) * 0.15,
        Math.cos(this.orbitAngle) * radius
      );
      this.camera.lookAt(0, 0.92, 0);
    } else {
      // Entry screen: gentle warm sunlit pan around the conference table
      this.orbitAngle += dt * 0.11;
      const radius = 4.75;
      this.camera.position.set(
        Math.sin(this.orbitAngle) * radius,
        2.28 + Math.sin(this.orbitAngle * 1.5) * 0.14,
        Math.cos(this.orbitAngle) * radius
      );
      this.camera.lookAt(0, 0.88, -0.15);
    }

    // Apply decaying camera shake impulse
    if (this.shakeIntensity > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.85;
      this.shakeIntensity *= Math.pow(0.015, dt);
    } else {
      this.shakeIntensity = 0;
    }
  }

  private updatePropsAndLighting(dt: number): void {
    // Bounce physics for tabletop mugs, papers, gavel
    for (const prop of this.bounceProps) {
      if (prop.velY !== 0 || prop.mesh.position.y > prop.baseY + 0.0005) {
        prop.velY -= 14.0 * dt;
        prop.mesh.position.y += prop.velY * dt;
        prop.mesh.rotation.z += prop.rotVelZ * dt;
        if (prop.mesh.position.y <= prop.baseY) {
          prop.mesh.position.y = prop.baseY;
          if (Math.abs(prop.velY) > 0.45) {
            prop.velY = -prop.velY * 0.3;
          } else {
            prop.velY = 0;
          }
          prop.rotVelZ *= 0.4;
          prop.mesh.rotation.z = prop.baseRotZ;
        }
      }
    }

    // Floating coffee mug steam puffs
    for (const puff of this.steamPuffs) {
      const cycle = (this.elapsedSec * 0.55 + puff.phase) % 1;
      puff.mesh.position.y = puff.baseY + cycle * 0.28;
      puff.mesh.position.x = puff.baseX + Math.sin(this.elapsedSec * 2 + puff.phase) * 0.025;
      const scale = 0.6 + cycle * 0.8;
      puff.mesh.scale.setScalar(scale);
      const mat = puff.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = (1 - cycle) * 0.3;
    }

    // Subtle warm/crisis pendant lighting shift
    const targetColor = this.crisisMode ? 0xff7b54 : 0xffba68;
    this.tmpVecA.set(
      ((targetColor >> 16) & 255) / 255,
      ((targetColor >> 8) & 255) / 255,
      (targetColor & 255) / 255
    );
    this.pendantLight.color.lerp(
      new THREE.Color(this.tmpVecA.x, this.tmpVecA.y, this.tmpVecA.z),
      Math.min(1, dt * 3)
    );
    this.pendantLight.intensity = this.crisisMode
      ? 1.55 + Math.sin(this.elapsedSec * 5.5) * 0.22
      : 1.48;
  }

  private updateCharacters(dt: number): void {
    const firstCulpritRole = this.culpritRoles.values().next().value as DepartmentRole | undefined;
    let culpritWorldHead: THREE.Vector3 | null = null;
    if (firstCulpritRole) {
      const cRig = this.rigs.get(firstCulpritRole);
      if (cRig && cRig.seatRoot.visible && cRig.connected) {
        cRig.headPivot.getWorldPosition(this.tmpVecB);
        culpritWorldHead = this.tmpVecB;
      }
    }

    for (const rig of this.rigs.values()) {
      // Handle one-shot override timers
      if (rig.oneShotAnim) {
        rig.oneShotTimer += dt;
        if (rig.oneShotTimer >= rig.oneShotDuration) {
          rig.oneShotAnim = null;
          rig.oneShotTimer = 0;
        }
      }

      const effectiveState: CharacterAnimState =
        rig.state === 'EMPTY_SEAT' || !rig.connected
          ? 'EMPTY_SEAT'
          : (rig.oneShotAnim ?? rig.state);

      if (effectiveState === 'EMPTY_SEAT') {
        rig.actorPivot.visible = false;
        rig.chairPivot.rotation.y = Math.sin(this.elapsedSec * 1.1 + rig.phaseSeed) * 0.08;
        rig.chairPivot.rotation.z = Math.sin(this.elapsedSec * 0.8 + rig.phaseSeed) * 0.02;
        continue;
      }

      rig.actorPivot.visible = true;
      rig.chairPivot.rotation.y *= Math.pow(0.05, dt);
      rig.chairPivot.rotation.z *= Math.pow(0.05, dt);

      // Spring drop-in physics on seat join
      if (rig.dropOffsetY > 0.002 || Math.abs(rig.dropVelY) > 0.002) {
        rig.dropVelY -= 26 * dt;
        rig.dropOffsetY += rig.dropVelY * dt;
        if (rig.dropOffsetY <= 0) {
          rig.dropOffsetY = 0;
          if (Math.abs(rig.dropVelY) > 1.2) {
            rig.dropVelY = -rig.dropVelY * 0.34;
            rig.squash = 0.82;
          } else {
            rig.dropVelY = 0;
          }
        }
      }
      rig.squash += (1 - rig.squash) * Math.min(1, dt * 10);
      rig.actorPivot.position.y = rig.dropOffsetY;
      const invSqrt = 1 / Math.sqrt(Math.max(0.65, rig.squash));
      rig.actorPivot.scale.set(invSqrt, rig.squash, invSqrt);

      // Blinking
      rig.blinkTimer += dt;
      let eyeScaleY = 1;
      if (rig.blinkTimer >= rig.nextBlinkAt) {
        const blinkElapsed = rig.blinkTimer - rig.nextBlinkAt;
        if (blinkElapsed < 0.13) {
          eyeScaleY = 0.12;
        } else {
          rig.blinkTimer = 0;
          rig.nextBlinkAt = 2.4 + Math.random() * 2.8;
        }
      }

      // Defaults for frame interpolation
      let torsoRotX = 0;
      let torsoPosY = 0.5 + Math.sin(this.elapsedSec * 2.1 + rig.phaseSeed) * 0.014;
      let leftArmRotX = 0;
      let rightArmRotX = 0;
      let leftArmRotZ = 0;
      let rightArmRotZ = 0;
      let targetYaw = Math.sin(this.elapsedSec * 0.7 + rig.phaseSeed) * 0.09;
      let targetPitch = 0;
      let browRotZ = 0;
      let browOffsetY = 0;
      let mouthScaleY = 1;
      let mouthScaleX = 1;
      let eyeScaleAll = 1;
      let showStamp = false;
      let showSweat = false;
      let targetPupilX = 0;
      let targetPupilY = 0;

      // Subtle camera gaze tracking in player mode
      if (this.mode === 'player') {
        targetPupilX = THREE.MathUtils.clamp(this.pointerX * 0.016, -0.02, 0.02);
        targetPupilY = THREE.MathUtils.clamp(-this.pointerY * 0.014, -0.018, 0.018);
      }

      if (effectiveState === 'WRITING') {
        torsoRotX = 0.28;
        const scribble = Math.sin(this.elapsedSec * 19 + rig.phaseSeed);
        leftArmRotX = -0.2 + scribble * 0.18;
        rightArmRotX = -0.28 - scribble * 0.25;
        targetPitch = 0.26;
        targetPupilY = -0.022;
        browOffsetY = -0.01;
        rig.deskPapers.rotation.z = scribble * 0.03;
      } else {
        rig.deskPapers.rotation.z *= Math.pow(0.05, dt);
      }

      if (effectiveState === 'TABLE_SLAM') {
        const progress = rig.oneShotAnim === 'TABLE_SLAM'
          ? Math.min(1, rig.oneShotTimer / Math.max(0.1, rig.oneShotDuration))
          : (this.elapsedSec * 1.4) % 1;

        if (progress < 0.28) {
          // Wind up both stubby fists high
          const raise = progress / 0.28;
          torsoRotX = -0.18 * raise;
          leftArmRotX = -1.35 * raise;
          rightArmRotX = -1.35 * raise;
        } else if (progress < 0.45) {
          // SLAM downward onto table!
          const down = (progress - 0.28) / 0.17;
          torsoRotX = -0.18 + 0.56 * down;
          leftArmRotX = -1.35 + 1.65 * down;
          rightArmRotX = -1.35 + 1.65 * down;
          if (!rig.slamImpulseDone && down > 0.7) {
            rig.slamImpulseDone = true;
            rig.seatRoot.getWorldPosition(this.tmpVecC);
            this.triggerTablePropHop(this.tmpVecC);
          }
        } else {
          // Hold angry shout
          const settle = (progress - 0.45) / 0.55;
          torsoRotX = 0.34 * (1 - settle * 0.65);
          leftArmRotX = 0.22 * (1 - settle * 0.5);
          rightArmRotX = 0.22 * (1 - settle * 0.5);
        }
        browRotZ = 0.36;
        browOffsetY = -0.025;
        mouthScaleY = 2.6;
        mouthScaleX = 1.25;
        eyeScaleAll = 1.15;
      } else if (effectiveState === 'PANIC_SWEAT') {
        showSweat = true;
        torsoPosY = 0.46 + Math.sin(this.elapsedSec * 22 + rig.phaseSeed) * 0.008;
        torsoRotX = 0.09;
        targetYaw = Math.sin(this.elapsedSec * 13 + rig.phaseSeed) * 0.12;
        browRotZ = -0.32; // Worried upward inner brows
        browOffsetY = 0.032;
        eyeScaleAll = 1.24;
        mouthScaleY = 2.1;
        mouthScaleX = 0.72;
        leftArmRotX = -0.35 + Math.sin(this.elapsedSec * 15) * 0.08;
        rightArmRotX = -0.35 - Math.sin(this.elapsedSec * 15) * 0.08;
      } else if (effectiveState === 'STAMP_APPROVE') {
        showStamp = true;
        const p = rig.oneShotAnim === 'STAMP_APPROVE'
          ? Math.min(1, rig.oneShotTimer / Math.max(0.1, rig.oneShotDuration))
          : 0.55;
        if (p < 0.35) {
          const lift = p / 0.35;
          rightArmRotX = -1.25 * lift;
        } else if (p < 0.55) {
          const down = (p - 0.35) / 0.2;
          rightArmRotX = -1.25 + 1.5 * down;
          torsoRotX = 0.18 * down;
        } else {
          rightArmRotX = 0.18;
          torsoRotX = 0.08;
        }
        browOffsetY = 0.022;
        mouthScaleX = 1.35;
      } else if (effectiveState === 'CELEBRATE') {
        const bounce = Math.abs(Math.sin(this.elapsedSec * 6.5 + rig.phaseSeed));
        torsoPosY = 0.5 + bounce * 0.09;
        leftArmRotX = -1.35 + Math.sin(this.elapsedSec * 9 + rig.phaseSeed) * 0.35;
        rightArmRotX = -1.35 - Math.sin(this.elapsedSec * 9 + rig.phaseSeed) * 0.35;
        leftArmRotZ = 0.32;
        rightArmRotZ = -0.32;
        browOffsetY = 0.03;
        mouthScaleX = 1.5;
        mouthScaleY = 1.65;
      }

      // Teammates stare directly at the culprit when someone is panicking!
      if (culpritWorldHead && !this.culpritRoles.has(rig.role) && effectiveState === 'IDLE') {
        rig.headPivot.getWorldPosition(this.tmpVecC);
        const dx = culpritWorldHead.x - this.tmpVecC.x;
        const dz = culpritWorldHead.z - this.tmpVecC.z;
        const worldTargetYaw = Math.atan2(dx, dz);
        const seatYaw = rig.seatRoot.rotation.y;
        let relYaw = worldTargetYaw - seatYaw;
        while (relYaw > Math.PI) relYaw -= Math.PI * 2;
        while (relYaw < -Math.PI) relYaw += Math.PI * 2;
        targetYaw = THREE.MathUtils.clamp(relYaw, -0.85, 0.85);
        targetPupilX = THREE.MathUtils.clamp(relYaw * 0.04, -0.026, 0.026);
        browRotZ = 0.18; // Judgmental stare!
      }

      // Smoothly interpolate rig joints
      const lerpAlpha = Math.min(1, dt * 11);
      rig.torsoPivot.position.y = THREE.MathUtils.lerp(rig.torsoPivot.position.y, torsoPosY, lerpAlpha);
      rig.torsoPivot.rotation.x = THREE.MathUtils.lerp(rig.torsoPivot.rotation.x, torsoRotX, lerpAlpha);
      rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.x, leftArmRotX, lerpAlpha);
      rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.x, rightArmRotX, lerpAlpha);
      rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.z, leftArmRotZ, lerpAlpha);
      rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.z, rightArmRotZ, lerpAlpha);

      rig.headLookYaw = THREE.MathUtils.lerp(rig.headLookYaw, targetYaw, lerpAlpha);
      rig.headLookPitch = THREE.MathUtils.lerp(rig.headLookPitch, targetPitch, lerpAlpha);
      rig.headPivot.rotation.y = rig.headLookYaw;
      rig.headPivot.rotation.x = rig.headLookPitch;

      rig.pupilOffsetX = THREE.MathUtils.lerp(rig.pupilOffsetX, targetPupilX, lerpAlpha);
      rig.pupilOffsetY = THREE.MathUtils.lerp(rig.pupilOffsetY, targetPupilY, lerpAlpha);
      rig.leftPupil.position.set(rig.pupilOffsetX, rig.pupilOffsetY, 0.068);
      rig.rightPupil.position.set(rig.pupilOffsetX, rig.pupilOffsetY, 0.068);

      rig.leftEyeWhite.scale.set(eyeScaleAll, eyeScaleAll * eyeScaleY, eyeScaleAll);
      rig.rightEyeWhite.scale.set(eyeScaleAll, eyeScaleAll * eyeScaleY, eyeScaleAll);

      rig.leftEyebrow.rotation.z = THREE.MathUtils.lerp(rig.leftEyebrow.rotation.z, -browRotZ, lerpAlpha);
      rig.rightEyebrow.rotation.z = THREE.MathUtils.lerp(rig.rightEyebrow.rotation.z, browRotZ, lerpAlpha);
      rig.leftEyebrow.position.y = THREE.MathUtils.lerp(rig.leftEyebrow.position.y, 0.4 + browOffsetY, lerpAlpha);
      rig.rightEyebrow.position.y = THREE.MathUtils.lerp(rig.rightEyebrow.position.y, 0.4 + browOffsetY, lerpAlpha);

      rig.mouthMesh.scale.set(
        THREE.MathUtils.lerp(rig.mouthMesh.scale.x, mouthScaleX, lerpAlpha),
        THREE.MathUtils.lerp(rig.mouthMesh.scale.y, mouthScaleY, lerpAlpha),
        1
      );

      rig.stampMesh.visible = showStamp;

      for (const drop of rig.sweatDrops) {
        drop.mesh.visible = showSweat;
        if (showSweat) {
          const cycle = (this.elapsedSec * 2.2 + drop.phase) % 1;
          drop.mesh.position.set(
            drop.side * (0.35 + cycle * 0.08),
            0.39 - cycle * 0.16,
            0.16
          );
        }
      }
    }
  }

  private emitProjectedAnchors(): void {
    if (!this.onAnchorsUpdate) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    this.tmpAnchorResults.length = 0;

    for (const role of DEPARTMENT_ORDER) {
      const rig = this.rigs.get(role);
      if (!rig || !rig.seatRoot.visible || !rig.actorPivot.visible) {
        this.tmpAnchorResults.push({ role, x: 0, y: 0, visible: false, inView: false });
        continue;
      }

      rig.anchorTarget.getWorldPosition(this.tmpVecA);
      this.tmpVecA.project(this.camera);

      const inFront = this.tmpVecA.z >= -1 && this.tmpVecA.z <= 1;
      const x = (this.tmpVecA.x * 0.5 + 0.5) * width;
      const y = (-this.tmpVecA.y * 0.5 + 0.5) * height;
      const inView = inFront && x >= -40 && x <= width + 40 && y >= -40 && y <= height + 40;

      this.tmpAnchorResults.push({ role, x, y, visible: true, inView });
    }

    this.onAnchorsUpdate(this.tmpAnchorResults);
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    this.elapsedSec += dt;

    this.applyBaseCamera(dt);
    this.updatePropsAndLighting(dt);
    this.updateCharacters(dt);
    this.renderer.render(this.scene, this.camera);
    this.emitProjectedAnchors();

    this.rafId = window.requestAnimationFrame(this.loop);
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    window.removeEventListener('pointermove', this.handlePointerMoveBound);

    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
