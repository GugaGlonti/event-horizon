"""Original models within the existing five metre authoritative ship envelope."""

import math

from model import animated_pivot, bounds, box, empty, loft, slab, socket, strut, tube


REGISTRATION = {
    'meridian-peregrine': (0, -1.62, .510),
    'foundry-mule': (0, -1.36, 1.121),
}


def registration_plate(root, at):
    box('Registration plate', at, (.64, .19, .035), 'Composite', root, .008)


def registration_socket(root, at):
    x, y, z = at
    socket(root, 'marking', 'registration', (x, y, z+.022))



def drives(root, x, y, z, radius, lod, finish):
    sides = (24, 16, 8)[lod]
    tube('Machined exhauster', (x, y + .81, z), (x, y, z),
         radius, radius * .75, 'Steel', root, sides, 1.18)
    tube('Exhaust baffle', (x, y + .47, z), (x, y + .15, z),
         radius * .73, radius * .56, 'Ion', root, sides)
    tube('Nozzle collar', (x, y + .05, z), (x, y - .018, z),
         radius * 1.2, radius * .86, finish, root, sides)
    if lod == 0:
        for i in range(10):
            angle = i * math.tau / 10
            a = x + radius * .96 * math.cos(angle)
            b = z + radius * .96 * math.sin(angle)
            strut('Heat feed', (a, y + .10, b), (a, y + .66, b), .045, 'Aluminum', root)


def gear(root, placements):
    # Deployed foot undersides share a 1.4 m design plane in the hull's local frame.
    angle = math.radians(82)
    for name, at, sign in placements:
        length = (1.4 + at[2] - .23 * math.cos(angle)) / math.sin(angle) - .145
        hinge = animated_pivot(f'Gear_{name}', at, root, 0, sign * 82, 'LandingGear')
        strut('Titanium shock tube', (0, 0, 0), (0, -.81 * length * sign, -.13),
              .13, 'Steel', hinge)
        strut('Polished piston', (0, -.42 * length * sign, -.086),
              (0, -.94 * length * sign, -.15), .09, 'Aluminum', hinge)
        box('Stowed shoe', (0, -length * sign, -.18), (.32, .29, .10), 'Rubber', hinge, .025)


def cockpit(root, lod, cockpit_type):
    fighter = cockpit_type == 'fighter'
    if lod != 0:
        return
    interior = empty('Interior', parent=root)
    width = .91 if fighter else 1.12
    bay_y = 1.53 if fighter else 2.25
    box('Crash seat shell', (0, bay_y-.56, .47), (.54, .23, .78), 'Composite', interior, .07)
    box('Harness seat', (0, bay_y-.31, .19), (.40, .40, .17), 'Rubber', interior, .04)
    box('Instrument shroud', (0, bay_y+.59, .54), (width, .29, .27), 'Composite', interior, .045)
    for side in (-1, 1):
        rail = width * .50 * side
        box('Recessed side console', (rail, bay_y+.06, .43),
            (.21, .78, .24), 'Composite', interior, .04)
        box('Strip display', (rail, bay_y+.22, .563), (.084, .41, .012), 'Ion', interior, .004)
        strut('Canopy frame', (rail, bay_y-.6, .45), (rail*.63, bay_y+.15, 1.03),
              .062, 'Steel', interior)
    if not fighter:
        box('Cargo monitor', (.28, bay_y+.52, .71), (.32, .08, .24), 'Indicator', interior, .01)


