"""Canine paws and shared paw mesh construction. Blender +Y forward, metres. MIT."""

from math import cos, pi, sin

from mathutils import Vector


def canine_paw(body, paw, scale, girth, x, y, paint, pale, fore):
    span = girth * (1 if fore else 0.94)
    length = 1 if fore else 0.94

    def point(dx, reach, height):
        return Vector((x + dx * span * 0.001, y + reach * length * 0.001, height * 0.001)) * scale

    def pad(joint, dx, dy, width, depth, heel=False):
        # Flatten the footprint on z=0. The central pad has a notched
        # trailing edge and two lateral lobes tucked behind the digital pads.
        sides = 12 if heel else 8
        rows = []
        for h, r, color in [(0, 0.69, '805458'), (2.6, 1, '553843'), (8, 0.84, '3c2832')]:
            ring = []
            for j in range(sides):
                a = 2 * pi * j / sides
                u, v = cos(a), sin(a)
                if heel:
                    u *= 1 - 0.26 * v
                    v += 0.32 * max(0, -v)**9
                ring.append((point(dx + width * u * r, dy + depth * v * r, h), color))
            rows.append(ring)
        body.surface(joint, rows)

    pad(paw, 0, 14, 28, 23, True)
    digits = [paw + 'Toe' + str(i) for i in range(4)]
    for i, toe in enumerate(digits):
        shift = i - 1.5
        dx = shift * 25
        reach = 95 - 22 * (shift / 2)**2
        body.bone(toe, point(shift * 19, 32, 24), paw)
        pad(toe, dx * 0.94, reach - 26, 10.1, 13)
        # Recess the nail root into the fur. Bend the tip down without
        # letting it take the standing load or pass through the deck.
        body.sweep([
            (point(dx - shift, reach - 6, 16), .005 * scale, .004 * scale, '392631', toe),
            (point(dx, reach, 13), .004 * scale, .0036 * scale, '624343', toe),
            (point(dx + shift, reach + 2, 8), .001 * scale, .001 * scale, '946755', toe),
        ], 6)

    # One continuous coat swept across all four toes. Each sagittal ring
    # traces the underside, tip and knuckle back to the wrist. The valleys
    # deepen toward the tip and flatten out at the metacarpus.
    # Forward reach, height, half-width, crease influence and toe weight.
    profile = [
        (-29, 46, 40, 0, 0), (-21, 14, 36, 0, 0), (9, 4, 40, 0, 0), (43, 2, 46, 0, 0.25),
        (72, 2, 51, 0.45, 1), (89, 5, 52, 0.94, 1), (95, 14, 52, 1, 1),
        (93, 28, 53, 1, 1), (82, 42, 52, 0.75, 1), (62, 50, 51, 0.24, 0.78),
        (39, 57, 41, 0, 0),
    ]
    rows = []
    for column in range(25):
        u = column / 12 - 1
        groove = (0.5 + 0.5 * cos(4 * pi * u))**2
        edge = abs(u)**13
        row = []
        for reach, h, width, relief, weight in profile:
            forward = reach - relief * (22 * u**2 + 9 * groove * (1 - edge))
            forward += (45 - forward) * 0.62 * edge
            crown = h + (21 - h) * (0.12 * u**2 + 0.69 * edge + 0.21 * groove * relief * (1 - edge))
            if not weight:
                # A round heel and two half-ellipses leave an open collar.
                arc = (1 - 0.95 * u**2)**0.5
                forward = 5 + (reach - 5) * arc + (12 * u**4 if h < 8 else 0)
                crown = h - (5 if h > 40 else -7) * u**2
            p = point(width * u, forward, crown)
            row.append((p, paint(p) if paint else pale))
        rows.append(row)
    return paw_coat(body, paw, rows, digits, [station[-1] for station in profile])


