'use strict';

const vertexShaderSource = `
attribute vec3 vertex;
attribute vec3 normal;

uniform mat4 ModelViewMatrix;
uniform mat4 ProjectionMatrix;
uniform vec3 lightPosition;

varying vec3 vColor;

const vec3 ambientColor  = vec3(0.10, 0.07, 0.03);
const vec3 diffuseColor  = vec3(0.85, 0.60, 0.15);
const vec3 specularColor = vec3(0.70, 0.70, 0.70);
const float shininess = 32.0;

void main() {
    vec4 position = ModelViewMatrix * vec4(vertex, 1.0);
    vec3 N = normalize((ModelViewMatrix * vec4(normal, 0.0)).xyz);

    if (dot(N, -position.xyz) < 0.0) {
        N = -N;
    }

    vec3 L = normalize(lightPosition - position.xyz);
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 R = reflect(-L, N);

    float lambert = max(dot(N, L), 0.0);
    float specular = lambert > 0.0 ? pow(max(dot(R, V), 0.0), shininess) : 0.0;

    vColor = ambientColor + diffuseColor * lambert + specularColor * specular;
    gl_Position = ProjectionMatrix * position;
}`;

const fragmentShaderSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
   precision highp float;
#else
   precision mediump float;
#endif

varying vec3 vColor;

void main() {
    gl_FragColor = vec4(vColor, 1.0);
}`;