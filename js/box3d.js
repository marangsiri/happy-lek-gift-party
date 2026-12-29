/* A real 3D gift box (three.js). Falls back to the CSS box when WebGL or the library is unavailable.
   Wrapping paper and stage pictures were generated with ChatGPT for this party. */
(function () {
  'use strict';
  var App = window.App, h = App.h;
  var LIB = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
  var loading = null;

  function load() {
    if (!loading) {
      loading = import(LIB);
      loading.catch(function () { loading = null; });
    }
    return loading;
  }

  /* App.giftScene(host) -> { shake(), open() }; host is an empty positioned element */
  App.giftScene = function (host) {
    var state = { shakeAt: 0, openAt: 0 };
    /* the drawn box shows at once, and stays if the 3D one cannot load (slow Wi-Fi, no WebGL) */
    var flat = null;
    function showFlat() {
      host.textContent = '';
      flat = App.giftBox('red', 'mega');
      host.appendChild(flat);
      if (state.openAt) flat.classList.add('open'); else if (state.shakeAt) flat.classList.add('shaking');
    }
    showFlat();
    load().then(function (T) {
      try { build(T, host, state); flat = null; } catch (e) { showFlat(); }
    }, function () {});
    return {
      shake: function () { state.shakeAt = performance.now(); if (flat) flat.classList.add('shaking'); },
      open: function () {
        state.openAt = performance.now();
        if (flat) { flat.classList.remove('shaking'); flat.classList.add('open'); }
      }
    };
  };

  function build(T, host, state) {
    var renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    var cv = renderer.domElement;
    cv.className = 'box3d';
    cv.setAttribute('aria-label', 'กล่องของขวัญสามมิติ');
    host.textContent = '';
    host.appendChild(cv);

    var scene = new T.Scene();
    var camera = new T.PerspectiveCamera(38, 1, 0.1, 100);
    var textures = new T.TextureLoader();
    var env = textures.load('assets/box-stage.jpg');
    env.mapping = T.EquirectangularReflectionMapping;
    env.colorSpace = T.SRGBColorSpace;
    scene.environment = env;
    var paper = textures.load('assets/box-paper.jpg');
    paper.colorSpace = T.SRGBColorSpace;
    paper.wrapS = paper.wrapT = T.RepeatWrapping;
    paper.anisotropy = 8;

    var wrap = new T.MeshStandardMaterial({ map: paper, roughness: 0.34, metalness: 0.3, envMapIntensity: 0.9 });
    var gold = new T.MeshStandardMaterial({ color: 0xffc64d, roughness: 0.26, metalness: 0.85, envMapIntensity: 1.6, emissive: 0x3a2200 });
    var inside = new T.MeshStandardMaterial({ color: 0x5a0814, roughness: 0.8, emissive: 0xffb53d, emissiveIntensity: 0, side: T.DoubleSide });

    scene.add(new T.HemisphereLight(0xfff1d6, 0x3a0a10, 0.9));
    var key = new T.SpotLight(0xffe6bd, 140, 30, 0.6, 0.6, 1.6);
    key.position.set(2.5, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    scene.add(key);
    var rim = new T.DirectionalLight(0xff9a5c, 1.4);
    rim.position.set(-5, 3, -3);
    scene.add(rim);

    var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: 0.45 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    function block(w, height, d, mat, x, y, z, parent) {
      var m = new T.Mesh(new T.BoxGeometry(w, height, d), mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    /* the body is open at the top, so the light can come out */
    var box = new T.Group();
    box.rotation.y = 0.6;
    scene.add(box);
    var S = 2.2, H = 1.7, TH = 0.07, R = 0.34, half = S / 2;
    block(S, TH, S, wrap, 0, TH / 2, 0, box);
    block(S, H, TH, wrap, 0, H / 2, half - TH / 2, box);
    block(S, H, TH, wrap, 0, H / 2, -half + TH / 2, box);
    block(TH, H, S - TH * 2, wrap, half - TH / 2, H / 2, 0, box);
    block(TH, H, S - TH * 2, wrap, -half + TH / 2, H / 2, 0, box);
    block(R, H, 0.03, gold, 0, H / 2, half + 0.012, box);
    block(R, H, 0.03, gold, 0, H / 2, -half - 0.012, box);
    block(0.03, H, R, gold, half + 0.012, H / 2, 0, box);
    block(0.03, H, R, gold, -half - 0.012, H / 2, 0, box);
    var core = new T.Mesh(new T.PlaneGeometry(S - TH * 2, S - TH * 2), inside);
    core.rotation.x = -Math.PI / 2;
    core.position.y = H * 0.55;
    box.add(core);

    var lid = new T.Group();
    lid.position.y = H;
    box.add(lid);
    var L = S + 0.16, LH = 0.42;
    block(L, TH, L, wrap, 0, LH - TH / 2, 0, lid);
    block(L, LH, TH, wrap, 0, LH / 2 - 0.02, L / 2 - TH / 2, lid);
    block(L, LH, TH, wrap, 0, LH / 2 - 0.02, -L / 2 + TH / 2, lid);
    block(TH, LH, L - TH * 2, wrap, L / 2 - TH / 2, LH / 2 - 0.02, 0, lid);
    block(TH, LH, L - TH * 2, wrap, -L / 2 + TH / 2, LH / 2 - 0.02, 0, lid);
    block(R, 0.03, L + 0.03, gold, 0, LH + 0.012, 0, lid);
    block(L + 0.03, 0.03, R, gold, 0, LH + 0.014, 0, lid);
    [1, -1].forEach(function (s) {
      block(R, LH, 0.03, gold, 0, LH / 2 - 0.02, s * (L / 2 + 0.012), lid);
      block(0.03, LH, R, gold, s * (L / 2 + 0.012), LH / 2 - 0.02, 0, lid);
    });

    /* satin bow: flat ribbon loops and two tails */
    function ribbon(points, closed, width) {
      var curve = new T.CatmullRomCurve3(points.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }), closed, 'catmullrom', 0.6);
      var n = 60, pos = [], index = [];
      for (var i = 0; i <= n; i++) {
        var p = curve.getPoint(i / n);
        pos.push(p.x, p.y, p.z - width / 2, p.x, p.y, p.z + width / 2);
        if (i < n) { var a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      var mat = gold.clone(); mat.side = T.DoubleSide;
      var m = new T.Mesh(g, mat);
      m.castShadow = true;
      return m;
    }
    var bow = new T.Group();
    bow.position.y = LH + 0.04;
    bow.rotation.y = -0.6;
    lid.add(bow);
    [0, Math.PI, 0.55, Math.PI - 0.55].forEach(function (turn, i) {
      var k = i < 2 ? 1 : 0.7;
      var loop = ribbon([[0, 0.02, 0], [0.45 * k, 0.55 * k, 0], [0.95 * k, 0.5 * k, 0], [0.9 * k, 0.14, 0], [0.4 * k, 0.06, 0]], true, 0.3);
      loop.rotation.y = turn;
      bow.add(loop);
    });
    [0.9, Math.PI - 0.9].forEach(function (turn) {
      var tail = ribbon([[0, 0.05, 0], [0.45, 0.16, 0], [0.8, 0.04, 0], [1.12, 0.07, 0]], false, 0.24);
      tail.rotation.y = -turn;
      bow.add(tail);
    });
    var knot = new T.Mesh(new T.SphereGeometry(0.19, 24, 16), gold);
    knot.position.y = 0.12;
    knot.scale.y = 0.8;
    bow.add(knot);

    /* light from inside */
    var glow = new T.PointLight(0xffd27a, 0, 14, 1.5);
    glow.position.y = H * 0.9;
    box.add(glow);
    var beamMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { power: { value: 0 } },
      vertexShader: 'varying float v; void main(){ v = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float power; varying float v; void main(){ gl_FragColor = vec4(1.0,0.82,0.42, power * pow(1.0 - v, 1.6)); }'
    });
    var beam = new T.Mesh(new T.CylinderGeometry(2.6, 0.95, 7, 40, 1, true), beamMat);
    beam.position.y = H + 3.4;
    box.add(beam);

    /* sparks and confetti that burst out of the box */
    var COUNT = 420, dummy = new T.Object3D(), bits = [];
    var confetti = new T.InstancedMesh(new T.PlaneGeometry(0.11, 0.07), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), COUNT);
    var colors = [0xffd34d, 0xfff3c4, 0xff5d7a, 0x3fd28b, 0x6cc7ff];
    for (var i = 0; i < COUNT; i++) {
      var a = Math.random() * 6.28, out = Math.random() * 3.4;
      bits.push({
        x: (Math.random() - 0.5) * 1.2, y: H * 0.8, z: (Math.random() - 0.5) * 1.2,
        vx: Math.cos(a) * out, vy: 4 + Math.random() * 7, vz: Math.sin(a) * out,
        r: Math.random() * 6, s: 3 + Math.random() * 9
      });
      confetti.setColorAt(i, new T.Color(colors[i % colors.length]));
    }
    confetti.visible = false;
    confetti.frustumCulled = false;
    scene.add(confetti);

    var born = performance.now(), last = born, seen = false, sizeW = 0, sizeH = 0, far = 1;
    function frame(now) {
      if (cv.isConnected) seen = true;
      else if (seen || now - born > 3000) { renderer.dispose(); renderer.forceContextLoss(); return; }
      requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      var w = host.clientWidth, ht = host.clientHeight;
      if (!w || !ht) return;
      if (w !== sizeW || ht !== sizeH) {
        sizeW = w; sizeH = ht;
        renderer.setSize(w, ht, false);
        camera.aspect = w / ht;
        camera.updateProjectionMatrix();
        far = Math.max(1, 0.95 / camera.aspect);
      }

      var t = (now - born) / 1000;
      var shaking = state.shakeAt && !state.openAt ? (now - state.shakeAt) / 1000 : 0;
      var opened = state.openAt ? (now - state.openAt) / 1000 : 0;

      /* drop onto the table with a small bounce */
      var drop = Math.min(1, t / 0.55);
      box.position.y = drop < 1 ? (1 - drop * drop) * 5 : Math.max(0, Math.sin((t - 0.55) * 14)) * 0.22 * Math.max(0, 1 - (t - 0.55) * 2.5);

      var push = shaking ? Math.min(1, shaking / 3) : 0;
      if (shaking) {
        var amp = 0.02 + push * push * 0.16;
        box.rotation.z = Math.sin(shaking * (22 + push * 26)) * amp;
        box.rotation.x = Math.cos(shaking * (19 + push * 20)) * amp * 0.5;
        box.position.x = Math.sin(shaking * 41) * amp * 0.5;
        box.position.y += Math.max(0, Math.sin(shaking * (6 + push * 8))) * push * 0.28;
        lid.position.y = H + Math.max(0, Math.sin(shaking * (9 + push * 14))) * push * 0.2;
        inside.emissiveIntensity = push * 1.4;
        glow.intensity = push * 14 + Math.sin(shaking * 25) * push * 5;
        beamMat.uniforms.power.value = push * 0.18;
      } else if (!opened) {
        box.rotation.y = 0.6 + Math.sin(t * 0.7) * 0.45;
      }
      if (opened) {
        box.rotation.z *= 0.8; box.rotation.x *= 0.8; box.position.x *= 0.8;
        var fly = Math.min(1, opened / 1.1);
        lid.position.set(-fly * 2.6, H + Math.sin(fly * 2.2) * 4.2, -fly * 2.2);
        lid.rotation.set(-fly * 3.6, fly * 1.4, fly * 2.4);
        inside.emissiveIntensity = 2.4;
        glow.intensity = 26 + 60 * Math.max(0, 1 - opened * 1.5);
        beamMat.uniforms.power.value = 0.5 * Math.min(1, opened * 5) + Math.sin(opened * 9) * 0.05;
        beam.scale.set(1 + Math.max(0, 0.6 - opened), 1, 1 + Math.max(0, 0.6 - opened));
        confetti.visible = true;
        bits.forEach(function (b, n) {
          b.vy -= 7.5 * dt; b.vx *= 0.99; b.vz *= 0.99;
          if (b.vy < -1.4) b.vy = -1.4;
          b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += b.s * dt;
          dummy.position.set(b.x, Math.max(0.03, b.y), b.z);
          dummy.rotation.set(b.r, b.r * 0.7, b.r * 0.4);
          dummy.updateMatrix();
          confetti.setMatrixAt(n, dummy.matrix);
        });
        confetti.instanceMatrix.needsUpdate = true;
      }

      /* the camera creeps closer while the box shakes, then jolts at the burst */
      var dist = (10.2 - push * 1.6 + (opened ? Math.min(1, opened) * 0.9 - 1.6 * Math.max(0, 1 - opened) : 0)) * far;
      var jolt = opened && opened < 0.5 ? (0.5 - opened) * 0.35 : 0;
      var look = 1.55 + (far - 1) * 2.1; /* tall screens: keep the box down on the table */
      camera.position.set(Math.sin(t * 60) * jolt, look + 2.05 * far + Math.cos(t * 53) * jolt, dist);
      camera.lookAt(0, look, 0);
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }
})();
