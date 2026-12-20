/* ==========================================================================
   G0078: RESOURCE COLONY — Core Game Engine, Simulation & UI Controller
   ========================================================================== */

(function () {
  "use strict";

  const SAVE_KEY = "g0078_resource_colony_save_v1";
  const TOTAL_SECTORS = 12;
  const MAX_BUILDING_LEVEL = 3;
  const AUTO_DAY_SECONDS = 6; // Seconds per auto-simulated day when unpaused

  /* ------------------------------------------------------------------------
     BUILDING DEFINITIONS
  ------------------------------------------------------------------------ */
  const BUILDINGS = {
    farm: {
      id: "farm",
      name: "Hydroponic Farm",
      shortName: "Farm",
      category: "Food",
      cost: { energy: 18, food: 6 },
      limit: 4,
      energyUpkeep: [2, 3, 4],
      foodOutput: [13, 21, 31],
      desc: "Cultivates high-density crops. Output scales with Water Sustainability & Agri-Tech.",
      accent: "#34d399"
    },
    solar: {
      id: "solar",
      name: "Solar Plant",
      shortName: "Solar Plant",
      category: "Energy",
      cost: { energy: 14, food: 5 },
      limit: 4,
      energyUpkeep: [0, 0, 0],
      energyOutput: [12, 20, 30],
      desc: "Harvests orbital & planetary solar radiation to power colony infrastructure.",
      accent: "#fb923c"
    },
    housing: {
      id: "housing",
      name: "Residential Hub",
      shortName: "Hab Hub",
      category: "Population",
      cost: { energy: 20, food: 8 },
      limit: 3,
      energyUpkeep: [3, 4, 5],
      popCapacity: [10, 18, 28],
      happinessBonus: [2, 4, 6],
      desc: "Pressurized living domes expanding population capacity and colonist morale.",
      accent: "#22d3ee"
    },
    water: {
      id: "water",
      name: "Water Facility",
      shortName: "Water Plant",
      category: "Sustainability",
      cost: { energy: 22, food: 8 },
      limit: 2,
      energyUpkeep: [4, 5, 6],
      waterPoints: [18, 30, 44],
      happinessBonus: [3, 5, 7],
      desc: "Extracts subsurface ice. Boosts Farm yields (+15%/lv) & stabilizes colony health.",
      accent: "#60a5fa"
    },
    research: {
      id: "research",
      name: "Research Lab",
      shortName: "Research Lab",
      category: "Science",
      cost: { energy: 24, food: 10 },
      limit: 2,
      energyUpkeep: [5, 7, 9],
      researchOutput: [6, 11, 17],
      desc: "Generates Research Points (RP) daily to unlock permanent colony technologies.",
      accent: "#a78bfa"
    },
    medical: {
      id: "medical",
      name: "Medical Center",
      shortName: "Med Center",
      category: "Wellbeing",
      cost: { energy: 24, food: 10 },
      limit: 2,
      energyUpkeep: [4, 6, 8],
      happinessBonus: [6, 10, 15],
      growthBonus: [0.2, 0.35, 0.5],
      desc: "Improves happiness, accelerates population growth, and mitigates crisis casualties.",
      accent: "#f472b6"
    }
  };

  const BUILDING_ORDER = ["farm", "solar", "housing", "water", "research", "medical"];

  /* ------------------------------------------------------------------------
     RESEARCH TECHNOLOGIES
  ------------------------------------------------------------------------ */
  const TECHNOLOGIES = [
    {
      id: "food_1",
      name: "Aeroponic Nutrient Cycling",
      category: "Food Production",
      cost: 16,
      prereq: null,
      desc: "+25% Food production from all Hydroponic Farms."
    },
    {
      id: "food_2",
      name: "Bioluminescent Genomes",
      category: "Food Production",
      cost: 32,
      prereq: "food_1",
      desc: "Additional +30% Farm Food output & +20 Food storage cap."
    },
    {
      id: "energy_1",
      name: "Superconducting Grid",
      category: "Energy Efficiency",
      cost: 16,
      prereq: null,
      desc: "-20% daily Energy consumption across all buildings."
    },
    {
      id: "energy_2",
      name: "Photovoltaic Overdrive",
      category: "Energy Efficiency",
      cost: 32,
      prereq: "energy_1",
      desc: "+25% Solar Plant Energy output (counters planetary dimming)."
    },
    {
      id: "pop_1",
      name: "Cryo-Habitation Comfort",
      category: "Population Growth",
      cost: 18,
      prereq: null,
      desc: "+25% Population growth speed & +3 Pop Capacity per Residential Hub."
    },
    {
      id: "pop_2",
      name: "Automated Med-Nanites",
      category: "Population Growth",
      cost: 34,
      prereq: "pop_1",
      desc: "+6 passive Colony Happiness & +35% faster Population growth."
    },
    {
      id: "build_1",
      name: "Modular Nano-Fabrication",
      category: "Building Efficiency",
      cost: 20,
      prereq: null,
      desc: "-20% Energy & Food cost for building construction and upgrades."
    },
    {
      id: "build_2",
      name: "Integrated Colony AI",
      category: "Building Efficiency",
      cost: 38,
      prereq: "build_1",
      desc: "+15% all production yields & reduced severity on negative events."
    }
  ];

  /* ------------------------------------------------------------------------
     STAGE DEFINITIONS
  ------------------------------------------------------------------------ */
  const STAGES = {
    1: {
      num: 1,
      name: "SETTLEMENT",
      badge: "STAGE 1: SETTLEMENT",
      modifierLabel: "Standard Planetary Conditions",
      energyUpkeepMult: 1.0,
      solarMult: 1.0,
      foodPerPop: 1.0,
      eventChance: 0.28,
      objectives: [
        { id: "s1_bld", label: "Construct 4+ buildings", check: (s) => countBuildings(s) >= 4 },
        { id: "s1_pop", label: "Reach Population 16+", check: (s) => s.population >= 16 },
        { id: "s1_hap", label: "Maintain Happiness 60%+", check: (s) => s.happiness >= 60 },
        { id: "s1_day", label: "Survive to Day 8 (Food & Energy > 0)", check: (s) => s.day >= 8 && s.food > 0 && s.energy > 0 }
      ]
    },
    2: {
      num: 2,
      name: "EXPANSION",
      badge: "STAGE 2: EXPANSION",
      modifierLabel: "+20% Energy Upkeep • +15% Food Demand",
      energyUpkeepMult: 1.2,
      solarMult: 1.0,
      foodPerPop: 1.15,
      eventChance: 0.38,
      objectives: [
        { id: "s2_infra", label: "Operate Water Facility & Research Lab", check: (s) => countType(s, "water", true) >= 1 && countType(s, "research", true) >= 1 },
        { id: "s2_tech", label: "Unlock 2+ Technologies", check: (s) => s.unlockedTechs.length >= 2 },
        { id: "s2_pop", label: "Reach Population 26+", check: (s) => s.population >= 26 },
        { id: "s2_days", label: "Sustain Stage 2 for 7+ days (Happy 65%+)", check: (s) => s.daysInStage >= 7 && s.happiness >= 65 && s.food > 0 && s.energy > 0 }
      ]
    },
    3: {
      num: 3,
      name: "SURVIVAL",
      badge: "STAGE 3: SURVIVAL",
      modifierLabel: "-25% Solar Output • +30% Upkeep • +30% Food Demand",
      energyUpkeepMult: 1.3,
      solarMult: 0.75,
      foodPerPop: 1.3,
      eventChance: 0.48,
      objectives: [
        { id: "s3_med", label: "Operate at least 1 Medical Center", check: (s) => countType(s, "medical", true) >= 1 },
        { id: "s3_tech", label: "Unlock 4+ Technologies", check: (s) => s.unlockedTechs.length >= 4 },
        { id: "s3_pop", label: "Reach Population 36+", check: (s) => s.population >= 36 },
        { id: "s3_days", label: "Endure Stage 3 for 8+ days (Happy 70%+)", check: (s) => s.daysInStage >= 8 && s.happiness >= 70 && s.food > 0 && s.energy > 0 }
      ]
    }
  };

  /* ------------------------------------------------------------------------
     CUSTOM SVG ILLUSTRATIONS FOR BUILDINGS
  ------------------------------------------------------------------------ */
  function getBuildingSvg(type) {
    const svgs = {
      farm: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <defs><linearGradient id="gFarm" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#34d399"/><stop offset="100%" stop-color="#059669"/></linearGradient></defs>
        <path d="M10 44 C10 20, 54 20, 54 44 Z" fill="rgba(52,211,153,0.16)" stroke="#34d399" stroke-width="2.5"/>
        <rect x="8" y="44" width="48" height="8" rx="3" fill="#0f2942" stroke="#34d399" stroke-width="2"/>
        <path d="M22 44 V32 M32 44 V28 M42 44 V32" stroke="#6ee7b7" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="22" cy="31" r="3" fill="url(#gFarm)"/><circle cx="32" cy="27" r="3.5" fill="url(#gFarm)"/><circle cx="42" cy="31" r="3" fill="url(#gFarm)"/>
      </svg>`,
      solar: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <polygon points="10,22 54,16 50,38 6,44" fill="rgba(251,146,60,0.22)" stroke="#fb923c" stroke-width="2.5"/>
        <line x1="20" y1="21" x2="16" y2="42" stroke="#fdba74" stroke-width="1.5"/>
        <line x1="33" y1="19" x2="29" y2="40" stroke="#fdba74" stroke-width="1.5"/>
        <line x1="44" y1="18" x2="40" y2="39" stroke="#fdba74" stroke-width="1.5"/>
        <line x1="8" y1="32" x2="52" y2="27" stroke="#fdba74" stroke-width="1.5"/>
        <rect x="27" y="40" width="10" height="14" rx="2" fill="#1e293b" stroke="#fb923c" stroke-width="2"/>
        <circle cx="50" cy="11" r="4" fill="#fde047"/>
      </svg>`,
      housing: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M12 48 L12 30 A20 20 0 0 1 52 30 L52 48 Z" fill="rgba(34,211,238,0.16)" stroke="#22d3ee" stroke-width="2.5"/>
        <rect x="24" y="34" width="16" height="14" rx="2" fill="#0e2a47" stroke="#67e8f9" stroke-width="2"/>
        <rect x="17" y="25" width="7" height="6" rx="1.5" fill="#67e8f9"/>
        <rect x="40" y="25" width="7" height="6" rx="1.5" fill="#67e8f9"/>
        <line x1="32" y1="10" x2="32" y2="4" stroke="#22d3ee" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`,
      water: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M32 10 C32 10 48 28 48 39 A16 16 0 1 1 16 39 C16 28 32 10 32 10 Z" fill="rgba(96,165,250,0.22)" stroke="#60a5fa" stroke-width="2.5"/>
        <path d="M23 41 Q28 47 34 44" fill="none" stroke="#bfdbfe" stroke-width="2.5" stroke-linecap="round"/>
        <rect x="14" y="51" width="36" height="5" rx="2.5" fill="#1e3a5f"/>
      </svg>`,
      research: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <polygon points="32,10 52,24 46,50 18,50 12,24" fill="rgba(167,139,250,0.18)" stroke="#a78bfa" stroke-width="2.5"/>
        <circle cx="32" cy="31" r="6" fill="#c4b5fd"/>
        <ellipse cx="32" cy="31" rx="15" ry="6" fill="none" stroke="#ddd6fe" stroke-width="1.6" transform="rotate(30 32 31)"/>
        <ellipse cx="32" cy="31" rx="15" ry="6" fill="none" stroke="#ddd6fe" stroke-width="1.6" transform="rotate(-30 32 31)"/>
      </svg>`,
      medical: `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <rect x="12" y="16" width="40" height="34" rx="8" fill="rgba(244,114,182,0.16)" stroke="#f472b6" stroke-width="2.5"/>
        <path d="M28 23 H36 V29 H42 V37 H36 V43 H28 V37 H22 V29 H28 Z" fill="#f9a8d4"/>
      </svg>`
    };
    return svgs[type] || "";
  }

  /* ------------------------------------------------------------------------
     WEB AUDIO SYNTHESIZER (No external audio files required)
  ------------------------------------------------------------------------ */
  const SoundEngine = {
    ctx: null,
    muted: false,
    ambientOsc: null,
    ambientGain: null,

    init() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.startAmbient();
    },

    startAmbient() {
      if (!this.ctx || this.ambientOsc) return;
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        osc.type = "sine";
        osc.frequency.value = 65.41; // Soft low C2 space hum
        filter.type = "lowpass";
        filter.frequency.value = 180;
        gain.gain.value = this.muted ? 0 : 0.028;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        this.ambientOsc = osc;
        this.ambientGain = gain;
      } catch (e) {
        // Ignore browser audio restrictions
      }
    },

    setMuted(mute) {
      this.muted = mute;
      if (this.ambientGain && this.ctx) {
        this.ambientGain.gain.setTargetAtTime(mute ? 0 : 0.028, this.ctx.currentTime, 0.08);
      }
    },

    playTone(freq, duration, type = "sine", vol = 0.08, delay = 0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },

    click() {
      this.playTone(580, 0.07, "triangle", 0.05);
    },
    build() {
      this.playTone(320, 0.14, "triangle", 0.08, 0);
      this.playTone(480, 0.18, "sine", 0.08, 0.07);
    },
    upgrade() {
      this.playTone(440, 0.12, "sine", 0.07, 0);
      this.playTone(554, 0.12, "sine", 0.07, 0.08);
      this.playTone(659, 0.2, "triangle", 0.08, 0.16);
    },
    nextDay() {
      this.playTone(392, 0.09, "sine", 0.05);
    },
    good() {
      this.playTone(523, 0.15, "sine", 0.07, 0);
      this.playTone(659, 0.2, "sine", 0.07, 0.1);
    },
    bad() {
      this.playTone(220, 0.2, "sawtooth", 0.06, 0);
      this.playTone(175, 0.28, "sawtooth", 0.06, 0.14);
    },
    stageClear() {
      [523, 659, 784, 1046].forEach((f, idx) => this.playTone(f, 0.22, "triangle", 0.08, idx * 0.1));
    }
  };

  /* ------------------------------------------------------------------------
     STATE MANAGEMENT
  ------------------------------------------------------------------------ */
  let state = createInitialState();
  let selectedSectorIdx = null;
  let selectedBlueprintId = null;
  let paused = false;
  let modalLock = false;
  let autoProgress = 0; // 0 to 1
  let lastFrameTime = performance.now();
  let mapParticles = [];

  function createInitialState() {
    return {
      status: "menu", // 'menu' | 'playing' | 'victory' | 'gameover'
      day: 1,
      stage: 1,
      daysInStage: 0,
      population: 10,
      peakPopulation: 10,
      growthProgress: 0,
      food: 65,
      energy: 60,
      happiness: 75,
      researchPoints: 0,
      sectors: Array(TOTAL_SECTORS).fill(null),
      unlockedTechs: [],
      activeEffects: [], // { id, name, type, daysLeft, solarMult?, farmMult?, upkeepMult? }
      criticalFoodDays: 0,
      criticalEnergyDays: 0,
      criticalHappyDays: 0,
      totalBuildingsConstructed: 0,
      totalUpgrades: 0,
      eventsSurvived: 0,
      lastEventDay: 0,
      failReason: "",
      log: [
        { day: 1, type: "info", text: "Command Core online. Construct a Hydroponic Farm and Solar Plant to secure survival." }
      ]
    };
  }

  /* ------------------------------------------------------------------------
     DERIVED CALCULATIONS & HELPERS
  ------------------------------------------------------------------------ */
  function countBuildings(s = state) {
    return s.sectors.filter(Boolean).length;
  }

  function countType(s, type, activeOnly = false) {
    return s.sectors.filter((b) => b && b.type === type && (!activeOnly || b.active)).length;
  }

  function hasTech(id, s = state) {
    return s.unlockedTechs.includes(id);
  }

  function getBuildCost(type, level = 1) {
    const def = BUILDINGS[type];
    const discount = hasTech("build_1") ? 0.8 : 1.0;
    const scale = level === 1 ? 1.0 : level === 2 ? 1.45 : 2.1;
    return {
      energy: Math.max(1, Math.round(def.cost.energy * scale * discount)),
      food: Math.max(1, Math.round(def.cost.food * scale * discount))
    };
  }

  function getCaps(s = state) {
    const solarCount = countType(s, "solar");
    const foodMax = 250 + (hasTech("food_2", s) ? 40 : 0);
    const energyMax = 240 + solarCount * 35;

    let popCap = 12; // Base Command Core housing
    const hubBonus = hasTech("pop_1", s) ? 3 : 0;
    s.sectors.forEach((b) => {
      if (b && b.type === "housing" && b.active) {
        popCap += BUILDINGS.housing.popCapacity[b.level - 1] + hubBonus;
      }
    });

    return { foodMax, energyMax, popCap };
  }

  function getSustainability(s = state) {
    let waterSupply = 12; // Baseline core condenser
    s.sectors.forEach((b) => {
      if (b && b.type === "water" && b.active) {
        waterSupply += BUILDINGS.water.waterPoints[b.level - 1];
      }
    });
    const ratio = Math.min(1.5, waterSupply / Math.max(8, s.population));
    return Math.round(Math.min(150, Math.max(40, ratio * 100)));
  }

  function getDailyForecast(s = state) {
    const stageCfg = STAGES[s.stage];
    const aiProdBonus = hasTech("build_2", s) ? 1.15 : 1.0;
    const techEnergySave = hasTech("energy_1", s) ? 0.8 : 1.0;
    const techSolarBoost = hasTech("energy_2", s) ? 1.25 : 1.0;
    const techFoodBoost = (hasTech("food_1", s) ? 1.25 : 1.0) * (hasTech("food_2", s) ? 1.3 : 1.0);

    let eventSolarMult = 1.0;
    let eventFarmMult = 1.0;
    s.activeEffects.forEach((ef) => {
      if (ef.solarMult) eventSolarMult *= ef.solarMult;
      if (ef.farmMult) eventFarmMult *= ef.farmMult;
    });

    const sustainability = getSustainability(s);
    const waterFarmMult = sustainability >= 100 ? 1 + (sustainability - 100) * 0.004 : Math.max(0.75, sustainability / 100);

    // Energy
    let energyProd = 8; // Command Core baseline
    let energyUse = 0;
    let foodProd = 0;
    let researchProd = 2; // Command Core baseline
    let happyBuildingBonus = 0;
    let growthBonus = 0;

    // Brownout check (if currently at 0 energy and deficit, or forecast)
    const brownoutMult = s.criticalEnergyDays > 0 ? 0.65 : 1.0;

    s.sectors.forEach((b) => {
      if (!b || !b.active) return;
      const def = BUILDINGS[b.type];
      const idx = b.level - 1;
      energyUse += def.energyUpkeep[idx] * stageCfg.energyUpkeepMult * techEnergySave;

      if (b.type === "solar") {
        energyProd += def.energyOutput[idx] * stageCfg.solarMult * techSolarBoost * eventSolarMult * aiProdBonus;
      } else if (b.type === "farm") {
        foodProd += def.foodOutput[idx] * techFoodBoost * waterFarmMult * eventFarmMult * aiProdBonus * brownoutMult;
      } else if (b.type === "research") {
        researchProd += def.researchOutput[idx] * aiProdBonus * brownoutMult;
      } else if (b.type === "housing") {
        happyBuildingBonus += def.happinessBonus[idx];
      } else if (b.type === "water") {
        happyBuildingBonus += def.happinessBonus[idx];
      } else if (b.type === "medical") {
        happyBuildingBonus += def.happinessBonus[idx];
        growthBonus += def.growthBonus[idx];
      }
    });

    const foodUse = Math.round(s.population * stageCfg.foodPerPop * 10) / 10;
    const roundedEnergyProd = Math.round(energyProd);
    const roundedEnergyUse = Math.round(energyUse);
    const roundedFoodProd = Math.round(foodProd);
    const roundedResearch = Math.round(researchProd);

    return {
      energyProd: roundedEnergyProd,
      energyUse: roundedEnergyUse,
      energyNet: roundedEnergyProd - roundedEnergyUse,
      foodProd: roundedFoodProd,
      foodUse: Math.round(foodUse),
      foodNet: Math.round(roundedFoodProd - foodUse),
      researchProd: roundedResearch,
      happyBuildingBonus,
      growthBonus,
      sustainability
    };
  }

  /* ------------------------------------------------------------------------
     CANVAS BACKGROUND & MAP PARTICLE EFFECTS
  ------------------------------------------------------------------------ */
  const bgCanvas = document.getElementById("bgCanvas");
  const bgCtx = bgCanvas.getContext("2d");
  const mapFxCanvas = document.getElementById("mapFxCanvas");
  const mapFxCtx = mapFxCanvas.getContext("2d");

  let stars = [];
  function initStars() {
    bgCanvas.width = window.innerWidth;
    bgCanvas.height = window.innerHeight;
    stars = Array.from({ length: 130 }, () => ({
      x: Math.random() * bgCanvas.width,
      y: Math.random() * bgCanvas.height,
      r: Math.random() * 1.6 + 0.4,
      alpha: Math.random() * 0.7 + 0.2,
      speed: Math.random() * 0.015 + 0.005,
      phase: Math.random() * Math.PI * 2
    }));

    const mapWrap = document.querySelector(".colony-map-wrapper");
    if (mapWrap) {
      mapFxCanvas.width = mapWrap.clientWidth || 600;
      mapFxCanvas.height = mapWrap.clientHeight || 420;
    }
  }

  function spawnBuildParticles(sectorIndex, color = "#22d3ee") {
    const tile = document.querySelector(`.sector-tile[data-sector="${sectorIndex}"]`);
    const wrap = document.querySelector(".colony-map-wrapper");
    if (!tile || !wrap) return;
    mapFxCanvas.width = wrap.clientWidth;
    mapFxCanvas.height = wrap.clientHeight;
    const tRect = tile.getBoundingClientRect();
    const wRect = wrap.getBoundingClientRect();
    const cx = tRect.left - wRect.left + tRect.width / 2;
    const cy = tRect.top - wRect.top + tRect.height / 2;

    for (let i = 0; i < 22; i++) {
      const ang = (Math.PI * 2 * i) / 22 + Math.random() * 0.3;
      const spd = 1.4 + Math.random() * 2.8;
      mapParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1,
        color
      });
    }
  }

  function renderCanvases(now) {
    // 1. Starfield
    bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    const t = now * 0.001;
    stars.forEach((st) => {
      const tw = 0.55 + 0.45 * Math.sin(t * 1.6 + st.phase);
      bgCtx.fillStyle = `rgba(186, 230, 253, ${(st.alpha * tw).toFixed(2)})`;
      bgCtx.beginPath();
      bgCtx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      bgCtx.fill();
    });

    // 2. Map construction particles
    if (mapParticles.length > 0) {
      mapFxCtx.clearRect(0, 0, mapFxCanvas.width, mapFxCanvas.height);
      mapParticles = mapParticles.filter((p) => p.life > 0.02);
      mapParticles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.95;
        p.vy *= 0.95;
        p.life -= 0.032;
        mapFxCtx.globalAlpha = Math.max(0, p.life);
        mapFxCtx.fillStyle = p.color;
        mapFxCtx.beginPath();
        mapFxCtx.arc(p.x, p.y, 2.8 * p.life + 1, 0, Math.PI * 2);
        mapFxCtx.fill();
      });
      mapFxCtx.globalAlpha = 1;
    } else if (mapFxCtx) {
      mapFxCtx.clearRect(0, 0, mapFxCanvas.width, mapFxCanvas.height);
    }
  }

  /* ------------------------------------------------------------------------
     MAIN ANIMATION & AUTO-DAY LOOP
  ------------------------------------------------------------------------ */
  function gameLoop(now) {
    const dt = Math.min(0.1, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    renderCanvases(now);

    if (state.status === "playing" && !paused && !modalLock) {
      autoProgress += dt / AUTO_DAY_SECONDS;
      const bar = document.getElementById("cycleProgressBar");
      if (bar) bar.style.width = `${Math.min(100, autoProgress * 100)}%`;

      if (autoProgress >= 1) {
        autoProgress = 0;
        advanceDay();
      }
    }

    requestAnimationFrame(gameLoop);
  }

  /* ------------------------------------------------------------------------
     PLAYER ACTIONS (VALIDATED)
  ------------------------------------------------------------------------ */
  function constructBuilding(type, sectorIdx = null) {
    if (state.status !== "playing") return;
    const def = BUILDINGS[type];
    if (!def) return;

    // Check building limit
    const currentCount = countType(state, type);
    if (currentCount >= def.limit) {
      showToast(`Limit reached: Maximum ${def.limit} ${def.name}s allowed.`, "warn");
      SoundEngine.bad();
      return;
    }

    // Determine target sector
    let targetIdx = sectorIdx;
    if (targetIdx === null || state.sectors[targetIdx] !== null) {
      targetIdx = state.sectors.findIndex((s) => s === null);
    }
    if (targetIdx === -1) {
      showToast("All 12 colony sectors are occupied! Decommission or upgrade existing facilities.", "warn");
      SoundEngine.bad();
      return;
    }

    // Validate resources (prevent negative exploit)
    const cost = getBuildCost(type, 1);
    if (state.energy < cost.energy || state.food < cost.food) {
      showToast(`Insufficient resources! Need ${cost.energy}⚡ Energy & ${cost.food}🌱 Food.`, "bad");
      SoundEngine.bad();
      return;
    }

    state.energy -= cost.energy;
    state.food -= cost.food;
    state.sectors[targetIdx] = {
      type,
      level: 1,
      active: true,
      justBuilt: true
    };
    state.totalBuildingsConstructed += 1;
    selectedSectorIdx = targetIdx;
    selectedBlueprintId = null;
    document.getElementById("mapHintText").textContent = "Click an empty sector to build, or a facility to upgrade & manage";

    addLog("good", `Constructed ${def.name} (Lv.1) in Sector ${targetIdx + 1}.`);
    showToast(`${def.name} constructed in Sector ${targetIdx + 1}!`, "good");
    SoundEngine.build();

    saveGame();
    renderAll();
    spawnBuildParticles(targetIdx, def.accent);
    checkStageCompletion();
  }

  function upgradeSector(idx) {
    if (state.status !== "playing") return;
    const b = state.sectors[idx];
    if (!b) return;

    if (b.level >= MAX_BUILDING_LEVEL) {
      showToast("Facility is already at maximum Level 3.", "warn");
      return;
    }

    const nextLvl = b.level + 1;
    const cost = getBuildCost(b.type, nextLvl);
    if (state.energy < cost.energy || state.food < cost.food) {
      showToast(`Upgrade requires ${cost.energy}⚡ Energy & ${cost.food}🌱 Food.`, "bad");
      SoundEngine.bad();
      return;
    }

    state.energy -= cost.energy;
    state.food -= cost.food;
    b.level = nextLvl;
    b.justBuilt = true;
    state.totalUpgrades += 1;

    const def = BUILDINGS[b.type];
    addLog("good", `Upgraded ${def.name} (Sector ${idx + 1}) to Level ${nextLvl}.`);
    showToast(`${def.name} upgraded to Lv.${nextLvl}!`, "good");
    SoundEngine.upgrade();

    saveGame();
    renderAll();
    spawnBuildParticles(idx, def.accent);
    checkStageCompletion();
  }

  function toggleSectorPower(idx) {
    if (state.status !== "playing") return;
    const b = state.sectors[idx];
    if (!b) return;
    b.active = !b.active;
    const def = BUILDINGS[b.type];
    SoundEngine.click();
    showToast(`${def.name} (Sector ${idx + 1}) set to ${b.active ? "ONLINE" : "STANDBY"}.`, b.active ? "good" : "warn");
    saveGame();
    renderAll();
  }

  function demolishSector(idx) {
    if (state.status !== "playing") return;
    const b = state.sectors[idx];
    if (!b) return;
    const def = BUILDINGS[b.type];
    const refund = Math.floor(getBuildCost(b.type, 1).energy * 0.5);
    const caps = getCaps();

    state.sectors[idx] = null;
    state.energy = Math.min(caps.energyMax, state.energy + refund);
    selectedSectorIdx = null;

    addLog("warn", `Decommissioned ${def.name} in Sector ${idx + 1} (+${refund}⚡ recovered).`);
    showToast(`Decommissioned ${def.name} (+${refund}⚡ Energy refunded).`, "warn");
    SoundEngine.click();
    saveGame();
    renderAll();
  }

  function unlockTech(techId) {
    if (state.status !== "playing") return;
    const tech = TECHNOLOGIES.find((t) => t.id === techId);
    if (!tech) return;
    if (hasTech(techId)) return;
    if (tech.prereq && !hasTech(tech.prereq)) {
      showToast("Prerequisite technology not yet researched.", "warn");
      return;
    }
    if (state.researchPoints < tech.cost) {
      showToast(`Need ${tech.cost} RP to research ${tech.name}.`, "bad");
      SoundEngine.bad();
      return;
    }

    state.researchPoints -= tech.cost;
    state.unlockedTechs.push(techId);

    addLog("tech", `Research Complete: ${tech.name}!`);
    showToast(`Technology Unlocked: ${tech.name}`, "good");
    SoundEngine.upgrade();

    saveGame();
    renderResearchModal();
    renderAll();
    checkStageCompletion();
  }

  /* ------------------------------------------------------------------------
     DAILY SIMULATION ENGINE
  ------------------------------------------------------------------------ */
  function advanceDay() {
    if (state.status !== "playing" || modalLock) return;

    autoProgress = 0;
    const bar = document.getElementById("cycleProgressBar");
    if (bar) bar.style.width = "0%";

    const prevFood = state.food;
    const prevEnergy = state.energy;
    const prevPop = state.population;
    const prevHappy = state.happiness;

    state.day += 1;
    state.daysInStage += 1;

    // Clear one-frame build animation flags
    state.sectors.forEach((b) => {
      if (b) b.justBuilt = false;
    });

    const forecast = getDailyForecast(state);
    const caps = getCaps(state);

    // 1. Apply Energy
    state.energy = Math.max(0, Math.min(caps.energyMax, state.energy + forecast.energyNet));
    if (state.energy === 0 && forecast.energyNet <= 0) {
      state.criticalEnergyDays += 1;
      addLog("bad", `Power Depleted! Buildings running at reduced capacity (${state.criticalEnergyDays}/3 critical days).`);
    } else {
      state.criticalEnergyDays = 0;
    }

    // 2. Apply Food
    state.food = Math.max(0, Math.min(caps.foodMax, state.food + forecast.foodNet));
    if (state.food === 0 && forecast.foodNet <= 0) {
      state.criticalFoodDays += 1;
      addLog("bad", `Food Reserves Empty! Starvation warning (${state.criticalFoodDays}/3 critical days).`);
    } else {
      state.criticalFoodDays = 0;
    }

    // 3. Apply Research Points
    state.researchPoints += forecast.researchProd;

    // 4. Update Happiness
    let happyDelta = 0;
    if (state.food === 0) happyDelta -= 12;
    else if (forecast.foodNet >= 2) happyDelta += 2;

    if (state.energy === 0) happyDelta -= 10;
    else if (forecast.energyNet >= 2) happyDelta += 1;

    if (forecast.sustainability < 75) happyDelta -= 3;
    else if (forecast.sustainability >= 100) happyDelta += 2;

    if (state.population >= caps.popCap) happyDelta -= 1;

    // Passive building & tech morale pull toward healthy baseline
    const techHappy = hasTech("pop_2") ? 6 : 0;
    const targetBaseline = Math.min(95, 58 + forecast.happyBuildingBonus + techHappy);
    if (state.happiness < targetBaseline && state.food > 0 && state.energy > 0) {
      happyDelta += Math.min(4, Math.ceil((targetBaseline - state.happiness) * 0.25));
    } else if (state.happiness > targetBaseline) {
      happyDelta -= 1;
    }

    state.happiness = Math.max(0, Math.min(100, state.happiness + happyDelta));

    if (state.happiness < 10) {
      state.criticalHappyDays += 1;
      addLog("bad", `Colony Unrest! Morale critically low (${state.criticalHappyDays}/3 days).`);
    } else {
      state.criticalHappyDays = 0;
    }

    // 5. Population Growth / Decline
    if (state.food === 0 && state.criticalFoodDays >= 2 && state.population > 1) {
      state.population -= 1;
      addLog("bad", "1 colonist perished due to prolonged starvation.");
    } else if (
      state.food > state.population * 1.3 &&
      state.energy > 5 &&
      state.happiness >= 55 &&
      state.population < caps.popCap
    ) {
      const techGrowthMult = (hasTech("pop_1") ? 1.25 : 1.0) * (hasTech("pop_2") ? 1.35 : 1.0);
      const happyMult = state.happiness >= 80 ? 1.25 : 1.0;
      const gain = (0.34 + forecast.growthBonus * 0.45) * techGrowthMult * happyMult;
      state.growthProgress += gain;
      if (state.growthProgress >= 1) {
        state.growthProgress -= 1;
        state.population = Math.min(caps.popCap, state.population + 1);
        state.peakPopulation = Math.max(state.peakPopulation, state.population);
        addLog("good", `Population increased to ${state.population} colonists.`);
      }
    }

    // 6. Tick Active Effects
    state.activeEffects = state.activeEffects
      .map((ef) => ({ ...ef, daysLeft: ef.daysLeft - 1 }))
      .filter((ef) => ef.daysLeft > 0);

    // 7. Check Loss Conditions before random events
    if (checkLossConditions()) {
      return;
    }

    // 8. Check Stage Progression / Victory
    if (checkStageCompletion()) {
      return;
    }

    // 9. Maybe Trigger Random Event
    const stageCfg = STAGES[state.stage];
    if (state.day >= 3 && state.day - state.lastEventDay >= 2) {
      if (Math.random() < stageCfg.eventChance) {
        state.lastEventDay = state.day;
        triggerRandomEvent();
      }
    }

    SoundEngine.nextDay();
    saveGame();
    renderAll({
      food: state.food - prevFood,
      energy: state.energy - prevEnergy,
      pop: state.population - prevPop,
      happy: state.happiness - prevHappy
    });
  }

  /* ------------------------------------------------------------------------
     RANDOM EVENTS SYSTEM
  ------------------------------------------------------------------------ */
  function triggerRandomEvent() {
    const severity = (state.stage === 3 ? 1.3 : state.stage === 2 ? 1.15 : 1.0) * (hasTech("build_2") ? 0.85 : 1.0);
    const hasWater = countType(state, "water", true) > 0;
    const hasMed = countType(state, "medical", true) > 0;
    const hasLab = countType(state, "research", true) > 0;
    const caps = getCaps();

    const pool = [
      {
        id: "solar_storm",
        icon: "☀️",
        tag: "SOLAR HAZARD",
        title: "Solar Storm Inbound",
        desc: "A coronal mass ejection lashes Kepler-442b's magnetosphere, disrupting photovoltaic arrays and draining power reserves.",
        effectsText: [
          `⚡ -${Math.round(12 * severity)} Energy reserve immediately`,
          `☀️ -35% Solar Plant output for 2 days`,
          hasMed ? "🏥 Medical Center shields colonists from radiation stress" : "💠 -5 Colony Happiness"
        ],
        actions: [
          {
            label: "Brace Power Grid",
            style: "btn-primary",
            run: () => {
              state.energy = Math.max(0, state.energy - Math.round(12 * severity));
              if (!hasMed) state.happiness = Math.max(0, state.happiness - 5);
              addActiveEffect({ id: "storm", name: "Solar Storm (-35% Solar)", type: "bad", daysLeft: 2, solarMult: 0.65 });
              addLog("warn", "Solar Storm struck! Solar output reduced for 2 days.");
              SoundEngine.bad();
            }
          }
        ]
      },
      {
        id: "food_shortage",
        icon: "🦠",
        tag: "AGRICULTURAL ALERT",
        title: "Hydroponic Nutrient Blight",
        desc: "A fungal strain contaminated greenhouse reservoirs, threatening stored rations and short-term crop yields.",
        effectsText: [
          `🌱 -${Math.round((hasWater ? 8 : 15) * severity)} Food spoiled ${hasWater ? "(mitigated by Water Facility)" : ""}`,
          "🌱 -25% Farm output for 2 days"
        ],
        actions: [
          {
            label: "Quarantine Bio-Bays",
            style: "btn-primary",
            run: () => {
              const loss = Math.round((hasWater ? 8 : 15) * severity);
              state.food = Math.max(0, state.food - loss);
              addActiveEffect({ id: "blight", name: "Crop Blight (-25% Farms)", type: "bad", daysLeft: 2, farmMult: 0.75 });
              addLog("warn", `Crop Blight spoiled ${loss} Food and slowed Farms for 2 days.`);
              SoundEngine.bad();
            }
          }
        ]
      },
      {
        id: "energy_malfunction",
        icon: "⚡",
        tag: "SYSTEMS FAILURE",
        title: "Grid Conduit Malfunction",
        desc: "High-voltage relays overloaded across the main power trunk. Choose how engineering responds.",
        effectsText: [
          `Option A: Emergency Repair (-${Math.round(16 * severity)}⚡ Energy)`,
          `Option B: Rolling Blackout (-${Math.round(8 * severity)}⚡ Energy, -7💠 Happiness)`
        ],
        actions: [
          {
            label: `Emergency Repair (-${Math.round(16 * severity)}⚡)`,
            style: "btn-primary",
            run: () => {
              state.energy = Math.max(0, state.energy - Math.round(16 * severity));
              addLog("warn", "Engineers completed emergency grid repairs.");
              SoundEngine.bad();
            }
          },
          {
            label: "Rolling Blackout",
            style: "btn-secondary",
            run: () => {
              state.energy = Math.max(0, state.energy - Math.round(8 * severity));
              state.happiness = Math.max(0, state.happiness - 7);
              addLog("warn", "Rolling blackouts preserved energy but lowered morale.");
              SoundEngine.bad();
            }
          }
        ]
      },
      {
        id: "migration",
        icon: "🚀",
        tag: "INCOMING TRANSPORT",
        title: "Colonist Migration Shuttle",
        desc: "An orbital shuttle carrying frontier settlers requests landing clearance at Outpost G0078.",
        effectsText: [
          `Current Housing: ${state.population} / ${caps.popCap}`,
          "Accept Settlers: +3 Population (if space allows)",
          "Trade Supplies Only: +16🌱 Food & +14⚡ Energy"
        ],
        actions: [
          {
            label: "Welcome Settlers (+3 👥)",
            style: "btn-accent",
            disabled: state.population >= caps.popCap,
            run: () => {
              const room = caps.popCap - state.population;
              const added = Math.min(3, Math.max(0, room));
              state.population += added;
              state.peakPopulation = Math.max(state.peakPopulation, state.population);
              state.happiness = Math.min(100, state.happiness + 4);
              addLog("good", `Welcomed ${added} new colonists from orbital transport.`);
              SoundEngine.good();
            }
          },
          {
            label: "Accept Supplies (+16🌱 +14⚡)",
            style: "btn-secondary",
            run: () => {
              state.food = Math.min(caps.foodMax, state.food + 16);
              state.energy = Math.min(caps.energyMax, state.energy + 14);
              addLog("good", "Received supply transfer (+16 Food, +14 Energy) from passing shuttle.");
              SoundEngine.good();
            }
          }
        ]
      },
      {
        id: "resource_discovery",
        icon: "💎",
        tag: "SURVEY DISCOVERY",
        title: "Subsurface Thermal Cache",
        desc: "Autonomous probes uncovered a geothermal pocket and preserved nutrient algae beneath Sector Ridge.",
        effectsText: ["⚡ +24 Energy Reserve", "🌱 +18 Food Stockpile", "💠 +3 Colony Happiness"],
        actions: [
          {
            label: "Harvest Cache",
            style: "btn-accent",
            run: () => {
              state.energy = Math.min(caps.energyMax, state.energy + 24);
              state.food = Math.min(caps.foodMax, state.food + 18);
              state.happiness = Math.min(100, state.happiness + 3);
              addLog("good", "Thermal Cache harvested: +24 Energy and +18 Food!");
              SoundEngine.good();
            }
          }
        ]
      },
      {
        id: "research_breakthrough",
        icon: "🔬",
        tag: "SCIENCE BREAKTHROUGH",
        title: "Successful Research Milestone",
        desc: "Colony scientists decoded alien mineral isotopes, accelerating technological development.",
        effectsText: [
          `🔬 +${hasLab ? 22 : 14} Research Points`,
          "💠 +4 Colony Happiness"
        ],
        actions: [
          {
            label: "Archive Data",
            style: "btn-violet",
            run: () => {
              const rp = hasLab ? 22 : 14;
              state.researchPoints += rp;
              state.happiness = Math.min(100, state.happiness + 4);
              addLog("tech", `Research breakthrough yielded +${rp} RP!`);
              SoundEngine.good();
            }
          }
        ]
      }
    ];

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    state.eventsSurvived += 1;
    openEventModal(chosen);
  }

  function addActiveEffect(effect) {
    state.activeEffects = state.activeEffects.filter((e) => e.id !== effect.id);
    state.activeEffects.push(effect);
  }

  /* ------------------------------------------------------------------------
     STAGE PROGRESSION, VICTORY & LOSS CONDITIONS
  ------------------------------------------------------------------------ */
  function checkStageCompletion() {
    if (state.status !== "playing") return false;
    const cfg = STAGES[state.stage];
    const allMet = cfg.objectives.every((obj) => obj.check(state));
    if (!allMet) return false;

    if (state.stage < 3) {
      const completedStage = state.stage;
      state.stage += 1;
      state.daysInStage = 0;

      // Supply drop reward
      const caps = getCaps();
      const bonusEnergy = completedStage === 1 ? 25 : 30;
      const bonusFood = completedStage === 1 ? 20 : 25;
      state.energy = Math.min(caps.energyMax, state.energy + bonusEnergy);
      state.food = Math.min(caps.foodMax, state.food + bonusFood);

      addLog("good", `STAGE ${completedStage} (${cfg.name}) COMPLETE! Advancing to Stage ${state.stage}.`);
      SoundEngine.stageClear();
      openStageModal(completedStage, state.stage, bonusEnergy, bonusFood);
      saveGame();
      renderAll();
      return true;
    }

    // Stage 3 Complete -> VICTORY!
    triggerVictory();
    return true;
  }

  function checkLossConditions() {
    let reason = "";
    if (state.population <= 0) {
      reason = "Colony population fell to zero. No colonists survived to maintain Outpost G0078.";
    } else if (state.criticalFoodDays >= 3) {
      reason = "Catastrophic famine: Food reserves remained empty for 3 consecutive days.";
    } else if (state.criticalEnergyDays >= 3) {
      reason = "Total life-support blackout: Energy reserves remained depleted for 3 consecutive days.";
    } else if (state.criticalHappyDays >= 3) {
      reason = "Colony mutiny: Morale collapsed below 10% for 3 consecutive days.";
    }

    if (!reason) return false;

    state.status = "gameover";
    state.failReason = reason;
    SoundEngine.bad();
    localStorage.removeItem(SAVE_KEY);
    showGameOverScreen();
    return true;
  }

  function triggerVictory() {
    state.status = "victory";
    SoundEngine.stageClear();
    localStorage.removeItem(SAVE_KEY);
    showVictoryScreen();
  }

  function calculateRating() {
    const score =
      state.happiness * 1.1 +
      state.population * 1.4 +
      state.unlockedTechs.length * 8 +
      state.totalBuildingsConstructed * 3 -
      Math.max(0, state.day - 26) * 0.8;

    if (score >= 175) return "S";
    if (score >= 145) return "A";
    if (score >= 115) return "B";
    return "C";
  }

  /* ------------------------------------------------------------------------
     MODALS & SCREENS
  ------------------------------------------------------------------------ */
  function showScreen(screenId) {
    document.querySelectorAll(".screen").forEach((el) => el.classList.remove("active"));
    const target = document.getElementById(screenId);
    if (target) target.classList.add("active");
  }

  function openModal(id) {
    modalLock = true;
    const el = document.getElementById(id);
    if (el) el.classList.remove("hidden");
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
    const anyOpen = document.querySelector(".modal-backdrop:not(.hidden)");
    modalLock = Boolean(anyOpen);
  }

  function openEventModal(ev) {
    document.getElementById("eventModalIcon").textContent = ev.icon;
    document.getElementById("eventModalTag").textContent = ev.tag;
    document.getElementById("eventModalTitle").textContent = ev.title;
    document.getElementById("eventModalDesc").textContent = ev.desc;

    const fxBox = document.getElementById("eventModalEffects");
    fxBox.innerHTML = ev.effectsText.map((line) => `<div>• ${line}</div>`).join("");

    const actionsEl = document.getElementById("eventModalActions");
    actionsEl.innerHTML = "";
    ev.actions.forEach((act) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `btn ${act.style || "btn-primary"}`;
      btn.textContent = act.label;
      if (act.disabled) btn.disabled = true;
      btn.addEventListener("click", () => {
        act.run();
        closeModal("eventModal");
        saveGame();
        renderAll();
        checkLossConditions();
      });
      actionsEl.appendChild(btn);
    });

    openModal("eventModal");
  }

  function openStageModal(prevStage, nextStage, bonusE, bonusF) {
    const nextCfg = STAGES[nextStage];
    document.getElementById("stageModalTitle").textContent = `STAGE ${prevStage} COMPLETE!`;
    document.getElementById("stageModalDesc").textContent =
      `Outpost G0078 is advancing to Stage ${nextStage}: ${nextCfg.name}. An orbital resupply pod has arrived!`;
    document.getElementById("stageModalDetails").innerHTML = `
      <div>🎁 Resupply Bonus: <strong>+${bonusE}⚡ Energy</strong> &amp; <strong>+${bonusF}🌱 Food</strong></div>
      <div>⚠ New Conditions: <strong>${nextCfg.modifierLabel}</strong></div>
    `;
    openModal("stageModal");
  }

  function showVictoryScreen() {
    document.getElementById("victoryRating").textContent = calculateRating();
    document.getElementById("vicPop").textContent = state.population;
    document.getElementById("vicDays").textContent = `${state.day} Days`;
    document.getElementById("vicBuildings").textContent = `${countBuildings()} Active (${state.totalBuildingsConstructed} Built)`;
    document.getElementById("vicHappy").textContent = `${state.happiness}%`;
    showScreen("victoryScreen");
  }

  function showGameOverScreen() {
    document.getElementById("gameOverReason").textContent = state.failReason;
    document.getElementById("goDays").textContent = `${state.day} Days`;
    document.getElementById("goStage").textContent = `Stage ${state.stage}: ${STAGES[state.stage].name}`;
    document.getElementById("goPop").textContent = state.peakPopulation;
    document.getElementById("goBuildings").textContent = state.totalBuildingsConstructed;
    showScreen("gameOverScreen");
  }

  /* ------------------------------------------------------------------------
     UI RENDERING
  ------------------------------------------------------------------------ */
  function renderAll(deltas = null) {
    if (state.status !== "playing") return;

    const caps = getCaps(state);
    const forecast = getDailyForecast(state);
    const stageCfg = STAGES[state.stage];

    // Top HUD
    document.getElementById("stageBadge").textContent = stageCfg.badge;
    document.getElementById("dayValue").textContent = state.day;

    setResourceValue("popValue", "resPopCard", state.population, !deltas);
    document.getElementById("popCapValue").textContent = `/ ${caps.popCap}`;
    updateResourceMeter("resPopCard", "popMeter", state.population, caps.popCap);
    const popDeltaEl = document.getElementById("popDelta");
    if (state.population >= caps.popCap) {
      popDeltaEl.textContent = "Housing Full";
      popDeltaEl.className = "res-delta negative";
    } else if (state.food > state.population * 1.3 && state.happiness >= 55) {
      popDeltaEl.textContent = `Growth ${Math.round(state.growthProgress * 100)}%`;
      popDeltaEl.className = "res-delta positive";
    } else {
      popDeltaEl.textContent = "Stagnant";
      popDeltaEl.className = "res-delta neutral";
    }

    setResourceValue("foodValue", "resFoodCard", state.food, !deltas);
    document.getElementById("foodMaxValue").textContent = `/ ${caps.foodMax}`;
    updateResourceMeter("resFoodCard", "foodMeter", state.food, caps.foodMax);
    const foodDeltaEl = document.getElementById("foodDelta");
    foodDeltaEl.textContent = `${forecast.foodNet >= 0 ? "+" : ""}${forecast.foodNet} / day`;
    foodDeltaEl.className = `res-delta ${forecast.foodNet >= 0 ? "positive" : "negative"}`;

    setResourceValue("energyValue", "resEnergyCard", state.energy, !deltas);
    document.getElementById("energyMaxValue").textContent = `/ ${caps.energyMax}`;
    updateResourceMeter("resEnergyCard", "energyMeter", state.energy, caps.energyMax);
    const energyDeltaEl = document.getElementById("energyDelta");
    energyDeltaEl.textContent = `${forecast.energyNet >= 0 ? "+" : ""}${forecast.energyNet} / day`;
    energyDeltaEl.className = `res-delta ${forecast.energyNet >= 0 ? "positive" : "negative"}`;

    document.getElementById("happyValue").textContent = `${state.happiness}%`;
    const happyDeltaEl = document.getElementById("happyDelta");
    happyDeltaEl.textContent = state.happiness >= 75 ? "Thriving" : state.happiness >= 50 ? "Stable" : "Strained";
    happyDeltaEl.className = `res-delta ${state.happiness >= 65 ? "positive" : state.happiness >= 45 ? "neutral" : "negative"}`;

    document.getElementById("researchValue").textContent = state.researchPoints;
    document.getElementById("researchDelta").textContent = `+${forecast.researchProd} / day`;

    // Flash resource cards on day change
    if (deltas) {
      flashCard("resFoodCard", deltas.food);
      flashCard("resEnergyCard", deltas.energy);
      flashCard("resPopCard", deltas.pop);
      flashCard("resHappyCard", deltas.happy);
    }

    document.getElementById("resFoodCard").classList.toggle("critical", state.food === 0);
    document.getElementById("resEnergyCard").classList.toggle("critical", state.energy === 0);
    document.getElementById("resHappyCard").classList.toggle("critical", state.happiness < 20);

    // Tech Affordable Badge
    const affordableTech = TECHNOLOGIES.some(
      (t) => !hasTech(t.id) && (!t.prereq || hasTech(t.prereq)) && state.researchPoints >= t.cost
    );
    document.getElementById("techBadgeCount").classList.toggle("hidden", !affordableTech);

    // Critical Banner
    const critBanner = document.getElementById("criticalBanner");
    const critText = document.getElementById("criticalBannerText");
    const warnings = [];
    if (state.criticalFoodDays > 0) warnings.push(`FAMINE WARNING: ${3 - state.criticalFoodDays} day(s) until collapse`);
    if (state.criticalEnergyDays > 0) warnings.push(`BLACKOUT WARNING: ${3 - state.criticalEnergyDays} day(s) until failure`);
    if (state.criticalHappyDays > 0) warnings.push(`MUTINY WARNING: ${3 - state.criticalHappyDays} day(s) until collapse`);
    if (warnings.length > 0) {
      critText.textContent = warnings.join("  |  ");
      critBanner.classList.remove("hidden");
    } else {
      critBanner.classList.add("hidden");
    }

    // Pause button label
    const pauseBtn = document.getElementById("pauseBtn");
    pauseBtn.textContent = paused ? "▶ RESUME" : "⏸ PAUSE";

    // Sustainability & Sector count
    document.getElementById("sustainabilityValue").textContent = `${forecast.sustainability}%`;
    document.getElementById("sectorCountBadge").textContent = `${countBuildings()} / ${TOTAL_SECTORS} Sectors`;

    renderStageTracker(stageCfg);
    renderBuildingDeck();
    renderColonyGrid();
    renderSectorInspector();
    renderTelemetry(forecast);
  }

  function flashCard(id, delta) {
    const el = document.getElementById(id);
    if (!el || !delta) return;
    el.classList.remove("flash-up", "flash-down");
    void el.offsetWidth; // trigger reflow
    el.classList.add(delta > 0 ? "flash-up" : "flash-down");
  }

  function setResourceValue(valueId, cardId, value, animateChange) {
    const valueElement = document.getElementById(valueId);
    const previousValue = Number(valueElement.textContent);
    valueElement.textContent = value;

    if (animateChange && Number.isFinite(previousValue) && previousValue !== value) {
      flashCard(cardId, value - previousValue);
    }
  }

  function updateResourceMeter(cardId, meterId, value, capacity) {
    const card = document.getElementById(cardId);
    const meter = document.getElementById(meterId);
    const safeCapacity = Math.max(1, capacity);
    const ratio = Math.max(0, Math.min(1, value / safeCapacity));
    const isLow = ratio <= 0.2;

    meter.querySelector(".res-meter-fill").style.width = `${ratio * 100}%`;
    meter.setAttribute("aria-valuenow", String(value));
    meter.setAttribute("aria-valuemax", String(capacity));
    meter.setAttribute("aria-valuetext", `${value} of ${capacity}${isLow ? ", low" : ""}`);
    card.classList.toggle("low", isLow);
  }

  function renderStageTracker(stageCfg) {
    document.getElementById("stageObjectiveTitle").textContent = `STAGE ${stageCfg.num} OBJECTIVES — ${stageCfg.name}`;
    document.getElementById("stageModifierText").textContent = stageCfg.modifierLabel;
    const list = document.getElementById("stageChecklist");
    list.innerHTML = stageCfg.objectives
      .map((obj) => {
        const done = obj.check(state);
        return `<div class="stage-goal ${done ? "done" : ""}">
          <span>${done ? "✔" : "○"}</span>
          <span>${obj.label}</span>
        </div>`;
      })
      .join("");
  }

  function getBuildingYieldLabel(type, level) {
    const def = BUILDINGS[type];
    const i = level - 1;
    if (type === "farm") return `+${def.foodOutput[i]}🌱/d`;
    if (type === "solar") return `+${def.energyOutput[i]}⚡/d`;
    if (type === "housing") return `+${def.popCapacity[i]}👥 Cap`;
    if (type === "water") return `+${def.waterPoints[i]}💧`;
    if (type === "research") return `+${def.researchOutput[i]}🔬/d`;
    if (type === "medical") return `+${def.happinessBonus[i]}💠`;
    return "";
  }

  function renderBuildingDeck() {
    const deck = document.getElementById("buildingDeck");
    deck.innerHTML = "";

    BUILDING_ORDER.forEach((id) => {
      const def = BUILDINGS[id];
      const builtCount = countType(state, id);
      const atLimit = builtCount >= def.limit;
      const cost = getBuildCost(id, 1);
      const canAfford = state.energy >= cost.energy && state.food >= cost.food;

      const card = document.createElement("div");
      card.className = `build-card ${selectedBlueprintId === id ? "selected-blueprint" : ""} ${atLimit ? "at-limit" : ""}`;
      card.innerHTML = `
        <div class="build-top">
          <div class="build-title-wrap">
            <div class="build-svg-thumb">${getBuildingSvg(id)}</div>
            <div>
              <div class="build-name">${def.name}</div>
              <div class="build-limit">${def.category} • Built ${builtCount}/${def.limit}</div>
            </div>
          </div>
          <span class="chip subtle">${getBuildingYieldLabel(id, 1)}</span>
        </div>
        <p class="build-desc">${def.desc}</p>
        <div class="build-footer">
          <div class="cost-tags">
            <span class="cost-pill ${state.energy < cost.energy ? "insufficient" : ""}">⚡ ${cost.energy}</span>
            <span class="cost-pill ${state.food < cost.food ? "insufficient" : ""}">🌱 ${cost.food}</span>
            ${def.energyUpkeep[0] > 0 ? `<span class="cost-pill">-${def.energyUpkeep[0]}⚡/d</span>` : ""}
          </div>
          <button type="button" class="btn btn-sm ${canAfford && !atLimit ? "btn-primary" : "btn-secondary"}" ${atLimit || !canAfford ? "disabled" : ""}>
            ${atLimit ? "MAXED" : "BUILD"}
          </button>
        </div>
      `;

      // Clicking card selects blueprint (or if empty sector selected, builds directly on button click)
      const buildBtn = card.querySelector("button");
      buildBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        constructBuilding(id, selectedSectorIdx);
      });

      card.addEventListener("click", () => {
        if (atLimit) return;
        SoundEngine.click();
        selectedBlueprintId = selectedBlueprintId === id ? null : id;
        document.getElementById("mapHintText").textContent = selectedBlueprintId
          ? `Click any open Sector on the map to place ${def.name}, or click BUILD.`
          : "Click an empty sector to build, or a facility to upgrade & manage";
        renderBuildingDeck();
        renderColonyGrid();
      });

      deck.appendChild(card);
    });
  }

  function renderColonyGrid() {
    const grid = document.getElementById("colonyGrid");
    grid.innerHTML = "";

    state.sectors.forEach((b, idx) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.dataset.sector = idx;
      const classes = ["sector-tile"];
      if (b) {
        classes.push("occupied");
        if (!b.active) classes.push("standby");
        if (b.justBuilt) classes.push("just-built");
      }
      if (selectedSectorIdx === idx) classes.push("selected");
      tile.className = classes.join(" ");

      if (!b) {
        tile.innerHTML = `
          <span class="sector-num">SEC-${String(idx + 1).padStart(2, "0")}</span>
          <span class="sector-empty-plus">+</span>
          <span class="sector-empty-lbl">${selectedBlueprintId ? `Place ${BUILDINGS[selectedBlueprintId].shortName}` : "Open Sector"}</span>
        `;
      } else {
        const def = BUILDINGS[b.type];
        const yieldText = getBuildingYieldLabel(b.type, b.level);

        tile.innerHTML = `
          <span class="sector-num">SEC-${String(idx + 1).padStart(2, "0")}</span>
          <span class="sector-lvl">Lv.${b.level}</span>
          <div class="sector-art">${getBuildingSvg(b.type)}</div>
          <div class="sector-title">${def.shortName}</div>
          <div class="sector-yield">${b.active ? yieldText : "STANDBY"}</div>
          <span class="sector-beacon"></span>
        `;
      }

      tile.addEventListener("click", () => {
        if (!b && selectedBlueprintId) {
          constructBuilding(selectedBlueprintId, idx);
          return;
        }
        SoundEngine.click();
        selectedSectorIdx = idx;
        renderColonyGrid();
        renderSectorInspector();
      });

      grid.appendChild(tile);
    });
  }

  function renderSectorInspector() {
    const box = document.getElementById("sectorInspector");
    if (selectedSectorIdx === null) {
      box.innerHTML = `<div class="inspector-empty">Select any sector above to inspect, construct, upgrade, or toggle power.</div>`;
      return;
    }

    const b = state.sectors[selectedSectorIdx];
    if (!b) {
      // Quick-build buttons for empty sector
      box.innerHTML = `
        <div class="inspector-info">
          <div>
            <h3>SECTOR ${selectedSectorIdx + 1} — OPEN PLOT</h3>
            <div class="inspector-meta">Choose a facility below or from the Construction Deck to build here:</div>
          </div>
        </div>
        <div class="inspector-actions">
          ${BUILDING_ORDER.map((id) => {
            const def = BUILDINGS[id];
            const cost = getBuildCost(id, 1);
            const ok = state.energy >= cost.energy && state.food >= cost.food && countType(state, id) < def.limit;
            return `<button type="button" class="btn btn-sm ${ok ? "btn-secondary" : ""}" data-quick-build="${id}" ${ok ? "" : "disabled"}>
              ${def.shortName} (${cost.energy}⚡/${cost.food}🌱)
            </button>`;
          }).join("")}
        </div>
      `;
      box.querySelectorAll("[data-quick-build]").forEach((btn) => {
        btn.addEventListener("click", () => constructBuilding(btn.dataset.quickBuild, selectedSectorIdx));
      });
      return;
    }

    const def = BUILDINGS[b.type];
    const isMax = b.level >= MAX_BUILDING_LEVEL;
    const upCost = !isMax ? getBuildCost(b.type, b.level + 1) : null;
    const canUp = upCost && state.energy >= upCost.energy && state.food >= upCost.food;
    const refund = Math.floor(getBuildCost(b.type, 1).energy * 0.5);
    const currentYield = getBuildingYieldLabel(b.type, b.level);
    const nextYield = !isMax ? getBuildingYieldLabel(b.type, b.level + 1) : null;

    box.innerHTML = `
      <div class="inspector-info">
        <div class="build-svg-thumb">${getBuildingSvg(b.type)}</div>
        <div>
          <h3>${def.name} (Lv.${b.level}) — Sector ${selectedSectorIdx + 1}</h3>
          <div class="inspector-meta">
            Status: <strong>${b.active ? "ONLINE" : "STANDBY"}</strong> •
            Output: <strong>${currentYield}</strong>${nextYield ? ` → <strong style="color:var(--cyan)">${nextYield}</strong> (Lv.${b.level + 1})` : ""} •
            Upkeep: <strong>${def.energyUpkeep[b.level - 1]}⚡/day</strong>
          </div>
        </div>
      </div>
      <div class="inspector-actions">
        ${
          isMax
            ? `<button type="button" class="btn btn-sm btn-secondary" disabled>MAX LEVEL</button>`
            : `<button type="button" id="insUpgradeBtn" class="btn btn-sm ${canUp ? "btn-primary" : "btn-secondary"}" ${canUp ? "" : "disabled"}>
                ⬆ UPGRADE (${upCost.energy}⚡ / ${upCost.food}🌱)
              </button>`
        }
        <button type="button" id="insPowerBtn" class="btn btn-sm btn-secondary">
          ${b.active ? "⏸ STANDBY" : "▶ POWER ON"}
        </button>
        <button type="button" id="insDemolishBtn" class="btn btn-sm btn-danger-ghost">
          🗑 DISMANTLE (+${refund}⚡)
        </button>
      </div>
    `;

    const upBtn = document.getElementById("insUpgradeBtn");
    if (upBtn) upBtn.addEventListener("click", () => upgradeSector(selectedSectorIdx));
    document.getElementById("insPowerBtn").addEventListener("click", () => toggleSectorPower(selectedSectorIdx));
    document.getElementById("insDemolishBtn").addEventListener("click", () => demolishSector(selectedSectorIdx));
  }

  function renderTelemetry(forecast) {
    document.getElementById("foodBreakdown").textContent = `+${forecast.foodProd} prod / -${forecast.foodUse} used`;
    const fBadge = document.getElementById("foodNetBadge");
    fBadge.textContent = `${forecast.foodNet >= 0 ? "+" : ""}${forecast.foodNet}`;
    fBadge.className = `b-net ${forecast.foodNet >= 0 ? "pos" : "neg"}`;

    document.getElementById("energyBreakdown").textContent = `+${forecast.energyProd} prod / -${forecast.energyUse} used`;
    const eBadge = document.getElementById("energyNetBadge");
    eBadge.textContent = `${forecast.energyNet >= 0 ? "+" : ""}${forecast.energyNet}`;
    eBadge.className = `b-net ${forecast.energyNet >= 0 ? "pos" : "neg"}`;

    document.getElementById("researchBreakdown").textContent = `Core + ${countType(state, "research", true)} Lab(s)`;
    const rBadge = document.getElementById("researchNetBadge");
    rBadge.textContent = `+${forecast.researchProd}`;
    rBadge.className = "b-net pos";

    const caps = getCaps(state);
    const gLabel = document.getElementById("growthProgressLabel");
    const gBadge = document.getElementById("growthRateBadge");
    if (state.population >= caps.popCap) {
      gLabel.textContent = "Build/upgrade Residential Hub";
      gBadge.textContent = "FULL";
      gBadge.className = "b-net neg";
    } else {
      gLabel.textContent = `${Math.round(state.growthProgress * 100)}% to +1 colonist`;
      gBadge.textContent = state.food > state.population * 1.3 && state.happiness >= 55 ? "ACTIVE" : "PAUSED";
      gBadge.className = `b-net ${state.happiness >= 55 ? "pos" : "neg"}`;
    }

    // Active Effects
    const fxList = document.getElementById("activeEffectsList");
    if (state.activeEffects.length === 0) {
      fxList.innerHTML = `<div class="effect-empty">Nominal planetary conditions.</div>`;
    } else {
      fxList.innerHTML = state.activeEffects
        .map(
          (ef) => `<div class="effect-pill ${ef.type}">
            <span>${ef.name}</span>
            <strong>${ef.daysLeft}d</strong>
          </div>`
        )
        .join("");
    }

    // Event Log
    const logList = document.getElementById("eventLogList");
    logList.innerHTML = state.log
      .slice(0, 25)
      .map(
        (entry) => `<div class="log-entry ${entry.type}">
          <span class="log-day">[D${entry.day}]</span>${entry.text}
        </div>`
      )
      .join("");
  }

  function renderResearchModal() {
    document.getElementById("modalRpValue").textContent = state.researchPoints;
    const grid = document.getElementById("researchGrid");
    grid.innerHTML = "";

    TECHNOLOGIES.forEach((tech) => {
      const unlocked = hasTech(tech.id);
      const prereqMet = !tech.prereq || hasTech(tech.prereq);
      const canBuy = !unlocked && prereqMet && state.researchPoints >= tech.cost;
      const prereqName = tech.prereq ? TECHNOLOGIES.find((t) => t.id === tech.prereq)?.name : null;

      const card = document.createElement("div");
      card.className = `tech-card ${unlocked ? "unlocked" : ""} ${!prereqMet ? "locked-prereq" : ""}`;
      card.innerHTML = `
        <div>
          <div class="tech-head">
            <span class="tech-cat">${tech.category}</span>
            <span class="tech-cost">${unlocked ? "UNLOCKED" : `${tech.cost} RP`}</span>
          </div>
          <h3>${tech.name}</h3>
          <p>${tech.desc}</p>
          ${!prereqMet ? `<p style="color:#fb923c;margin-top:4px;">Requires: ${prereqName}</p>` : ""}
        </div>
        <button type="button" class="btn btn-sm ${unlocked ? "btn-accent" : canBuy ? "btn-violet" : "btn-secondary"}" ${unlocked || !canBuy ? "disabled" : ""}>
          ${unlocked ? "✔ ACTIVE" : !prereqMet ? "LOCKED" : canBuy ? "RESEARCH TECH" : "NEED MORE RP"}
        </button>
      `;

      const btn = card.querySelector("button");
      if (!unlocked && canBuy) {
        btn.addEventListener("click", () => unlockTech(tech.id));
      }
      grid.appendChild(card);
    });
  }

  /* ------------------------------------------------------------------------
     LOGGING, TOASTS & PERSISTENCE
  ------------------------------------------------------------------------ */
  function addLog(type, text) {
    state.log.unshift({ day: state.day, type, text });
    if (state.log.length > 40) state.log.pop();
  }

  function showToast(msg, type = "info") {
    const container = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateX(14px)";
      el.style.transition = "all 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 3000);
  }

  function saveGame() {
    if (state.status !== "playing") return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function loadSavedGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.status !== "playing" || !Array.isArray(parsed.sectors)) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function startNewColony() {
    SoundEngine.init();
    SoundEngine.build();
    state = createInitialState();
    state.status = "playing";
    selectedSectorIdx = null;
    selectedBlueprintId = null;
    paused = false;
    autoProgress = 0;
    modalLock = false;
    saveGame();
    showScreen("gameScreen");
    renderAll();
    showToast("Colony Outpost G0078 initialized. Good luck, Commander!", "good");
  }

  function continueSavedColony() {
    const saved = loadSavedGame();
    if (!saved) {
      startNewColony();
      return;
    }
    SoundEngine.init();
    SoundEngine.click();
    state = saved;
    selectedSectorIdx = null;
    selectedBlueprintId = null;
    paused = false;
    autoProgress = 0;
    modalLock = false;
    showScreen("gameScreen");
    renderAll();
    showToast(`Resumed Outpost G0078 — Day ${state.day}.`, "good");
  }

  function refreshMenuContinueButton() {
    const btn = document.getElementById("continueColonyBtn");
    const saved = loadSavedGame();
    if (saved) {
      btn.classList.remove("hidden");
      btn.innerHTML = `<span class="btn-icon">▶</span> CONTINUE COLONY (DAY ${saved.day})`;
    } else {
      btn.classList.add("hidden");
    }
  }

  function toggleMute() {
    SoundEngine.init();
    SoundEngine.setMuted(!SoundEngine.muted);
    const label = SoundEngine.muted ? "🔇" : "🔊";
    document.getElementById("muteBtn").textContent = label;
    document.getElementById("menuMuteBtn").textContent = SoundEngine.muted ? "🔇 Audio: Off" : "🔊 Audio: On";
  }

  /* ------------------------------------------------------------------------
     EVENT LISTENERS & BOOTSTRAP
  ------------------------------------------------------------------------ */
  function bindEvents() {
    window.addEventListener("resize", initStars);

    // Main Menu
    document.getElementById("startColonyBtn").addEventListener("click", startNewColony);
    document.getElementById("continueColonyBtn").addEventListener("click", continueSavedColony);
    document.getElementById("howToPlayBtn").addEventListener("click", () => {
      SoundEngine.click();
      openModal("howToPlayModal");
    });
    document.getElementById("menuMuteBtn").addEventListener("click", toggleMute);

    // Top HUD Controls
    document.getElementById("nextDayBtn").addEventListener("click", () => {
      SoundEngine.init();
      advanceDay();
    });

    document.getElementById("pauseBtn").addEventListener("click", () => {
      SoundEngine.click();
      paused = !paused;
      renderAll();
    });

    document.getElementById("researchBtn").addEventListener("click", () => {
      SoundEngine.click();
      renderResearchModal();
      openModal("researchModal");
    });

    document.getElementById("muteBtn").addEventListener("click", toggleMute);

    document.getElementById("helpInGameBtn").addEventListener("click", () => {
      SoundEngine.click();
      openModal("howToPlayModal");
    });

    document.getElementById("restartBtn").addEventListener("click", () => {
      SoundEngine.click();
      openModal("confirmRestartModal");
    });

    document.getElementById("confirmRestartBtn").addEventListener("click", () => {
      closeModal("confirmRestartModal");
      startNewColony();
    });

    document.getElementById("stageContinueBtn").addEventListener("click", () => {
      SoundEngine.click();
      closeModal("stageModal");
    });

    // End Screens
    document.getElementById("playAgainBtn").addEventListener("click", startNewColony);
    document.getElementById("restartColonyBtn").addEventListener("click", startNewColony);
    document.getElementById("victoryMenuBtn").addEventListener("click", () => {
      state.status = "menu";
      refreshMenuContinueButton();
      showScreen("mainMenuScreen");
    });
    document.getElementById("gameOverMenuBtn").addEventListener("click", () => {
      state.status = "menu";
      refreshMenuContinueButton();
      showScreen("mainMenuScreen");
    });

    // Generic Modal Close Triggers
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        SoundEngine.click();
        closeModal(btn.dataset.closeModal);
      });
    });

    // Close modals on backdrop click (except eventModal/stageModal where choice is required)
    ["researchModal", "howToPlayModal", "confirmRestartModal"].forEach((id) => {
      const backdrop = document.getElementById(id);
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(id);
      });
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (state.status !== "playing" || modalLock) return;
      if (e.code === "Space") {
        e.preventDefault();
        paused = !paused;
        renderAll();
      } else if (e.code === "KeyN") {
        advanceDay();
      }
    });
  }

  function boot() {
    initStars();
    bindEvents();
    refreshMenuContinueButton();
    requestAnimationFrame(gameLoop);
  }

  boot();
})();