def paw_coat(body, paw, rows, digits, weights):
    """Join four toe lobes in one skin, leaving the wrist ring for stitching."""
    start = len(body.vertices)
    first_face = len(body.faces)
    body.surface(paw, rows, caps=False)
    stride = len(weights)
    # Leave the top span open. Close each side with a fan from the instep.
    count = (len(rows) - 1) * stride
    del body.faces[first_face + stride - 1::stride]
    for base, reverse in [(start, True), (start + count, False)]:
        for i in range(stride - 2):
            tri = (base + stride - 1, base + i, base + i + 1)
            body.faces.append(tri[::-1] if reverse else tri)
    # Share vertices along the webbing. Blend both neighboring joints in
    # each valley so the pads can gather in flight without splitting the fur.
    del body.groups[paw, 1][-stride * len(rows):]
    steps = (len(rows) - 1) // len(digits)
    for column, row in enumerate(rows):
        digit = min(len(digits) - 1, column // steps)
        for k, weight in enumerate(weights):
            idx = start + column * len(row) + k
            if weight < 1:
                body.groups.setdefault((paw, 1 - weight), []).append(idx)
            if weight:
                if 0 < column < len(rows) - 1 and column % steps == 0:
                    body.groups.setdefault((digits[digit - 1], weight / 2), []).append(idx)
                    weight /= 2
                body.groups.setdefault((digits[digit], weight), []).append(idx)

    return [start + j * stride + k for j in range(len(rows)) for k in (0, stride - 1)]


def open_wrists(mesh, scale):
    """Cut the remeshed legs before the coat colors and weights are sampled."""
    import bmesh

    clay = bmesh.new()
    clay.from_mesh(mesh)
    # Limit the cut to the legs, leaving the drooping tail alone.
    region = [v for v in clay.verts if abs(v.co.y) < 0.395 * scale and v.co.z < 0.17 * scale]
    legs = set(region)
    edges = [e for e in clay.edges if not legs.isdisjoint(e.verts)]
    faces = [f for f in clay.faces if not legs.isdisjoint(f.verts)]
    bmesh.ops.bisect_plane(
        clay, geom=region + edges + faces, dist=0.00001,
        plane_co=(0, 0, 0.084 * scale), plane_no=(0, 0, 1), clear_inner=True,
    )
    clay.verts.index_update()
    rims = [v.index for v in clay.verts if v.is_boundary]
    clay.to_mesh(mesh)
    clay.free()
    mesh.update()
    return rims


def stitch_wrists(body, openings, cuffs, scale):
    """Join the instep to the leg, averaging curvature across the new seam."""
    import bmesh

    for paw, cuff in cuffs.items():
        pivot, ankle = body.joints[paw]
        # Select the cut in this quadrant, including the poodle's displaced fleece.
        rim = [
            i for i in openings
            if body.vertices[i].x * pivot.x > 0 and body.vertices[i].y * pivot.y > 0
        ]
        border = set(rim + cuff)
        patch = [face for face in body.faces if not border.isdisjoint(face)]
        mesh = bmesh.new()
        ids = sorted({i for face in patch for i in face})
        verts = {i: mesh.verts.new(body.vertices[i]) for i in ids}
        for face in patch:
            mesh.faces.new([verts[i] for i in face])
        rims = {verts[i] for i in border}
        edges = [e for e in mesh.edges if e.is_boundary and all(v in rims for v in e.verts)]
        assert rim and len(edges) == len(border), f"Invalid wrist boundary on {paw}"
        bridge = bmesh.ops.bridge_loops(mesh, edges=edges)
        # Relax the edges of the heel as well as both rims. Leave the pads
        # and the toe tips in their authored positions.
        heel = [
            v for v in mesh.verts if v not in rims
            and 0.008 * scale < v.co.z < 0.045 * scale and v.co.y - pivot.y < 0.045 * scale
        ]
        for _ in range(2):
            bmesh.ops.smooth_vert(
                mesh, verts=heel, factor=0.32, use_axis_x=True, use_axis_y=True, use_axis_z=True
            )
        for _ in range(5):
            bmesh.ops.smooth_vert(
                mesh, verts=list(rims), factor=0.38, use_axis_x=True, use_axis_y=True, use_axis_z=True
            )
        mesh.verts.index_update()
        mesh.normal_update()
        assert all(v.is_manifold for v in rims)
        for face in bridge['faces']:
            body.faces.append(tuple(ids[v.index] for v in face.verts))
        # Ease from the planted foot into the carpus or hock above it.
        for key, indices in body.groups.items():
            body.groups[key] = [i for i in indices if i not in border]
        for v in [*rims, *heel]:
            i = ids[v.index]
            if v in rims:
                t = min(1, max(0, (v.co.z / scale - 0.040) / 0.054))
                weight = t * t * (3 - 2 * t)
                body.groups.setdefault((ankle, weight), []).append(i)
                body.groups.setdefault((paw, 1 - weight), []).append(i)
            body.vertices[i] = v.co.copy()
            n = sum((e.other_vert(v).normal for e in v.link_edges), Vector())
            body.normals[i] = (v.normal + n / len(v.link_edges)).normalized()
        mesh.free()
