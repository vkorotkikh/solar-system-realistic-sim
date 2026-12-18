// Static reference surface. Keep the solid channel for flagged ice and negative dry land.
// With no flagged contribution the proxy is the solid, preserving filter rounding.
export const drawnHeightGLSL = /* glsl */`
float solidHeightKm(vec3 surface) {
    return surface.z == 0.0 ? surface.y : surface.x;
}
float drawnHeightKm(vec3 surface, bool sea, float lake) {
    if (sea) return 0.0;
    if (lake > 0.5) return surface.y;
    return solidHeightKm(surface);
}
`;
