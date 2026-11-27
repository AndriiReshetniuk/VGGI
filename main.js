'use strict';

const LIGHT_ORBIT = {
    radius: 2.5,
    height: 1.5,
    speed: 1.0
};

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

    surface.Draw(shProgram);
}

function animate(time) {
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

    spaceball = new TrackballRotator(canvas, draw, 0);

    initControls();
    requestAnimationFrame(animate);
}