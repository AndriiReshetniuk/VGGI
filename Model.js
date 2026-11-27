'use strict';

const MODEL_DEFAULTS = {
    A: 1.0,
    d: 0.6,
    w: 5.0,
    U_MAX: 3.0,
    Nu: 40,
    Nv: 48,
    scale: 0.6,
    textureRepeat: [4, 2]
};

const FALLBACK_SIZE = 128;
const FALLBACK_CELL = 32;

const TEXTURE_SOURCES = [
    {
        uniform: "diffuseMap",
        url: "textures/diffuse.png",
        fallbackPixel(x, y) {
            const even = (Math.floor(x / FALLBACK_CELL) + Math.floor(y / FALLBACK_CELL)) % 2 === 0;
            return even ? [220, 160, 50] : [60, 110, 170];
        }
    },
    {
        uniform: "specularMap",
        url: "textures/specular.png",
        fallbackPixel(x, y) {
            const even = (Math.floor(x / FALLBACK_CELL) + Math.floor(y / FALLBACK_CELL)) % 2 === 0;
            return even ? [255, 255, 255] : [60, 60, 60];
        }
    },
    {
        uniform: "normalMap",
        url: "textures/normal.png",
        fallbackPixel(x, y) {
            const radius = 0.4 * FALLBACK_CELL;
            const dx = ((x % FALLBACK_CELL) + 0.5 - FALLBACK_CELL / 2) / radius;
            const dy = (FALLBACK_CELL / 2 - (y % FALLBACK_CELL) - 0.5) / radius;
            const squared = dx * dx + dy * dy;
            const normal = squared < 1
                ? Vec3.normalize([dx, dy, Math.sqrt(1 - squared) + 0.3])
                : [0, 0, 1];
            return normal.map(c => Math.round((c * 0.5 + 0.5) * 255));
        }
    }
];

function createFallbackImage(pixel) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = FALLBACK_SIZE;
    const context = canvas.getContext("2d");
    const image = context.createImageData(FALLBACK_SIZE, FALLBACK_SIZE);

    for (let y = 0; y < FALLBACK_SIZE; y++) {
        for (let x = 0; x < FALLBACK_SIZE; x++) {
            image.data.set([...pixel(x, y), 255], 4 * (y * FALLBACK_SIZE + x));
        }
    }
    context.putImageData(image, 0, 0);
    return canvas;
}

