'use strict';

const Vec3 = {
    subtract(a, b) {
        return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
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
    }
};

function transformPoint(m, p) {
    return [
        m[0] * p[0] + m[4] * p[1] + m[8]  * p[2] + m[12],
        m[1] * p[0] + m[5] * p[1] + m[9]  * p[2] + m[13],
        m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
    ];
}