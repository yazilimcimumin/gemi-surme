import * as THREE from 'three';

const TAU = Math.PI * 2;
const TERRAIN_COLORS = [
  new THREE.Color('#bda77b'),
  new THREE.Color('#82936d'),
  new THREE.Color('#536f5d'),
];

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function terrainRadius(angle, seed, radius) {
  return radius * (
    1
    + 0.09 * Math.sin(angle * 3 + seed)
    + 0.06 * Math.cos(angle * 5 - seed * 0.7)
    + 0.035 * Math.sin(angle * 8 + seed * 1.6)
  );
}

function createIslandGeometry(radius, seed) {
  const segments = 48;
  const rings = 10;
  const positions = [];
  const colors = [];
  const indices = [];

  for (let ring = 0; ring <= rings; ring += 1) {
    const fraction = ring / rings;
    for (let segment = 0; segment < segments; segment += 1) {
      const angle = (segment / segments) * TAU;
      const edgeRadius = terrainRadius(angle, seed, radius);
      const distance = edgeRadius * fraction;
      const shore = Math.max(0, 1 - fraction);
      const hills = Math.max(
        0,
        Math.sin(angle * 2 + seed) * 0.44
          + Math.cos(angle * 3 - seed * 0.5) * 0.31
          + Math.sin(angle * 5 + seed * 0.8) * 0.25,
      );
      const height = 0.12 + Math.pow(shore, 0.62) * (1.7 + hills * 8);
      positions.push(Math.cos(angle) * distance, height, Math.sin(angle) * distance);

      const terrainColor = fraction > 0.82
        ? TERRAIN_COLORS[0]
        : fraction > 0.53
          ? TERRAIN_COLORS[1]
          : TERRAIN_COLORS[2];
      const tint = 0.91 + 0.12 * Math.sin(angle * 7 + seed + ring);
      colors.push(terrainColor.r * tint, terrainColor.g * tint, terrainColor.b * tint);
    }
  }

  for (let ring = 0; ring < rings; ring += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const next = (segment + 1) % segments;
      const a = ring * segments + segment;
      const b = ring * segments + next;
      const c = (ring + 1) * segments + segment;
      const d = (ring + 1) * segments + next;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addRock(parent, x, y, z, scale, rotation, rockMaterial) {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMaterial);
  rock.position.set(x, y, z);
  rock.scale.set(scale * 1.25, scale * 0.75, scale);
  rock.rotation.set(rotation * 0.3, rotation, rotation * 0.2);
  rock.castShadow = true;
  rock.receiveShadow = true;
  parent.add(rock);
}

function addTree(parent, x, y, z, scale, treeMaterials) {
  const tree = new THREE.Group();
  tree.position.set(x, y, z);
  tree.scale.setScalar(scale);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 1.35, 7), treeMaterials.trunk);
  trunk.position.y = 0.66;
  trunk.castShadow = true;
  tree.add(trunk);

  for (let layer = 0; layer < 3; layer += 1) {
    const foliage = new THREE.Mesh(
      new THREE.ConeGeometry(0.85 - layer * 0.14, 1.35, 8),
      treeMaterials.leaves,
    );
    foliage.position.y = 1.15 + layer * 0.58;
    foliage.castShadow = true;
    tree.add(foliage);
  }

  parent.add(tree);
}

function createLighthouse(parent) {
  const lighthouse = new THREE.Group();
  lighthouse.position.set(1, 0, -1.5);
  const white = new THREE.MeshStandardMaterial({ color: '#eee8d7', roughness: 0.6 });
  const red = new THREE.MeshStandardMaterial({ color: '#a94d3b', roughness: 0.58 });
  const dark = new THREE.MeshStandardMaterial({ color: '#293d43', roughness: 0.5, metalness: 0.2 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.5, 15, 12), white);
  tower.position.y = 7.5;
  tower.castShadow = true;
  lighthouse.add(tower);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.25, 1.7, 12), red);
  stripe.position.y = 7;
  stripe.castShadow = true;
  lighthouse.add(stripe);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 2.7, 12), dark);
  lantern.position.y = 16.4;
  lantern.castShadow = true;
  lighthouse.add(lantern);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.5, 12), red);
  roof.position.y = 18.5;
  roof.castShadow = true;
  lighthouse.add(roof);

  const lamp = new THREE.PointLight(0xffe6a8, 0, 115, 2);
  lamp.position.y = 16.5;
  lighthouse.add(lamp);

  const beamPivot = new THREE.Group();
  beamPivot.position.y = 16.5;
  const beamMaterial = new THREE.MeshBasicMaterial({
    color: '#ffe9b2',
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(7.5, 48, 24, 1, true), beamMaterial);
  beam.rotation.z = -Math.PI / 2;
  beam.position.x = 24;
  beam.visible = false;
  beamPivot.add(beam);
  lighthouse.add(beamPivot);
  parent.add(lighthouse);
  return { beamPivot, lamp, beamMaterial };
}

