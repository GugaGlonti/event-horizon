"""Production spacecraft for four flight roles outside the reference pair."""
import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from spacecraft import drives, gear, registration_plate, registration_socket
from model import box, empty, loft, slab, socket, strut, tube


REGISTRATION = {
    'aster-wayfarer': (0, -1.10, 1.064),
    'cinder-bastion': (0, -1.50, .829),
    'meridian-osprey': (0, -1.62, .679),
    'foundry-gantry': (0, -1.13, 1.162),
    'aster-parallax': (0, -2.14, .755),
    'cinder-harrow': (0, -1.60, .776),
    'cinder-rampart': (0, -.69, 1.674),
    'meridian-swift': (0, -1.60, .690),
    'foundry-nomad': (.65, -1.60, 1.478),
    'aster-finch': (0, -1.20, .925),
}



def mirrored(points, side):
    outline = [(side * x, y, z) for x, y, z in points]
    return outline if side > 0 else list(reversed(outline))


def cabin(root, eye, width, finish, console):
    interior = empty('Interior', parent=root)
    _, y, z = eye
    box('Pilot restraint shell', (0, y - .31, z - .25), (.55, .19, .64),
        'Composite', interior, .075)
    box('Shock-isolated seat pan', (0, y - .13, z - .52), (.43, .43, .14),
        'Rubber', interior, .038)
    outline = [(-width, y + .24, z - .29), (width, y + .24, z - .29),
               (width * .77, y + .58, z - .17), (-width * .77, y + .58, z - .17)]
    slab('Molded avionics deck', outline, .11, finish, interior, .019)
    for side in (-1, 1):
        for i in range(3):
            box('Control annunciator', (side * (.28 + i * .066), y + .36, z - .22 + i * .023),
                (.041, .089, .02), console, interior, .005)
        strut('Cabin roof spar', (side * width, y + .69, z - .22),
              (side * width * .8, y + .13, z + .34), .06, 'Composite', interior)
        strut('Cabin door surround', (side * width * .8, y + .13, z + .34),
              (side * width, y - .51, z - .23), .064, finish, interior)
    return interior


def wayfarer(root, lod):
    registration_plate(root, REGISTRATION['aster-wayfarer'])
    edge = .06 if lod < 2 else 0
    loft('Crew pressure capsule', [
        (-3.15, 0, -.54, .57, .81), (-2.46, 0, -.73, .98, 1.03),
        (.35, 0, -.69, 1.14, 1.10), (1.38, 0, -.40, .78, 1.01),
        (2.66, 0, -.25, .48, .64), (3.17, 0, -.09, .24, .38),
    ], 'Porcelain', root, edge)
    loft('Survey blister glazing', [
        (.38, 0, .66, 1.29, .70), (1.22, 0, .64, 1.42, .94),
        (2.15, 0, .44, 1.16, .86), (2.71, 0, .22, .71, .58),
    ], 'Glass', root, edge * .5)
    loft('Lower terrain mapper', [
        (-.92, 0, -.78, -.55, .60), (.60, 0, -.96, -.59, .68),
        (1.77, 0, -.78, -.39, .59), (2.58, 0, -.27, -.16, .40),
    ], 'MarinePaint', root, edge * .5)
    for side in (-1, 1):
        slab('Forward sweep sensor outrigger', mirrored([
            (.83, -.46, -.02), (1.07, -1.82, -.10), (3.48, -.10, .45),
            (3.41, 1.43, .58), (2.76, 1.60, .51),
        ], side), .25, 'Porcelain', root, edge)
        loft('Interferometer housing', [
            (-.81, side * 3.09, .11, .59, .25),
            (-.26, side * 3.09, .09, .71, .37),
            (1.30, side * 3.09, .21, .79, .37),
            (1.87, side * 3.09, .34, .68, .25),
        ], 'MarinePaint', root, edge)
        tube('Sensor aperture', (side * 3.09, 1.55, .50),
             (side * 3.09, 1.91, .50), .231, .156, 'Steel', root, (20, 12, 8)[lod])
        box('Telemetry stripe', (side * 3.11, 1.13, .78), (.27, .63, .028),
            'SafetyAmber', root, edge * .18)
        drives(root, side * .56, -3.30, .01, .35, lod, 'MarinePaint')
        if lod < 2:
            for i in range(6 if lod == 0 else 3):
                y = -.96 + i * .23
                strut('Synthetic aperture emitter', (side * 1.47, y, .21),
                      (side * 2.19, y + .52, .43), .065, 'Steel', root)
            strut('Survey array galvanic brace', (side * .89, -2.27, -.39),
                  (side * 2.60, -.62, .23), .13, 'Aluminum', root)
    if lod == 0:
        room = cabin(root, RIGS['aster-wayfarer']['eye'], .83, 'Porcelain', 'Ion')
        for side in (-1, 1):
            box('Survey plotter', (side * .51, 1.96, .98), (.29, .10, .32),
                'MarinePaint', room, .025)
            box('Plotter trace', (side * .51, 1.90, 1.01), (.14, .013, .21),
                'Ion', room, .006)


