"""The production PFSS evaluator against the derivative recurrence it replaced.

The Sun view requests degree 40, where field evaluation is most of the solar
request's CPU time and that request has a hard deadline. Both sides are timed
in the same process, so the ratio does not depend on the speed of the machine.
"""
import math
import time

import numpy as np

from sim.pfss_evaluation import FIELD_BATCH_POINTS, StreamingPFSS

SUN_VIEW_DEGREE = 40
# Measured near 0.36. The gap to this limit absorbs scheduling noise.
MAX_COST_RATIO = 0.7


def _derivative_recurrence(g, h, degree, rss, r, theta, phi):
    """Direct sum using P and dP/dtheta for every mode, away from the poles."""
    mu, st = np.cos(theta), np.sin(theta)
    orders = np.arange(degree + 1)[:, None]
    cosine, sine = np.cos(orders * phi), np.sin(orders * phi)
    p2, p1, p, d2, d1, dp = np.zeros((6, degree + 1, len(r)))
    p1[0] = 1
    br, bt, bp = np.zeros((3, len(r)))
    for l in range(1, degree + 1):
        m = orders[:l-1]
        a = (2*l - 1) / np.sqrt(l*l - m*m)
        b = np.sqrt(((l - 1)**2 - m*m) / (l*l - m*m))
        diagonal = 1 if l == 1 else math.sqrt((2*l - 1) / (2*l))
        subdiagonal = math.sqrt(2*l - 1)
        p[:l-1] = a * mu * p1[:l-1] - b * p2[:l-1]
        dp[:l-1] = a * (-st * p1[:l-1] + mu * d1[:l-1]) - b * d2[:l-1]
        p[l] = diagonal * st * p1[l-1]
        dp[l] = diagonal * (mu * p1[l-1] + st * d1[l-1])
        p[l-1] = subdiagonal * mu * p1[l-1]
        dp[l-1] = subdiagonal * (-st * p1[l-1] + mu * d1[l-1])
        c, s, gl, hl = cosine[:l+1], sine[:l+1], g[l, :l+1, None], h[l, :l+1, None]
        gh, dgh = gl * c + hl * s, hl * c - gl * s
        decaying = r**(-l - 2)
        reflected = rss**(-2*l - 1) * r**(l - 1)
        denominator = l + 1 + l * rss**(-2*l - 1)
        tangent = -(decaying - reflected) / denominator
        br += ((l + 1) * decaying + l * reflected) / denominator * np.sum(p[:l+1] * gh, axis=0)
        bt += tangent * np.sum(dp[:l+1] * gh, axis=0)
        bp += tangent * np.sum(orders[:l+1] * p[:l+1] * dgh, axis=0) / st
        p2, p1, p, d2, d1, dp = p1, p, p2, d1, dp, d2
    return br, bt, bp


def _best_cpu_seconds(function, *arguments):
    best = math.inf
    for _ in range(7):
        start = time.thread_time()
        function(*arguments)
        best = min(best, time.thread_time() - start)
    return best


def test_sun_view_degree_matches_and_undercuts_the_derivative_recurrence():
    rng = np.random.default_rng(20261227)
    g, h = rng.normal(size=(2, SUN_VIEW_DEGREE + 1, SUN_VIEW_DEGREE + 1))
    points = (
        rng.uniform(1, 2.5, FIELD_BATCH_POINTS),
        rng.uniform(0.01, np.pi - 0.01, FIELD_BATCH_POINTS),
        rng.uniform(-np.pi, np.pi, FIELD_BATCH_POINTS),
    )
    field = StreamingPFSS(g, h, SUN_VIEW_DEGREE, 2.5)
    reference = (g, h, SUN_VIEW_DEGREE, 2.5, *points)

    expected = np.array(_derivative_recurrence(*reference))
    difference = np.linalg.norm(np.array(field.evaluate(*points)) - expected, axis=0)
    assert np.max(difference / np.linalg.norm(expected, axis=0)) < 1e-12

    ratio = _best_cpu_seconds(field.evaluate, *points) / _best_cpu_seconds(_derivative_recurrence, *reference)
    assert ratio < MAX_COST_RATIO
