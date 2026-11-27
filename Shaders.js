'use strict';

const vertexShaderSource = `
attribute vec3 vertex;
attribute vec3 normal;
attribute vec3 tangent;
attribute vec2 texCoord;

uniform mat4 ModelViewMatrix;
uniform mat4 ProjectionMatrix;
uniform mediump float textureAngle;
uniform vec2 pivotTexCoord;

varying vec3 vModelPosition;
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vTangent;
varying vec2 vTexCoord;

void main() {
    vec4 position = ModelViewMatrix * vec4(vertex, 1.0);

    vPosition = position.xyz;
    vNormal = (ModelViewMatrix * vec4(normal, 0.0)).xyz;
    vTangent = (ModelViewMatrix * vec4(tangent, 0.0)).xyz;
    vModelPosition = vertex;

    float c = cos(textureAngle);
    float s = sin(textureAngle);
    mat2 rotation = mat2(c, s, -s, c);
    vTexCoord = rotation * (texCoord - pivotTexCoord) + pivotTexCoord;

    gl_Position = ProjectionMatrix * position;
}`;

const fragmentShaderSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
   precision highp float;
#else
   precision mediump float;
#endif

uniform vec3 lightPosition;
uniform sampler2D diffuseMap;
uniform sampler2D specularMap;
uniform sampler2D normalMap;
uniform mediump float textureAngle;
uniform vec3 pivotPosition;

varying vec3 vModelPosition;
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vTangent;
varying vec2 vTexCoord;

const vec3 ambientColor  = vec3(0.08, 0.08, 0.08);
const vec3 diffuseColor  = vec3(0.90, 0.90, 0.90);
const vec3 specularColor = vec3(0.80, 0.80, 0.80);
const float shininess = 32.0;
const float markerRadius = 0.07;

void main() {
    float markerDistance = distance(vModelPosition, pivotPosition);
    if (markerDistance < markerRadius) {
        vec3 markerColor = markerDistance < 0.6 * markerRadius ? vec3(1.0, 0.0, 0.2) : vec3(1.0);
        gl_FragColor = vec4(markerColor, 1.0);
        return;
    }

    vec3 N = normalize(vNormal);
    vec3 T = normalize(vTangent - N * dot(N, vTangent));
    vec3 B = cross(N, T);

    float c = cos(textureAngle);
    float s = sin(textureAngle);
    vec3 rotatedT = c * T - s * B;
    vec3 rotatedB = s * T + c * B;

    float side = gl_FrontFacing ? 1.0 : -1.0;
    mat3 TBN = mat3(rotatedT, rotatedB, N * side);

    vec3 tangentNormal = texture2D(normalMap, vTexCoord).rgb * 2.0 - 1.0;
    vec3 mappedNormal = normalize(TBN * tangentNormal);

    vec3 L = normalize(lightPosition - vPosition);
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 R = reflect(-L, mappedNormal);

    float lambert = max(dot(mappedNormal, L), 0.0);
    float highlight = lambert > 0.0 ? pow(max(dot(R, V), 0.0), shininess) : 0.0;

    vec3 diffuseTexel = texture2D(diffuseMap, vTexCoord).rgb;
    vec3 specularTexel = texture2D(specularMap, vTexCoord).rgb;

    vec3 color = ambientColor
               + diffuseColor * diffuseTexel * lambert
               + specularColor * specularTexel * highlight;

    gl_FragColor = vec4(color, 1.0);
}`;