function addPier(scene, x, z, length, width, colliders) {
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.55, length),
    new THREE.MeshStandardMaterial({ color: '#897b63', roughness: 0.84 }),
  );
  deck.position.set(x, 0.55, z);
  deck.castShadow = true;
  deck.receiveShadow = true;
  scene.add(deck);

  const pileMaterial = new THREE.MeshStandardMaterial({ color: '#493f34', roughness: 0.94 });
  const count = Math.floor(length / 3);
  for (let index = 0; index <= count; index += 1) {
    const pileZ = z - length / 2 + index * 3;
    for (const side of [-1, 1]) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.9, 7), pileMaterial);
      pile.position.set(x + side * (width / 2 - 0.18), -0.02, pileZ);
      pile.castShadow = true;
      scene.add(pile);
    }
  }

  colliders.push({
    type: 'box',
    kind: 'pier',
    x,
    z,
    halfWidth: width / 2,
    halfLength: length / 2,
  });
}

function addDockMarker(scene, target, color) {
  const marker = new THREE.Group();
  marker.position.set(target.x, 0.08, target.z);
  const ringMaterial = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.55, 64), ringMaterial);
  ring.rotation.x = -Math.PI / 2;
  marker.add(ring);
  const inner = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.48, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, side: THREE.DoubleSide }),
  );
  inner.rotation.x = -Math.PI / 2;
  marker.add(inner);
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 5, 8),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.42 }),
  );
  beacon.position.y = 2.8;
  marker.add(beacon);
  scene.add(marker);
  target.marker = marker;
}

