"""스토크스 정리 확인: 경계의 선적분과 면의 면적분이 같은지 숫자로 비교한다.

실행: python stokes_check.py  (외부 라이브러리 없음, 파이썬 3.8 이상)
"""
from math import cos, pi, sin

N = 400  # 적분 구간을 나누는 수


def integrate(f, a, b, n=N):
    """중점 규칙으로 f를 a부터 b까지 적분한다."""
    h = (b - a) / n
    return h * sum(f(a + (i + 0.5) * h) for i in range(n))


def integrate2(f, a, b, c, d, n=N):
    """중점 규칙으로 f(u, v)를 a<=u<=b, c<=v<=d에서 적분한다."""
    return integrate(lambda u: integrate(lambda v: f(u, v), c, d, n), a, b, n)


def dot(a, b):
    return sum(p * q for p, q in zip(a, b))


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def partial(f, p, k, h=1e-5):
    """점 p에서 f를 k번째 좌표로 편미분한다."""
    hi, lo = list(p), list(p)
    hi[k] += h
    lo[k] -= h
    return (f(*hi) - f(*lo)) / (2 * h)


def curl(F, p):
    d = [[partial(lambda *q: F(*q)[i], p, k) for k in range(3)] for i in range(3)]  # d[i][k] = dF_i/dx_k
    return (d[2][1] - d[1][2], d[0][2] - d[2][0], d[1][0] - d[0][1])


def along_circle(F):
    """단위원을 시계 반대 방향으로 한 바퀴 도는 선적분."""
    return integrate(lambda t: dot(F(cos(t), sin(t), 0.0), (-sin(t), cos(t), 0.0)), 0, 2 * pi)


def through_disk(F):
    """평평한 원판을 지나는 curl의 면적분."""
    return integrate2(lambda r, t: curl(F, (r * cos(t), r * sin(t), 0.0))[2] * r, 0, 1, 0, 2 * pi, 120)


def through_paraboloid(F):
    """z = 1 - x^2 - y^2 위의 면적분. n dA = (2x, 2y, 1) dx dy"""
    def g(r, t):
        x, y = r * cos(t), r * sin(t)
        return dot(curl(F, (x, y, 1 - r * r)), (2 * x, 2 * y, 1)) * r
    return integrate2(g, 0, 1, 0, 2 * pi, 120)


def through_hemisphere(F):
    """반구 위의 면적분. n = (x, y, z), dA = sin(s) ds dt"""
    def g(s, t):
        p = (sin(s) * cos(t), sin(s) * sin(t), cos(s))
        return dot(curl(F, p), p) * sin(s)
    return integrate2(g, 0, pi / 2, 0, 2 * pi, 120)


def shoelace(points):
    pairs = zip(points, points[1:] + points[:1])
    return 0.5 * sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in pairs)


def show(name, **values):
    print(f"{name}: " + ", ".join(f"{k} {v:.4f}" for k, v in values.items()))


if __name__ == "__main__":
    # 그린 정리: F = (xy, x^2), 단위 정사각형
    P, Q = (lambda x, y: x * y), (lambda x, y: x * x)
    line = (integrate(lambda x: P(x, 0), 0, 1) + integrate(lambda y: Q(1, y), 0, 1)
            - integrate(lambda x: P(x, 1), 0, 1) - integrate(lambda y: Q(0, y), 0, 1))
    show("그린 정리 (답 1/2)", 선적분=line, 면적분=integrate2(lambda x, y: x, 0, 1, 0, 1))

    # 스토크스 정리: F = (z, x, y), 포물면
    F = lambda x, y, z: (z, x, y)
    show("포물면 (답 pi)", 선적분=along_circle(F), 포물면=through_paraboloid(F), 원판=through_disk(F))

    # 신발끈 공식과 타원
    show("사다리꼴 (답 6)", 넓이=shoelace([(0, 0), (4, 0), (3, 2), (1, 2)]))
    a, b = 3, 2
    ellipse = integrate(lambda t: 0.5 * (a * cos(t) * b * cos(t) + b * sin(t) * a * sin(t)), 0, 2 * pi)
    show("타원 a=3, b=2 (답 6 pi)", 넓이=ellipse, 공식=pi * a * b)

    # 어려운 선적분과 반구
    F = lambda x, y, z: (-y**3, x**3, 0.0)
    show("F = (-y^3, x^3) (답 3 pi/2)", 선적분=along_circle(F), 원판=through_disk(F))
    F = lambda x, y, z: (-y, x, 0.0)
    show("반구 (답 2 pi)", 선적분=along_circle(F), 반구=through_hemisphere(F), 원판=through_disk(F))

    # 조건이 깨지는 예: 원점에서 값이 없는 점 소용돌이
    F = lambda x, y, z: (-y / (x * x + y * y), x / (x * x + y * y), 0.0)
    show("점 소용돌이 (정리를 쓸 수 없음)", 선적분=along_circle(F), 원점_밖의_curl=curl(F, (0.5, 0.3, 0.0))[2])