def peregrine(root, lod):
    registration_plate(root, REGISTRATION['meridian-peregrine'])
    fine = lod < 2
    loft('Vented center fuselage', [
        (-3.50, 0, -.34, .30, .67), (-2.70, 0, -.55, .50, .90),
        (-.65, 0, -.50, .49, .77), (.48, 0, -.38, .57, .68),
        (2.31, 0, -.25, .48, .54), (3.53, 0, -.10, .25, .28),
        (3.94, 0, -.04, .09, .063),
    ], 'Porcelain', root, .038 if fine else 0)
    loft('Faceted sensor chine', [
        (-2.48, 0, -.52, -.29, .61), (.38, 0, -.59, -.30, .56),
        (2.4, 0, -.33, -.22, .43), (3.85, 0, -.095, -.04, .085),
    ], 'Composite', root, .025 if fine else 0)
    loft('Wraparound cockpit', [
        (.45, 0, .43, .64, .48), (.93, 0, .50, 1.11, .59),
        (1.69, 0, .48, 1.00, .53), (2.53, 0, .36, .62, .35),
    ], 'Canopy', root, .021 if fine else 0)
    for s in (-1, 1):
        def wing(points):
            vertices = [(s*x, y, z) for x, y, z in points]
            return vertices if s == 1 else vertices[::-1]
        slab('Swept lift shell', wing([
            (.56, 1.88, -.12), (1.36, .82, -.15), (3.72, -1.42, -.28),
            (3.38, -2.68, -.28), (1.35, -2.98, -.13), (.59, -1.97, -.06),
        ]), .24, 'Porcelain', root, .035 if fine else 0)
        slab('Replaceable trailing panel', wing([
            (1.23, -.71, .045), (2.72, -1.64, -.059), (3.40, -1.52, -.104),
            (3.21, -2.44, -.094), (1.40, -2.73, .028),
        ]), .039, 'MarinePaint', root)
        loft('Drive boom', [
            (-3.39, s*1.93, -.46, .42, .49), (-2.58, s*1.93, -.56, .54, .57),
            (-.81, s*1.76, -.43, .36, .45), (.24, s*1.58, -.32, .15, .32),
            (.65, s*1.36, -.23, .036, .17),
        ], 'Composite', root, .055 if fine else 0)
        drives(root, s*1.93, -3.60, -.015, .40, lod, 'Steel')
        slab('Canted stabilizer', wing([
            (1.69, -.94, .36), (2.04, -1.92, 1.37),
            (2.40, -2.75, 1.22), (2.04, -3.24, .4),
        ]), .10, 'MarinePaint', root)
        box('Hardpoint rail', (s*2.83, -1.29, -.36), (.22, 1.29, .21),
            'Steel', root, .025 if fine else 0)
        if fine:
            slab('Wing identification stripe', wing([
                (3.06, -1.31, -.082), (3.25, -1.46, -.092),
                (2.91, -2.61, -.072), (2.77, -2.64, -.069),
            ]), .038, 'SafetyAmber', root, .008)
            slab('Removable leading fairing', wing([
                (.83, 1.10, .032), (1.24, .73, .002), (2.70, -.65, -.025),
                (2.50, -.74, -.025), (1.02, .44, .016),
            ]), .064, 'Aluminum', root, .012)
            if lod == 0:
                for i in range(3):
                    slab('Wingtip caution bars', wing([
                        (3.19+i*.076, -1.83-i*.05, -.126),
                        (3.24+i*.076, -1.86-i*.05, -.132),
                        (3.18+i*.076, -2.08-i*.05, -.134),
                        (3.13+i*.076, -2.05-i*.05, -.128),
                    ]), .031, 'Porcelain', root, .004)
                for i in range(4):
                    strut('Cooling port slot', (s*(.47-i*.054), 2.3+i*.14, .449-i*.038),
                          (s*(.32-i*.052), 2.32+i*.14, .468-i*.039),
                          .025, 'Composite', root)
            tube('Cannon barrel', (s*2.83, -.96, -.38), (s*2.83, -.41, -.38),
                 .098, .066, 'Steel', root, 12)
            box('Navigation lamp', (s*3.59, -1.46, -.2), (.14, .14, .115),
                'Indicator' if s < 0 else 'Ion', root, .024)
            for i in range(5 if lod == 0 else 3):
                box('Radiator blade', (s*1.87, -2.55 + i*.21, .51-i*.023),
                    (.70, .062, .08), 'Steel', root, .014)
    cockpit(root, lod, 'fighter')
    return [bounds((1.7, 7.5, 1.3)), bounds((6.4, 2.3, .7), (0, -1.46, -.12))]


