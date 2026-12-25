"""Station, architecture, landscape and equipment modules for the reference catalogue."""
import math
import random

from model import animated_pivot, bounds, box, empty, loft, mesh, socket, strut, tube


def station(root, lod):
    fine = lod < 2
    for s in (-1, 1):
        box('Pressure wall', (s*5.7, 0, 3.05), (1.3, 10.4, 6.1), 'Composite', root, .18)
        box('Shoulder shield', (s*6.3, -.9, 3.1), (.65, 8, 3.7), 'Porcelain', root, .16)
        for y in (-4.2, 0, 4.2):
            box('Bulkhead', (s*5.55, y, 3), (2.12, .55, 6.3), 'Steel', root, .09)
            if fine:
                strut('External truss', (s*6.9, y-1.6, .69), (s*6.9, y+1.6, 5.3),
                      .23, 'Aluminum', root)
        if fine:
            for i in range(10 if lod == 0 else 4):
                box('Heat exchanger gill', (s*6.82, -3.2+i*.67, 3.5),
                    (.36, .22, 2.26), 'Steel', root, .041)
        box('Approach light', (s*4.86, 5.26, 2.88), (.27, .3, 4.3), 'Indicator', root, .015)
    box('Hangar floor', (0, 0, -.26), (12.2, 11, .52), 'Steel', root, .10)
    box('Pressure ceiling', (0, 0, 6.22), (12.5, 11, .62), 'Composite', root, .09)
    box('Status header', (0, 5.38, 6.1), (10.4, .44, .44), 'SafetyAmber', root, .08)
    box('Centerline guide', (0, 1.2, .02), (.16, 8.2, .05), 'Ion', root, .012)
    tube('Aft pressure collar', (0, -5.2, 3.12), (0, -6.33, 3.12),
         2.9, 2.47, 'Aluminum', root, (32, 20, 12)[lod])
    return [bounds((1.3, 10.4, 6.1), (s*5.7, 0, 3.05)) for s in (-1, 1)] + [
        bounds((12.2, 11, .52), (0, 0, -.26)), bounds((12.5, 11, .62), (0, 0, 6.22)),
    ]


def habitat(root, lod):
    box('Utility podium', (0, 0, 1.2), (10.5, 8, 2.4), 'Concrete', root, .25)
    for i, (w, length, z, y) in enumerate(((8.7, 6.4, 3.4, .15), (7.5, 5.1, 6.0, -.34),
                                           (6.4, 4.4, 8.6, -.92))):
        box('Perimeter glazing', (0, y, z), (w, length, 2.24), 'Canopy', root, .21)
        box('Pressure deck rim', (0, y, z+1.22), (w+.75, length+.54, .38), 'Porcelain', root, .13)
        box('Inset balcony', (0, y+length*.49, z-.78), (w-.46, 1.08, .27), 'Steel', root, .05)
        if lod < 2:
            for s in (-1, 1):
                for x in range(-2, 3) if lod == 0 else (-2, 0, 2):
                    box('Glazing mullion', (x*w*.19, y+s*length*.50, z),
                        (.13, .14, 2.16), 'Aluminum', root, .018)
        box('Floor marker', (w*.39, y+length*.505, z-.35), (.36, .09, .28), 'Ion', root, .013)
        if lod == 0:
            box('Air handler', (-1.9+i*.65, y-length*.40, z+1.52),
                (1.06, .48, .24), 'Composite', root, .04)
    return [bounds((10.5, 8, 2.4), (0, 0, 1.2)), bounds((8.7, 6.4, 7.6), (0, 0, 6.1))]


