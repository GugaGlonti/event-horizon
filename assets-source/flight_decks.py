"""Event Horizon original crew stations. Cross sections in mm relative to the pilot eye."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import spacecraft
import fleet_frames
from model import empty, mesh

# Port half of each surround and the coaming, looking forward.
CANOPY = {
    'osprey': [(841,-260), (677,166), (568,324), (270,477), (120,523)],
    'swift': [(811,-282), (626,77), (489,282), (337,425), (0,564)],
    'gantry': [(611,-317), (611,278), (536,361), (0,361)],
    'nomad': [(599,-319), (546,253), (427,373), (0,373)],
    'parallax': [(890,-307), (817,133), (719,324), (562,451), (214,564)],
    'finch': [(830,-250), (736,103), (663,310), (483,422), (97,515)],
    'bastion': [(614,-249), (564,160), (401,332), (259,364), (0,364)],
    'rampart': [(726,-237), (621,252), (485,344), (0,344)],
    'peregrine': [(827,-325), (720,70), (622,263), (467,398), (190,535)],
    'mule': [(576,-315), (540,314), (461,381), (0,381)],
    'harrow': [(700,-288), (530,145), (355,370), (164,418), (0,418)],
    'wayfarer': [(856,-359), (769,93), (704,252), (578,395), (292,548)],
}
DECK = {
    'osprey': [(1550,83),(704,112),(524,145),(326,152),(162,175),(0,173)],
    'swift': [(1550,71),(699,119),(579,155),(422,183),(200,181),(120,164),(0,153)],
    'gantry': [(1550,96),(656,98),(519,146),(355,146),(288,199),(0,210)],
    'nomad': [(1550,63),(642,125),(560,149),(269,149),(160,193),(0,191)],
    'parallax': [(1550,74),(760,93),(534,153),(220,164),(118,126),(0,113)],
    'finch': [(1550,67),(656,119),(542,170),(371,182),(314,206),(180,191),(0,214)],
    'bastion': [(1550,67),(661,79),(566,128),(264,128),(205,147),(0,147)],
    'rampart': [(1550,79),(698,92),(559,161),(221,161),(132,121),(0,121)],
    'peregrine': [(1550,93), (700,134), (578,190), (420,151), (254,151), (149,210), (0,217)],
    'mule': [(1550,72), (620,108), (587,148), (358,148), (309,189), (0,189)],
    'harrow': [(1550,65), (733,85), (562,162), (355,162), (248,125), (0,125)],
    'wayfarer': [(1550,45), (728,103), (626,145), (461,178), (258,201), (124,206), (0,210)],
}


def build(root, eye, ship):
    # Reuse the hull recipe, sockets and seat. Replace the former forward furnishings.
    interior = bpy.data.objects['Interior']
    for obj in list(interior.children):
        if not any(t in obj.name.lower() for t in ('seat', 'restraint')):
            bpy.data.objects.remove(obj, do_unlink=True)
    # Nomad's Interior already carries the offset of its port-side cab.
    mule = ship in ('mule','gantry','nomad')
    harrow = ship in ('harrow','bastion','rampart')
    ceramic = ship in ('wayfarer','parallax','finch')
    # Keep the pilot's fabric independently dyeable on the seat instance.
    cloth = bpy.data.materials['Composite'].copy()
    cloth.name = 'FlightSuit'
    fabric = cloth.node_tree.nodes.get('Principled BSDF')
    fabric.inputs['Roughness'].default_value = .79
    fabric.inputs['Metallic'].default_value = 0
    paint = 'Porcelain' if ceramic else 'Composite'
    trim = 'OxideRed' if harrow else 'SafetyAmber' if mule else 'MarinePaint'
    lamp = 'Indicator' if harrow or mule else 'Ion'
    dark, rim = 'Rubber', 'Steel'
    origin = Vector(eye) - interior.location
    # Construct panels in local right/up coordinates, in an inclined plane facing the pilot.
    def place(x, y, depth=900, yaw=0, tilt=0):
        nonlocal base, axes, scale, parent
        scale = depth / 900000
        base = origin + Vector((x * scale, depth / 1000, y * scale))
        axes = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'X')
        parent = interior

    base, axes, scale, parent = None, None, 0, interior
    def point(x, y, z):
        return base + axes @ Vector((x * scale, -z * scale, y * scale))

    def face(path, z, thickness, finish, bevel=0):
        coords = [point(x, y, d) for d in (z, z-thickness) for x,y in path]
        n = len(path)
        faces = [list(range(n)), list(reversed(range(n, 2*n)))]
        for a in range(n):
            b = (a+1) % n
            faces.append((a, a+n, b+n, b))
        mesh('Fascia', coords, faces, finish, parent, bevel*scale)

    def bar(x, y, z, w, h, finish, depth=6, radius=0, angle=0):
        u, v = math.cos(angle), math.sin(angle)
        face([(x+a*w*u-b*h*v, y+b*h*u+a*w*v)
              for a,b in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]], z, depth, finish, radius)

    def disc(x, y, z, r, finish, depth=4, n=12):
        face([(x+r*math.cos(j*math.tau/n), y+r*math.sin(j*math.tau/n))
              for j in range(n)], z, depth, finish)

    def bolt(x, y, z):
        disc(x,y,z,4.7,'Aluminum',3,10)
        disc(x,y,z+.7,2.4,dark,1,6)

    def rail(a,b,width,z,finish,offset=0,depth=16):
        dx, dy = b[0]-a[0], b[1]-a[1]
        l, angle = math.hypot(dx,dy), math.atan2(dy,dx)
        bar(a[0]+dx/2-offset*dy/l, a[1]+dy/2+offset*dx/l, z,
            l+width*.48, width, finish, depth, min(width*.16,3), angle)

    def screen(name, w, h, z=2):
        # The scale encodes the luminous aperture. No duplicate layout in the renderer.
        socket = empty('Display_'+name, point(0,0,z), interior)
        socket.rotation_euler = axes.to_euler()
        socket.scale = (w*scale, 1, h*scale)

    def display(name,x,y,w,yaw=0):
        place(x,y,845,yaw,-.17)
        h = w*.567
        for z, bw, bh, finish, radius in [
            (-28,78,83,dark,10), (-17,68,72,paint,8), (-7,48,48,rim,5),
            (-2,37,37,'Composite',4), (0,10,10,dark,2)]:
            bar(0,0,z,w+bw,h+bh,finish,32,radius)
        screen(name,w,h)
        # Strap the freight meter and the lift panel into their replaceable service bays.
        if name in ('freight','lift'):
            for end in (-1,1):
                for k in range(3):
                    bar(end*(w/2+17), (k-1)*32, 9, 8, 24, trim, 8, 1, -.32)
        if name == 'science':
            for end in (-1,1):
                bar(end*(w/2+22),0,9,7,h*.77,'Porcelain',16,2)
        for side in (-1,1):
            for end in (-1,1):
                bolt(side*(w/2+25),end*(h/2+24),-8)
            for k in range(-2,3):
                xx, yy = side*(w/2+14), k*h/5.5
                bar(xx,yy,5,14,16,dark,9,2)
                bar(xx,yy,6,6,2,lamp if k == side else 'Aluminum')
            for k in range(-3,4):
                xx, yy = k*w/7, side*(h/2+14)
                bar(xx,yy,4,w/7-5,13,paint,9,2)
                bar(xx,yy,5,14,2,lamp if k == 0 else rim)
        bar(0,h/2+29,16,w+26,10,dark,38,3)
        bar(0,h/2+25,17,w*.6,2,lamp)

    def gauge(name,x,y,r,yaw=0):
        place(x,y,850,yaw,-.14)
        for z, extra, finish in [(-12,23,dark),(-6,17,rim),(-3,10,'Aluminum'),(0,7,dark)]:
            disc(0,0,z,r+extra,finish,34,64)
        screen(name,2*r,2*r)
        # The interceptor has a white tachometer surround. Escorts use armored tabs.
        if ship in ('swift','rampart','bastion','parallax'):
            for k in range(12):
                if k%3 == 0 and ship == 'bastion':
                    continue
                a = k*math.pi/6
                bar((r+12)*math.cos(a),(r+12)*math.sin(a),6,
                    11 if k%3 else 18, 8 if not harrow else 22,
                    trim if harrow else 'Porcelain',10,2,a)
        for j in range(4):
            t = math.pi*(.25+.5*j)
            bolt((r+14)*math.cos(t),(r+14)*math.sin(t),-4)

    def strip(name,x,y,yaw=0):
        place(x,y,827,yaw,-.14)
        bar(0,0,-5,238,57,paint,44,8)
        bar(0,0,0,218,43,dark,14,4)
        screen(name,207,36)

    def demister(side):
        # Recessed louvers in the coaming, above the instrument hood.
        x, y, w, slots = {
            'osprey': (70, -174, 123, 13),
            'swift': (323, -190, 166, 17),
            'gantry': (86, -206, 132, 7),
            'nomad': (119, -190, 116, 6),
            'bastion': (83, -155, 140, 8),
            'rampart': (352, -172, 168, 9),
            'finch': (78, -199, 135, 14),
            'parallax': (169, -162, 85, 8),
            'peregrine': (346, -165, 170, 15),
            'mule': (91, -198, 123, 8),
            'harrow': (108, -141, 119, 7),
            'wayfarer': (545, -181, 135, 14),
        }[ship]
        place(side*x, y, 802, 0, -.2)
        bar(0,0,0,w+6,23,paint,17,5)
        bar(0,0,1,w,18,rim,7,3)
        bar(0,0,2,w-26,15,dark)
        for j in range(1, slots):
            xx = (j/slots-.5)*(w-26)
            bar(xx,0,4,3 if not mule else 6,14,paint,6,0,side*(.4 if harrow else .09))
        for end in (-1,1):
            bolt(end*(w/2-7),0,3)

    def legend(side, w):
        # Printed legend is registered to this plate; the bolts stay physical.
        bar(0,93,8,w-5,31,rim,12,4)
        bar(0,93,9,w-9,28,dark,5,3)
        for q in (-1,1):
            bolt(q*(w/2-13),93,11)
        plate = empty('Display_' + ('port' if side < 0 else 'starboard'),
                      point(0,93,10), interior)
        plate.rotation_euler = axes.to_euler()
        plate.scale = ((w-42)*scale,1,24*scale)

    def switches(side):
        nonlocal base, parent

        place(side*(657 if not mule else 621),-292,810,-side*.26,-.17)
        w = 195 if mule else 174
        if ship in ('swift','finch'):
            # Recessed, compact rocker bank leaves the shoulders open.
            place(side*670,-332,810,-side*.29,-.23)
            bar(0,0,-5,148,182,paint,48,10)
            legend(side, 152)
            for k in range(3):
                y = 56-46*k
                bar(0,y,2,122,39,dark,12,5)
                for q in (-1,1):
                    # The outboard rocker actuates around its hinge.
                    if k == 0 and q == side:
                        pivot = point(q*29,y,7)
                        saved = base
                        parent = empty('Control_auto' if side < 0 else 'Control_gear', pivot, interior)
                        base = base - pivot
                    bar(q*29,y,12,51,30,rim,14,5)
                    bar(q*29,y+7,13,31,3,lamp if k==1 else trim)
                    if parent != interior:
                        base, parent = saved, interior
            bar(0,-68,2,110,4,trim)
            return
        bar(0,0,-12,w+14,226,dark,56,9)
        bar(0,0,0,w,212,paint,20,7)
        bar(0,65,6,w-26,40,dark,10,4)
        legend(side, w)
        for j in range(9):
            bar((j-4)*14,65,7,9,4,lamp if j%4==0 else rim)
        for j in range(4):
            x = (j-1.5)*39
            bar(x,0,5,33,66,dark,9,3)
            bar(x,21,7,20,6,lamp if j in (0,2) else rim)
            disc(x,-3,11,10,rim)
            dy = 1 if j in (0,1,3) else -1
            if j == (0 if side < 0 else 3):
                # The lever and its tip rotate as a unit about the bushing.
                pivot = point(x,-3,13)
                saved = base
                parent = empty('Control_auto' if side < 0 else 'Control_gear', pivot, interior)
                base = base - pivot
                bar(x,-3,23,9,9,'Aluminum',16,2)
                bar(x,-3,34,14,10,trim,12,3)
                base, parent = saved, interior
            else:
                bar(x,dy*7,18,6,21,'Aluminum',10,2)
                disc(x,dy*15,24,6,trim,9)
            if harrow or mule:
                for q in (-1,1):
                    bar(x+q*16,-1,25,5,53,trim,20,2)
                bar(x,24,25,34,6,trim,9,2)
        for sign in (-1,1):
            x = sign*41
            disc(x,-69,8,24,rim,9,28)
            disc(x,-69,25,19,dark,18,24)
            disc(x,-69,28,14,rim,4,24)
            bar(x,-58,30,3,12,'Porcelain')

    def grip(side):
        nonlocal base, parent
        # Leave the offset cab and outboard survey readouts clear of the hands.
        x = {'mule':528, 'nomad':548, 'gantry':553, 'parallax':608,
             'finch':570, 'swift':567}.get(ship, 591)
        y = {'peregrine': -349, 'mule': -335, 'harrow': -347, 'wayfarer': -354,
             'swift': -362, 'osprey': -347, 'gantry': -368, 'nomad': -366,
             'bastion': -351, 'rampart': -359, 'parallax': -346, 'finch': -370}[ship]
        place(side*x, y, 585, -side*.15)
        parent = empty('Control_throttle' if side < 0 else 'Control_stick', base, interior)
        base = Vector((0,0,0))
        bar(0,-29,16,80,224,dark,71,16)
        bar(0,54,30,106,82,paint,72,13)
        if side > 0:
            disc(-15,68,38,17,dark,9,24)
            disc(-15,68,44,12,'OxideRed',8,20)
            for j in range(3):
                bar(19,54+j*8,32,14,3,lamp if j==2 else rim)
        else:
            bar(0,70,37,82,20,dark,10,3)
            for k in range(-3,4):
                bar(k*10,70,38,4,11,lamp if k==0 else rim)
            for q in (-1,1):
                bar(47*q,56,35,10,54,trim,16,4)
        # Pressure glove with individual padded knuckles wrapped around the control.
        glove = 'FlightSuit'
        bar(side*46,-66,66,103,158,'Composite',85,31,side*.19)
        bar(side*51,-86,104,104,38,glove,32,12,side*.19)
        bar(side*51,-74,108,100,6,'Aluminum',8,2,side*.19)
        for j in range(4):
            x,y = side*(39+4*j), 18-j*24
            bar(x,y,71-j,82-5*j,28,glove,41,12,side*.12)
            bar(x+side*13,y,75-j,37,17,dark,9,4,side*.12)
        bar(-side*13,-17,94,40,104,dark,55,18,side*.54)
        bar(-side*16,-8,97,35,80,glove,32,14,side*.54)
        bar(-side*28,12,101,27,25,dark,12,6,side*.54)

    for side in (-1,1):
        place(0,0,1110)
        points = [(side*x,y) for x,y in CANOPY[ship]]
        if ship == 'nomad' and side > 0:
            points = [(680,-319), (717,253), (586,373), (0,373)]
        width = {'osprey':27,'swift':22,'gantry':56,'nomad':66,'finch':31,
                 'parallax':40,'bastion':78,'rampart':62}.get(
                     ship,64 if mule else 54 if harrow else 35 if ceramic else 29)
        for a,b in zip(points,points[1:]):
            rail(a,b,width+13,-9,dark,depth=59)
            rail(a,b,width,4,rim)
            rail(a,b,width-10,12,paint)
            rail(a,b,4,14,trim if harrow else rim,side*width*.27,5)
            # Deep rubber gasket and a thin machined return on the inside.
            rail(a,b,8,15,dark,-side*(width*.5+1),12)
            rail(a,b,2,17,'Aluminum',-side*(width*.5-3),4)
            for t in (.15,.85):
                bolt(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,14)
        if ship in ('nomad','gantry','bastion','rampart'):
            # Portal crane, offset tractor and two different armored cheek plates.
            x,y = points[1]
            joint = (side*1060, -184 if ship=='gantry' else 132)
            rail((x,y),joint,54,-8,rim,depth=65)
            rail((x,y),joint,14,3,trim)
            if harrow:
                shoulder = 575 if ship=='bastion' else 632
                a,b = (side*shoulder,62),(side*1120,-153 if ship=='bastion' else 62)
                rail(a,b,85,5,dark,depth=76)
                rail(a,b,55,18,trim)
                rail(a,b,31,21,rim)
                for k in range(3):
                    bar(side*(shoulder+7-k*6),133+k*20,24,38,7,trim,16)
            else:
                rail((x,y),(side*1030,392),47,-13,dark)
                # Raised safety grip, with isolated reflective warning bands.
                a = side*(abs(x)+18)
                for dy in (-82,82):
                    bar(a,dy,29,60,32,dark,38,5)
                bar(a,0,45,19,190,trim,33,6)
                for dy in (-65,-42,42,65):
                    bar(a,dy,46,22,10,dark,5,1)
        elif mule or harrow:
            rail(points[1],(side*1060,295),48,-20,rim)
            rail((side*554,0 if mule else 149),(side*1120,0 if mule else -233),33,-13,dark)
            rail((side*554,0 if mule else 149),(side*1120,0 if mule else -233),12,-7,trim)
        else:
            for x,y in points[1:4]:
                bar(x,y,23,55,48,rim,28,5)
                bar(x,y,27,43,35,paint,9,3)
                for k in (-1,1):
                    bolt(x+k*13,y,29)
        if ship in ('swift','osprey'):
            # Thin porcelain ribs on the inside of the swept canopy.
            rail(points[1],points[2],6,18,'Porcelain',side*8)
            rail(points[2],points[3],6,18,'Porcelain',side*8)
            if ship == 'swift':
                rail(points[1],(side*955,-115),22,-12,trim)
        if ship == 'parallax':
            for a,b in zip(points,points[1:]):
                rail(a,b,12,14,trim,side*46)
            for x,y in points[1:3]:
                bar(x-side*30,y,28,69,42,paint,14,6)
                bar(x-side*30,y,30,39,4,lamp)
        place(0,0,1010)
        ridge = [(side*x,-y) for x,y in DECK[ship]]
        face([*ridge,(0,-740),(side*1550,-740)],-22,140,paint,7)
        for a,b in zip(ridge,ridge[1:]):
            rail(a,b,32,5,rim if ceramic else dark,depth=78)
            rail(a,b,5,7,trim if mule else rim,side*10)
        if ship in ('bastion','rampart'):
            # Removable oxide cheek guards above the switch wells.
            x = side*641
            bar(x,-154,22,215,68,trim,76,8)
            for j in range(6):
                bar(x+(j-2.5)*25,-154,24,13,38,dark,6,2,.34*side)
            for k in (-1,1):
                bolt(x+90*k,-154,26)
        if ship == 'gantry':
            place(0,0,1110)
            # Industrial portal warning chevrons above each secondary window.
            for k in range(5):
                bar(side*(425+k*21),352,19,10,26,trim,8,1,-side*.44)
        if ship == 'nomad':
            place(0,0,1110)
            # A double weather seal around the long-haul cab.
            for a,b in zip(points,points[1:]):
                rail(a,b,9,16,trim,side*23)
        demister(side)
        switches(side)
        grip(side)
    place(0,414,800)
    w = 495 if mule else 380 if harrow else 229
    bar(0,0,0,w+22,84,dark,69,11)
    bar(0,0,8,w,68,paint,26,8)
    bar(0,-22,9,w*.65,3,lamp)
    screen('ident',w-29,29,11)
    if ship == 'osprey':
        gauge('attitude',-338,-299,95,.24)
        display('nav',0,-305,293)
        display('survey',362,-305,252,-.28)
        strip('hull',-338,-145,.24)
        strip('fuel',362,-148,-.28)
    elif ship == 'swift':
        display('nav',-321,-321,257,.29)
        gauge('velocity',0,-291,108)
        display('systems',321,-321,257,-.29)
    elif ship == 'gantry':
        display('nav',-346,-300,251,.23)
        display('lift',0,-326,265)
        gauge('radar',335,-289,95,-.18)
        strip('hull',-344,-147,.23)
        strip('fuel',335,-141,-.18)
    elif ship == 'nomad':
        display('nav',-333,-296,249,.23)
        gauge('radar',-27,-301,87)
        display('freight',306,-296,279,-.19)
        strip('fuel',-333,-144,.23)
        strip('hull',306,-144,-.19)
    elif ship == 'parallax':
        display('nav',-372,-306,259,.26)
        gauge('radar',0,-281,132)
        display('science',372,-306,259,-.26)
        strip('hull',-372,-151,.26)
        strip('fuel',372,-151,-.26)
    elif ship == 'finch':
        display('nav',-345,-316,243,.26)
        display('survey',0,-315,287)
        gauge('attitude',340,-304,89,-.24)
        strip('fuel',-345,-169,.26)
        strip('hull',340,-165,-.24)
    elif ship == 'bastion':
        display('tactical',-353,-281,269,.27)
        display('nav',0,-293,290)
        gauge('armor',347,-283,107,-.27)
        strip('fuel',347,-118,-.27)
    elif ship == 'rampart':
        display('nav',-355,-307,262,.30)
        gauge('radar',0,-275,123)
        display('defense',355,-307,262,-.30)
    elif mule:
        display('nav',0,-301,265)
        gauge('velocity',-314,-307,91,.15)
        gauge('radar',314,-307,91,-.15)
        for side in (-1,1):
            strip('fuel' if side<0 else 'hull',side*324,-170,-side*.16)
    elif harrow:
        display('tactical',0,-264,316)
        display('nav',-373,-315,249,.30)
        display('systems',373,-315,249,-.30)
    elif ceramic:
        display('survey',0,-307,304)
        display('nav',-356,-305,254,.28)
        display('systems',356,-305,254,-.28)
    else:
        display('nav',-343,-296,294,.215)
        display('systems',343,-296,294,-.215)
        gauge('attitude',0,-312,88)


def spacecraft_rig(asset_id, root, mechanism):
    source = spacecraft if asset_id in spacecraft.REGISTRATION else fleet_frames
    return source.spacecraft_rig(asset_id, root, mechanism)


def with_deck(source, eye):
    def generate(root, lod):
        proxy = source(root, lod)
        if lod == 0:
            build(root, eye, source.__name__)
        return proxy
    return generate


peregrine = with_deck(spacecraft.peregrine, (0,1.57,.82))
mule = with_deck(spacecraft.mule, (0,2.28,.93))
harrow = with_deck(fleet_frames.harrow, fleet_frames.RIGS['cinder-harrow']['eye'])
wayfarer = with_deck(fleet_frames.wayfarer, fleet_frames.RIGS['aster-wayfarer']['eye'])
osprey = with_deck(fleet_frames.osprey, fleet_frames.RIGS['meridian-osprey']['eye'])
swift = with_deck(fleet_frames.swift, fleet_frames.RIGS['meridian-swift']['eye'])
gantry = with_deck(fleet_frames.gantry, fleet_frames.RIGS['foundry-gantry']['eye'])
nomad = with_deck(fleet_frames.nomad, fleet_frames.RIGS['foundry-nomad']['eye'])
parallax = with_deck(fleet_frames.parallax, fleet_frames.RIGS['aster-parallax']['eye'])
finch = with_deck(fleet_frames.finch, fleet_frames.RIGS['aster-finch']['eye'])
bastion = with_deck(fleet_frames.bastion, fleet_frames.RIGS['cinder-bastion']['eye'])
rampart = with_deck(fleet_frames.rampart, fleet_frames.RIGS['cinder-rampart']['eye'])