function toPowerOfTwo(image, maxSize) {
    const { width, height } = image;
    if (isPowerOfTwo(width) && isPowerOfTwo(height) && Math.max(width, height) <= maxSize) {
        return image;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(nearestPowerOfTwo(width), maxSize);
    canvas.height = Math.min(nearestPowerOfTwo(height), maxSize);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
}

function uploadTexture(gl, texture, image) {
    const source = toPowerOfTwo(image, gl.getParameter(gl.MAX_TEXTURE_SIZE));

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
}

function loadTexture(gl, source, onStatus) {
    const texture = gl.createTexture();
    uploadTexture(gl, texture, createFallbackImage(source.fallbackPixel));
    onStatus(source.url, "loading");

    const fail = reason => {
        console.warn("Using fallback for " + source.url + ": " + reason);
        onStatus(source.url, "fallback");
    };

    const image = new Image();
    image.onload = () => {
        try {
            uploadTexture(gl, texture, image);
            onStatus(source.url, "loaded");
        }
        catch (e) {
            fail(e.message);
        }
    };
    image.onerror = () => fail("file could not be loaded");
    image.src = source.url;

    return texture;
}

function Model(gl, name, options) {
    this.name = name;
    this.params = Object.assign({}, MODEL_DEFAULTS, options);

    const buffers = {
        vertex: gl.createBuffer(),
        normal: gl.createBuffer(),
        tangent: gl.createBuffer(),
        texCoord: gl.createBuffer(),
        index: gl.createBuffer()
    };
    let textures = [];
    let indexCount = 0;

    this.SurfacePoint = function (u, v) {
        const p = this.params;
        return [
            p.scale * u * Math.cos(v),
            p.scale * u * Math.sin(v),
            p.scale * p.A * Math.exp(-p.d * u) * Math.cos(p.w * u)
        ];
    };

    this.TexCoord = function (u, s) {
        const { U_MAX, textureRepeat } = this.params;
        return [s * textureRepeat[0], (1 - u / U_MAX) * textureRepeat[1]];
    };

    this.PointOnMesh = function (u, v) {
        const { Nu, Nv, U_MAX } = this.params;
        const gridU = u / U_MAX * Nu;
        const gridV = v / (2 * Math.PI) * Nv;
        const i = Math.min(Math.floor(gridU), Nu - 1);
        const j = Math.min(Math.floor(gridV), Nv - 1);
        const x = gridU - i;
        const y = gridV - j;

        const corner = (di, dj) =>
            this.SurfacePoint(U_MAX * (i + di) / Nu, 2 * Math.PI * ((j + dj) % Nv) / Nv);
        const combine = (...terms) =>
            terms.reduce((sum, [point, weight]) => Vec3.add(sum, Vec3.scale(point, weight)), [0, 0, 0]);

        const a = corner(0, 0);
        const b = corner(1, 0);
        const c = corner(1, 1);
        const d = corner(0, 1);

        if (i === 0) {
            return combine([a, 1 - x], [b, x * (1 - y)], [c, x * y]);
        }
        return x >= y
            ? combine([a, 1 - x], [b, x - y], [c, y])
            : combine([a, 1 - y], [c, x], [d, y - x]);
    };

    this.GenerateMesh = function () {
        const { Nu, Nv, U_MAX } = this.params;
        const mesh = { positions: [], tangents: [], texCoords: [], weld: [], indices: [] };

        const addVertex = (u, v, s, weldId) => {
            const angle = 2 * Math.PI * v;
            mesh.positions.push(this.SurfacePoint(u, angle));
            mesh.tangents.push([-Math.sin(angle), Math.cos(angle), 0]);
            mesh.texCoords.push(this.TexCoord(u, s));
            mesh.weld.push(weldId);
        };

        for (let j = 0; j < Nv; j++) {
            const middle = (j + 0.5) / Nv;
            addVertex(0, middle, middle, 0);
        }

        for (let i = 1; i <= Nu; i++) {
            const u = U_MAX * i / Nu;
            for (let j = 0; j <= Nv; j++) {
                const column = j % Nv;
                addVertex(u, column / Nv, j / Nv, 1 + (i - 1) * Nv + column);
            }
        }

        const indexOf = (i, j) => Nv + (i - 1) * (Nv + 1) + j;

        for (let j = 0; j < Nv; j++) {
            mesh.indices.push(j, indexOf(1, j), indexOf(1, j + 1));
        }

        for (let i = 1; i < Nu; i++) {
            for (let j = 0; j < Nv; j++) {
                const a = indexOf(i, j);
                const b = indexOf(i + 1, j);
                const c = indexOf(i + 1, j + 1);
                const d = indexOf(i, j + 1);
                mesh.indices.push(a, b, c, a, c, d);
            }
        }
        return mesh;
    };

    this.ComputeNormals = function ({ positions, indices, weld }) {
        const sums = positions.map(() => [0, 0, 0]);

        for (let t = 0; t < indices.length; t += 3) {
            const triangle = [indices[t], indices[t + 1], indices[t + 2]];
            const [p0, p1, p2] = triangle.map(index => positions[index]);
            const facetNormal = Vec3.normalize(
                Vec3.cross(Vec3.subtract(p1, p0), Vec3.subtract(p2, p0))
            );

            for (const index of triangle) {
                sums[weld[index]] = Vec3.add(sums[weld[index]], facetNormal);
            }
        }
        return weld.map(id => Vec3.normalize(sums[id]));
    };

    const fillBuffer = function (buffer, data) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.flat()), gl.STATIC_DRAW);
    };

    this.Build = function () {
        const mesh = this.GenerateMesh();
        const normals = this.ComputeNormals(mesh);
        const tangents = mesh.tangents.map((t, i) => Vec3.orthogonalize(t, normals[i]));

        fillBuffer(buffers.vertex, mesh.positions);
        fillBuffer(buffers.normal, normals);
        fillBuffer(buffers.tangent, tangents);
        fillBuffer(buffers.texCoord, mesh.texCoords);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.index);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW);
        indexCount = mesh.indices.length;
    };

    this.SetGranularity = function (Nu, Nv) {
        this.params.Nu = Nu;
        this.params.Nv = Nv;
        this.Build();
    };

    this.LoadTextures = function (onStatus) {
        textures = TEXTURE_SOURCES.map(source => ({
            uniform: source.uniform,
            texture: loadTexture(gl, source, onStatus)
        }));
    };

    const bindAttribute = function (buffer, location, size) {
        if (location < 0) {
            return;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(location);
    };

    this.Draw = function (shProgram) {
        bindAttribute(buffers.vertex, shProgram.iAttribVertex, 3);
        bindAttribute(buffers.normal, shProgram.iAttribNormal, 3);
        bindAttribute(buffers.tangent, shProgram.iAttribTangent, 3);
        bindAttribute(buffers.texCoord, shProgram.iAttribTexCoord, 2);

        textures.forEach(({ uniform, texture }, unit) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.uniform1i(shProgram.samplers[uniform], unit);
        });

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.index);
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
    };

    this.Build();
}