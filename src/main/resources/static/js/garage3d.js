import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { bodyStyle, modelVariant } from './presets.js?v=3';

// Model coordinates are in metres. The nose points along -X, the driver sits on +Z.
const shapes = {
    gt3rs:    { length: 4.57, width: 1.94, belt: 0.92, roof: 1.28, a: -0.76, b: -0.08, c: 0.92, d: 1.82, tire: 0.365, base: 'coupe' },
    m3:       { length: 4.79, width: 1.92, belt: 1.01, roof: 1.44, a: -0.95, b: -0.26, c: 0.88, d: 1.48, tire: 0.368, base: 'sedan' },
    coupe:    { length: 4.55, width: 1.91, belt: 0.96, roof: 1.35, a: -0.80, b: -0.14, c: 0.57, d: 1.40, tire: 0.375, base: 'coupe' },
    sedan:    { length: 4.97, width: 1.91, belt: 1.00, roof: 1.47, a: -1.05, b: -0.34, c: 0.86, d: 1.61, tire: 0.371, base: 'sedan' },
    suv:      { length: 4.95, width: 2.04, belt: 1.17, roof: 1.82, a: -0.98, b: -0.50, c: 1.53, d: 1.87, tire: 0.440, base: 'suv' },
    hypercar: { length: 4.70, width: 2.01, belt: 0.86, roof: 1.19, a: -1.14, b: -0.41, c: 0.37, d: 1.13, tire: 0.355, base: 'hypercar' }
};

const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const solid = (color, metalness = 0, roughness = 0.5) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });
const light = color => new THREE.MeshBasicMaterial({ color });

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
}

function box(parent, material, x, y, z, length, height, width) {
    return mesh(parent, new THREE.BoxGeometry(length, height, width), material, x, y, z);
}

function ellipsoid(parent, material, x, y, z, rx, ry, rz) {
    const part = mesh(parent, new THREE.SphereGeometry(1, 24, 14), material, x, y, z);
    part.scale.set(rx, ry, rz);
    return part;
}

function rod(parent, material, start, end, radius, sides = 8) {
    const from = vector(...start), to = vector(...end);
    const delta = to.clone().sub(from);
    const part = mesh(parent, new THREE.CylinderGeometry(radius, radius, delta.length(), sides), material);
    part.position.copy(from).lerp(to, 0.5);
    part.quaternion.setFromUnitVectors(vector(0, 1, 0), delta.normalize());
    return part;
}

function panel(parent, material, points) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    return mesh(parent, geometry, material);
}

function canvasTexture(width, height, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d'));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function studioEnvironment(renderer) {
    const sky = canvasTexture(512, 256, ctx => {
        ctx.fillStyle = '#636672';
        ctx.fillRect(0, 0, 512, 256);
        ctx.fillStyle = '#15191e';
        ctx.fillRect(0, 124, 512, 132);
        for (const [x, y, w, h] of [[0, 75, 145, 16], [184, 39, 123, 22], [322, 90, 183, 18], [50, 105, 92, 3]]) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x, y, w, h);
        }
    });
    sky.mapping = THREE.EquirectangularReflectionMapping;
    const generator = new THREE.PMREMGenerator(renderer);
    const environment = generator.fromEquirectangular(sky);
    generator.dispose();
    sky.dispose();
    return environment;
}

function makeStage(scene) {
    const ground = mesh(scene, new THREE.PlaneGeometry(180, 180), solid(0x202329, 0.10, 0.86));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.014;
    const grid = new THREE.GridHelper(55, 66, 0x36393e, 0x36393e);
    grid.material.transparent = true;
    grid.material.opacity = 0.38;
    grid.position.y = -0.009;
    scene.add(grid);

    const guide = new THREE.LineBasicMaterial({ color: 0x555453, transparent: true, opacity: 0.50 });
    const amber = new THREE.LineBasicMaterial({ color: 0xc08738, transparent: true, opacity: 0.70 });
    function stroke(points, material) {
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
    }
    for (const radius of [3.1, 3.16]) {
        const points = Array.from({ length: 181 }, (_, i) => {
            const angle = i * Math.PI / 90;
            return vector(Math.cos(angle) * radius, -0.004, Math.sin(angle) * radius);
        });
        stroke(points, guide);
    }
    for (let i = 0; i < 72; i++) {
        const angle = i * Math.PI / 36;
        const major = i % 6 === 0;
        const radial = r => vector(Math.cos(angle) * r, -0.003, Math.sin(angle) * r);
        stroke([radial(3.18), radial(major ? 3.30 : 3.22)], major ? amber : guide);
    }
    const shadowMap = canvasTexture(256, 128, ctx => {
        ctx.scale(2, 1);
        const shade = ctx.createRadialGradient(64, 64, 9, 64, 64, 64);
        shade.addColorStop(0, 'rgba(0,0,0,.91)');
        shade.addColorStop(.60, 'rgba(0,0,0,.72)');
        shade.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, 128, 128);
    });
    const shadow = mesh(scene, new THREE.PlaneGeometry(6.1, 3.15),
        new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
}