def bastion(root, lod):
    registration_plate(root, REGISTRATION['cinder-bastion'])
    edge = .067 if lod < 2 else 0
    loft('Recessed spine', [
        (-3.52, 0, -.57, .31, 1.04), (-2.83, 0, -.77, .77, 1.26),
        (-.32, 0, -.73, .87, 1.24), (1.95, 0, -.57, .61, .97),
        (3.17, .14, -.44, .42, .61),
    ], 'Composite', root, edge)
    loft('Protected flight deck', [
        (-.62, 0, .63, .87, .55), (.14, .09, .65, 1.31, .70),
        (1.36, .12, .58, 1.43, .68), (2.60, .13, .51, .84, .48),
    ], 'Canopy', root, edge)
    for side in (-1, 1):
        nose = 3.26 if side < 0 else 2.78
        loft('Deep armored sidewall', [
            (-3.34, side * 2.08, -.89, .81, .57), (-2.50, side * 2.10, -1.00, 1.25, .83),
            (.55, side * 2.05, -1.02, 1.35, 1.02), (2.51, side * 2.01, -.73, .92, .81),
            (nose, side * 1.88, -.44, .69, .50),
        ], 'Steel', root, edge)
        slab('Bolt-on shoulder armor', mirrored([
            (1.37, -2.69, 1.04), (2.70, -2.48, 1.18), (2.98, .15, 1.42),
            (2.59, 2.34, .98), (1.45, 2.77, .85), (1.20, .21, 1.25),
        ], side), .20, 'OxideRed', root, edge * .66)
        slab('Outboard ceramic guard', mirrored([
            (2.71, -1.45, -.38), (3.23, -1.02, -.38), (3.32, .56, -.38),
            (3.02, 1.92, -.31), (2.61, 2.36, -.16), (2.73, .24, -.25),
        ], side), .35, 'Composite', root, edge * .5)
        drives(root, side * 2.09, -3.46, -.01, .54, lod, 'OxideRed')
        tube('Integrated cannon sleeve', (side * 2.05, 2.53, -.11),
             (side * 2.05, nose + .20, -.11), .208, .104, 'Steel', root, (20, 12, 8)[lod])
        if lod < 2:
            for i in range(6 if lod == 0 else 3):
                y = -1.94 + i * .26
                box('Raised armor fastener', (side * 2.53, y, 1.32), (.18, .10, .12),
                    'Aluminum', root, .018)
            box('Formation strobe', (side * 3.12, .48, -.11), (.19, .33, .18),
                'Indicator', root, .038)
            box('Combat unit marking', (side * 1.78, -.58, 1.36), (.22, 1.02, .06),
                'Porcelain', root, .012)
    if lod == 0:
        room = cabin(root, RIGS['cinder-bastion']['eye'], .65, 'Composite', 'Indicator')
        box('Armored optical periscope', (.14, 1.82, 1.30), (.32, .27, .18),
            'Steel', room, .036)


