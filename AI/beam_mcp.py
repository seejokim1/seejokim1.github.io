"""MFEM 외팔보 MCP 서버: 끝에 힘을 받는 외팔보의 끝 처짐을 유한요소법으로 계산한다.

설치: pip install mfem fastmcp
시험: python beam_mcp.py --test
"""
import sys

import mfem.ser as mfem
from fastmcp import FastMCP

mcp = FastMCP("mfem-beam")


def solve_beam(order, nx, ny, L=1.0, h=0.1, b=0.01, E=200e9, nu=0.3, P=1000.0):
    """왼쪽 끝을 고정하고 오른쪽 끝에 아래로 P[N]를 준다. 오른쪽 끝 중앙의 처짐[m]을 돌려준다."""
    mesh = mfem.Mesh.MakeCartesian2D(nx, ny, mfem.Element.QUADRILATERAL, True, L, h)
    fec = mfem.H1_FECollection(order, 2)
    space = mfem.FiniteElementSpace(mesh, fec, 2)

    # 경계 번호: 1 아래, 2 오른쪽, 3 위, 4 왼쪽
    fixed = mfem.intArray([0, 0, 0, 1])
    dofs = mfem.intArray()
    space.GetEssentialTrueDofs(fixed, dofs)

    # 평면 응력 상태의 라메 상수
    lam = mfem.ConstantCoefficient(E * nu / (1 - nu**2))
    mu = mfem.ConstantCoefficient(E / (2 * (1 + nu)))
    a = mfem.BilinearForm(space)
    a.AddDomainIntegrator(mfem.ElasticityIntegrator(lam, mu))
    a.Assemble()

    # 오른쪽 끝에 고르게 나눈 힘[N/m^2]
    traction = mfem.VectorArrayCoefficient(2)
    traction.Set(0, mfem.ConstantCoefficient(0.0))
    traction.Set(1, mfem.PWConstCoefficient(mfem.Vector([0.0, -P / (b * h), 0.0, 0.0])))
    f = mfem.LinearForm(space)
    f.AddBoundaryIntegrator(mfem.VectorBoundaryLFIntegrator(traction))
    f.Assemble()

    u = mfem.GridFunction(space)
    u.Assign(0.0)
    A, B, X = mfem.OperatorPtr(), mfem.Vector(), mfem.Vector()
    a.FormLinearSystem(dofs, u, f, A, X, B)
    AA = mfem.OperatorHandle2SparseMatrix(A)
    mfem.PCG(AA, mfem.GSSmoother(AA), B, X, 0, 20000, 1e-20, 0.0)
    a.RecoverFEMSolution(X, f, u)

    # 오른쪽 끝 중앙(ny는 짝수)에 있는 꼭짓점의 세로 변위
    vertical = mfem.Vector()
    u.GetNodalValues(vertical, 2)
    tip = min(range(mesh.GetNV()), key=lambda i: abs(mesh.GetVertexArray(i)[0] - L) + abs(mesh.GetVertexArray(i)[1] - h / 2))
    return -vertical[tip], space.GetTrueVSize()


def beam_theory(L=1.0, h=0.1, b=0.01, E=200e9, nu=0.3, P=1000.0):
    """보 이론의 끝 처짐[m]: 굽힘만, 굽힘 + 전단(티모셴코)."""
    I = b * h**3 / 12
    G = E / (2 * (1 + nu))
    bending = P * L**3 / (3 * E * I)
    return bending, bending + P * L / (5 / 6 * G * b * h)


@mcp.tool()
def beam_deflection(order: int = 2, nx: int = 20, ny: int = 2) -> dict:
    """강철 외팔보(길이 1 m, 높이 0.1 m, 폭 0.01 m, 끝 하중 1000 N)의 끝 처짐을 MFEM으로 계산한다.

    order: 요소 차수(1~4), nx: 길이 방향 요소 수(1~200), ny: 높이 방향 요소 수(짝수, 2~20)
    """
    if not (1 <= order <= 4 and 1 <= nx <= 200 and 2 <= ny <= 20 and ny % 2 == 0):
        raise ValueError("order는 1~4, nx는 1~200, ny는 2~20의 짝수여야 합니다.")
    tip, unknowns = solve_beam(order, nx, ny)
    theory = beam_theory()[1]
    return {
        "tip_deflection_mm": round(tip * 1000, 4),
        "timoshenko_mm": round(theory * 1000, 4),
        "difference_percent": round(100 * (tip - theory) / theory, 2),
        "unknowns": unknowns,
    }


if __name__ == "__main__":
    if "--test" in sys.argv:
        print("보 이론(굽힘, 굽힘+전단) [mm]:", [round(v * 1000, 4) for v in beam_theory()])
        for order, nx, ny in [(1, 10, 2), (1, 20, 2), (1, 40, 4), (1, 160, 16), (2, 10, 2), (2, 20, 2), (2, 40, 4), (3, 40, 4)]:
            tip, n = solve_beam(order, nx, ny)
            print(f"차수 {order}, 요소 {nx}x{ny}, 미지수 {n}: {tip * 1000:.4f} mm")
    else:
        mcp.run()