def mule(root, lod):
    registration_plate(root, REGISTRATION['foundry-mule'])
    fine = lod < 2
    loft('Central pressure vessel', [
        (-3.62, 0, -.59, .62, .89), (-2.93, 0, -.89, .78, .91),
        (.75, 0, -.86, .68, 1.01), (1.27, 0, -.43, .68, .69),
        (2.76, 0, -.38, .89, .73), (3.40, 0, -.31, .75, .53),
    ], 'Composite', root, .077 if fine else 0)
    loft('Bridge glazing', [
        (1.34, 0, .43, .97, .68), (2.29, 0, .51, 1.21, .77),
        (3.04, 0, .38, .99, .61), (3.47, 0, .30, .64, .44),
    ], 'Canopy', root, .037 if fine else 0)
    box('Skid service deck', (0, -1.14, -.62), (2.75, 3.82, .37), 'Steel', root, .105)
    box('Cargo overpack', (0, -1.29, .75), (1.63, 2.78, .74), 'SafetyAmber', root, .10)
    for s in (-1, 1):
        for y in (-2.48, -.35):
            strut('Triangulated support', (s*.59, y+.28, -.41), (s*2.22, y, .27),
                  .24, 'Steel', root)
            strut('Upper pod bearer', (s*.80, y, .46), (s*2.2, y-.21, .41),
                  .22, 'Aluminum', root)
        loft('Parallel work pod', [
            (-3.41, s*2.20, -.75, .57, .57), (-2.81, s*2.23, -.83, .77, .70),
            (1.50, s*2.23, -.80, .75, .67), (2.32, s*2.23, -.60, .46, .47),
        ], 'SafetyAmber', root, .105 if fine else 0)
        drives(root, s*2.23, -3.56, -.03, .52, lod, 'Aluminum')
        box('Bumper rail', (s*2.88, -.02, -.35), (.21, 3.42, .30), 'Rubber', root, .05)
        if fine:
            for i in range(8 if lod == 0 else 4):
                box('Heat exchanger fin', (s*2.22, -1.78 + i*.36, .72),
                    (.85, .10, .21), 'Steel', root, .02)
            for y in (1.17, 1.63):
                box('Dock service indicator', (s*2.65, y, .56), (.15, .16, .082),
                    'Ion', root, .014)
            box('Cargo restraint', (s*.76, -1.29, 1.08), (.21, 2.53, .14),
                'Steel', root, .023)
    cockpit(root, lod, 'industrial')
    return [bounds((1.97, 6.8, 1.9)), *[bounds((1.44, 5.7, 1.52), (s*2.23, -.57, 0))
                                        for s in (-1, 1)]]


def spacecraft_rig(asset_id, root, gear_root):
    registration_socket(root, REGISTRATION[asset_id])
    fighter = asset_id.endswith('peregrine')
    eye = (0, 1.57, .82) if fighter else (0, 2.28, .93)
    socket(root, 'cockpit', 'seat', (0, eye[1]-.35, .39))
    socket(root, 'camera', 'pilot-eye', eye)
    x, y, z, radius = (1.93, -3.59, -.015, .32) if fighter else (2.23, -3.55, -.03, .40)
    gear_at = [('nose', (0, 2.20 if fighter else 2.52, -.30), 1)]
    for s, side in ((-1, 'port'), (1, 'starboard')):
        socket(root, 'engine', side, (s*x, y, z), (0, 0, 3.141592653589793), radius)
        socket(root, 'thruster', side, (s*(3.52 if fighter else 2.94), -.83, -.25),
               (0, 0, s*-1.57079632679))
        at = (s*(1.88 if fighter else 2.24), -.66, -.46)
        gear_at.append((side, at, -1))
        socket(root, 'weapon', side, (s*(2.83 if fighter else 2.70), -.98, -.38))
        socket(root, 'projectile', side, (s*(2.83 if fighter else 2.70), -.37, -.38))
        socket(root, 'effect', f'muzzle-{side}', (s*(2.83 if fighter else 2.70), -.37, -.38))
        socket(root, 'light', side, (s*(3.59 if fighter else 2.65), -1.46, -.20))
    for name, at, _ in gear_at:
        socket(root, 'gear', name, at)
    socket(root, 'sensor', 'array', (0, 3.2, .02))
    socket(root, 'dock', 'collar', (0, -.82, -.59))
    socket(root, 'audio', 'drive', (0, -2.75, 0))
    socket(root, 'equipment', 'service', (0, -.3, -.56))
    gear(gear_root, gear_at)
    return [{'shape': 'sphere', 'center': [0, 0, 0], 'radius': 5}]
