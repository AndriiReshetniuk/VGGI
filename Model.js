'use strict';


const MODEL_DEFAULTS = {
    A: 1.0,          
    d: 0.6,          
    w: 5.0,          
    U_MAX: 3.0,      
    Nu: 30,          
    Nv: 36,          
    uSamples: 150,   
    vSamples: 90,    
    scale: 0.6       
};


function Model(gl, name, options) {
    this.name = name;
    this.gl = gl;
    this.params = Object.assign({}, MODEL_DEFAULTS, options);


    this.uCurves = [];   
    this.vCurves = [];   


    this.uBuffer = gl.createBuffer();
    this.vBuffer = gl.createBuffer();
    this.uRanges = [];  
    this.vRanges = [];   


    this.uColor = [1.0, 0.85, 0.0, 1.0];  
    this.vColor = [0.0, 0.85, 1.0, 1.0];   


    this.SurfacePoint = function (u, v) {
        const p = this.params;
        return [
            p.scale * u * Math.cos(v),
            p.scale * u * Math.sin(v),
            p.scale * p.A * Math.exp(-p.d * u) * Math.cos(p.w * u)
        ];
    };


    this.GenerateUCurves = function () {
        const p = this.params;
        this.uCurves = [];
        for (let i = 0; i < p.Nu; i++) {
            const u = p.U_MAX * i / (p.Nu - 1);
            const points = [];
            for (let j = 0; j <= p.vSamples; j++) {
                const v = 2 * Math.PI * j / p.vSamples;
                points.push(this.SurfacePoint(u, v));
            }
            this.uCurves.push({ param: u, points: points });
        }
    };

    this.GenerateVCurves = function () {
        const p = this.params;
        this.vCurves = [];
        for (let j = 0; j < p.Nv; j++) {
            const v = 2 * Math.PI * j / p.Nv;  
            const points = [];
            for (let i = 0; i <= p.uSamples; i++) {
                const u = p.U_MAX * i / p.uSamples;
                points.push(this.SurfacePoint(u, v));
            }
            this.vCurves.push({ param: v, points: points });
        }
    };


    this.Flatten = function (curves) {
        const flat = [];
        const ranges = [];
        for (const curve of curves) {
            ranges.push({ first: flat.length / 3, count: curve.points.length });
            for (const pt of curve.points) {
                flat.push(pt[0], pt[1], pt[2]);
            }
        }
        return { data: new Float32Array(flat), ranges: ranges };
    };


    this.Build = function () {
        const gl = this.gl;
        this.GenerateUCurves();
        this.GenerateVCurves();

        const u = this.Flatten(this.uCurves);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.uBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, u.data, gl.STATIC_DRAW);
        this.uRanges = u.ranges;

        const v = this.Flatten(this.vCurves);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, v.data, gl.STATIC_DRAW);
        this.vRanges = v.ranges;
    };

    this.DrawSet = function (shProgram, buffer, ranges, color) {
        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.vertexAttribPointer(shProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribVertex);
        gl.uniform4fv(shProgram.iColor, color);
        for (const r of ranges) {
            gl.drawArrays(gl.LINE_STRIP, r.first, r.count);
        }
    };


    this.Draw = function (shProgram) {
        this.DrawSet(shProgram, this.uBuffer, this.uRanges, this.uColor);
        this.DrawSet(shProgram, this.vBuffer, this.vRanges, this.vColor);
    };

    this.Build();
}