def workshop(root, lod):
    box('Service slab', (0, 0, .35), (14, 10, .7), 'Concrete', root, .16)
    loft('Sawtooth utility envelope', [(-4.9, 0, .7, 3.1, 6.25),
         (-4.1, 0, .7, 5.8, 6.25), (2.1, 0, .7, 5.8, 6.25),
         (4.6, 0, .7, 3.7, 6.25)], 'MarinePaint', root, .19)
    for s in (-1, 1):
        box('Roller shutter', (s*3.1, 4.64, 1.68), (4.6, .38, 2.36), 'Composite', root, .12)
        for i in range((8, 4, 2)[lod]):
            box('Shutter hinge rib', (s*3.1, 4.87, .66+i*2.15/(8, 4, 2)[lod]),
                (4.38, .11, .09), 'Aluminum', root, .014)
        tube('Recovery stack', (s*4.2, -2.05, 4.96), (s*4.2, -2.05, 8.02),
             .61, .45, 'Steel', root, (20, 12, 8)[lod], .87)
        box('Stack sight stripe', (s*4.2, -1.43, 7.22), (.50, .09, .72), 'SafetyAmber', root, .03)
    return [bounds((13, 9.5, 5.8), (0, 0, 2.9))]


def beacon(root, lod):
    box('Port foot', (0, 0, .29), (4, 4, .58), 'Concrete', root, .19)
    for s in (-1, 1):
        strut('Lattice post', (s*1.45, -1.13, .45), (s*.69, -.51, 6.25), .31, 'Steel', root)
        strut('Lattice post', (s*1.45, 1.13, .45), (s*.69, .51, 6.25), .31, 'Steel', root)
        strut('Diagonal stiffener', (s*1.31, -.94, 1.37), (s*.79, .76, 4.94),
              .16, 'SafetyAmber', root)
    box('Sealed emitter housing', (0, 0, 6.26), (2.4, 1.76, .64), 'SafetyAmber', root, .13)
    for i in range((4, 3, 2)[lod]):
        x = (i-((4, 3, 2)[lod]-1)*.5)*.51
        tube('Spot lamp bezel', (x, .86, 6.28), (x, 1.10, 6.28),
             .24, .17, 'Steel', root, (16, 12, 6)[lod])
        box('Runway lamp lens', (x, 1.02, 6.28), (.25, .055, .25), 'Ion', root, .04)
    return [bounds((4, 4, .58), (0, 0, .29)), bounds((2.8, 2.3, 6), (0, 0, 3))]


def crown(root, centre, radius, height, sides, seed, material):
    x, y, z = centre
    rng = random.Random(seed)
    vertices = []
    for scale, level in ((.63, 0), (1, .17), (.72, .46), (.1, 1)):
        for i in range(sides):
            angle = i*math.tau/sides
            r = radius*scale*rng.uniform(.78, 1.14)
            vertices.append((x+r*math.cos(angle)+level*.22, y+r*math.sin(angle),
                             z+height*level+rng.uniform(-.11, .11)))
    faces = [tuple(reversed(range(sides)))]
    for j in range(3):
        for i in range(sides):
            k = (i+1) % sides
            faces.append((j*sides+i, j*sides+k, (j+1)*sides+k, (j+1)*sides+i))
    faces.append(tuple(range(sides*3, sides*4)))
    return mesh('Crown silhouette', vertices, faces, material, root)


def pine(root, lod):
    for n, (x, y, height, width) in enumerate(((0, 0, 6.9, 1.35), (-1.74, -.72, 4.2, 1.04),
                                               (1.45, .57, 2.5, .76))):
        strut('Tapered pine leader', (x, y, .06), (x+.24, y, height*.94),
              width*.20, 'Soil', root)
        for i in range((6, 4, 3)[lod]):
            tiers = (6, 4, 3)[lod]
            fraction = i/tiers
            at = (x + .28*fraction, y-.16*fraction, height*(.19+fraction*.63))
            crown(root, at, width*(1-.66*fraction), height*(.23+.01*i),
                  (11, 8, 5)[lod], 97+n*12+i, 'Pine' if i%2 else 'Foliage')
    if lod < 2:
        for i in range(4):
            crown(root, (1.6-i*.78, -.94, .03), .37, .54, 7, 382+i, 'Foliage')
    return []


