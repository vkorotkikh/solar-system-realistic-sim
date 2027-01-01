"""Bounded exact Schmidt/no-CS PFSS evaluation, with no sampled-field cache.

Only two adjacent harmonic degrees are retained. Orders and positions are
vectorized; the sole recurrence loop is over degree. Transverse components come
from the rotation operator r x grad, which maps a degree onto itself: it needs
no theta derivative and no division by sin(theta), so poles are ordinary points.
All requested modes are evaluated, including at the photosphere and poles.
"""
from __future__ import annotations

import math

import numpy as np


MAX_COEFFICIENT_DEGREE = 90
FIELD_BATCH_POINTS = 1024


def schmidt_latitude_design(degree, order, mu):
    """One order's projection design, retaining O(latitude_count * degree) values."""
    if isinstance(degree, (bool, np.bool_)) or not isinstance(degree, (int, np.integer)) or not 0 <= degree <= MAX_COEFFICIENT_DEGREE:
        raise ValueError("PFSS degree must be an integer in [0, 90]")
    mu = np.asarray(mu, dtype=float)
    if mu.ndim != 1 or not np.isfinite(mu).all() or np.any(abs(mu) > 1):
        raise ValueError("latitude design requires finite one-dimensional mu in [-1, 1]")
    st = np.sqrt((1 - mu) * (1 + mu))
    diagonal = 1.0
    for k in range(2, order + 1):
        diagonal *= math.sqrt((2*k - 1) / (2*k))
    design = np.empty((len(mu), degree - order + 1))
    design[:, 0] = diagonal * st**order
    if order < degree:
        design[:, 1] = math.sqrt(2*order + 1) * mu * design[:, 0]
    for l in range(order + 2, degree + 1):
        denominator = l*l - order*order
        a = (2*l - 1) / math.sqrt(denominator)
        b = math.sqrt(((l - 1)**2 - order*order) / denominator)
        design[:, l-order] = a * mu * design[:, l-order-1] - b * design[:, l-order-2]
    return design