def osprey(root, lod):
    registration_plate(root, REGISTRATION['meridian-osprey'])
    edge = .047 if lod < 2 else 0
    loft('Canoe pressure fuselage', [
        (-3.18, 0, -.41, .40, .56), (-2.41, 0, -.56, .64, .75),
        (-.22, 0, -.61, .73, .89), (1.62, 0, -.38, .77, .73),
        (2.90, 0, -.19, .40, .45), (3.48, 0, -.06, .20, .24),
    ], 'MarinePaint', root, edge)
    loft('Single piece windscreen', [
        (-.30, 0, .55, .78, .67), (.45, 0, .68, 1.18, .77),
        (1.33, 0, .62, 1.13, .65), (2.25, 0, .40, .74, .44),
    ], 'Canopy', root, edge)
    slab('Ventral docking skid', [(-.55, -2.69, -.46), (.55, -2.69, -.46),
                                (.61, 1.32, -.46), (-.61, 1.32, -.46)],
         .25, 'Composite', root, edge)
    drives(root, 0, -3.35, .02, .47, lod, 'Porcelain')
    for side in (-1, 1):
        slab('Long shoulder sweep', mirrored([
            (.66, 1.62, .05), (1.00, .40, .02), (3.13, -2.12, .28),
            (2.75, -3.01, .36), (1.10, -2.67, .21), (.67, -1.91, .06),
        ], side), .22, 'Porcelain', root, edge)
        slab('Tapered maneuver fin', mirrored([
            (1.80, -1.93, .26), (2.22, -2.32, 1.15),
            (2.57, -2.91, 1.35), (2.64, -3.12, .30),
        ], side), .12, 'MarinePaint', root, edge * .5)
        loft('Wing root intake', [
            (-2.58, side * 1.19, -.44, .27, .29), (-1.68, side * 1.28, -.41, .23, .36),
            (-.49, side * 1.13, -.36, .27, .30), (.04, side * .96, -.22, .22, .24),
        ], 'Steel', root, edge)
        slab('Service orange trim', mirrored([
            (1.03, -1.42, .17), (2.72, -2.10, .40), (2.61, -2.40, .42),
            (1.10, -1.83, .20),
        ], side), .041, 'SafetyAmber', root, edge * .4)
        if lod < 2:
            for i in range(4 if lod == 0 else 2):
                x = side * (1.12 + i * .12)
                strut('Staggered intake blade', (x, -.55 - i * .16, -.01),
                      (x, -.47 - i * .16, .14), .055, 'Composite', root)
            box('Outboard position light', (side * 3.03, -2.21, .28), (.14, .20, .19),
                'Ion' if side > 0 else 'Indicator', root, .037)
    if lod == 0:
        room = cabin(root, RIGS['meridian-osprey']['eye'], .64, 'MarinePaint', 'Ion')
        box('Training mode display', (0, 1.32, .68), (.26, .07, .16), 'Porcelain',
            room, .022)


def gantry(root, lod):
    registration_plate(root, REGISTRATION['foundry-gantry'])
    edge = .054 if lod < 2 else 0
    loft('Overhead service bridge', [
        (-2.74, 0, .31, .90, .77), (-1.48, 0, .34, 1.16, 1.21),
        (.73, 0, .45, 1.12, 1.26), (1.89, 0, .36, .87, 1.01),
        (2.84, 0, .22, .68, .53),
    ], 'SafetyAmber', root, edge)
    loft('Slanted working cab', [
        (.43, 0, .60, 1.02, .78), (1.10, 0, .80, 1.54, .99),
        (2.16, 0, .62, 1.27, .85), (2.94, 0, .37, .73, .56),
    ], 'Canopy', root, edge)
    for side in (-1, 1):
        loft('Independent landing pontoon', [
            (-3.11, side * 2.44, -.87, .28, .58), (-2.10, side * 2.43, -.96, .40, .70),
            (1.04, side * 2.43, -.96, .43, .72), (2.41, side * 2.38, -.80, .38, .60),
            (3.12, side * 2.32, -.55, .18, .44),
        ], 'SafetyAmber', root, edge)
        drives(root, side * 2.44, -3.26, -.29, .46, lod, 'Steel')
        for y in (-1.78, .91):
            strut('Crane portal leg', (side * .94, y-.17, .80),
                  (side * 2.43, y, -.21), .35, 'Steel', root)
            strut('Portal truss diagonal', (side * .97, y-.70, .83),
                  (side * 2.43, y+.60, -.22), .20, 'Aluminum', root)
        box('Replaceable impact rail', (side * 3.06, -.15, -.46), (.23, 3.78, .24),
            'Rubber', root, edge)
        slab('Pontoon cover plate', mirrored([
            (1.95, -2.54, .34), (2.81, -2.31, .37), (2.97, 1.81, .41),
            (2.75, 2.18, .38), (2.01, 1.99, .42),
        ], side), .11, 'MarinePaint', root, edge)
        if lod < 2:
            for i in range(6 if lod == 0 else 3):
                box('Caged ventilation outlet', (side * 2.36, -.94 + i * .31, .47),
                    (.67, .11, .16), 'Steel', root, .016)
    box('Suspended winch cassette', (0, -.35, .04), (1.18, 2.15, .55),
        'Steel', root, edge)
    tube('Winding drum', (-.54, -.37, -.22), (.54, -.37, -.22), .37, .27,
         'Composite', root, (24, 16, 8)[lod])
    if lod == 0:
        room = cabin(root, RIGS['foundry-gantry']['eye'], .89, 'SafetyAmber', 'Indicator')
        box('Load indicator pedestal', (.59, 1.35, .92), (.27, .43, .43), 'Steel', room, .037)
        box('Load indicator', (.59, 1.35, 1.15), (.16, .28, .026), 'Ion', room, .01)


