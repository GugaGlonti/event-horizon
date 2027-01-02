"""Foundry T-36 Tern. Metres, +Y forward. The boarding ramp folds up into the stern."""
import math
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import airframe
import flight_decks
from spacecraft import drives, gear, registration_plate, registration_socket
from model import animated_pivot, box, empty, loft, slab, socket, strut, tube

eye = (-.85, 2.04, .32)
plate = (0, .66, 1.875)
amber, dark, steel, alloy = 'SafetyAmber', 'Composite', 'Steel', 'Aluminum'
light, signal = 'Ion', 'Indicator'

# Shared airframe fixtures and their sockets use the same five mount locations.
airframe.lights['foundry-tern'] = (
    (0, -.38, 1.91), (0, -1.26, -1.07), (0, -2.63, 1.71),
    (4.12, .17, .86), (1.08, 4.09, -.185),
)


def cabin(root):
    inside = empty('Interior', parent=root)
    # Retain the Foundry instrument and grip geometry on the pilot's side.
    flight_decks.build(root, eye, 'mule')
    def part(name, at, size, material, edge=.008):
        return box(name, at, size, material, inside, edge)

    for s in (-1, 1):
        for i in range(5):
            y = -2.22 + i * .88
            part('Deck slat', (s*.89,y,-.645), (1.76,.86,.05), steel)
            part('Guidance stripe', (s*.68,y,-.616), (.043,.72,.01), amber, 0)
            for x in (.12,.34,.52):
                part('Traction groove', (s*x,y,-.617), (.028,.72,.01), dark, 0)
        for i in range(4):
            y = -2.22 + i*1.14
            part('Pressure frame', (s*1.825,y,.32), (.12,.13,1.9), alloy)
            strut('Knee', (s*1.825,y,1.19), (s*1.42,y,1.61), .14, alloy, inside)
            part('Overhead conduit', (s*1.25,y+.53,1.57), (.23,1.14,.11), dark)
            part('Cabin lamp', (s*1.25,y+.53,1.507), (.09,.89,.018), light)
            part('Overhead rib', (s*.72,y,1.61), (1.46,.13,.09), steel)
            if i > 0:
                part('Service hatch', (s*1.88,y-.5,.49), (.065,.77,1.07), steel,.04)
                part('Latch', (s*1.805,y-.5,.35), (.08,.23,.06), amber)
        part('Cargo door switch', (s*1.1,-2.36,.42), (.22,.12,.3), dark)
        part('Switch cap', (s*1.1,-2.28,.42), (.14,.06,.16), signal)
    for i in range(3):
        part('Stowage locker', (-1.47,-1.69+i*.66,-.16), (.56,.61,.92), dark,.045)
        part('Lid', (-1.18,-1.69+i*.66,-.13), (.04,.52,.7), alloy)
        part('Strap', (-1.14,-1.69+i*.66,-.1), (.05,.09,.83), amber)
    for x, y, facing in ((-.85,1.904,1),(.85,1.904,1),(1.36,-1.64,-1)):
        part('Seat rail', (x,y,-.51), (.59,.7,.21), steel,.04)
        part('Paw cushion', (x,y,-.35), (.66,.76,.1), 'Rubber',.036)
        part('Saddle', (x,y-.39*facing,-.04), (.65,.12,.68), dark,.045)
        for s in (-1,1):
            part('Restraint', (x+s*.28,y-.317*facing,.06), (.056,.06,.54), amber,.015)
            part('Arm rest', (x+s*.355,y,-.13), (.09,.63,.13), steel)
    for x,y,facing in ((.85,2.77,1),(1.36,-2.24,-1)):
        w = .82 if facing == -1 else 1.45
        part('Workstation', (x,y,-.245), (w,.29,.71), dark,.042)
        part('Console trim', (x,y,.11), (w,.32,.034), amber)
        for s in (-1,1):
            part('Control grip', (x+s*.26,y-.29*facing,-.09), (.09,.11,.39), steel,.02)
            part('Control key', (x+s*.26,y-.29*facing,.114), (.07,.09,.035), signal)
            part('CRT surround', (x+s*w*.21,y-.15*facing,-.045), (w*.38,.065,.201), steel)
            for k in range(4):
                part('Scanline', (x+s*w*.21,y-.19*facing,-.092+k*.034),
                     (w*(.18+.04*(k%3)),.012,.013), light,0)
    # The gunner uses a remote sight below the dorsal gun.
    part('Gunsight', (1.36,-2.3,.39), (.69,.12,.47), steel,.027)
    part('Lens', (1.36,-2.23,.39), (.61,.035,.39), 'Canopy')
    for w,h in ((.19,.014),(.014,.19)):
        part('Reticle', (1.36,-2.2,.39), (w,.01,h), signal,0)


