"""Interchangeable aftermarket components, authored on standard socket frames."""
import math

from model import bounds, box, loft, socket, strut, tube


def repeater(root, lod):
    edge = .020 if lod < 2 else 0
    loft('Vented capacitor housing', [
        (-.42, 0, -.10, .13, .16), (-.34, 0, -.14, .15, .20),
        (.13, 0, -.14, .16, .19), (.24, 0, -.11, .13, .13),
    ], 'MarinePaint', root, edge)
    for x in (-.086, .086):
        tube('Twin emitter sleeve', (x, .12, .016), (x, .295, .016),
             .064, .036, 'Aluminum', root, (18, 12, 8)[lod])
        tube('Emitter ceramic ring', (x, .272, .016), (x, .304, .016),
             .067, .038, 'Porcelain', root, (18, 12, 8)[lod])
    box('Socket shoe', (0, -.18, .16), (.29, .45, .066), 'Composite', root, edge)
    if lod < 2:
        for i in range(6 if lod == 0 else 3):
            box('Capacitor fin', (0, -.26 + i * .052, -.147), (.24, .026, .07),
                'Steel', root, edge * .3)
    return [bounds((.40, .72, .40), (0, -.06, 0))]


def arc(root, lod):
    edge = .025 if lod < 2 else 0
    loft('Bridged arc chamber', [
        (-.65, 0, -.13, .11, .15), (-.47, 0, -.18, .23, .24),
        (-.03, 0, -.13, .17, .23), (.19, 0, -.10, .13, .15),
    ], 'OxideRed', root, edge)
    tube('Recessed arc aperture', (0, .07, .015), (0, .296, .015),
         .136, .087, 'Steel', root, (24, 16, 8)[lod])
    tube('Ceramic baffle', (0, .214, .015), (0, .283, .015),
         .092, .066, 'Porcelain', root, (20, 12, 8)[lod])
    for s in (-1, 1):
        strut('Capacitor stay', (s * .19, -.46, -.02), (s * .128, .18, -.07),
              .062, 'Aluminum', root)
        if lod < 2:
            for i in range(5 if lod == 0 else 3):
                box('Heat sink notch', (s * .215, -.41 + i * .069, .05),
                    (.057, .028, .18), 'Composite', root, .008)
    return [bounds((.49, .96, .41), (0, -.18, .03))]


def sprint(root, lod):
    sides = (24, 16, 8)[lod]
    tube('Vented outer sleeve', (0, -.18, 0), (0, .21, 0), .33, .244,
         'Steel', root, sides, 1.14)
    tube('Ceramic throat', (0, -.07, 0), (0, .175, 0), .246, .208,
         'Porcelain', root, sides, 1.10)
    tube('Sleeve trim', (0, .182, 0), (0, .215, 0), .379, .32,
         'MarinePaint', root, sides)
    if lod < 2:
        count = 12 if lod == 0 else 6
        for i in range(count):
            angle = i * math.tau / count
            x, z = math.cos(angle), math.sin(angle)
            strut('External strake', (x * .321, -.12, z * .321),
                  (x * .381, .18, z * .381), .038, 'Aluminum', root)
    return [bounds((.80, .40, .80))]


def module_rig(asset_id, root, mechanism):
    socket(root, 'equipment', 'mount', (0, 0, 0))
    if asset_id == 'meridian-sprint-sleeve':
        socket(root, 'engine', 'outlet', (0, .215, 0), size=.27)
    else:
        socket(root, 'projectile', 'muzzle', (0, .304, .015))
