import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAREER_CATALOG,
  CAREER_LIST,
  pickCareerSurpriseMessage,
  pickRandomCareer,
  type CareerId,
  type LiveActivitySource,
} from '../shared/catalog';
import { soundSynth } from './audio';
import {
  pickRandomNpcProfile,
  createDummyAvatarDataUrl,
  sanitizeAvatarUrl,
} from './avatars';
import {
  buildCareerHallScene,
  createSurpriseBalloonGroup,
  createVisitorMesh,
  type ArticulatedCharacter,
  type CareerHallSceneRefs,
} from './models';
import {
  JUMP_SPOTS,
  NPC_HALL_SPOTS,
  WAYPOINTS,
  findNearestWaypointId,
  findWaypointPath,
  getFloorHeightAt,
  type WaypointNode,
} from './navigation';
import { createHallTextures } from './textures';

export interface LiveVisitorRequest {
  id: string;
  username: string;
  nickname: string;
  avatarUrl?: string;
  source: LiveActivitySource;
  isVip: boolean;
  giftName?: string;
  commentText?: string;
}

export interface ProjectedLabel {
  id: string;
  xPct: number;
  yPct: number;
  title: string;
  subtitle?: string;
  surpriseCareerId?: CareerId;
  isSurpriseBalloon?: boolean;
  avatarUrl?: string;
  seed?: number;
  accentHex: string;
  isVip?: boolean;
  isNpc?: boolean;
}

export interface CareerCounts {
  pengusaha: number;
  karyawan: number;
  pns: number;
}

export interface EngineHudSnapshot {
  totalEntered: number;
  visitorCount: number;
  counts: CareerCounts;
  lastHighlight: string;
}

export interface CareerCompletedEvent {
  id: string;
  username: string;
  nickname: string;
  avatarUrl: string;
  seed: number;
  careerId: CareerId;
  careerName: string;
  surpriseMessage: string;
  isVip: boolean;
}

interface VisitorActor {
  id: string;
  username: string;
  nickname: string;
  avatarUrl: string;
  isVip: boolean;
  isNpc: boolean;
  npcSlotIndex: number;
  seed: number;
  mesh: ArticulatedCharacter;
  state:
    | 'entering'
    | 'jumping'
    | 'walking_to_corridor'
    | 'celebrating'
    | 'exiting'
    | 'npc_stroll'
    | 'npc_idle'
    | 'npc_entering_corridor';
  path: WaypointNode[];
  targetFaceDir?: [number, number];
  jitterX: number;
  jitterZ: number;
  jumpElapsed: number;
  jumpDuration: number;
  lastJumpBeepIndex: number;
  assignedCareer?: CareerId;
  surpriseMessage?: string;
  waitTimer: number;
  walkPhase: number;
  speechText?: string;
  speechTimer: number;
  isSurpriseBalloon: boolean;
  hasEmittedCard: boolean;
}

interface FloatingBalloon {
  group: THREE.Group;
  velY: number;
  swayPhase: number;
  swayAmp: number;
  baseX: number;
  baseZ: number;
  life: number;
  maxLife: number;
}

interface ConfettiParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  spin: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _projVec = new THREE.Vector3();

const MAX_ACTIVE_ACTORS = 22;
const LIKE_USER_COOLDOWN_MS = 15000;

