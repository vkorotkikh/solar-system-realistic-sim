// Gallery mesh assumptions in metres, not measured flight hardware. See the
// engine placements in backend/shipyard/starship.py and backend/shipyard/drover.py.
function triangle(radius: number, startDeg: number) {
  return [0, 120, 240].map(offset => {
    const angle = (startDeg + offset) * Math.PI / 180;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
}

export const inspectionNozzles = {
  starship: [...triangle(.95, 0), ...triangle(3.2, 60)],
  drover: triangle(1.5, 90),
};