class StreamingPFSS:
    def __init__(self, g, h, degree, source_radius):
        if isinstance(degree, (bool, np.bool_)) or not isinstance(degree, (int, np.integer)) or not 0 <= degree <= MAX_COEFFICIENT_DEGREE:
            raise ValueError("PFSS degree must be an integer in [0, 90]")
        self.degree = int(degree)
        self.rss = float(source_radius)
        if not math.isfinite(self.rss) or self.rss <= 1:
            raise ValueError("PFSS source radius must be finite and greater than 1")
        self.g, self.h = np.zeros((2, degree + 1, degree + 1))
        for source, target in ((g, self.g), (h, self.h)):
            source = np.asarray(source, dtype=float)
            rows, cols = min(len(source), degree + 1), min(source.shape[1], degree + 1)
            target[:rows, :cols] = source[:rows, :cols]
        self.orders = np.arange(degree + 1)
        self.denominators = self.orders + 1 + self.orders * self.rss**(-2*self.orders - 1)

        # Monic recurrence q[l] = mu q[l-1] - b q[l-2] for the Schmidt functions
        # divided by a constant per mode. The constants are applied in _weights.
        self._scale = np.ones((degree + 1, degree + 1))
        self._recurrence = []
        for l in range(1, degree + 1):
            m = self.orders[:l]
            self._scale[l, :l] = (2*l - 1) / np.sqrt(l*l - m*m) * self._scale[l-1, :l]
            low = m[:l-1]
            b = ((l - 1)**2 - low**2) / ((2*l - 1) * (2*l - 3))
            diagonal = 1 if l == 1 else math.sqrt((2*l - 1) / (2*l))
            self._recurrence.append((l, b[:, None], diagonal))
        self._weights_source = None

    def _weights(self):
        """Weights of q cos(m phi) and q sin(m phi) in Y and in r x grad Y, per degree.

        ``g`` and ``h`` are public and writable, so the weights are rebuilt
        whenever they no longer match the coefficients in use.
        """
        source = self._weights_source
        if source is not None and np.array_equal(source[0], self.g) and np.array_equal(source[1], self.h):
            return source[2]
        g_all, h_all = self.g.copy(), self.h.copy()
        weights = []
        for l in range(1, self.degree + 1):
            m = self.orders[:l+1]
            g, h = g_all[l, :l+1], h_all[l, :l+1].copy()
            h[0] = 0  # sin(0) = 0
            # Ladder factors to orders m+1 and m-1. Schmidt normalization has an
            # extra sqrt(2) between order 0 and order 1.
            up = 0.5 * np.sqrt((l - m[:-1]) * (l + m[:-1] + 1.0))
            down = 0.5 * np.sqrt((l + m[1:]) * (l - m[1:] + 1.0))
            up[0] *= math.sqrt(2)
            down[0] *= math.sqrt(2)
            matrix = np.zeros((4, 2, l + 1))
            value, x, y, z = matrix
            value[0], value[1] = g, h
            x[0, 1:] -= up * h[:-1]
            x[1, 1:] += up * g[:-1]
            y[0, 1:] -= up * g[:-1]
            y[1, 1:] -= up * h[:-1]
            x[0, :-1] -= down * h[1:]
            x[1, :-1] += down * g[1:]
            y[0, :-1] += down * g[1:]
            y[1, :-1] += down * h[1:]
            z[0], z[1] = m * h, -m * g
            weights.append((matrix * self._scale[l, :l+1]).reshape(4, 2*(l + 1)))
        self._weights_source = (g_all, h_all, weights)
        return weights

    def evaluate(self, r, theta, phi):
        # Coordinate values, not their caller-selected storage dtype, determine
        # the floating-point recurrence and radial scratch buffers.
        r, theta, phi = (np.asarray(value, dtype=float) for value in (r, theta, phi))
        if not np.isfinite(theta).all():
            raise ValueError("PFSS colatitude must be finite")
        if not np.isfinite(phi).all():
            raise ValueError("PFSS azimuth must be finite")
        r, theta, phi = np.broadcast_arrays(r, theta, phi)
        shape = r.shape
        flat = [v.ravel() for v in (r, theta, phi)]
        result = np.empty((3, r.size))
        for start in range(0, r.size, FIELD_BATCH_POINTS):
            stop = min(start + FIELD_BATCH_POINTS, r.size)
            result[:, start:stop] = self._chunk(*(v[start:stop] for v in flat))
        return tuple(component.reshape(shape) for component in result)

    def _chunk(self, r, theta, phi):
        mu = np.cos(theta)
        # cos(theta) can round to +/-1 while theta still resolves a nonzero
        # transverse displacement. Preserve that information instead of
        # reconstructing sine from cosine. Only the actual angular endpoints
        # use the exact-pole limit (sin(pi) otherwise has a rounding residual).
        st = np.where((theta == 0.0) | (theta == np.pi), 0.0, np.sin(theta))
        count = len(r)
        if count == 1:
            # einsum sums a lone column in another order; keep every position's
            # result independent of the batch it is evaluated in.
            pair = self._chunk(np.repeat(r, 2), np.repeat(theta, 2), np.repeat(phi, 2))
            return tuple(component[:1] for component in pair)
        cosine = np.cos(self.orders[:, None] * phi)
        sine = np.sin(self.orders[:, None] * phi)
        q1, q = np.zeros((2, self.degree + 1, count))
        q1[0] = 1
        scratch = np.empty((self.degree + 1, count))
        basis = np.empty((2 * (self.degree + 1), count))
        br = np.zeros(count)
        rotation = np.zeros((3, count))
        inverse = 1 / r
        radial = inverse**3
        reflected = np.full_like(r, self.rss**-3)
        reflected_ratio = r / self.rss**2
        for (l, b, diagonal), matrix in zip(self._recurrence, self._weights()):
            # q holds degree l-2 and q1 degree l-1; q becomes degree l in place.
            np.multiply(q1[:l], mu, out=scratch[:l])
            np.multiply(q[:l-1], b, out=q[:l-1])
            np.subtract(scratch[:l], q[:l], out=q[:l])
            q[l] = diagonal * st * q1[l-1]
            np.multiply(q[:l+1], cosine[:l+1], out=basis[:l+1])
            np.multiply(q[:l+1], sine[:l+1], out=basis[l+1:2*l+2])
            # Not BLAS: its last bits depend on the batch size and the CPU kernel.
            sums = np.einsum("ij,jk->ik", matrix, basis[:2*l+2])
            br += ((l + 1) * radial + l * reflected) / self.denominators[l] * sums[0]
            rotation += (reflected - radial) / self.denominators[l] * sums[1:]
            radial *= inverse
            reflected *= reflected_ratio
            q1, q = q, q1
        x, y, z = rotation
        cp, sp = np.cos(phi), np.sin(phi)
        return br, cp * y - sp * x, st * z - mu * (cp * x + sp * y)