const BALLOON_PALETTE: Array<{ color: number; isGold: boolean }> = [
  { color: 0xfacc15, isGold: true },
  { color: 0x38bdf8, isGold: false },
  { color: 0xf43f5e, isGold: false },
  { color: 0x10b981, isGold: false },
  { color: 0xa855f7, isGold: false },
  { color: 0xf97316, isGold: false },
];

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CareerHallGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;

  private textures: ReturnType<typeof createHallTextures>;
  private hallRefs: CareerHallSceneRefs;

  private visitors: VisitorActor[] = [];
  private activeBalloons: FloatingBalloon[] = [];
  private balloonPool: THREE.Group[] = [];
  private activeConfetti: ConfettiParticle[] = [];
  private confettiPool: ConfettiParticle[] = [];

  private corridorFlash: Record<CareerId, number> = {
    pengusaha: 0,
    karyawan: 0,
    pns: 0,
  };

  private cameraZoom = 1.0;
  private targetCameraZoom = 1.0;
  private cameraShake = 0;

  private careerCounts: CareerCounts = { pengusaha: 0, karyawan: 0, pns: 0 };
  private totalEntered = 0;
  private lastHighlight = 'Siap menyambut pengunjung live!';
  private actorSeq = 0;
  private hudSyncTimer = 0;
  private npcRespawnTimer = 0.6;
  private likeCooldownByUser = new Map<string, number>();

  private onHudUpdate: (snapshot: EngineHudSnapshot) => void;
  private onLabelsUpdate: (labels: ProjectedLabel[]) => void;
  private onCareerCompleted?: (event: CareerCompletedEvent) => void;

  private resizeObserver: ResizeObserver;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    callbacks: {
      onHudUpdate: (snapshot: EngineHudSnapshot) => void;
      onLabelsUpdate: (labels: ProjectedLabel[]) => void;
      onCareerCompleted?: (event: CareerCompletedEvent) => void;
    },
  ) {
    this.container = container;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onLabelsUpdate = callbacks.onLabelsUpdate;
    this.onCareerCompleted = callbacks.onCareerCompleted;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    };
    this.onContextRestoredBound = () => {
      if (!this.disposed) this.tick();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    // Rich Luxury Obsidian-Navy Atmosphere (High contrast against colorful characters)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1220);
    this.scene.fog = new THREE.FogExp2(0x0c1220, 0.012);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Non-Isometric Perspective Camera placing the 3 elevated corridors in the upper portrait view
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 120);
    this.camera.position.set(0, 6.2, 17.5);
    this.camera.lookAt(0, 1.55, 0.2);

    // Luxury 3-point warm gold + cool rim studio lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5d6, 1.65);
    keyLight.position.set(8, 17, 14);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 48;
    keyLight.shadow.camera.left = -11;
    keyLight.shadow.camera.right = 11;
    keyLight.shadow.camera.top = 11;
    keyLight.shadow.camera.bottom = -11;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.8);
    rimLight.position.set(-10, 12, -10);
    this.scene.add(rimLight);

    const warmChandelierFill = new THREE.PointLight(0xfef08a, 1.4, 22, 1.2);
    warmChandelierFill.position.set(0, 5.8, 3.8);
    this.scene.add(warmChandelierFill);

    // Procedural Textures & 3D Luxury Career Hall
    this.textures = createHallTextures(this.renderer.capabilities.getMaxAnisotropy());
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!this.disposed) this.textures.refreshFonts();
      });
    }
    this.hallRefs = buildCareerHallScene(this.textures, this.isSoftwareGl);
    this.scene.add(this.hallRefs.hallGroup);

    this.initBalloonAndConfettiPools();

    // Maintain 3 NPCs with Unsplash profile photos
    for (let i = 0; i < 3; i++) {
      this.spawnFixedNpc(i);
    }

    this.handleResize();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock.start();
    this.tick();
  }

  private initBalloonAndConfettiPools(): void {
    for (let i = 0; i < 36; i++) {
      const palette = BALLOON_PALETTE[i % BALLOON_PALETTE.length];
      const balloon = createSurpriseBalloonGroup(
        palette.color,
        palette.isGold,
        this.hallRefs.disposables,
      );
      balloon.visible = false;
      this.scene.add(balloon);
      this.balloonPool.push(balloon);
    }

    const confettiGeo = new THREE.BoxGeometry(0.14, 0.14, 0.025);
    this.hallRefs.disposables.geometries.push(confettiGeo);

    const confettiColors = [0xfacc15, 0x38bdf8, 0xf43f5e, 0x10b981, 0xa855f7];
    const confettiMats = confettiColors.map((color) => {
      const mat = new THREE.MeshStandardMaterial({
        color,
        metalness: color === 0xfacc15 ? 0.85 : 0.2,
        roughness: 0.25,
        emissive: color,
        emissiveIntensity: 0.28,
      });
      this.hallRefs.disposables.materials.push(mat);
      return mat;
    });

    for (let i = 0; i < 48; i++) {
      const mesh = new THREE.Mesh(confettiGeo, confettiMats[i % confettiMats.length]);
      mesh.visible = false;
      this.scene.add(mesh);
      this.confettiPool.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.2,
        spin: 8,
      });
    }
  }

  private emitBalloonSurprise(
    x: number,
    yFloor: number,
    z: number,
    careerId: CareerId,
    isVip: boolean,
  ): void {
    const balloonCount = isVip ? 7 : 5;
    for (let i = 0; i < balloonCount; i++) {
      const group = this.balloonPool.pop();
      if (!group) break;
      const offsetX = (Math.random() - 0.5) * 1.3;
      const offsetZ = (Math.random() - 0.5) * 1.0;
      group.position.set(x + offsetX, yFloor + 1.15 + Math.random() * 0.35, z + offsetZ);
      const scale = careerId === 'pns' ? 1.0 + Math.random() * 0.26 : 0.9 + Math.random() * 0.24;
      group.scale.setScalar(scale);
      group.visible = true;

      this.activeBalloons.push({
        group,
        velY: 1.35 + Math.random() * 0.65,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 0.12 + Math.random() * 0.1,
        baseX: group.position.x,
        baseZ: group.position.z,
        life: 0,
        maxLife: 2.1 + Math.random() * 0.5,
      });
    }

    const confettiCount = isVip ? 16 : 10;
    for (let i = 0; i < confettiCount; i++) {
      const p = this.confettiPool.pop();
      if (!p) break;
      p.mesh.position.set(
        x + (Math.random() - 0.5) * 0.6,
        yFloor + 1.55,
        z + (Math.random() - 0.5) * 0.6,
      );
      p.vel.set(
        (Math.random() - 0.5) * 2.8,
        2.4 + Math.random() * 2.0,
        (Math.random() - 0.5) * 2.4,
      );
      p.life = 0;
      p.maxLife = 0.9 + Math.random() * 0.5;
      p.spin = (Math.random() > 0.5 ? 1 : -1) * (6 + Math.random() * 6);
      p.mesh.scale.setScalar(1);
      p.mesh.visible = true;
      this.activeConfetti.push(p);
    }

    this.corridorFlash[careerId] = 1.0;
    soundSynth.playSurpriseBalloon(careerId === 'pns');
  }

  public setZoom(zoom: number): void {
    this.targetCameraZoom = THREE.MathUtils.clamp(zoom, 0.82, 1.3);
  }

  public handleLiveVisitorActivity(req: LiveVisitorRequest): void {
    const cleanName = req.username.trim().replace(/^@+/, '') || 'TamuLive';
    const key = cleanName.toLowerCase();
    const safeAvatar = sanitizeAvatarUrl(req.avatarUrl);

    if (req.source === 'like') {
      const now = Date.now();
      const last = this.likeCooldownByUser.get(key) ?? 0;
      if (now - last < LIKE_USER_COOLDOWN_MS) return;
      this.likeCooldownByUser.set(key, now);
    }

    // Never redirect or duplicate an already-active visitor into another corridor
    const existing = this.visitors.find(
      (v) => !v.isNpc && v.username.toLowerCase() === key,
    );
    if (existing) {
      if (safeAvatar) existing.avatarUrl = safeAvatar;
      if (req.isVip && !existing.isVip) {
        existing.isVip = true;
        soundSynth.playVipFanfare();
        this.cameraShake = 0.14;
      }
      return;
    }

    if (this.visitors.length >= MAX_ACTIVE_ACTORS) {
      const removableIdx = this.visitors.findIndex((v) => !v.isNpc && v.state === 'exiting');
      if (removableIdx >= 0) {
        this.removeActorAt(removableIdx);
      } else {
        return;
      }
    }

    if (req.isVip) {
      soundSynth.playVipFanfare();
      this.cameraShake = 0.14;
    } else {
      soundSynth.playDoorChime();
    }

    this.spawnRealLiveVisitor(req, cleanName, safeAvatar);
  }

  private spawnRealLiveVisitor(
    req: LiveVisitorRequest,
    cleanName: string,
    safeAvatar?: string,
  ): void {
    this.actorSeq += 1;
    let seed = this.actorSeq;
    for (let i = 0; i < cleanName.length; i++) {
      seed += cleanName.charCodeAt(i);
    }

    const mesh = createVisitorMesh(seed, req.isVip, this.hallRefs.disposables);
    const entryKeys = ['entry_left', 'entry_center', 'entry_right'] as const;
    const startId = entryKeys[Math.floor(Math.random() * entryKeys.length)];
    const startNode = WAYPOINTS[startId];
    const jitterX = (Math.random() - 0.5) * 0.9;
    const jitterZ = (Math.random() - 0.5) * 0.45;
    const spawnZ = startNode.z + jitterZ;
    mesh.root.position.set(startNode.x + jitterX, getFloorHeightAt(spawnZ), spawnZ);
    this.scene.add(mesh.root);

    const jumpSpotId = JUMP_SPOTS[Math.floor(Math.random() * JUMP_SPOTS.length)];
    const path = findWaypointPath(startId, jumpSpotId);

    const resolvedAvatar = safeAvatar || createDummyAvatarDataUrl(seed, cleanName);
    const introSpeech = req.isVip
      ? `VIP ${req.giftName || 'Gift'}!`
      : req.source === 'chat' && req.commentText
        ? req.commentText.slice(0, 22)
        : 'Baru masuk aula!';

    const actor: VisitorActor = {
      id: `live_${this.actorSeq}`,
      username: cleanName,
      nickname: req.nickname || cleanName,
      avatarUrl: resolvedAvatar,
      isVip: req.isVip,
      isNpc: false,
      npcSlotIndex: -1,
      seed,
      mesh,
      state: 'entering',
      path,
      targetFaceDir: [0, 1],
      jitterX: (Math.random() - 0.5) * 0.7,
      jitterZ: (Math.random() - 0.5) * 0.5,
      jumpElapsed: 0,
      jumpDuration: 1.85,
      lastJumpBeepIndex: -1,
      waitTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      speechText: introSpeech,
      speechTimer: 2.2,
      isSurpriseBalloon: false,
      hasEmittedCard: false,
    };

    this.totalEntered += 1;
    this.lastHighlight = `@${cleanName} masuk ke aula!`;
    this.visitors.push(actor);
  }

  private spawnFixedNpc(slotIndex: number): void {
    const activeAvatarUrls = new Set(
      this.visitors.filter((v) => v.isNpc).map((v) => v.avatarUrl),
    );
    const activeUsernames = new Set(
      this.visitors.filter((v) => v.isNpc).map((v) => v.username),
    );
    const profile = pickRandomNpcProfile(activeAvatarUrls, activeUsernames);
    const mesh = createVisitorMesh(profile.seed, false, this.hallRefs.disposables);

    const entryKeys = ['entry_left', 'entry_center', 'entry_right'] as const;
    const startId = entryKeys[slotIndex % entryKeys.length];
    const startWp = WAYPOINTS[startId];
    const initZ = startWp.z - 1.2 - slotIndex * 0.9;
    mesh.root.position.set(
      startWp.x + (slotIndex - 1) * 0.35,
      getFloorHeightAt(initZ),
      initZ,
    );
    this.scene.add(mesh.root);

    const goalId = NPC_HALL_SPOTS[Math.floor(Math.random() * NPC_HALL_SPOTS.length)];
    const curId = findNearestWaypointId(mesh.root.position.x, mesh.root.position.z);

    const npc: VisitorActor = {
      id: `npc_slot_${slotIndex}_${++this.actorSeq}`,
      username: profile.username,
      nickname: profile.username,
      avatarUrl: profile.avatarUrl,
      isVip: false,
      isNpc: true,
      npcSlotIndex: slotIndex,
      seed: profile.seed,
      mesh,
      state: 'npc_stroll',
      path: findWaypointPath(curId, goalId),
      targetFaceDir: WAYPOINTS[goalId]?.faceDir ?? [0, 1],
      jitterX: (Math.random() - 0.5) * 0.5,
      jitterZ: (Math.random() - 0.5) * 0.5,
      jumpElapsed: 0,
      jumpDuration: 0,
      lastJumpBeepIndex: -1,
      waitTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      speechText: undefined,
      speechTimer: 0,
      isSurpriseBalloon: false,
      hasEmittedCard: false,
    };

    this.visitors.push(npc);
  }

  private removeActorAt(index: number): void {
    const actor = this.visitors[index];
    if (!actor) return;
    this.scene.remove(actor.mesh.root);
    this.visitors.splice(index, 1);
  }

  private moveCharacterAlongPath(
    actor: VisitorActor,
    speed: number,
    dt: number,
  ): boolean {
    const char = actor.mesh;
    if (actor.path.length === 0) {
      char.leftLegPivot.rotation.x = THREE.MathUtils.damp(char.leftLegPivot.rotation.x, 0, 10, dt);
      char.rightLegPivot.rotation.x = THREE.MathUtils.damp(char.rightLegPivot.rotation.x, 0, 10, dt);
      char.leftArmPivot.rotation.x = THREE.MathUtils.damp(char.leftArmPivot.rotation.x, 0, 10, dt);
      char.rightArmPivot.rotation.x = THREE.MathUtils.damp(char.rightArmPivot.rotation.x, 0, 10, dt);
      char.bodyGroup.position.y = THREE.MathUtils.damp(char.bodyGroup.position.y, 0, 12, dt);
      char.contactShadow.scale.setScalar(
        THREE.MathUtils.damp(char.contactShadow.scale.x, 1, 12, dt),
      );
      char.root.position.y = getFloorHeightAt(char.root.position.z);
      return true;
    }

    const nextWp = actor.path[0];
    const isFinalNode = actor.path.length === 1;
    const tx = nextWp.x + (isFinalNode ? actor.jitterX : 0);
    const tz = nextWp.z + (isFinalNode ? actor.jitterZ : 0);

    _vec3A.set(tx, 0, tz);
    _vec3B.set(tx - char.root.position.x, 0, tz - char.root.position.z);
    const dist = _vec3B.length();

    if (dist < 0.15) {
      char.root.position.x = tx;
      char.root.position.z = tz;
      char.root.position.y = getFloorHeightAt(tz);
      actor.path.shift();
      return actor.path.length === 0;
    }

    _vec3B.normalize();
    const step = Math.min(dist, speed * dt);
    char.root.position.x += _vec3B.x * step;
    char.root.position.z += _vec3B.z * step;
    char.root.position.y = getFloorHeightAt(char.root.position.z);

    const targetYaw = Math.atan2(_vec3B.x, _vec3B.z);
    let diff = targetYaw - char.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    char.root.rotation.y += diff * Math.min(1, 12 * dt);

    actor.walkPhase += dt * speed * 3.5;
    const swing = Math.sin(actor.walkPhase) * 0.65;
    char.leftLegPivot.rotation.x = swing;
    char.rightLegPivot.rotation.x = -swing;
    char.leftArmPivot.rotation.x = -swing * 0.7;
    char.rightArmPivot.rotation.x = swing * 0.7;
    char.bodyGroup.position.y = Math.abs(Math.sin(actor.walkPhase)) * 0.055;

    return false;
  }

  private faceDirection(char: ArticulatedCharacter, dir: [number, number], dt: number): void {
    const targetYaw = Math.atan2(dir[0], dir[1]);
    let diff = targetYaw - char.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    char.root.rotation.y += diff * Math.min(1, 10 * dt);
  }

  private updateVisitors(dt: number): void {
    for (let i = this.visitors.length - 1; i >= 0; i--) {
      const v = this.visitors[i];
      if (v.speechTimer > 0) {
        v.speechTimer -= dt;
        if (v.speechTimer <= 0) {
          v.speechText = undefined;
          v.isSurpriseBalloon = false;
        }
      }

      if (v.state === 'entering') {
        const arrived = this.moveCharacterAlongPath(v, 3.3, dt);
        if (arrived) {
          v.state = 'jumping';
          v.jumpElapsed = 0;
          v.lastJumpBeepIndex = -1;
          v.speechText = v.isVip ? 'VIP Lompat Gembira!' : 'Yeay! Siap pilih karir!';
          v.speechTimer = 2.0;
          v.isSurpriseBalloon = false;
        }
      } else if (v.state === 'jumping') {
        v.jumpElapsed += dt;
        this.faceDirection(v.mesh, [0, 1], dt);

        const hopCount = 4;
        const tNorm = Math.min(1, v.jumpElapsed / v.jumpDuration);
        const hopIndex = Math.floor(tNorm * hopCount);
        if (hopIndex > v.lastJumpBeepIndex && hopIndex < hopCount) {
          v.lastJumpBeepIndex = hopIndex;
          soundSynth.playJumpBounce();
        }

        const hopPhase = tNorm * Math.PI * hopCount;
        const jumpHeight = Math.abs(Math.sin(hopPhase)) * 0.78;
        v.mesh.bodyGroup.position.y = jumpHeight;
        v.mesh.contactShadow.scale.setScalar(Math.max(0.45, 1 - jumpHeight * 0.45));

        v.mesh.leftArmPivot.rotation.x = -2.45 + Math.sin(hopPhase * 2) * 0.25;
        v.mesh.rightArmPivot.rotation.x = -2.45 - Math.sin(hopPhase * 2) * 0.25;
        v.mesh.leftLegPivot.rotation.x = Math.sin(hopPhase) * 0.35;
        v.mesh.rightLegPivot.rotation.x = -Math.sin(hopPhase) * 0.25;

        if (v.jumpElapsed >= v.jumpDuration) {
          v.mesh.bodyGroup.position.y = 0;
          v.mesh.contactShadow.scale.setScalar(1);

          // Pilih tepat SATU lorong karir secara acak tanpa syarat
          const chosen = pickRandomCareer();
          v.assignedCareer = chosen.id;
          v.state = 'walking_to_corridor';
          v.jitterX = (Math.random() - 0.5) * 0.35;
          v.jitterZ = (Math.random() - 0.5) * 0.3;

          // Arahkan ke karpet panjang lorong terpilih lalu naik ke dalam lorong
          const curId = findNearestWaypointId(v.mesh.root.position.x, v.mesh.root.position.z);
          v.path = [
            ...findWaypointPath(curId, chosen.laneWaypointId),
            WAYPOINTS[chosen.gateWaypointId],
            WAYPOINTS[chosen.corridorWaypointId],
          ];
          v.targetFaceDir = [0, 1];
          v.speechText = `Menuju ${chosen.name}!`;
          v.speechTimer = 2.4;
          v.isSurpriseBalloon = false;
        }
      } else if (v.state === 'walking_to_corridor') {
        const arrived = this.moveCharacterAlongPath(v, 3.25, dt);
        if (arrived && v.assignedCareer) {
          const career = CAREER_CATALOG[v.assignedCareer];
          const msg = pickCareerSurpriseMessage(v.assignedCareer);
          v.surpriseMessage = msg;
          v.state = 'celebrating';
          v.waitTimer = 2.4;
          v.speechText = msg;
          v.speechTimer = 2.6;
          v.isSurpriseBalloon = true;

          this.careerCounts[v.assignedCareer] += 1;
          this.lastHighlight = `@${v.username} masuk ${career.corridorTitle}!`;

          this.emitBalloonSurprise(
            v.mesh.root.position.x,
            v.mesh.root.position.y,
            v.mesh.root.position.z,
            v.assignedCareer,
            v.isVip,
          );
        }
      } else if (v.state === 'celebrating') {
        this.faceDirection(v.mesh, [0, 1], dt);
        v.waitTimer -= dt;
        const bounce = Math.abs(Math.sin(v.waitTimer * 9)) * 0.24;
        v.mesh.bodyGroup.position.y = bounce;
        v.mesh.leftArmPivot.rotation.x = -2.3;
        v.mesh.rightArmPivot.rotation.x = -2.3;

        if (v.waitTimer <= 0) {
          v.mesh.bodyGroup.position.y = 0;
          if (!v.hasEmittedCard && v.assignedCareer) {
            v.hasEmittedCard = true;
            const career = CAREER_CATALOG[v.assignedCareer];
            this.onCareerCompleted?.({
              id: v.id,
              username: v.username,
              nickname: v.nickname,
              avatarUrl: v.avatarUrl,
              seed: v.seed,
              careerId: v.assignedCareer,
              careerName: career.corridorTitle,
              surpriseMessage: v.surpriseMessage || career.surpriseMessages[0],
              isVip: v.isVip,
            });
          }

          // Masuk ke ujung dalam lorong yang SAMA lalu menghilang (tidak pernah keluar ke lorong lain)
          v.state = 'exiting';
          const exitWpId = v.assignedCareer
            ? CAREER_CATALOG[v.assignedCareer].exitWaypointId
            : 'exit_karyawan';
          v.path = [WAYPOINTS[exitWpId]];
          v.jitterX = 0;
          v.jitterZ = 0;
        }
      } else if (v.state === 'exiting') {
        const arrived = this.moveCharacterAlongPath(v, 2.8, dt);
        // Karakter tetap ukuran penuh (tidak mengecil) lalu langsung menghilang saat masuk lorong gelap
        if (arrived || v.mesh.root.position.z <= -4.9) {
          this.removeActorAt(i);
          continue;
        }
      } else if (v.state === 'npc_stroll') {
        const arrived = this.moveCharacterAlongPath(v, 1.9, dt);
        if (arrived) {
          v.state = 'npc_idle';
          v.waitTimer = 1.8 + Math.random() * 2.2;
        }
      } else if (v.state === 'npc_idle') {
        if (v.targetFaceDir) {
          this.faceDirection(v.mesh, v.targetFaceDir, dt);
        }
        this.moveCharacterAlongPath(v, 1.8, dt);
        v.waitTimer -= dt;
        if (v.waitTimer <= 0) {
          // NPC memilih tepat SATU lorong karir, masuk ke lorong gelap, lalu menghilang
          const chosen = pickRandomCareer();
          v.assignedCareer = chosen.id;
          v.state = 'npc_entering_corridor';
          v.jitterX = 0;
          v.jitterZ = 0;
          const curId = findNearestWaypointId(v.mesh.root.position.x, v.mesh.root.position.z);
          v.path = [
            ...findWaypointPath(curId, chosen.laneWaypointId),
            WAYPOINTS[chosen.gateWaypointId],
            WAYPOINTS[chosen.corridorWaypointId],
            WAYPOINTS[chosen.exitWaypointId],
          ];
        }
      } else if (v.state === 'npc_entering_corridor') {
        const arrived = this.moveCharacterAlongPath(v, 2.2, dt);
        // Tetap ukuran penuh (tidak mengecil) lalu menghilang di dalam lorong gelap
        if (arrived || v.mesh.root.position.z <= -4.9) {
          this.removeActorAt(i);
          continue;
        }
      }

      if (v.mesh.vipCrown) {
        v.mesh.vipCrown.rotation.y += dt * 2.2;
      }
    }

    // Jaga tepat 3 NPC tetap aktif dengan foto profil Unsplash
    const activeSlots = new Set(
      this.visitors.filter((v) => v.isNpc).map((v) => v.npcSlotIndex),
    );
    if (activeSlots.size < 3) {
      this.npcRespawnTimer -= dt;
      if (this.npcRespawnTimer <= 0) {
        for (let slot = 0; slot < 3; slot++) {
          if (!activeSlots.has(slot)) {
            this.spawnFixedNpc(slot);
            break;
          }
        }
        this.npcRespawnTimer = 0.6;
      }
    }
  }

  private updateBalloonsAndConfetti(dt: number): void {
    for (let i = this.activeBalloons.length - 1; i >= 0; i--) {
      const b = this.activeBalloons[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        b.group.visible = false;
        this.activeBalloons.splice(i, 1);
        this.balloonPool.push(b.group);
        continue;
      }
      b.swayPhase += dt * 3.4;
      b.group.position.y += b.velY * dt;
      b.group.position.x = b.baseX + Math.sin(b.swayPhase) * b.swayAmp;
      b.group.position.z = b.baseZ + Math.cos(b.swayPhase * 0.8) * (b.swayAmp * 0.6);
      b.group.rotation.y += dt * 1.4;

      const fadeWindow = b.maxLife - 0.35;
      if (b.life > fadeWindow) {
        const shrink = Math.max(0.05, (b.maxLife - b.life) / 0.35);
        b.group.scale.setScalar(shrink);
      }
    }

    for (let i = this.activeConfetti.length - 1; i >= 0; i--) {
      const p = this.activeConfetti[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        this.activeConfetti.splice(i, 1);
        this.confettiPool.push(p);
        continue;
      }
      p.vel.y -= 5.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 0.7 * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, t));
    }

    for (const c of CAREER_LIST) {
      const id = c.id;
      const baseIntensity = id === 'pns' ? 1.35 : 0.95;
      if (this.corridorFlash[id] > 0) {
        this.corridorFlash[id] = Math.max(0, this.corridorFlash[id] - dt * 1.6);
      }
      this.hallRefs.corridorLights[id].intensity =
        baseIntensity + this.corridorFlash[id] * 1.8;
    }
  }

  private projectLabels(): void {
    const labels: ProjectedLabel[] = [];

    for (const v of this.visitors) {
      if (v.mesh.root.position.z <= -4.15) continue;
      v.mesh.overheadAnchor.getWorldPosition(_projVec);
      _projVec.project(this.camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;

      let accentHex = '#475569';
      if (v.assignedCareer) {
        accentHex = CAREER_CATALOG[v.assignedCareer].accentHex;
      } else if (v.isVip) {
        accentHex = '#eab308';
      } else if (!v.isNpc) {
        accentHex = '#38bdf8';
      }

      labels.push({
        id: v.id,
        xPct: ((_projVec.x + 1) / 2) * 100,
        yPct: ((-_projVec.y + 1) / 2) * 100,
        title: v.username.replace(/^@+/, ''),
        subtitle: v.speechText,
        surpriseCareerId: v.assignedCareer,
        isSurpriseBalloon: v.isSurpriseBalloon,
        avatarUrl: v.avatarUrl,
        seed: v.seed,
        accentHex,
        isVip: v.isVip,
        isNpc: v.isNpc,
      });
    }

    this.onLabelsUpdate(labels);
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.fov = 48 / this.cameraZoom;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);

    const prevZoom = this.cameraZoom;
    this.cameraZoom = THREE.MathUtils.damp(this.cameraZoom, this.targetCameraZoom, 6, dt);
    if (Math.abs(this.cameraZoom - prevZoom) > 0.0005) {
      this.handleResize();
    }

    const shakeX = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;
    const shakeY = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 0.6);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, 0, 5, dt) + shakeX;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 6.2, 5, dt) + shakeY;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 17.5, 5, dt);
    this.camera.lookAt(0, 1.55, 0.2);

    this.updateVisitors(dt);
    this.updateBalloonsAndConfetti(dt);
    this.projectLabels();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.onHudUpdate({
        totalEntered: this.totalEntered,
        visitorCount: this.visitors.length,
        counts: { ...this.careerCounts },
        lastHighlight: this.lastHighlight,
      });
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.textures.dispose();
    for (const g of this.hallRefs.disposables.geometries) g.dispose();
    for (const m of this.hallRefs.disposables.materials) m.dispose();
    if (this.scene.environment) this.scene.environment.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
