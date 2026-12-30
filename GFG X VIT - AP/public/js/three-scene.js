/**
 * GFG × VIT-AP — Three.js + Poly Haven Winter Hero Scene
 * Uses real Poly Haven winter_evening_1k.hdr (HDRI environment)
 * and real Poly Haven snow_02 PBR maps (diffuse, roughness, normal).
 */
import * as THREE from 'three';
import { RGBELoader } from '../vendor/RGBELoader.js';

const canvas = document.getElementById('three-hero');
if (canvas) {
  initHeroScene(canvas);
}

function initHeroScene(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    console.warn('WebGL unavailable, skipping 3D hero:', err);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070b09, 0.068);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  camera.position.set(0, 1.1, 8.6);

  // Subtle winter key & festive rim lighting
  const ambLight = new THREE.AmbientLight(0xcde2dd, 0.45);
  scene.add(ambLight);

  const emeraldLight = new THREE.PointLight(0x49c469, 26, 22, 1.8);
  emeraldLight.position.set(-4.5, 3.2, 3.5);
  scene.add(emeraldLight);

  const berryLight = new THREE.PointLight(0xe13447, 16, 18, 1.8);
  berryLight.position.set(5.2, 1.2, 2.2);
  scene.add(berryLight);

  const goldLight = new THREE.DirectionalLight(0xf6df98, 1.4);
  goldLight.position.set(3.5, 7, 5);
  scene.add(goldLight);

  // Real Poly Haven HDRI environment (winter_evening_1k.hdr)
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rgbeLoader = new RGBELoader();
  rgbeLoader.load(
    './assets/winter_evening_1k.hdr',
    (hdrTexture) => {
      hdrTexture.mapping = THREE.EquirectangularReflectionMapping;
      const envMap = pmrem.fromEquirectangular(hdrTexture).texture;
      scene.environment = envMap;
      hdrTexture.dispose();
    },
    undefined,
    (err) => {
      console.warn('Poly Haven HDR fallback active:', err);
    }
  );

  // Hero Sculpture Cluster (positioned gracefully right-of-center)
  const sculpture = new THREE.Group();
  sculpture.position.set(2.85, 0.55, -0.4);
  scene.add(sculpture);

  // Frosted crystalline icosahedron core (glass ornament catching HDRI)
  const coreGeo = new THREE.IcosahedronGeometry(1.38, 1);
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf7f0,
    metalness: 0.08,
    roughness: 0.14,
    transmission: 0.82,
    thickness: 1.4,
    ior: 1.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.5,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  sculpture.add(coreMesh);

  // Crisp emerald wireframe cage (GFG tech edge)
  const wireGeo = new THREE.IcosahedronGeometry(1.68, 1);
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x49c469,
    wireframe: true,
    transparent: true,
    opacity: 0.34,
  });
  const wireMesh = new THREE.Mesh(wireGeo, wireMat);
  sculpture.add(wireMesh);

  // Inner glowing festive starlight heart
  const starGeo = new THREE.OctahedronGeometry(0.55, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xe7c873,
    emissive: 0xe7c873,
    emissiveIntensity: 1.6,
    metalness: 0.9,
    roughness: 0.15,
  });
  const starMesh = new THREE.Mesh(starGeo, starMat);
  sculpture.add(starMesh);

  // Champagne gold orbital rings
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xe7c873,
    metalness: 0.92,
    roughness: 0.22,
    emissive: 0x4a3812,
    emissiveIntensity: 0.35,
  });

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.022, 16, 120), ringMat);
  ring1.rotation.set(1.18, 0.35, 0.1);
  sculpture.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.014, 14, 120), ringMat);
  ring2.rotation.set(-0.72, 0.55, 0.4);
  sculpture.add(ring2);

  // Orbiting festive baubles (berry red + GFG emerald + champagne gold)
  const baubleColors = [0xd42f42, 0x2f8d46, 0xe7c873, 0xd42f42, 0x49c469];
  const baubles = [];
  for (let i = 0; i < baubleColors.length; i++) {
    const bGeo = new THREE.SphereGeometry(0.16 + (i % 2) * 0.06, 24, 24);
    const bMat = new THREE.MeshPhysicalMaterial({
      color: baubleColors[i],
      metalness: 0.72,
      roughness: 0.18,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.6,
    });
    const mesh = new THREE.Mesh(bGeo, bMat);
    const radius = 2.05 + (i % 3) * 0.42;
    const angle = (i / baubleColors.length) * Math.PI * 2;
    baubles.push({ mesh, radius, angle, speed: 0.28 + i * 0.07, yOff: (i - 2) * 0.35 });
    sculpture.add(mesh);
  }

  // Real Poly Haven Snow PBR Ground Horizon
  const texLoader = new THREE.TextureLoader();
  const snowDiff = texLoader.load('./assets/snow_diff.jpg');
  const snowRough = texLoader.load('./assets/snow_rough.jpg');
  const snowNor = texLoader.load('./assets/snow_nor.jpg');
  [snowDiff, snowRough, snowNor].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 4);
  });
  snowDiff.colorSpace = THREE.SRGBColorSpace;

  const groundGeo = new THREE.PlaneGeometry(42, 22, 72, 36);
  const posAttr = groundGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const wave =
      Math.sin(x * 0.32) * 0.38 +
      Math.cos(y * 0.48 + x * 0.18) * 0.26 +
      Math.sin(x * 0.85) * 0.08;
    posAttr.setZ(i, wave);
  }
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xd9e8e6,
    map: snowDiff,
    roughnessMap: snowRough,
    normalMap: snowNor,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.88,
    metalness: 0.04,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2.06;
  ground.position.set(0, -2.55, -2.2);
  scene.add(ground);

  // Stylized dark pine silhouettes along the horizon ridge
  const treeMat = new THREE.MeshStandardMaterial({
    color: 0x0b1f16,
    roughness: 0.85,
  });
  const treePositions = [
    [-7.5, -2.35, -7.2, 1.3],
    [-6.1, -2.25, -6.2, 0.95],
    [-4.8, -2.3, -8.5, 1.45],
    [-2.4, -2.38, -9.2, 1.1],
    [0.8, -2.4, -8.8, 1.25],
    [5.8, -2.25, -6.8, 1.2],
    [7.4, -2.3, -5.8, 1.5],
  ];
  for (const [tx, ty, tz, s] of treePositions) {
    const tGroup = new THREE.Group();
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.65 * s, 1.5 * s, 7), treeMat);
    c1.position.y = 0.75 * s;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.48 * s, 1.2 * s, 7), treeMat);
    c2.position.y = 1.45 * s;
    const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.32 * s, 0.9 * s, 7), treeMat);
    c3.position.y = 2.05 * s;
    tGroup.add(c1, c2, c3);
    tGroup.position.set(tx, ty, tz);
    scene.add(tGroup);
  }

  // Multi-depth 3D Snowfall Particle Cloud
  const snowCount = 720;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 24;
    snowPositions[i * 3 + 1] = Math.random() * 14 - 3;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 14;
    snowSpeeds[i] = 0.45 + Math.random() * 1.15;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xf4faf8,
    size: 0.068,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  scene.add(snowPoints);

  // Subtle responsive layout adjustment
  function resize() {
    const parent = canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    if (w < 820) {
      sculpture.position.set(0.0, 1.35, -2.2);
      sculpture.scale.setScalar(0.76);
    } else {
      sculpture.position.set(2.95, 0.45, -0.2);
      sculpture.scale.setScalar(1.0);
    }
  }
  resize();
  window.addEventListener('resize', resize);

  // Pointer & scroll parallax
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    },
    { passive: true }
  );

  // Animation loop
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const scrollRatio = Math.min(window.scrollY / Math.max(window.innerHeight, 1), 1.4);

    // Pause heavy rendering if hero scrolled completely out of view
    if (scrollRatio > 1.35) return;

    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;

    camera.position.x = pointer.x * 0.55;
    camera.position.y = 1.05 - pointer.y * 0.28 - scrollRatio * 0.6;
    camera.lookAt(0.4, 0.15 - scrollRatio * 0.4, 0);

    coreMesh.rotation.y = t * 0.24;
    coreMesh.rotation.x = Math.sin(t * 0.35) * 0.22;
    wireMesh.rotation.y = -t * 0.16;
    wireMesh.rotation.z = t * 0.08;
    starMesh.rotation.y = t * 0.8;
    starMesh.rotation.x = t * 0.45;
    starMesh.scale.setScalar(1 + Math.sin(t * 2.2) * 0.08);

    ring1.rotation.z = t * 0.14;
    ring2.rotation.x = -0.72 + Math.sin(t * 0.22) * 0.2;
    ring2.rotation.z = -t * 0.1;

    sculpture.position.y = (window.innerWidth < 820 ? 1.35 : 0.45) + Math.sin(t * 0.7) * 0.16;

    for (const b of baubles) {
      b.angle += dt * b.speed;
      b.mesh.position.set(
        Math.cos(b.angle) * b.radius,
        b.yOff + Math.sin(t * 1.1 + b.angle) * 0.18,
        Math.sin(b.angle) * b.radius * 0.62
      );
    }

    // Drift 3D snowflakes
    const arr = snowGeo.attributes.position.array;
    const mode = document.body.dataset.snow || 'flurry';
    const mult = mode === 'blizzard' ? 2.4 : mode === 'calm' ? 0.35 : 1.0;
    snowMat.opacity = mode === 'calm' ? 0.22 : mode === 'blizzard' ? 0.95 : 0.74;

    for (let i = 0; i < snowCount; i++) {
      const idx = i * 3;
      arr[idx + 1] -= snowSpeeds[i] * dt * 0.8 * mult;
      arr[idx] += Math.sin(t * 0.8 + i) * dt * 0.22 * mult;
      if (arr[idx + 1] < -3.2) {
        arr[idx + 1] = 10.5;
        arr[idx] = (Math.random() - 0.5) * 24;
      }
    }
    snowGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
  }
  animate();
}