RIGS = {
    'aster-wayfarer': {
        'eye': (0, 1.47, 1.02), 'drives': [(-.56, -3.30, .01, .26), (.56, -3.30, .01, .26)],
        'weapon': [(s * 2.67, .93, .27) for s in (-1, 1)], 'tip': (3.39, .21, .59),
        'gear': [(0, 1.75, -.39), (-2.49, -.38, .17), (2.49, -.38, .17)],
    },
    'cinder-bastion': {
        'eye': (0, 1.26, 1.03), 'drives': [(-2.09, -3.46, -.01, .40), (2.09, -3.46, -.01, .40)],
        'weapon': [(-2.05, 3.47, -.11), (2.05, 2.99, -.11)], 'tip': (3.12, .49, -.10),
        'gear': [(0, 2.17, -.51), (-2.08, -.76, -.77), (2.08, -.76, -.77)],
    },
    'meridian-osprey': {
        'eye': (0, .92, .86), 'drives': [(0, -3.35, .02, .37)],
        'weapon': [(s * 1.28, -.49, -.17) for s in (-1, 1)], 'tip': (3.03, -2.21, .29),
        'gear': [(0, 1.79, -.35), (-1.24, -.86, -.34), (1.24, -.86, -.34)],
    },
    'foundry-gantry': {
        'eye': (0, 1.63, 1.17), 'drives': [(-2.44, -3.26, -.29, .34), (2.44, -3.26, -.29, .34)],
        'weapon': [(s * 2.31, 2.89, -.34) for s in (-1, 1)], 'tip': (2.83, 2.10, .45),
        'gear': [(0, 1.64, -.10), (-2.42, -.63, -.82), (2.42, -.63, -.82)],
    },
}


def spacecraft_rig(asset_id, root, mechanism):
    registration_socket(root, REGISTRATION[asset_id])
    rig = RIGS[asset_id]
    eye = rig['eye']
    socket(root, 'camera', 'pilot-eye', eye)
    socket(root, 'cockpit', 'seat', (eye[0], eye[1] - .27, eye[2] - .48))
    for i, (x, y, z, radius) in enumerate(rig['drives']):
        socket(root, 'engine', f'exhaust-{i+1}', (x, y, z), (0, 0, math.pi), radius)
    for s, side, projectile in zip((-1, 1), ('port', 'starboard'), rig['weapon']):
        x, y, z = rig['tip']
        socket(root, 'light', side, (s * x, y, z))
        socket(root, 'thruster', side, (s * x * .87, y-.40, z-.20), (0, 0, -s*math.pi/2))
        x, y, z = projectile
        socket(root, 'weapon', side, (x, y-.27, z))
        socket(root, 'projectile', side, projectile)
        socket(root, 'effect', f'muzzle-{side}', projectile)
    placements = list(zip(('nose', 'port', 'starboard'), rig['gear'], (1, -1, -1)))
    for name, at, _ in placements:
        socket(root, 'gear', name, at)
    socket(root, 'sensor', 'array', (0, eye[1] + .68, .33))
    socket(root, 'dock', 'collar', (0, -.72, -.42))
    socket(root, 'audio', 'drive', (0, -2.66, .05))
    socket(root, 'equipment', 'service', (0, -.27, -.52))
    gear(mechanism, placements)
    return [{'shape': 'sphere', 'center': [0, 0, 0], 'radius': 5}]


