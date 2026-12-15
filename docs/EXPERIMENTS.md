# Experiments

## Function Explorer (Mathematics Lab)

`src/labs/math/`. Graphs the quadratic f(x) = ax^2 + bx + c.

Formulas
- Vertex: x = -b / 2a, y = f(x).
- Vertex form: a(x - h)^2 + k, so b = -2ah and c = ah^2 + k.
- Discriminant: D = b^2 - 4ac. Two real roots if D > 0, one if D = 0, none if D < 0.
- Roots use the stable form q = -(b + sign(b) sqrt(D)) / 2, x1 = q / a, x2 = c / q.
  A discriminant within 1e-12 (relative) of zero counts as a double root.

Assumptions and limits
- Real values only. a is limited to [-5, 5] and |a| >= 0.1, because a = 0 is a line.
- b and c are limited to [-30, 30]; dragging the vertex stops where that would be exceeded.
- The graph shows x from -10 to 10 with equal scales on both axes.

Interaction
- Drag the vertex handle to move the parabola (a unchanged).
- Drag the second handle at (h + 1, k + a) up or down to change a.
- Drag empty space (or pinch on it with a hand) to pan; wheel, + and - keys, or the on-graph buttons zoom; the reset button restores the view.
- Grab zones are 44 px for a hand and 28 px for a mouse; sliders set a, b and c; a fist cancels a drag or pan.
- Zoom range is 1x to 10x relative to the default (x from -10..10) down to 0.2x.

Validation: tests use known cases (x^2 - 5x + 6 has roots 2 and 3; 2x^2 - 4x + 1 has its
vertex at (1, -1); x^2 - 1e8 x + 1 keeps its small root accurate) and random quadratics whose
roots must satisfy f(x) = 0 to 1e-9 relative accuracy.