def tern(root, lod):
    close = lod == 0
    edge = (.044, .014, 0)[lod]
    def part(name, at, size, material, bevel=None):
        return box(name, at, size, material, root, edge if bevel is None else bevel)
    loft('Ventral keel', [(-2.58,0,-.96,-.63,1.96),(2.62,0,-1.02,-.63,2.02),
                          (3.81,0,-.6,-.22,1.51),(4.03,0,-.34,-.16,1.18)], dark,root,edge)
    loft('Armored chin', [(2.86,0,-.71,-.07,1.99),(3.8,0,-.44,-.095,1.63),
                         (4.11,0,-.28,-.105,1.28)],amber,root,edge)
    loft('Crown', [(-2.62,0,1.58,1.82,1.87),(1.7,0,1.62,1.84,2.02),
                   (3.21,0,1.14,1.31,1.68)],steel,root,edge)
    # Two raked windscreens with a continuous central compression post.
    for s in (-1,1):
        part('Bridge glass',(s*.836,3.446,.52),(1.59,.065,1.5),'Canopy').rotation_euler.x=.446
        part('Pressure wall',(s*1.932,.08,.48),(.145,5.31,2.32), dark)
        part('Deck curb',(s*1.817,.06,-.57),(.19,5.21,.19), steel,.012)
        if close:
            for i in range(6):
                part('Aisle marker',(s*1.719,-2.14+i*.84,-.504),(.018,.28,.031), light,0)
        part('Aft shoulders',(s*1.49,-2.52,.496),(1.01,.16,2.25),steel)
        part('Door frame',(s*1.034,-2.62,.49),(.085,.12,2.23),amber)
        part('Dock lamp',(s*1.12,-2.62,.9),(.052,.045,.58),signal,.006)
        for y in (-1.7,-.6,.5,1.6):
            if lod < 2:
                part('Cheek armor',(s*2.013,y,.42),(.16,1.036,1.86),alloy)
                part('Cabin port',(s*2.11,y,.82),(.07,.82,.59),'Canopy')
                part('Chine',(s*2.04,y,1.49),(.165,1.035,.175),amber)
        strut('Windshield frame',(s*1.69,3.81,-.15),(s*1.69,3.102,1.28),.129,steel,root)
        loft('Bridge cheeks', [(2.18,s*1.87,-.57,1.54,.18),(3.17,s*1.73,-.37,1.27,.12),
                                 (3.8,s*1.65,-.18,.05,.08)],steel,root,edge)
        # Forward swept lift fins and independently armored, canted outboard engines.
        slab('Lift fin', [(s*x,y,z) for x,y,z in [(1.8,-1.9,.05),(3.98,-1.48,.61),
            (4.21,.17,.63),(3.16,1.62,.37),(1.81,1.22,.04)]],.21,amber,root,edge)
        loft('Engine pod',[(-2.73,s*2.86,-.61,.74,.64),(-1.83,s*2.86,-.82,1.06,.83),
                         (.78,s*2.86,-.71,1,.76),(2.4,s*2.59,-.34,.4,.43)], dark,root,edge)
        loft('Removable cowl',[(-2.19,s*2.86,.46,1.06,.72),(-1.72,s*2.86,.42,1.22,.78),
                         (.34,s*2.86,.45,1.13,.77),(1.48,s*2.68,.37,.79,.64)], amber,root,edge)
        drives(root,s*2.86,-3.04,.04,.5,lod,'Aluminum')
        tube('Cannon',(s*2.86,1.36,-.21),(s*2.86,2.87,-.21),.134,.063,steel,root,16 if close else 8)
        tube('Muzzle',(s*2.86,2.6,-.21),(s*2.86,2.86,-.21),.169,.101,alloy,root,12)
        part('Wing tip',(s*4.02,-.53,.81),(.11,1.67,.42),steel)
        if close:
            for j in range(6):
                part('Heat sink',(s*2.86,-1.72+j*.137,1.224-j*.006),(.72,.083,.045),dark,.009)
            for j in range(3):
                part('Rescue stripe',(s*2.86,.03+j*.156,1.147-j*.037),(.96,.084,.023),alloy,.003)
            for j in range(5):
                part('Bumper',(s*1.51,-2.625,-.3+j*.22),(.54,.075,.113),dark,.014)
            for j in range(4):
                part('Spine panel',(s*.83,-1.67+j*.88,1.836), (1.18,.83,.052),alloy,.017)
    airframe.fixtures(root, 'foundry-tern', lod)
    strut('Centre post',(0,3.81,-.14),(0,3.12,1.31),.105,steel,root)
    if close:
        registration_plate(root,plate)
        cabin(root)
    if lod:
        part('Stern closure',(0,-2.58,.48),(2,.105,2.2),dark)
    # Remote tail gun. The articulated close assembly is on Mechanism.
    tube('Azimuth race',(0,-1.49,1.82),(0,-1.49,1.97),.55,.21,steel,root,20 if close else 8)
    if lod:
        part('Breech',(0,-1.49,2.11),(.89,.81,.41),amber)
        part('Barrels',(0,-2.26,2.17),(.59,1.33,.16),dark)


