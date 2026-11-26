'use strict';

const MODEL_DEFAULTS = {
    A: 1.0,
    d: 0.6,
    w: 5.0,
    U_MAX: 3.0,
    Nu: 40,
    Nv: 48,
    scale: 0.6
};

function Model(gl, name, options) {
    this.name = name;
    this.params = Object.assign({}, MODEL_DEFAULTS, options);

    const vertexBuffer = gl.createBuffer();
    const normalBuffer = gl.createBuffer();
    const indexBuffer = gl.createBuffer();
    let indexCount = 0;

    this.SurfacePoint = function (u, v) {
        const p = this.params;
        return [
            p.scale * u * Math.cos(v),
            p.scale * u * Math.sin(v),
            p.scale * p.A * Math.exp(-p.d * u) * Math.cos(p.w * u)
        ];
    };

    this.GenerateVertices = function () {
        const { Nu, Nv, U_MAX } = this.params;
        const vertices = [this.SurfacePoint(0, 0)];

        for (let i = 1; i <= Nu; i++) {
            const u = U_MAX * i / Nu;
            for (let j = 0; j < Nv; j++) {
                vertices.push(this.SurfacePoint(u, 2 * Math.PI * j / Nv));
            }
        }
        return vertices;
    };

    this.GenerateIndices = function () {
        const { Nu, Nv } = this.params;
        const indexOf = (i, j) => 1 + (i - 1) * Nv + (j % Nv);
        const indices = [];

        for (let j = 0; j < Nv; j++) {
            indices.push(0, indexOf(1, j), indexOf(1, j + 1));
        }

        for (let i = 1; i < Nu; i++) {
            for (let j = 0; j < Nv; j++) {
                const a = indexOf(i, j);
                const b = indexOf(i + 1, j);
                const c = indexOf(i + 1, j + 1);
                const d = indexOf(i, j + 1);
                indices.push(a, b, c, a, c, d);
            }
        }
        return indices;
    };

    this.ComputeNormals = function (vertices, indices) {
        const sums = vertices.map(() => [0, 0, 0]);

        for (let t = 0; t < indices.length; t += 3) {
            const triangle = [indices[t], indices[t + 1], indices[t + 2]];
            const [p0, p1, p2] = triangle.map(index => vertices[index]);
            const facetNormal = Vec3.normalize(
                Vec3.cross(Vec3.subtract(p1, p0), Vec3.subtract(p2, p0))
            );

            for (const index of triangle) {
                for (let k = 0; k < 3; k++) {
                    sums[index][k] += facetNormal[k];
                }
            }
        }
        return sums.map(Vec3.normalize);
    };

    this.Build = function () {
        const vertices = this.GenerateVertices();
        const indices = this.GenerateIndices();
        const normals = this.ComputeNormals(vertices, indices);

        gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices.flat()), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals.flat()), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
        indexCount = indices.length;
    };

    this.SetGranularity = function (Nu, Nv) {
        this.params.Nu = Nu;
        this.params.Nv = Nv;
        this.Build();
    };

    const bindAttribute = function (buffer, location) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(location);
    };

    this.Draw = function (shProgram) {
        bindAttribute(vertexBuffer, shProgram.iAttribVertex);
        bindAttribute(normalBuffer, shProgram.iAttribNormal);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
    };

    this.Build();
}