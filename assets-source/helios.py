"""Port Helios civic observatory. Metres, origin at the centre of the plaza."""
import math

from model import bounds, socket, strut, tube


def observatory(root, lod):
    sides = (48, 32, 16)[lod]

    def deck(label, low, high, radius, top, finish, opening=1):
        tube(label, (0, 0, low), (0, 0, high), radius, opening,
             finish, root, sides, top / radius)

    deck('Transit rotunda', 0, 18, 120, 115, 'Porcelain')
    deck('Public atrium', 18, 58, 103, 90, 'Canopy')
    deck('Promenade', 51, 63, 109, 105, 'Porcelain')
    deck('Council drum', 60, 94, 85, 76, 'MarinePaint')
    deck('Galleria', 92, 100, 89, 84, 'SafetyAmber')
    deck('Needle', 96, 402, 58, 29, 'Glass')
    for i in range(6):
        angle = math.tau * i / 6

        def radial(r, z):
            return (r * math.cos(angle), r * math.sin(angle), z)

        strut('Lower flying rib', radial(87, 52), radial(52, 181), 13, 'Porcelain', root)
        strut('Vertical rib', radial(52, 181), radial(34, 385), 13, 'Porcelain', root)
        strut('Sun deck outrigger', radial(40, 267), radial(86, 356), 9, 'SafetyAmber', root)
        strut('Crown blade', radial(76, 388), radial(16, 509), 11, 'Porcelain', root)
        if lod < 2:
            strut('Illuminated spine', radial(59, 182), radial(41, 360), 2.5, 'Ion', root)
        if lod == 0:
            strut('Concourse buttress', radial(106, 16), radial(89, 57), 6, 'Porcelain', root)

    for i in range(0, 20, (1, 2, 5)[lod]):
        z = 108 + 12 * i
        r = 62 - i * 1.14
        deck('Terrace louvre', z, z + 2.7, r, r, 'MarinePaint', r - 9)

    deck('Sun deck', 351, 363, 84, 100, 'Porcelain')
    deck('Solar halo', 363, 368, 99, 99, 'Ion', 76)
    deck('Observation gallery', 364, 389, 93, 86, 'Canopy')
    deck('Annular reflector', 389, 396, 99, 93, 'SafetyAmber')
    deck('Dome', 395, 428, 68, 34, 'Glass')
    deck('Lantern', 421, 520, 31, 14, 'MarinePaint')
    deck('Beacon ring', 508, 517, 24, 24, 'Ion')
    deck('Antenna', 516, 637, 12, 3, 'Porcelain')
    deck('Summit lamp', 636, 640, 4, 4, 'Indicator')
    return [bounds((240, 240, 100), (0, 0, 50)),
            bounds((160, 160, 190), (0, 0, 195)),
            bounds((202, 202, 138), (0, 0, 359)),
            bounds((120, 120, 92), (0, 0, 474)),
            bounds((26, 26, 120), (0, 0, 580))]


def module_rig(asset_id, root, mechanical):
    socket(root, 'light', 'summit', (0, 0, 640))