function buildWheel(car, x, z, radius, m) {
    const wheel = new THREE.Group();
    const side = Math.sign(z);
    wheel.position.set(x, radius, z);
    car.add(wheel);
    function hub(material, r, thickness, outward, segments = 40) {
        const part = mesh(wheel, new THREE.CylinderGeometry(r, r, thickness, segments), material, 0, 0, outward * side);
        part.rotation.x = Math.PI / 2;
        return part;
    }
    function ring(material, r, tube, outward) {
        return mesh(wheel, new THREE.TorusGeometry(r, tube, 8, 48), material, 0, 0, outward * side);
    }
    const tireProfile = [[.72,-.118],[.88,-.125],[.97,-.097],[1,-.063],[1,.063],[.97,.097],[.88,.125],[.72,.118],[.72,-.118]];
    const tire = mesh(wheel, new THREE.LatheGeometry(tireProfile.map(([r, y]) => new THREE.Vector2(r * radius, y)), 56), m.tire);
    tire.rotation.x = Math.PI / 2;
    ring(m.rubber, radius * .86, .004, .124);
    ring(m.rubber, radius * .94, .003, .108);
    hub(m.recess, radius * .76, .16, .010);
    hub(m.brake, radius * .58, .016, .085);
    ring(m.alloy, radius * .735, .010, .121);
    const caliper = box(wheel, m.gold, radius * .43, .01, side * .100, radius * .16, radius * .50, .031);
    caliper.rotation.z = -.18;
    for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5;
        const point = (r, a, depth) => [Math.sin(a) * r * radius, Math.cos(a) * r * radius, depth * side];
        const root = point(.18, angle, .134);
        const fork = point(.54, angle + .05, .123);
        rod(wheel, m.alloy, root, fork, .013, 5);
        for (const spread of [-.12, .13]) rod(wheel, m.alloy, fork, point(.73, angle + spread, .119), .009, 5);
    }
    hub(m.alloy, radius * .18, .025, .128);
    hub(m.recess, radius * .124, .008, .144, 6);
    hub(m.gold, radius * .066, .010, .150, 6);
}

