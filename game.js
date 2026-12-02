/* ==========================================================================
   NEXUS: BEYOND REALITY — Complete 3D Open-World Game Engine
   Optimized for iPhone Safari & GitHub Pages (Three.js r128)
   ========================================================================== */

(function () {
  "use strict";

  const SAVE_KEY = "nexus_beyond_reality_save_v1";

  // ------------------------------------------------------------------------
  // 1. PROCEDURAL WEB AUDIO SYNTHESIZER (Zero External Audio Files)
  // ------------------------------------------------------------------------
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    unlock() {
      if (!this.enabled) return;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    playTone(freq, duration, type = "sine", gainVal = 0.08, slideTo = null) {
      if (!this.enabled || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) {
          osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
        }
        gain.gain.setValueAtTime(gainVal, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + duration);
      } catch (e) {}
    }

    playJump() {
      this.playTone(190, 0.22, "triangle", 0.09, 440);
    }

    playCollect() {
      this.playTone(523.25, 0.14, "sine", 0.1);
      setTimeout(() => this.playTone(659.25, 0.14, "sine", 0.1), 80);
      setTimeout(() => this.playTone(1046.5, 0.26, "triangle", 0.11), 160);
    }

    playInteract() {
      this.playTone(340, 0.12, "sine", 0.08, 620);
    }

    playDoor() {
      this.playTone(140, 0.35, "sawtooth", 0.05, 220);
    }

    playError() {
      this.playTone(160, 0.25, "sawtooth", 0.08, 110);
    }
  }

  const audio = new SoundEngine();

  // ------------------------------------------------------------------------
  // 2. PROCEDURAL TEXTURE GENERATOR (Canvas2D -> THREE.CanvasTexture)
  // ------------------------------------------------------------------------
  function createGridTexture(bgColor, lineColor, cells = 8, size = 256) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2;
    const step = size / cells;
    for (let i = 0; i <= cells; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function createBuildingWindowTexture(baseColor, litColor1, litColor2) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 128, 256);

    const cols = 4;
    const rows = 12;
    const padX = 8;
    const padY = 6;
    const w = (128 - padX * (cols + 1)) / cols;
    const h = (256 - padY * (rows + 1)) / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const rand = (r * 7 + c * 13) % 10;
        if (rand < 4) {
          ctx.fillStyle = litColor1;
        } else if (rand < 7) {
          ctx.fillStyle = litColor2;
        } else {
          ctx.fillStyle = "#0b1124";
        }
        ctx.fillRect(padX + c * (w + padX), padY + r * (h + padY), w, h);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // ------------------------------------------------------------------------
  // 3. GAME STATE & SETTINGS
  // ------------------------------------------------------------------------
  const settings = {
    quality: "medium",
    sensitivity: 1.0,
    weather: "auto",
    timeMode: "cycle",
    audio: "on"
  };

  const gameState = {
    started: false,
    paused: false,
    inUnderground: false,
    timeOfDay: 21.2, // 0 - 24 hours (starts at atmospheric neon night)
    isRaining: false,
    weatherTimer: 0,
    apartmentDoorOpen: false,
    terminalChecked: false,
    vaultUnlocked: false,
    coreActivated: false,
    collectedIds: [],
    inventory: [],
    missionIndex: 0
  };

  const ITEM_CATALOG = {
    shard_genesis: {
      id: "shard_genesis",
      name: "Data Shard: Genesis",
      icon: "💠",
      desc: "Encrypted memory crystal found inside Apartment 4B. Contains early Nexus architecture blueprints."
    },
    shard_skyline: {
      id: "shard_skyline",
      name: "Data Shard: Skyline",
      icon: "💠",
      desc: "Recovered behind the Cyber-Noodle Bar. Broadcasts city grid frequencies."
    },
    shard_alley: {
      id: "shard_alley",
      name: "Data Shard: Ghost",
      icon: "💠",
      desc: "Hidden in the North Neon Alley. Traces signals leading beneath the city streets."
    },
    shard_overpass: {
      id: "shard_overpass",
      name: "Data Shard: Pulse",
      icon: "💠",
      desc: "Found near the South Plaza monument. Vibrates with harmonic energy."
    },
    shard_flora: {
      id: "shard_flora",
      name: "Data Shard: Flora",
      icon: "💠",
      desc: "Collected by the Bioluminescent Pond. Encodes synthetic botanical DNA."
    },
    shard_sanctuary: {
      id: "shard_sanctuary",
      name: "Data Shard: Sanctuary",
      icon: "💠",
      desc: "Tucked behind the northern glowing trees of the Botanical Park."
    },
    vault_keycard: {
      id: "vault_keycard",
      name: "Sub-Nexus Keycard",
      icon: "💳",
      desc: "High-clearance purple security pass recovered from the Park Pavilion. Unlocks the Underground Vault Hatch."
    },
    nexus_relic: {
      id: "nexus_relic",
      name: "Beyond Reality Relic",
      icon: "🔮",
      desc: "An anomalous dimensional prism retrieved from the Sub-Nexus Chamber."
    }
  };

  const MISSIONS = [
    {
      title: "Awakening in Sector 4B",
      desc: "Use your Apartment Computer Terminal, then exit through the sliding glass door.",
      check: () => ({
        done: gameState.terminalChecked && gameState.playerOutOfApartment,
        progress: `${(gameState.terminalChecked ? 1 : 0) + (gameState.playerOutOfApartment ? 1 : 0)}/2`
      })
    },
    {
      title: "Neon City Explorer",
      desc: "Explore the City and Botanical Park to collect at least 3 Neon Data Shards.",
      check: () => {
        const shards = gameState.collectedIds.filter((id) => id.startsWith("shard_")).length;
        return { done: shards >= 3, progress: `${Math.min(shards, 3)}/3` };
      }
    },
    {
      title: "Key to the Deep",
      desc: "Find the Sub-Nexus Keycard in the East Botanical Park Pavilion.",
      check: () => {
        const hasKey = gameState.collectedIds.includes("vault_keycard");
        return { done: hasKey, progress: hasKey ? "1/1" : "0/1" };
      }
    },
    {
      title: "Sub-Nexus Infiltration",
      desc: "Unlock the North Alley Hatch, descend underground, and activate the Sub-Nexus Core.",
      check: () => ({
        done: gameState.coreActivated,
        progress: gameState.coreActivated ? "1/1" : "0/1"
      })
    },
    {
      title: "Beyond Reality",
      desc: "Free Roam Unlocked! Collect all remaining Data Shards and explore Nexus at will.",
      check: () => {
        const total = gameState.collectedIds.length;
        return { done: false, progress: `${total}/8` };
      }
    }
  ];

  // ------------------------------------------------------------------------
  // 4. THREE.JS SCENE, RENDERER & LIGHTING SETUP
  // ------------------------------------------------------------------------
  const canvas = document.getElementById("game-canvas");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance"
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b1a);
  scene.fog = new THREE.FogExp2(0x070b1a, 0.011);

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    240
  );

  // Lights
  const hemiLight = new THREE.HemisphereLight(0x66ccff, 0x1a103c, 0.75);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xaad8ff, 0.9);
  dirLight.position.set(35, 55, 25);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 140;
  const d = 55;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);

  // Dynamic Neon Accent Lights
  const aptLight = new THREE.PointLight(0x00f3ff, 1.4, 22);
  aptLight.position.set(-20, 4.2, 0);
  scene.add(aptLight);

  const plazaLight = new THREE.PointLight(0xb829ff, 1.8, 38);
  plazaLight.position.set(4, 8, 0);
  scene.add(plazaLight);

  const parkLight = new THREE.PointLight(0x00ff9d, 1.5, 34);
  parkLight.position.set(44, 6, 0);
  scene.add(parkLight);

  const vaultLight = new THREE.PointLight(0xb829ff, 2.4, 36);
  vaultLight.position.set(0, -23, 0);
  scene.add(vaultLight);

  // ------------------------------------------------------------------------
  // 5. WORLD COLLIDERS, INTERACTABLES & COLLECTIBLES REGISTRY
  // ------------------------------------------------------------------------
  const colliders = []; // { minX, maxX, minZ, maxZ, minY, maxY, tag }
  const interactables = []; // { id, x, y, z, radius, label, action, ringMesh }
  const collectibles = []; // { id, mesh, baseY, x, z, underground }
  const hoverCars = [];
  const animatedRings = [];

  function addBoxCollider(minX, maxX, minZ, maxZ, minY = 0, maxY = 10, tag = "wall") {
    const col = { minX, maxX, minZ, maxZ, minY, maxY, tag };
    colliders.push(col);
    return col;
  }

  function createNeonRing(x, y, z, color = 0x00f3ff, radius = 1.1) {
    const geo = new THREE.RingGeometry(radius * 0.78, radius, 28);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.04, z);
    scene.add(ring);
    animatedRings.push(ring);
    return ring;
  }

  function registerInteractable(id, x, y, z, radius, label, color, action) {
    const ringMesh = createNeonRing(x, y, z, color, 1.15);
    interactables.push({ id, x, y, z, radius, label, action, ringMesh });
  }

  // ------------------------------------------------------------------------
  // 6. BUILD THE 3D OPEN WORLD (Apartment, City, Park, Underground Vault)
  // ------------------------------------------------------------------------
  let aptDoorMesh = null;
  let aptDoorCollider = null;
  let vaultCoreMesh = null;
  let pondMesh = null;

  function buildWorld() {
    // --- SURFACE GROUND ---
    const cityFloorTex = createGridTexture("#0c1122", "#17254a", 16, 256);
    cityFloorTex.repeat.set(18, 18);
    const groundMat = new THREE.MeshStandardMaterial({
      map: cityFloorTex,
      roughness: 0.7,
      metalness: 0.25
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Outer Perimeter Energy Barrier Walls (keeps player safely inside world)
    addBoxCollider(-76, 76, -76, -74, 0, 20);
    addBoxCollider(-76, 76, 74, 76, 0, 20);
    addBoxCollider(-76, -74, -76, 76, 0, 20);
    addBoxCollider(74, 76, -76, 76, 0, 20);

    // Neon Perimeter Trim
    const borderMat = new THREE.MeshBasicMaterial({ color: 0x00f3ff });
    const northBorder = new THREE.Mesh(new THREE.BoxGeometry(150, 0.4, 0.4), borderMat);
    northBorder.position.set(0, 0.2, -74);
    scene.add(northBorder);
    const southBorder = new THREE.Mesh(new THREE.BoxGeometry(150, 0.4, 0.4), borderMat);
    southBorder.position.set(0, 0.2, 74);
    scene.add(southBorder);

    // --- ZONE 1: COZY FUTURISTIC APARTMENT (X: -28 to -12, Z: -10 to +10) ---
    const aptFloorTex = createGridTexture("#181d33", "#2b3966", 8, 256);
    aptFloorTex.repeat.set(4, 5);
    const aptFloor = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.16, 20),
      new THREE.MeshStandardMaterial({ map: aptFloorTex, roughness: 0.5 })
    );
    aptFloor.position.set(-20, 0.08, 0);
    aptFloor.receiveShadow = true;
    scene.add(aptFloor);

    // Apartment Translucent Ceiling
    const aptCeiling = new THREE.Mesh(
      new THREE.BoxGeometry(16.4, 0.25, 20.4),
      new THREE.MeshStandardMaterial({
        color: 0x101830,
        emissive: 0x061428,
        roughness: 0.4
      })
    );
    aptCeiling.position.set(-20, 5.2, 0);
    scene.add(aptCeiling);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x17213b,
      roughness: 0.45,
      metalness: 0.3
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x00f3ff,
      transparent: true,
      opacity: 0.28,
      roughness: 0.1
    });

    // West, North, South Walls
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 20), wallMat);
    westWall.position.set(-28, 2.6, 0);
    westWall.castShadow = true;
    scene.add(westWall);
    addBoxCollider(-28.4, -27.6, -10.2, 10.2, 0, 5.5);

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 0.5), wallMat);
    northWall.position.set(-20, 2.6, -10);
    scene.add(northWall);
    addBoxCollider(-28.2, -11.8, -10.4, -9.6, 0, 5.5);

    const southWall = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 0.5), wallMat);
    southWall.position.set(-20, 2.6, 10);
    scene.add(southWall);
    addBoxCollider(-28.2, -11.8, 9.6, 10.4, 0, 5.5);

    // East Front Wall with Doorway Gap (Z: -2 to +2 is doorway)
    const eastWallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 8), glassMat);
    eastWallLeft.position.set(-12, 2.6, -6);
    scene.add(eastWallLeft);
    addBoxCollider(-12.4, -11.6, -10.2, -2.0, 0, 5.5);

    const eastWallRight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 8), glassMat);
    eastWallRight.position.set(-12, 2.6, 6);
    scene.add(eastWallRight);
    addBoxCollider(-12.4, -11.6, 2.0, 10.2, 0, 5.5);

    // Sliding Glass Apartment Door
    aptDoorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 4.4, 4.0),
      new THREE.MeshStandardMaterial({
        color: 0x00f3ff,
        emissive: 0x005577,
        transparent: true,
        opacity: 0.65
      })
    );
    aptDoorMesh.position.set(-12, 2.2, 0);
    scene.add(aptDoorMesh);
    aptDoorCollider = addBoxCollider(-12.3, -11.7, -2.0, 2.0, 0, 4.5, "apt_door");

    // Neon Sign above Apartment Door
    const aptSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.6, 4.4),
      new THREE.MeshBasicMaterial({ color: 0x00f3ff })
    );
    aptSign.position.set(-11.8, 4.8, 0);
    scene.add(aptSign);

    // Cozy Apartment Furniture:
    // 1) Cyber Bed
    const bedFrame = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.7, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x242c4d })
    );
    bedFrame.position.set(-25.6, 0.45, -6.8);
    bedFrame.castShadow = true;
    scene.add(bedFrame);
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.35, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x6a359c, emissive: 0x1d0b33 })
    );
    mattress.position.set(-25.6, 0.92, -6.8);
    scene.add(mattress);
    addBoxCollider(-27.4, -23.8, -8.1, -5.5, 0, 1.5);

    // 2) Desk & Dual Holographic Computer Monitors
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 1.0, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x1e2847, metalness: 0.5 })
    );
    desk.position.set(-26.2, 0.6, 4.8);
    desk.castShadow = true;
    scene.add(desk);
    addBoxCollider(-27.3, -25.1, 2.9, 6.7, 0, 1.5);

    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.9, 1.8),
      new THREE.MeshBasicMaterial({ color: 0x00f3ff })
    );
    monitor.position.set(-26.4, 1.65, 4.8);
    scene.add(monitor);

    // 3) Cozy Lounge Sofa & Glowing Table
    const sofa = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.95, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x263559 })
    );
    sofa.position.set(-17.5, 0.55, 6.8);
    scene.add(sofa);
    addBoxCollider(-18.5, -16.5, 4.6, 9.0, 0, 1.4);

    const coffeeTable = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.5, 2.2),
      new THREE.MeshStandardMaterial({
        color: 0x00f3ff,
        emissive: 0x003b4d,
        transparent: true,
        opacity: 0.75
      })
    );
    coffeeTable.position.set(-19.8, 0.35, 6.8);
    scene.add(coffeeTable);

    // 4) Indoor Potted Neon Plant
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.35, 0.7, 12),
      new THREE.MeshStandardMaterial({ color: 0x283250 })
    );
    pot.position.set(-14.2, 0.45, -8.2);
    scene.add(pot);
    const fern = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.65),
      new THREE.MeshStandardMaterial({ color: 0x00ff9d, emissive: 0x00442a })
    );
    fern.position.set(-14.2, 1.25, -8.2);
    scene.add(fern);

    // --- ZONE 2: NEON FUTURISTIC CITY ---
    // Central Highway & Crosswalk Strips
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x090d1a, roughness: 0.45 });
    const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(14, 130), roadMat);
    mainRoad.rotation.x = -Math.PI / 2;
    mainRoad.position.set(4, 0.02, 0);
    mainRoad.receiveShadow = true;
    scene.add(mainRoad);

    const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(90, 10), roadMat);
    crossRoad.rotation.x = -Math.PI / 2;
    crossRoad.position.set(14, 0.025, 0);
    crossRoad.receiveShadow = true;
    scene.add(crossRoad);

    // Glowing Road Lane Lines
    const cyanLineMat = new THREE.MeshBasicMaterial({ color: 0x00f3ff });
    const purpleLineMat = new THREE.MeshBasicMaterial({ color: 0xb829ff });
    for (let z = -56; z <= 56; z += 8) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 4), cyanLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(4, 0.04, z);
      scene.add(dash);
    }

    // Helper to build skyscrapers with window textures + neon vertical trims
    const winTexCyan = createBuildingWindowTexture("#0d1326", "#00f3ff", "#3867d6");
    const winTexPurple = createBuildingWindowTexture("#120d26", "#b829ff", "#00f3ff");

    function createSkyscraper(x, z, w, d, h, usePurple = false) {
      const tex = usePurple ? winTexPurple.clone() : winTexCyan.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(2, Math.round(h / 10)));

      const bMesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.35,
          metalness: 0.4
        })
      );
      bMesh.position.set(x, h / 2, z);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      scene.add(bMesh);

      // Neon vertical corner strip
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, h, 0.28),
        usePurple ? purpleLineMat : cyanLineMat
      );
      strip.position.set(x + w / 2 + 0.05, h / 2, z + d / 2 + 0.05);
      scene.add(strip);

      // Roof Crown
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.4, 0.4, d + 0.4),
        usePurple ? purpleLineMat : cyanLineMat
      );
      crown.position.set(x, h, z);
      scene.add(crown);

      addBoxCollider(x - w / 2 - 0.3, x + w / 2 + 0.3, z - d / 2 - 0.3, z + d / 2 + 0.3, 0, h);
    }

    createSkyscraper(-22, -32, 14, 14, 34, false);
    createSkyscraper(20, -34, 14, 14, 38, true);
    createSkyscraper(-22, 30, 14, 14, 28, true);
    createSkyscraper(19, 28, 12, 12, 16, false);

    // Streetlamps along Cyber Avenue
    for (let z = -42; z <= 42; z += 21) {
      if (Math.abs(z) < 6) continue;
      [-3.5, 11.5].forEach((lx, idx) => {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.16, 6, 8),
          new THREE.MeshStandardMaterial({ color: 0x222c4a })
        );
        pole.position.set(lx, 3, z);
        scene.add(pole);

        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 10, 10),
          idx === 0 ? cyanLineMat : purpleLineMat
        );
        bulb.position.set(lx, 6.1, z);
        scene.add(bulb);
      });
    }

    // Animated Sky Hover-Cars
    for (let i = 0; i < 6; i++) {
      const carGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.55, 3.4),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0x162447 : 0x2b1347,
          metalness: 0.7,
          roughness: 0.2
        })
      );
      carGroup.add(body);
      const thruster = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.2, 0.2),
        i % 2 === 0 ? cyanLineMat : purpleLineMat
      );
      thruster.position.set(0, 0, 1.75);
      carGroup.add(thruster);

      const laneX = i % 2 === 0 ? 1.5 : 6.5;
      const dir = i % 2 === 0 ? 1 : -1;
      const height = 14 + (i % 3) * 4.5;
      carGroup.position.set(laneX, height, -60 + i * 22);
      if (dir < 0) carGroup.rotation.y = Math.PI;
      scene.add(carGroup);
      hoverCars.push({ mesh: carGroup, dir, speed: 12 + (i % 3) * 4 });
    }

    // --- ZONE 3: CYBER-BOTANICAL PARK (East District: X: +28 to +66, Z: -34 to +34) ---
    const parkGrass = new THREE.Mesh(
      new THREE.BoxGeometry(38, 0.14, 68),
      new THREE.MeshStandardMaterial({
        color: 0x0b2e26,
        roughness: 0.85
      })
    );
    parkGrass.position.set(47, 0.07, 0);
    parkGrass.receiveShadow = true;
    scene.add(parkGrass);

    // Park Pathway connecting to City Crossroad
    const parkPath = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.16, 5),
      new THREE.MeshStandardMaterial({ color: 0x182b49 })
    );
    parkPath.position.set(34, 0.08, 0);
    scene.add(parkPath);

    // Bioluminescent Pond
    pondMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 0.18, 32),
      new THREE.MeshStandardMaterial({
        color: 0x00e5ff,
        emissive: 0x006080,
        roughness: 0.15,
        metalness: 0.6
      })
    );
    pondMesh.position.set(47, 0.1, 0);
    scene.add(pondMesh);

    // Glowing Botanical Trees
    const treePositions = [
      [34, -22], [56, -10], [35, 16], [54, 22],
      [60, 6], [38, -10], [58, -28], [42, 28]
    ];
    treePositions.forEach(([tx, tz], idx) => {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.45, 3.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e243b })
      );
      trunk.position.set(tx, 1.8, tz);
      trunk.castShadow = true;
      scene.add(trunk);

      const canopy = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.1),
        new THREE.MeshStandardMaterial({
          color: idx % 2 === 0 ? 0x00ff9d : 0x00d9ff,
          emissive: idx % 2 === 0 ? 0x004d30 : 0x003d59,
          roughness: 0.4
        })
      );
      canopy.position.set(tx, 4.4, tz);
      scene.add(canopy);
      addBoxCollider(tx - 0.6, tx + 0.6, tz - 0.6, tz + 0.6, 0, 4);
    });

    // Park Pavilion (Houses the Sub-Nexus Keycard!)
    const pavFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.4, 0.3, 16),
      new THREE.MeshStandardMaterial({ color: 0x1d2b4d })
    );
    pavFloor.position.set(56, 0.2, -20);
    scene.add(pavFloor);

    const pavRoof = new THREE.Mesh(
      new THREE.ConeGeometry(4.6, 1.8, 16),
      new THREE.MeshStandardMaterial({
        color: 0xb829ff,
        emissive: 0x3b0959,
        transparent: true,
        opacity: 0.85
      })
    );
    pavRoof.position.set(56, 4.6, -20);
    scene.add(pavRoof);

    // --- ZONE 4: UNDERGROUND SECRET LOCATION ("SUB-NEXUS VAULT" at Y = -30) ---
    // Surface Hatch Entrance in North Restricted Sector (X: 4, Z: -48)
    const hatchBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.6, 0.35, 20),
      new THREE.MeshStandardMaterial({ color: 0x1a1535, metalness: 0.7 })
    );
    hatchBase.position.set(4, 0.18, -48);
    scene.add(hatchBase);

    const hatchPortal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 1.9, 0.38, 20),
      new THREE.MeshBasicMaterial({ color: 0xb829ff })
    );
    hatchPortal.position.set(4, 0.19, -48);
    scene.add(hatchPortal);

    // Subterranean Vault Room (36m x 36m centered at 0, -30, 0)
    const vaultFloorTex = createGridTexture("#0b081c", "#7a1fa2", 12, 256);
    vaultFloorTex.repeat.set(6, 6);
    const vaultFloor = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.5, 36),
      new THREE.MeshStandardMaterial({ map: vaultFloorTex, roughness: 0.4 })
    );
    vaultFloor.position.set(0, -30.25, 0);
    scene.add(vaultFloor);

    const vaultCeiling = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.5, 36),
      new THREE.MeshStandardMaterial({ color: 0x090717 })
    );
    vaultCeiling.position.set(0, -18, 0);
    scene.add(vaultCeiling);

    // Vault Perimeter Colliders
    addBoxCollider(-18, 18, -18.5, -17.5, -31, -18);
    addBoxCollider(-18, 18, 17.5, 18.5, -31, -18);
    addBoxCollider(-18.5, -17.5, -18, 18, -31, -18);
    addBoxCollider(17.5, 18.5, -18, 18, -31, -18);

    // Glowing Subterranean Pillars
    [
      [-10, -10], [10, -10], [-10, 10], [10, 10]
    ].forEach(([px, pz]) => {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 12, 1.4),
        new THREE.MeshStandardMaterial({
          color: 0x1c1442,
          emissive: 0x260c5e
        })
      );
      pillar.position.set(px, -24, pz);
      scene.add(pillar);
      addBoxCollider(px - 0.8, px + 0.8, pz - 0.8, pz + 0.8, -31, -18);
    });

    // Central Floating Sub-Nexus Core Reactor
    vaultCoreMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.0, 0),
      new THREE.MeshStandardMaterial({
        color: 0x00f3ff,
        emissive: 0xb829ff,
        emissiveIntensity: 0.9,
        wireframe: false
      })
    );
    vaultCoreMesh.position.set(0, -26.2, 0);
    scene.add(vaultCoreMesh);
  }

  // ------------------------------------------------------------------------
  // 7. COLLECTIBLES & INTERACTIVE OBJECTS SETUP
  // ------------------------------------------------------------------------
  function spawnCollectible(id, x, y, z, color = 0x00f3ff, underground = false) {
    if (gameState.collectedIds.includes(id)) return;
    const geo = new THREE.OctahedronGeometry(0.55, 0);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.75,
      roughness: 0.2
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    collectibles.push({ id, mesh, baseY: y, x, z, underground });
  }

  function setupInteractionsAndCollectibles() {
    // 1. Apartment Computer Terminal
    registerInteractable(
      "apt_terminal",
      -25.2,
      0.16,
      4.8,
      2.6,
      "Access Apartment Terminal",
      0x00f3ff,
      () => {
        gameState.terminalChecked = true;
        audio.playInteract();
        openTerminal(
          "APARTMENT_4B // CYBER_OS",
          "WELCOME BACK, OPERATIVE.\n\n> SYSTEM STATUS: ONLINE\n> CITY SECTOR: NEXUS CENTRAL\n> OBJECTIVE: Explore the city, gather encrypted Data Shards, and locate the Sub-Nexus Keycard hidden in the East Botanical Park.\n\nUse local controls below to override weather or day/night cycle:",
          [
            {
              label: "TOGGLE DAY / NIGHT OVERRIDE",
              fn: () => {
                gameState.timeOfDay = gameState.timeOfDay >= 6 && gameState.timeOfDay < 18 ? 22.0 : 12.0;
                showNotification("Time of Day Override Engaged");
              }
            },
            {
              label: "TOGGLE CYBER RAINSTORM",
              fn: () => {
                gameState.isRaining = !gameState.isRaining;
                showNotification(gameState.isRaining ? "Rain Simulation Activated" : "Skies Cleared");
              }
            }
          ]
        );
        updateMissionState();
      }
    );

    // 2. Apartment Bed (Rest / Advance Time)
    registerInteractable(
      "apt_bed",
      -24.2,
      0.16,
      -6.8,
      2.5,
      "Rest on Cyber Bed (+6 Hours)",
      0xb829ff,
      () => {
        audio.playInteract();
        gameState.timeOfDay = (gameState.timeOfDay + 6) % 24;
        showNotification("Rested in Apartment 4B • Time Advanced +6h");
      }
    );

    // 3. Apartment Sliding Glass Door
    registerInteractable(
      "apt_door",
      -12.0,
      0.1,
      0,
      3.2,
      "Toggle Apartment Door",
      0x00f3ff,
      () => {
        toggleApartmentDoor(!gameState.apartmentDoorOpen);
      }
    );

    // 4. Underground Vault Hatch (North Sector)
    registerInteractable(
      "vault_hatch",
      4,
      0.2,
      -48,
      3.2,
      "Enter Sub-Nexus Vault",
      0xb829ff,
      () => {
        if (!gameState.collectedIds.includes("vault_keycard")) {
          audio.playError();
          showNotification("LOCKED: Find the Sub-Nexus Keycard in the East Park Pavilion!");
          return;
        }
        gameState.vaultUnlocked = true;
        audio.playDoor();
        teleportPlayer(0, -30, 12, true);
        showNotification("DESCENDED INTO THE SUB-NEXUS VAULT");
      }
    );

    // 5. Underground Vault Core Reactor
    registerInteractable(
      "vault_core",
      0,
      -30,
      0,
      4.0,
      "Activate Sub-Nexus Core",
      0x00f3ff,
      () => {
        gameState.coreActivated = true;
        audio.playCollect();
        openTerminal(
          "SUB-NEXUS // DIMENSIONAL CORE",
          "CORE SYNCHRONIZATION: 100%\n\n> REALITY ANCHOR STABILIZED.\n> HIDDEN ARCHIVES DECRYPTED.\n\nCongratulations, Explorer! You have unlocked the secret heart of NEXUS: BEYOND REALITY.",
          []
        );
        updateMissionState();
        saveGameProgress(false);
      }
    );

    // 6. Underground Exit Elevator Pad
    registerInteractable(
      "vault_exit",
      0,
      -30,
      14,
      3.0,
      "Ascend to Surface City",
      0x00ff9d,
      () => {
        audio.playDoor();
        teleportPlayer(4, 0, -44, false);
        showNotification("RETURNED TO NEXUS SURFACE");
      }
    );

    // Spawn Collectibles
    spawnCollectible("shard_genesis", -22, 1.3, 7.2, 0x00f3ff, false);
    spawnCollectible("shard_skyline", 26, 1.3, 33, 0x00f3ff, false);
    spawnCollectible("shard_alley", -14, 1.3, -44, 0x00f3ff, false);
    spawnCollectible("shard_overpass", 6, 1.3, 46, 0x00f3ff, false);
    spawnCollectible("shard_flora", 36, 1.3, 11, 0x00ff9d, false);
    spawnCollectible("shard_sanctuary", 52, 1.3, 24, 0x00ff9d, false);
    spawnCollectible("vault_keycard", 56, 1.4, -20, 0xb829ff, false);
    spawnCollectible("nexus_relic", 0, -28.6, -7, 0xff2a85, true);
  }

  function toggleApartmentDoor(open) {
    gameState.apartmentDoorOpen = open;
    audio.playDoor();
    if (open) {
      aptDoorMesh.position.z = -3.8;
      aptDoorCollider.minY = 99;
      aptDoorCollider.maxY = 100;
    } else {
      aptDoorMesh.position.z = 0;
      aptDoorCollider.minY = 0;
      aptDoorCollider.maxY = 4.5;
    }
  }

  // ------------------------------------------------------------------------
  // 8. THIRD-PERSON ARTICULATED 3D PLAYER CHARACTER
  // ------------------------------------------------------------------------
  const player = {
    group: new THREE.Group(),
    leftLeg: null,
    rightLeg: null,
    leftArm: null,
    rightArm: null,
    torso: null,
    pos: new THREE.Vector3(-20, 0.16, -2),
    vel: new THREE.Vector3(0, 0, 0),
    yaw: Math.PI / 2, // Facing East toward apartment exit
    onGround: true,
    isRunning: false,
    walkCycle: 0
  };

  function buildPlayerCharacter() {
    const suitMat = new THREE.MeshStandardMaterial({
      color: 0x18223d,
      roughness: 0.35,
      metalness: 0.5
    });
    const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x00f3ff });
    const neonPurpleMat = new THREE.MeshBasicMaterial({ color: 0xb829ff });

    // Torso
    player.torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.42), suitMat);
    player.torso.position.y = 1.25;
    player.torso.castShadow = true;
    player.group.add(player.torso);

    // Chest Core Light
    const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.45), neonCyanMat);
    chestCore.position.set(0, 1.35, 0);
    player.group.add(chestCore);

    // Backpack Thruster
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.24), suitMat);
    pack.position.set(0, 1.3, -0.28);
    player.group.add(pack);
    const packStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.26), neonPurpleMat);
    packStrip.position.set(0, 1.3, -0.29);
    player.group.add(packStrip);

    // Head & Glowing Cyber Visor
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), suitMat);
    head.position.y = 2.02;
    head.castShadow = true;
    player.group.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.52), neonCyanMat);
    visor.position.set(0, 2.04, 0.02);
    player.group.add(visor);

    // Articulated Limbs
    const limbGeo = new THREE.BoxGeometry(0.22, 0.78, 0.24);
    player.leftLeg = new THREE.Mesh(limbGeo, suitMat);
    player.leftLeg.position.set(-0.2, 0.42, 0);
    player.leftLeg.castShadow = true;
    player.group.add(player.leftLeg);

    player.rightLeg = new THREE.Mesh(limbGeo, suitMat);
    player.rightLeg.position.set(0.2, 0.42, 0);
    player.rightLeg.castShadow = true;
    player.group.add(player.rightLeg);

    const armGeo = new THREE.BoxGeometry(0.2, 0.72, 0.22);
    player.leftArm = new THREE.Mesh(armGeo, suitMat);
    player.leftArm.position.set(-0.5, 1.28, 0);
    player.group.add(player.leftArm);

    player.rightArm = new THREE.Mesh(armGeo, suitMat);
    player.rightArm.position.set(0.5, 1.28, 0);
    player.group.add(player.rightArm);

    player.group.position.copy(player.pos);
    scene.add(player.group);
  }

  function teleportPlayer(x, y, z, underground) {
    gameState.inUnderground = underground;
    player.pos.set(x, y, z);
    player.vel.set(0, 0, 0);
    player.group.position.copy(player.pos);
  }

  // ------------------------------------------------------------------------
  // 9. WEATHER SYSTEM (3D NEON RAIN PARTICLES)
  // ------------------------------------------------------------------------
  const RAIN_COUNT = 550;
  const rainGeo = new THREE.BufferGeometry();
  const rainPositions = new Float32Array(RAIN_COUNT * 3);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 60;
    rainPositions[i * 3 + 1] = Math.random() * 26;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 60;
  }
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0x66e3ff,
    size: 0.22,
    transparent: true,
    opacity: 0.65
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  scene.add(rainPoints);

  function updateWeatherAndDayNight(dt) {
    // Time progression
    if (settings.timeMode === "cycle") {
      gameState.timeOfDay = (gameState.timeOfDay + dt * 0.14) % 24;
    } else if (settings.timeMode === "night") {
      gameState.timeOfDay = 22.5;
    } else if (settings.timeMode === "day") {
      gameState.timeOfDay = 12.5;
    }

    // Weather progression
    if (settings.weather === "auto") {
      gameState.weatherTimer += dt;
      if (gameState.weatherTimer > 45) {
        gameState.weatherTimer = 0;
        gameState.isRaining = !gameState.isRaining;
      }
    } else {
      gameState.isRaining = settings.weather === "rain";
    }

    // Lighting & Sky Color Interpolation
    if (gameState.inUnderground) {
      scene.background.setHex(0x060412);
      scene.fog.color.setHex(0x060412);
      scene.fog.density = 0.022;
      hemiLight.intensity = 0.35;
      dirLight.intensity = 0.1;
      rainPoints.visible = false;
    } else {
      const t = gameState.timeOfDay;
      // Daylight factor: peaks at 12:00, lowest at 0:00
      const sunAngle = ((t - 6) / 24) * Math.PI * 2;
      const dayFactor = Math.max(0, Math.sin(sunAngle));

      const nightSky = new THREE.Color(0x070b1a);
      const daySky = new THREE.Color(0x1b3b6f);
      const currentSky = nightSky.clone().lerp(daySky, dayFactor * 0.85);

      scene.background.copy(currentSky);
      scene.fog.color.copy(currentSky);
      scene.fog.density = gameState.isRaining ? 0.017 : 0.01;

      hemiLight.intensity = 0.55 + dayFactor * 0.65;
      dirLight.intensity = 0.35 + dayFactor * 0.95;
      dirLight.position.set(Math.cos(sunAngle) * 45, 25 + dayFactor * 35, 25);

      // Rain animation around player
      rainPoints.visible = gameState.isRaining;
      if (gameState.isRaining) {
        const posArr = rainGeo.attributes.position.array;
        for (let i = 0; i < RAIN_COUNT; i++) {
          posArr[i * 3 + 1] -= 28 * dt;
          if (posArr[i * 3 + 1] < 0) {
            posArr[i * 3] = player.pos.x + (Math.random() - 0.5) * 55;
            posArr[i * 3 + 1] = 24;
            posArr[i * 3 + 2] = player.pos.z + (Math.random() - 0.5) * 55;
          }
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
    }
  }

  // ------------------------------------------------------------------------
  // 10. MOBILE MULTI-TOUCH CONTROLS & KEYBOARD INPUT
  // ------------------------------------------------------------------------
  const input = {
    moveX: 0,
    moveZ: 0,
    camYaw: Math.PI / 2,
    camPitch: 0.34,
    jumpPressed: false
  };

  let joystickTouchId = null;
  let cameraTouchId = null;
  let lastCamTouchX = 0;
  let lastCamTouchY = 0;

  const joystickZone = document.getElementById("joystick-zone");
  const joystickBase = document.getElementById("joystick-base");
  const joystickKnob = document.getElementById("joystick-knob");
  const cameraZone = document.getElementById("camera-zone");

  function updateJoystickFromTouch(touch) {
    const rect = joystickBase.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.42;

    let dx = touch.clientX - centerX;
    let dy = touch.clientY - centerY;
    const dist = Math.hypot(dx, dy);

    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.moveX = dx / maxRadius;
    input.moveZ = dy / maxRadius;
  }

  function resetJoystick() {
    joystickTouchId = null;
    joystickKnob.style.transform = "translate(0px, 0px)";
    input.moveX = 0;
    input.moveZ = 0;
  }

  joystickZone.addEventListener(
    "touchstart",
    (e) => {
      e.preventDefault();
      audio.unlock();
      if (joystickTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        joystickTouchId = t.identifier;
        updateJoystickFromTouch(t);
      }
    },
    { passive: false }
  );

  joystickZone.addEventListener(
    "touchmove",
    (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joystickTouchId) {
          updateJoystickFromTouch(e.changedTouches[i]);
        }
      }
    },
    { passive: false }
  );

  joystickZone.addEventListener("touchend", (e) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joystickTouchId) {
        resetJoystick();
      }
    }
  });
  joystickZone.addEventListener("touchcancel", resetJoystick);

  // Camera Orbit Drag Zone (Right Side)
  cameraZone.addEventListener(
    "touchstart",
    (e) => {
      e.preventDefault();
      audio.unlock();
      if (cameraTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        cameraTouchId = t.identifier;
        lastCamTouchX = t.clientX;
        lastCamTouchY = t.clientY;
      }
    },
    { passive: false }
  );

  cameraZone.addEventListener(
    "touchmove",
    (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === cameraTouchId) {
          const dx = t.clientX - lastCamTouchX;
          const dy = t.clientY - lastCamTouchY;
          lastCamTouchX = t.clientX;
          lastCamTouchY = t.clientY;

          const sens = 0.0065 * settings.sensitivity;
          input.camYaw -= dx * sens;
          input.camPitch = Math.max(0.08, Math.min(1.05, input.camPitch + dy * sens * 0.75));
        }
      }
    },
    { passive: false }
  );

  cameraZone.addEventListener("touchend", (e) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === cameraTouchId) {
        cameraTouchId = null;
      }
    }
  });
  cameraZone.addEventListener("touchcancel", () => {
    cameraTouchId = null;
  });

  // Action Buttons
  const btnJump = document.getElementById("btn-jump");
  const btnRun = document.getElementById("btn-run");
  const btnInteract = document.getElementById("btn-interact");

  function triggerJump() {
    audio.unlock();
    if (player.onGround) {
      player.vel.y = 8.8;
      player.onGround = false;
      audio.playJump();
    }
  }

  function toggleSprint() {
    audio.unlock();
    player.isRunning = !player.isRunning;
    btnRun.classList.toggle("active", player.isRunning);
  }

  btnJump.addEventListener("touchstart", (e) => {
    e.preventDefault();
    triggerJump();
  }, { passive: false });
  btnJump.addEventListener("click", triggerJump);

  btnRun.addEventListener("touchstart", (e) => {
    e.preventDefault();
    toggleSprint();
  }, { passive: false });
  btnRun.addEventListener("click", toggleSprint);

  btnInteract.addEventListener("touchstart", (e) => {
    e.preventDefault();
    triggerNearestInteraction();
  }, { passive: false });
  btnInteract.addEventListener("click", triggerNearestInteraction);
  document.getElementById("interact-prompt").addEventListener("click", triggerNearestInteraction);

  // Keyboard & Mouse Fallback (for testing on desktop browsers too)
  const keys = {};
  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "Space") triggerJump();
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
      player.isRunning = true;
      btnRun.classList.add("active");
    }
    if (e.code === "KeyE") triggerNearestInteraction();
  });
  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
      player.isRunning = false;
      btnRun.classList.remove("active");
    }
  });

  let mouseDragging = false;
  canvas.addEventListener("mousedown", () => (mouseDragging = true));
  window.addEventListener("mouseup", () => (mouseDragging = false));
  window.addEventListener("mousemove", (e) => {
    if (!mouseDragging || !gameState.started || gameState.paused) return;
    const sens = 0.005 * settings.sensitivity;
    input.camYaw -= e.movementX * sens;
    input.camPitch = Math.max(0.08, Math.min(1.05, input.camPitch + e.movementY * sens * 0.75));
  });

  // ------------------------------------------------------------------------
  // 11. PLAYER PHYSICS, COLLISION & CAMERA FOLLOW
  // ------------------------------------------------------------------------
  const PLAYER_RADIUS = 0.45;

  function resolveHorizontalCollisions(nx, nz, py) {
    let finalX = nx;
    let finalZ = nz;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (py + 1.8 < c.minY || py > c.maxY) continue;

      const closestX = Math.max(c.minX, Math.min(finalX, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(finalZ, c.maxZ));

      const dx = finalX - closestX;
      const dz = finalZ - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = PLAYER_RADIUS - dist;
        finalX += (dx / dist) * overlap;
        finalZ += (dz / dist) * overlap;
      }
    }
    return { x: finalX, z: finalZ };
  }

  function updatePlayerAndCamera(dt) {
    // Combine joystick + keyboard
    let mx = input.moveX;
    let mz = input.moveZ;
    if (keys["KeyW"] || keys["ArrowUp"]) mz -= 1;
    if (keys["KeyS"] || keys["ArrowDown"]) mz += 1;
    if (keys["KeyA"] || keys["ArrowLeft"]) mx -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) mx += 1;

    const mag = Math.hypot(mx, mz);
    if (mag > 1) {
      mx /= mag;
      mz /= mag;
    }

    const speed = player.isRunning ? 10.2 : 5.6;

    // Camera-relative movement vectors
    const forwardX = -Math.sin(input.camYaw);
    const forwardZ = -Math.cos(input.camYaw);
    const rightX = Math.cos(input.camYaw);
    const rightZ = -Math.sin(input.camYaw);

    const worldMoveX = rightX * mx - forwardX * mz;
    const worldMoveZ = rightZ * mx - forwardZ * mz;

    const nextX = player.pos.x + worldMoveX * speed * dt;
    const nextZ = player.pos.z + worldMoveZ * speed * dt;

    const resolved = resolveHorizontalCollisions(nextX, nextZ, player.pos.y);
    player.pos.x = resolved.x;
    player.pos.z = resolved.z;

    // Gravity & Floor Height
    const floorY = gameState.inUnderground
      ? -30
      : player.pos.x < -12 && Math.abs(player.pos.z) < 10
      ? 0.16
      : 0;

    player.vel.y -= 22 * dt;
    player.pos.y += player.vel.y * dt;

    if (player.pos.y <= floorY) {
      player.pos.y = floorY;
      player.vel.y = 0;
      player.onGround = true;
    }

    // Smooth Character Rotation toward movement direction
    const isMoving = mag > 0.08;
    if (isMoving) {
      const targetYaw = Math.atan2(worldMoveX, worldMoveZ);
      let diff = targetYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * Math.min(1, dt * 12);

      player.walkCycle += dt * (player.isRunning ? 15 : 9.5);
      const swing = Math.sin(player.walkCycle) * (player.isRunning ? 0.72 : 0.48);
      player.leftLeg.rotation.x = swing;
      player.rightLeg.rotation.x = -swing;
      player.leftArm.rotation.x = -swing * 0.8;
      player.rightArm.rotation.x = swing * 0.8;
      player.torso.position.y = 1.25 + Math.abs(Math.cos(player.walkCycle)) * 0.06;
    } else {
      player.leftLeg.rotation.x *= 0.82;
      player.rightLeg.rotation.x *= 0.82;
      player.leftArm.rotation.x *= 0.82;
      player.rightArm.rotation.x *= 0.82;
      player.torso.position.y = 1.25 + Math.sin(performance.now() * 0.003) * 0.02;
    }

    player.group.position.copy(player.pos);
    player.group.rotation.y = player.yaw;

    // Auto-slide apartment door when nearby
    const distToDoor = Math.hypot(player.pos.x - -12, player.pos.z - 0);
    if (!gameState.inUnderground && distToDoor < 3.4 && !gameState.apartmentDoorOpen) {
      toggleApartmentDoor(true);
    }

    // Check if player stepped outside apartment
    if (!gameState.inUnderground && player.pos.x > -11.2) {
      gameState.playerOutOfApartment = true;
    }

    // Smooth Third-Person Follow Camera
    const camDist = 6.4;
    const targetCamX = player.pos.x + Math.sin(input.camYaw) * Math.cos(input.camPitch) * camDist;
    const targetCamY = player.pos.y + 1.8 + Math.sin(input.camPitch) * camDist;
    const targetCamZ = player.pos.z + Math.cos(input.camYaw) * Math.cos(input.camPitch) * camDist;

    camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), Math.min(1, dt * 10));
    camera.lookAt(player.pos.x, player.pos.y + 1.45, player.pos.z);
  }

  // ------------------------------------------------------------------------
  // 12. INTERACTIONS, COLLECTIBLES & HUD UPDATES
  // ------------------------------------------------------------------------
  let activeInteractable = null;

  function triggerNearestInteraction() {
    if (activeInteractable && !gameState.paused) {
      activeInteractable.action();
    }
  }

  function updateInteractionsAndCollectibles(dt, elapsed) {
    // Animate collectibles & check pickup
    for (let i = collectibles.length - 1; i >= 0; i--) {
      const c = collectibles[i];
      c.mesh.rotation.y += dt * 2.2;
      c.mesh.position.y = c.baseY + Math.sin(elapsed * 3 + i) * 0.18;

      if (c.underground === gameState.inUnderground) {
        const dist = Math.hypot(player.pos.x - c.x, player.pos.z - c.z);
        if (dist < 1.65) {
          scene.remove(c.mesh);
          collectibles.splice(i, 1);
          gameState.collectedIds.push(c.id);
          const itemInfo = ITEM_CATALOG[c.id];
          if (itemInfo) {
            gameState.inventory.push(itemInfo);
            showNotification(`COLLECTED: ${itemInfo.name}`);
          }
          audio.playCollect();
          updateMissionState();
          saveGameProgress(false);
        }
      }
    }

    // Pulse interactive rings
    for (let i = 0; i < animatedRings.length; i++) {
      const s = 1 + Math.sin(elapsed * 4 + i) * 0.08;
      animatedRings[i].scale.set(s, s, 1);
    }

    // Find nearest interactable
    let nearest = null;
    let nearestDist = Infinity;
    for (let i = 0; i < interactables.length; i++) {
      const it = interactables[i];
      const sameLevel = (it.y < -10) === gameState.inUnderground;
      if (!sameLevel) continue;
      const d = Math.hypot(player.pos.x - it.x, player.pos.z - it.z);
      if (d < it.radius && d < nearestDist) {
        nearest = it;
        nearestDist = d;
      }
    }

    activeInteractable = nearest;
    const promptEl = document.getElementById("interact-prompt");
    const labelEl = document.getElementById("interact-label");

    if (nearest) {
      promptEl.classList.remove("hidden");
      labelEl.textContent = nearest.label;
      btnInteract.classList.add("ready");
    } else {
      promptEl.classList.add("hidden");
      btnInteract.classList.remove("ready");
    }

    // Animate hover-cars
    for (let i = 0; i < hoverCars.length; i++) {
      const hc = hoverCars[i];
      hc.mesh.position.z += hc.dir * hc.speed * dt;
      if (hc.dir > 0 && hc.mesh.position.z > 70) hc.mesh.position.z = -70;
      if (hc.dir < 0 && hc.mesh.position.z < -70) hc.mesh.position.z = 70;
    }

    // Rotate underground core
    if (vaultCoreMesh) {
      vaultCoreMesh.rotation.y += dt * 1.1;
      vaultCoreMesh.rotation.x += dt * 0.45;
    }
  }

  function updateMissionState() {
    while (gameState.missionIndex < MISSIONS.length - 1) {
      const status = MISSIONS[gameState.missionIndex].check();
      if (status.done) {
        gameState.missionIndex++;
        showNotification(`MISSION COMPLETE! Next: ${MISSIONS[gameState.missionIndex].title}`);
      } else {
        break;
      }
    }
    const current = MISSIONS[gameState.missionIndex];
    const st = current.check();
    document.getElementById("mission-title").textContent = current.title;
    document.getElementById("mission-desc").textContent = current.desc;
    document.getElementById("mission-progress").textContent = st.progress;
  }

  function updateHudBadges() {
    const zoneEl = document.getElementById("zone-badge");
    if (gameState.inUnderground) {
      zoneEl.textContent = "SUB-NEXUS VAULT";
    } else if (player.pos.x < -12 && Math.abs(player.pos.z) < 10) {
      zoneEl.textContent = "APARTMENT 4B";
    } else if (player.pos.x > 26) {
      zoneEl.textContent = "BOTANICAL PARK";
    } else {
      zoneEl.textContent = "NEXUS CITY";
    }

    const hrs = Math.floor(gameState.timeOfDay).toString().padStart(2, "0");
    const mins = Math.floor((gameState.timeOfDay % 1) * 60).toString().padStart(2, "0");
    const weatherStr = gameState.inUnderground
      ? "SUBTERRANEAN"
      : gameState.isRaining
      ? "RAIN"
      : "CLEAR";
    document.getElementById("time-badge").textContent = `${hrs}:${mins} • ${weatherStr}`;
  }

  // ------------------------------------------------------------------------
  // 13. LIVE RADAR MINIMAP & FULL TACTICAL MAP RENDERING
  // ------------------------------------------------------------------------
  const minimapCanvas = document.getElementById("minimap-canvas");
  const minimapCtx = minimapCanvas.getContext("2d");
  const fullMapCanvas = document.getElementById("full-map-canvas");
  const fullMapCtx = fullMapCanvas.getContext("2d");

  function drawRadarMap(ctx, size, isFullMap = false) {
    const half = size / 2;
    const scale = size / 155; // Maps -75..+75 world coordinates to canvas

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = gameState.inUnderground ? "#120826" : "#060c1c";
    ctx.fillRect(0, 0, size, size);

    // Subtle radar rings
    ctx.strokeStyle = "rgba(0, 243, 255, 0.16)";
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((r) => {
      ctx.beginPath();
      ctx.arc(half, half, half * r, 0, Math.PI * 2);
      ctx.stroke();
    });

    const toScreenX = (wx) => half + wx * scale;
    const toScreenY = (wz) => half + wz * scale;

    if (!gameState.inUnderground) {
      // Park Zone
      ctx.fillStyle = "rgba(0, 255, 157, 0.22)";
      ctx.fillRect(toScreenX(28), toScreenY(-34), 38 * scale, 68 * scale);

      // Apartment Zone
      ctx.fillStyle = "rgba(0, 243, 255, 0.35)";
      ctx.fillRect(toScreenX(-28), toScreenY(-10), 16 * scale, 20 * scale);

      // City Roads
      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      ctx.fillRect(toScreenX(-3), toScreenY(-65), 14 * scale, 130 * scale);

      // Secret Vault Hatch Marker
      ctx.fillStyle = "#b829ff";
      ctx.beginPath();
      ctx.arc(toScreenX(4), toScreenY(-48), isFullMap ? 6 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Underground Chamber Bounds
      ctx.strokeStyle = "#b829ff";
      ctx.strokeRect(toScreenX(-18), toScreenY(-18), 36 * scale, 36 * scale);
    }

    // Uncollected Shards on current level
    collectibles.forEach((c) => {
      if (c.underground === gameState.inUnderground) {
        ctx.fillStyle = c.id === "vault_keycard" ? "#b829ff" : "#ff2a85";
        ctx.beginPath();
        ctx.arc(toScreenX(c.x), toScreenY(c.z), isFullMap ? 5 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Player Arrow
    const px = toScreenX(player.pos.x);
    const py = toScreenY(player.pos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-player.yaw + Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, isFullMap ? -7 : -5);
    ctx.lineTo(isFullMap ? 5 : 3.5, isFullMap ? 6 : 4);
    ctx.lineTo(0, isFullMap ? 3 : 2);
    ctx.lineTo(isFullMap ? -5 : -3.5, isFullMap ? 6 : 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------------
  // 14. UI MODALS, TERMINAL, INVENTORY & SAVE SYSTEM (localStorage)
  // ------------------------------------------------------------------------
  let notifyTimeout = null;
  function showNotification(msg) {
    const el = document.getElementById("notification-banner");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(notifyTimeout);
    notifyTimeout = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  function openTerminal(title, bodyText, actionButtons) {
    gameState.paused = true;
    document.getElementById("terminal-title").textContent = title;
    document.getElementById("terminal-body").textContent = bodyText;
    const actionsDiv = document.getElementById("terminal-actions");
    actionsDiv.innerHTML = "";
    actionButtons.forEach((act) => {
      const btn = document.createElement("button");
      btn.className = "cyber-btn primary";
      btn.textContent = act.label;
      btn.onclick = act.fn;
      actionsDiv.appendChild(btn);
    });
    document.getElementById("terminal-modal").classList.remove("hidden");
  }

  function openInventory() {
    gameState.paused = true;
    const grid = document.getElementById("inventory-grid");
    const detail = document.getElementById("inventory-detail");
    grid.innerHTML = "";

    if (gameState.inventory.length === 0) {
      detail.textContent = "Your Neural Bag is empty. Explore the Apartment, City, and Park to collect Data Shards.";
    } else {
      detail.textContent = "Tap any item above to inspect its encrypted metadata.";
      gameState.inventory.forEach((item) => {
        const slot = document.createElement("div");
        slot.className = "inv-slot";
        slot.innerHTML = `<div class="inv-icon">${item.icon}</div><div class="inv-name">${item.name}</div><div class="inv-qty">x1</div>`;
        slot.onclick = () => {
          document.querySelectorAll(".inv-slot").forEach((s) => s.classList.remove("selected"));
          slot.classList.add("selected");
          detail.textContent = item.desc;
        };
        grid.appendChild(slot);
      });
    }
    document.getElementById("inventory-modal").classList.remove("hidden");
  }

  function saveGameProgress(showToast = true) {
    const payload = {
      pos: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
      yaw: player.yaw,
      inUnderground: gameState.inUnderground,
      timeOfDay: gameState.timeOfDay,
      isRaining: gameState.isRaining,
      terminalChecked: gameState.terminalChecked,
      vaultUnlocked: gameState.vaultUnlocked,
      coreActivated: gameState.coreActivated,
      collectedIds: gameState.collectedIds,
      missionIndex: gameState.missionIndex,
      settings
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      if (showToast) {
        const toast = document.getElementById("save-toast");
        toast.classList.remove("hidden");
        setTimeout(() => toast.classList.add("hidden"), 2200);
      }
    } catch (e) {}
  }

  function loadSavedGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);

      if (data.settings) Object.assign(settings, data.settings);
      applyGraphicsSettings();

      gameState.inUnderground = !!data.inUnderground;
      gameState.timeOfDay = data.timeOfDay ?? 21.2;
      gameState.isRaining = !!data.isRaining;
      gameState.terminalChecked = !!data.terminalChecked;
      gameState.vaultUnlocked = !!data.vaultUnlocked;
      gameState.coreActivated = !!data.coreActivated;
      gameState.collectedIds = Array.isArray(data.collectedIds) ? data.collectedIds : [];
      gameState.missionIndex = data.missionIndex ?? 0;

      // Rebuild inventory & remove already-collected 3D meshes
      gameState.inventory = [];
      gameState.collectedIds.forEach((id) => {
        if (ITEM_CATALOG[id]) gameState.inventory.push(ITEM_CATALOG[id]);
        const idx = collectibles.findIndex((c) => c.id === id);
        if (idx !== -1) {
          scene.remove(collectibles[idx].mesh);
          collectibles.splice(idx, 1);
        }
      });

      if (data.pos) {
        player.pos.set(data.pos.x, data.pos.y, data.pos.z);
        player.yaw = data.yaw ?? Math.PI / 2;
        input.camYaw = player.yaw;
      }
      updateMissionState();
      return true;
    } catch (e) {
      return false;
    }
  }

  function applyGraphicsSettings() {
    audio.enabled = settings.audio === "on";
    if (settings.quality === "low") {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
    } else if (settings.quality === "medium") {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true;
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
    }
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ------------------------------------------------------------------------
  // 15. MENU & BUTTON EVENT WIRING
  // ------------------------------------------------------------------------
  function startGame() {
    audio.unlock();
    document.getElementById("main-menu").classList.add("hidden");
    document.getElementById("hud").classList.remove("hidden");
    gameState.started = true;
    gameState.paused = false;
    updateMissionState();
  }

  document.getElementById("btn-enter-nexus").addEventListener("click", () => {
    audio.unlock();
    document.getElementById("loading-screen").classList.add("hidden");
    document.getElementById("main-menu").classList.remove("hidden");
    if (localStorage.getItem(SAVE_KEY)) {
      document.getElementById("btn-continue-game").classList.remove("hidden");
    }
  });

  document.getElementById("btn-new-game").addEventListener("click", () => {
    localStorage.removeItem(SAVE_KEY);
    startGame();
  });

  document.getElementById("btn-continue-game").addEventListener("click", () => {
    loadSavedGame();
    startGame();
    showNotification("Saved Neural Data Restored");
  });

  // Pause & Modals
  document.getElementById("btn-hud-pause").addEventListener("click", () => {
    gameState.paused = true;
    document.getElementById("pause-menu").classList.remove("hidden");
  });

  document.getElementById("btn-resume").addEventListener("click", () => {
    gameState.paused = false;
    document.getElementById("pause-menu").classList.add("hidden");
  });

  document.getElementById("btn-save-game").addEventListener("click", () => saveGameProgress(true));

  document.getElementById("btn-quit-menu").addEventListener("click", () => {
    saveGameProgress(false);
    gameState.paused = true;
    gameState.started = false;
    document.getElementById("pause-menu").classList.add("hidden");
    document.getElementById("hud").classList.add("hidden");
    document.getElementById("main-menu").classList.remove("hidden");
    document.getElementById("btn-continue-game").classList.remove("hidden");
  });

  // Settings
  function openSettings() {
    document.getElementById("set-quality").value = settings.quality;
    document.getElementById("set-sensitivity").value = settings.sensitivity;
    document.getElementById("set-sensitivity-val").textContent = settings.sensitivity.toFixed(1);
    document.getElementById("set-weather").value = settings.weather;
    document.getElementById("set-time").value = settings.timeMode;
    document.getElementById("set-audio").value = settings.audio;
    document.getElementById("settings-modal").classList.remove("hidden");
  }

  document.getElementById("btn-menu-settings").addEventListener("click", openSettings);
  document.getElementById("btn-pause-settings").addEventListener("click", openSettings);
  document.getElementById("set-sensitivity").addEventListener("input", (e) => {
    document.getElementById("set-sensitivity-val").textContent = parseFloat(e.target.value).toFixed(1);
  });

  document.getElementById("btn-close-settings").addEventListener("click", () => {
    settings.quality = document.getElementById("set-quality").value;
    settings.sensitivity = parseFloat(document.getElementById("set-sensitivity").value);
    settings.weather = document.getElementById("set-weather").value;
    settings.timeMode = document.getElementById("set-time").value;
    settings.audio = document.getElementById("set-audio").value;
    applyGraphicsSettings();
    document.getElementById("settings-modal").classList.add("hidden");
  });

  // Controls Guide
  document.getElementById("btn-menu-controls").addEventListener("click", () => {
    document.getElementById("controls-modal").classList.remove("hidden");
  });
  document.getElementById("btn-close-controls").addEventListener("click", () => {
    document.getElementById("controls-modal").classList.add("hidden");
  });

  // Inventory & Full Map & Terminal Close
  document.getElementById("btn-hud-inv").addEventListener("click", openInventory);
  document.getElementById("btn-close-inventory").addEventListener("click", () => {
    gameState.paused = false;
    document.getElementById("inventory-modal").classList.add("hidden");
  });

  document.getElementById("btn-hud-map").addEventListener("click", () => {
    gameState.paused = true;
    drawRadarMap(fullMapCtx, 280, true);
    document.getElementById("map-modal").classList.remove("hidden");
  });
  document.getElementById("btn-close-map").addEventListener("click", () => {
    gameState.paused = false;
    document.getElementById("map-modal").classList.add("hidden");
  });

  document.getElementById("btn-close-terminal").addEventListener("click", () => {
    gameState.paused = false;
    document.getElementById("terminal-modal").classList.add("hidden");
  });

  // Handle Portrait / Landscape Resize smoothly on iPhone
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ------------------------------------------------------------------------
  // 16. INITIALIZATION SEQUENCE & MAIN 60FPS GAME LOOP
  // ------------------------------------------------------------------------
  buildWorld();
  buildPlayerCharacter();
  setupInteractionsAndCollectibles();

  // Simulated Cinematic Boot Bar
  const loadSteps = [
    { pct: 30, text: "Generating Neon City & Apartment 4B..." },
    { pct: 65, text: "Seeding Bioluminescent Park & Sub-Nexus..." },
    { pct: 100, text: "Neural Link Ready." }
  ];
  let stepIdx = 0;
  const loadInterval = setInterval(() => {
    const s = loadSteps[stepIdx];
    document.getElementById("loading-bar").style.width = `${s.pct}%`;
    document.getElementById("loading-status").textContent = s.text;
    stepIdx++;
    if (stepIdx >= loadSteps.length) {
      clearInterval(loadInterval);
      document.getElementById("btn-enter-nexus").classList.remove("hidden");
    }
  }, 320);

  let lastTime = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (gameState.started && !gameState.paused) {
      updatePlayerAndCamera(dt);
      updateWeatherAndDayNight(dt);
      updateInteractionsAndCollectibles(dt, now * 0.001);
      updateHudBadges();
      drawRadarMap(minimapCtx, 120, false);
    } else if (!gameState.started) {
      // Gentle scenic camera orbit during Main Menu
      const angle = now * 0.00025;
      camera.position.set(Math.cos(angle) * 26, 14, Math.sin(angle) * 26);
      camera.lookAt(4, 3, 0);
    }

    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
})();
