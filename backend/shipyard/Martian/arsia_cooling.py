"""Feed and return circuits beside the flush radiators on each Hyperion drive."""

from .. import solids as S


def add_details(add):
    from .arsia import BANK_WIDTH, POD_SITES, RADIATOR_BANKS, _radiator_facet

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
    # Bury the supply and return inside the armour. Only the
    # valve heads reach through the thinner carbon supply covers.
    # The 1.3-wide copper headers start immediately beyond each active face.
    ports = [inlet, *(b + 0.65 for _, b in RADIATOR_BANKS)]
    end = ports[-1]
    add(
        "cooling-trays",
        "Coolant pipe channels",
        "pods",
        "shadow",
        circuits(S.box(-0.84, -0.71, line - 0.7, line + 0.7, 20, end + 1)),
        pods,
        "Recessed channels carry the pipework along both sides of the radiator beds.",
    )
    add(
        "cooling-lines",
        "Radiator supply & return lines",
        "pods",
        "brass",
        circuits(S.tube((-0.47, line, inlet), (-0.47, line, end), 0.29, n_around=6)),
        pods,
        "The hot line feeds four banks in parallel. The opposite line collects cooled fluid for the drive.",
    )
    add(
        "cooling-blocks",
        "Heat collectors & valve seats",
        "pods",
        "basalt",
        circuits(S.merge([
            S.box(-0.79, 0.3, line - 0.7, line + 0.7, inlet - 0.6, inlet + 0.6),
            *[S.box(-0.79, 0.3, half - 0.3, line + 0.7, z - 0.56, z + 0.56) for z in ports[1:]],
        ])),
        pods,
        "Each collector joins the shielded line to one transverse copper header.",
    )
    add(
        "cooling-caps",
        "Coolant isolation valves",
        "pods",
        "titanium",
        circuits(S.merge(S.box(0.26, 0.69, line - 0.31, line + 0.31, z - 0.48, z + 0.48) for z in ports)),
        pods,
        "Close both valves on a header to isolate its bank. The aft pair shuts off the whole circuit.",
    )