def parallax(root, lod):
    registration_plate(root, REGISTRATION['aster-parallax'])
    edge = .06 if lod < 2 else 0
    loft('Instrument carrier keel', [
        (-3.82, 0, -.54, .38, .55), (-2.88, 0, -.82, .73, .88),
        (-1.30, 0, -.81, .77, 1.07), (.10, 0, -.67, .76, .86),
        (2.27, 0, -.50, .48, .69), (3.53, 0, -.31, .19, .40),
    ], 'Porcelain', root, edge)
    loft('Long observation window', [
        (-.17, 0, .39, .79, .71), (.60, 0, .50, 1.38, .88),
        (1.56, 0, .43, 1.34, .82), (2.83, 0, .14, .72, .58),
    ], 'Glass', root, edge * .47)
    drives(root, 0, -3.95, -.05, .51, lod, 'MarinePaint')
    for s in (-1, 1):
        for a, b in zip(
            [(s * .68, -1.92, .48), (s * 2.26, -1.67, .66), (s * 3.28, -.66, .72)],
            [(s * 2.26, -1.67, .66), (s * 3.28, -.66, .72), (s * 3.10, 1.28, .53)],
        ):
            strut('Open sensor backbone', a, b, .34, 'Porcelain', root)
        strut('Forward bridle', (s * .57, 2.06, .20), (s * 3.10, 1.28, .53), .21, 'Steel', root)
        loft('Long-baseline spectrometer', [
            (-.97, s * 3.23, .41, .96, .29), (-.34, s * 3.23, .33, 1.11, .38),
            (1.04, s * 3.09, .31, .99, .35), (1.71, s * 2.96, .33, .71, .21),
        ], 'MarinePaint', root, edge)
        tube('Lidar emitter ring', (s * 2.98, 1.32, .56), (s * 2.96, 1.75, .56),
             .235, .168, 'Steel', root, (20, 12, 8)[lod])
        box('Spectrometer identification tab', (s * 3.10, .45, .99), (.21, .53, .036),
            'SafetyAmber', root, edge)
        if lod < 2:
            for i in range(5 if lod == 0 else 3):
                x = s * (1.06 + i * .24)
                strut('Truss harness stay', (x, -1.77, .39), (x, -1.52, .68),
                      .038, 'Aluminum', root)
            box('Forward working light', (s * 2.98, 1.40, .79), (.14, .18, .078), 'Ion', root, .02)
    if lod == 0:
        room = cabin(root, RIGS['aster-parallax']['eye'], .83, 'Porcelain', 'Ion')
        for side in (-1, 1):
            box('Navigation display sled', (side * .68, 1.30, .87), (.19, .44, .18),
                'MarinePaint', room, .05)
        strut('Instrument grab bar', (-.25, 1.29, .75), (.25, 1.29, .75), .065, 'Steel', room)


def harrow(root, lod):
    registration_plate(root, REGISTRATION['cinder-harrow'])
    edge = .052 if lod < 2 else 0
    loft('Central armored cradle', [
        (-3.54, 0, -.51, .43, .76), (-2.41, 0, -.65, .71, 1.04),
        (-.89, 0, -.69, .81, 1.23), (1.47, 0, -.59, .66, 1.21),
        (2.30, 0, -.38, .38, .78),
    ], 'Composite', root, edge)
    loft('Inset canopy', [
        (-.77, 0, .62, .83, .57), (.06, 0, .68, 1.21, .68),
        (.96, 0, .67, 1.18, .63), (1.79, 0, .47, .77, .50),
    ], 'Canopy', root, edge * .58)
    for s in (-1, 1):
        loft('Split nose armor fork', [
            (-2.95, s * 1.59, -.64, .48, .45), (-1.87, s * 1.71, -.78, .82, .67),
            (.72, s * 1.90, -.67, .62, .48), (2.86, s * 1.57, -.42, .37, .39),
            (3.65, s * 1.37, -.27, .14, .20),
        ], 'OxideRed', root, edge)
        slab('Anhedral control surface', mirrored([
            (1.41, -.42, -.14), (2.49, -1.39, -.54), (3.36, -2.44, -.87),
            (2.91, -3.05, -.74), (1.15, -2.75, -.25),
        ], s), .20, 'Steel', root, edge * .65)
        tube('Integrated accelerator barrel', (s * 1.56, 2.37, -.16),
             (s * 1.37, 3.73, -.16), .127, .074, 'Aluminum', root, (20, 12, 8)[lod])
        drives(root, s * 1.47, -3.35, .02, .44, lod, 'Composite')
        if lod < 2:
            for i in range(6 if lod == 0 else 3):
                y = -1.89 + (i * .24)
                box('Segmented heat dump', (s * 1.71, y, .75), (.67, .102, .16),
                    'Steel', root, .017)
            slab('Leading edge identity bar', mirrored([
                (1.81, .13, .70), (2.09, .22, .69), (1.92, 1.12, .59), (1.64, 1.09, .60),
            ], s), .035, 'Porcelain', root, .006)
            box('Fork running light', (s * 2.13, .35, -.20), (.14, .23, .081),
                'Indicator', root, .021)
    if lod == 0:
        room = cabin(root, RIGS['cinder-harrow']['eye'], .64, 'Composite', 'Indicator')
        box('Dual sight housing', (0, 1.09, .91), (.34, .16, .17), 'Steel', room, .035)
        for side in (-1, 1):
            box('Sight illumination', (side * .075, 1.01, .93), (.047, .012, .080), 'Ion', room)


