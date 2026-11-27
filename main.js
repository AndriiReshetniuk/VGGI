'use strict';

const LIGHT_ORBIT = {
    radius: 2.5,
    height: 1.5,
    speed: 1.0
};

const PIVOT_SPEED = {
    u: 1.0,
    v: 1.5,
    angle: 60
};

const KEY_ACTIONS = {
    KeyA: { u: -1 },
    KeyD: { u: 1 },
    KeyS: { v: -1 },
    KeyW: { v: 1 },
    KeyQ: { angle: -1 },
    KeyE: { angle: 1 }
};

const pressedKeys = new Set();

let pivot;
let textureAngle = 0;
let previousTime = null;
let gl;
let surface;
let shProgram;
let spaceball;
let lightAngle = 0;

function ShaderProgram(name, program) {
    this.name = name;
    this.prog = program;

    this.iAttribVertex = gl.getAttribLocation(program, "vertex");
    this.iAttribNormal = gl.getAttribLocation(program, "normal");
    this.iAttribTangent = gl.getAttribLocation(program, "tangent");
    this.iAttribTexCoord = gl.getAttribLocation(program, "texCoord");
    this.iModelViewMatrix = gl.getUniformLocation(program, "ModelViewMatrix");
    this.iProjectionMatrix = gl.getUniformLocation(program, "ProjectionMatrix");
    this.iLightPosition = gl.getUniformLocation(program, "lightPosition");
    this.iTextureAngle = gl.getUniformLocation(program, "textureAngle");
    this.iPivotTexCoord = gl.getUniformLocation(program, "pivotTexCoord");
    this.iPivotPosition = gl.getUniformLocation(program, "pivotPosition");
    this.samplers = {
        diffuseMap: gl.getUniformLocation(program, "diffuseMap"),
        specularMap: gl.getUniformLocation(program, "specularMap"),
        normalMap: gl.getUniformLocation(program, "normalMap")
    };

    this.Use = function () {
        gl.useProgram(this.prog);
    };
}

function getModelViewMatrix() {
    const rotateToPointZero = m4.axisRotation([0.707, 0.707, 0], 0.7);
    const translateToPointZero = m4.translation(0, 0, -10);
    const rotated = m4.multiply(rotateToPointZero, spaceball.getViewMatrix());
    return m4.multiply(translateToPointZero, rotated);
}

function getLightPosition() {
    return [
        LIGHT_ORBIT.radius * Math.cos(lightAngle),
        LIGHT_ORBIT.radius * Math.sin(lightAngle),
        LIGHT_ORBIT.height
    ];
}

function draw() {
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const projection = m4.perspective(Math.PI / 8, gl.canvas.width / gl.canvas.height, 8, 12);
    const modelView = getModelViewMatrix();

    gl.uniformMatrix4fv(shProgram.iProjectionMatrix, false, projection);
    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, modelView);
    gl.uniform3fv(shProgram.iLightPosition, transformPoint(modelView, getLightPosition()));

    gl.uniform1f(shProgram.iTextureAngle, degToRad(textureAngle));
    gl.uniform2fv(shProgram.iPivotTexCoord, surface.TexCoord(pivot.u, pivot.v / (2 * Math.PI)));
    gl.uniform3fv(shProgram.iPivotPosition, surface.PointOnMesh(pivot.u, pivot.v));

    surface.Draw(shProgram);
}

function showPivot() {
    const degrees = pivot.v * 180 / Math.PI;
    document.getElementById("value-pivot-u").textContent = pivot.u.toFixed(2);
    document.getElementById("value-pivot-v").textContent =
        pivot.v.toFixed(2) + " rad (" + degrees.toFixed(0) + "°)";
    document.getElementById("value-angle").textContent = textureAngle.toFixed(1) + "°";
}

function resetPivot() {
    pivot = { u: surface.params.U_MAX / 2, v: Math.PI };
    textureAngle = 0;
    showPivot();
}

function applyKeys(deltaTime) {
    if (pressedKeys.size === 0) {
        return;
    }
    for (const code of pressedKeys) {
        const { u = 0, v = 0, angle = 0 } = KEY_ACTIONS[code];
        pivot.u = clamp(pivot.u + u * PIVOT_SPEED.u * deltaTime, 0, surface.params.U_MAX);
        pivot.v = clamp(pivot.v + v * PIVOT_SPEED.v * deltaTime, 0, 2 * Math.PI);
        textureAngle = wrap(textureAngle + angle * PIVOT_SPEED.angle * deltaTime, 360);
    }
    showPivot();
}

function initKeyboard() {
    window.addEventListener("keydown", event => {
        if (event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }
        if (event.code === "KeyR") {
            resetPivot();
        }
        else if (event.code in KEY_ACTIONS) {
            pressedKeys.add(event.code);
        }
    });
    window.addEventListener("keyup", event => pressedKeys.delete(event.code));
    window.addEventListener("blur", () => pressedKeys.clear());
    document.getElementById("button-reset").addEventListener("click", resetPivot);
}

function animate(time) {
    const deltaTime = previousTime === null ? 0 : Math.min((time - previousTime) / 1000, 0.1);
    previousTime = time;
    applyKeys(deltaTime);
    lightAngle = LIGHT_ORBIT.speed * time / 1000;
    draw();
    requestAnimationFrame(animate);
}

function initControls() {
    const sliderU = document.getElementById("slider-u");
    const sliderV = document.getElementById("slider-v");
    const valueU = document.getElementById("value-u");
    const valueV = document.getElementById("value-v");

    sliderU.value = surface.params.Nu;
    sliderV.value = surface.params.Nv;

    const showValues = () => {
        valueU.textContent = sliderU.value;
        valueV.textContent = sliderV.value;
    };

    const update = () => {
        showValues();
        surface.SetGranularity(Number(sliderU.value), Number(sliderV.value));
        draw();
    };

    sliderU.addEventListener("input", update);
    sliderV.addEventListener("input", update);
    showValues();
}

const textureStates = {};

function showTextureStatus(url, state) {
    textureStates[url] = state;
    document.getElementById("texture-status").textContent = Object.entries(textureStates)
        .map(([name, value]) => name + ": " + value)
        .join(" | ");
}

function initGL() {
    const prog = createProgram(gl, vertexShaderSource, fragmentShaderSource);

    shProgram = new ShaderProgram('NormalMapping', prog);
    shProgram.Use();

    surface = new Model(gl, 'Damping Circular Waves');
    surface.LoadTextures(showTextureStatus);

    gl.enable(gl.DEPTH_TEST);
}

function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const kind = type === gl.VERTEX_SHADER ? "vertex" : "fragment";
        throw new Error("Error in " + kind + " shader: " + gl.getShaderInfoLog(shader));
    }
    return shader;
}

function createProgram(gl, vShader, fShader) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vShader));
    gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fShader));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error("Link error in program: " + gl.getProgramInfoLog(prog));
    }
    return prog;
}

function init() {
    let canvas;
    try {
        canvas = document.getElementById("webglcanvas");
        gl = canvas.getContext("webgl");
        if (!gl) {
            throw "Browser does not support WebGL";
        }
    }
    catch (e) {
        document.getElementById("canvas-holder").innerHTML =
            "<p>Sorry, could not get a WebGL graphics context.</p>";
        return;
    }
    try {
        initGL();
    }
    catch (e) {
        document.getElementById("canvas-holder").innerHTML =
            "<p>Sorry, could not initialize the WebGL graphics context: " + e + "</p>";
        return;
    }

    resetPivot();
    spaceball = new TrackballRotator(canvas, draw, 0);

    initControls();
    initKeyboard();
    requestAnimationFrame(animate);
}