def spacecraft_rig(asset_id, root, mechanism):
    registration_socket(root,plate)
    socket(root,'camera','pilot-eye',eye)
    socket(root,'cockpit','seat',(-.85,1.904,-.30))
    socket(root,'cockpit','copilot',(.85,1.904,-.30))
    socket(root,'cockpit','gunner',(1.36,-1.64,-.30),(0,0,math.pi))
    socket(root,'turret','stern',(0,-1.49,2.17),(0,0,math.pi))
    socket(root,'dock','ramp',(0,-2.58,-.62))
    socket(root,'equipment','service',(0,.33,-1.03))
    socket(root,'audio','drive',(0,-2.23,.18))
    socket(root,'sensor','array',(0,3.89,-.21))
    for s,name in ((-1,'port'),(1,'starboard')):
        socket(root,'engine',name,(s*2.86,-3.04,.04),(0,0,math.pi),.5)
        socket(root,'thruster',name,(s*4.16,0,.64),(0,0,-s*math.pi/2))
        socket(root,'weapon',name,(s*2.86,2.6,-.21))
        socket(root,'projectile',name,(s*2.86,2.87,-.21))
        socket(root,'effect','muzzle-'+name,(s*2.86,2.87,-.21))
    airframe.lamp_sockets(asset_id, root)
    feet=[('nose',(0,2.39,-.78),1),('port',(-2.65,-1.1,-.58),-1),('starboard',(2.65,-1.1,-.58),-1)]
    for name,at,_ in feet:
        socket(root,'gear',name,at)
    gear(mechanism,feet)
    ramp=animated_pivot('BoardingRamp',(0,-2.58,-.62),mechanism,0,
                        math.degrees(math.acos(-.777/2.2)), 'BoardingRamp')
    box('Ramp',(0,-.048,1.1),(1.96,.096,2.2),steel,ramp,.019)
    for s in (-1,1):
        box('Edge',(s*.905,.006,1.1),(.097,.058,2.16),amber,ramp,.013)
        box('Strip',(s*.82,.011,1.1),(.036,.024,1.95),signal,ramp)
        box('Spine',(s*.65,-.124,1.1),(.116,.08,1.89),dark,ramp,.018)
    for i in range(11):
        box('Tread',(0,.004,.119+i*.196),(1.47,.014,.033),dark,ramp)
    cradle=empty('TailAzimuth',(0,-1.49,2.17),mechanism)
    box('Turret',(0,0,-.032),(.89,.79,.41),amber,cradle,.081)
    barrels=empty('TailElevation',parent=cradle)
    for s in (-1,1):
        tube('Barrel',(s*.257,-.22,0),(s*.257,-1.49,0),.1,.051,steel,barrels,14)
        tube('Sleeve',(s*.257,-.46,0),(s*.257,-1.06,0),.145,.092,dark,barrels,14)
    return [{'shape':'sphere','center':[0,0,0],'radius':5}]