def rampart(root, lod):
    registration_plate(root, REGISTRATION['cinder-rampart'])
    edge = .078 if lod < 2 else 0
    loft('Load-bearing armored deck', [
        (-3.83, 0, -.73, .44, 1.23), (-3.07, 0, -.98, .73, 1.69),
        (-1.34, 0, -1.0, .87, 2.08), (.96, 0, -.90, .85, 2.31),
        (2.91, 0, -.67, .59, 1.49), (3.58, 0, -.42, .36, 1.03),
    ], 'Composite', root, edge)
    loft('Ceramic ram fairing', [
        (-1.02, 0, -.82, -.42, 1.88), (.60, 0, -.99, -.46, 2.21),
        (2.94, 0, -.85, -.48, 1.50), (3.86, 0, -.53, -.16, .93),
    ], 'OxideRed', root, edge * .65)
    loft('Raised command citadel', [
        (-1.84, 0, .69, 1.13, .69), (-.91, 0, .74, 1.67, .90),
        (.76, 0, .76, 1.65, .99), (1.45, 0, .72, 1.17, .68),
    ], 'Steel', root, edge)
    loft('Armored bridge windows', [
        (.38, 0, 1.04, 1.58, .88), (1.02, 0, 1.09, 1.61, .89),
        (1.54, 0, .91, 1.31, .71), (1.84, 0, .80, 1.02, .52),
    ], 'Canopy', root, edge)
    drives(root, 0, -3.96, -.31, .52, lod, 'Steel')
    for s in (-1, 1):
        slab('Broad armor sponson', mirrored([
            (1.27, -2.82, .17), (2.66, -2.36, .34), (3.19, -.74, .44),
            (3.20, .92, .49), (2.57, 2.40, .41), (1.73, 2.70, .29),
        ], s), .55, 'OxideRed', root, edge)
        loft('Side battery', [
            (-1.68, s * 2.56, .42, .94, .40), (-.07, s * 2.60, .46, 1.19, .55),
            (1.15, s * 2.53, .47, 1.07, .50), (2.33, s * 2.21, .40, .77, .40),
        ], 'Steel', root, edge * .58)
        tube('Battery muzzle shroud', (s * 2.21, 2.06, .60),
             (s * 2.21, 2.74, .60), .215, .13, 'Composite', root, (20, 12, 8)[lod])
        drives(root, s * 1.34, -3.44, .00, .36, lod, 'OxideRed')
        if lod < 2:
            for i in range(6 if lod == 0 else 3):
                strut('Exposed radiator guard', (s * 2.49, -1.47 + i * .26, 1.12),
                      (s * 2.99, -1.39 + i * .26, .91), .085, 'Aluminum', root)
            box('White deck identification', (s * 1.42, 1.61, .72), (.29, .93, .052),
                'Porcelain', root, .018)
            box('Sponson service lamp', (s * 3.18, .62, .51), (.14, .18, .10), 'Indicator', root, .019)
    if lod == 0:
        room = cabin(root, RIGS['cinder-rampart']['eye'], .76, 'Steel', 'Indicator')
        box('Armored manual control panel', (0, 1.18, 1.1), (.31, .23, .16),
            'Composite', room, .038)
        strut('Overhead grab rail', (-.32, .87, 1.83), (.32, .87, 1.83),
              .061, 'Steel', room)