export class WorldBuilder {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.islands = [];
    this.harbors = [];
    this.beams = [];
    this.harborLights = [];
    this.nightMode = false;
    this.buildIslands();
    this.buildHarbors();
  }

  buildIslands() {
    const specs = [
      { x: 78, z: -64, radius: 34, seed: 1.3, name: 'Fener Adası', lighthouse: true },
      { x: -76, z: -83, radius: 27, seed: 3.1, name: 'Çam Adası' },
      { x: 92, z: 89, radius: 31, seed: 5.2, name: 'Kuzey Sığlığı' },
      { x: -112, z: 82, radius: 24, seed: 7.7, name: 'Gri Kayalık' },
    ];
    const groundMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.93,
      flatShading: true,
    });
    const rockMaterial = new THREE.MeshStandardMaterial({ color: '#77766a', roughness: 0.95, flatShading: true });
    const treeMaterials = {
      trunk: new THREE.MeshStandardMaterial({ color: '#61503d', roughness: 0.98 }),
      leaves: new THREE.MeshStandardMaterial({ color: '#456650', roughness: 0.95, flatShading: true }),
    };

    for (const spec of specs) {
      const island = new THREE.Group();
      island.position.set(spec.x, 0, spec.z);
      island.name = spec.name;
      const ground = new THREE.Mesh(createIslandGeometry(spec.radius, spec.seed), groundMaterial);
      ground.receiveShadow = true;
      ground.castShadow = true;
      island.add(ground);

      const random = seededRandom(Math.floor(spec.seed * 1000));
      for (let index = 0; index < 17; index += 1) {
        const angle = random() * TAU;
        const distance = spec.radius * (0.78 + random() * 0.27);
        addRock(
          island,
          Math.cos(angle) * distance,
          0.4 + random() * 0.5,
          Math.sin(angle) * distance,
          0.8 + random() * 2.1,
          random() * TAU,
          rockMaterial,
        );
      }

      const treeCount = spec.lighthouse ? 8 : 19;
      for (let index = 0; index < treeCount; index += 1) {
        const angle = random() * TAU;
        const distance = spec.radius * (0.22 + random() * 0.48);
        addTree(
          island,
          Math.cos(angle) * distance,
          0.8 + random() * 1.8,
          Math.sin(angle) * distance,
          0.72 + random() * 0.72,
          treeMaterials,
        );
      }

      if (spec.lighthouse) {
        this.beams.push(createLighthouse(island));
      }

      this.scene.add(island);
      this.islands.push({ x: spec.x, z: spec.z, radius: spec.radius, name: spec.name });
      this.colliders.push({
        type: 'circle',
        kind: 'island',
        x: spec.x,
        z: spec.z,
        radius: spec.radius * 0.95,
        name: spec.name,
      });
    }
  }

  buildHarbors() {
    const harborSpecs = [
      { name: 'Fener Koyu', x: 0, z: -145, heading: 0 },
      { name: 'Doğu İskelesi', x: 165, z: -8, heading: 0 },
      { name: 'Çam Adası İskelesi', x: -162, z: 14, heading: 0 },
    ];
    const buoyMaterial = new THREE.MeshStandardMaterial({
      color: '#dfbd73',
      roughness: 0.38,
      metalness: 0.15,
      emissive: '#e7aa3b',
      emissiveIntensity: 0,
    });
    const buoyPositions = [
      [-7.8, -8.5], [7.8, -8.5], [-7.8, 8.5], [7.8, 8.5],
    ];

    for (const spec of harborSpecs) {
      const harbor = {
        ...spec,
        berth: { x: spec.x, z: spec.z, heading: spec.heading, halfWidth: 3.8, halfLength: 7.2 },
      };
      const harborGroup = new THREE.Group();
      harborGroup.position.set(spec.x, 0, spec.z);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.42, 0.12),
        new THREE.MeshStandardMaterial({ color: '#eee5ce', roughness: 0.7 }),
      );
      sign.position.set(0, 2.2, 10.1);
      sign.castShadow = true;
      harborGroup.add(sign);
      const signPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, 2.1, 7),
        new THREE.MeshStandardMaterial({ color: '#5d5547', roughness: 0.82 }),
      );
      signPole.position.set(0, 1.05, 10.1);
      harborGroup.add(signPole);
      this.scene.add(harborGroup);

      const pierLength = 21;
      addPier(this.scene, spec.x - 5, spec.z, pierLength, 0.9, this.colliders);
      addPier(this.scene, spec.x + 5, spec.z, pierLength, 0.9, this.colliders);

      const pierLights = [];
      for (const offsetZ of [-8, 8]) {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.12, 4.2, 8),
          new THREE.MeshStandardMaterial({ color: '#4b4d48', roughness: 0.75, metalness: 0.3 }),
        );
        pole.position.set(spec.x, 2.1, spec.z + offsetZ);
        pole.castShadow = true;
        this.scene.add(pole);
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 10, 8),
          new THREE.MeshStandardMaterial({
            color: '#ffe6ad',
            emissive: '#ffd076',
            emissiveIntensity: 0,
          }),
        );
        bulb.position.set(spec.x, 4.2, spec.z + offsetZ);
        this.scene.add(bulb);
        const point = new THREE.PointLight('#ffd994', 0, 25, 2);
        point.position.copy(bulb.position);
        this.scene.add(point);
        pierLights.push({ point, bulb });
      }
      this.harborLights.push(...pierLights);

      const buoyLights = [];
      for (const [offsetX, offsetZ] of buoyPositions) {
        const buoy = new THREE.Group();
        buoy.position.set(spec.x + offsetX, 0, spec.z + offsetZ);
        const float = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8), buoyMaterial);
        float.scale.set(1, 0.72, 1);
        float.position.y = 0.35;
        float.castShadow = true;
        buoy.add(float);
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.22, 0.22, 8),
          new THREE.MeshStandardMaterial({ color: '#f1ead8', roughness: 0.6 }),
        );
        cap.position.y = 0.8;
        buoy.add(cap);
        const buoyLamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 8, 6),
          new THREE.MeshStandardMaterial({
            color: '#fff3d4',
            emissive: '#ffd267',
            emissiveIntensity: 0,
          }),
        );
        buoyLamp.position.y = 0.95;
        buoy.add(buoyLamp);
        const buoyPoint = new THREE.PointLight('#ffce72', 0, 8, 2);
        buoyPoint.position.y = 1;
        buoy.add(buoyPoint);
        this.scene.add(buoy);
        buoyLights.push({ point: buoyPoint, bulb: buoyLamp });
        this.colliders.push({
          type: 'circle',
          kind: 'buoy',
          x: buoy.position.x,
          z: buoy.position.z,
          radius: 0.58,
          name: `${spec.name} mooring buoy`,
        });
      }

      addDockMarker(this.scene, harbor.berth, '#e8c77e');
      harbor.lights = { pierLights, buoyLights };
      this.harbors.push(harbor);
    }

    this.activateHarbor(0);
  }

  activateHarbor(index) {
    this.harbors.forEach((harbor, harborIndex) => {
      if (harbor.berth.marker) harbor.berth.marker.visible = harborIndex === index;
    });
  }

  setNightMode(enabled) {
    this.nightMode = enabled;
    for (const { lamp, beamMaterial, beamPivot } of this.beams) {
      lamp.intensity = enabled ? 30 : 0;
      beamMaterial.opacity = enabled ? 0.12 : 0;
      beamPivot.children[0].visible = enabled;
    }

    for (const { point, bulb } of this.harborLights) {
      point.intensity = enabled ? 8 : 0;
      bulb.material.emissiveIntensity = enabled ? 2.2 : 0;
    }
    for (const harbor of this.harbors) {
      for (const { point, bulb } of harbor.lights.buoyLights) {
        point.intensity = enabled ? 2.5 : 0;
        bulb.material.emissiveIntensity = enabled ? 2.8 : 0;
      }
    }
  }

  update(deltaTime) {
    for (const { beamPivot } of this.beams) beamPivot.rotation.y += deltaTime * 0.38;
    this.lightTime = (this.lightTime ?? 0) + deltaTime;
    const blink = 0.45 + (Math.sin(this.lightTime * 3.2) + 1) * 0.48;
    for (const harbor of this.harbors) {
      if (harbor.berth.marker?.visible) {
        harbor.berth.marker.rotation.y += deltaTime * 0.12;
        harbor.berth.marker.children[0].material.opacity = 0.58 + Math.sin(this.lightTime * 1.2) * 0.12;
      }
      for (const { point, bulb } of harbor.lights.buoyLights) {
        if (this.nightMode) {
          point.intensity = 2.5 * blink;
          bulb.material.emissiveIntensity = 2.8 * blink;
        }
      }
    }
  }
}
