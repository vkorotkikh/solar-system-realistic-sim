// Static sea level (0 m), ice kept. The blue channel of the north-first half-float
// field is the lowest level that can reach the cell over its intact surface.
export const isLandGLSL = /* glsl */`
bool isSea(vec4 h) { return h.b < 0.0; }
bool isWater(vec4 h, float lake) { return isSea(h) || lake > 0.5; }
// Map v = 0 at the south pole. Both textures repeat in u across the dateline.
vec4 sampleHeights(sampler2D heights, vec2 uv) { return texture(heights, vec2(uv.x, 1.0 - uv.y)); }
float sampleLake(sampler2D lake, vec2 uv) { return texture(lake, vec2(uv.x, 1.0 - uv.y)).r; }
`;