def swift(root, lod):
    registration_plate(root, REGISTRATION['meridian-swift'])
    edge = .045 if lod < 2 else 0
    loft('Diamond cutter pressure shell', [
        (-3.61, 0, -.27, .43, .74), (-2.74, 0, -.49, .63, 1.34),
        (-.81, 0, -.55, .73, 1.63), (.55, 0, -.40, .61, 1.39),
        (2.66, 0, -.22, .44, .67), (3.79, 0, -.13, .31, .27), (4.32, 0, 0, .15, .06),
    ], 'Porcelain', root, edge)
    loft('Aftward cockpit hump', [
        (-1.16, 0, .61, .83, .48), (-.38, 0, .66, 1.16, .64),
        (.69, 0, .54, 1.07, .60), (1.43, 0, .51, .72, .43),
    ], 'Canopy', root, edge * .5)
    for s in (-1, 1):
        slab('Continuous cranked delta plate', mirrored([
            (.66, 2.64, .20), (2.14, .94, .07), (3.56, -.94, -.20),
            (3.48, -1.52, -.15), (2.24, -2.69, .19), (.96, -2.67, .30),
        ], s), .31, 'Porcelain', root, edge)
        slab('Replaceable graphite leading edge', mirrored([
            (1.19, 2.03, .31), (2.29, .68, .19), (3.54, -.95, -.07),
            (3.44, -1.30, .0), (2.26, .22, .19),
        ], s), .064, 'Composite', root, edge * .47)
        slab('Split winglet', mirrored([
            (2.43, -1.46, .10), (2.67, -2.24, .98),
            (2.97, -2.79, 1.25), (2.92, -2.94, .13),
        ], s), .14, 'MarinePaint', root, edge * .32)
        drives(root, s * .75, -3.44, .00, .43, lod, 'MarinePaint')
        box('Wing stripe', (s * 2.57, -.86, .12), (.24, .56, .044), 'SafetyAmber', root, edge * .41)
        if lod < 2:
            for i in range(6 if lod == 0 else 3):
                box('Retractable cooler vane', (s * (1.10 + i * .111), -1.72 + i * .065, .40),
                    (.057, 1.18, .13), 'Steel', root, .012)
            tube('Chine hardpoint tip', (s * 1.48, .99, -.08), (s * 1.48, 1.54, -.08),
                 .095, .061, 'Steel', root, 12)
    if lod == 0:
        room = cabin(root, RIGS['meridian-swift']['eye'], .58, 'MarinePaint', 'Ion')
        box('Recessed auxiliary compass', (0, 1.04, .72), (.22, .15, .087),
            'Porcelain', room, .03)


def nomad(root, lod):
    registration_plate(root, REGISTRATION['foundry-nomad'])
    edge = .061 if lod < 2 else 0
    loft('Offset tractor cab', [
        (-2.61, -.49, -.41, .49, .82), (-1.87, -.61, -.70, .79, 1.21),
        (.81, -.59, -.65, .81, 1.14), (2.30, -.71, -.48, .89, .93),
        (3.48, -.85, -.33, .59, .64),
    ], 'SafetyAmber', root, edge)
    loft('Offset wheelhouse glazing', [
        (.92, -.59, .61, 1.03, .82), (1.67, -.71, .71, 1.47, .94),
        (2.69, -.77, .57, 1.25, .75), (3.49, -.85, .27, .66, .54),
    ], 'Canopy', root, edge * .5)
    box('Low freight deck', (.33, -1.26, -.64), (4.23, 3.79, .27), 'Steel', root, edge)
    for x, span, top in [(-1.11, .71, 1.19), (.65, .80, 1.47), (2.05, .56, 1.17)]:
        loft('Replaceable freight pressure cassette', [
            (-3.06, x, -.59, top-.40, span*.76), (-2.61, x, -.67, top, span),
            (-.08, x, -.65, top, span), (.50, x, -.49, top-.29, span*.72),
        ], 'MarinePaint', root, edge)
        for y in (-2.54, -.28):
            box('Freight locking dog', (x, y, top-.07), (span * 1.97, .20, .20),
                'Aluminum', root, edge * .52)
        if lod < 2:
            for i in range(5 if lod == 0 else 3):
                box('Modular crate load rail', (x, -2.21 + i * .31, top + .048),
                    (span * 1.25, .07, .09), 'Steel', root, .018)
    for s in (-1, 1):
        strut('Deck edge bumper', (s * 2.59, -2.66, -.61), (s * 2.18, 1.12, -.48),
              .25, 'Rubber', root)
        drives(root, s * 1.79, -3.43, -.31, .50, lod, 'SafetyAmber')
        if lod < 2:
            box('Portable freight marker', (s * 2.46, -1.17, .13), (.19, .29, .17),
                'Indicator', root, .036)
    if lod == 0:
        eye = RIGS['foundry-nomad']['eye']
        room = cabin(root, (0, eye[1], eye[2]), .73, 'SafetyAmber', 'Indicator')
        room.location.x = eye[0]
        box('Freight status repeater', (.43, 2.13, .75), (.22, .16, .21), 'Steel', room, .041)
        box('Route repeater display', (.43, 2.04, .77), (.14, .015, .13), 'Ion', room)


