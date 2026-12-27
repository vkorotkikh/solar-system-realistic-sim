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
    line = half + .5
    inlet = RADIATOR_BANKS[0][0] - 1.6
    ports = [inlet, *(b + .65 for _, b in RADIATOR_BANKS)]
    # Keep the headers and valves within the depth of the wrap. The active
    # carbon beds and the covers above them share a single heat budget.
    add("cooling-lines", "Radiator supply & return lines", "pods", "brass",
        circuits(S.tube((-.57, line, inlet), (-.57, line, ports[-1]), .29, n_around=8)), pods)
    add("cooling-blocks", "Header isolation valves", "pods", "iron",
        circuits(S.merge(S.box(-.99, -.17, line - .52, line + .52, z - .56, z + .56) for z in ports)), pods)