// Sculpt distinct silhouette profiles per vehicle class/model while keeping smooth wheel arches.
function bodyShell(car, s, m, axles, variant) {
    const half = s.length / 2;
    const isGt3 = variant === 'gt3rs';
    const isM3 = variant === 'm3';
    const hood = variant === 'suv' ? .87 : variant === 'hypercar' ? .61 : isGt3 ? .59 : isM3 ? .79 : .72;

    function section(x) {
        const t = x / half;
        const archRadius = s.tire + .046;
        const dist = Math.min(...axles.map(axle => Math.abs(x - axle)));
        const insideArch = dist < archRadius;
        const bottom = insideArch ? s.tire + Math.sqrt(archRadius ** 2 - dist ** 2) : .225;
        const nose = clamp((-t - (isM3 ? .80 : .74)) / (isM3 ? .20 : .26), 0, 1);
        const tail = clamp((t - .83) / .17, 0, 1);

        let base = s.belt - (isGt3 ? .14 : isM3 ? .08 : .17) * Math.exp(-((t + .70) ** 2) / .10)
            - nose * (isM3 ? .065 : .14) - tail * (isM3 ? .04 : .09);
        const frontDist = Math.abs(x - axles[0]);
        const rearDist = Math.abs(x - axles[1]);
        // 911 GT3 RS has pronounced raised front fenders and wide rear haunches; M3 has flared box fenders.
        const frontCrest = isGt3 ? .095 * Math.exp(-(frontDist ** 2) / .13) : 0;
        const rearHaunch = isGt3 ? .085 * Math.exp(-(rearDist ** 2) / .16) : 0;
        const muscle = .068 * Math.exp(-(dist ** 2) / .11) + frontCrest + rearHaunch;
        const shoulder = Math.max(base + muscle, insideArch ? bottom + .055 : 0);

        let center = mix(s.belt - .04, hood, clamp((-t - .18) / .65, 0, 1))
            - nose * (isGt3 ? .17 : isM3 ? .055 : .13)
            - tail * (isM3 ? .02 : .075);
        if (isM3 && t > .45) {
            // Flat 3-box sedan trunk lid ahead of the tail drop.
            center = Math.max(center, s.belt - .03 - tail * .045);
        }

        const noseTaper = isM3 ? .085 * nose * nose : isGt3 ? .19 * nose * nose : .21 * nose * nose;
        const tailTaper = isM3 ? .08 * tail * tail : isGt3 ? .11 * tail * tail : .135 * tail * tail;
        const waist = isGt3 ? .055 * Math.exp(-((t + .05) ** 2) / .08) : .03 * Math.exp(-((t + .04) ** 2) / .09);
        const w = s.width / 2 * (1 - noseTaper - tailTaper - waist);
        return { w, shoulder, center, bottom, insideArch };
    }

    const xs = Array.from({ length: 95 }, (_, i) => mix(-half, half, i / 94));
    xs.push(s.a, s.d);
    for (const axle of axles) {
        for (const sign of [-1, 1]) {
            xs.push(axle + sign * (s.tire + .046 - .0001), axle + sign * (s.tire + .046 + .0001));
        }
    }
    xs.sort((a, b) => a - b);

    const positions = [], indices = [], rows = [];
    const noseCornerPull = isM3 ? .065 : isGt3 ? .22 : .18;
    const tailCornerPull = isM3 ? .055 : .09;

    for (const x of xs) {
        const { w, shoulder: h, center, bottom } = section(x);
        const side = [
            [bottom, .971], [mix(bottom, h, .26), .992], [mix(bottom, h, .75), 1.006],
            [h, .980], [h + .020, .91], [mix(center, h, .58) + .012, .74], [center + .013, .44]
        ];
        const noseRound = clamp(1 - (x + half) / .37, 0, 1) ** 2;
        const tailRound = clamp(1 - (half - x) / .35, 0, 1) ** 2;
        const surface = (y, z) => [x + (noseCornerPull * noseRound - tailCornerPull * tailRound) * Math.abs(z) ** 3, y, z * w];
        rows.push([...side.map(([y, z]) => surface(y, z)), [x, center, 0], ...side.slice().reverse().map(([y, z]) => surface(y, -z))]);
    }

    const width = rows[0].length;
    rows.forEach((row, i) => {
        row.forEach(point => positions.push(...point));
        if (i === 0) return;
        for (let j = 0; j < width - 1; j++) {
            if (xs[i - 1] >= s.a && xs[i] <= s.d && j >= 5 && j <= 8) continue;
            const a = (i - 1) * width + j, b = a + width;
            indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
    });
    for (const end of [0, rows.length - 1]) {
        const row = rows[end];
        for (let j = 0; j < width - 1; j++) {
            const p = row[j], q = row[j + 1];
            panel(car, m.paint, [p, q, [q[0], .23, q[2]], [p[0], .23, p[2]]]);
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    mesh(car, geometry, m.paint);
    return section;
}

function cabin(car, s, m, variant) {
    const w = s.width / 2;
    const isGt3 = variant === 'gt3rs';
    const isM3 = variant === 'm3';
    const base = s.belt - .005, roof = s.roof;
    const p = (x, y, z) => [x, y, z * w];
    const A = side => p(s.a, base, side * .79);
    const B = side => p(s.b, roof - .03, side * (isGt3 ? .63 : .67));
    const C = side => p(s.c, roof - (isGt3 ? .085 : .035), side * (isGt3 ? .59 : .66));
    const D = side => p(s.d, base + (isGt3 ? .01 : .005), side * (isGt3 ? .75 : .81));

    panel(car, m.glass, [A(1), B(1), B(-1), A(-1)]);
    panel(car, m.glass, [C(-1), C(1), D(1), D(-1)]);

    // M3 Competition features a signature dark carbon roof panel.
    const roofMat = isM3 ? m.trim : m.paint;
    panel(car, roofMat, [B(-1), B(1), C(1), C(-1)]);
    const crown = ellipsoid(car, roofMat, (s.b + s.c) / 2, roof - (isGt3 ? .056 : .032), 0,
        (s.c - s.b) * .52, .028, w * (isGt3 ? .60 : .65));
    crown.scale.z *= .98;

    for (const side of [-1, 1]) {
        panel(car, m.glass, [A(side), D(side), C(side), B(side)]);
        rod(car, m.paint, A(side), B(side), .030);
        rod(car, m.paint, B(side), C(side), .024);
        rod(car, m.paint, C(side), D(side), isGt3 ? .048 : isM3 ? .044 : .040);
        rod(car, m.trim, A(side), D(side), .015);
        const postX = mix(s.b, s.c, isGt3 ? .68 : .56);
        rod(car, m.trim, p(postX - .03, base, side * .80), p(postX, roof - .042, side * .65), .022);
        // Side mirror arm + housing.
        const mirrorMat = isM3 ? m.trim : m.paint;
        rod(car, m.trim, p(s.a + .22, base + .04, side * .81), p(s.a + .26, base + .12, side * 1.00), .023);
        ellipsoid(car, mirrorMat, s.a + .26, base + .14, side * w * 1.04, .125, .056, .092);
        ellipsoid(car, m.brake, s.a + .345, base + .141, side * w * 1.05, .018, .036, .064);
    }
    for (const pos of [A, B, C, D]) rod(car, m.trim, pos(1), pos(-1), .013);
}

function seat(car, m, x, y, z) {
    ellipsoid(car, m.leather, x, y, z, .26, .09, .20);
    const back = ellipsoid(car, m.leather, x + .19, y + .25, z, .075, .30, .18);
    back.rotation.z = .13;
    for (const side of [-1, 1]) {
        ellipsoid(car, m.seatEdge, x + .01, y + .052, z + side * .155, .24, .085, .065);
        const bolster = ellipsoid(car, m.seatEdge, x + .15, y + .26, z + side * .15, .085, .245, .064);
        bolster.rotation.z = .13;
    }
    ellipsoid(car, m.leather, x + .22, y + .53, z, .073, .09, .125);
}

function instrumentTexture() {
    return canvasTexture(512, 192, ctx => {
        ctx.fillStyle = '#12161a';
        ctx.fillRect(0, 0, 512, 192);
        for (const [x, r, mark] of [[105, 58, 'POWER'], [256, 78, 'RPM'], [405, 58, 'FUEL']]) {
            ctx.strokeStyle = '#d3d7d8';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(x, 91, r, .70 * Math.PI, 2.30 * Math.PI);
            ctx.stroke();
            for (let i = 0; i < 17; i++) {
                const a = (.7 + i * .1) * Math.PI;
                ctx.beginPath();
                ctx.moveTo(x + Math.cos(a) * r, 91 + Math.sin(a) * r);
                ctx.lineTo(x + Math.cos(a) * (r - 7), 91 + Math.sin(a) * (r - 7));
                ctx.stroke();
            }
            ctx.strokeStyle = '#ffb337';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(x, 91); ctx.lineTo(x - r * .66, 91 + r * .39); ctx.stroke();
            ctx.fillStyle = '#ffb337'; ctx.textAlign = 'center'; ctx.font = 'bold 14px monospace';
            ctx.fillText(mark, x, 135);
        }
    });
}

function interior(car, s, m) {
    const seatY = s.belt - .51;
    seat(car, m, .16, seatY, .38);
    seat(car, m, .16, seatY, -.38);
    if (s.base === 'sedan' || s.base === 'suv') {
        seat(car, m, .99, seatY, .38);
        seat(car, m, .99, seatY, -.38);
    }
    box(car, m.recess, 0, .29, 0, 2.60, .071, s.width * .78);
    const dashX = -.61, dashY = s.belt - .13;
    ellipsoid(car, m.trim, dashX - .065, dashY, 0, .20, .126, s.width * .405);
    box(car, m.trim, -.03, seatY + .048, 0, .68, .16, .21);
    ellipsoid(car, m.brake, -.14, seatY + .15, 0, .06, .036, .054);
    const wheel = new THREE.Group();
    wheel.position.set(-.325, dashY + .014, .374);
    wheel.rotation.z = -.22;
    car.add(wheel);
    mesh(wheel, new THREE.TorusGeometry(.162, .021, 8, 36), m.seatEdge).rotation.y = Math.PI / 2;
    for (const [dy, dz] of [[0, .146], [0, -.146], [-.147, 0]]) {
        rod(wheel, m.brake, [0, 0, 0], [0, dy, dz], .015);
    }
    ellipsoid(wheel, m.trim, 0, 0, 0, .031, .062, .072);
    const gauges = mesh(car, new THREE.PlaneGeometry(.37, .135), m.gauges, dashX + .131, dashY + .052, .375);
    gauges.rotation.y = Math.PI / 2;
    const screen = box(car, m.recess, dashX + .111, dashY + .001, -.036, .07, .12, .221);
    rod(screen, m.gold, [.037, .015, -.09], [.037, .015, .066], .003);
    for (const side of [-1, 1]) {
        box(car, m.trim, .04, seatY + .20, side * s.width * .412, .94, .22, .062);
        rod(car, m.brake, [.09, seatY + .25, side * s.width * .389], [.21, seatY + .25, side * s.width * .389], .012);
    }
}

function powertrain(car, s, m, electric, axles, variant) {
    const base = .34;
    for (const side of [-1, 1]) {
        box(car, m.brake, 0, base, side * .66, s.length * .75, .085, .085);
    }
    for (const axle of axles) rod(car, m.alloy, [axle, s.tire, -.83], [axle, s.tire, .83], .051, 12);
    if (electric) {
        box(car, m.brake, .04, base + .05, 0, 2.30, .16, 1.15);
        for (let i = 0; i < 10; i++) {
            box(car, m.battery, -.95 + i * .217, base + .145, 0, .185, .052, 1.04);
        }
        for (const axle of axles) {
            rod(car, m.brake, [axle, base + .13, -.29], [axle, base + .13, .29], .152, 20);
            for (const end of [-1, 1]) {
                rod(car, m.gold, [axle, base + .13, end * .275], [axle, base + .13, end * .306], .134, 16);
            }
            rod(car, m.gold, [axle, base + .25, .11], [axle * .65, base + .20, .35], .019);
        }
    } else {
        // Rear-mounted flat-six for 911 GT3 RS; front-mounted inline-six / V-engine for others.
        const engineX = variant === 'gt3rs' ? axles[1] - .05 : axles[0] + .19;
        box(car, m.brake, engineX, base + .15, 0, .62, .18, .48);
        for (const side of [-1, 1]) {
            const bank = box(car, m.alloy, engineX, base + .27, side * .21, .64, .11, .19);
            bank.rotation.x = (variant === 'gt3rs' ? -.08 : -.42) * side;
            for (let i = 0; i < 4; i++) {
                const x = engineX - .23 + i * .155;
                rod(car, m.brake, [x, base + .31, side * .19], [x, base + .18, side * .38], .034);
                box(car, m.gold, x, base + .335, side * .19, .024, .022, .135);
            }
        }
        box(car, m.recess, engineX, base + .31, 0, .52, .10, .19);
        rod(car, m.brake, [axles[0] + .2, base, 0], [axles[1], base, 0], .045, 12);
    }
}

function exteriorDetails(car, s, m, axles, section, variant, electric) {
    const half = s.length / 2;
    const nose = -half, tail = half, w = s.width / 2;
    const front = section(nose), rear = section(tail);
    const isGt3 = variant === 'gt3rs';
    const isM3 = variant === 'm3';
    const noseCornerPull = isM3 ? .065 : isGt3 ? .22 : .18;

    function hoodPoint(x, z, lift) {
        const { w: sw, center, shoulder } = section(x);
        const across = clamp(Math.abs(z) / sw, 0, 1);
        const heights = [[0, center], [.44, center + .013], [.74, mix(center, shoulder, .58) + .012], [.91, shoulder + .020], [.98, shoulder]];
        let y = shoulder;
        for (let i = 1; i < heights.length; i++) {
            const [left, low] = heights[i - 1], [right, high] = heights[i];
            if (across <= right) { y = mix(low, high, (across - left) / (right - left)); break; }
        }
        return vector(x + noseCornerPull * clamp(1 - (x + half) / .37, 0, 1) ** 2 * across ** 3, y + lift, z);
    }

    function hoodOval(x, z, rx, rz, material, lift) {
        const center = hoodPoint(x, z, lift);
        const points = [...center.toArray()], indices = [];
        for (let i = 0; i <= 40; i++) {
            const a = i * Math.PI / 20;
            points.push(...hoodPoint(x + rx * Math.cos(a), z + rz * Math.sin(a), lift).toArray());
            if (i) indices.push(0, i + 1, i);
        }
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
        geom.setIndex(indices);
        geom.computeVertexNormals();
        mesh(car, geom, material);
    }

    function porscheHeadlight(x, z) {
        const rx = .215, rz = .148;
        let faceHeight = 0;
        for (let i = 0; i < 24; i++) {
            const angle = i * Math.PI / 12, dx = .74 * rx * Math.cos(angle), dz = .74 * rz * Math.sin(angle);
            faceHeight = Math.max(faceHeight, hoodPoint(x + dx, z + dz, 0).y - .54 * dx);
        }
        function lensPoint(dx, dz) {
            const u = Math.hypot(dx / rx, dz / rz);
            const skin = hoodPoint(x + dx, z + dz, .006);
            const face = faceHeight + .012 + .54 * dx + .008 * (1 - u * u);
            skin.y = mix(Math.max(skin.y + .012, face), skin.y, THREE.MathUtils.smoothstep(u, .73, 1));
            return skin;
        }
        const rings = [.001, .28, .52, .62, .66, .74, .82, .91, 1];
        const finishes = [m.lens, m.lens, m.lens, m.white, m.recess, m.paint, m.paint, m.paint];
        const points = [], indices = [];
        const geometry = new THREE.BufferGeometry();
        rings.forEach((r, j) => {
            for (let i = 0; i <= 48; i++) {
                const a = i * Math.PI / 24;
                points.push(...lensPoint(rx * r * Math.cos(a), rz * r * Math.sin(a)).toArray());
            }
            if (!j) return;
            const start = indices.length;
            for (let i = 0; i < 48; i++) {
                const a = (j - 1) * 49 + i;
                indices.push(a, a + 1, a + 49, a + 1, a + 50, a + 49);
            }
            geometry.addGroup(start, indices.length - start, j - 1);
        });
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        mesh(car, geometry, finishes);
        // 4-point Porsche PDLS+ daytime running lights.
        for (const dx of [-.045, .045]) {
            for (const dz of [-.034, .034]) {
                const point = lensPoint(dx, dz);
                ellipsoid(car, m.white, point.x, point.y + .007, point.z, .021, .006, .012);
            }
        }
    }

    function frontFace(z, y, offset = .009) {
        return [nose + noseCornerPull * Math.abs(z / front.w) ** 3 - offset, y, z];
    }

    function intake(center, halfWidth, low, height, slatCount = 3) {
        const high = low + height;
        for (let i = 0; i < 8; i++) {
            const z1 = center + halfWidth * (i / 4 - 1), z2 = z1 + halfWidth / 4;
            panel(car, m.grille, [frontFace(z1, low), frontFace(z2, low),
                frontFace(center + (z2 - center) * 1.1, high), frontFace(center + (z1 - center) * 1.1, high)]);
        }
        for (let i = 1; i <= slatCount; i++) {
            const y = mix(low, high, i / (slatCount + 1));
            for (let j = 0; j < 4; j++) {
                const z1 = center + halfWidth * (j / 2 - 1), z2 = z1 + halfWidth / 2;
                rod(car, m.brake, frontFace(z1, y, .014), frontFace(z2, y, .014), .005, 5);
            }
        }
    }

    // Front splitter & rear diffuser.
    ellipsoid(car, m.trim, nose + (isGt3 ? .08 : .10), .226, 0, isGt3 ? .25 : .21, .028, front.w * (isGt3 ? 1.04 : 1.02));
    ellipsoid(car, m.trim, tail - .10, .248, 0, .195, .045, rear.w * .98);

    if (isM3) {
        // G80 M3 signature twin vertical kidney grilles.
        for (const side of [-1, 1]) {
            const zIn = side * .028, zOut = side * .255;
            const zL = Math.min(zIn, zOut), zR = Math.max(zIn, zOut);
            const gLow = .275, gHigh = .695;
            panel(car, m.grille, [frontFace(zL, gLow, .018), frontFace(zR, gLow, .018),
                frontFace(zR * .94, gHigh, .014), frontFace(zL, gHigh, .014)]);
            // Dark grille surround frame.
            rod(car, m.trim, frontFace(zL, gLow, .021), frontFace(zR, gLow, .021), .010);
            rod(car, m.trim, frontFace(zL, gHigh, .017), frontFace(zR * .94, gHigh, .017), .010);
            rod(car, m.trim, frontFace(zL, gLow, .021), frontFace(zL, gHigh, .017), .010);
            rod(car, m.trim, frontFace(zR, gLow, .021), frontFace(zR * .94, gHigh, .017), .010);
            // Horizontal M competition grille bars.
            for (let sIdx = 1; sIdx <= 4; sIdx++) {
                const gy = mix(gLow, gHigh, sIdx / 5);
                rod(car, m.brake, frontFace(zL + side * .01, gy, .021), frontFace(zR * .96, gy, .021), .006, 5);
            }
            // Large outer M3 bumper air curtains.
            intake(side * front.w * .66, front.w * .20, .28, .24, 2);
            // Wide sleek BMW headlights + twin angular U-shaped LED DRLs.
            const hzIn = side * .33, hzOut = side * front.w * .88;
            const hl = Math.min(hzIn, hzOut), hr = Math.max(hzIn, hzOut);
            const hy = front.center - .042;
            panel(car, m.grille, [frontFace(hl, hy - .036, .014), frontFace(hr, hy - .026, .014),
                frontFace(hr, hy + .034, .014), frontFace(hl, hy + .026, .014)]);
            for (const uOff of [0, .14]) {
                const uz1 = side * (.38 + uOff), uz2 = side * (.48 + uOff);
                rod(car, m.white, frontFace(uz1, hy - .018, .021), frontFace(uz2, hy - .018, .021), .007);
                rod(car, m.white, frontFace(uz1, hy - .018, .021), frontFace(uz1, hy + .016, .021), .006);
                rod(car, m.white, frontFace(uz2, hy - .018, .021), frontFace(uz2, hy + .016, .021), .006);
            }
            // Hood power-bulge creases.
            for (let k = 0; k < 14; k++) {
                const t = k / 13;
                const x1 = mix(nose + .16, s.a - .10, t);
                const x2 = mix(nose + .16, s.a - .10, (k + 1) / 13);
                if (k < 13) {
                    rod(car, m.seam,
                        hoodPoint(x1, side * mix(.18, .32, t), .008).toArray(),
                        hoodPoint(x2, side * mix(.18, .32, (k + 1) / 13), .008).toArray(),
                        .005);
                }
            }
            // Front fender M gill behind the front wheel.
            const gillX = axles[0] + s.tire + .11;
            const gillZ = side * section(gillX).w * 1.005;
            panel(car, m.trim, [[gillX, .56, gillZ], [gillX + .14, .59, gillZ],
                [gillX + .14, .47, gillZ], [gillX, .47, gillZ]]);
        }
    } else {
        // Center + corner bumper intakes for Porsche 911 GT3 RS and other styles.
        intake(0, front.w * .45, .28, .17, 3);
        for (const side of [-1, 1]) {
            intake(side * front.w * .74, front.w * .14, .29, .14, 2);
            const lightZ = side * front.w * .76;
            if (isGt3 || s.base === 'coupe') {
                porscheHeadlight(nose + .31, lightZ);
                // Dual angled GT3 RS hood extraction nostrils.
                hoodOval(nose + .72, side * .30, .18, .058, m.recess, .012);
                for (const dx of [-.06, .02, .09]) {
                    const a = hoodPoint(nose + .72 + dx, side * .30 - .04, .017);
                    const b = hoodPoint(nose + .72 + dx, side * .30 + .04, .017);
                    rod(car, m.trim, a.toArray(), b.toArray(), .006);
                }
                if (isGt3) {
                    // Front bumper aero canard flics.
                    const cz = side * front.w * 1.01;
                    panel(car, m.trim, [[nose + .10, .33, cz], [nose + .34, .37, cz], [nose + .34, .34, cz * .95], [nose + .10, .30, cz * .95]]);
                    // Front fender wheel-arch louver gills atop each front fender.
                    for (let l = 0; l < 4; l++) {
                        const lx = axles[0] - .06 + l * .065;
                        const lz = side * section(lx).w * .79;
                        const p1 = hoodPoint(lx, lz - .055, .010);
                        const p2 = hoodPoint(lx + .018, lz + .055, .010);
                        rod(car, m.recess, p1.toArray(), p2.toArray(), .008);
                    }
                }
            } else {
                const y = front.center - .048;
                const left = lightZ - .135, right = lightZ + .135;
                panel(car, m.grille, [frontFace(left, y - .034), frontFace(right, y - .034), frontFace(right, y + .035), frontFace(left, y + .035)]);
                rod(car, m.white, frontFace(left, y + .013, .019), frontFace(right, y + .013, .019), .009);
                rod(car, m.white, frontFace(left + .013, y - .016, .019), frontFace(right - .013, y - .016, .019), .005);
            }
        }
    }

    for (const side of [-1, 1]) {
        const ySide = section(0).bottom + .055;
        box(car, m.trim, .02, ySide, side * w * .965, axles[1] - axles[0] - .78, .068, .054);

        function seamPoint(x, y) {
            const row = section(x);
            const f = clamp((y - row.bottom) / (row.shoulder - row.bottom), 0, 1);
            const factor = f < .26 ? mix(.971, .992, f / .26)
                : f < .75 ? mix(.992, 1.006, (f - .26) / .49) : mix(1.006, .980, (f - .75) / .25);
            return [x, y, side * (factor * row.w + .004)];
        }
        const doors = s.base === 'sedan' || s.base === 'suv' ? [s.a + .16, .20, s.d - .34] : [s.a + .14, s.c + .05];
        for (const doorX of doors) {
            const yTop = section(doorX).shoulder - .035;
            const points = [seamPoint(doorX, yTop), seamPoint(doorX - .016, mix(yTop, .33, .47)), seamPoint(doorX + .033, .33)];
            for (let j = 1; j < points.length; j++) rod(car, m.seam, points[j - 1], points[j], .005);
        }
        for (const end of doors.slice(1)) {
            const handleX = end - .13, row = section(handleX);
            ellipsoid(car, m.trim, ...seamPoint(handleX, row.shoulder - .094), .074, .014, .014);
        }
        for (const axle of axles) {
            const points = [];
            for (let i = 0; i <= 30; i++) {
                const a = Math.PI * i / 30;
                const r = s.tire + .051;
                const x = axle + r * Math.cos(a);
                points.push(vector(x, s.tire + r * Math.sin(a), side * section(x).w * .975));
            }
            mesh(car, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 36, .009, 5, false), m.arch);
        }
        if (s.base === 'coupe' || s.base === 'hypercar') {
            const xx = axles[1] - s.tire - .12;
            const zz = side * section(xx).w * 1.006;
            panel(car, m.trim, [[xx - .11, .56, zz], [xx + .07, .67, zz], [xx + .07, .42, zz], [xx - .02, .40, zz]]);
        }
        if (s.base !== 'suv') {
            const gap = [];
            for (let i = 0; i <= 18; i++) {
                const t = i / 18;
                gap.push(hoodPoint(mix(nose + .082, s.a - .057, t), side * mix(.32, .52, Math.sin(t * Math.PI * .48)), .005));
            }
            mesh(car, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gap), 24, .0045, 5, false), m.seam);
        }
        if (!electric && !isGt3) {
            for (let i = 0; i < 2; i++) {
                const pipe = mesh(car, new THREE.CylinderGeometry(.045, .047, .088, 18), m.alloy, tail + .018, .295, side * (.52 + i * .10));
                pipe.rotation.z = Math.PI / 2;
                const inlet = mesh(car, new THREE.CircleGeometry(.034, 18), m.recess, tail + .064, .295, side * (.52 + i * .10));
                inlet.rotation.y = Math.PI / 2;
            }
        }
    }

    // Center-exit twin pipes for Porsche 911 GT3 RS.
    if (!electric && isGt3) {
        for (const side of [-1, 1]) {
            const pipe = mesh(car, new THREE.CylinderGeometry(.048, .050, .09, 20), m.alloy, tail + .02, .29, side * .08);
            pipe.rotation.z = Math.PI / 2;
            const inlet = mesh(car, new THREE.CircleGeometry(.036, 20), m.recess, tail + .066, .29, side * .08);
            inlet.rotation.y = Math.PI / 2;
        }
    }

    const back = (z, y, offset) => [tail - (isM3 ? .055 : .09) * Math.abs(z / rear.w) ** 3 + offset, y, z];
    if (isM3) {
        // Distinct left/right L-shaped BMW LED tail lamps + dark Gurney lip spoiler.
        for (const side of [-1, 1]) {
            const zIn = side * rear.w * .36, zOut = side * rear.w * .89;
            const zL = Math.min(zIn, zOut), zR = Math.max(zIn, zOut);
            const yBase = rear.center - .085;
            panel(car, m.grille, [back(zL, yBase, .010), back(zR, yBase, .010), back(zR, yBase + .075, .010), back(zL, yBase + .075, .010)]);
            rod(car, m.tail, back(zL, yBase + .022, .017), back(zR, yBase + .022, .017), .011, 6);
            rod(car, m.tail, back(zOut, yBase + .022, .017), back(zOut, yBase + .060, .017), .011, 6);
        }
        // Black carbon M3 trunk lip spoiler.
        box(car, m.trim, tail - .06, rear.center + .018, 0, .07, .035, rear.w * 1.66);
    } else {
        for (let i = 0; i < 12; i++) {
            const z1 = rear.w * .86 * (i / 6 - 1), z2 = z1 + rear.w * .86 / 6;
            panel(car, m.grille, [back(z1, rear.center - .092, .009), back(z2, rear.center - .092, .009),
                back(z2, rear.center - .016, .009), back(z1, rear.center - .016, .009)]);
            rod(car, m.tail, back(z1, rear.center - .035, .016), back(z2, rear.center - .035, .016), .009, 6);
        }
    }

    if (isGt3) {
        // Tall 992 GT3 RS swan-neck rear wing rising to roofline height with sculpted endplates.
        const wingX = tail - .14, wingY = s.roof + .01;
        for (const side of [-1, 1]) {
            rod(car, m.trim, [tail - .46, rear.center + .01, side * .38], [wingX - .06, wingY + .03, side * .38], .024);
            rod(car, m.trim, [wingX - .06, wingY + .03, side * .38], [wingX, wingY + .01, side * .38], .020);
            box(car, m.trim, wingX, wingY - .02, side * .95, .40, .17, .024).rotation.z = -.06;
        }
        box(car, m.trim, wingX, wingY, 0, .34, .032, 1.90).rotation.z = -.06;
        // Slatted rear decklid grille.
        for (let g = 0; g < 5; g++) {
            const gx = mix(s.d - .25, tail - .22, g / 4);
            rod(car, m.recess, [gx, section(gx).center + .012, -.42], [gx, section(gx).center + .012, .42], .009);
        }
    } else if (s.base === 'coupe' || s.base === 'hypercar') {
        for (const side of [-1, 1]) {
            rod(car, m.trim, [tail - .43, rear.center + .015, side * .48], [tail - .31, s.belt + .215, side * .48], .023);
            box(car, m.trim, tail - .31, s.belt + .205, side * .892, .343, .105, .025).rotation.z = -.045;
        }
        box(car, m.trim, tail - .31, s.belt + .21, 0, .29, .035, 1.80).rotation.z = -.045;
    }

    if (s.base === 'suv') {
        for (const side of [-1, 1]) rod(car, m.trim, [s.b + .06, s.roof + .037, side * .55], [s.c - .07, s.roof + .037, side * .55], .022);
    }
}

