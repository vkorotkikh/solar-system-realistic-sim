"""Feed and return circuits beside the flush radiators on each Hyperion drive."""

from .. import solids as S


def add_details(add):
    from .arsia import BANK_WIDTH, POD_SITES, RADIATOR_BANKS, _plate, _radiator_facet

    pods = [(x, y, z, a + 45) for x, y, z, a in POD_SITES]

    def pair(mesh):
        v, f = mesh
        return S.merge([mesh, (v * [1, -1, 1], f[:, ::-1])])

    def circuits(mesh):
        # First reflect about the bank centreline. Seat that pair on the
        # tapered facet exactly as in _pods, then mirror to the other facet.
        return pair(_radiator_facet(pair(mesh)))

    half = BANK_WIDTH / 2
    line = half + 1.65
    inlet = RADIATOR_BANKS[0][0] - 1.6
    # The 1.3-wide copper headers start immediately beyond each active face.
    ports = [inlet, *(b + 0.65 for _, b in RADIATOR_BANKS)]
    end = ports[-1]
    add(
        "cooling-trays",
        "Coolant pipe channels",
        "pods",
        "shadow",
        circuits(_plate(-0.05, 0.11, line + 0.15, 1.2, 20, end + 1, 0.48)),
        pods,
        "Black channel beds outside the radiator ribs keep the pipework clear of the emitting faces.",
    )
    add(
        "cooling-lines",
        "Radiator supply & return lines",
        "pods",
        "brass",
        circuits(S.tube((0.52, line, inlet), (0.52, line, end), 0.29, n_around=8)),
        pods,
        "The hot line feeds four banks in parallel. The opposite line collects cooled fluid for the drive.",
    )
    add(
        "cooling-blocks",
        "Heat collectors & pipe guards",
        "pods",
        "basalt",
        circuits(S.merge([
            S.box(0.07, 0.86, line + 0.9, line + 1.13, inlet - 0.5, end + 0.5),
            _plate(0.06, 1.08, line, 0.8, inlet - 0.7, inlet + 0.7, 0.32),
            *[_plate(0.08, 1.08, half + 1.04, 1.37, z - 0.56, z + 0.56, 0.25) for z in ports[1:]],
        ])),
        pods,
        "An armoured lip shelters the line. Each collector joins it to one transverse copper header.",
    )
    add(
        "cooling-caps",
        "Coolant isolation valves",
        "pods",
        "titanium",
        circuits(S.place(S.hex_prisms([(-z, line) for z in ports], 0.65, 1.06, 1.23), axis=(1, 0, 0))),
        pods,
        "Close both valves on a header to isolate its bank. The aft pair shuts off the whole circuit.",
    )