def basalt(root, lod):
    rng = random.Random(331)
    for i in range(11):
        x, y = 2.8*math.cos(i*2.4), 1.68*math.sin(i*2.4)
        height = rng.uniform(.47, 1.1) * (3.4 if i < 6 else 1.9)
        crown(root, (x, y, -.12), .82 if i < 6 else .61,
              height, (7, 6, 5)[lod], 201+i, 'Rock')
    if lod < 2:
        for i in range(8):
            crown(root, (rng.uniform(-3.3, 3.3), rng.uniform(-2.2, 2.2), -.1),
                  .32, .42, 6, i, 'Soil')
    return [bounds((5.2, 2.7, 1.7), (0, 0, .8))]


def drive(root, lod):
    sides = (32, 16, 8)[lod]
    tube('Machined engine housing', (0, -1.4, 0), (0, 1.25, 0),
         .85, .62, 'Steel', root, sides, .88)
    tube('Mating flange', (0, 1.04, 0), (0, 1.25, 0), 1.01, .59, 'SafetyAmber', root, sides)
    tube('Exhaust diffuser', (0, -1.92, 0), (0, -1.2, 0), .96, .65, 'Aluminum', root, sides, .68)
    tube('Luminous throat', (0, -1.31, 0), (0, -.31, 0), .58, .36, 'Ion', root, sides)
    for s in (-1, 1):
        tube('Pneumatic return', (s*.81, -.93, .26), (s*.81, 1.32, .26),
             .16, .08, 'Porcelain', root, (14, 9, 6)[lod])
        box('Control assembly', (s*.74, .17, .50), (.39, 1.21, .40), 'Composite', root, .048)
    if lod < 2:
        for i in range(10):
            a = i*math.tau/10
            strut('Outer radiator tube', (.96*math.cos(a), -.79, .96*math.sin(a)),
                  (.83*math.cos(a), 1.03, .83*math.sin(a)), .07, 'Aluminum', root)
    # Independent equipment pieces carried by the same maintenance frame.
    box('Weapon cradle', (-1.54, 0, -.26), (.61, 2.35, .50), 'Composite', root, .085)
    tube('Weapon barrel', (-1.54, .31, -.23), (-1.54, 1.90, -.23), .22, .13, 'Steel', root, sides)
    tube('Sensor lens bezel', (1.52, .72, .13), (1.52, 1.31, .13), .38, .30, 'Aluminum', root, sides)
    box('Optical cell', (1.52, 1.18, .13), (.41, .15, .41), 'Canopy', root, .078)
    return [bounds((2.21, 3.8, 1.99), (0, 0, 0))]


def module_rig(asset_id, root, mechanical):
    if asset_id == 'foundry-transfer':
        socket(root, 'dock', 'approach', (0, 5.66, 2.75))
        socket(root, 'hangar', 'gate', (0, 5.42, 3.04))
        for s in (-1, 1):
            door = animated_pivot(f'HangarDoor_{"L" if s < 0 else "R"}', (s*4.9, 5.12, 2.95),
                                  mechanical, 2, s*95, 'HangarDoor')
            box('Pressure leaf', (-s*2.45, 0, 0), (4.85, .32, 5.79), 'MarinePaint', door, .12)
            box('Door safety band', (-s*2.45, .20, -.45), (4.72, .08, .32), 'SafetyAmber', door, .02)
    elif asset_id == 'foundry-drive':
        socket(root, 'engine', 'main', (0, -1.92, 0), (0, 0, math.pi), .63)
        socket(root, 'weapon', 'mount', (-1.54, 0, -.23))
        socket(root, 'projectile', 'barrel', (-1.54, 1.90, -.23))
        socket(root, 'sensor', 'optical-cell', (1.52, 1.31, .13))
        socket(root, 'turret', 'mount', (0, 0, .85))
    elif asset_id == 'meridian-beacon':
        socket(root, 'light', 'approach', (0, 1.1, 6.28))