function materials(color) {
    const paint = new THREE.MeshPhysicalMaterial({
        color, metalness: .59, roughness: .24, clearcoat: 1, clearcoatRoughness: .15,
        envMapIntensity: 1.15, side: THREE.DoubleSide
    });
    const glass = new THREE.MeshPhysicalMaterial({
        color: 0x28333e, metalness: .22, roughness: .13, clearcoat: 1, transparent: true,
        opacity: .74, depthWrite: false, side: THREE.DoubleSide
    });
    const trim = solid(0x1f2328, .42, .34);
    trim.side = THREE.DoubleSide;
    const grille = solid(0x121518, .16, .48);
    grille.side = THREE.DoubleSide;
    return {
        paint, glass, trim, grille, arch: solid(0x373b3e, .20, .44), seam: solid(0x383126, .18, .48),
        tire: solid(0x131519, 0, .83), rubber: solid(0x28292a, 0, .76),
        recess: solid(0x0d1013, .10, .60), brake: solid(0x565a5b, .69, .42),
        alloy: solid(0xaaaeb0, .84, .30), gold: solid(0xf7a925, .38, .30),
        seatEdge: solid(0x3b3f41, .09, .66), leather: solid(0x24272a, .03, .72),
        white: light(0xf6f5e9), tail: light(0xe64f36), lens: solid(0x73818a, .77, .16),
        battery: solid(0x65747b, .57, .44),
        gauges: new THREE.MeshBasicMaterial({ map: instrumentTexture() })
    };
}

