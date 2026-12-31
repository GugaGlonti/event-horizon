"""Throttle and stick pairs. Measurements in the pilot's seat frame, in mm."""
from mathutils import Matrix, Vector
from model import box, empty, tube


# Half-spacing, reach, drop to the grip center and inward cant (radians).
# Align the pitch arc with the pilot's sightline beside the outboard displays.
FIT = {
    'peregrine': (456, 657, 296, 0),
    'osprey': (485, 665, 299, .48),
    'swift': (453, 639, 292, .48),
    'mule': (437, 670, 301, .48),
    'gantry': (464, 676, 304, .48),
    'nomad': (471, 681, 307, .48),
    'harrow': (506, 674, 309, .48),
    'bastion': (482, 688, 315, .48),
    'rampart': (511, 690, 317, .48),
    'wayfarer': (487, 672, 300, .48),
    'parallax': (517, 693, 311, .48),
    'finch': (432, 650, 290, .48),
}


def station(interior, origin, ship, side, trim, lamp):
    throttle = side < 0
    span, reach, drop, cant = FIT[ship]
    lever = .300
    pivot = origin + Vector((side * span, reach, -drop)) * .001 - Vector((0,0,lever))
    control = empty('Control_throttle' if throttle else 'Control_stick', pivot, interior)
    control.rotation_euler.z = -side * cant
    # The pad touches the back of the grip. Local +Y runs around the stick
    # towards the pilot's centerline, +Z is normal to the rubber.
    radius = .045
    bed = empty('PawRestL' if throttle else 'PawRestR', (0, -radius, 0), control)
    bed.rotation_euler = Matrix(((0, -side, 0), (0, 0, -1), (side, 0, 0))).to_euler()

    def plate(material, x, y, z, w, length, h, bevel=2, bank=0):
        part = box('Grip', (x*.001, y*.001, z*.001), (w*.001, length*.001, h*.001),
                   material, control, bevel*.001)
        part.rotation_euler.y = bank

    def collar(z, height, outer, material):
        tube('Column', (0,0,z), (0,0,z+height), outer, .021, material, control, 32)

    def stud(x, depth, z, r, material):
        tube('Key', (x*.001,-depth*.001,z*.001), (x*.001,-(depth+6)*.001,z*.001),
             r*.001, .001, material, control, 16)

    # Common contact surface, wrist clearance and thumb shoulder.
    shaft = lever + .012
    collar(-shaft, shaft + .085, .029, 'Steel')
    collar(-.096, .172, radius, 'Rubber')
    for j in range(10):
        collar(-.087+j*.015, .003, radius+.001, 'Composite')
    collar(-.097, .011, .053, trim)
    collar(.057, .013, .05, trim)
    collar(.07, .006, .047, 'Aluminum')
    if not throttle:
        plate('OxideRed', -43, -6, 48, 18, 38, 34, 7)

    if ship == 'peregrine':
        plate('Composite', 0, -5, 89, 113, 90, 51, 15)
        plate('Rubber', 0, -48, 90, 99, 13, 37, 6)
        if throttle:
            for i in range(-4, 5):
                plate(lamp if i == 0 else 'Aluminum', i*9, -55, 90, 4, 4, 8 if i%2 else 16, 1)
            for s in (-1, 1):
                plate(trim, s*54, -13, 86, 11, 77, 52, 5)
        else:
            tube('Bezel', (-.022,-.051,.091), (-.022,-.060,.091), .019, .013, 'Steel', control, 24)
            tube('Fire', (-.022,-.054,.091), (-.022,-.064,.091), .014, .001, 'OxideRed', control, 24)
            plate('OxideRed', -22, -63, 91, 10, 2, 10, 1)
            for j in range(3):
                plate(lamp if j == 2 else 'Aluminum', 21, -55, 81+j*8, 23, 3, 3, 1)

    elif ship in ('osprey', 'swift'):
        # Patrol grips have broad white index bars. The interceptor's twin
        # swept blades flank a short, recessed thumb rocker.
        patrol = ship == 'osprey'
        plate(trim, 0, -4, 88, 110 if patrol else 90, 88, 47, 13)
        plate('Rubber', 0, -48, 88, 90 if patrol else 76, 11, 34, 5)
        for s in (-1,1):
            if patrol:
                plate('Porcelain', s*46, -9, 91, 16, 84, 37, 7)
            else:
                plate('Composite', s*41, -11, 93, 18, 82, 59, 6, s*.24)
                plate(lamp, s*45, -53, 109, 8, 3, 17, 1, s*.24)
        if throttle:
            if patrol:
                plate('Porcelain', 0, -55, 86, 65, 6, 10)
                plate(lamp, 0, -59, 88, 6, 4, 22)
            else:
                for s in (-1,1):
                    plate('Aluminum', s*13,-56,90,30,7,9,2,s*.47)
        else:
            stud(-13,53,88,14,'OxideRed')
            plate('Aluminum', 18, -55, 88, 14, 8, 19, 3)

    elif ship in ('mule','gantry','nomad'):
        # Foundry cast crossbars. The lift bridge gets a tall open bail,
        # the tractor a three-groove roller and the courier a knurled T bar.
        lift = ship == 'gantry'
        half = {'mule': 65, 'gantry': 54, 'nomad': 61}[ship]
        plate('Steel', 0, -6, 85, 2*half, 84, 44, 8)
        plate('Rubber', 0, -48, 87, 2*half-14, 15, 36, 6)
        plate(trim, 0, -8, 108, 2*half+6, 77, 13, 3)
        for s in (-1,1):
            plate(trim,s*half,-10,101 if lift else 87,14,90,74 if lift else 45,4)
            stud(s*half,54,88,5,'Composite')
        if lift:
            plate(trim,0,-13,134,2*half+10,25,11,3)
            for k in (-1,0,1):
                plate('Composite',k*26,-27,134,13,4,12,1,.28)
        if throttle:
            if ship == 'nomad':
                for i in (-1,0,1):
                    plate('Aluminum',i*29,-56,87,20,13,24,5)
                    plate('Composite',i*29,-63,87,13,3,5,1)
            else:
                for i in range(-3,4):
                    plate(lamp if i==0 else 'Aluminum', i*12,-56,87,5,6,20,1)
        else:
            plate('OxideRed',-17,-57,87,34,11,22,4)
            stud(23,55,87,10,lamp)
        collar(-.146,.035,.038,'Composite')
        collar(-.13,.008,.040,trim)

    elif ship in ('harrow','bastion','rampart'):
        # Cinder armored cheeks protect the trigger. Recessed strike switch,
        # split assault guard and wide defensive hood use the same red inset.
        armor = ship == 'bastion'
        hood = ship == 'rampart'
        plate('Composite',0,-3,92,112,92,55,9)
        plate('Rubber',0,-49,92,99,9,43,4)
        for s in (-1,1):
            plate('Steel',s*50,-17,93,22 if armor else 13,85,61,4,s*.18 if armor else 0)
            stud(s*50,59,96,5,'Aluminum')
            if armor:
                plate(trim,s*30,-24,119,38,86,15,3,s*.12)
        if hood:
            plate('Steel',0,-17,121,125,103,18,4)
            plate(trim,0,-69,122,98,4,6,1)
        elif not armor:
            plate(trim,0,-17,117,91,80,10,3)
        if throttle:
            for i in range(-2,3):
                plate(lamp if i==0 else trim,i*15,-55,92,9,6,17 if hood else 24,2,-.24)
        else:
            stud(-18,53,92,18,'Steel')
            stud(-18,59,92,14,trim)
            for i in (-1,1):
                plate(lamp if i==1 else 'Aluminum',22,-55,92+i*8,21,6,6,1)
        collar(-.166,.066,.037,'Composite')
        collar(-.112,.008,.039,trim)

    else:
        # Aster ceramic instrument housings. A single survey wheel, paired
        # baseline verniers or a low-profile split rocker for surface sorties.
        scout = ship == 'finch'
        pair = ship == 'parallax'
        width = 96 if scout else 122 if pair else 112
        plate('Porcelain',0,-6,89,width,88,47 if scout else 55,18)
        plate(trim,0,-48,90,width-18,13,36,6)
        plate('Rubber',0,-55,90,width-28,7,30,3)
        plate(lamp,0,-49,111,width-46,4,4,1)
        if scout:
            for s in (-1,1):
                plate('OxideRed' if not throttle and s<0 else 'Porcelain',
                      s*17,-60,90,28,12,16,5,s*.16)
        else:
            for x in ([-24,24] if pair else [-18]):
                stud(x,58,90,15,'Aluminum')
                stud(x,63,90,11,'OxideRed' if not throttle and x<0 else trim)
                plate('Porcelain',x,-70,95,3,3,10,1)
            if not pair:
                for i in (-1,0,1):
                    plate('Porcelain',19,-60,90+7*i,20,4,3,1)
        collar(-.164,.061,.035,'Porcelain')

    # Move the grip and its paw anchor together above the fixed socket.
    for obj in control.children:
        obj.location.z += lever
    box('StickMount', pivot + Vector((0,.154,-.079)), (.192,.51,.092),
        'Composite', interior, .014)
    box('StickMount', pivot + Vector((0,.154,-.041)), (.18,.5,.014),
        trim, interior, .005)
    tube('StickSocket', pivot - Vector((0,0,.038)), pivot + Vector((0,0,.024)),
         .075, .047, 'Composite', interior, 32, .85)