def finch(root, lod):
    registration_plate(root, REGISTRATION['aster-finch'])
    edge = .048 if lod < 2 else 0
    loft('Compact rounded center shell', [
        (-2.92, 0, -.54, .55, .53), (-2.31, 0, -.58, .79, .81),
        (-.88, 0, -.69, .95, .97), (.69, 0, -.59, .88, .91),
        (2.26, 0, -.35, .72, .67), (2.97, 0, -.16, .44, .32),
    ], 'MarinePaint', root, edge)
    loft('Panoramic tear-drop canopy', [
        (-.48, 0, .57, .81, .72), (.25, 0, .66, 1.30, .89),
        (1.32, 0, .57, 1.28, .75), (2.35, 0, .37, .79, .54),
    ], 'Glass', root, edge * .44)
    drives(root, 0, -3.10, .02, .45, lod, 'Porcelain')
    for s in (-1, 1):
        x = s * 2.15
        slab('Gull wing strake', mirrored([
            (.71, 1.12, .11), (1.41, .96, .09), (2.62, .28, .25),
            (2.45, -.95, .29), (1.18, -1.51, .11), (.70, -1.03, .05),
        ], s), .21, 'Porcelain', root, edge)
        tube('Tilting annular thruster housing', (x, -.62, -.17),
             (x, -.65, .45), 1.043, .71, 'Porcelain', root, (28, 16, 10)[lod])
        tube('Copper drive stator', (x, -.63, -.14), (x, -.66, .25),
             .73, .61, 'Steel', root, (24, 16, 10)[lod])
        box('Gimbal housing', (s * 1.23, -.63, .21), (.32, .42, .32),
            'SafetyAmber', root, edge)
        if lod < 2:
            for index in range(7 if lod == 0 else 4):
                angle = index * math.tau / (7 if lod == 0 else 4)
                strut('Duct thrust deflector', (x, -.64, .12),
                      (x + .63 * math.cos(angle), -.64 + .63 * math.sin(angle), .12),
                      .072, 'Composite', root)
            box('Outboard position light', (s * 3.13, -.64, .32), (.18, .14, .15),
                'Ion' if s > 0 else 'Indicator', root, .028)
    if lod == 0:
        room = cabin(root, RIGS['aster-finch']['eye'], .74, 'Porcelain', 'Ion')
        box('Downward-view flight display', (0, 1.11, .79), (.44, .19, .089),
            'MarinePaint', room, .025)


RIGS.update({
    'aster-parallax': {
        'eye': (0, 1.36, 1.08), 'drives': [(0, -3.95, -.05, .40)],
        'weapon': [(s * .55, 2.21, -.29) for s in (-1, 1)], 'tip': (3.23, -.32, 1.01),
        'gear': [(0, 2.31, -.39), (-1.81, -1.71, .31), (1.81, -1.71, .31)],
    },
    'cinder-harrow': {
        'eye': (0, .68, .95), 'drives': [(-1.47, -3.35, .02, .33), (1.47, -3.35, .02, .33)],
        'weapon': [(s * 1.37, 3.73, -.16) for s in (-1, 1)], 'tip': (2.14, .34, -.19),
        'gear': [(0, 1.64, -.43), (-1.79, -.68, -.61), (1.79, -.68, -.61)],
    },
    'cinder-rampart': {
        'eye': (0, .95, 1.33),
        'drives': [(-1.34, -3.44, 0, .27), (0, -3.96, -.31, .38), (1.34, -3.44, 0, .27)],
        'weapon': [(s * 2.21, 2.74, .60) for s in (-1, 1)], 'tip': (3.18, .62, .52),
        'gear': [(0, 2.76, -.72), (-2.47, -.71, -.43), (2.47, -.71, -.43)],
    },
    'meridian-swift': {
        'eye': (0, .56, .93), 'drives': [(-.75, -3.44, 0, .33), (.75, -3.44, 0, .33)],
        'weapon': [(s * 1.48, 1.54, -.08) for s in (-1, 1)], 'tip': (3.45, -1.01, -.08),
        'gear': [(0, 2.18, -.35), (-1.58, -.56, -.26), (1.58, -.56, -.26)],
    },
    'foundry-nomad': {
        'eye': (-.76, 2.08, 1.16), 'drives': [(-1.79, -3.43, -.31, .39), (1.79, -3.43, -.31, .39)],
        'weapon': [(-1.0, 2.85, -.36), (1.91, 1.16, -.43)], 'tip': (2.46, -1.17, .13),
        'gear': [(-.86, 2.81, -.34), (-2.16, -.77, -.67), (2.35, -.77, -.67)],
    },
    'aster-finch': {
        'eye': (0, 1.07, 1.02), 'drives': [(0, -3.10, .02, .34)],
        'weapon': [(s * .69, 1.86, -.24) for s in (-1, 1)], 'tip': (3.13, -.64, .34),
        'gear': [(0, 1.76, -.43), (-1.59, -1.06, -.22), (1.59, -1.06, -.22)],
    },
})