function buildCar(variant, electric, m) {
    const car = new THREE.Group(), s = shapes[variant] ?? shapes.coupe;
    const axles = [-s.length * .299, s.length * .302];
    const section = bodyShell(car, s, m, axles, variant);
    cabin(car, s, m, variant);
    exteriorDetails(car, s, m, axles, section, variant, electric);
    interior(car, s, m);
    powertrain(car, s, m, electric, axles, variant);
    for (const axle of axles) {
        for (const side of [-1, 1]) buildWheel(car, axle, side * (section(axle).w - .115), s.tire, m);
    }
    return car;
}

function discardGeometry(group) {
    group.traverse(part => part.geometry?.dispose());
    group.removeFromParent();
}

export function createGarage(element) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    const canvas = renderer.domElement;
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
    canvas.setAttribute('aria-label', 'Interactive 3D vehicle. Drag to orbit and scroll to zoom. Camera presets are available below.');
    canvas.setAttribute('role', 'img');
    element.appendChild(canvas);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x181b20);
    scene.fog = new THREE.Fog(0x181b20, 7.5, 24);
    const environment = studioEnvironment(renderer);
    scene.environment = environment.texture;
    scene.add(new THREE.HemisphereLight(0xfff7ed, 0x424854, 1.65));
    const key = new THREE.DirectionalLight(0xfff7e9, 2.65);
    key.position.set(-4, 7, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xdbe8f7, 2.0);
    rim.position.set(4, 3, -4);
    scene.add(rim);
    makeStage(scene);

    const camera = new THREE.PerspectiveCamera(35, 1, .026, 120);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = .12;
    controls.enablePan = false;
    controls.maxPolarAngle = Math.PI * .493;
    controls.minDistance = .12;
    controls.maxDistance = 11;
    controls.rotateSpeed = .65;
    controls.zoomSpeed = .8;
    const m = materials('#efaa32');
    let variant = 'gt3rs', electric = false, view = 'exterior', cutaway = false;
    let car = buildCar(variant, electric, m);
    scene.add(car);

    let frame = 0, transition = null;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function invalidate() {
        if (!frame) frame = requestAnimationFrame(draw);
    }
    function draw(now) {
        frame = 0;
        if (transition) {
            const t = clamp((now - transition.start) / 620, 0, 1);
            const progress = t * t * (3 - 2 * t);
            camera.position.lerpVectors(transition.from, transition.to, progress);
            controls.target.lerpVectors(transition.oldTarget, transition.target, progress);
            camera.fov = mix(transition.oldFov, transition.fov, progress);
            camera.updateProjectionMatrix();
            if (t === 1) transition = null;
        }
        if (controls.update() || transition) invalidate();
        renderer.render(scene, camera);
    }
    function appearance() {
        m.paint.transparent = cutaway;
        m.paint.opacity = cutaway ? .105 : 1;
        m.paint.depthWrite = !cutaway;
        m.paint.needsUpdate = true;
        m.glass.opacity = cutaway ? .08 : view === 'cockpit' ? .21 : .74;
        invalidate();
    }
    function setView(name, immediate = false) {
        if (!['exterior', 'side', 'cockpit', 'top'].includes(name)) return;
        view = name;
        const s = shapes[variant] ?? shapes.coupe;
        const fit = Math.max(1, 1.48 / Math.max(camera.aspect, .1));
        let position, target, fov = 35;
        if (view === 'cockpit') {
            position = vector(.73, s.roof - .15, .035);
            target = vector(-.74, s.belt - .15, .14);
            fov = 77;
        } else {
            target = vector(0, .59, 0);
            const offset = view === 'side' ? vector(0, .68, 5.65)
                : view === 'top' ? vector(0, 6.40, .045) : vector(-4.05, 1.98, 4.53);
            position = target.clone().addScaledVector(offset, fit);
        }
        controls.maxPolarAngle = view === 'cockpit' ? Math.PI * .81 : Math.PI * .493;
        controls.enableDamping = false;
        controls.update();
        controls.enableDamping = true;
        if (immediate || reduceMotion.matches) {
            transition = null;
            camera.position.copy(position);
            controls.target.copy(target);
            camera.fov = fov;
            camera.updateProjectionMatrix();
            controls.update();
        } else {
            transition = {
                from: camera.position.clone(), oldTarget: controls.target.clone(), oldFov: camera.fov,
                to: position, target, fov, start: performance.now()
            };
        }
        appearance();
    }
    controls.addEventListener('start', () => { transition = null; canvas.style.cursor = 'grabbing'; invalidate(); });
    controls.addEventListener('change', invalidate);
    controls.addEventListener('end', () => { canvas.style.cursor = 'grab'; invalidate(); });
    function resize() {
        const width = element.clientWidth, height = element.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        setView(view, true);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    function rebuild(nextVariant, nextElectric) {
        if (nextVariant === variant && nextElectric === electric) return;
        variant = nextVariant;
        electric = nextElectric;
        discardGeometry(car);
        car = buildCar(variant, electric, m);
        scene.add(car);
        if (view === 'cockpit') setView(view, true);
        invalidate();
    }
    return {
        setVehicle(vehicle) {
            const next = vehicle ?? {};
            rebuild(modelVariant(next), /^(electric|ev|bev|battery electric)$/i.test((next.fuelType ?? '').trim()));
        },
        setStyle(name) { if (Object.hasOwn(shapes, name)) rebuild(name, electric); },
        setPaint(color) { m.paint.color.set(color); invalidate(); },
        setView,
        setCutaway(value) { cutaway = Boolean(value); appearance(); },
        dispose() {
            observer.disconnect();
            controls.dispose();
            cancelAnimationFrame(frame);
            const textures = new Set(), allMaterials = new Set();
            scene.traverse(part => {
                if (part.material) {
                    for (const material of [].concat(part.material)) {
                        allMaterials.add(material);
                        if (material.map) textures.add(material.map);
                    }
                }
                part.geometry?.dispose();
            });
            Object.values(m).forEach(material => allMaterials.add(material));
            textures.forEach(texture => texture.dispose());
            allMaterials.forEach(material => material.dispose());
            environment.dispose();
            renderer.dispose();
            canvas.remove();
        }
    };
}
