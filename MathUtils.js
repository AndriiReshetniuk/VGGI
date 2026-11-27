'use strict';

const Vec3 = {
    add(a, b) {
        return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    },

    subtract(a, b) {
        return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    },

    scale(a, s) {
        return [a[0] * s, a[1] * s, a[2] * s];
    },

    dot(a, b) {
        return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    },

    cross(a, b) {
        return [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0]
        ];
    },

    normalize(a) {
        const length = Math.hypot(a[0], a[1], a[2]);
        return length > 0 ? [a[0] / length, a[1] / length, a[2] / length] : [0, 0, 0];
    },

    orthogonalize(vector, unitNormal) {
        const projection = Vec3.scale(unitNormal, Vec3.dot(unitNormal, vector));
        return Vec3.normalize(Vec3.subtract(vector, projection));
    }
};

function transformPoint(m, p) {
    return [
        m[0] * p[0] + m[4] * p[1] + m[8]  * p[2] + m[12],
        m[1] * p[0] + m[5] * p[1] + m[9]  * p[2] + m[13],
        m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
    ];
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function wrap(value, period) {
    return ((value % period) + period) % period;
}

function degToRad(degrees) {
    return degrees * Math.PI / 180;
}

function isPowerOfTwo(value) {
    return (value & (value - 1)) === 0;
}

function nearestPowerOfTwo(value) {
    return Math.pow(2, Math.round(Math.log2(value)));
}